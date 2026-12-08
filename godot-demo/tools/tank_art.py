"""Reference-driven Bonebreaker sculpture, ornament and heraldry.
All shapes are real solid meshes in metres (X forward, Z up).
"""
import math, json, struct
from pathlib import Path
import bpy
from mathutils import Vector

def bind(api):
 globals().update({k:api[k] for k in ['mesh','bone','box','sphere','cylinder','torus','rivet','thick_patch','catmull','all_objects','M','ROOT','OUT']})
 for name,color,metal,rough,emit in [
  ('SteelEdge',(.21,.235,.26,1),.85,.44,0),('Crease',(.065,.046,.025,1),0,1,0),
  ('Ink',(.48,.37,.19,1),.05,.9,0),('Leather',(.065,.035,.021,1),0,.95,0),('Plasma',(.42,.045,.8,1),0,.2,2.0),
  ('CrystalDark',(.035,.009,.10,1),.22,.19,.18),('CrystalMid',(.105,.018,.24,1),.18,.15,.23),
  ('CrystalLight',(.19,.045,.36,1),.12,.22,.3),('CrystalEdge',(.32,.16,.53,1),.25,.2,.5)]:
  mat=bpy.data.materials.new(name);mat.use_nodes=True;bs=mat.node_tree.nodes.get('Principled BSDF')
  bs.inputs['Base Color'].default_value=color;bs.inputs['Metallic'].default_value=metal;bs.inputs['Roughness'].default_value=rough
  if emit:bs.inputs['Emission Color'].default_value=color;bs.inputs['Emission Strength'].default_value=emit
  M[name]=mat

def plate_rib(name,points,width=.20,depth=.08,taper=False):
 path=catmull(points,6);profile=[(-1,-.3),(-1,.25),(-.85,.7),(-.4,.93),(0,1.25),(.4,.93),(.85,.7),(1,.25),(1,-.3),(.65,-.65),(-.65,-.65)]
 v=[];uv=[];f=[];count=len(profile)
 for i,p in enumerate(path):
  t=i/(len(path)-1);direction=(path[min(i+1,len(path)-1)]-path[max(0,i-1)]).normalized()
  across=Vector((1,0,0));across=(across-direction*across.dot(direction)).normalized()
  normal=across.cross(direction).normalized()
  if normal.z<0:normal=-normal
  swell=(.85+.25*math.cos(t*math.tau)+.15*math.sin(t*9))
  if taper:swell=max(.015,1-t)**.7
  for k,(a,b) in enumerate(profile):
   chip=.012*math.sin(t*71+k*2.7)*abs(a)**4
   q=p+across*(a*width*swell+chip)+normal*(b*depth*(.9+.1*math.sin(t*39)))
   v.append(q);uv.append((k/count,t))
 for i in range(len(path)-1):
  for k in range(count):a=i*count+k;b=i*count+(k+1)%count;f.append((a,b,b+count,a+count))
 f.extend([tuple(reversed(range(count))),tuple(range(len(v)-count,len(v)))])
 return mesh(name,v,f,'Ivory',smooth=True,uv=uv)

def vertebra(x,z):
 outline=[(-.30,-.18),(-.26,-.38),(-.13,-.43),(-.02,-.21),(.15,-.15),(.33,0),(.15,.15),(-.02,.21),(-.13,.43),(-.26,.38),(-.30,.18),(-.19,0)]
 points=catmull([(a,b,0)for a,b in outline]+[(outline[0][0],outline[0][1],0)],3)[:-1]
 v=[];uv=[];f=[];n=len(points)
 for r,h in [(0.03,.14),(.45,.115),(.83,.065),(1,0),(1,-.055),(.45,-.075)]:
  for i,p in enumerate(points):
   a=i/n*math.tau
   v.append((x+p.x*r,p.y*r,z+h+.007*math.sin(a*5)*r));uv.append((p.x*r+.5,p.y*r+.5))
 for ring in range(5):
  for k in range(n):a=ring*n+k;b=ring*n+(k+1)%n;f.append((a,b,b+n,a+n))
 f.extend([tuple(reversed(range(n))),tuple(range(len(v)-n,len(v)))])
 mesh('Carved overlapping vertebra',v,f,'Ivory',smooth=True,uv=uv)

def crest(center,side,size=.18):
 x,y,z=center
 # Elongated death mask, forked jaw and crown rather than a pirate skull icon.
 outline=[(-.30,.20),(-.40,.03),(-.27,-.12),(-.17,-.19),(-.13,-.40),(0,-.28),(.13,-.40),(.17,-.19),(.27,-.12),(.40,.03),(.30,.20),(.14,.29),(0,.22),(-.14,.29)]
 pts=[(x+a*size,y,z+b*size)for a,b in outline]
 mesh('Ossuary death crest',pts,[tuple(range(len(pts)))],'Ink',smooth=False)
 for s in [-1,1]:
  eye=[(x+s*.06*size,y+side*.003,z+.10*size),(x+s*.26*size,y+side*.003,z+.12*size),(x+s*.19*size,y+side*.003,z-.02*size)]
  mesh('Crest hollow eye',eye,[(0,1,2)],'Black',smooth=False)
  bone('Crest crown stroke',[(x+s*.10*size,y,z+.25*size),(x+s*.22*size,y,z+.48*size),(x+s*.35*size,y,z+.33*size)],.012*size,.012*size,steps=2,mat='Ink')
  bone('Crest descending flourish',[(x+s*.24*size,y,z-.08*size),(x+s*.46*size,y,z-.19*size),(x+s*.32*size,y,z-.49*size)],.012*size,.012*size,steps=2,mat='Ink')

def build_hull():
 for i in range(10):
  x=-2.15+i*.43;height=2.52-(x+2.15)*.15
  # The Bezier centre is a control point; solve it so the actual roof seats the ribs.
  rows=[[(xx,-1.32,1.50),(xx,0,2*height-1.50),(xx,1.32,1.50)]for xx in [x-.25,x,x+.25]]
  thick_patch('Interlocking black iron roof shingle',rows,.085,'Iron')
  edge=[]
  for j in range(13):
   t=j/12;y=-1.32+2.64*t;z=(1-t)**2*1.50+2*t*(1-t)*(2*height-1.50)+t*t*1.50
   edge.append((x+.245,y,z+.012))
  bone('Rubbed steel shingle lip',edge,.012,.010,steps=1,sides=6,mat='SteelEdge')
  for j in [1,3,5,7,9,11]:
   p=Vector(edge[j]);p.x-=.06;rivet(p,.026)
 for i,x in enumerate([-1.95,-1.35,-.75,-.15,.45,1.05,1.63]):
  h=2.52-(x+2.15)*.15
  for s in [-1,1]:
   plate_rib('Broad curved carapace rib',[(x-.18,0,h+.065),(x-.07,s*.43,h+.01),(x+.10,s*.91,h-.24),(x+.21,s*1.23,1.79),(x+.32,s*1.34,1.52)],.23,.07)
   if i%2==0:
    plate_rib('Rib flared hook',[(x+.14,s*1.16,1.85),(x+.34,s*1.33,1.71),(x+.49,s*1.40,1.55)],.12,.06,True)
  vertebra(x,h+.16)
 # Straps tie the armour into the chassis and give the surfaces scale.
 for s in [-1,1]:
  for x in [-2.0,-.8,.4,1.6]:
   box('Pinned ledge brace',(x,s*2.27,1.41),(.18,.06,.29),'Iron')
   for z in [1.34,1.48]:rivet((x,s*2.31,z),.030)
  for x in [-2.30,-1.55,-.8,-.05,.7,1.45,2.20]:
   for z in [1.61,2.19]:
    cylinder('Handrail iron binding',(x-.11,s*2.22,z),(x+.11,s*2.22,z),.075,'Iron',12)
    rivet((x,s*2.30,z),.022)

def build_reactor():
 center=Vector((-1.55,0,0));n=7;v=[];f=[]
 sections=[(2.42,.32,0),(2.67,.43,.06),(3.12,.29,-.02),(3.49,.015,-.13)]
 for ring,(z,r,off) in enumerate(sections):
  for k in range(n):
   a=k/n*math.tau+.07*ring;rr=r*(1+.12*math.sin(k*3.1));v.append((-1.55+off+math.cos(a)*rr,math.sin(a)*rr,z+.035*math.cos(k*2)))
 for ring in range(3):
  for k in range(n):a=ring*n+k;b=ring*n+(k+1)%n;f.extend([(a,b,b+n),(a,b+n,a+n)])
 crystal=mesh('Uneven quartz soul reactor',v,f,'CrystalMid',smooth=False)
 for name in ['CrystalDark','CrystalLight']:crystal.data.materials.append(M[name])
 for i,p in enumerate(crystal.data.polygons):p.material_index=(i*7+i//3)%3
 for k in [0,2,4,6]:
  pts=[v[ring*n+k]for ring in range(4)]
  bone('Quartz catching edge',pts,.004,.004,steps=1,sides=4,mat='CrystalEdge')
 for z,r in [(2.45,.54),(3.03,.37)]:
  for k in range(8):
   a=k/8*math.tau;b=(k+1)/8*math.tau
   cylinder('Octagonal reactor iron collar',(-1.55+math.cos(a)*r,math.sin(a)*r,z),(-1.55+math.cos(b)*r,math.sin(b)*r,z),.060,'Iron',6)
   rivet((-1.55+math.cos(a)*(r+.025),math.sin(a)*(r+.025),z+.055),.031)
 for k in range(8):
  a=k/8*math.tau
  bone('Plated furnace cage',[(-1.55+math.cos(a)*.52,math.sin(a)*.52,2.43),(-1.55+math.cos(a)*.45,math.sin(a)*.45,2.74),(-1.55+math.cos(a)*.29,math.sin(a)*.29,3.12)],.070,.048,mat='Iron')
 for s in [-1,1]:
  plate_rib('Swept reactor antler',[(-1.64,s*.61,2.42),(-1.78,s*.71,2.71),(-1.76,s*.69,2.99),(-1.58,s*.58,3.19)],.13,.09,True)

def build_cannon():
 z=1.94
 cylinder('Buried cannon breech',(.24,0,z),(1.08,0,z),.47,'Iron',20)
 v=[];uv=[];f=[];n=32
 for x,r in [(.92,.43),(1.80,.37),(2.31,.40),(2.37,.30),(1.65,.27)]:
  for k in range(n+1):a=k/n*math.tau;v.append((x,math.cos(a)*r,z+math.sin(a)*r));uv.append((k/n,(x-.92)/1.45))
 for ring in range(4):
  for k in range(n):a=ring*(n+1)+k;f.append((a,a+1,a+n+2,a+n+1))
 mesh('RecoilBarrel',v,f,'Iron',smooth=True,uv=uv)
 for x,r in [(1.01,.44),(1.57,.40),(2.28,.415)]:
  # Broad forged hoops with silver rubbed edges and individually modelled fasteners.
  for k in range(12):
   a=k/12*math.tau;b=(k+1)/12*math.tau
   p=(x,math.cos(a)*r,z+math.sin(a)*r);q=(x,math.cos(b)*r,z+math.sin(b)*r)
   cylinder('Faceted cannon binding',p,q,.057,'Iron',6)
   rivet((x,math.cos(a)*(r+.05),z+math.sin(a)*(r+.05)),.029)
  for xx in [x-.045,x+.045]:torus('Cannon polished lip',(xx,0,z),r,.013,'SteelEdge')
 for s in [-1,1]:
  plate_rib('Breech skeletal saddle',[(.55,s*.38,1.59),(.63,s*.59,1.96),(.98,s*.47,2.28),(1.32,s*.26,2.34)],.14,.07,True)
  plate_rib('Ivory muzzle jaw',[(2.00,s*.31,1.65),(2.17,s*.48,1.93),(2.10,s*.35,2.25),(1.93,s*.12,2.34)],.105,.055,True)
 # Three-dimensional soul filaments sit inside the bore, not on a muzzle card.
 for j in range(3):
  pts=[]
  for k in range(14):
   t=k/13;a=t*math.tau*1.3+j*math.tau/3;r=.18*(1-.65*t)
   pts.append((1.90+t*.25,math.cos(a)*r,z+math.sin(a)*r))
  bone('Contained soul filament',pts,.011,.007,steps=1,sides=5,mat='Plasma')
 sphere('Soul aperture heart',(2.10,0,z),(.035,.055,.055),'Plasma',12)

def build_prow():
 start=len(all_objects)
 for s in [-1,1]:
  thick_patch('Skull frontal brow',[
   [(1.88,s*.09,1.62),(1.91,s*.53,1.82),(1.86,s*1.03,1.55)],
   [(2.21,s*.16,1.32),(2.31,s*.58,1.75),(2.18,s*1.11,1.48)],
   [(2.48,s*.28,1.12),(2.55,s*.65,1.50),(2.42,s*1.02,1.37)]],.14)
  plate_rib('Orbital cheek arch',[(2.43,s*1.03,1.31),(2.62,s*.91,1.05),(2.77,s*.64,.99),(2.77,s*.37,1.13)],.105,.09)
  plate_rib('Scalloped temple blade',[(1.82,s*1.05,1.47),(1.98,s*1.25,1.43),(2.31,s*1.29,1.10),(2.66,s*1.10,.72),(2.97,s*.91,.38)],.19,.075,True)
  plate_rib('Swept eyebrow horn',[(1.84,s*.98,1.50),(1.86,s*1.09,1.83),(1.69,s*1.13,2.10),(1.44,s*1.04,2.24)],.14,.10,True)
  plate_rib('Mandible forward tusk',[(2.39,s*.97,1.03),(2.63,s*1.03,.78),(2.91,s*.95,.48),(3.17,s*.78,.28)],.12,.085,True)
 # A broad forehead divides into short nasal teeth; no long bird-like beak.
 thick_patch('Skull frontal keel',[
  [(1.91,-.20,1.67),(1.98,0,1.88),(1.91,.20,1.67)],
  [(2.30,-.29,1.42),(2.42,0,1.68),(2.30,.29,1.42)],
  [(2.64,-.23,1.03),(2.82,0,1.28),(2.64,.23,1.03)],
  [(2.91,-.13,.57),(3.02,0,.76),(2.91,.13,.57)]],.12)
 for s in [-1,1]:
  plate_rib('Split nasal fang',[(2.68,s*.10,.99),(2.86,s*.13,.68),(3.06,s*.105,.38),(3.11,s*.09,.22)],.075,.065,True)
 # Remesh only the bone mask. This joins the sculpted arches into solid bone
 # while preserving the actual empty socket openings.
 parts=all_objects[start:]
 bpy.ops.object.select_all(action='DESELECT')
 for o in parts:o.select_set(True)
 parts[0].data=parts[0].data.copy();bpy.context.view_layer.objects.active=parts[0];bpy.ops.object.join();mask=bpy.context.object
 bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
 remesh=mask.modifiers.new('Continuous skull sculpture','REMESH');remesh.mode='VOXEL';remesh.voxel_size=.025;remesh.use_smooth_shade=True
 bpy.ops.object.modifier_apply(modifier=remesh.name)
 smooth=mask.modifiers.new('Bone surface polish','SMOOTH');smooth.factor=.55;smooth.iterations=3;bpy.ops.object.modifier_apply(modifier=smooth.name)
 # Voxel remeshing generates fresh surface topology; use actual three-axis UVs.
 while mask.data.uv_layers:mask.data.uv_layers.remove(mask.data.uv_layers[0])
 mask.data['atlas_mapped']=False
 bpy.ops.object.mode_set(mode='EDIT');bpy.ops.mesh.select_all(action='SELECT');bpy.ops.uv.smart_project(angle_limit=.9,island_margin=.01);bpy.ops.object.mode_set(mode='OBJECT')
 for loop in mask.data.uv_layers.active.data:loop.uv=(.025+loop.uv.x*.45,.525+loop.uv.y*.45)
 mask.data['atlas_mapped']=True;mask.name='Continuous carved beast skull';all_objects[start:]=[mask]
 for s in [-1,1]:
  sphere('Recessed orbital shadow',(2.43,s*.66,1.23),(.035,.22,.10),'Black',16)
  bone('Recessed curved soul fire',[(2.49,s*.51,1.21),(2.52,s*.65,1.26),(2.48,s*.80,1.27)],.014,.009,steps=3,sides=6,mat='Eye')

def finish_details():
 for s in [-1,1]:
  for x in [-1.55,0,1.45]:
   crest((x,s*2.35,1.91),s,.32)
  # Metal fender plates enclose the mechanism and carry more obvious rivet work.
  for x in [-2.18,-1.48,-.78,-.08,.62,1.32,2.02]:
   box('Track upper side skirt',(x,s*2.21,1.16),(.62,.12,.31),'Iron')
   for dx in [-.24,.24]:rivet((x+dx,s*2.29,1.18),.035)
   cylinder('Fender rubbed edge',(x-.29,s*2.29,1.32),(x+.29,s*2.29,1.32),.012,'SteelEdge',6)

def finalize_glb(path):
 data=path.read_bytes();size=struct.unpack_from('<I',data,12)[0];doc=json.loads(data[20:20+size]);binary=data[20+size+8:]
 # Blender's multiply-node exporter does not retain these constant tints.
 tints={'Ivory':[.72,.72,.69,1],'Iron':[.58,.64,.72,1],'Oak':[.70,.62,.53,1],'Cloth':[.55,.42,.94,1]}
 for mat in doc['materials']:
  if mat['name'] in tints:mat['pbrMetallicRoughness']['baseColorFactor']=tints[mat['name']]
 j=json.dumps(doc,separators=(',',':')).encode();j+=b' '*((-len(j))%4)
 result=struct.pack('<III',0x46546c67,2,12+8+len(j)+8+len(binary))+struct.pack('<II',len(j),0x4e4f534a)+j+struct.pack('<II',len(binary),0x004e4942)+binary
 path.write_bytes(result)
