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
 api.muzzle=u=>({x:u.x+Math.cos(u.face||0)*45,y:u.y-35+Math.sin(u.face||0)*24});
 api.crewPosition=function(u,k){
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
  const facing=p.atkAnim>0?p.face:tower?(u.face||0):(u.face||0)+(seat.rail===0?nearSide:-nearSide)*Math.PI/2;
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
  if(!u.engine||!api.ready)return previous.draw(u,t);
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
 uTop=function(u){const b=u.engine&&bounds(u);return b?b.f.bodyHeight*b.s+3:previous.top(u);};
 unitAt=function(p){
  const direct=previous.at(p);if(direct)return direct;
  for(let i=units.length-1;i>=0;i--){const u=units[i];if(u.dead||!u.engine)continue;const b=bounds(u);if(!b)continue;
   // Ignore transparent padding around each packed frame.
   const half=b.f.bodyWidth*b.s/2,top=u.y-b.f.bodyHeight*b.s;
   if(p.x>=u.x-half&&p.x<=u.x+half&&p.y>=top&&p.y<=u.y+6)return u;
  }return null;
 };
 window.__game.engineArt=api;
})();
