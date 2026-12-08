"""Machine geometry traced from the owner's two concept sheets.
Authoring coordinates: X forward, Y sideways, Z up; dimensions are 1/50 metre.
The tank's prow is an armoured beast mask, not a giant human skull.
"""
import math
import numpy as np
from types import SimpleNamespace

def build(api):
 Model,bones,skull,gem,plank,wheel,cannon,E = [api[k] for k in ['Model','bones','skull','gem','plank','wheel','cannon','E']]
 def mesh(m,points,faces,mat):
  R,o,_=m._stack[-1];p=np.asarray(points,float);v=[];n=[];uv=[]
  for face in faces:
   for i in range(1,len(face)-1):
    tri=p[[face[0],face[i],face[i+1]]];normal=np.cross(tri[1]-tri[0],tri[2]-tri[0]);normal/=max(np.linalg.norm(normal),1e-9)
    v.extend(tri@R.T+o);n.extend([normal@R.T]*3);uv.extend(tri[:,:2]*.025)
  v=np.array(v);n=np.array(n);f=np.arange(len(v),dtype=np.uint32).reshape(-1,3)
  m.prims.append(SimpleNamespace(mat=mat,visible=True,demo_arrays=(v@E.BASIS.T*.02,n@E.BASIS.T,f,np.array(uv))))
 def plate(m,outline,thickness,mat='bone',axis=1):
  # A solid extruded ornamental plate; outline is in the remaining two axes.
  axes=[i for i in range(3) if i!=axis];p=[]
  for side in [-1,1]:
   for a,b in outline:
    q=[0.,0.,0.];q[axis]=side*thickness/2;q[axes[0]]=a;q[axes[1]]=b;p.append(q)
  count=len(outline);faces=[list(reversed(range(count))),list(range(count,count*2))]
  faces += [[i,(i+1)%count,(i+1)%count+count,i+count] for i in range(count)]
  mesh(m,p,faces,mat)
 def band(m,points,width,thick,mat='bone'):
  # A broad, faceted armour rib with a raised central ridge.
  p=[]
  for x,y,z in points:p.extend([(x-width/2,y,z),(x,y,z+thick),(x+width/2,y,z),(x,y,z-thick*1.6)])
  faces=[]
  for i in range(len(points)-1):
   j=i*4
   for k in range(4):faces.append([j+k,j+4+k,j+4+(k+1)%4,j+(k+1)%4])
  faces.extend([[3,2,1,0],[len(p)-4,len(p)-3,len(p)-2,len(p)-1]])
  mesh(m,p,faces,mat)
 def rivet(m,pos,size=2):m.sphere(pos,(size,size,size),'iron')
 def banner(m,pos,width=40,height=110):
  with m.group(pos):
   # Individually cut strips make an uneven hem; cloth bends away from the hull.
   for k in range(9):
    y=(k-4)*width/9;h=height-(k%3)*5-(8 if k in(0,8) else 0)
    pts=[(0,y-width/18,0),(0,y+width/18,0),(3+math.sin(k)*2,y+width/18,-h),(4,y-width/18,-h+4)]
    mesh(m,pts,[[0,1,2,3]],'vcloth');mesh(m,pts,[[3,2,1,0]],'vcloth')
   # Pale skull sigil and crossed lower bones, raised slightly from the cloth.
   skull(m,(5,0,-height*.42),1.8)
   for side in [-1,1]:bones.limb(m,(7,-width*.24,-height*.57+side*6),(7,width*.24,-height*.57-side*6),1.8)
 def soul_cannon(m,pos,size=1):
  with m.group(pos):
   # Faceted purple breech and thick, strapped barrel: one continuous weapon.
   m.sphere((-20,0,0),(76*size,66*size,66*size),'violet')
   cannon(m,(7,0,0),size*.82)
   for x in [-42,-15,13,58]:
    for k in range(12):
     angle=k/12*math.tau;next_a=(k+1)/12*math.tau
     radius=(34 if x<0 else 23)*size
     bones.limb(m,(x*size,math.cos(angle)*radius,math.sin(angle)*radius),(x*size,math.cos(next_a)*radius,math.sin(next_a)*radius),6*size,mat='iron')
     if k%2==0:rivet(m,(x*size,math.cos(angle)*(radius+2),math.sin(angle)*(radius+2)),2.5*size)
   for k in range(8):
    angle=k/8*math.tau
    bones.limb(m,(-40*size,math.cos(angle)*34*size,math.sin(angle)*34*size),(18*size,math.cos(angle)*26*size,math.sin(angle)*26*size),5*size,mat='iron')
   for side in [-1,1]:
    bones.tusk(m,(-31,side*26,20),side*45+180,47,.6,11,12,1.1)
    bones.tusk(m,(40,side*24,8),side*35+180,32,.45,8,10,1)
   m.sphere((70*size,0,0),(2,30*size,30*size),'ley')
 def concept_tower():
  m=Model('Ossuary_Concept_Tower')
  for x in [-104,-35,35,104]:
   for y in [-116,116]:wheel(m,x,y,37,37)
  for z in [79,177,310,443]:
   for y in range(-96,97,14):plank(m,(0,y,z),(257,12,9))
   for y in [-106,106]:
    m.box((0,y,z-5),(273,10,19),'iron')
    for x in range(-120,121,30):m.box((x,y*1.02,z-5),(13,5,24),'iron');rivet(m,(x,y*1.05,z),3)
   for x in [-131,131]:m.box((x,0,z-4),(11,215,19),'iron')
  # Oak load-bearing skeleton, behind the more elaborate ivory exoskeleton.
  for x in [-117,117]:
   for y in [-94,94]:m.box((x,y,261),(17,17,361),'wood')
  for z0,z1 in [(89,169),(188,298),(321,433)]:
   for y in [-94,94]:
    bones.limb(m,(-111,y,z0),(111,y,z1),12,mat='wood');bones.limb(m,(111,y,z0),(-111,y,z1),12,mat='wood')
   for y in range(-86,87,14):plank(m,(-116,y,(z0+z1)/2),(12,12,z1-z0))
  for x in [-121,121]:
   for y in [-106,106]:
    bones.limb(m,(x,y,95),(x*.94,y*.94,447),13,10)
    for z in range(108,435,28):
     with m.group((x,y,z)):
      # Vertebra-shaped shell: flared lips and a narrow waist, not stacked balls.
      plate(m,[(-13,-13),(-9,-5),(-8,6),(-15,12),(0,16),(15,12),(8,6),(9,-5),(13,-13),(0,-9)],16)
      bones.limb(m,(-12,0,11),(12,0,11),4)
    bones.tusk(m,(x*.95,y*.95,437),math.degrees(math.atan2(y,x)),66,.5,17,14,1.1)
    gem(m,(x*.94,y*.94,456),14)
  # Broad bone-balustrade arches defining the two fighting galleries.
  for deck in [177,310]:
   for side in [-1,1]:
    y=side*109
    bones.limb(m,(-116,y,deck+52),(116,y,deck+52),9)
    for x in range(-108,109,27):
     with m.group((x,y,deck+27)):
      plate(m,[(-9,-24),(-5,-10),(-4,11),(-10,24),(0,29),(10,24),(4,11),(5,-10),(9,-24)],8)
    for x in [-125,125]:bones.tusk(m,(x,y,deck+44),side*70,23,.4,8,8,1)
   for x in [-127,127]:
    bones.limb(m,(x,-100,deck+52),(x,100,deck+52),9)
    for y in range(-81,82,27):bones.limb(m,(x,y,deck+4),(x,y,deck+50),7,5)
  # Iron braces on the lower arch, wheel armour and a slatted frontal skirt.
  for y in [-96,96]:
   bones.chain(m,[(130,y,85),(123,y,139),(92,y,172),(40,y,177)],14,12,mat='wood')
   bones.chain(m,[(136,y,85),(129,y,139),(98,y,172),(46,y,177)],5,4,mat='iron')
   for x in range(-112,113,28):
    m.box((x,y*1.32,74),(24,8,55),'wood',rot=(0,0,0));m.box((x,y*1.36,86),(25,4,8),'iron')
  for y in range(-110,111,22):
   with m.group((137,y,69),ry=-14):plate(m,[(-4,19),(6,20),(9,-29),(-7,-17)],18,'iron')
  soul_cannon(m,(132,0,124),1.03)
  gem(m,(95,0,167),21)
  for z in [267,402]:
   for y in [-48,48]:
    bones.limb(m,(44,y,z+30),(44,y,z+7),1.6,mat='iron')
    m.sphere((44,y,z),(11,11,20),'ley')
    for k in range(4):
     a=k/4*math.tau;bones.limb(m,(44+math.cos(a)*7,y+math.sin(a)*7,z-12),(44+math.cos(a)*7,y+math.sin(a)*7,z+12),2,mat='iron')
  banner(m,(-126,-40,433),45,151)
  # Two interior flights seen through the open rear, plus the boarding ramp.
  for z0,z1 in [(177,310),(310,443)]:
   for k in range(11):m.box((-70+k*14,48,z0+k*(z1-z0)/11),(18,53,5),'wood')
   bones.limb(m,(-75,20,z0),(78,20,z1),5,mat='wood')
   bones.limb(m,(-75,76,z0),(78,76,z1),5,mat='wood')
  for k in range(10):m.box((-145-k*7,0,77-k*7),(13,105,6),'wood',rot=(0,-44,0))
  return m
 def concept_tank():
  m=Model('Bonebreaker_Concept_Tank')
  for y in [-102,102]:
   for x in [-105,-35,35,105]:wheel(m,x,y,34,30)
   # Capsule-shaped track: straight upper/lower runs, round sprocket ends.
   links=[]
   for k in range(14):links.append((-108+k*216/14,64,0))
   for k in range(7):
    a=math.pi/2-k*math.pi/7;links.append((108+30*math.cos(a),34+30*math.sin(a),90-math.degrees(a)))
   for k in range(14):links.append((108-k*216/14,4,180))
   for k in range(7):
    a=-math.pi/2-k*math.pi/7;links.append((-108+30*math.cos(a),34+30*math.sin(a),90-math.degrees(a)))
   for i,(x,z,angle) in enumerate(links):
    m.box((x,y,z),(17,37,9),'iron',rot=(0,angle,0))
    if i%2==0:
     with m.group((x,y,z+5),ry=angle):
      plate(m,[(-7,-16),(7,-16),(9,0),(5,17),(-6,16),(-9,0)],4,'bone',axis=2)
     for s in [-1,1]:rivet(m,(x,y+s*12,z+8),2)
  for y in range(-110,111,13):plank(m,(0,y,77),(285,11,9))
  m.box((-12,0,96),(221,130,36),'iron')
  # Main hull is a low armoured wedge, highest at the rear crystal housing.
  for x,z in [(-104,156),(-76,153),(-48,147),(-20,139),(8,132),(36,125),(64,118),(92,111),(120,103)]:
   band(m,[(x,-67,91),(x,-52,z-12),(x,-24,z+2),(x,0,z+5),(x,24,z+2),(x,52,z-12),(x,67,91)],26,3,'iron')
   for side in [-1,1]:
    band(m,[(x-4,0,z+11),(x-1,side*27,z+5),(x+6,side*52,z-12),(x+17,side*69,92)],15,5)
   with m.group((x,0,z+13)):
    plate(m,[(-17,-10),(-10,-23),(1,-13),(14,-10),(19,0),(12,10),(0,14),(-11,22),(-17,10)],5,'bone',axis=2)
   for y in [-54,54]:rivet(m,(x,y,z-8),2.4)
  # Fighting ledges stay outside the sloping hull, with space for the actual crew.
  for side in [-1,1]:
   for x in range(-120,121,40):
    bones.limb(m,(x,side*120,80),(x,side*120,125),6,4)
    m.box((x,side*123,87),(13,6,20),'iron')
   bones.limb(m,(-131,side*120,125),(131,side*120,125),7)
   for x in [-93,10,106]:
    m.box((x,side*127,102),(23,2,40),'vcloth');skull(m,(x,side*129,108),1.1,rz=side*90)
   bones.tusk(m,(130,side*119,90),side*45+180,33,.45,9,9,1)
  # Caged crystal furnace rises at the rear, instead of a jewel perched on a barrel.
  gem(m,(-81,0,190),31)
  for k in range(8):
   a=k/8*math.tau
   bones.limb(m,(-81+math.cos(a)*40,math.sin(a)*40,147),(-81+math.cos(a)*27,math.sin(a)*27,210),6,4,mat='iron')
  for z,r in [(156,38),(193,30)]:
   for k in range(8):
    a=k/8*math.tau;b=(k+1)/8*math.tau;bones.limb(m,(-81+math.cos(a)*r,math.sin(a)*r,z),(-81+math.cos(b)*r,math.sin(b)*r,z),6,mat='iron')
  for side in [-1,1]:bones.tusk(m,(-51,side*43,156),side*80+180,44,.6,10,10,1.1)
  soul_cannon(m,(102,0,116),.83)
  # Flat, elongated beast mask on the sloping prow: brows, dark eye slits, long nasal blade.
  for side in [-1,1]:
   points=[(151,side*9,89),(164,side*34,91),(191,side*66,68),(203,side*53,54),(180,side*28,61),(173,side*13,69)]
   mesh(m,points,[[0,1,4,5],[1,2,3,4]],'bone')
   m.sphere((183,side*39,66),(21,27,6),'void',rot=(0,20,side*10))
   m.sphere((186,side*39,68),(16,19,3),'ley',rot=(0,20,side*10))
   mesh(m,[(166,side*66,83),(205,side*68,47),(218,side*57,21),(195,side*48,51)],[[0,1,3],[1,2,3]],'bone')
   bones.tusk(m,(150,side*71,89),side*12+180,58,.5,12,14,1.2)
   bones.tusk(m,(179,side*54,50),side*15,52,.3,9,12,-.7)
  mesh(m,[(145,0,105),(170,-14,83),(170,14,83),(228,0,20),(199,-11,33),(199,11,33)],[[0,1,2],[1,4,3,5,2],[0,2,5,3],[0,3,4,1]],'bone')
  for y in range(-65,66,14):m.box((-153,y,47),(74,12,6),'wood',rot=(0,38,0))
  return m
 return concept_tower,concept_tank
