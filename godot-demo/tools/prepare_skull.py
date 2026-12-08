"""Build two reusable LODs of the CC0 Petkovic skull in the authored model basis."""
import bpy, numpy as np
from pathlib import Path
root=Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(root/'tools/skull-source.glb'))
obj=next(o for o in bpy.context.scene.objects if o.type=='MESH')
bpy.context.view_layer.objects.active=obj
world=np.array([obj.matrix_world@v.co for v in obj.data.vertices])
# glTF Y-up to authored Z-up. Face +Z becomes authored +X.
# Blender's importer has already converted glTF to Blender Z-up.
q=np.column_stack([-world[:,1],world[:,0],world[:,2]])
q=(q-(q.max(axis=0)+q.min(axis=0))/2)/(q.max(axis=0)-q.min(axis=0))*[10,8,11]
for v,p in zip(obj.data.vertices,q):v.co=p
obj.matrix_world.identity()
for name,count in [('skull-detail',14000),('skull-troop',2200)]:
    lod=obj.copy();lod.data=obj.data.copy();bpy.context.collection.objects.link(lod)
    bpy.context.view_layer.objects.active=lod
    modifier=lod.modifiers.new('Game LOD','DECIMATE')
    modifier.ratio=count/(len(lod.data.polygons))
    bpy.ops.object.modifier_apply(modifier=modifier.name)
    mesh=lod.data;mesh.calc_loop_triangles()
    v=np.array([p.co for p in mesh.vertices],dtype=np.float32)
    n=np.array([p.vector for p in mesh.vertex_normals],dtype=np.float32)
    f=np.array([p.vertices for p in mesh.loop_triangles],dtype=np.uint32)
    uv=np.column_stack([np.arctan2(v[:,1],v[:,0])/np.pi/2+.5,v[:,2]/11+.5]).astype(np.float32)
    np.savez_compressed(root/'tools'/(name+'.npz'),v=v,n=n,f=f,uv=uv)
    print(name,len(f),'triangles',flush=True)
    bpy.data.objects.remove(lod,do_unlink=True)
