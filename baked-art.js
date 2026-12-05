// v5.7.0 "Baked Steel" (+v5.7.1 bone shots, glow batching, half-res blits): offline ray-traced sprite sheets from tools/baker (python models + C tracer).
// Buildings: one static view per level (+ damaged row), turrets in 32 directions that track targets,
// baked contact shadows, wrecks, layered smoke, fireballs, scorch/crater decals, smooth unit turning.
// Purely visual: no gameplay state is read for decisions or written except private _bk* fields.
(function(){
 const B=window.BAKED;if(!B||typeof sprBld!=='function')return;
 const V='?v='+(B.version||1)+(typeof V5_VERSION!=='undefined'?V5_VERSION:'');
 const IMG={},TAU=Math.PI*2,api={IMG,on:true};window.__baked=api;
 try{const q=location.search;if(/baked=0/.test(q)||localStorage.getItem('necroBaked')==='0')api.on=false;
  // phones / ?lowmem=1 keep the classic atlases only (decoded baked sheets add ~120 MB), unless ?baked=1
  else if(!/baked=1/.test(q)&&typeof SPR_LOW!=='undefined'&&SPR_LOW)api.on=false;}catch(e){}
 // half-resolution copies of the sheets: at game zoom (<=1.15) the sprites are drawn at 1/P, and resampling the big sheet each frame is ~2.5x slower than blitting the pre-scaled copy
 const HALF={};const dS=(nm,im,sx,sy,sw,sh,dx,dy,dw,dh)=>{const h=HALF[nm];if(h&&cam.z<=1.15){const f=h.f;ctx.drawImage(h.c,Math.round(sx*f),Math.round(sy*f),Math.round(sw*f),Math.round(sh*f),dx,dy,dw,dh);}else ctx.drawImage(im,sx,sy,sw,sh,dx,dy,dw,dh);};
 const load=(k,f)=>{const im=new Image();im.decoding='async';im.onload=()=>{let c=im;try{c=mkCanvas(im.width,im.height);c.getContext('2d').drawImage(im,0,0);}catch(e){c=im;}IMG[k]=c;try{const bn=k.replace(/_t$/,''),M0=B.bld[bn];if(M0&&M0.P>1){const f=1/M0.P,h=mkCanvas(Math.ceil(c.width*f),Math.ceil(c.height*f)),hg=h.getContext('2d');hg.imageSmoothingQuality='high';hg.drawImage(c,0,0,c.width*f,c.height*f);HALF[k]={c:h,f};}}catch(e){}if(k==='fx'||k in B.bld)refreshIcons();};im.onerror=()=>console.warn('baked art missing',f);im.src='assets/baked/'+f+V;};
 let loaded=false;function loadAll(){if(loaded)return;loaded=true;
  for(const n in B.bld){load(n,n+'.webp');if(B.bld[n].t)load(n+'_t',n+'_t.webp');}
  if(B.fx){load('fx','fx.webp');for(const s in B.fx.wreck)load('wreck'+s,'wreck'+s+'.webp');}}
 if(api.on)loadAll();
 // turret frame (level, direction) -> source x,y in the sheet (sheets wrap at t.cols columns)
 const tsrc=(t,lv,fr)=>{const i=lv*t.dirs+fr;return[(i%t.cols)*t.w,((i/t.cols)|0)*t.h];};
 let iconT=0;function refreshIcons(){clearTimeout(iconT);iconT=setTimeout(()=>{try{for(const d of buildEl.children){const c=d.querySelector('canvas');if(c)drawBuildIcon(c,d.dataset.t);}}catch(e){}},120);}
 const gtime=()=>(typeof G!=='undefined'&&G.time)||0;
 const angd=(a,b)=>{let d=(a-b)%TAU;if(d>Math.PI)d-=TAU;if(d<-Math.PI)d+=TAU;return d;};
 // ---------------- turret aim: visual tracking of the nearest enemy, smooth slewing ----------------
 const SLEW={spike:6.5,soulLance:4.2,mortar:2.6,catapult:2.2,sniper:3.2};
 function aimOf(b){const now=gtime();if(b._bkA===undefined){b._bkA=b.aim||(-Math.PI*.75);b._bkT=now;b._bkQ=0;}
  let dt=now-b._bkT;b._bkT=now;if(!(dt>0)||dt>.5)dt=dt>.5?.05:0;
  let want=b._bkW!==undefined?b._bkW:b._bkA;
  if(dt>0&&b.alive&&!(b.emp>0)){b._bkQ-=dt;if(b._bkQ<=0){b._bkQ=.12+Math.random()*.08;let t=null;
     try{const R=(typeof bStat==='function'?bStat(b,'range'):200)*(b.high?1.25:1);const mn=(TOWERS[b.type]&&TOWERS[b.type].min)||0;
       t=nearestZ(b.x,b.y,R,mn?(z=>Math.hypot(z.x-b.x,z.y-b.y)>mn):null);}catch(e){}
     if(t){b._bkW=Math.atan2(t.y-b.y,t.x-b.x);b._bkIdle=0;}else{b._bkIdle=(b._bkIdle||0)+.15;if(b._bkIdle>2.5){b._bkW=b._bkA+Math.sin(now*.35+b.x*.01)*.5;}}}
   if(b.pulse>.25&&b.aim!==undefined)b._bkW=b.aim; // just fired: snap target to the real shot direction
   want=b._bkW!==undefined?b._bkW:want;const d=angd(want,b._bkA),mx=(SLEW[b.type]||4)*dt;b._bkA+=Math.max(-mx,Math.min(mx,d));}
  return b._bkA;}
 api.aimOf=aimOf;
 // ---------------- building sprite ----------------
 const _sprBld=sprBld;
 sprBld=function(b,t){const M=B.bld[b.type],im=IMG[b.type];
  if(!api.on||!sprOn||!M||!im||(b.engine))return _sprBld(b,t);
  const lv=Math.min(b.type==='base'?(b.nlvl||1)-1:(b.lvl||0),M.lv-1),dm=(b.maxHp&&b.hp<b.maxHp*.5)?1:0,s=1/M.P;
  const bx=b.x,by=b.y;const k=b.built<1?Math.max(.15,b.built):1;
  if(k<1){ctx.save();ctx.globalAlpha*=k;}
  dS(b.type,im,lv*M.w,dm*M.h,M.w,M.h,bx-M.ax*s,by-M.ay*s,M.w*s,M.h*s);
  let fr=-1,T=M.t&&IMG[b.type+'_t'];
  if(T){const a=aimOf(b);fr=((Math.round(a/TAU*M.t.dirs)%M.t.dirs)+M.t.dirs)%M.t.dirs;
   // recoil: kick the turret back along the barrel for a moment after a shot
   const rc=b.pulse>0?Math.min(1,b.pulse*4)*2.2:0;const ox=-Math.cos(a)*rc,oy=-Math.sin(a)*rc;
   const[tx_,ty_]=tsrc(M.t,lv,fr);dS(b.type+'_t',T,tx_,ty_,M.t.w,M.t.h,bx-M.t.ax*s+ox,by-M.t.ay*s+oy,M.t.w*s,M.t.h*s);}
  if(b.flash>0){ctx.save();ctx.globalCompositeOperation='lighter';ctx.globalAlpha=Math.min(1,b.flash*5)*.28;
   dS(b.type,im,lv*M.w,dm*M.h,M.w,M.h,bx-M.ax*s,by-M.ay*s,M.w*s,M.h*s);
   if(T){const[tx_,ty_]=tsrc(M.t,lv,fr);dS(b.type+'_t',T,tx_,ty_,M.t.w,M.t.h,bx-M.t.ax*s,by-M.t.ay*s,M.t.w*s,M.t.h*s);}ctx.restore();}
  if(k<1)ctx.restore();
  bakedFx(b,t,M,lv,dm);return true;};
 // glows anchored to the baked model (points exported by the baker), muzzle flash from the turret tip
 // additive glows are queued and drawn in ONE 'lighter' batch after the world pass (each blend-mode switch forces a raster flush, which was the biggest per-frame cost)
 const GLQ=[];function gl(x,y,r,c){if(GLQ.length<300)GLQ.push(x,y,r,c,ctx.globalAlpha);}
 function flushGl(){if(!GLQ.length)return;ctx.save();ctx.setTransform(cam.z,0,0,cam.z,-cam.x*cam.z,-cam.y*cam.z);ctx.globalCompositeOperation='lighter';for(let i=0;i<GLQ.length;i+=5){ctx.globalAlpha=GLQ[i+4];drawGlow(GLQ[i],GLQ[i+1],GLQ[i+2],GLQ[i+3]);}ctx.restore();GLQ.length=0;}
 const GC={obelisk:'rgba(170,90,255,.85)',pyre:'rgba(110,255,80,.75)',cauldron:'rgba(130,240,50,.55)',lich:'rgba(120,190,255,.75)',bell:'rgba(255,220,140,.4)',
  beacon:'rgba(110,210,255,.6)',pylon:'rgba(255,230,120,.85)',lantern:'rgba(255,190,90,.85)',outpost:'rgba(120,255,90,.7)',spike:'rgba(159,227,109,.4)',soulLance:'rgba(80,255,210,.45)',
  sniper:'rgba(255,230,160,.5)',harvester:'rgba(90,220,255,.45)',merc:'rgba(255,150,40,.7)',base:'rgba(160,90,255,.9)',mortar:'rgba(255,160,60,.5)',catapult:'rgba(159,227,109,.35)'};
 function bakedFx(b,t,M,lv,dm){const p=b.pulse||0,x=b.x,y=b.y,P=M.pts||{};const g=P.glow&&P.glow[Math.min(lv,P.glow.length-1)];
  const flick=.85+.15*Math.sin(t*7+x)*Math.sin(t*3.1+y);const dim=dm?.6:1;
  switch(b.type){
   case'base':{ctx.strokeStyle=`rgba(159,227,109,${.3+.2*Math.sin(t*2)})`;ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(x,y+6,b.size*T*.66,b.size*T*.6,0,t*.3,t*.3+6.28);ctx.stroke();
     if(g)gl(x+g[0],y+g[1]+Math.sin(t*2)*2,34,'rgba(160,90,255,.8)');const q=P.gate&&P.gate[0];if(q)gl(x+q[0],y+q[1],22+3*Math.sin(t*3),'rgba(120,255,90,.45)');break;}
   case'pylon':{const on=G._pe>=1;if(g)gl(x+g[0],y+g[1],18+5*Math.sin(t*5),on?'rgba(255,230,120,.85)':'rgba(255,80,60,.9)');
     if(g&&Math.random()<.06){ctx.strokeStyle='rgba(255,240,170,.9)';ctx.lineWidth=1.5;ctx.beginPath();ctx.moveTo(x+g[0],y+g[1]);ctx.lineTo(x+g[0]+rand(-20,20),y+rand(-10,14));ctx.stroke();}break;}
   case'harvester':{const w=G.wells&&G.wells[b.wi],live=w&&w.amt>0;if(live&&g)gl(x+g[0],y+g[1],26,w.rich?'rgba(255,190,80,.5)':'rgba(90,220,255,.5)');break;}
   case'beacon':{const R=bStat(b,'range');ctx.strokeStyle=`rgba(120,220,255,${.12+.08*Math.sin(t*2)})`;ctx.lineWidth=2;ctx.setLineDash([3,9]);ctx.beginPath();ctx.arc(x,y,R,t*.2,t*.2+6.28);ctx.stroke();ctx.setLineDash([]);
     if(g)gl(x+g[0],y+g[1]+Math.sin(t*2.5)*2,20+lv*4,GC.beacon);if(g&&Math.random()<.12)part(x+g[0]+rand(-6,6),y+g[1],0,-30,.8,'rgba(120,220,255,1)',2.5,true);break;}
   case'lantern':if(g){gl(x+g[0],y+g[1],22+4*flick,'rgba(255,200,90,.85)');gl(x,y,58,'rgba(255,190,90,.16)');}break;
   case'pyre':if(g){for(let i=0;i<3;i++){gl(x+g[0]+Math.sin(t*7+i*2)*3,y+g[1]-i*4-Math.abs(Math.sin(t*5+i))*4,13-i*2+lv*2,'rgba(110,255,80,.7)');}
     if(Math.random()<.2)part(x+g[0]+rand(-6,6),y+g[1]-4,rand(-8,8),-rand(30,60),.6,'rgba(120,255,80,1)',2.5,true);}break;
   case'cauldron':if(g){gl(x+g[0],y+g[1],16+lv*4+p*20,'rgba(130,240,50,.5)');if(Math.random()<.25)part(x+g[0]+rand(-8,8),y+g[1],rand(-5,5),-rand(15,35),.9,'rgba(150,240,60,1)',3,true);}break;
   case'merc':if(g)gl(x+g[0],y+g[1],16+Math.sin(t*9)*3,'rgba(255,150,40,.7)');break;
   default:if(g&&GC[b.type])gl(x+g[0],y+g[1],(12+lv*3)*(b.type==='obelisk'||b.type==='lich'?1.3:1)+p*30,GC[b.type]);
  }
  // muzzle flash at the rotating turret tip
  if(M.t&&p>.12&&P.muzzle){const m=P.muzzle[Math.min(lv,P.muzzle.length-1)],a=b._bkA||0,c=Math.cos(a),s=Math.sin(a);
   const mx=x+c*m[0]-s*m[1],my=y+s*m[0]+c*m[1]-.669*m[2];const col=b.type==='soulLance'?'rgba(90,255,220,.9)':b.type==='sniper'?'rgba(255,240,200,.95)':b.type==='spike'?'rgba(200,255,170,.6)':'rgba(255,170,80,.9)';
   gl(mx,my,8+p*26,col);if(b.type==='mortar'||b.type==='sniper')puff(mx,my,'smoke',.5,1.2,{vx:c*20,vy:s*14-12});}
  // badly damaged: smoulder
  if(dm&&b.hp<b.maxHp*.35&&Math.random()<.035){const top=g?g[1]*.6:-30;puff(x+rand(-10,10),y+top,Math.random()<.5?'soot':'smoke',.45,2.6,{vy:-16,vx:6,grow:1.3,a:.55});}
 }
 // ---------------- Necropolis levels: spires are baked in; keep the label, ward ring and crown ----------------
 if(typeof drawNec54==='function'){const _dn=drawNec54;drawNec54=function(b,t){if(!api.on||!IMG.base||!B.bld.base||B.bld.base.lv<3)return _dn(b,t);const n=b.nlvl||1;if(n<2)return;
   const x=b.x,y=b.y,S=b.size*T;ctx.save();const P=B.bld.base.pts||{};
   for(const k of ['spire0','spire2']){const q=P[k]&&P[k][Math.min(n-1,P[k].length-1)];if(q)gl(x+q[0],y+q[1],14+3*Math.sin(t*3+q[0]),n>=3?'rgba(120,255,140,.8)':'rgba(190,130,255,.8)');}
   if(n>=3){ctx.strokeStyle=`rgba(120,255,140,${.4+.25*Math.sin(t*2)})`;ctx.lineWidth=3;ctx.beginPath();ctx.ellipse(x,y+6,S*.85,S*.75,0,0,7);ctx.stroke();
     const fy=y-S*1.6+Math.sin(t*1.6)*5;ctx.fillStyle='#ffd76a';ctx.beginPath();ctx.moveTo(x-12,fy);ctx.lineTo(x-8,fy-12);ctx.lineTo(x-3,fy-4);ctx.lineTo(x,fy-15);ctx.lineTo(x+3,fy-4);ctx.lineTo(x+8,fy-12);ctx.lineTo(x+12,fy);ctx.closePath();ctx.fill();}
   if(typeof showTag571==='function'&&showTag571(b)){ctx.font='bold 13px sans-serif';ctx.textAlign='center';ctx.lineWidth=3;ctx.strokeStyle='#000';ctx.fillStyle=n>=3?'#9fe36d':'#c9a6ff';ctx.strokeText('Lv'+n,x,b.ty*T-14);ctx.fillText('Lv'+n,x,b.ty*T-14);}ctx.restore();};}
 // ---------------- Defence Tower: baked deck; mounted towers, slot markers and label as before ----------------
 if(typeof drawDT54==='function'){const _dt=drawDT54;drawDT54=function(b,t){const M=B.bld.dtower,im=IMG.dtower;const icon=b.tx===-1&&b.x===0&&b.y===0;
   if(!api.on||!M||!im||icon||!sprOn)return _dt(b,t);
   const x=b.x,y=b.y,S=b.size*T,l=Math.min(b.lvl||0,M.lv-1),dm=(b.maxHp&&b.hp<b.maxHp*.5)?1:0,s=1/M.P,dk=y-(40+(b.lvl||0)*3);ctx.save();
   dS(b.type,im,l*M.w,dm*M.h,M.w,M.h,x-M.ax*s,y-M.ay*s,M.w*s,M.h*s);
   if(b.flash>0){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=Math.min(1,b.flash*5)*.25;dS(b.type,im,l*M.w,dm*M.h,M.w,M.h,x-M.ax*s,y-M.ay*s,M.w*s,M.h*s);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';}
   const p=.6+.4*Math.sin(t*2.5);ctx.globalCompositeOperation='lighter';for(let i=0;i<=l;i++)drawGlow(x-51+i*25.6,dk+12,9,`rgba(120,255,160,${.45*p})`);if(l>=4)drawGlow(x,dk-S*.2,S*.7,`rgba(140,90,255,${.16*p})`);ctx.globalCompositeOperation='source-over';
   const ms=dtMounts54(b);for(let k=0;k<5;k++){const[ox,oy]=DT_SLOTS[k];const sx=x+ox,sy=dk-S*.17+oy*.42;if(ms.some(m=>m.slot===k))continue;ctx.strokeStyle=`rgba(255,215,106,${.35+.3*p})`;ctx.lineWidth=2;ctx.setLineDash([4,3]);ctx.beginPath();ctx.ellipse(sx,sy,13,7,0,0,7);ctx.stroke();ctx.setLineDash([]);}
   for(const m of ms.sort((a,c)=>DT_SLOTS[a.slot][1]-DT_SLOTS[c.slot][1])){const[ox,oy]=DT_SLOTS[m.slot];const ox0=m.x,oy0=m.y,os=m.size,otx=m.tx,oty=m.ty;m.x=x+ox;m.y=dk-S*.17+oy*.42+4;m.size=1;m.tx=Math.floor(m.x/T);m.ty=Math.floor(m.y/T);
     ctx.save();try{ctx.translate(m.x,m.y);ctx.scale(.62,.62);ctx.translate(-m.x,-m.y);_dbB54k(m,t);}catch(e){}ctx.restore();m.x=ox0;m.y=oy0;m.size=os;m.tx=otx;m.ty=oty;}
   if(typeof showTag571==='function'&&showTag571(b)){ctx.font='bold 13px sans-serif';ctx.textAlign='center';ctx.lineWidth=3;ctx.strokeStyle='#000';ctx.fillStyle='#ffd76a';const s2=`DEFENCE TOWER Lv${(b.lvl||0)+1}`;ctx.strokeText(s2,x,dk-S*.36-14);ctx.fillText(s2,x,dk-S*.36-14);}
   ctx.restore();bakedFx(b,t,M,l,dm);};}
 // ---------------- build-bar icons from the baked sheets ----------------
 const _dbi=drawBuildIcon;drawBuildIcon=function(c,type){const M=B.bld[type],im=IMG[type];if(!api.on||!M||!im){_dbi(c,type);return;}
  const g=c.getContext('2d');g.clearRect(0,0,c.width,c.height);const lv=M.lv-1,sc=Math.min(54/M.w,44/M.h)*1.05;g.imageSmoothingEnabled=true;g.imageSmoothingQuality='high';
  const ox=28-M.ax*sc,oy=44-(M.h-M.ay)*sc*.35-M.ay*sc+M.ay*sc*.0;g.drawImage(im,lv*M.w,0,M.w,M.h,28-M.w*sc/2,45-M.h*sc,M.w*sc,M.h*sc);
  const T=M.t&&IMG[type+'_t'];if(T){const k=Math.round(M.t.dirs*.875)%M.t.dirs;const bx=28-M.w*sc/2+M.ax*sc,by=45-M.h*sc+M.ay*sc;const[tx_,ty_]=tsrc(M.t,lv,k);g.drawImage(T,tx_,ty_,M.t.w,M.t.h,bx-M.t.ax*sc,by-M.t.ay*sc,M.t.w*sc,M.t.h*sc);}};
 // ---------------- particles: baked smoke / fire, ground decals, wrecks ----------------
 const FXL=B.fx&&B.fx.lay,CELL=B.fx?B.fx.cell:128,COLS=B.fx?B.fx.cols:8;
 const PUFFS=[],DECS=[],WRECKS=[];api.PUFFS=PUFFS;api.DECS=DECS;api.WRECKS=WRECKS;
 const cap=()=>{try{const t=GFX563.tier;return t==='low'?36:t==='medium'?150:260;}catch(e){return 200;}};
 function puff(x,y,kind,size,life,o){if(!FXL||!FXL[kind])return null;o=o||{};if(PUFFS.length>=cap()){if(!o.imp)return null;PUFFS.shift();}
  const L=FXL[kind];const p={x,y,k:kind,c:L[(Math.random()*L.length)|0],s:size,life,t:0,vx:o.vx||rand(-6,6),vy:o.vy!==undefined?o.vy:-rand(8,20),grow:o.grow||1.8,a:o.a||.85,rot:Math.random()*TAU,vr:rand(-.25,.25),fr:kind==='fire'};
  PUFFS.push(p);return p;}
 api.puff=puff;
 function decal(x,y,kind,r,life){if(!FXL||!FXL[kind])return;const L=FXL[kind];if(DECS.length>=(G.fxLow?40:150))DECS.shift();DECS.push({x,y,k:kind,c:L[(Math.random()*L.length)|0],r,t:0,life:life||120,rot:Math.random()*TAU});}
 api.decal=decal;
 function boom(x,y,R,o){o=o||{};const n=Math.max(2,Math.round(R/16));const big=R>=60;
  for(let i=0;i<(big?3:2);i++)puff(x+rand(-R,R)*.25,y+rand(-R,R)*.2,'fire',R/48*(1+i*.15),.55+i*.12,{vy:-rand(10,30),grow:1.5,a:1,imp:true});
  for(let i=0;i<n;i++){const a=Math.random()*TAU,r=Math.random()*R*.5;puff(x+Math.cos(a)*r,y+Math.sin(a)*r*.7,o.ley?'ley':(i%3===0?'soot':'smoke'),R/55*rand(.7,1.15)*(o.ley?.6:1),rand(1.8,3.2)*(o.ley?.7:1),{vx:Math.cos(a)*rand(6,22),vy:-rand(14,34),grow:o.ley?1.7:2.1,a:o.ley?.55:.8,delay:i*.04});}
  if(!o.noDecal)decal(x,y,o.crater?'crater':'scorch',R*(o.crater?.75:.95),o.life||110);}
 api.boom=boom;
 function wreck(b){if(!B.fx||!B.fx.wreck)return;const W=B.fx.wreck[String(Math.min(3,Math.max(1,b.size||2)))];if(!W)return;
  while(WRECKS.length>=60)WRECKS.shift();WRECKS.push({x:b.x,y:b.y,s:Math.min(3,Math.max(1,b.size||2)),v:(Math.random()*W.n)|0,t:0,life:120,tx:b.tx,ty:b.ty,size:b.size});}
 api.wreck=wreck;
 function updAll(dt){for(let i=PUFFS.length-1;i>=0;i--){const p=PUFFS[i];p.t+=dt;if(p.t>=p.life){PUFFS.splice(i,1);continue;}p.x+=p.vx*dt;p.y+=p.vy*dt;p.vx*=1-dt*.6;p.vy*=1-dt*.5;p.rot+=p.vr*dt;}
  for(let i=CHIPS.length-1;i>=0;i--){const c=CHIPS[i];c.t+=dt;if(c.t>=c.life){CHIPS.splice(i,1);continue;}if(!c.rest){c.x+=c.vx*dt;c.y+=c.vy*dt;c.z+=c.vz*dt;c.vz-=520*dt;c.rot+=c.vr*dt;if(c.z<=0){c.z=0;if(Math.abs(c.vz)>70){c.vz*=-.35;c.vx*=.5;c.vy*=.5;c.vr*=.5;}else{c.rest=1;c.life=Math.max(c.t+.5,Math.min(c.life+6,c.t+6));}}}}
  for(let i=DECS.length-1;i>=0;i--){const d=DECS[i];d.t+=dt;if(d.t>=d.life)DECS.splice(i,1);}
  for(let i=WRECKS.length-1;i>=0;i--){const w=WRECKS[i];w.t+=dt;if(w.t>=w.life){WRECKS.splice(i,1);continue;}
   // a new building on the same footprint clears the wreck
   if(w.t>1&&typeof bAt!=='undefined'){const q=bAt[I(w.tx,w.ty)];if(q&&q.alive)WRECKS.splice(i,1);}}}
 let lastCorp=0;function ichorWatch(){try{const n=corpses.length;if(n>lastCorp&&lastCorp>0&&n-lastCorp<8){for(let i=lastCorp;i<n;i++){const c=corpses[i];if(c&&FXL&&FXL.ichor&&(c.type==='boss'||c.r>=12||Math.random()<.18))decal(c.x,c.y,'ichor',Math.max(14,(c.r||10)*(c.type==='boss'?2.2:1.5)),130);}}lastCorp=n;}catch(e){}}
 let lastT=null;function tick(){ichorWatch();const now=gtime();if(lastT===null)lastT=now;let dt=now-lastT;lastT=now;if(dt<0||dt>.5)dt=0;if(dt>0)updAll(dt);}
 function cellXY(c){return[(c%COLS)*CELL,((c/COLS)|0)*CELL];}
 function drawGround(){const im=IMG.fx;
  for(const w of WRECKS){const I_=IMG['wreck'+w.s],W=B.fx.wreck[String(w.s)];if(!I_||!inView(w.x,w.y,120))continue;const a=Math.min(1,(w.life-w.t)/6);ctx.globalAlpha=a;
   if(im&&FXL.scorch){const[cx,cy]=cellXY(FXL.scorch[w.v%FXL.scorch.length]);const r=w.s*T*.9;ctx.drawImage(im,cx,cy,CELL,CELL,w.x-r,w.y-r*.9,r*2,r*1.8);}
   const s=1/W.P;ctx.drawImage(I_,w.v*W.w,0,W.w,W.h,w.x-W.ax*s,w.y-W.ay*s,W.w*s,W.h*s);ctx.globalAlpha=1;}
  if(!im)return;
  for(const d of DECS){if(!inView(d.x,d.y,d.r+10))continue;const a=Math.min(1,d.t*6)*Math.min(1,(d.life-d.t)/5)*(d.k==='crater'?.9:.78);if(a<=0)continue;
   const[cx,cy]=cellXY(d.c);ctx.globalAlpha=a;rotDraw(im,cx,cy,d.x,d.y,d.rot,-d.r,-d.r,d.r*2,d.r*2);
   if(d.k==='scorch'&&d.t<3){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=(1-d.t/3)*.45;ctx.drawImage(glowSpr54?glowSpr54('rgba(255,110,30,1)'):glowSpr('rgba(255,110,30,1)'),d.x-d.r*.6,d.y-d.r*.6,d.r*1.2,d.r*1.2);ctx.globalCompositeOperation='source-over';}}ctx.globalAlpha=1;}
 // cheap rotated sprite draw: manual matrix instead of save/translate/rotate/restore (this runs hundreds of times per frame)
 function rotDraw(im,cx,cy,x,y,rot,dx,dy,dw,dh){const m=ctx.getTransform(),co=Math.cos(rot),si=Math.sin(rot);
  ctx.setTransform(m.a*co+m.c*si,m.b*co+m.d*si,-m.a*si+m.c*co,-m.b*si+m.d*co,m.a*x+m.c*y+m.e,m.b*x+m.d*y+m.f);
  ctx.drawImage(im,cx,cy,CELL,CELL,dx,dy,dw,dh);ctx.setTransform(m);}
 function drawPuffs(){const im=IMG.fx;if(!im||!(PUFFS.length||CHIPS.length))return;
  for(const c of CHIPS){if(!inView(c.x,c.y,30))continue;const a=Math.min(1,(c.life-c.t)/.6);ctx.globalAlpha=a;
   if(c.z>5){ctx.fillStyle='rgba(0,0,0,.25)';ctx.beginPath();ctx.ellipse(c.x,c.y+2,3,1.4,0,0,7);ctx.fill();}
   const[cx,cy]=cellXY(c.c);const z=CELL*c.s;rotDraw(im,cx,cy,c.x,c.y-c.z,c.rot,-z/2,-z/2,z,z);}
  ctx.globalAlpha=1;
  if(!PUFFS.length)return;
  for(const p of PUFFS){if(!inView(p.x,p.y,80))continue;const k=p.t/p.life;const sz=CELL*.62*p.s*(1+(p.grow-1)*Math.sqrt(k));
   let c=p.c;if(p.fr){const L=FXL.fire;c=L[Math.min(L.length-1,(k*L.length)|0)];}
   const a=p.a*(p.fr?(1-k*k):Math.min(1,k*8)*(1-k)*(1-k)*1.25);if(a<=.05)continue;const[cx,cy]=cellXY(c);
   ctx.globalAlpha=Math.min(1,a);if(p.fr)ctx.globalCompositeOperation='lighter';rotDraw(im,cx,cy,p.x,p.y,p.rot*.3,-sz/2,-sz*.62,sz,sz);if(p.fr)ctx.globalCompositeOperation='source-over';
   if(p.fr&&k<.5){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=(1-k*2)*.5;drawGlow(p.x,p.y-sz*.1,sz*.9,'rgba(255,140,40,1)');ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';}}
  ctx.globalAlpha=1;}
 if(typeof drawDecals52==='function'){const _dd=drawDecals52;drawDecals52=function(t){_dd.apply(this,arguments);if(!api.on)return;try{tick();drawGround();}catch(e){console.error(e);}};}
 if(typeof drawEdgeWarnings==='function'){const _de=drawEdgeWarnings;drawEdgeWarnings=function(t){if(GLQ.length)flushGl();if(api.on&&(PUFFS.length||CHIPS.length)){ctx.save();try{ctx.setTransform(cam.z,0,0,cam.z,-cam.x*cam.z,-cam.y*cam.z);drawPuffs();}catch(e){console.error(e);}ctx.restore();}return _de.apply(this,arguments);};}

 // ---------------- catapult bone shots: tumbling skull / bone bundle, shard burst, shard decals ----------------
 const CHIPS=[];api.CHIPS=CHIPS;
 function chip(x,y,z,vx,vy,vz,s){const L=FXL&&FXL.chip;if(!L)return;if(CHIPS.length>=(G.fxLow?28:64))CHIPS.shift();
  CHIPS.push({x,y,z,vx,vy,vz,s:s||.5,c:L[(Math.random()*L.length)|0],rot:Math.random()*TAU,vr:rand(-14,14),t:0,life:rand(.8,1.3),rest:0});}
 api.chip=chip;
 function shardBurst(x,y,R){const n=Math.round(5+R/14);for(let i=0;i<n;i++){const a=Math.random()*TAU,sp=rand(40,130);chip(x+Math.cos(a)*3,y+Math.sin(a)*2,rand(2,8),Math.cos(a)*sp,Math.sin(a)*sp*.7,rand(60,170),rand(.42,.7));}
  for(let i=0;i<3;i++)puff(x+rand(-10,10),y+rand(-5,5),'smoke',.34,1.3,{vy:-8,a:.5,grow:1.7});
  decal(x,y,'shards',R*1.05,110);if(Math.random()<.7)decal(x+rand(-8,8),y+rand(-6,6),'crater',R*.5,150);}
 api.shardBurst=shardBurst;
 window.BKROCK=function(p,py){if(!api.on||!FXL||!FXL.bskull||!IMG.fx)return false;
  if(!p._bk){p._bk={k:Math.random()<.55?'bskull':'bbundle',r0:Math.random()*TAU,ph:Math.random()*16,ct:0};}
  const q=p._bk,im=IMG.fx,L=FXL[q.k],f=((p.t*13+q.ph)|0)%L.length,[cx,cy]=cellXY(L[f]);const h=p.h||0;
  // ground shadow shrinks and softens with height
  const sh=1-Math.min(1,h/150)*.45;ctx.fillStyle='rgba(0,0,0,'+(.34*sh)+')';ctx.beginPath();ctx.ellipse(p.x,p.y,8*sh,3.6*sh,0,0,7);ctx.fill();
  {const sc=.8;gl(p.x,py-4,16,'rgba(150,255,110,.4)');rotDraw(im,cx,cy,p.x,py,q.r0+p.t*5.5,-64*sc,-68*sc,CELL*sc,CELL*sc);}
  // bone dust and chips shed along the arc
  const dt=gtime();if(dt-q.ct>.13){q.ct=dt;chip(p.x,p.y,h,rand(-20,20),rand(-10,10),rand(-10,30),rand(.28,.4));}
  return true;};
 // ---------------- hooks into existing events (visual only) ----------------
 const ACT2_=()=>(typeof ACT2!=='undefined'&&ACT2)||(typeof G!=='undefined'&&G.act===2);
 if(typeof destroyBuilding==='function'){const _d=destroyBuilding;destroyBuilding=function(b){const was=b&&b.alive;const r=_d.apply(this,arguments);
   if(was&&api.on&&b.type!=='wall'){try{const R=(b.size||2)*T*.7;boom(b.x,b.y-8,R,{noDecal:true});if(!ACT2_()&&!b.mountOf&&b.type!=='base')wreck(b);else decal(b.x,b.y,'scorch',R,60);}catch(e){}}return r;};}
 if(typeof explodeAt==='function'){const _e=explodeAt;explodeAt=function(x,y,r,dmg,src,hostile){const o=_e.apply(this,arguments);if(api.on)try{boom(x,y,Math.min(110,r*.9),{ley:!hostile});}catch(e){}return o;};}
 if(typeof explodeFx==='function'){const _f=explodeFx;explodeFx=function(x,y,R,col){const o=_f.apply(this,arguments);if(api.on)try{boom(x,y,Math.min(130,R),{});}catch(e){}return o;};}
 if(typeof updateProj==='function'){const _u=updateProj;updateProj=function(p,dt){const was=p.done;const o=_u.apply(this,arguments);
   if(!was&&p.done&&api.on&&!p.hostile){try{if(p.kind==='mortar')boom(p.x,p.y,(p.splash||90)*.75,{crater:true,life:160});
     else if(p.kind==='rock'){shardBurst(p.x,p.y,Math.max(24,(p.splash||70)*.5));}
     else if(p.kind==='fire'){for(let i=0;i<3;i++)puff(p.x+rand(-12,12),p.y+rand(-8,8),'ley',.42,1.5,{vy:-18});decal(p.x,p.y,'scorch',(p.splash||50)*.6,20);}
     else if(p.kind==='poison'){for(let i=0;i<2;i++)puff(p.x+rand(-12,12),p.y+rand(-8,8),'ley',.5,2,{vy:-8,a:.6});}}catch(e){}}return o;};}
 // ---------------- smooth unit turning: displayed facing slews toward the real facing ----------------
 function smoothFace(o){const now=gtime();if(o._bkF===undefined||o._bkFT===undefined){o._bkF=o.face||0;o._bkFT=now;return;}
  let dt=now-o._bkFT;o._bkFT=now;if(!(dt>0))return;if(dt>.4){o._bkF=o.face||0;return;}
  const d=angd(o.face||0,o._bkF),mx=((o.r||10)>20?5.5:10)*dt;o._bkF+=Math.max(-mx,Math.min(mx,d));}
 function wrapFace(fn){return function(o,t){if(!api.on||o.face===undefined)return fn.apply(this,arguments);smoothFace(o);const f=o.face;o.face=o._bkF;try{return fn.apply(this,arguments);}finally{o.face=f;}};}
 if(typeof drawZombie==='function')drawZombie=wrapFace(drawZombie);
 if(typeof drawMinion==='function')drawMinion=wrapFace(drawMinion);
 if(typeof drawHero==='function')drawHero=wrapFace(drawHero);
 api.toggle=v=>{api.on=v===undefined?!api.on:!!v;if(api.on)loadAll();try{localStorage.setItem('necroBaked',api.on?'1':'0');}catch(e){}refreshIcons();return api.on;};
 try{Object.assign(window.__game,{baked:api});}catch(e){}
})();
