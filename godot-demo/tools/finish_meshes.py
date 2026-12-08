"""Optional Blender finish pass: soften hard metal/wood edges, retain PBR materials.
Run after build_assets.py: blender --background --python tools/finish_meshes.py
Animated troops are deliberately left unchanged so morph topology remains stable.
"""
import bpy, math
from pathlib import Path
root = Path(__file__).resolve().parents[1] / 'assets'
for name in ['assault_tank', 'siege_tower']:
    bpy.ops.wm.read_factory_settings(use_empty=True)
    path = root / (name + '.glb')
    bpy.ops.import_scene.gltf(filepath=str(path))
    for obj in list(bpy.context.scene.objects):
        if obj.type != 'MESH': continue
        bpy.ops.object.select_all(action='DESELECT')
        bpy.context.view_layer.objects.active = obj
        obj.select_set(True)
        bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
        # glTF splits vertices at UV/normal seams. Weld before beveling so the
        # modifier sees solid connected corners instead of disconnected faces.
        bpy.ops.object.mode_set(mode='EDIT')
        bpy.ops.mesh.select_all(action='SELECT')
        bpy.ops.mesh.remove_doubles(threshold=.00001)
        bpy.ops.object.mode_set(mode='OBJECT')
        bevel = obj.modifiers.new('Light catching worn edges', 'BEVEL')
        bevel.width = .022
        bevel.segments = 3
        bevel.limit_method = 'ANGLE'
        bevel.angle_limit = math.radians(46)
        bpy.ops.object.modifier_apply(modifier=bevel.name)
        bpy.ops.object.shade_smooth_by_angle(angle=math.radians(48))
        # Native vertex AO grounds the carved bone, braces and rivets in their
        # recesses. It is retained in GLB COLOR_0, not painted screen shading.
        mesh=obj.data
        color=mesh.color_attributes.get('COLOR_0') or mesh.color_attributes.new(name='COLOR_0',type='BYTE_COLOR',domain='CORNER')
        mesh.color_attributes.active_color=color
        bpy.context.scene.render.engine='CYCLES'
        bpy.context.scene.cycles.samples=8
        bpy.context.scene.render.bake.target='VERTEX_COLORS'
        bpy.ops.object.bake(type='AO')
        for value in color.data:
            c=value.color
            value.color=(.27+.73*c[0],.27+.73*c[1],.27+.73*c[2],1)
        obj.select_set(False)
    bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', export_apply=True,export_vertex_color='ACTIVE')
    print('FINISHED', name, flush=True)
