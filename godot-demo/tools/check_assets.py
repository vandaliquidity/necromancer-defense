"""Check the actual shipped GLB buffers and report final mesh budgets."""
import json, struct
from pathlib import Path
import numpy as np

root=Path(__file__).resolve().parents[1]
manifest={}
for name in ['assault_tank','siege_tower','necromancer','skeleton','mage','zombie','tank/armoured-crew']:
    path=root/'assets'/(name+'.glb');data=path.read_bytes()
    magic,version,length=struct.unpack_from('<III',data)
    assert magic==0x46546C67 and version==2 and length==len(data),name
    size,kind=struct.unpack_from('<II',data,12)
    assert kind==0x4E4F534A
    doc=json.loads(data[20:20+size]);binary_offset=20+size+8
    assert all('uri' not in b for b in doc['buffers']), 'Must be self-contained'
    def array(index):
        acc=doc['accessors'][index];view=doc['bufferViews'][acc['bufferView']]
        dtype={5126:'<f4',5125:'<u4',5123:'<u2',5121:'u1'}[acc['componentType']]
        width={'SCALAR':1,'VEC2':2,'VEC3':3,'VEC4':4}[acc['type']]
        offset=binary_offset+view.get('byteOffset',0)+acc.get('byteOffset',0)
        assert offset+acc['count']*width*np.dtype(dtype).itemsize<=len(data)
        return np.frombuffer(data,dtype=dtype,count=acc['count']*width,offset=offset).reshape(-1,width)
    triangles=0
    for mesh in doc['meshes']:
        for prim in mesh['primitives']:
            verts=array(prim['attributes']['POSITION']);indices=array(prim['indices'])
            assert len(indices)%3==0 and indices.max()<len(verts)
            assert np.isfinite(verts).all()
            assert len(array(prim['attributes']['NORMAL']))==len(verts)
            material=doc['materials'][prim['material']]
            textured='baseColorTexture' in material.get('pbrMetallicRoughness',{})
            if textured or 'TEXCOORD_0' in prim['attributes']:
                assert len(array(prim['attributes']['TEXCOORD_0']))==len(verts)
            for target in prim.get('targets',[]):
                assert len(array(target['POSITION']))==len(verts)
                assert np.isfinite(array(target['POSITION'])).all()
            if 'WEIGHTS_0' in prim['attributes']:
                weights=array(prim['attributes']['WEIGHTS_0'])
                assert np.isfinite(weights).all() and np.allclose(weights.sum(axis=1),1,atol=.002)
                if name=='skeleton':
                    assert np.all(np.count_nonzero(weights>.001,axis=1)==1),'Rigid bones and held weapons must not inherit other joint weights'
                    if material.get('name') in ('BladeSteel','HonedEdge'):
                        hand_slots={i for i,node in enumerate(doc['skins'][0]['joints']) if doc['nodes'][node].get('name','').startswith('Hand')}
                        joints=array(prim['attributes']['JOINTS_0'])
                        assert set(joints[weights>.001].ravel()).issubset(hand_slots),'Held weapon geometry must follow a hand joint'
            triangles+=len(indices)//3
    if name in ('skeleton','mage','zombie'):
        assert doc.get('animations'),name+' must animate'
    manifest[name]={'triangles':triangles,'bytes':len(data),'materials':len(doc['materials'])}
    print(name,triangles,'triangles',len(data),'bytes')
(root/'assets/manifest.json').write_text(json.dumps(manifest,indent=2)+'\n')
print('ASSET_CHECK_PASS: seven self-contained GLBs, valid indices, UVs, morphs and skin weights')
