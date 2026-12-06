"""Reliquary of the Vanquished: compact horse/cart, trophy heads and wreck atlases.
Run python tools/baker/soul_cart.py. Offline only; no renderer ships to the browser.
"""
import os, sys, math, json, random, time
from multiprocessing import Pool
import numpy as np
from PIL import Image
sys.path.insert(0, os.path.dirname(__file__))
from baker import Model
import baker, rig, bones

ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__), '..','..'))
OUT=os.path.join(ROOT,'assets','soul-cart')
DIRS=8; WALK=4; P=1.12
KINDS=['abomination','plagueMother','gravelord','stalker','rotKing','leviathan','alphaHound','bruteMini']

def link(m,a,b,d=1.5,mat='iron'):
    bones.limb(m,a,b,d,d,mat)

from soul_cart_detail import body, head


def render_job(job):
    kind,d,fr,box=job
    if kind=='cart':prims=body(fr/WALK).prims
    elif kind=='wreck':prims=wreck()
    else:prims=head(kind).prims
    return rig.render_unit(prims,d/DIRS*math.tau,box,P,2,ao=(4,10),seed=12,tint=(1.28,1.23,1.18))

def wreck():
    prims=rig.collapse(body(0).prims,2,44,35)
    for p in prims:p.pos*=.55;p.size*=.55
    return prims

def bake():
    os.makedirs(OUT,exist_ok=True);baker.ensure_tracer();start=time.time()
    meta={'dirs':DIRS,'walk':WALK,'P':P,'heads':{}}
    with Pool(min(3,int(os.environ.get('BAKE_JOBS',3)))) as pool:
        for kind in ['cart','wreck']+KINDS:
            model=body(0) if kind in ('cart','wreck') else head(kind)
            samples=[(model.prims,d/DIRS*math.tau) for d in range(DIRS)]
            if kind=='wreck':samples=[(wreck(),d/DIRS*math.tau) for d in range(DIRS)]
            box=rig.box_for(rig.bounds_for(samples),P,pad=4);x0,y0,w,h=box
            nc=WALK if kind=='cart' else 1
            frames=pool.map(render_job,[(kind,d,fr,box) for d in range(DIRS) for fr in range(nc)])
            union=np.zeros((h,w),bool)
            for arr in frames:union|=arr[:,:,3]>6
            ys,xs=np.nonzero(union);cx=max(0,int(xs.min())-2);cy=max(0,int(ys.min())-2)
            ex=min(w,int(xs.max())+3);ey=min(h,int(ys.max())+3)
            frames=[arr[cy:ey,cx:ex] for arr in frames];w=ex-cx;h=ey-cy
            cols=nc*2;rows=math.ceil(len(frames)/cols);sheet=Image.new('RGBA',(cols*w,rows*h))
            for i,arr in enumerate(frames):sheet.paste(Image.fromarray(arr),((i%cols)*w,(i//cols)*h))
            fn=kind+'.webp';sheet.save(os.path.join(OUT,fn),'WEBP',quality=90,method=5)
            item=dict(file=fn,w=w,h=h,cols=cols,ax=round(-x0*P-cx,3),ay=round(-y0*P-cy,3),nc=nc)
            if kind in ('cart','wreck'):meta[kind]=item
            else:meta['heads'][kind]=item
            print('baked',kind,w,h,flush=True)
        meta['points']={k:[round(float(v),3) for v in p] for k,(p,_) in body(0).points.items()}
    with open(os.path.join(OUT,'manifest.json'),'w') as f:json.dump(meta,f,indent=2)
    with open(os.path.join(OUT,'manifest.js'),'w') as f:f.write('window.SOUL_CART_ART='+json.dumps(meta,separators=(',',':'))+';\n')
    print('Finished in %.1fs'%(time.time()-start),flush=True)

if __name__=='__main__':bake()
