"""Four armoured skeleton deck-crew poses using the licensed anatomical skull LOD.
Shares the tank's ivory, steel and purple cloth materials.
"""
import math, json
import numpy as np
import bpy
from mathutils import Vector
from mathutils import Quaternion

def export(api,art):
 g=api;mesh=g['mesh'];bone=g['bone'];sphere=g['sphere'];box=g['box'];cylinder=g['cylinder'];M=g['M'];root=g['ROOT'];out=g['OUT'];objects=g['all_objects']
 skull=np.load(root/'tools/skull-troop.npz')
 active=['Spine'];old_finish=g['finish']
 def tagged_finish(obj,*args,**kwargs):
  obj=old_finish(obj,*args,**kwargs)
  group=obj.vertex_groups.get(active[0]) or obj.vertex_groups.new(name=active[0])
  group.add(list(range(len(obj.data.vertices))),1.0,'REPLACE')
  return obj
 g['finish']=tagged_finish
 unit_zero=None
 for pose in range(4):
  start=len(objects);side=-1 if pose%2==0 else 1;aim=pose>=2
  active[0]='Spine'
  # Bent knees, separate pelvis wings, a compact ribcage and anatomical feet.
  hip=Vector((-.025,0,.82));chest=Vector((.015,0,1.23))
  bone('Lumbar vertebral column',[(hip.x-.03,0,.81),(-.065,0,1.02),(-.055,0,1.32),(-.02,0,1.43)],.023,.022,steps=3,sides=8)
  for s in [-1,1]:
   leg='L' if s<0 else 'R';active[0]='Pelvis'
   bone('Iliac crest',[(.015,s*.025,.88),(-.01,s*.13,.88),(.02,s*.15,.80),(.08,s*.07,.78)],.025,.022,steps=3,sides=7)
   leg_y=s*(.10 if not aim else .13);knee=Vector((.08+s*.025,leg_y,.47));ankle=Vector((.02,leg_y,.10))
   active[0]='Thigh.'+leg
   bone('Femur shaft',[hip+Vector((0,s*.08,0)),knee+Vector((-.015,0,.14)),knee],.026,.025,steps=3,sides=8)
   sphere('Patella',knee,(.036,.034,.036),'Ivory',10)
   active[0]='Shin.'+leg
   bone('Tibia',[knee,ankle+Vector((.015,0,.12)),ankle],.024,.021,steps=3,sides=8)
   bone('Fibula',[knee+Vector((-.02,s*.025,-.01)),ankle+Vector((-.015,s*.025,.01))],.011,.012,steps=3,sides=6)
   active[0]='Foot.'+leg
   sphere('Heel bone',(-.005,leg_y,.055),(.032,.031,.026),'Ivory',10)
   bone('Tarsal arch',[ankle,(.04,leg_y,.066),(.092,leg_y,.046)],.018,.015,steps=3,sides=7)
   for toe in range(4):
    yy=leg_y+(toe-1.5)*.017
    bone('Metatarsal',[(0,yy,.075),(.09,yy,.04),(.15-(toe%2)*.012,yy,.035)],.010,.009,steps=2,sides=5)
   # Seven paired ribs curve around the chest, not over a black rectangular torso.
   active[0]='Chest'
   for i in range(7):
    z=1.38-i*.043;width=.135*(1-.045*i)
    bone('Rib', [(-.055,s*.025,z),(-.015,s*width,z+.014),(.103,s*(width*.88),z-.008),(.125,s*.02,z-.035)],.012,.011,steps=3,sides=6)
   bone('Clavicle',[(.06,s*.025,1.40),(.045,s*.15,1.42),(-.005,s*.205,1.38)],.018,.017,steps=3,sides=7)
  bone('Sternum',[(.125,0,1.37),(.135,0,1.23),(.10,0,1.10)],.018,.014,steps=3,sides=7)
  active[0]='Pelvis'
  cylinder('Worn leather waist belt',(-.025,0,.865),(-.025,0,.900),.145,'Leather',16)
  box('Forged belt buckle',(.128,0,.882),(.025,.054,.044),'SteelEdge')
  v=[];uv=[];f=[]
  for row in range(8):
   t=row/7
   for col in range(9):
    u=col/8;z=.86-t*.37-.035*abs(math.sin(u*math.pi*3))*t
    v.append((.12+.012*math.cos(u*math.pi*6), (u-.5)*.22,z));uv.append((u,t))
  for row in range(7):
   for col in range(8):i=row*9+col;f.append((i,i+1,i+10,i+9))
  mesh('Torn folded purple waist cloth',v,f,'Cloth',smooth=True,uv=uv)
  # A volumetric folded mantle sits across the back and splits into an uneven hem.
  active[0]='Spine'
  v=[];uv=[];f=[]
  for row in range(13):
   t=row/12
   for col in range(17):
    u=col/16;y=(u-.5)*(.46-.09*t);z=1.40-t*.63-.03*math.sin(u*math.pi*5)*t
    x=-.085-.055*math.sin(u*math.pi)-.035*t+.016*math.cos(u*math.pi*12)*(t+.2)
    v.append((x,y,z));uv.append((u,t))
  for row in range(12):
   for col in range(16):i=row*17+col;f.append((i,i+1,i+18,i+17))
  cape=mesh('Sculpted purple shoulder mantle',v,f,'Cloth',smooth=True,uv=uv)
  for s in [-1,1]:
   active[0]='Spine'
   bone('Worn mantle piping',[v[i*17+(0 if s<0 else 16)]for i in range(13)],.005,.005,steps=1,sides=5,mat='Ink')
  # Two overlapping pauldron plates with raised rims, studs and a pointed lower lip.
  for s in [-1,1]:
   active[0]='UpperArm.'+('L' if s<0 else 'R')
   for layer in range(2):
    rows=[]
    for j in range(5):
     t=j/4;zz=1.43-layer*.065-.08*t;yy=s*(.17+.12*t)
     rows.append([(-.10,yy,zz),(.01,yy,zz+.095),(.12,yy,zz)])
    plate=g['thick_patch']('Layered forged pauldron',rows,.018,'Iron')
    bone('Pauldron rubbed edge',[row[0]for row in rows],.007,.007,steps=1,sides=5,mat='SteelEdge')
    for x in [-.07,.08]:sphere('Shoulder armour rivet',(x,s*(.205+layer*.018),1.45-layer*.065),(.012,.012,.010),'SteelEdge',8)
  # Recessed skull with proper jaw arches and individual lower teeth.
  active[0]='Head'
  bone('Cervical vertebrae',[(0,0,1.41),(-.01,0,1.47),(-.015,0,1.53)],.024,.022,steps=3,sides=8)
  verts=skull['v']*.022+np.array([.005,0,1.595]);uv=skull['uv']
  mesh('Anatomical skull',verts.tolist(),skull['f'].tolist(),'Ivory',smooth=True,uv=uv.tolist())
  for s in [-1,1]:
   bone('Mandible', [(-.035,s*.070,1.57),(.035,s*.071,1.50),(.105,s*.032,1.49),(.112,0,1.495)],.012,.011,steps=3,sides=7)
   sphere('Recessed green eye',(.063,s*.034,1.625),(.004,.008,.005),'Eye',8)
  for i in range(6):box('Lower tooth',(.112,(i-2.5)*.010,1.505),(.009,.008,.014),'Ivory',.001)
  # Outer arm carries a full-sized convex kite shield; inner arm holds the weapon.
  shield_hand=Vector((.20,side*.32,1.02));weapon_hand=Vector((.28,-side*.25,1.13 if not aim else 1.25))
  for s,hand in [(side,shield_hand),(-side,weapon_hand)]:
   arm='L' if s<0 else 'R';active[0]='UpperArm.'+arm
   shoulder=Vector((.01,s*.205,1.37));elbow=Vector((.07,s*.30,1.12 if s==side else 1.06))
   bone('Humerus',[shoulder,elbow],.025,.023,steps=3,sides=8)
   sphere('Elbow joint',elbow,(.031,.029,.029),'Ivory',10)
   active[0]='Forearm.'+arm
   bone('Radius',[elbow+Vector((.012,0,0)),hand+Vector((.012,0,0))],.015,.014,steps=3,sides=7)
   bone('Ulna',[elbow-Vector((.012,0,0)),hand-Vector((.012,0,0))],.015,.014,steps=3,sides=7)
   active[0]='Hand.'+arm
   for finger in range(4):
    off=Vector((0,(finger-1.5)*.013,0))
    bone('Finger phalanges',[hand+off,hand+off+Vector((.035,0,-.012)),hand+off+Vector((.04,0,-.036))],.0065,.0055,steps=2,sides=5)
  center=shield_hand+Vector((.01,side*.055,-.025));outline=[(-.16,.23),(.15,.23),(.19,.02),(.12,-.16),(0,-.34),(-.12,-.16),(-.19,.02)]
  active[0]='Hand.'+('L' if side<0 else 'R')
  v=[(center.x,center.y+side*.055,center.z)]
  v += [(center.x+x,center.y,center.z+z)for x,z in outline]
  f=[(0,1+i,1+(i+1)%len(outline))for i in range(len(outline))]
  shield=mesh('Convex purple kite shield',v,f,'Cloth',smooth=True,uv=[(.5,.5)]+[(x+.5,z+.5)for x,z in outline])
  for i in range(len(outline)):
   bone('Forged shield rim',[v[i+1],v[(i+1)%len(outline)+1]],.012,.012,steps=1,sides=6,mat='Iron')
  art.crest((center.x,center.y+side*.066,center.z+.02),side,.30)
  # Spears angle forward over the wall; alternate crew carry raised swords.
  active[0]='Hand.'+('L' if side>0 else 'R')
  if pose<2:
   end=weapon_hand+Vector((.24 if pose==0 else .09,0,.86));base=weapon_hand-Vector((.22,0,.70))
   cylinder('Ash spear shaft',base,end,.014,'Oak',8)
   a=end;points=[a+Vector((-.035,0,0)),a+Vector((0,0,.25)),a+Vector((.045,0,.02)),a+Vector((0,-.015,.065)),a+Vector((0,.015,.065))]
   mesh('Forged leaf spearhead',points,[(0,1,3),(1,2,3),(0,4,1),(1,4,2),(0,3,2,4)],'SteelEdge',smooth=False)
  else:
   direction=Vector((.62 if pose==2 else -.28,0,.75)).normalized();cross=Vector((0,1,0));base=weapon_hand+direction*.05;tip=base+direction*.72
   verts=[base-cross*.045,base+cross*.045,tip,base+Vector((.015,0,0))+direction*.30,base-Vector((.015,0,0))+direction*.30]
   mesh('Bevelled sword blade',verts,[(0,2,3),(2,1,3),(0,4,2),(1,2,4)],'SteelEdge',smooth=False)
   cylinder('Sword crossguard',base-cross*.10,base+cross*.10,.012,'Iron',8)
   cylinder('Wrapped sword grip',weapon_hand-direction*.10,base,.020,'Oak',8)
  # Consolidate each pose without touching shared cached geometry used by others.
  pieces=objects[start:];bpy.ops.object.select_all(action='DESELECT')
  for o in pieces:o.select_set(True)
  pieces[0].data=pieces[0].data.copy();bpy.context.view_layer.objects.active=pieces[0];bpy.ops.object.join();unit=bpy.context.object
  bpy.ops.object.transform_apply(location=False,rotation=True,scale=True);unit.name='CrewPose'+str(pose);objects[start:]=[unit]
  if pose==0:unit_zero=unit
  bpy.context.scene.render.engine='CYCLES';bpy.context.scene.cycles.samples=16;bpy.context.scene.render.bake.target='VERTEX_COLORS'
  color=unit.data.color_attributes.new(name='COLOR_0',type='BYTE_COLOR',domain='CORNER');unit.data.color_attributes.active_color=color
  bpy.ops.object.bake(type='AO')
  for value in color.data:a=.20+.80*value.color[0];value.color=(a,a,a,1)
  print('CREW_POSE_READY',pose,flush=True)
 g['finish']=old_finish
 # The common warrior also has a real joint rig and a walking cycle. Static crew
 # poses use the same anatomy and armour; they are not sprite substitutes.
 bpy.ops.object.select_all(action='DESELECT')
 arm_data=bpy.data.armatures.new('WarriorSkeleton');rig=bpy.data.objects.new('WarriorRig',arm_data);bpy.context.collection.objects.link(rig)
 rig.select_set(True);bpy.context.view_layer.objects.active=rig;bpy.ops.object.mode_set(mode='EDIT')
 specs=[('Root',(0,0,0),(0,0,.12),None),('Pelvis',(-.025,0,.82),(-.025,0,.95),'Root'),('Spine',(-.025,0,.90),(-.025,0,1.20),'Pelvis'),('Chest',(-.025,0,1.20),(-.02,0,1.43),'Spine'),('Head',(.005,0,1.45),(.005,0,1.73),'Chest')]
 for s,tag in [(-1,'L'),(1,'R')]:
  knee=(.08+s*.025,s*.10,.47);ankle=(.02,s*.10,.10)
  specs.extend([('Thigh.'+tag,(-.025,s*.08,.82),knee,'Pelvis'),('Shin.'+tag,knee,ankle,'Thigh.'+tag),('Foot.'+tag,ankle,(.15,s*.10,.04),'Shin.'+tag)])
  hand=(.20,-.32,1.02)if s<0 else(.28,.25,1.13)
  specs.extend([('UpperArm.'+tag,(.01,s*.205,1.37),(.07,s*.30,1.12),'Chest'),('Forearm.'+tag,(.07,s*.30,1.12),hand,'UpperArm.'+tag),('Hand.'+tag,hand,tuple(Vector(hand)+Vector((.06,0,0))),'Forearm.'+tag)])
 for name,a,b,parent in specs:
  eb=arm_data.edit_bones.new(name);eb.head=a;eb.tail=b
  if parent:eb.parent=arm_data.edit_bones[parent]
 bpy.ops.object.mode_set(mode='OBJECT')
 modifier=unit_zero.modifiers.new('Anatomical articulated skeleton','ARMATURE');modifier.object=rig
 unit_zero.parent=rig
 scene=bpy.context.scene;scene.render.fps=24;scene.frame_start=1;scene.frame_end=33
 for k in range(9):
  frame=1+k*4;phase=k/8*math.tau
  for s,tag in [(-1,'L'),(1,'R')]:
   p=phase+(math.pi if s>0 else 0)
   for name,angle in [('Thigh.'+tag,.34*math.sin(p)),('Shin.'+tag,.38*max(0,-math.sin(p))),('Foot.'+tag,-.12*math.sin(p)),('UpperArm.'+tag,-.10*math.sin(p)),('Forearm.'+tag,.055*math.sin(p))]:
    pb=rig.pose.bones[name];axis=arm_data.bones[name].matrix_local.to_3x3().inverted()@Vector((0,1,0));pb.rotation_mode='QUATERNION';pb.rotation_quaternion=Quaternion(axis,angle);pb.keyframe_insert('rotation_quaternion',frame=frame)
  pb=rig.pose.bones['Pelvis'];pb.location=arm_data.bones['Pelvis'].matrix_local.to_3x3().inverted()@Vector((0,0,.012*math.sin(phase*2)));pb.keyframe_insert('location',frame=frame)
 rig.animation_data.action.name='Warrior_Walk';scene.frame_set(1)
 for image in bpy.data.images:
  if image.source=='FILE':image.pack()
 bpy.ops.wm.save_as_mainfile(filepath=str(root/'tools/bonebreaker-crew.blend'))
 target=out/'tank/armoured-crew.glb'
 bpy.ops.export_scene.gltf(filepath=str(target),export_format='GLB',export_apply=True,export_vertex_color='ACTIVE',export_animations=False)
 art.finalize_glb(target)
 bpy.ops.object.select_all(action='DESELECT');rig.select_set(True);unit_zero.select_set(True)
 bpy.ops.export_scene.gltf(filepath=str(out/'skeleton.glb'),export_format='GLB',use_selection=True,export_apply=False,export_vertex_color='ACTIVE',export_animations=True)
 art.finalize_glb(out/'skeleton.glb')
 print('ARMOURED_CREW_READY',target.stat().st_size,flush=True)
