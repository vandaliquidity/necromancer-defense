"""Complete skeletal gripping hands and solid, bevelled medieval weapons.
Dimensions are metres. Every digit is connected to the carpus and has separate
phalanges; weapons pass through the actual grip centre.
"""
import math
import bpy
from mathutils import Vector

def bind(api):
 globals().update({k:api[k] for k in ['mesh','bone','sphere','cylinder','box','M']})
 for name,color,rough in [('BladeSteel',(.36,.40,.45,1),.38),('HonedEdge',(.62,.66,.70,1),.28)]:
  mat=bpy.data.materials.new(name);mat.use_nodes=True;p=mat.node_tree.nodes.get('Principled BSDF')
  p.inputs['Base Color'].default_value=color;p.inputs['Metallic'].default_value=.62 if name=='BladeSteel' else .75;p.inputs['Roughness'].default_value=rough;M[name]=mat

def frame(grip,axis):
 g=Vector(grip);d=Vector(axis).normalized();n=Vector((-1,0,0));n=(n-d*n.dot(d)).normalized();b=d.cross(n).normalized()
 return g,d,n,b

def wrist(grip,axis):
 g,d,n,b=frame(grip,axis)
 return g+n*.073-d*.008

def hand(grip,axis,label):
 g,d,n,b=frame(grip,axis);w=wrist(grip,axis)
 # Eight carpal bones and the paired radius/ulna contact are visible at the wrist.
 for row in range(2):
  for col in range(4):
   p=w-n*(.006+row*.013)+d*((col-1.5)*.015)
   sphere(label+' carpal',p,(.009,.008,.007),'Ivory',10)
 for finger,offset in enumerate([.038,.013,-.013,-.038]):
  base=w+d*(offset*.66)-n*.008
  mcp=g+n*.031+d*offset
  bone(label+' metacarpal '+str(finger+1),[base,(base+mcp)*.5+b*.003,mcp],.0078 if finger<3 else .0068,.0065,steps=3,sides=12)
  angles=[0,1.02,2.08,3.02]
  points=[]
  for k,a in enumerate(angles):
   radius=.030-(.002 if finger==3 else 0)-k*.001
   points.append(g+(n*math.cos(a)+b*math.sin(a))*radius+d*(offset-k*.0015))
  sphere(label+' MCP knuckle',mcp,(.010,.009,.009),'Ivory',10)
  for k in range(3):
   a=points[k];end=points[k+1];mid=(a+end)*.5
   bone(label+' digit '+str(finger+1)+' phalanx '+str(k+1),[a,mid,end],.0070-k*.0008,.0062-k*.0007,steps=3,sides=12)
   if k<2:sphere(label+' interphalangeal joint',end,(.008-k*.001,.007-k*.001,.007-k*.001),'Ivory',10)
  sphere(label+' fingertip',points[-1],(.005,.005,.005),'Ivory',8)
 # Opposable thumb: saddle joint, metacarpal, proximal and distal phalanx.
 points=[w+d*.027-b*.020,g+n*.024-b*.036+d*.040,g-n*.005-b*.032+d*.032,g-n*.024-b*.016+d*.020]
 for k in range(3):
  bone(label+' thumb bone '+str(k+1),[points[k],(points[k]+points[k+1])*.5,points[k+1]],.009-k*.0013,.0075-k*.0010,steps=2,sides=8)
  sphere(label+' thumb joint',points[k],(.010-k*.001,.009-k*.001,.009-k*.001),'Ivory',10)
 return w

def binding(grip,axis,length=.12,radius=.020):
 g,d,n,b=frame(grip,axis)
 cylinder('Leather weapon grip',g-d*length/2,g+d*length/2,radius,'Leather',12)
 points=[]
 for k in range(81):
  t=k/80;a=t*math.tau*8
  points.append(g+d*(t-.5)*length+(n*math.cos(a)+b*math.sin(a))*(radius+.0015))
 bone('Individual spiral leather turns',points,.0018,.0018,steps=1,sides=5,mat='Leather')
 for s in [-1,1]:cylinder('Grip end binding',g+d*(s*length/2-.004),g+d*(s*length/2+.004),radius+.003,'Iron',12)

def spear(grip,axis):
 g,d,n,b=frame(grip,axis);base=g-d*.73;socket=g+d*.87
 verts=[];uv=[];faces=[]
 for t in [0,1]:
  for k in range(13):
   a=k/12*math.tau;verts.append(base+d*((socket-base).length*t)+(n*math.cos(a)+b*math.sin(a))*.0175);uv.append((k/12,t))
 for k in range(12):faces.append((k,k+1,k+14,k+13))
 mesh('Longitudinally grained ash shaft',verts,faces,'Oak',smooth=True,uv=uv)
 binding(g,d,.12,.020)
 cylinder('Tapered steel spear socket',socket-d*.145,socket+d*.025,.025,'Iron',16,r2=.0175)
 for t in [-.13,-.02]:
  cylinder('Socket binding band',socket+d*(t-.007),socket+d*(t+.007),.028,'BladeSteel',16)
  sphere('Spear socket retaining pin',socket+d*t+n*.028,(.005,.005,.005),'HonedEdge',8)
 sections=[(0,.021,.008),(.045,.047,.014),(.105,.058,.016),(.20,.035,.012),(.295,.012,.006),(.34,0,0)]
 verts=[];uv=[];faces=[]
 for t,w,h in sections:
  for k,(u,v) in enumerate([(-1,0),(0,1),(1,0),(0,-1)]):verts.append(socket+d*t+b*(u*w)+n*(v*h));uv.append((k/4,t/.34))
 for j in range(len(sections)-1):
  for k in range(4):a=j*4+k;q=j*4+(k+1)%4;faces.append((a,q,q+4,a+4))
 blade=mesh('Solid diamond section spearhead',verts,faces,'BladeSteel',smooth=False,uv=uv)
 blade.data.materials.append(M['HonedEdge'])
 for i,p in enumerate(blade.data.polygons):p.material_index=1 if i%4 in(0,2) else 0
 for s in [-1,1]:
  edge=[socket+d*t+b*(s*w) for t,w,h in sections]
  bone('Sharpened spear edge',edge,.0015,.0015,steps=1,sides=4,mat='HonedEdge')
 # Dark, narrow forged groove below the raised central ridge.
 for s in [-1,1]:
  pts=[socket+d*t+n*h+b*(s*.006)for t,w,h in sections[1:4]]
  bone('Spearhead fuller etch',pts,.001,.001,steps=2,sides=4,mat='Crease')
 cylinder('Spear iron butt ferrule',base-d*.035,base+d*.065,.021,'Iron',12)
 sphere('Spear butt cap',base-d*.035,(.022,.022,.020),'BladeSteel',10)

def sword(grip,axis):
 g,d,n,b=frame(grip,axis);guard=g+d*.105;root=guard+d*.025
 cylinder('Continuous sword tang',g-d*.15,guard-d*.015,.018,'Iron',12)
 binding(g,d,.13,.020)
 # Swept quillons, a central collar, fasteners, and an inset pommel stone.
 for s in [-1,1]:
  bone('Swept forged sword quillon',[guard,guard+b*(s*.065)-d*.006,guard+b*(s*.13)-d*.038,guard+b*(s*.145)-d*.025],.014,.012,steps=3,sides=8,mat='BladeSteel')
  sphere('Quillon terminal',guard+b*(s*.145)-d*.025,(.017,.014,.018),'Iron',10)
  sphere('Crossguard pin',guard+b*(s*.032)+n*.019,(.005,.005,.005),'HonedEdge',8)
 cylinder('Sword guard collar',guard-d*.025,guard+d*.025,.032,'Iron',12)
 pommel=g-d*.155
 sphere('Lobed sword counterweight',pommel,(.033,.031,.041),'BladeSteel',12)
 sphere('Inset pommel amethyst',pommel+n*.029,(.012,.010,.014),'CrystalDark',8)
 profile=[(-1,0),(-.86,.45),(-.36,1),(-.24,.55),(.24,.55),(.36,1),(.86,.45),(1,0),(.86,-.45),(.36,-1),(.24,-.55),(-.24,-.55),(-.36,-1),(-.86,-.45)]
 sections=[(0,.044,.010),(.09,.051,.013),(.23,.047,.012),(.245,.043,.012),(.26,.047,.012),(.44,.041,.010),(.455,.038,.010),(.47,.041,.010),(.63,.031,.008),(.75,.015,.004),(.83,0,0)]
 verts=[];uv=[];faces=[];count=len(profile)
 for t,w,h in sections:
  for u,v in profile:verts.append(root+d*t+b*(u*w)+n*(v*h));uv.append(((u+1)/2,t/.83))
 for j in range(len(sections)-1):
  for k in range(count):a=j*count+k;q=j*count+(k+1)%count;faces.append((a,q,q+count,a+count))
 blade=mesh('Fullered bevelled sword blade',verts,faces,'BladeSteel',smooth=False,uv=uv);blade.data.materials.append(M['HonedEdge'])
 for i,p in enumerate(blade.data.polygons):p.material_index=1 if i%count in(0,6,7,13) else 0
 # Fine ricasso maker's marks sit in the recessed fuller.
 for t in [.055,.082,.11]:
  p=root+d*t+n*.008
  bone('Ricasso maker mark',[p-b*.006-d*.004,p+b*.006+d*.004],.0009,.0009,steps=1,sides=4,mat='Crease')

def shield_handle(grip,side):
 g=Vector(grip);d=Vector((0,0,1))
 binding(g,d,.13,.019)
 for s in [-1,1]:
  p=g+d*(s*.077)
  depth=.068 if s>0 else .084
  cylinder('Shield handle steel return',p,p+Vector((0,side*depth,0)),.010,'Iron',10)
  box('Shield handle anchor',p+Vector((0,side*depth,0)),(.048,.012,.034),'Iron')
  for x in [-.014,.014]:sphere('Shield handle rivet',p+Vector((x,side*(depth+.009),0)),(.004,.004,.004),'HonedEdge',8)
