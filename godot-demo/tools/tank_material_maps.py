"""Derive game PBR data maps from the authored albedo atlas (not a replacement render)."""
from pathlib import Path
import numpy as np
from PIL import Image,ImageFilter
root=Path(__file__).resolve().parents[1]/'assets/tank'
image=Image.open(root/'material-atlas-v3.png').convert('RGB');rgb=np.asarray(image,dtype=float)/255
height=rgb.mean(axis=2)
dy,dx=np.gradient(height)
normal=np.stack([-dx*7,dy*7,np.ones_like(height)],axis=2)
normal/=np.linalg.norm(normal,axis=2)[:,:,None]
Image.fromarray(np.uint8(np.clip(normal*.5+.5,0,1)*255)).save(root/'material-normal.png')
h,w=height.shape;orm=np.ones((h,w,3))
orm[:h//2,:w//2,1]=.83;orm[:h//2,:w//2,2]=0
orm[:h//2,w//2:,1]=.48;orm[:h//2,w//2:,2]=.68
orm[h//2:,:w//2,1]=.92;orm[h//2:,:w//2,2]=0
orm[h//2:,w//2:,1]=.96;orm[h//2:,w//2:,2]=0
orm[:,:,1]=np.clip(orm[:,:,1]+(height-.4)*.08,0,1)
Image.fromarray(np.uint8(orm*255)).save(root/'material-orm.png')
print('TANK_PBR_MAPS_READY',w,h)
