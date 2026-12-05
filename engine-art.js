'use strict';
// Detailed pre-rendered machines: two 1024x512 atlases, about 4 MiB decoded.
// No 3D runtime, lights, model loading or per-frame pixel processing.
(()=>{
 if(!ACT2)return;
 const art={},previous={draw:drawMinion,top:uTop,at:unitAt};
 const api={ready:false,error:null,draws:0,direction:u=>((Math.round((u.face||0)/(Math.PI/4))%8)+8)%8};
 const ready=fetch('assets/siege/atlas.json').then(r=>{if(!r.ok)throw Error('Sprite metadata unavailable');return r.json();}).then(async data=>{
  await Promise.all(Object.entries(data.units).map(async([key,meta])=>{const img=new Image();img.src='assets/siege/'+meta.file;await img.decode();art[key]={...meta,img};}));
  api.ready=true;return true;
 }).catch(e=>{api.error=String(e);console.warn('Siege artwork: using fallback',e);return false;});
 api.loaded=ready;
 // v5.8: baked 32-heading machines (tools/baker/machines.py via baked-siege.js). The 8-way atlas above stays as the
 // fallback (and for ?lowmem=1 / ?baked2=0); seats, muzzle, height and hit box follow whichever art is on screen.
 const TAU=Math.PI*2,C48=Math.cos(48*Math.PI/180);
 const bk=()=>{const b=window.__baked2;return b&&b.active&&b.active()&&window.BAKED2&&BAKED2.machine?b:null;};
 const bmeta=t=>{const b=bk();return b&&BAKED2.machine[t]||null;};
 const bstage=u=>{const f=u.maxHp?u.hp/u.maxHp:1;return f<.34?2:f<.67?1:0;};
 function bakedOf(u,type){const b=bk(),M=b&&BAKED2.machine[type||u.utype];if(!M)return null;let st=bstage(u),im=b.img(M.files[st]);
  if(!im)for(let k=0;k<3&&!im;k++)im=b.IMG[M.files[k]];return im?{M,im,b}:null;}
 api.baked=u=>!!bakedOf(u);
 // seat / muzzle in model space -> screen, rotated by the hull heading and lifted like the atlas art
 const proj=(u,M,p)=>{const f=u.face||0,c=Math.cos(f),s=Math.sin(f);return {x:u.x+c*p[0]-s*p[1],y:u.y-M.lift+s*p[0]+c*p[1]-C48*p[2]};};
 function rollFrame(u){const dx=u.x-(u._b2x??u.x),dy=u.y-(u._b2y??u.y);u._b2x=u.x;u._b2y=u.y;const d=Math.hypot(dx,dy);if(d<40)u._b2roll=((u._b2roll||0)+d)%1e6;
  return Math.floor((u._b2roll||0)/5.5)%4;}
 function drawBaked(u,o){const{M,im,b}=o,di=((Math.round((u.face||0)/TAU*32)%32)+32)%32,col=(u.atkAnim>0||u.shotFlash>0)?4:rollFrame(u);
  const i=di*M.nc+col,sx=(i%M.cols)*M.w,sy=((i/M.cols)|0)*M.h,s=1/M.P,dx=u.x-M.ax*s,dy=u.y-M.lift-M.ay*s;
  ctx.drawImage(im,sx,sy,M.w,M.h,dx,dy,M.w*s,M.h*s);
  if(u.flash>0){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=.22;ctx.drawImage(im,sx,sy,M.w,M.h,dx,dy,M.w*s,M.h*s);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';}
  // smoke from the stacks / furnace, embers once the hull is breaking up
  const st=bstage(u);if(window.__baked&&__baked.puff&&Math.random()<(u.utype==='assaultTank'?.08:.03)+st*.04){const p=proj(u,M,[(M.pts.muzzle?-M.pts.muzzle[0]*.4:0),0,M.top*1.2]);try{__baked.puff(p.x,p.y,'smoke',.35+st*.1,1.8,{vy:-14,a:.35});}catch(e){}}
  b.draws++;api.draws++;}
 const wrecks=[],tracked=new Map();
 function track(u,type){tracked.set(u,{type,x:u.x,y:u.y,face:u.face||0,lift:(bmeta(type)||{}).lift||0,z:!!u.siegeWagon});}
 function sweep(){for(const[u,s]of tracked){const gone=s.z?!u.alive:(u.dead||!units.includes(u));if(!gone){s.x=u.x;s.y=u.y;s.face=u.face||0;continue;}tracked.delete(u);
   if(wrecks.length>24)wrecks.shift();wrecks.push({...s,t0:G.time||0});
   try{if(window.__baked){__baked.boom&&__baked.boom(s.x,s.y-30,s.z?30:55);__baked.shardBurst&&__baked.shardBurst(s.x,s.y-20,s.z?30:60);}}catch(e){}}}
 function ground(t){sweep();const b=bk();if(!b)return;const now=G.time||0;
  for(let i=wrecks.length-1;i>=0;i--){const w=wrecks[i],age=now-w.t0;if(age<0||age>120){wrecks.splice(i,1);continue;}if(!inView(w.x,w.y,140))continue;
   const M=BAKED2.machine[w.type];if(!M||!M.wreck)continue;const R=M.wreck,im=b.img(R.file);if(!im)continue;
   const fr=age<.35?0:age<.9?1:2,di=((Math.round(w.face/TAU*8)%8)+8)%8,k=di*R.nc+fr,s=1/M.P;
   const ga=ctx.globalAlpha;ctx.globalAlpha=ga*Math.min(1,(120-age)/15);
   ctx.drawImage(im,(k%R.cols)*R.w,((k/R.cols)|0)*R.h,R.w,R.h,w.x-R.ax*s,w.y-w.lift*.4-R.ay*s,R.w*s,R.h*s);ctx.globalAlpha=ga;
   if(age<40&&Math.random()<.06&&window.__baked&&__baked.puff)try{__baked.puff(w.x+rand(-20,20),w.y-w.lift*.4-rand(0,20),'smoke',.4,2.2,{vy:-12,a:.4});}catch(e){}
   if(age<20&&Math.random()<.05&&typeof part==='function')part(w.x+rand(-18,18),w.y-rand(0,16),rand(-10,10),-rand(20,40),.8,'rgba(255,150,60,1)',2,true);}}
 function wagon(z,t){const o=bakedOf(z,'siegeWagon');if(!o)return false;track(z,'siegeWagon');drawBaked(z,o);
  if(z.hp<z.maxHp)bar(z.x,z.y-62,46,z.hp/z.maxHp,'#d46d60',3);return true;}
 window.__baked2m={ground,wagon,wrecks,tracked};
 // Boarding positions are authored on the actual 256px frames. Interpolating
 // along each rail keeps four warriors on EACH exterior ledge as the hull turns.
 const tankRails=[
  [[[43,184],[207,184]],[[62,147],[197,147]]],
  [[[45,154],[166,210]],[[139,100],[205,172]]],
  [[[55,120],[57,207]],[[201,120],[199,207]]],
  [[[211,154],[90,210]],[[117,100],[51,172]]],
  [[[213,184],[49,184]],[[194,147],[59,147]]],
  [[[43,163],[158,214]],[[130,113],[209,174]]],
  [[[58,126],[58,205]],[[198,126],[198,205]]],
  [[[213,163],[98,214]],[[126,113],[47,174]]]
 ];
 const towerRails=[
  [[[102,102],[197,102]],[[102,148],[197,148]]],
  [[[93,105],[184,118]],[[90,150],[184,163]]],
  [[[79,109],[177,109]],[[79,156],[177,156]]],
  [[[163,105],[72,118]],[[166,150],[72,163]]],
  [[[154,102],[59,102]],[[154,148],[59,148]]],
  [[[55,111],[120,93]],[[55,158],[120,140]]],
  [[[82,112],[174,112]],[[82,160],[174,160]]],
  [[[201,111],[136,93]],[[201,158],[136,140]]]
 ];
 function bounds(u){
  const a=art[u.utype];if(!a)return null;const f=a.frames[api.direction(u)],s=a.scale;
  return {a,f,s,x:u.x-f.anchorX*s,y:u.y-f.anchorY*s,w:f.w*s,h:f.h*s};
 }
 api.bounds=bounds;
 api.muzzle=u=>{const M=bmeta(u.utype);if(M&&M.pts&&M.pts.muzzle)return proj(u,M,M.pts.muzzle);return {x:u.x+Math.cos(u.face||0)*45,y:u.y-35+Math.sin(u.face||0)*24};};
 api.crewPosition=function(u,k){
  const M=bmeta(u.utype);if(M&&M.seats&&M.seats[k]){const S=M.seats[k],p=proj(u,M,[S[1],S[2],S[3]]);return {x:p.x,y:p.y,rail:S[0],scale:u.utype==='siegeTower'?.65:.75};}
  const b=bounds(u);if(!b)return null;
  const tower=u.utype==='siegeTower',rails=(tower?towerRails:tankRails)[api.direction(u)];
  const rail=tower?(k<3?1:0):k%2,along=tower?(k%3+.5)/3:(Math.floor(k/2)+.5)/4;
  const [a,c]=rails[rail],x=a[0]+(c[0]-a[0])*along,y=a[1]+(c[1]-a[1])*along;
  return {x:u.x+(x-b.f.anchorX)*b.s,y:u.y+(y-b.f.anchorY)*b.s,rail,scale:tower?.65:.75};
 };
 function passenger(u,p,k,t){
  const tower=u.utype==='siegeTower',seat=api.crewPosition(u,k);if(!seat)return;
  ctx.save();ctx.translate(seat.x,seat.y);ctx.scale(seat.scale,seat.scale);
  const nearSide=[1,1,1,-1,-1,-1,-1,1][api.direction(u)];
  const facing=p.atkAnim>0?p.face:tower?(u.face||0):(u.face||0)+(bmeta(u.utype)?(seat.rail===0?-1:1):(seat.rail===0?nearSide:-nearSide))*Math.PI/2;
  // Hide feet below the fighting rail. Warriors appear braced/seated at the rim,
  // and robed mages stand within the open balcony rather than over the wheels.
  ctx.save();ctx.beginPath();ctx.rect(-25,-65,50,65);ctx.clip();
  previous.draw({...p,host:null,x:0,y:tower?0:9,selected:false,wallLevel:0,rise:0,face:facing,anim:p.atkAnim>0?p.anim:0},t);
  window.__game.officerTactics?.drawUniform({...p,host:null,x:0,y:tower?0:9,wallLevel:0,rise:0});
  ctx.restore();
  if(p.hp<p.maxHp)bar(0,-39,22,p.hp/p.maxHp,'#85cd70',2);
  if(p.rank!=null){const icon=insignia(p.rank);ctx.drawImage(icon,-icon.width/2,-53);}
  // A small parapet lip keeps feet behind the open fighting deck.
  ctx.strokeStyle='#b7a68a';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(-11,1);ctx.lineTo(11,1);ctx.stroke();ctx.restore();
 }
 drawMinion=function(u,t){
  if(!u.engine)return previous.draw(u,t);
  const bo=bakedOf(u);
  if(bo){track(u,u.utype);ctx.save();
   if(u.selected){const M=bo.M;ctx.strokeStyle='#a5df78';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(u.x,u.y-M.lift*.5+5,u.utype==='siegeTower'?48:64,21,0,0,7);ctx.stroke();}
   drawBaked(u,bo);
   (u.passengers||[]).filter(p=>!p.dead).map((p,k)=>({p,k,seat:api.crewPosition(u,k)})).sort((a,b)=>(a.seat?.y||0)-(b.seat?.y||0)).forEach(({p,k})=>passenger(u,p,k,t));
   if(u.shotFlash>0){const m=api.muzzle(u);ctx.fillStyle='#d6ffb9';ctx.beginPath();ctx.arc(m.x,m.y,4+u.shotFlash*20,0,7);ctx.fill();}
   ctx.restore();return;}
  if(!api.ready)return previous.draw(u,t);
  const b=bounds(u);if(!b)return previous.draw(u,t);
  const moving=Math.hypot(u.vx||0,u.vy||0)>3,bob=moving?Math.sin((u.anim||0)*3)*.6:0;
  ctx.save();
  ctx.fillStyle='#09061045';ctx.beginPath();ctx.ellipse(u.x,u.y+3,u.utype==='siegeTower'?42:57,16,0,0,7);ctx.fill();
  if(u.selected){ctx.strokeStyle='#a5df78';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(u.x,u.y+5,u.utype==='siegeTower'?48:64,21,0,0,7);ctx.stroke();}
  ctx.imageSmoothingEnabled=true;
  ctx.drawImage(b.a.img,b.f.x,b.f.y,b.f.w,b.f.h,b.x,b.y+bob,b.w,b.h);api.draws++;
  if(u.flash>0){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=.22;ctx.drawImage(b.a.img,b.f.x,b.f.y,b.f.w,b.f.h,b.x,b.y+bob,b.w,b.h);ctx.globalAlpha=1;ctx.globalCompositeOperation='source-over';}
  (u.passengers||[]).filter(p=>!p.dead).map((p,k)=>({p,k,seat:api.crewPosition(u,k)})).sort((a,b)=>(a.seat?.y||0)-(b.seat?.y||0)).forEach(({p,k})=>passenger(u,p,k,t));
  if(u.shotFlash>0){const m=api.muzzle(u);ctx.fillStyle='#d6ffb9';ctx.beginPath();ctx.arc(m.x,m.y,4+u.shotFlash*20,0,7);ctx.fill();}
  ctx.restore();
 };
 uTop=function(u){const M=u.engine&&bmeta(u.utype);if(M)return M.top+M.lift+3;const b=u.engine&&bounds(u);return b?b.f.bodyHeight*b.s+3:previous.top(u);};
 unitAt=function(p){
  const direct=previous.at(p);if(direct)return direct;
  for(let i=units.length-1;i>=0;i--){const u=units[i];if(u.dead||!u.engine)continue;
   const M=bmeta(u.utype);if(M){if(p.x>=u.x-M.half&&p.x<=u.x+M.half&&p.y>=u.y-M.lift-M.top&&p.y<=u.y+6)return u;continue;}
   const b=bounds(u);if(!b)continue;
   // Ignore transparent padding around each packed frame.
   const half=b.f.bodyWidth*b.s/2,top=u.y-b.f.bodyHeight*b.s;
   if(p.x>=u.x-half&&p.x<=u.x+half&&p.y>=top&&p.y<=u.y+6)return u;
  }return null;
 };
 window.__game.engineArt=api;
})();
