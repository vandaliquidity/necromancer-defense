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
DIRS=8; WALK=4; P=1.2
KINDS=['abomination','plagueMother','gravelord','stalker','rotKing','leviathan','alphaHound','bruteMini']

def link(m,a,b,d=1.5,mat='iron'):
    bones.limb(m,a,b,d,d,mat)

def wheel(m,x,y,phase):
    m.cyl((x,y,13),25,3.6,'iron',rot=(90,0,0))
    m.cyl((x,y+(2 if y>0 else -2),13),19,1,'void',rot=(90,0,0))
    for k in range(8):
        a=(k/8+phase/4)*math.tau
        link(m,(x,y+(3 if y>0 else -3),13),(x+math.cos(a)*11,y+(3 if y>0 else -3),13+math.sin(a)*11),1.5,'bone')
    m.sphere((x,y+(3 if y>0 else -3),13),4.5,'gold')

def body(phase=0):
    m=Model('soulCart')
    # A low funeral bier, brass bindings and burgundy mourning cloth.
    m.box((-24,0,25),(48,42,7),'dstone')
    m.box((-24,0,30),(50,44,4),'plate')
    for x in (-40,-26,-12):m.box((x,0,32),(1.4,42,1.2),'gold')
    for y in (-22,22):
        m.box((-24,y,27),(49,2.5,10),'gold')
        for k in range(5):
            m.box((-45+k*9,y,23),(8,1,10+(k%2)*5),'cloth',rot=(0,0,math.sin(phase*math.tau)*3))
    for y in (-27,27): wheel(m,-27,y,phase)
    # Paired giant rib arches meet below a broken crown.
    for x in (-39,-10):
        pts=[(x,-22,31),(x,-28,51),(x,-23,78),(x,-10,95),(x,0,99),(x,10,95),(x,23,78),(x,28,51),(x,22,31)]
        bones.chain(m,pts,5,3.5,'bone')
        for y,z in [(-25,65),(-19,86),(19,86),(25,65)]:m.cone((x,y,z+4),4,11,.05,'bone',rot=(0,-15 if y<0 else 15,0))
    link(m,(-40,0,93),(-8,0,93),2.5,'gold')
    for y in (-10,-5,0,5,10):
        link(m,(-25,y,94),(-25,y,101+(3 if y==0 else 0)),1.8,'gold')
    for y in (-14,0,14):
        link(m,(-24,y,91),(-24,y,73),1.2)
        for z in range(75,90,4): m.sphere((-24,y,z),2,'gold')
        m.cyl((-19,y,34),10,2,'gold')
        m.sphere((-19,y,42),(6.5,6.5,13),{ -14:'ley',0:'gold_glow',14:'violet'}[y])
        for sx,sy in [(-3.5,-3.5),(-3.5,3.5),(3.5,-3.5),(3.5,3.5)]:link(m,(-19+sx,y+sy,35),(-19+sx,y+sy,49),1.1)
        m.cyl((-19,y,49),10,2,'gold');m.cone((-19,y,52),9,4,.15,'gold')
        m.point('head'+str((y+14)//14),(-24,y,68))
        m.point('jar'+str((y+14)//14),(-19,y,42))
    # Mourning bells, pennants and skull-finials.
    for y in (-22,22):
        link(m,(-42,y,31),(-42,y,84),1.5)
        m.box((-42,y,72),(1,15,19),'cloth',rot=(math.sin(phase*math.tau)*4,0,0))
        m.cone((-42,y,57),4.5,5,.4,'gold')
        bones.skull(m,(-42,y,85),.45,eyes='ley')
    # Long shafts and chains join the horse to the bier.
    for y in (-12,12):
        link(m,(-9,y,24),(41,y,28),2.2,'wood')
        link(m,(0,y,31),(46,y*.7,39),1,'iron')
    # Readable skeletal horse, positive X is its muzzle.
    for x in (25,31,37,43):
        bones.hoops(m,[x],8.5,11,z=35,d=1.8,n=5)
    bones.spine(m,(21,0,45),(48,0,45),n=8,d=3.2)
    for x in (23,48):m.sphere((x,0,37),(8,14,9),'bone')
    for side in (-1,1):
        for x,offset in [(24,0),(47,.5)]:
            a=math.sin((phase+offset+(0 if side>0 else .5))*math.tau)
            foot=x+a*5;lift=max(0,math.cos((phase+offset+(0 if side>0 else .5))*math.tau))*4
            hip=(x,side*6,36);knee=(x-a*3,side*7,18+lift);hoof=(foot,side*7,3+lift)
            bones.chain(m,[hip,knee,hoof],2.8,1.6,'bone')
            m.box(hoof,(5,4,4),'iron')
        # Barding leaves the ribs exposed.
        m.box((46,side*7,41),(10,2,10),'iron',rot=(0,side*15,0))
        m.box((31,side*8,34),(13,1,14),'cloth')
        for x in (26,35,44):m.sphere((x,side*8,42),2,'gold')
    bones.chain(m,[(48,0,43),(54,0,51),(56,0,61)],4,3,'bone')
    m.sphere((60,0,62),(17,7,10),'bone',rot=(0,-15,0))
    m.sphere((68,0,58),(10,6,6),'bone')
    m.box((65,0,55),(11,5,2),'iron')
    m.box((59,0,66),(10,7,2),'iron',rot=(0,12,0));m.sphere((62,0,67),2.5,'gold')
    for y in (-3.4,3.4):m.sphere((60,y,63),2.3,'ley')
    for y in (-2,2):m.cone((55,y,70),2.5,8,.05,'bone',rot=(0,-25,0))
    bones.chain(m,[(22,0,40),(16,0,30),(14,0,20)],2,1,'bone')
    m.point('horseEye',(60,-3.4,63))
    return m

def head(kind):
    m=Model(kind)
    if kind=='abomination':
        m.sphere((0,0,0),(19,15,21),'hide');m.box((5,0,-6),(11,15,5),'iron')
        for y in (-4,4):m.sphere((8.5,y,2),3.5,'ley')
        for z in range(-5,10,4):m.box((4,-7,z),(4,1.3,1),'iron')
        m.cone((0,0,13),4,9,.1,'bone',rot=(0,-20,0))
    elif kind=='plagueMother':
        m.box((-5,0,0),(7,20,24),'shroud');m.sphere((-4,0,10),(14,21,10),'shroud');bones.skull(m,(3.5,0,-1),1.5,eyes='gold_glow')
        for y in (-8.5,8.5):m.box((0,y,-6),(12,1,19),'shroud',rot=(0,y,0))
    elif kind=='leviathan':
        m.sphere((0,0,0),(26,19,17),'whale');m.box((10,0,-5),(12,15,4),'bone')
        for y in (-6,6):m.sphere((9,y,3),3,'violet')
        for y in (-5,0,5):m.cone((14,y,-2),2,7,.05,'bone')
    elif kind in ('alphaHound','stalker'):
        m.sphere((-2,0,0),(17,14,16),'fur' if kind=='alphaHound' else 'hide')
        m.sphere((8,0,-3),(16,8,7),'bone');m.cone((-4,0,10),4,9,.1,'bone')
        for y in (-4,4):m.sphere((4,y,3),2.5,'ember')
    else:
        bones.skull(m,(0,0,0),1.5,eyes='violet' if kind=='gravelord' else 'ley')
        if kind in ('gravelord','rotKing'):
            m.cyl((0,0,10),15,3,'gold')
            for k in range(5):
                a=k/5*math.tau;m.cone((math.cos(a)*6,math.sin(a)*6,14),2.6,9,.1,'gold')
        else:m.box((0,0,7),(13,12,5),'iron')
    return m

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
