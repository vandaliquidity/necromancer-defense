"""Bonebreaker art pass, built directly in Blender in metres, X forward/Z up.
Run: blender --background --python tools/build_tank.py
Curved bone sculpture, thick mask with recessed eye sockets, UV material atlas,
vertex AO, independent track shoes/wheels and a recoiling barrel hierarchy.
"""
import bpy, bmesh, math, json, random
import numpy as np
from mathutils import Vector
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];OUT=ROOT/'assets';R=random.Random(713)
bpy.ops.wm.read_factory_settings(use_empty=True)
atlas=bpy.data.images.load(str(OUT/'tank/material-atlas.png'))
normal_image=bpy.data.images.load(str(OUT/'tank/material-normal.png'));normal_image.colorspace_settings.name='Non-Color'
orm_image=bpy.data.images.load(str(OUT/'tank/material-orm.png'));orm_image.colorspace_settings.name='Non-Color'
M={};uv_quads={'Ivory':(0,1),'Iron':(1,1),'Oak':(0,0),'Cloth':(1,0)}
for name,rough,metal,tint in [('Ivory',.83,0,(.90,.85,.74,1)),('Iron',.63,.68,(.56,.53,.50,1)),('Oak',.92,0,(.57,.47,.38,1)),('Cloth',.96,0,(.56,.44,.57,1))]:
 mat=bpy.data.materials.new(name);mat.use_nodes=True;n=mat.node_tree.nodes;links=mat.node_tree.links;bs=n.get('Principled BSDF')
 bs.inputs['Roughness'].default_value=rough;bs.inputs['Metallic'].default_value=metal
 tex=n.new('ShaderNodeTexImage');tex.image=atlas
 color=n.new('ShaderNodeMixRGB');color.blend_type='MULTIPLY';color.inputs[0].default_value=1;color.inputs[2].default_value=tint
 links.new(tex.outputs['Color'],color.inputs[1]);links.new(color.outputs[0],bs.inputs['Base Color'])
 normal_tex=n.new('ShaderNodeTexImage');normal_tex.image=normal_image
 normal_map=n.new('ShaderNodeNormalMap');normal_map.inputs['Strength'].default_value=.65
 links.new(normal_tex.outputs['Color'],normal_map.inputs['Color']);links.new(normal_map.outputs['Normal'],bs.inputs['Normal'])
 orm_tex=n.new('ShaderNodeTexImage');orm_tex.image=orm_image;split=n.new('ShaderNodeSeparateColor');split.mode='RGB';links.new(orm_tex.outputs['Color'],split.inputs[0])
 links.new(split.outputs['Green'],bs.inputs['Roughness']);links.new(split.outputs['Blue'],bs.inputs['Metallic'])
 M[name]=mat
for name,col,power in [('Soul',(.20,.02,.44,1),.9),('Eye',(.055,.16,.015,1),2.2),('Black',(.006,.005,.007,1),0),('Trim',(.30,.20,.095,1),0)]:
 mat=bpy.data.materials.new(name);mat.diffuse_color=col;mat.use_nodes=True;bs=mat.node_tree.nodes.get('Principled BSDF');bs.inputs['Base Color'].default_value=col;bs.inputs['Roughness'].default_value=.65
 if power:bs.inputs['Emission Color'].default_value=col;bs.inputs['Emission Strength'].default_value=power
 if name=='Trim':bs.inputs['Metallic'].default_value=.65
 if name=='Black':bs.inputs['Roughness'].default_value=1.0;bs.inputs['Specular IOR Level'].default_value=0
 M[name]=mat
all_objects=[]
cache={}
def finish(obj,mat,bevel=0,smooth=False,uv=True):
 if not obj.data.materials:obj.data.materials.append(M[mat])
 all_objects.append(obj)
 for p in obj.data.polygons:p.use_smooth=smooth
 if uv and mat in uv_quads:
  if obj.data.get('atlas_mapped'):return obj
  if not obj.data.uv_layers:
   layer=obj.data.uv_layers.new()
   for polygon in obj.data.polygons:
    axis=max(range(3),key=lambda k:abs(polygon.normal[k]));axes=[i for i in range(3) if i!=axis]
    for loop_i in polygon.loop_indices:
     co=obj.data.vertices[obj.data.loops[loop_i].vertex_index].co
     layer.data[loop_i].uv=((co[axes[0]]+.5)%1,(co[axes[1]]+.5)%1)
  qx,qy=uv_quads[mat]
  for loop in obj.data.uv_layers.active.data:
   u,v=loop.uv;loop.uv=(qx*.5+.025+u*.45,qy*.5+.025+v*.45)
  obj.data['atlas_mapped']=True
 return obj
def box(name,loc,size,mat='Iron',bevel=.025,rot=None):
 key=('box',mat)
 if key not in cache:
  data=bpy.data.meshes.new('Rounded block '+mat);bm=bmesh.new();bmesh.ops.create_cube(bm,size=1)
  bmesh.ops.bevel(bm,geom=list(bm.edges),offset=.055,segments=2,affect='EDGES');bm.to_mesh(data);bm.free();cache[key]=data
 o=bpy.data.objects.new(name,cache[key]);bpy.context.collection.objects.link(o);o.location=loc;o.scale=size
 if rot:o.rotation_euler=rot
 return finish(o,mat,bevel)
def sphere(name,loc,size,mat='Ivory',segments=12):
 key=('sphere',mat,segments)
 if key not in cache:
  data=bpy.data.meshes.new('Organic detail '+mat);bm=bmesh.new();bmesh.ops.create_uvsphere(bm,u_segments=segments,v_segments=8,radius=1);bm.to_mesh(data);bm.free();cache[key]=data
 o=bpy.data.objects.new(name,cache[key]);bpy.context.collection.objects.link(o);o.location=loc;o.scale=size
 return finish(o,mat,0,True)
def cylinder(name,a,b,r,mat='Iron',vertices=16,r2=None):
 a,b=Vector(a),Vector(b);direction=b-a
 key=('cyl',mat,vertices,1 if r2 is None else r2/r)
 if key not in cache:
  data=bpy.data.meshes.new('Forged cylinder '+mat);bm=bmesh.new();bmesh.ops.create_cone(bm,cap_ends=True,cap_tris=False,segments=vertices,radius1=1,radius2=key[3],depth=1);bm.to_mesh(data);bm.free();cache[key]=data
 o=bpy.data.objects.new(name,cache[key]);bpy.context.collection.objects.link(o);o.location=(a+b)*.5;o.scale=(r,r,direction.length)
 o.rotation_euler=direction.to_track_quat('Z','Y').to_euler();return finish(o,mat,.009,True)
def mesh(name,v,f,mat='Ivory',bevel=0,smooth=True,uv=None):
 data=bpy.data.meshes.new(name);data.from_pydata(v,[],f);data.update();o=bpy.data.objects.new(name,data);bpy.context.collection.objects.link(o)
 if uv:
  layer=data.uv_layers.new()
  for p in data.polygons:
   for loop in p.loop_indices:layer.data[loop].uv=uv[data.loops[loop].vertex_index]
  o['authored_uv']=True
 return finish(o,mat,bevel,smooth)
def catmull(points,steps=5):
 p=[Vector(points[0])]+[Vector(v)for v in points]+[Vector(points[-1])];out=[]
 for i in range(1,len(p)-2):
  for k in range(steps):
   t=k/steps;a,b,c,d=p[i-1:i+3]
   out.append(.5*((2*b)+(-a+c)*t+(2*a-5*b+4*c-d)*t*t+(-a+3*b-3*c+d)*t*t*t))
 return out+[Vector(points[-1])]
def bone(name,points,width=.16,depth=.12,taper=False,flat=False,steps=4,sides=10,mat='Ivory'):
 path=catmull(points,steps);v=[];uv=[];f=[]
 for i,p in enumerate(path):
  t=i/(len(path)-1);tangent=(path[min(i+1,len(path)-1)]-path[max(0,i-1)]).normalized()
  ref=Vector((1,0,0)) if abs(tangent.x)<.92 else Vector((0,1,0));a=tangent.cross(ref).normalized();b=tangent.cross(a).normalized()
  # Slightly flared ends, an organic narrow waist, and longitudinal ridges.
  swell=(1.0+.30*math.exp(-((t-.10)/.12)**2)+.22*math.exp(-((t-.86)/.13)**2))
  if taper:swell=(max(.015,1-t)**.8)*(1+.10*math.sin(t*math.pi*4))
  for k in range(sides):
   angle=k/sides*math.tau;irregular=1+.055*math.sin(angle*3+t*7)+.025*math.sin(t*43+angle*2)
   q=p+a*math.cos(angle)*width*swell*irregular+b*math.sin(angle)*depth*swell*irregular
   v.append(q);uv.append((k/sides,t))
 for i in range(len(path)-1):
  for k in range(sides):f.append((i*sides+k,i*sides+(k+1)%sides,(i+1)*sides+(k+1)%sides,(i+1)*sides+k))
 f += [tuple(reversed(range(sides))),tuple(range(len(v)-sides,len(v)))]
 return mesh(name,v,f,mat,smooth=True,uv=uv)
def rivet(loc,r=.027):return sphere('Forged rivet',loc,(r,r,r*.60),'Iron',8)
def torus(name,center,r,minor,mat='Iron',axis='X'):
 v=[];f=[];uv=[]
 for i in range(25):
  a=i/24*math.tau
  for j in range(7):
   b=j/6*math.tau;q=Vector(((r+minor*math.cos(b))*math.cos(a),(r+minor*math.cos(b))*math.sin(a),minor*math.sin(b)))
   if axis=='X':q=Vector((q.z,q.y,-q.x))
   elif axis=='Y':q=Vector((q.x,-q.z,q.y))
   v.append(q+Vector(center));uv.append((i/24,j/6))
 for i in range(24):
  for j in range(6):a=i*7+j;f.append((a,a+1,a+8,a+7))
 return mesh(name,v,f,mat,smooth=True,uv=uv)
def thick_patch(name,rows,thickness=.08,mat='Ivory'):
 # Subdivided, crowned shell. The outline is a set of successive cross sections.
 v=[];uv=[];n=12
 for i,row in enumerate(rows):
  left,mid,right=[Vector(p)for p in row]
  for k in range(n+1):
   t=k/n;q=(1-t)**2*left+2*t*(1-t)*mid+t*t*right
   v.append(q);uv.append((t,i/(len(rows)-1)))
 f=[]
 for i in range(len(rows)-1):
  for k in range(n):a=i*(n+1)+k;f.append((a,a+1,a+n+2,a+n+1))
 count=len(v);v += [Vector(p)-Vector((0,0,thickness)) for p in v];uv += uv[:]
 outer=f[:];f += [tuple(i+count for i in reversed(face))for face in outer]
 boundary=list(range(n+1))+[i*(n+1)+n for i in range(1,len(rows))]+list(reversed(range((len(rows)-1)*(n+1),(len(rows))*(n+1)-1)))+[i*(n+1)for i in range(len(rows)-2,0,-1)]
 for i,a in enumerate(boundary):b=boundary[(i+1)%len(boundary)];f.append((a,b,b+count,a+count))
 return mesh(name,v,f,mat,smooth=True,uv=uv)

# Chassis: the wooden ledges overhang two broad, mechanically continuous tracks.
box('Armoured undercarriage',(-.15,0,1.07),(4.8,3.45,.46),'Iron',.07)
for y in [-1.78,1.78]:
 for x in [-1.9,-1.15,-.4,.35,1.1,1.85]:
  wheel_start=len(all_objects)
  side=1 if y>0 else -1
  wheel=cylinder('Wheel_%s_%s'%(side,x),(x,y-.31,.64),(x,y+.31,.64),.49,'Iron',24)
  torus('Road wheel rim',(x,y+side*.32,.64),.40,.045,'Iron','Y')
  cylinder('Wheel hub',(x,y,.64),(x,y+side*.39,.64),.15,'Iron',12)
  for k in range(5):
   a=k/5*math.tau
   cylinder('Wheel spoke',(x+math.cos(a)*.17,y+side*.34,.64+math.sin(a)*.17),(x+math.cos(a)*.37,y+side*.34,.64+math.sin(a)*.37),.043,'Iron',6)
  for xx in [x-.18,x+.18]:rivet((xx,y+side*.4,.64+.10),.032)
  pieces=all_objects[wheel_start:]
  bpy.ops.object.select_all(action='DESELECT')
  for piece in pieces:piece.select_set(True)
  wheel.data=wheel.data.copy()
  bpy.context.view_layer.objects.active=wheel;bpy.ops.object.join()
  bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
  all_objects[wheel_start:]=[wheel]
 # Track shoes are animated on this same closed loop in Godot.
 perimeter=8.0+math.tau*.48
 for i in range(48):
  d=i/48*perimeter
  if d<4:x=-2+d;z=1.12;angle=0
  elif d<4+math.pi*.48:
   a=math.pi/2-(d-4)/.48;x=2+.48*math.cos(a);z=.64+.48*math.sin(a);angle=math.pi/2-a
  elif d<8+math.pi*.48:x=2-(d-4-math.pi*.48);z=.16;angle=math.pi
  else:
   a=-math.pi/2-(d-8-math.pi*.48)/.48;x=-2+.48*math.cos(a);z=.64+.48*math.sin(a);angle=math.pi/2-a
  shoe=box('Track_%s_%02d'%('L' if y<0 else 'R',i),(x,y,z),(.225,.83,.12),'Iron',.025,(0,angle,0))
  if i%2==0:
   cap=box('Ivory tread shield',(0,0,0),(.18,.61,.065),'Ivory',.028)
   cap.parent=shoe;cap.location=(0,0,.08/.12);cap.scale=(.18/.225,.61/.83,.065/.12)
  # Edge pins give the belt a readable mechanical structure.
  for side in [-1,1]:
   pin=sphere('Track pin',(0,0,0),(.04,.035,.04),'Iron',8)
   pin.parent=shoe;pin.location=(0,side*.435/.83,0);pin.scale=(.04/.225,.035/.83,.04/.12)
for side in [-1,1]:
 for i in range(19):
  x=-2.35+i*.26
  box('Oak fighting ledge',(x,side*1.83,1.39),(.245,.83,.12),'Oak',.025)
  for y in [side*1.54,side*2.13]:rivet((x,y,1.465))
 box('Outer iron deck rail',(-.02,side*2.24,1.39),(5.10,.09,.20),'Iron',.025)
 for x in [-2.30,-1.55,-.8,-.05,.7,1.45,2.20]:
  box('Rail foot iron ferrule',(x,side*2.21,1.50),(.15,.15,.27),'Iron',.02)
  bone('Balustrade femur',[(x,side*2.21,1.49),(x-.02,side*2.22,1.83),(x+.04,side*2.24,2.28)],.065,.065,steps=4)
  sphere('Bone rail knuckle',(x+.04,side*2.24,2.28),(.105,.09,.085))
 bone('Continuous carved handrail',[(-2.42,side*2.24,2.28),(-1.2,side*2.26,2.29),(.2,side*2.25,2.26),(1.3,side*2.24,2.30),(2.32,side*2.20,2.26)],.075,.064,steps=5)

# Convex overlapping iron shingles: broad facets with bevels, not an exposed pipe cage.
for i in range(10):
 x=-2.15+i*.43;height=2.52-(x+2.15)*.18
 rows=[]
 for xx in [x-.25,x,x+.25]:
  rows.append([(xx,-1.32,1.50),(xx,0,height+.43),(xx,1.32,1.50)])
 thick_patch('Overlapping hull plate',rows,.075,'Iron')
 for side in [-1,1]:
  for yy in [.55,.94,1.19]:rivet((x+.19,side*yy,1.50+(height-1.5)*(1-(yy/1.32)**2)+.05),.026)
 # Each sculpted rib wraps continuously down the sides, with a crest and thick ends.
 for side in [-1,1]:
  bone('Swept rib armour',[(x-.17,0,height+.13),(x-.06,side*.37,height+.06),(x+.10,side*.83,height-.19),(x+.24,side*1.21,1.85),(x+.32,side*1.34,1.53)],.095,.165,steps=4,sides=10)
 # Raised split vertebra plates overlap the two ribs at the ridge.
 thick_patch('Dorsal vertebra',[
  [(x-.25,-.25,height+.10),(x-.26,0,height+.29),(x-.25,.25,height+.10)],
  [(x-.09,-.38,height+.09),(x-.03,0,height+.34),(x-.09,.38,height+.09)],
  [(x+.20,-.19,height+.08),(x+.29,0,height+.25),(x+.20,.19,height+.08)]],.06)

# Crystal reactor: squat, enclosed and set into the rear hull.
for z,r in [(2.48,.54),(3.12,.36)]:torus('Furnace iron collar',(-1.53,0,z),r,.06,'Iron','Z')
crystal_points=[(-1.53,0,3.62)]
for z,r,phase in [(3.18,.32,0),(2.72,.43,.1),(2.45,.20,0)]:
 for k in range(6):a=k/6*math.tau+phase;crystal_points.append((-1.53+math.cos(a)*r,math.sin(a)*r,z))
faces=[]
for k in range(6):faces.append((0,1+k,1+(k+1)%6))
for ring in range(2):
 for k in range(6):a=1+ring*6+k;b=1+ring*6+(k+1)%6;faces.append((a,a+6,b+6,b))
mesh('Faceted soul crystal',crystal_points,faces,'Soul',smooth=False)
for k in range(8):
 a=k/8*math.tau
 bone('Furnace cage strut',[(-1.53+math.cos(a)*.52,math.sin(a)*.52,2.45),(-1.53+math.cos(a)*.44,math.sin(a)*.44,2.85),(-1.53+math.cos(a)*.29,math.sin(a)*.29,3.21)],.06,.05,mat='Iron')
for side in [-1,1]:
 bone('Reactor crown horn',[(-1.55,side*.68,2.37),(-1.69,side*.76,2.64),(-1.72,side*.73,2.94),(-1.61,side*.63,3.18)],.16,.11,taper=True,steps=6)

# Cannon: hollow black bore, worn metal rings and a dark purple inner soul aperture.
cylinder('Cannon breech',(.24,0,1.98),(1.25,0,1.98),.48,'Iron',24)
for x,r in [(.38,.49),(.87,.46),(1.32,.40),(1.98,.31),(2.55,.34)]:
 torus('Cannon iron binding',(x,0,1.98),r,.065,'Iron')
 for k in range(8):a=k/8*math.tau;rivet((x,math.cos(a)*(r+.058),1.98+math.sin(a)*(r+.058)),.027)
v=[];uv=[];f=[]
for x,r in [(1.12,.39),(2.57,.29),(2.63,.24),(1.70,.22)]:
 for k in range(25):
  a=k/24*math.tau;v.append((x,math.cos(a)*r,1.98+math.sin(a)*r));uv.append((k/24,(x-1.12)/1.55))
for ring in range(3):
 for k in range(24):a=ring*25+k;f.append((a,a+1,a+26,a+25))
barrel=mesh('RecoilBarrel',v,f,'Iron',smooth=True,uv=uv)
cylinder('Recessed violet soul', (1.76,0,1.98),(1.77,0,1.98),.211,'Soul',24)
for side in [-1,1]:
 bone('Cannon breech bone claw',[(.46,side*.45,1.60),(.54,side*.61,1.98),(.82,side*.52,2.27),(1.19,side*.32,2.40)],.135,.09,taper=True,steps=6)
 bone('Muzzle bone clamp',[(2.23,side*.27,1.72),(2.35,side*.38,1.98),(2.33,side*.29,2.24),(2.17,side*.14,2.36)],.10,.07,taper=True,steps=5)

# Prow: solid curved mask. A broad sloping brow overhangs two real socket openings.
for side in [-1,1]:
 thick_patch('Beast brow',[
  [(1.78,side*.16,1.50),(1.92,side*.53,1.65),(1.83,side*1.03,1.65)],
  [(2.18,side*.20,1.20),(2.31,side*.60,1.57),(2.19,side*1.10,1.49)],
  [(2.58,side*.32,.99),(2.67,side*.65,1.34),(2.49,side*1.00,1.32)]],.105)
 bone('Cheekbone socket lower rim',[(2.51,side*.98,1.15),(2.68,side*.85,.91),(2.86,side*.58,.94),(2.94,side*.40,1.04)],.095,.075,steps=6)
 # Empty black socket, lit from within; the visible eye stays small and recessed.
 socket=sphere('Recessed eye cavity',(2.64,side*.64,1.11),(.035,.29,.12),'Black',16);socket.rotation_euler[1]=.48
 eye=sphere('Soul eye slit',(2.69,side*.64,1.16),(.045,.16,.018),'Eye',16);eye.rotation_euler[1]=.48
 thick_patch('Sweeping cheek plate',[
  [(1.92,side*1.02,1.43),(2.04,side*1.23,1.39),(2.19,side*1.30,1.16)],
  [(2.40,side*.98,1.16),(2.60,side*1.17,1.02),(2.68,side*1.10,.79)],
  [(2.82,side*.89,.78),(3.00,side*.96,.66),(3.20,side*.87,.34)]],.10)
 bone('Swept brow horn',[(1.83,side*1.04,1.40),(1.87,side*1.12,1.71),(1.72,side*1.17,2.00),(1.47,side*1.13,2.23)],.16,.12,taper=True,steps=7)
 bone('Outer mandible tusk',[(2.43,side*.99,.98),(2.77,side*1.10,.72),(3.09,side*1.02,.43),(3.43,side*.84,.24)],.135,.11,taper=True,steps=6)
thick_patch('Central nasal blade',[
 [(1.88,-.18,1.65),(1.93,0,1.79),(1.88,.18,1.65)],
 [(2.35,-.25,1.42),(2.46,0,1.59),(2.35,.25,1.42)],
 [(2.83,-.17,.96),(2.94,0,1.10),(2.83,.17,.96)],
 [(3.24,-.10,.47),(3.34,0,.58),(3.24,.10,.47)],
 [(3.56,-.012,.18),(3.59,0,.23),(3.56,.012,.18)]],.09)

# Fighting banners: sculpted cloth with uneven hems and an ivory sigil.
for side in [-1,1]:
 for x in [-1.55,.0,1.45]:
  v=[];uv=[];f=[]
  for row in range(7):
   for col in range(7):
    u=col/6;t=row/6;zz=2.12-t*.63-(.055*math.sin(u*math.pi*3)**2 if row==6 else 0)
    v.append((x+(u-.5)*.42,side*(2.30+.025*math.sin(u*10+t*3)*t),zz));uv.append((u,t))
  for row in range(6):
   for col in range(6):i=row*7+col;f.append((i,i+1,i+8,i+7))
  mesh('Tattered purple pennant',v,f,'Cloth',smooth=True,uv=uv)
  cylinder('Pennant top bar',(x-.25,side*2.30,2.16),(x+.25,side*2.30,2.16),.025,'Trim',8)
  # A tiny heraldic skull silhouette, not a second realistic head protruding from cloth.
  sphere('Ivory skull sigil',(x,side*2.34,1.92),(.063,.012,.073),'Ivory',10)
  for s in [-1,1]:sphere('Sigil eye',(x+s*.023,side*2.354,1.933),(.014,.008,.019),'Black',8)
  for s in [-1,1]:cylinder('Sigil crossed bone',(x-.07,side*2.345,1.79+s*.025),(x+.07,side*2.345,1.79-s*.025),.009,'Ivory',6)
# Rear boarding ramp, hinges, reinforcement straps and chained access.
for i in range(9):
 x=-2.53-i*.10;z=1.37-i*.105
 box('Rear boarding ramp plank',(x,0,z),(.16,1.08,.08),'Oak',.015,(0,-.80,0))
for y in [-.48,.48]:
 cylinder('Ramp iron reinforcement',(-2.49,y,1.39),(-3.43,y,.41),.035,'Iron',8)
 cylinder('Rear ramp chain',(-2.42,y,2.04),(-3.36,y,.51),.018,'Iron',6)

# Bake cavity shading once into vertex colour. Four material batches plus small
# animated pieces keep the shipped asset efficient; no runtime procedural shaders.
print('GEOMETRY_READY objects=',len(all_objects),flush=True)
bpy.ops.object.select_all(action='DESELECT')
static=[o for o in all_objects if o.parent is None and not o.name.startswith(('Track_','Wheel_','RecoilBarrel'))]
for o in static:o.select_set(True)
static[0].data=static[0].data.copy()
bpy.context.view_layer.objects.active=static[0];bpy.ops.object.join();body=bpy.context.object;body.name='Bonebreaker_Sculpted_Body'
bpy.ops.object.transform_apply(location=False,rotation=True,scale=True)
bpy.context.scene.render.engine='CYCLES';bpy.context.scene.cycles.samples=16
color=body.data.color_attributes.new(name='COLOR_0',type='BYTE_COLOR',domain='CORNER');body.data.color_attributes.active_color=color
bpy.context.scene.render.bake.target='VERTEX_COLORS';bpy.ops.object.bake(type='AO')
for c in color.data:
 v=c.color[0];v=.20+.80*v;c.color=(v,v,v,1)
# Keep the whole model below a practical budget. Decimation preserves material UVs.
before=sum(len(o.data.polygons)for o in bpy.context.scene.objects if o.type=='MESH')
if len(body.data.polygons)>42000:
 d=body.modifiers.new('Game silhouette preserving reduction','DECIMATE');d.ratio=42000/len(body.data.polygons);bpy.context.view_layer.objects.active=body;bpy.ops.object.modifier_apply(modifier=d.name)
# Save the editable native model, then export actual game geometry.
atlas.pack()
normal_image.pack();orm_image.pack()
bpy.ops.wm.save_as_mainfile(filepath=str(ROOT/'tools/bonebreaker.blend'))
bpy.ops.export_scene.gltf(filepath=str(OUT/'assault_tank.glb'),export_format='GLB',export_apply=True,export_vertex_color='ACTIVE',export_animations=False)
for obj in bpy.context.scene.objects:
 if obj.type=='MESH':obj.data.calc_loop_triangles()
stats={'source':'tools/build_tank.py','concept':'concept-art/siege-machines/bonebreaker-assault-tank-v1.png','objects':len([o for o in bpy.context.scene.objects if o.type=='MESH']),'source_polygons':before,'instanced_triangles':sum(len(o.data.loop_triangles)for o in bpy.context.scene.objects if o.type=='MESH')}
(OUT/'tank/build.json').write_text(json.dumps(stats,indent=2)+'\n')
print('TANK_ART_PASS_READY',json.dumps(stats),flush=True)
