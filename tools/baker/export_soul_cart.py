"""Export the authored Reliquary geometry as editable glTF 2.0, OBJ and an offline viewer.
No Blender, external mesh library, compiler or API is required. Run with Python + numpy.
"""
import os, sys, json, math, struct, zipfile, io, base64
from collections import defaultdict
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
import soul_cart
from materials import MATS
from baker import to_srgb

ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..'))
OUT=os.path.join(ROOT,'models','soul-cart')
SCALE=.02  # 50 authored units = one metre. Source Z-up becomes glTF Y-up.
BASIS=np.array([[1.,0,0],[0,0,1],[0,-1,0]])
PALETTE={
 'bone':('#c8bda0',.05,.82), 'iron':('#34313b',.78,.5), 'gold':('#a78a50',.75,.38),
 'plate':('#4a4652',.1,.88), 'dstone':('#393640',0,.95), 'deck':('#49352d',0,.95),
 'wood':('#49332b',0,.94), 'cloth':('#571b2b',0,.95), 'vcloth':('#302039',0,.95), 'shroud':('#505543',0,.98),
 'hide':('#6d6754',0,.9), 'fur':('#302b32',0,.99), 'whale':('#3b4b50',0,.67),
 'void':('#08070b',0,1), 'ley':('#86d461',.2,.3), 'violet':('#aa70d7',.15,.3),
 'gold_glow':('#e0b766',.2,.3), 'ember':('#d57b4b',.1,.4),
}
EMIT={'ley':[.22,.7,.08],'violet':[.38,.12,.65],'gold_glow':[.65,.35,.07],'ember':[.6,.15,.03]}

def unit_mesh(kind,k=1,segments=12,rings=8):
    v=[];n=[];f=[]
    def quad(points,normal):
        i=len(v);v.extend(points);n.extend([normal]*4);f.extend([(i,i+1,i+2),(i,i+2,i+3)])
    if kind==0:
        quad([(1,-1,-1),(1,1,-1),(1,1,1),(1,-1,1)],(1,0,0))
        quad([(-1,1,-1),(-1,-1,-1),(-1,-1,1),(-1,1,1)],(-1,0,0))
        quad([(1,1,-1),(-1,1,-1),(-1,1,1),(1,1,1)],(0,1,0))
        quad([(-1,-1,-1),(1,-1,-1),(1,-1,1),(-1,-1,1)],(0,-1,0))
        quad([(-1,-1,1),(1,-1,1),(1,1,1),(-1,1,1)],(0,0,1))
        quad([(-1,1,-1),(1,1,-1),(1,-1,-1),(-1,-1,-1)],(0,0,-1))
    elif kind==2:
        for r in range(rings+1):
            p=r/rings*math.pi
            for s in range(segments+1):
                a=s/segments*math.tau;q=(math.sin(p)*math.cos(a),math.sin(p)*math.sin(a),math.cos(p));v.append(q);n.append(q)
        for r in range(rings):
            for s in range(segments):
                i=r*(segments+1)+s;j=i+segments+1
                if r>0:f.append((i,j,i+1))
                if r<rings-1:f.append((i+1,j,j+1))
    elif kind in (1,3):
        top=k if kind==3 else 1
        for s in range(segments+1):
            a=s/segments*math.tau;c,t=math.cos(a),math.sin(a);normal=np.array([c,t,(1-top)/2]);normal/=np.linalg.norm(normal)
            v.extend([(c,t,-1),(c*top,t*top,1)]);n.extend([normal,normal])
        for s in range(segments):
            i=s*2;f.extend([(i,i+2,i+1),(i+1,i+2,i+3)])
        for z,radius,normal in [(-1,1,(0,0,-1)),(1,top,(0,0,1))]:
            center=len(v);v.append((0,0,z));n.append(normal)
            for s in range(segments):
                a=s/segments*math.tau;v.append((math.cos(a)*radius,math.sin(a)*radius,z));n.append(normal)
            for s in range(segments):
                a=center+1+s;b=center+1+(s+1)%segments;f.append((center,b,a) if z<0 else (center,a,b))
    else:raise ValueError('Unsupported primitive '+str(kind))
    return np.asarray(v,float),np.asarray(n,float),np.asarray(f,np.uint32)

CACHE={}
def uv_mesh(kind,local,normal,segments=12,rings=8):
    if kind==2:return np.column_stack([np.tile(np.arange(segments+1)/segments,rings+1),np.repeat(np.arange(rings+1)/rings,segments+1)])
    if kind in (1,3):
        uv=np.empty((len(local),2));count=2*(segments+1)
        uv[:count]=np.column_stack([np.repeat(np.arange(segments+1)/segments,2),np.tile([0,1],segments+1)])
        uv[count:]=local[count:,:2]*.5+.5;return uv
    axis=np.argmax(np.abs(normal),axis=1);return np.asarray([[(p[(int(a)+1)%3]+1)/2,(p[(int(a)+2)%3]+1)/2] for p,a in zip(local,axis)])

def texture(name):
    size=128;y,x=np.mgrid[0:size,0:size];P=np.stack([x.ravel()/size*21,np.zeros(size*size),y.ravel()/size*29],axis=1)
    ctx={'P':P,'N':np.tile([0.,1.,0.],(len(P),1)),'cyl':np.zeros(len(P),bool),'L':P,'rad':np.ones(len(P)),'seed':11}
    rgb=MATS[name](ctx)[0]
    if name in ('bone','hide','shroud'):rgb*=1.15
    if name in EMIT:
        color=PALETTE[name][0];rgb=np.tile([int(color[i:i+2],16)/255 for i in (1,3,5)],(len(P),1))**2.2
    im=Image.fromarray((np.clip(to_srgb(rgb),0,1).reshape(size,size,3)*255+.5).astype(np.uint8));buf=io.BytesIO();im.save(buf,'PNG');return buf.getvalue()

def primitive(p):
    key=(p.type,round(p.k,6))
    if key not in CACHE:CACHE[key]=unit_mesh(p.type,p.k)
    local,norm,faces=CACHE[key]
    linear=p.R@np.diag(p.size/2)
    pos=(local@linear.T+p.pos)@BASIS.T*SCALE
    norm=norm@np.linalg.inv(linear)@BASIS.T;norm/=np.linalg.norm(norm,axis=1)[:,None]
    return pos,norm,faces,uv_mesh(p.type,local,CACHE[key][1])

def material(name):
    color,metal,rough=PALETTE.get(name,('#aaa198',0,.8));rgb=[int(color[i:i+2],16)/255 for i in (1,3,5)]
    rgb=[x/12.92 if x<=.04045 else ((x+.055)/1.055)**2.4 for x in rgb]
    d={'name':name,'pbrMetallicRoughness':{'baseColorFactor':rgb+[1],'metallicFactor':metal,'roughnessFactor':rough}}
    if name in EMIT:d['emissiveFactor']=EMIT[name]
    return d

class Export:
    def __init__(self):
        self.data=bytearray();self.doc={'asset':{'version':'2.0','generator':'Necromancer Defense authored Reliquary exporter'},'scene':0,'scenes':[{'nodes':[0]}], 'nodes':[{'name':'Reliquary_of_the_Vanquished','children':[]}], 'meshes':[],'materials':[],'buffers':[],'bufferViews':[],'accessors':[],'animations':[]}
        self.mats={};self.viewer=[];self.obj=[];self.obj_uv=[];self.texture_data=[]
        self.doc.update(images=[],textures=[],samplers=[{'magFilter':9729,'minFilter':9987,'wrapS':10497,'wrapT':10497}])
    def add_material(self,name):
        i=len(self.doc['materials']);m=material(name);png=texture(name)
        while len(self.data)%4:self.data.append(0)
        vi=len(self.doc['bufferViews']);self.doc['bufferViews'].append({'buffer':0,'byteOffset':len(self.data),'byteLength':len(png)});self.data.extend(png)
        ti=len(self.doc['textures']);self.doc['images'].append({'name':name+'_albedo','bufferView':vi,'mimeType':'image/png'});self.doc['textures'].append({'sampler':0,'source':ti})
        m['pbrMetallicRoughness']['baseColorFactor']=[1,1,1,1];m['pbrMetallicRoughness']['baseColorTexture']={'index':ti}
        self.mats[name]=i;self.doc['materials'].append(m);self.texture_data.append((name,png))
    def array(self,arr,kind='VEC3',dtype='<f4',target=None,bounds=False):
        a=np.ascontiguousarray(arr,dtype=dtype)
        if not np.isfinite(a).all():raise ValueError('Non-finite mesh data')
        while len(self.data)%4:self.data.append(0)
        view={'buffer':0,'byteOffset':len(self.data),'byteLength':a.nbytes}
        if target:view['target']=target
        vi=len(self.doc['bufferViews']);self.doc['bufferViews'].append(view);self.data.extend(a.tobytes())
        count=a.size if kind=='SCALAR' else a.shape[0]
        acc={'bufferView':vi,'componentType':5126 if dtype=='<f4' else 5125,'count':int(count),'type':kind}
        if bounds:
            aa=a.reshape((count,-1));acc['min']=aa.min(axis=0).tolist();acc['max']=aa.max(axis=0).tolist()
        ai=len(self.doc['accessors']);self.doc['accessors'].append(acc);return ai
    def node(self,name,parent=0,**props):
        i=len(self.doc['nodes']);self.doc['nodes'].append({'name':name,**props});self.doc['nodes'][parent].setdefault('children',[]).append(i);return i
    def mesh(self,name,poses,parent=0,translation=None,animate=False):
        groups=defaultdict(list)
        for i,p in enumerate(poses[0]):
            if p.visible:groups[p.mat].append(i)
        primitives=[];vp=[]
        for mat,ids in groups.items():
            if mat not in self.mats:self.add_material(mat)
            arrays=[]
            for pose in poses:
                verts=[];normals=[];faces=[];uvs=[];offset=0
                for i in ids:
                    v,n,f,uv=primitive(pose[i]);verts.append(v);normals.append(n);faces.append(f+offset);uvs.append(uv);offset+=len(v)
                arrays.append((np.concatenate(verts),np.concatenate(normals),np.concatenate(faces),np.concatenate(uvs)))
            v,n,f,uv=arrays[0]
            # Subtle vertex patina; separate PBR materials remain fully editable.
            noise=np.sin(v[:,0]*53+np.sin(v[:,2]*37)*2)*np.cos(v[:,1]*47)
            tones=np.clip(.9+noise*.09,.76,1);colors=np.stack([tones,tones,tones,np.ones(len(v))],axis=1)
            p={'attributes':{'POSITION':self.array(v,target=34962,bounds=True),'NORMAL':self.array(n,target=34962),'TEXCOORD_0':self.array(uv,kind='VEC2',target=34962),'COLOR_0':self.array(colors,kind='VEC4',target=34962)},'indices':self.array(f.ravel(),kind='SCALAR',dtype='<u4',target=34963),'material':self.mats[mat]}
            targets=[]
            for tv,tn,_,_uv in arrays[1:]:targets.append({'POSITION':self.array(tv-v,target=34962,bounds=True),'NORMAL':self.array(tn-n,target=34962)})
            if targets:p['targets']=targets
            primitives.append(p);vp.append({'mat':self.mats[mat],'p':v.round(6).tolist(),'n':n.round(6).tolist(),'uv':uv.round(6).tolist(),'c':colors[:,:3].round(4).tolist(),'i':f.ravel().tolist(),'dp':[(x[0]-v).round(6).tolist() for x in arrays[1:]],'dn':[(x[1]-n).round(6).tolist() for x in arrays[1:]]})
            self.obj.append((name,mat,v,n,f,np.asarray(translation or [0,0,0])));self.obj_uv.append(uv)
        mi=len(self.doc['meshes']);m={'name':name,'primitives':primitives}
        if animate:m['weights']=[0,0,0];m['extras']={'targetNames':['Walk_Quarter','Walk_Half','Walk_ThreeQuarter']}
        self.doc['meshes'].append(m)
        node=self.node(name,parent=parent,mesh=mi,**({'translation':translation} if translation else {}))
        self.viewer.append({'name':name,'node':node,'translation':translation or [0,0,0],'animated':animate,'primitives':vp})
        if animate:
            animation=self.doc['animations'][0] if self.doc['animations'] else {'name':'Procession_Walk','samplers':[],'channels':[]}
            times=self.array([0,.3,.6,.9,1.2],kind='SCALAR',bounds=True)
            weights=self.array([0,0,0,1,0,0,0,1,0,0,0,1,0,0,0],kind='SCALAR')
            si=len(animation['samplers']);animation['samplers'].append({'input':times,'output':weights,'interpolation':'LINEAR'});animation['channels'].append({'sampler':si,'target':{'node':node,'path':'weights'}})
            if not self.doc['animations']:self.doc['animations'].append(animation)
        return node
    def save(self):
        self.doc['buffers']=[{'byteLength':len(self.data)}]
        j=json.dumps(self.doc,separators=(',',':')).encode();j+=b' '*((-len(j))%4);binary=bytes(self.data);binary+=b'\0'*((-len(binary))%4)
        glb=struct.pack('<III',0x46546c67,2,12+8+len(j)+8+len(binary))+struct.pack('<II',len(j),0x4e4f534a)+j+struct.pack('<II',len(binary),0x004e4942)+binary
        open(os.path.join(OUT,'reliquary.glb'),'wb').write(glb)
        # OBJ presents the three mounted heads; the GLB also stores all alternate trophies.
        oi=['# Reliquary of the Vanquished - metres, Y-up','mtllib reliquary.mtl'];offset=1
        for j,(name,mat,v,n,f,tr) in enumerate(self.obj):
            if name.startswith('Trophy_') and name not in ('Trophy_abomination','Trophy_plagueMother','Trophy_gravelord'):continue
            oi+=['o '+name,'usemtl '+mat]
            oi+=['v %.6f %.6f %.6f'%tuple(p+tr) for p in v];oi+=['vt %.6f %.6f'%tuple(p) for p in self.obj_uv[j]];oi+=['vn %.6f %.6f %.6f'%tuple(p) for p in n]
            oi+=['f '+' '.join('%d/%d/%d'%(int(i)+offset,int(i)+offset,int(i)+offset) for i in tri) for tri in f];offset+=len(v)
        open(os.path.join(OUT,'reliquary.obj'),'w',newline='\n').write('\n'.join(oi)+'\n')
        mt=[]
        for m in self.doc['materials']:
            rgb=m['pbrMetallicRoughness']['baseColorFactor'][:3];mt+=['newmtl '+m['name'],'Kd '+' '.join(str(round(x,6)) for x in rgb),'Ks .25 .25 .25','Ns 36']
            if m.get('emissiveFactor'):mt.append('Ke '+' '.join(map(str,m['emissiveFactor'])))
            mt.append('map_Kd textures/'+m['name']+'.png')
            mt.append('')
        open(os.path.join(OUT,'reliquary.mtl'),'w').write('\n'.join(mt))
        os.makedirs(os.path.join(OUT,'textures'),exist_ok=True)
        for name,png in self.texture_data:open(os.path.join(OUT,'textures',name+'.png'),'wb').write(png)
        with zipfile.ZipFile(os.path.join(OUT,'reliquary-obj.zip'),'w',zipfile.ZIP_DEFLATED) as z:
            for filename in ['reliquary.obj','reliquary.mtl']:z.write(os.path.join(OUT,filename),filename)
            for name,png in self.texture_data:z.writestr('textures/'+name+'.png',png)
        # Embed the preview geometry, making the viewer usable from file:// without a server.
        template=open(os.path.join(os.path.dirname(__file__),'soul_cart_viewer.html'),encoding='utf-8').read()
        preview={'parts':self.viewer,'materials':self.doc['materials'],'textures':['data:image/png;base64,'+base64.b64encode(png).decode() for name,png in self.texture_data]}
        open(os.path.join(OUT,'preview.html'),'w',encoding='utf-8').write(template.replace('/* MODEL_DATA */',json.dumps(preview,separators=(',',':'))))
        stats={'format':'glTF 2.0 / GLB','units':'metres','upAxis':'Y','sourceScale':SCALE,'meshCount':len(self.doc['meshes']),'materials':len(self.doc['materials']),'triangles':sum(len(p['i'])//3 for part in self.viewer for p in part['primitives']),'vertices':sum(len(p['p']) for part in self.viewer for p in part['primitives']),'glbBytes':len(glb),'animation':'Procession_Walk, 1.2 seconds, morph targets; no skeletal rig','trophyFamilies':soul_cart.KINDS,'defaultTrophies':['abomination','plagueMother','gravelord']}
        open(os.path.join(OUT,'manifest.json'),'w').write(json.dumps(stats,indent=2)+'\n');print(json.dumps(stats,indent=2))

def main():
    os.makedirs(OUT,exist_ok=True);ex=Export();poses=[soul_cart.body(i/4).prims for i in range(4)]
    # Static parts retain a consistent hierarchy; gait/rolling is exported as compatible morph targets.
    for part in ('Cart','Horse'):
        ids=[i for i,p in enumerate(poses[0]) if (p.tag=='horse')==(part=='Horse')]
        ex.mesh(part,[[pose[i] for i in ids] for pose in poses],animate=True)
    storage=ex.node('Alternate_Trophies',scale=[0,0,0],extras={'note':'Set scale to 1 and move a trophy to a HeadSocket to equip an alternate.'})
    for i,key in enumerate(soul_cart.KINDS):
        if i<3:
            point=soul_cart.body().points['head'+str(i)][0];tr=(BASIS@point*SCALE).tolist();socket=ex.node('HeadSocket_'+['Left','Centre','Right'][i],translation=tr)
            ex.mesh('Trophy_'+key,[soul_cart.head(key).prims],parent=socket)
            # The flattened preview and OBJ need the parent socket translation.
            ex.viewer[-1]['translation']=tr
            for n,(name,mat,v,norm,f,_) in enumerate(ex.obj):
                if name=='Trophy_'+key:ex.obj[n]=(name,mat,v,norm,f,np.asarray(tr))
        else:
            ex.mesh('Trophy_'+key,[soul_cart.head(key).prims],parent=storage);ex.viewer[-1]['hidden']=True
    ex.save()

if __name__=='__main__':main()
