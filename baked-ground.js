// v5.7.1 baked battleground: seamless ray-lit ground tiles blended with noise masks, worn lanes and flagstone paths along the
// enemy routes, baked props (dead trees, headstones, fences, rubble, bone piles, ley crystals) with real cast shadows,
// moon / torch light.  Everything is composited ONCE into the cached terrain canvas (zero extra per-frame cost, except a
// handful of warm light sprites).  Act I only; ?baked=0, phones (lowmem) and Act II keep the previous ground.
(function(){
 const B=window.BAKED,GM=B&&B.ground;if(!GM||typeof renderTerrain!=='function'||typeof terr==='undefined')return;
 const bk=window.__baked;if(!bk)return;
 const V='?v='+(B.version||1)+'g8'+(typeof V5_VERSION!=='undefined'?V5_VERSION:'');
 const TI={};let PA=null,ready=false,want=0,got=0,loadStarted=false;
 function loadAll(){if(loadStarted)return;loadStarted=true;const f=(k,file)=>{want++;const im=new Image();im.decoding='async';im.onload=()=>{TI[k]=im;if(++got===want){ready=true;rerender();}};im.onerror=()=>{console.warn('ground art missing',file);};im.src='assets/baked/'+file+V;};
  for(const n in GM.tiles)if(!/^(snow|slush|ash)$/.test(n))f(n,'ground_'+n+'.webp');f('props','ground_props.webp');}
 if(bk.on)loadAll();
 const _tg=bk.toggle;bk.toggle=function(v){const r=_tg.apply(this,arguments);if(r)loadAll();rerender();return r;};
 function rerender(){try{if(typeof G!=='undefined'&&G.mseed!=null&&G.act!==2&&(G.mode==='play'||G.mode==='paused'||G.mode==='placeBase')){withSeed(G.mseed,()=>{renderTerrain();});}}catch(e){console.warn('ground re-render',e);}}
 const on=()=>bk.on&&!/[?&]ground=0/.test(location.search)&&ready&&typeof G!=='undefined'&&G.act!==2&&!(typeof ACT2!=='undefined'&&ACT2);
 const mul=s=>{let a=s>>>0;return()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};};
 const sm=(a,b,x)=>{const t=Math.max(0,Math.min(1,(x-a)/(b-a)));return t*t*(3-2*t);};
 const P2=GM.P||2;
 let MK={},stageKey=null,GRS=null,MW8=0,MH8=0;
 // ---------- low-frequency material masks (1 px = 8 world px, bilinear-upscaled when composited) ----------
 function makeMasks(seed){const mw=Math.ceil(WPX/8),mh=Math.ceil(HPX/8);MW8=mw;MH8=mh;const out={};
  const defs={grass:{s:101,sc:430,lo:.565,hi:.615,sc2:60,amp:.2},mud:{s:201,sc:360,lo:.405,hi:.35,sc2:50,amp:.22,inv:1},frost:{s:301,sc:520,lo:.5,hi:.66,sc2:70,amp:.24},rime:{s:301,sc:520,lo:.45,hi:.6,sc2:70,amp:.24}};
  const arr={};for(const k in defs)arr[k]=new Float32Array(mw*mh);
  for(let y=0;y<mh;y++)for(let x=0;x<mw;x++){const wx=x*8,wy=y*8,i=y*mw+x;
   for(const k in defs){const d=defs[k];const v=fbm(wx/d.sc,wy/d.sc,seed+d.s)+(fbm(wx/d.sc2,wy/d.sc2,seed+d.s+5)-.5)*d.amp;arr[k][i]=d.inv?sm(d.lo,d.hi,v):sm(d.lo,d.hi,v);}
   // grass wins over mud / frost
   arr.mud[i]*=1-arr.grass[i]*.85;arr.frost[i]*=1-arr.grass[i]*.9;arr.rime[i]*=1-arr.grass[i]*.35;}
  for(const k in defs){const c=mkCanvas(mw,mh),g=c.getContext('2d'),im=g.createImageData(mw,mh),a=arr[k];for(let i=0;i<mw*mh;i++){im.data[i*4]=255;im.data[i*4+1]=255;im.data[i*4+2]=255;im.data[i*4+3]=Math.round(a[i]*255);}g.putImageData(im,0,0);out[k]=c;}
  GRS=arr;return out;}
 const gval=(k,x,y)=>{const a=GRS&&GRS[k];if(!a)return 0;const i=Math.min(MH8-1,Math.max(0,y>>3))*MW8+Math.min(MW8-1,Math.max(0,x>>3));return a[i];};
 // draw a tile pattern through a mask canvas (mask scaled by `ms` world px per mask px) into the terrain, chunked to keep memory low
 const CH=1056;let cc=null;
 function layer(img,mask,ms,ox,oy,alpha,sc){if(!cc){cc=mkCanvas(CH,CH);}const c=cc.getContext('2d');const pat=c.createPattern(img,'repeat');
  for(let cy=0;cy<HPX;cy+=CH)for(let cx=0;cx<WPX;cx+=CH){const w=Math.min(CH,WPX-cx),h=Math.min(CH,HPX-cy);
   c.globalCompositeOperation='source-over';c.globalAlpha=1;c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,CH,CH);
   c.save();c.translate(-cx+ox,-cy+oy);if(sc&&sc!==1)c.scale(sc,sc);c.fillStyle=pat;c.fillRect((cx-ox)/(sc||1),(cy-oy)/(sc||1),w/(sc||1)+2,h/(sc||1)+2);c.restore();
   c.globalCompositeOperation='destination-in';c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';c.drawImage(mask,cx/ms,cy/ms,w/ms+1,h/ms+1,0,0,w+ms,h+ms);
   c.globalCompositeOperation='source-over';tg.globalAlpha=alpha;tg.drawImage(cc,0,0,w,h,cx,cy,w,h);tg.globalAlpha=1;}}
 // ---------- sprite stamping ----------
 function stamp(name,x,y,sc,R,idx){const L=GM.props[name];if(!L||!TI.props)return;const e=L[idx!==undefined?idx%L.length:Math.floor(R()*L.length)];const s=sc/P2;
  tg.drawImage(TI.props,e.x,e.y,e.w,e.h,x-e.ax*s,y-e.ay*s,e.w*s,e.h*s);return e;}
 // ---------- stage 1: ground materials, detail, light (no base needed) ----------
 function stage1(){const seed=mapSeed|0,R=mul(seed^0x51ed),t0=performance.now();
  tg.save();tg.setTransform(1,0,0,1,0,0);tg.globalCompositeOperation='source-over';tg.globalAlpha=1;tg.imageSmoothingEnabled=true;
  tg.fillStyle=tg.createPattern(TI.soil,'repeat');tg.fillRect(0,0,WPX,HPX);
  const masks=makeMasks(seed);
  // soil variants: lighter dry dust patches reuse the lane tile at low alpha, offset so they do not line up
  layer(TI.grass,masks.grass,8,R()*1024|0,R()*1024|0,1,1);
  layer(TI.mud,masks.mud,8,R()*512|0,R()*512|0,1,1.15);
  // grim pass (round 4: a touch lighter toward moonlit mid-tones): deepen the earth before the frost goes on, so frost and snow catch the light against near-black ground
  tg.globalCompositeOperation='multiply';tg.fillStyle='rgb(158,158,168)';tg.fillRect(0,0,WPX,HPX);tg.globalCompositeOperation='source-over';
  layer(TI.frost,masks.frost,8,R()*512|0,R()*512|0,1,1);
  // round 3: thin rime (cracks, grass blades, crystals) feathers out past the frost patches and over the grass
  if(TI.rime)layer(TI.rime,masks.rime,8,137,291,.9,1);
  // large soft value variation: shadowed hollows and lighter ridges
  tg.globalCompositeOperation='multiply';
  for(let i=0;i<WPX*HPX/110000;i++){const x=R()*WPX,y=R()*HPX,r=90+R()*260,gr=tg.createRadialGradient(x,y,0,x,y,r);gr.addColorStop(0,'rgba(30,30,38,.42)');gr.addColorStop(1,'rgba(30,30,38,0)');tg.fillStyle=gr;tg.fillRect(x-r,y-r,r*2,r*2);}
  tg.globalCompositeOperation='screen';
  for(let i=0;i<WPX*HPX/160000;i++){const x=R()*WPX,y=R()*HPX,r=160+R()*380,gr=tg.createRadialGradient(x,y,0,x,y,r);const cool=R()<.7;gr.addColorStop(0,cool?'rgba(70,92,140,.10)':'rgba(110,84,56,.06)');gr.addColorStop(1,'rgba(0,0,0,0)');tg.fillStyle=gr;tg.fillRect(x-r,y-r,r*2,r*2);}
  tg.globalCompositeOperation='source-over';
  // graves: dark settled soil + baked headstones
  if(typeof graves!=='undefined'){for(const g of graves){const gr=tg.createRadialGradient(g.x,g.y,0,g.x,g.y,90);gr.addColorStop(0,'rgba(18,24,14,.55)');gr.addColorStop(1,'rgba(18,24,14,0)');tg.fillStyle=gr;tg.fillRect(g.x-90,g.y-90,180,180);
    for(const s of g.stones.slice().sort((a,b)=>a.y-b.y)){const k=s.k===2&&(s.x+s.y)%3<1?3:Math.min(2,s.k);stamp('hs'+k,s.x,s.y+6,1.05,R,Math.floor(R()*3));}}}
  // small-scale detail: grass tufts on the grass, pebbles, roots, bone litter
  const nT=Math.round(WPX*HPX/4600),nP=Math.round(WPX*HPX/3200),nR=Math.round(WPX*HPX/110000),nB=Math.round(WPX*HPX/60000);
  let c=0;for(let i=0;i<nT*3&&c<nT;i++){const x=R()*WPX,y=R()*HPX;if(gval('grass',x,y)<.55)continue;c++;stamp('tuft',x,y,.8+R()*.6,R);}
  for(let i=0;i<nP;i++){const x=R()*WPX,y=R()*HPX;if(gval('mud',x,y)>.6&&R()<.7)continue;stamp('pebbles',x,y,.7+R()*.6,R);}
  for(let i=0;i<nR;i++){const x=R()*WPX,y=R()*HPX;if(gval('frost',x,y)>.5)continue;stamp('roots',x,y,.8+R()*.5,R);}
  for(let i=0;i<nB;i++){stamp('bonescatter',R()*WPX,R()*HPX,.8+R()*.4,R);}
  // glowing ley seams and a few ritual circles
  tg.lineCap='round';tg.lineJoin='round';
  // (v5.9 grim pass) the glowing ley seams and dashed ritual circles were removed: drawn effect geometry, not painted ground.
  // Their random draws are kept so the rest of the map layout (props, graves, lanes) stays identical.
  for(let i=0;i<Math.round(WPX*HPX/190000);i++){R();R();R();const n=5+R()*8|0;for(let j=0;j<n;j++){R();R();R();}}
  for(let i=0;i<14;i++){R();R();R();for(let k=0;k<3;k++)R();}
  // darkened world edge
  tg.globalCompositeOperation='multiply';const E=380;
  for(const [x0,y0,x1,y1,rx,ry,rw,rh] of [[0,0,E,0,0,0,E,HPX],[WPX,0,WPX-E,0,WPX-E,0,E,HPX],[0,0,0,E,0,0,WPX,E],[0,HPX,0,HPX-E,0,HPX-E,WPX,E]]){const gr=tg.createLinearGradient(x0,y0,x1,y1);gr.addColorStop(0,'rgba(8,6,12,.75)');gr.addColorStop(1,'rgba(8,6,12,0)');tg.fillStyle=gr;tg.fillRect(rx,ry,rw,rh);}
  tg.restore();finish1();stageKey=null;TIME.s1=performance.now()-t0;}
 const TIME=window.__bakedGroundTime={};
 function seam(pts,R){tg.save();tg.shadowColor='rgba(110,255,80,.9)';tg.shadowBlur=9;tg.strokeStyle='rgba(120,255,90,.55)';tg.lineWidth=3.2;tg.beginPath();tg.moveTo(pts[0][0],pts[0][1]);for(const p of pts)tg.lineTo(p[0],p[1]);tg.stroke();
  tg.shadowBlur=0;tg.strokeStyle='rgba(200,255,170,.8)';tg.lineWidth=1.1;tg.stroke();
  // dark fracture beside the glow
  tg.strokeStyle='rgba(8,6,6,.55)';tg.lineWidth=1.6;tg.beginPath();tg.moveTo(pts[0][0]+1.5,pts[0][1]+1.5);for(const p of pts)tg.lineTo(p[0]+1.5,p[1]+1.5);tg.stroke();tg.restore();}
 function circle(x,y,r,R){tg.save();tg.translate(x,y);tg.scale(1,.8);tg.shadowColor='rgba(110,255,80,.8)';tg.shadowBlur=8;tg.strokeStyle='rgba(130,255,100,.5)';tg.lineWidth=1.6;tg.beginPath();tg.arc(0,0,r,0,6.283);tg.stroke();tg.setLineDash([3,5]);tg.beginPath();tg.arc(0,0,r*.72,0,6.283);tg.stroke();tg.setLineDash([]);
  tg.beginPath();for(let k=0;k<3;k++){const a=k*2.094+R()*.2;tg.lineTo(Math.cos(a)*r*.72,Math.sin(a)*r*.72);}tg.closePath();tg.stroke();tg.restore();}
 function finish1(){try{const mg=miniTerr.getContext('2d');mg.imageSmoothingEnabled=true;mg.drawImage(terr,0,0,240,182);}catch(e){}}
 // ---------- stage 2: lanes along the enemy routes + props that avoid them (needs the base position) ----------
 function lanePts(R,sec,bx,by){const a=sectorWorld(sec),dx=bx-a.x,dy=by-a.y,L=Math.hypot(dx,dy)||1,ux=dx/L,uy=dy/L,px=-uy,py=ux;const pts=[],stop=135,n=Math.max(2,Math.floor((L-stop)/22));const ph=R()*100;
  for(let i=0;i<=n;i++){const t=i/n,d=t*(L-stop),w=Math.sin(Math.PI*Math.min(1,t*1.15))*(150*vnoise(t*6.5,ph,7)-62)*(.35+.65*Math.min(1,t*2));pts.push([a.x+ux*d+px*w,a.y+uy*d+py*w,t]);}
  return pts;}
 function stage2(){const b=G.base;if(!b)return;const seed=mapSeed|0,R=mul(seed^0x2bad^((b.x*7+b.y*13)|0)),t0=performance.now();
  const lanes=SECTORS.map(s=>lanePts(R,s,b.x,b.y));
  tg.save();tg.setTransform(1,0,0,1,0,0);tg.globalCompositeOperation='source-over';tg.globalAlpha=1;tg.lineCap='round';tg.lineJoin='round';tg.imageSmoothingEnabled=true;
  const ms=2,mw=Math.ceil(WPX/ms),mh=Math.ceil(HPX/ms);
  const mkMask=(wf,alpha,fl)=>{const raw=mkCanvas(mw,mh),g=raw.getContext('2d');g.fillStyle='#fff';
   lanes.forEach((pts,li)=>{if(fl&&!FLAG.has(li))return;const jr=mul(seed+li*77);for(let i=0;i<pts.length-1;i++){const [x0,y0,t0_]=pts[i],[x1,y1,t1_]=pts[i+1];const steps=4;for(let s=0;s<steps;s++){const f=s/steps,x=x0+(x1-x0)*f,y=y0+(y1-y0)*f,t=t0_+(t1_-t0_)*f;
     if(fl&&t<.35)continue;const w=(fl?15:17)*wf*(.55+.45*Math.min(1,t*3.2))*(.85+.3*vnoise(x/22,y/22,seed+li));g.globalAlpha=alpha*(fl?Math.min(1,(t-.35)*8):Math.min(1,.45+1.1*vnoise(x/38,y/38,seed+li*3+9)));g.beginPath();g.ellipse(x/ms,y/ms,w/ms,w/ms*.92,0,0,6.283);g.fill();}}});
   const out=mkCanvas(mw,mh),og=out.getContext('2d');og.filter='blur('+(fl?1.2:2.4)+'px)';og.drawImage(raw,0,0);og.filter='none';return out;};
  const FLAG=new Set([0,3,5].map(i=>(i+((seed&3)))%8));
  // faint wide wear halo, then the packed dirt lane
  layer(TI.lane,mkMask(1.9,.30,false),ms,(R()*512)|0,(R()*512)|0,.8,1);
  layer(TI.lane,mkMask(1.0,1,false),ms,(R()*512)|0,(R()*512)|0,1,1);
  // ruts, drag marks, edge shadows
  lanes.forEach((pts,li)=>{const jr=mul(seed+li*131);
   for(const side of [-1,1]){tg.strokeStyle='rgba(14,10,8,.5)';tg.lineWidth=4.2;tg.setLineDash([60+jr()*80,6+jr()*18]);tg.beginPath();pts.forEach((p,i)=>{const q=pts[Math.min(pts.length-1,i+1)],pp=pts[Math.max(0,i-1)];const dx=q[0]-pp[0],dy=q[1]-pp[1],l=Math.hypot(dx,dy)||1;const wv=(.55+.45*Math.min(1,p[2]*3))*7.5*side;const x=p[0]-dy/l*wv,y=p[1]+dx/l*wv;if(i)tg.lineTo(x,y);else tg.moveTo(x,y);});tg.stroke();tg.setLineDash([]);
    tg.strokeStyle='rgba(160,140,110,.16)';tg.lineWidth=1.4;tg.beginPath();pts.forEach((p,i)=>{const q=pts[Math.min(pts.length-1,i+1)],pp=pts[Math.max(0,i-1)];const dx=q[0]-pp[0],dy=q[1]-pp[1],l=Math.hypot(dx,dy)||1;const wv=(.55+.45*Math.min(1,p[2]*3))*7.5*side+2.4;const x=p[0]-dy/l*wv-1,y=p[1]+dx/l*wv-1;if(i)tg.lineTo(x,y);else tg.moveTo(x,y);});tg.stroke();}
   // drag marks and scuffs
   for(let k=0;k<pts.length*1.3;k++){const p=pts[(jr()*pts.length)|0],a=jr()*6.28,l=14+jr()*26,ox=(jr()-.5)*34,oy=(jr()-.5)*34;tg.strokeStyle='rgba(18,12,9,'+(.18+jr()*.25)+')';tg.lineWidth=1+jr()*2;tg.beginPath();tg.moveTo(p[0]+ox,p[1]+oy);tg.quadraticCurveTo(p[0]+ox+Math.cos(a)*l*.6,p[1]+oy+Math.sin(a)*l*.6+jr()*6,p[0]+ox+Math.cos(a)*l,p[1]+oy+Math.sin(a)*l);tg.stroke();}
  });
  // flagstone paths: dark edge (ambient occlusion), the stones, a lit lip
  const fm=mkMask(1.12,1,true),fm2=mkMask(1.5,.55,true);
  tg.save();tg.globalCompositeOperation='multiply';tg.filter='blur(1.5px)';tg.drawImage(fm2,0,0,mw,mh,0,0,WPX,HPX);tg.filter='none';tg.restore();
  layer(TI.flag,fm,ms,(R()*512)|0,(R()*512)|0,1,.5);
  // kerb stones and bone litter along the lanes, then props that keep clear of the lanes and the base
  const segs=[];lanes.forEach((pts,li)=>{for(let i=0;i<pts.length-1;i++)segs.push([pts[i][0],pts[i][1],pts[i+1][0],pts[i+1][1]]);});
  const near=(x,y,r)=>{for(const s of segs){const dx=s[2]-s[0],dy=s[3]-s[1],l2=dx*dx+dy*dy||1;let t=((x-s[0])*dx+(y-s[1])*dy)/l2;t=Math.max(0,Math.min(1,t));if(Math.hypot(x-s[0]-dx*t,y-s[1]-dy*t)<r)return true;}return false;};
  const items=[];const placed=[];const ok=(x,y,r,minb,sep)=>{if(x<70||y<70||x>WPX-70||y>HPX-70)return false;if(Math.hypot(x-b.x,y-b.y)<minb)return false;if(near(x,y,r))return false;if(sep){for(const q of placed)if(Math.hypot(q[0]-x,q[1]-y)<sep)return false;}return true;};
  const add=(name,x,y,sc,minb,laneR,sep)=>{if(!ok(x,y,laneR,minb,sep))return false;placed.push([x,y]);items.push([y,name,x,y,sc]);return true;};
  const bigN=WPX*HPX/13.5e6;
  // dead woods: clusters + singles
  for(let k=0,n=14;k<n;k++){const cx=R()*WPX,cy=R()*HPX;for(let j=0,m=5+R()*7|0;j<m;j++){const a=R()*6.28,d=R()*170;add('tree',cx+Math.cos(a)*d,cy+Math.sin(a)*d,.85+R()*.4,520,60,46);}}
  for(let i=0;i<Math.round(34*bigN);i++)add('tree',R()*WPX,R()*HPX,.8+R()*.4,520,60,52);
  for(let i=0;i<Math.round(36*bigN);i++)add('stump',R()*WPX,R()*HPX,.9+R()*.3,300,40,0);
  for(let i=0;i<Math.round(60*bigN);i++)add('rubble',R()*WPX,R()*HPX,.9+R()*.4,380,52,0);
  for(let i=0;i<Math.round(55*bigN);i++)add('bonepile',R()*WPX,R()*HPX,.9+R()*.4,380,50,0);
  for(let i=0;i<Math.round(24*bigN);i++)add('fence',R()*WPX,R()*HPX,.95+R()*.25,420,70,0);
  for(let i=0;i<Math.round(14*bigN);i++)add('ribarch',R()*WPX,R()*HPX,1.0+R()*.2,520,90,200);
  for(let i=0;i<Math.round(28*bigN);i++)add('skullpike',R()*WPX,R()*HPX,1,300,40,0);
  for(let i=0;i<Math.round(40*bigN);i++){const x=R()*WPX,y=R()*HPX;if(add('hs'+(R()*4|0),x,y,1.05,320,40,0)){}}
  const crystals=[];for(let i=0;i<Math.round(34*bigN);i++){const x=R()*WPX,y=R()*HPX;if(add('crystal',x,y,1.0+R()*.3,460,60,80))crystals.push([x,y]);}
  // ley glow pooled on the ground under each crystal outcrop, with seams radiating
  for(const [x,y] of crystals){tg.save();tg.globalCompositeOperation='screen';const g=tg.createRadialGradient(x,y,0,x,y,70);g.addColorStop(0,'rgba(90,255,80,.38)');g.addColorStop(1,'rgba(90,255,80,0)');tg.fillStyle=g;tg.fillRect(x-70,y-70,140,140);tg.restore();
   for(let k=0;k<3;k++){R();for(let j=0;j<5;j++)R();}}
  // bone litter strewn along the lanes
  segs.forEach((s,i)=>{if(i%3===0){const x=s[0]+(R()-.5)*60,y=s[1]+(R()-.5)*60;if(Math.hypot(x-b.x,y-b.y)>200)items.push([y,'bonescatter',x,y,.9+R()*.3]);}});
  items.sort((p,q)=>p[0]-q[0]);for(const it of items)stamp(it[1],it[2],it[3],it[4],R);
  tg.restore();finish1();stageKey=seed+'|'+(b.x|0)+','+(b.y|0);TIME.s2=performance.now()-t0;}
 // ---------- hooks ----------
 const _rt=renderTerrain;renderTerrain=function(){if(!on()){_rt.apply(this,arguments);stageKey=null;return;}try{stage1();}catch(e){console.error('ground stage1',e);_rt.apply(this,arguments);}stageKey=null;};
 const _dd=drawDecals52;
 // warm torch light: the existing per-building ground pools get a warm tint and a little more strength (no extra draw pass)
 try{if(bk.on&&typeof POOL56==='object'){const W=[255,160,80];for(const k in POOL56){const c=POOL56[k].split(',').map(Number);POOL56[k]=c.map((v,i)=>Math.round(v*.55+W[i]*.45)).join(',');}}
  if(typeof poolSpr56==='function'){const _ps=poolSpr56;poolSpr56=function(c){const k=POOLSPR56[c];if(k)return k;const r=_ps(c);const g=r.getContext('2d');g.globalCompositeOperation='lighter';g.drawImage(r,0,0);return r;};}}catch(e){}
 drawDecals52=function(t){if(on()&&G.base&&G.mode!=='placeBase'&&stageKey!==(mapSeed|0)+'|'+(G.base.x|0)+','+(G.base.y|0)){try{stage2();}catch(e){console.error('ground stage2',e);stageKey=(mapSeed|0)+'|'+(G.base.x|0)+','+(G.base.y|0);}}
  _dd.apply(this,arguments);};
 window.__bakedGround={stage1,stage2,on,TIME};
})();
