"""Authored 3D demo assets. Reuses the game's bone/material kit, not baked sprite planes.
Run from any directory: python godot-demo/tools/build_assets.py
"""
from pathlib import Path
import sys,math,json,struct,copy,io,random
import numpy as np
from types import SimpleNamespace
from PIL import Image
ROOT=Path(__file__).resolve().parents[2];OUT=ROOT/'godot-demo/assets';OUT.mkdir(exist_ok=True)
sys.path.insert(0,str(ROOT/'tools/baker'))
from baker import Model,to_srgb
import bones,rig,export_soul_cart as E
from materials import MATS,fbm
T=math.tau
E.PALETTE.update(block=('#48464b',0,.92),dstone=('#393a3e',0,.95),rot=('#697064',0,.88),rubble=('#55504a',0,.95),hot=('#ad724b',0,.6),eye=('#839b65',0,.4))
TEX={}
SKULLS={key:np.load(Path(__file__).with_name('skull-'+key+'.npz')) for key in ['detail','troop']}
_original_primitive=E.primitive
def authored_primitive(p):
 return p.demo_arrays if hasattr(p,'demo_arrays') else _original_primitive(p)
E.primitive=authored_primitive

def png(a):
 b=io.BytesIO();Image.fromarray(a).save(b,'PNG');return b.getvalue()

def textures(name):
 if name in TEX:return TEX[name]
 size=384;y,x=np.mgrid[0:size,0:size];P=np.stack([x.ravel()/size*24,np.zeros(size*size),y.ravel()/size*32],axis=1)
 c={'P':P,'N':np.tile([0.,1.,0.],(len(P),1)),'cyl':np.zeros(len(P),bool),'L':P,'rad':np.ones(len(P)),'seed':27}
 rgb=MATS.get(name,MATS['bone'])(c)[0]
 if name=='bone':
  # Quiet ivory grain: large black marble veins made the old material look synthetic.
  grain=fbm(P*2.4,4,129)
  rgb=np.array([.50,.435,.32])[None,:]*(.83+.26*grain[:,None])
 if name=='iron':rgb=rgb*.72+.008
 if name in ('bone','wood','deck','iron'):rgb*=1.12
 if name in E.EMIT:
  color=E.PALETTE[name][0];rgb=np.tile([int(color[i:i+2],16)/255 for i in (1,3,5)],(len(P),1))**2.2
 albedo=(np.clip(to_srgb(rgb),0,1).reshape(size,size,3)*255+.5).astype(np.uint8)
 h=fbm(P*.7,4,78).reshape(size,size)
 if name in ('wood','deck'):h=.5*h+.16*np.sin(x*.65+np.sin(y*.035)*2)
 dy,dx=np.gradient(h);normal=np.stack([-dx*4,dy*4,np.ones_like(h)],axis=2);normal/=np.linalg.norm(normal,axis=2)[:,:,None]
 normal=((normal*.5+.5)*255).astype(np.uint8)
 rough=E.PALETTE.get(name,('#aaa',0,.8))[2]
 orm=np.stack([np.clip(.7+.35*h,0,1),np.clip(rough+(h-.5)*.18,.1,1),np.ones_like(h)*E.PALETTE.get(name,('',0,0))[1]],axis=2)
 TEX[name]=(png(albedo),png(normal),png((orm*255).astype(np.uint8)))
 return TEX[name]

class Export(E.Export):
 def __init__(self,name):
  super().__init__();self.doc['nodes'][0]['name']=name;self.name=name
  self.doc['asset']['generator']='Necromancer Defense Godot visual prototype — authored meshes'
 def image_texture(self,name,data):
  while len(self.data)%4:self.data.append(0)
  vi=len(self.doc['bufferViews']);self.doc['bufferViews'].append({'buffer':0,'byteOffset':len(self.data),'byteLength':len(data)});self.data.extend(data)
  ti=len(self.doc['textures']);self.doc['images'].append({'name':name,'bufferView':vi,'mimeType':'image/png'});self.doc['textures'].append({'sampler':0,'source':ti});return ti
 def add_material(self,name):
  i=len(self.doc['materials']);a,n,o=textures(name);m=E.material(name)
  m['pbrMetallicRoughness']['baseColorFactor']=[1,1,1,1]
  m['pbrMetallicRoughness']['baseColorTexture']={'index':self.image_texture(name+'_albedo',a)}
  m['pbrMetallicRoughness']['metallicRoughnessTexture']={'index':self.image_texture(name+'_orm',o)}
  # The ORM already contains the actual metallic/roughness values.
  m['pbrMetallicRoughness']['metallicFactor']=1;m['pbrMetallicRoughness']['roughnessFactor']=1
  m['normalTexture']={'index':self.image_texture(name+'_normal',n),'scale':.45}
  if name in E.EMIT:m['emissiveFactor']=[v*.7 for v in E.EMIT[name]]
  self.mats[name]=i;self.doc['materials'].append(m)
 def save(self):
  self.doc['buffers']=[{'byteLength':len(self.data)}]
  j=json.dumps(self.doc,separators=(',',':')).encode();j+=b' '*((-len(j))%4);b=bytes(self.data);b+=b'\0'*((-len(b))%4)
  glb=struct.pack('<III',0x46546c67,2,12+8+len(j)+8+len(b))+struct.pack('<II',len(j),0x4e4f534a)+j+struct.pack('<II',len(b),0x004e4942)+b
  (OUT/(self.name+'.glb')).write_bytes(glb)
  triangles=sum(self.doc['accessors'][p['indices']]['count']//3 for m in self.doc['meshes']for p in m['primitives'])
  print(self.name,triangles,'triangles',len(glb),'bytes',flush=True)
  return {'triangles':triangles,'bytes':len(glb),'materials':len(self.mats)}

def ring(m,x,y,z,r,d=3,mat='iron',n=20):
 for i in range(n):
  a=i/n*T;b=(i+1)/n*T;bones.limb(m,(x,y+r*math.cos(a),z+r*math.sin(a)),(x,y+r*math.cos(b),z+r*math.sin(b)),d,mat=mat)

def skull(m,pos,s=1,rz=0,eyes='ley'):
 # Anatomical CC0 skull, with separate close-up and crowd LODs.
 a=SKULLS['detail' if s>=3 else 'troop']
 with m.group(pos,rz=rz):
  R,o,_=m._stack[-1]
  v=(a['v']*s+np.array([0,0,s]))@R.T+o
  n=a['n']@R.T
  m.prims.append(SimpleNamespace(mat='bone',visible=True,demo_arrays=(v@E.BASIS.T*.02,n@E.BASIS.T,a['f'],a['uv'])))
 return

def gem(m,c,r=9,mat='violet'):
 x,y,z=c;m.cone((x,y,z+r*.25),r,r*2,.02,mat);m.cone((x,y,z-r*.65),r,r*.8,.02,mat,rot=(180,0,0))

def plank(m,c,size):
 m.box(c,size,'wood')
 # Blackened iron bands and modelled rivets catch light in close-up.
 x,y,z=c;sx,sy,sz=size
 if sx>sy:
  for xx in [-sx*.38,sx*.38]:m.sphere((x+xx,y+sy*.52,z),1.2,'iron')

def wheel(m,x,y,z,r=34):
 with m.group((x,y,z),layer='wheel'):
  m.cyl((0,0,0),r*2,16,'wood',rot=(90,0,0));m.cyl((0,math.copysign(9,y),0),r*.6,2,'iron',rot=(90,0,0))
  for k in range(12):
   a=k/12*T;b=(k+1)/12*T
   bones.limb(m,(r*math.cos(a),math.copysign(9,y),r*math.sin(a)),(r*math.cos(b),math.copysign(9,y),r*math.sin(b)),5,mat='iron')
   if k%2==0:bones.limb(m,(0,math.copysign(10,y),0),(r*.85*math.cos(a),math.copysign(10,y),r*.85*math.sin(a)),4,mat='wood')
  m.cone((0,math.copysign(15,y),0),10,12,.2,'iron',rot=(math.copysign(-90,y),0,0))

def cannon(m,origin,scale=1):
 with m.group(origin):
  L=95*scale;R=22*scale
  for i in range(16):
   a=i/16*T
   with m.group((0,0,0),rx=i/16*360):m.box((L*.32,R,0),(L,5*scale,8*scale),'iron')
  for x in [-L*.15,L*.22,L*.7]:ring(m,x,0,0,R+2*scale,5*scale)
  m.cyl((-L*.2,0,0),R*1.7,4,'void',rot=(0,90,0));m.sphere((-L*.1,0,0),R*1.5,'violet')
  for s in [-1,1]:bones.tusk(m,(L*.4,s*R,8),-s*25,42*scale,.7,7*scale,9,1.2)

def character(ph=0,kind='skeleton'):
 m=Model(kind);zombie=kind=='zombie';mage=kind=='mage';s=math.sin(ph*T);bob=abs(math.sin(ph*T))*1.0
 # Locomotion is actual geometry/morph targets: bent legs, counter-swinging arms and a weighted torso.
 hip=np.array([0.,0.,43+bob]);m.box(tuple(hip),(12,15,8),'rot' if zombie else 'iron')
 for side in [-1,1]:
  gait=math.sin(ph*T+(0 if side>0 else math.pi));foot=np.array([gait*12,side*6.,3+max(0,-gait)*7])
  knee=np.array([gait*6+3,side*6.,23+bob]);upper=hip+np.array([0,side*5,0])
  for a,b in [(upper,knee),(knee,foot)]:bones.limb(m,a,b,4.6 if zombie else 3.2,3 if zombie else 2.4,mat='rot' if zombie else 'bone')
  m.sphere(knee,5 if zombie else 4,'rot' if zombie else 'bone');m.box(tuple(foot+np.array([3.,0,-1])),(11,5,4),'iron' if not zombie else 'hide')
 chest=hip+np.array([5.,0.,20]);m.sphere(tuple(chest),(17,21,26),'rot' if zombie else 'void')
 bones.spine(m,tuple(hip+[-4,0,2]),tuple(chest+[-5,0,12]),6,3,.8)
 if not zombie:
  for j in range(5):
   for side in [-1,1]:bones.chain(m,[(1,0,70-j*4+bob),(9,side*10,69-j*4+bob),(12,side*5,67-j*4+bob)],1.7,1.3)
  bones.limb(m,(12,0,71+bob),(12,0,49+bob),2.2)
  for side in [-1,1]:m.sphere((0,side*11,71+bob),(12,11,9),'iron');m.box((4,side*12,70+bob),(8,4,3),'gold')
  # A split, folded tabard and cape with a restrained purple/red silhouette.
  for k in range(5):
   y=(k-2)*3.4;m.box((8+math.sin(ph*T+k*.2),y,39),(1.5,4,20),'vcloth')
   m.box((-9-s*1.5,y,52),(1.5,4,34),'vcloth')
 skull(m,(7+s*.5,0,83+bob),1.45,eyes='ember' if zombie else 'ley')
 if mage:
  # Open cloth hood, not a wizard's pointed hat; follows the concept's cowled mages.
  v=[];f=[]
  for row in range(13):
   theta=.84+row/12*(math.pi-.84)
   for col in range(33):
    a=col/32*T;v.append((3+11*math.cos(theta),12*math.sin(theta)*math.sin(a),83+bob+14*math.sin(theta)*math.cos(a)))
  for row in range(12):
   for col in range(32):
    i=row*33+col;j=i+33;f.extend([(i,j,i+1),(i+1,j,j+1)])
  v=np.array(v);f=np.array(f,dtype=np.uint32);n=np.zeros_like(v)
  for face in f:
   normal=np.cross(v[face[1]]-v[face[0]],v[face[2]]-v[face[0]]);n[face]+=normal
  n/=np.maximum(np.linalg.norm(n,axis=1)[:,None],1e-9)
  uv=np.column_stack([v[:,1]/24+.5,v[:,2]/30])
  m.prims.append(SimpleNamespace(mat='vcloth',visible=True,demo_arrays=(v@E.BASIS.T*.02,n@E.BASIS.T,f,uv)))
  m.cone((0,0,26+bob),31,49,.44,'vcloth',dy=34)
 for side in [-1,1]:
  shoulder=np.array([3.,side*12.,69+bob]);hand=np.array([13-s*side*7,side*16.,43+bob]);elbow=(shoulder+hand)/2+np.array([-4,side*3,0])
  if mage and side==-1:hand=np.array([23.,-14.,67+bob]);elbow=(shoulder+hand)/2+[-4,-3,-2]
  for a,b in [(shoulder,elbow),(elbow,hand)]:bones.limb(m,a,b,4 if zombie else 2.9,2.2,mat='rot' if zombie else 'bone')
  m.sphere(hand,4,'rot' if zombie else 'bone')
  if side==1 and not mage:
   bones.limb(m,hand,hand+[0,0,50],1.4,mat='wood');m.cone(tuple(hand+[0,0,53]),5,17,.02,'iron')
  elif side==1:
   bones.limb(m,hand+[0,0,-25],hand+[0,0,57],2,mat='wood');gem(m,tuple(hand+[0,0,64]),6)
  elif not mage and not zombie:
   # Kite shield at the outer hand; a recognisable troop silhouette at RTS distance.
   outline=[(0,-10,15),(2,10,15),(4,12,-4),(2,0,-22),(0,-12,-4)]
   v=np.array(outline)+hand+[3,-2,0];f=np.array([(0,1,2),(0,2,4),(2,3,4)],dtype=np.uint32)
   n=np.tile([1.,0.,0.],(len(v),1));uv=v[:,1:]*.03
   m.prims.append(SimpleNamespace(mat='vcloth',visible=True,demo_arrays=(v@E.BASIS.T*.02,n@E.BASIS.T,f,uv)))
   for i in range(len(v)):bones.limb(m,v[i],v[(i+1)%len(v)],1.4,mat='gold')
 if zombie:
  for side in [-1,1]:m.box((-1,side*9,56+bob),(8,2,28),'cloth',rot=(side*7,0,0))
 return m

def export_model(name,model,animated=False):
 ex=Export(name)
 if animated:ex.mesh(name,[character(i/4,name).prims for i in range(4)],animate=True)
 else:ex.mesh(name,[model.prims])
 return ex.save()

def export_necromancer():
 source=Path(__file__).with_name('necromancer-source.json');data=json.loads(source.read_text())
 ex=Export('necromancer');aliases={'robe':'vcloth','lining':'cloth','socket':'void','brass':'gold','steel':'iron','eye':'ley','gem':'violet'}
 for part in data['parts']:
  if part['mat']in('stage','rune'):continue
  mat=aliases.get(part['mat'],part['mat'])
  if mat not in ex.mats:ex.add_material(mat)
  v=np.array(part['p']);n=np.array(part['n']);f=np.array(part['i'],dtype=np.uint32)
  # Replace the earlier cinematic face's sphere/box assembly with a recessed sculpt.
  faces=f.reshape(-1,3);centres=v[faces].mean(axis=1)
  head=(centres[:,1]>1.51)&(centres[:,1]<1.84)&(np.abs(centres[:,2])<.12)
  if part['mat'] in ('socket','eye'):faces=faces[~head]
  elif part['mat']=='bone':faces=faces[~(head&(centres[:,0]>.12))]
  f=faces.ravel()
  uv=np.column_stack([np.arctan2(v[:,2],v[:,0])/T+.5,v[:,1]/2])
  prim={'attributes':{'POSITION':ex.array(v,target=34962,bounds=True),'NORMAL':ex.array(n,target=34962),'TEXCOORD_0':ex.array(uv,kind='VEC2',target=34962)},'indices':ex.array(f,kind='SCALAR',dtype='<u4',target=34963),'material':ex.mats[mat]}
  mi=len(ex.doc['meshes']);ex.doc['meshes'].append({'name':part['mat'],'primitives':[prim]});ex.node(part['mat'],mesh=mi)
 a=SKULLS['detail'];v=a['v']@E.BASIS.T*.023+np.array([.10,1.665,0]);n=a['n']@E.BASIS.T
 prim={'attributes':{'POSITION':ex.array(v,target=34962,bounds=True),'NORMAL':ex.array(n,target=34962),'TEXCOORD_0':ex.array(a['uv'],kind='VEC2',target=34962)},'indices':ex.array(a['f'].ravel(),kind='SCALAR',dtype='<u4',target=34963),'material':ex.mats['bone']}
 mi=len(ex.doc['meshes']);ex.doc['meshes'].append({'name':'Sculpted face','primitives':[prim]});ex.node('Sculpted face',mesh=mi)
 return ex.save()

def main():
 manifest=json.loads((OUT/'manifest.json').read_text()) if (OUT/'manifest.json').exists() else {}
 from concept_models import build
 concept_tower,concept_tank=build(globals())
 # The tank now has its own Blender authoring and PBR pipeline, build_tank.py.
 for name,builder in [('siege_tower',concept_tower)]:manifest[name]=export_model(name,builder())
 # Armoured skeletons are now exported with their joint rig by tank_crew.py.
 for name in ['mage','zombie']:manifest[name]=export_model(name,None,True)
 manifest['necromancer']=export_necromancer()
 (OUT/'manifest.json').write_text(json.dumps(manifest,indent=2))
 # Shared ground textures for the real-time terrain material.
 for name in ['dstone','wood','bone']:
  for suffix,data in zip(['albedo','normal','orm'],textures(name)):(OUT/(name+'_'+suffix+'.png')).write_bytes(data)
 print('ASSETS READY',flush=True)
if __name__=='__main__':main()
