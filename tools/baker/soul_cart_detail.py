"""Refined Reliquary sculpt shared by the sprite baker and editable GLB export.
The model uses fixed-topology primitive surfaces so its gait can be exported as morphs.
"""
import math
import numpy as np
from baker import Model
import bones

TAU=math.tau

def seg(m,a,b,d=1,mat='iron',end=None):bones.limb(m,a,b,d,d if end is None else end,mat)

def chain(m,top,bottom,links=4):
    for i in range(links):
        z=top+(bottom-top)*(i+.5)/links
        for k in range(8):
            a=k/8*TAU;b=(k+1)/8*TAU
            p=(1.1*math.cos(a),0,z+2.1*math.sin(a));q=(1.1*math.cos(b),0,z+2.1*math.sin(b))
            if i%2:p=(0,p[0],p[2]);q=(0,q[0],q[2])
            seg(m,p,q,.55)

def skull(m,pos=(0,0,0),scale=1,skin='bone',eyes='violet'):
    """A cheekbone/mandible silhouette with recessed orbits, nasal cavity and individual teeth."""
    with m.group(pos):
        start=len(m.prims)
        m.sphere((-2,0,2),(13,13,16),skin);m.sphere((2.5,0,1),(8,11.5,11),skin)
        for s in (-1,1):
            m.sphere((6.1,s*3.5,3.1),(.75,5,4.3),'void',rot=(s*10,0,s*10))
            m.sphere((6.55,s*3.5,3.1),.72,eyes)
            bones.chain(m,[(3.8,s*1.3,6),(6,s*3.5,6),(4.7,s*6,4.7)],1.7,1.1,skin)
            bones.chain(m,[(4,s*6.1,.2),(7,s*4.5,-1.9),(6,s*2.9,-3)],1.7,1.1,skin)
            bones.chain(m,[(-1,s*5,-.8),(1,s*5.4,-5.8),(6,s*3,-6.4)],1.7,1.2,skin)
        m.cone((6.7,0,.1),3,3,.07,'void',rot=(0,90,0),dy=2.3)
        m.box((5.3,0,-3.5),(4.5,7.4,2.6),'void');seg(m,(5,-3,-6.3),(5,3,-6.3),1.4,skin)
        for j in range(7):
            y=(j-3)*.92;m.box((7.4,y,-2.4),(.8,.62,1.7),'bone');m.box((6.4,y,-5.7),(.7,.6,1.2),'bone')
        # Scale about the requested local centre, not about the whole scene origin.
        origin=np.asarray(pos,float)
        for p in m.prims[start:]:p.pos=origin+(p.pos-origin)*scale;p.size*=scale

def crown(m,z=12,r=8.5):
    for k in range(12):
        a=k/12*TAU;b=(k+1)/12*TAU
        seg(m,(math.cos(a)*r,math.sin(a)*r,z),(math.cos(b)*r,math.sin(b)*r,z),1.6,'gold')
        if k%2==0:
            h=6 if k!=4 else 3.3;p=(math.cos(a)*r,math.sin(a)*r,z+h/2)
            m.cone(p,2.7,h,.05,'gold');m.sphere((p[0],p[1],z),2.4,'iron')

def rag(m,x,y,top,width,length,phase,side=1,mat='cloth'):
    for i in range(5):
        dx=(i-2)*width/5;hem=top-length-(i%3)*1.5
        sway=math.sin(phase*TAU+i*.8)*.65
        m.box((x+dx,y+side*(math.sin(i*1.1)*.65+sway),(top+hem)/2),(width/5+.35,.7,top-hem),mat,rot=(0,0,math.sin(i)*3))
        m.cone((x+dx,y+side*sway,hem-2),width/5,5+(i%2)*2,.02,mat,rot=(180,0,0),dy=.65)

def wheel(m,x,y,phase):
    # Hollow rims and curved double spokes; no solid tyre disc masking the wheelwork.
    for k in range(16):
        a=k/16*TAU+phase*math.pi/2;b=(k+1)/16*TAU+phase*math.pi/2
        for radius,thick,mat in [(13,2,'iron'),(10.6,.75,'gold')]:
            seg(m,(x+math.cos(a)*radius,y,14+math.sin(a)*radius),(x+math.cos(b)*radius,y,14+math.sin(b)*radius),thick,mat)
        if k%2==0:
            q=(x+math.cos(a)*7,y,14+math.sin(a)*7)
            bones.chain(m,[(x,y,14),q,(x+math.cos(a+.12)*12,y,14+math.sin(a+.12)*12)],1.7,1,'bone')
            m.sphere((x+math.cos(a)*13,y,14+math.sin(a)*13),1.6,'gold')
    m.cyl((x,y,14),5,6,'iron',rot=(90,0,0));skull(m,(x,y+(3 if y>0 else -3),14),.32,eyes='void')

def body(phase=0):
    m=Model('soulCart')
    m.box((-24,0,28),(51,44,7),'wood');m.box((-24,0,32),(53,47,3),'plate')
    for y in (-24,24):
        seg(m,(-49,y,32),(1,y,32),2.4,'iron');seg(m,(-48,y,34),(0,y,34),.75,'gold')
        for x in range(-46,0,6):m.sphere((x,y,32.5),1.5,'gold')
        for i in range(8):
            x=-46+i*6.4;length=12+5*math.sin((i+.5)/8*math.pi)
            rag(m,x,y,29,6.7,length,phase,1 if y>0 else -1)
        # Swags, mourning bells and carved skull keystones.
        points=[(-47,y+1,30),(-39,y+2,23),(-25,y+2,21),(-11,y+2,24),(-1,y+1,30)]
        bones.chain(m,points,.6,.6,'gold',joints=False)
        for x,z in [(-43,18),(-25,13),(-7,19)]:
            seg(m,(x,y,z+5),(x,y,z),.6);m.cone((x,y,z-2.5),3.5,4.5,.45,'gold')
        skull(m,(-25,y,29),.45,eyes='void')
    for y in (-28,28):wheel(m,-26,y,phase)
    # Main crown is a continuous organic arch, with a lighter rear brace.
    for x,ry,height,d in [(-15,31,72,5.2),(-40,26,65,3.4)]:
        pts=[(x-2*math.sin(a),ry*math.cos(a),34+height*math.sin(a)) for a in np.linspace(0,math.pi,13)]
        bones.chain(m,pts,d,d*.8,'bone')
        for i,p in enumerate(pts[1:-1]):
            if i%2==0:
                s=-1 if p[1]<0 else 1;tip=(p[0]-1,p[1]+s*5,p[2]+7)
                bones.chain(m,[p,(p[0]-1,p[1]+s*2,p[2]+3),tip],d*.65,.25,'bone')
                m.sphere(p,d*1.2,'bone')
    for y in (-27,27):
        seg(m,(-39,y,50),(-15,y,53),1.4,'iron')
        # Filigree curls distinguish the bier from a simple wooden wagon.
        with m.group((-27,y,43)):
            for s in (-1,1):
                pts=[(math.cos(a)*4,s*.3,math.sin(a)*5) for a in np.linspace(-.3,math.pi*1.4,9)]
                bones.chain(m,pts,.65,.45,'gold',joints=False)
    with m.group((-15,0,103)):crown(m,z=0,r=10)
    for i,y in enumerate((-18,0,18)):
        with m.group((-18,y,0)):chain(m,99-abs(y)*.22,87,links=3)
        # Soul vessels have a visible core behind an open cage, not a solid metal cup.
        m.cyl((-17,y,36),10,2,'iron');m.cyl((-17,y,37.5),9,1,'gold')
        color=['ley','gold_glow','violet'][i];m.sphere((-17,y,45),(6,6,13),color)
        for k in range(4):
            a=k/4*TAU;seg(m,(-17+math.cos(a)*4,y+math.sin(a)*4,38),(-17+math.cos(a)*4,y+math.sin(a)*4,52),.8,'gold')
        m.cyl((-17,y,52),9,1.5,'gold');m.cone((-17,y,54),9,3,.1,'iron');m.sphere((-17,y,56),1.5,color)
        wisp=[(-17+math.sin(j*.8)*1.6,y+math.cos(j*.8)*1.1,56+j*1.55) for j in range(8)]
        bones.chain(m,wisp,.48,.16,color,joints=False)
        m.point('head'+str(i),(-18,y,75));m.point('jar'+str(i),(-17,y,45))
    for y in (-29,29):
        seg(m,(-42,y,32),(-42,y,91),1.2,'iron');skull(m,(-42,y,92),.45,eyes='void')
        rag(m,-45,y,84,13,20,phase,1 if y>0 else -1)
        # An embroidered forked seal on each pennant.
        seg(m,(-46,y+.9,81),(-46,y+.9,70),.6,'gold');seg(m,(-49,y+.9,78),(-43,y+.9,78),.55,'gold')
    for y in (-12,12):
        seg(m,(-4,y,27),(46,y,31),2,'wood');seg(m,(0,y,33),(50,y*.7,43),.65)
    for p in m.prims:p.tag='cart'
    horse_start=len(m.prims)
    # Full descending ribs join a sternum instead of a series of upright hoops.
    for x in range(24,51,4):
        for s in (-1,1):
            bones.chain(m,[(x+1,0,49),(x,s*7,46),(x-1,s*11,38),(x-3,s*8,29),(x-4,s*2,26)],2,1.1,'bone')
    bones.spine(m,(22,0,49),(52,0,49),n=9,d=3.6)
    seg(m,(23,0,26),(47,0,26),1.4,'bone')
    m.sphere((23,0,39),(10,17,12),'bone');m.sphere((50,0,39),(10,18,14),'bone')
    for side in (-1,1):
        for x,offset in [(23,0),(50,.5)]:
            a=math.sin((phase+offset+(0 if side>0 else .5))*TAU);lift=max(0,math.cos((phase+offset+(0 if side>0 else .5))*TAU))*4
            if x==23:pts=[(23,side*7,39),(28-a*2,side*8,28),(20+a*2,side*8,14),(25+a*5,side*8,5+lift)]
            else:pts=[(50,side*7,40),(48-a*2,side*8,28),(51-a*3,side*8,17),(52+a*5,side*8,5+lift)]
            bones.chain(m,pts,3.5,1.8,'bone')
            foot=pts[-1];m.cone((foot[0]+1,foot[1],2.5+lift),5.5,4,.72,'iron',rot=(180,0,0),dy=4.3)
            m.box((foot[0]+3.5,foot[1],2+lift),(.5,3.4,1.6),'void')
        # Scapular plates and a narrow funerary breast harness.
        m.sphere((48,side*8,44),(10,2.2,12),'iron',rot=(0,side*18,0))
        for x in (27,36,45):
            seg(m,(x,side*10,34),(x,side*9,47),.7,'iron');m.sphere((x,side*10,45),1.6,'gold')
        rag(m,33,side*9.5,38,14,14,phase,side)
        for x in (25,48):m.cone((x,side*8,50),2.4,5,.05,'iron',rot=(side*20,0,0))
    # S-curved neck and anatomical horse skull, with recessed sockets and a long nasal bridge.
    bones.chain(m,[(50,0,45),(51,0,56),(55,0,68),(60,0,72)],4.8,3.2,'bone')
    for x,z in [(50,49),(51,55),(53,61),(56,68)]:m.sphere((x,0,z),(5.5,7,4),'bone')
    m.sphere((61,0,68),(13,11,17),'bone',rot=(0,-16,0))
    bones.chain(m,[(64,0,70),(68,0,64),(73,0,56)],5.5,3.4,'bone')
    m.sphere((73,0,55),(8,7,6),'bone');m.box((68,0,52),(13,6.7,2),'void')
    for s in (-1,1):
        m.sphere((62.5,s*5.1,68),(5.5,1.8,5),'void');m.sphere((63,s*6.05,68),1.1,'ley')
        bones.chain(m,[(59,s*5,71),(63,s*6,71),(65,s*4.5,68)],1.5,1,'bone')
        bones.chain(m,[(60,s*4.5,62),(67,s*3.8,49),(73,s*2.5,50)],2.2,1.4,'bone')
        m.sphere((75,s*2.8,55),(2.8,1.3,2.5),'void')
        for j in range(6):m.box((65+j*1.35,s*3.25,53),(1,.75,2),'bone')
        m.cone((57,s*3,78),2.5,6,.15,'bone',rot=(s*14,-20,0),dy=3.7)
        # Chanfron edge and bridle follow the face instead of forming a square helmet.
        bones.chain(m,[(56,s*4,75),(62,s*5,74),(69,s*3.5,61)],1.1,.75,'iron')
        seg(m,(64,s*4,62),(49,s*11,42),.55,'iron')
    m.sphere((61,0,74),(9,6,2.4),'iron');m.sphere((64,0,72),1.5,'gold')
    bones.chain(m,[(22,0,44),(14,0,35),(10,0,22),(13,0,12)],2.2,1,'bone')
    rag(m,10,0,26,6,14,phase,mat='vcloth')
    m.point('horseEye',(63,-6.05,68))
    for p in m.prims[horse_start:]:p.tag='horse'
    return m

def head(kind):
    m=Model(kind)
    if kind=='abomination':
        skull(m,scale=1.3,skin='hide',eyes='ley')
        for s in (-1,1):m.sphere((3,s*6.8,-2),(5,5,7),'hide')
        m.box((5.5,0,-7),(6,15,3),'iron')
        for y in (-6,-3,0,3,6):m.sphere((8.7,y,-7),1.2,'gold')
        for z in range(-2,10,3):
            seg(m,(0,-8.2,z),(3,-8,z+1),.7,'iron');m.sphere((1,-8.3,z+1.3),1.1,'hide')
        m.sphere((-4,3,8),(6,7,5),'hide');m.cone((-5,-3,11),3,7,.1,'bone',rot=(0,-25,0))
    elif kind=='plagueMother':
        skull(m,scale=1.12,eyes='gold_glow')
        m.sphere((-6,0,6),(9,18,20),'shroud')
        for s in (-1,1):
            bones.chain(m,[(-4,s*8,-10),(-5,s*9,4),(-3,s*7,13),(1,s*3,16)],2.6,1.5,'shroud')
            for i in range(4):
                x=-2+i*2.5;seg(m,(x,s*8.3,9),(x+.8,s*8.5,-10-(i%2)*4),.45,'gold')
        for y in (-7,-3.5,0,3.5,7):m.sphere((-.8,y,14),1.8,'gold')
        for y in (-6,-3,0,3,6):m.box((2.7,y,12),(3,2.7,2.5),'shroud',rot=(0,y,0))
    elif kind in ('gravelord','rotKing'):
        skull(m,scale=1.1,eyes='violet' if kind=='gravelord' else 'ley');crown(m,z=12,r=8.5)
        for s in (-1,1):
            rag(m,-2,s*6,-2,6,8,0,side=s,mat='vcloth' if kind=='gravelord' else 'shroud')
        m.sphere((7.5,0,9),1.7,'violet' if kind=='gravelord' else 'ley')
    elif kind=='leviathan':
        m.sphere((-3,0,2),(22,18,16),'whale');m.sphere((8,0,-1),(14,15,9),'bone')
        m.box((8,0,-4),(16,12,4),'void');m.box((8,0,-7),(17,13,2),'bone')
        for s in (-1,1):
            m.sphere((6,s*7.5,4),(5,1.8,4),'void');m.sphere((7,s*8.2,4),1.3,'violet')
            for j in range(7):m.cone((2+j*2,s*5,-2),1.2,5+(j%2),.02,'bone',rot=(180,0,0))
    elif kind in ('alphaHound','stalker'):
        skull(m,scale=.95,skin='fur' if kind=='alphaHound' else 'hide',eyes='ember')
        m.sphere((10,0,-1),(12,7,6),'bone');m.sphere((15,0,0),(3,5,3),'void')
        for s in (-1,1):
            m.cone((-4,s*5,12),4.5,9,.06,'bone',rot=(s*16,-15,0))
            m.cone((7,s*3.3,-5),1.8,6,.05,'bone',rot=(180,0,0))
    else:
        skull(m,eyes='ley');m.sphere((-3,0,8),(14,13,6),'iron');seg(m,(4,-6,7),(4,6,7),1.7,'gold')
    return m
