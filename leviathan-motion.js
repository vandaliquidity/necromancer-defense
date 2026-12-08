'use strict';
// Grounded locomotion for both hostile and risen Leviathans. The pathfinder still chooses
// the route and tryMove still enforces walls/terrain; this layer supplies inertia and contact.
(()=>{
 const TAU=Math.PI*2,TTL=36,CAP=384;
 const old={try:tryMove,zmove:zMove,umove:uMove,update,ground:drawDecals52,load:loadGameData,newGame};
 const isLev=e=>e&&(e.type==='leviathan'||e.utype==='rboss'&&e.srcType==='leviathan');
 const living=e=>e.kind==='z'?e.alive&&!e.hidden:!e.dead&&!e.host;
 const angle=(a,b)=>Math.atan2(Math.sin(a-b),Math.cos(a-b));
 let mover=null,stepDt=0,frame=0;
 function state(e){return e._levMotion||=( {vx:0,vy:0,heading:e.face||0,started:e.utype==='rboss',phase:0,distance:0,stamp:0,fin:0,drive:0,lastFrame:-1,x:e.x,y:e.y});}
 function solid(x,y){const t=tileAt(x,y);return t<0||!!bAt[t];}
 function translate(e,dx,dy){
  const n=Math.max(1,Math.ceil(Math.hypot(dx,dy)/5));
  for(let k=0;k<n;k++)old.try(e,dx/n,dy/n);
 }
 function trail(e,s,ox,oy){
  const dx=e.x-ox,dy=e.y-oy,d=Math.hypot(dx,dy);if(d<.001)return;
  s.distance+=d;s.phase+=d/Math.max(55,89.6*(e.r/45.7));s.stamp+=d;
  const marks=G.levTrails||=([]),cap=G.fxLow?128:CAP;
  if(s.stamp>=11){
   s.stamp%=11;
   const a=s.heading,r=e.r,cf=Math.cos(a),sf=Math.sin(a),x=e.x-cf*r*1.65,y=e.y-sf*r*1.65;
   if(!solid(x,y))marks.push({x,y,a,r,t:G.time,k:0,own:e.utype==='rboss'});
   while(marks.length>cap)marks.shift();
  }
  const plant=Math.floor(s.phase*2);
  if(plant!==s.fin){
   s.fin=plant;const side=plant%2?1:-1,a=s.heading,cf=Math.cos(a),sf=Math.sin(a),r=e.r;
   const x=e.x-cf*r*.2-sf*r*.95*side,y=e.y-sf*r*.2+cf*r*.95*side;
   if(!solid(x,y))marks.push({x,y,a:a+side*.3,r:r*.48,t:G.time,k:1,own:e.utype==='rboss'});
   if(inView(x,y,180)&&window.__baked?.puff)__baked.puff(x,y,'smoke',.18,.75,{vx:-cf*10,vy:-8,a:.24});
  }
  while(marks.length>cap)marks.shift();
 }
 tryMove=function(e,mx,my){
  if(e!==mover||!isLev(e))return old.try(e,mx,my);
  const dt=stepDt,s=state(e),len=Math.hypot(mx,my);if(!(len>0&&dt>0))return;
  const desired=Math.atan2(my,mx);if(!s.started){s.heading=desired;s.started=true;}
  const turn=angle(desired,s.heading),limit=1.25*dt;
  s.heading+=Math.max(-limit,Math.min(limit,turn));
  const drive=1-Math.exp(-dt*4.8),gait=1+.17*Math.sin(s.phase*TAU);
  const speed=len/dt*gait*Math.max(.22,Math.cos(turn*.5));
  s.vx+=(Math.cos(s.heading)*speed-s.vx)*drive;s.vy+=(Math.sin(s.heading)*speed-s.vy)*drive;
  const ox=e.x,oy=e.y;translate(e,s.vx*dt,s.vy*dt);
  if(Math.abs(e.x-ox)<Math.abs(s.vx*dt)*.15)s.vx*=.25;
  if(Math.abs(e.y-oy)<Math.abs(s.vy*dt)*.15)s.vy*=.25;
  e.face=s.heading;s.drive=Math.min(1,Math.hypot(s.vx,s.vy)/Math.max(15,len/dt));s.lastFrame=frame;
  trail(e,s,ox,oy);s.x=e.x;s.y=e.y;
 };
 function moving(fn){return function(e,x,y,dt){
  if(!isLev(e)||!living(e)||e.rise>0)return fn.apply(this,arguments);
  const s=state(e),jump=Math.hypot(e.x-s.x,e.y-s.y);
  if(jump>100){s.vx=s.vy=0;s.heading=e.face||s.heading;s.x=e.x;s.y=e.y;s.stamp=0;}
  const p=mover,h=stepDt,ox=e.x,oy=e.y,anim=e.anim;
  mover=e;stepDt=dt;
  try{return fn.apply(this,arguments);}finally{
   mover=p;stepDt=h;e.face=s.heading;
   // Animation follows displacement, rather than a timer advancing while a wall holds the body still.
   e.anim=(anim||0)+Math.hypot(e.x-ox,e.y-oy)*.08;
  }
 };}
 zMove=moving(old.zmove);uMove=moving(old.umove);
 update=function(dt){
  const before=G.time;frame++;const r=old.update.apply(this,arguments);
  if(G.mode!=='play'||G.time===before||!(dt>0))return r;
  // Let a moving body settle for a few pixels when it stops. Stuns, death, rise and freeze stop it immediately.
  const actors=[...zombies.filter(isLev),...units.filter(isLev)];
  for(const e of actors){const s=state(e);
   if(!living(e)||e.rise>0||e.stunT>0||e.stagT>0||e.frozenUntil>G.time){s.vx=s.vy=s.drive=0;continue;}
   if(s.lastFrame!==frame){
    const speed=Math.hypot(s.vx,s.vy);if(speed>1){const ox=e.x,oy=e.y,f=Math.exp(-8*dt);s.vx*=f;s.vy*=f;translate(e,s.vx*dt,s.vy*dt);trail(e,s,ox,oy);}
    else s.vx=s.vy=0;s.drive*=Math.exp(-8*dt);
   }s.x=e.x;s.y=e.y;
  }
  const marks=G.levTrails;if(marks){while(marks.length&&(G.time-marks[0].t>TTL||G.time<marks[0].t))marks.shift();}
  return r;
 };
 // Three cached contact stamps, rather than thousands of persistent particles or full-map canvases.
 const stamps=[];
 for(let k=0;k<3;k++){
  const c=mkCanvas(128,96),g=c.getContext('2d');g.translate(64,48);
  if(k<2){
   g.lineCap='round';g.strokeStyle='#100e0b65';g.lineWidth=34;g.beginPath();g.moveTo(-32,0);g.lineTo(32,0);g.stroke();
   for(const side of [-1,1]){g.strokeStyle='#17120cb0';g.lineWidth=5;g.beginPath();g.moveTo(-36,side*21);g.quadraticCurveTo(0,side*17,36,side*21);g.stroke();
    g.strokeStyle='#a9957042';g.lineWidth=2;g.beginPath();g.moveTo(-32,side*25);g.lineTo(30,side*24);g.stroke();}
   g.strokeStyle=k?'#5f835f3d':'#6b413137';g.lineWidth=12;g.beginPath();g.moveTo(-30,2);g.lineTo(31,-2);g.stroke();
  }else{g.strokeStyle='#16100b9e';g.lineWidth=5;for(let i=0;i<3;i++){g.beginPath();g.moveTo(-27+i*3,-13+i*11);g.lineTo(25,-19+i*11);g.stroke();}
   g.strokeStyle='#9f89614d';g.lineWidth=2;g.beginPath();g.arc(5,0,25,-1,1);g.stroke();}
  stamps.push(c);
 }
 drawDecals52=function(...args){
  old.ground.apply(this,args);const marks=G.levTrails;if(!marks?.length)return;
  ctx.save();
  for(const m of marks){const age=G.time-m.t,tile=tileAt(m.x,m.y);
   if(age<0||age>TTL||tile<0||!explored[tile]||!inView(m.x,m.y,100))continue;
   const fade=Math.min(1,(TTL-age)/8),r=m.r;
   ctx.globalAlpha=fade*.9;ctx.save();ctx.translate(m.x,m.y);ctx.rotate(m.a);
   ctx.drawImage(stamps[m.k?2:m.own?1:0],-r*.8,-r*.8,r*1.6,r*1.6);ctx.restore();
  }ctx.restore();
 };
 function pose(e){const s=state(e);return{phase:s.phase,heave:Math.sin(s.phase*TAU)*2.1*s.drive+Math.sin(G.time*1.5)*.35};}
 loadGameData=function(...args){mover=null;return old.load.apply(this,args);};
 newGame=function(...args){mover=null;return old.newGame.apply(this,args);};
 __game.levMotion={isLev,pose,state,TTL,CAP,get trailCount(){return G.levTrails?.length||0;}};
})();
