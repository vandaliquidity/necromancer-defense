'use strict';
// A bounded Act I encounter: recognise two fronts, commit an officer, exploit the breach.
// Existing wave budgets, pathfinding, officer art, impulses and saves remain authoritative.
(()=>{
 const WAVE=6,COMMISSION_KILLS=160,COOLDOWN=14;
 const old={wave:buildWave,start:v5WaveStart,startWave,waves:updateWaves,tick:v5Tick,unit:updateUnit,
  zombie:updateZombie,hurt:hurtZ,draw:drawZombie,rings:drawShopRings,mini:drawMini,
  hud:updateHUD,left:leftClick,right:rightClick,issue:issueOrder,load:loadGameData,newGame};
 let aiming=null;
 const heavy=u=>__game.officerTactics.eligible(u)&&u.specialisation==='bulwark'&&!u.host;
 const ready=u=>heavy(u)&&!u.rushLeft&&!u.chargeOrder&&(u.chargeReady||0)<=G.time;
 const ordinary=s=>!s.boss&&s.type!=='leviathan'&&s.sector!=='GRAVE';
 const remaining=()=>zombies.filter(z=>z.alive&&z.encounterWave===WAVE).length;
 function recount(p){
  p.spawns.sort((a,b)=>a.t-b.t);p.total=p.spawns.length;
  p.duration=Math.max(0,...p.spawns.map(s=>s.t));
  const edge=p.spawns.filter(s=>s.sector!=='GRAVE');
  p.sectors=[...new Set(edge.map(s=>s.sector))];p.allSides=p.sectors.length===8;
  p.warnings=p.sectors.map(sector=>({sector,count:edge.filter(s=>s.sector===sector).length,
   intensity:edge.filter(s=>s.sector===sector).length/Math.max(1,edge.length),boss:edge.some(s=>s.sector===sector&&s.boss)}));
 }
 buildWave=function(wave,options={}){
  const p=old.wave(wave,options);if(ACT2||wave!==WAVE)return p;
  const rng=wrng((options.seed||1337)*97+wave),W=options.W||MW,H=options.H||MH;
  const main=p.fronts?.[0]||p.sectors[0],flank=SECTORS[(SECTORS.indexOf(main)+2)%8];
  const replace=p.spawns.filter(ordinary).slice(0,36),budget=replace.reduce((n,s)=>n+ZOMBIES[s.type].hp*(s.hpMul||p.hpMul),0);
  const start=Math.max(6,p.pushT||10),a=randomEdgePoint(main,W,H,rng),b=randomEdgePoint(flank,W,H,rng);
  // Replace existing troops, rather than silently adding another horde to the wave.
  const formationHP=6*ZOMBIES.fatTank.hp+22*ZOMBIES.shambler.hp+8*ZOMBIES.runner.hp;
  const hpMul=budget/formationHP;
  p.spawns=p.spawns.filter(s=>!replace.includes(s));
  for(let i=0;i<28;i++)p.spawns.push({t:start+Math.floor(i/6)*.22,type:i<6?'fatTank':'shambler',
   sector:main,...a,hpMul,spdMul:1,encounter:{role:i<6?'shield':'column',slot:i,sector:main}});
  for(let i=0;i<8;i++)p.spawns.push({t:start+12+i*.15,type:'runner',sector:flank,...b,hpMul,spdMul:1,
   encounter:{role:'raider',slot:i,sector:flank}});
  p.encounter={name:'The Split Assault',main,flank,start,raidAt:start+12,budgetHP:budget};
  // Ordinary horde pressure comes from the shield front; the flank is a readable, bounded threat.
  for(const s of p.spawns)if(ordinary(s)&&!s.encounter){s.sector=main;s.x=a.x+(rng()-.5)*3;s.y=a.y+(rng()-.5)*3;}
  p.fronts=[main];p.tacticsProfile='balanced';recount(p);return p;
 };
 function applySpawn(z,s){
  if(ACT2||!s.encounter||!G.base)return;
  const e=s.encounter,t=G.tacticalWave;
  z.encounter={...e};z.encounterWave=WAVE;
  const angle=Math.atan2(G.base.y-z.y,G.base.x-z.x),dx=Math.cos(angle),dy=Math.sin(angle);
  const origin=e.role==='raider'?t?.raidOrigin:t?.origin;
  if(!origin&&t){const p={x:z.x,y:z.y,dx,dy};if(e.role==='raider')t.raidOrigin=p;else t.origin=p;}
  const o=origin||(e.role==='raider'?t?.raidOrigin:t?.origin)||{x:z.x,y:z.y,dx,dy};
  const col=e.role==='raider'?e.slot%4-1.5:e.slot<6?e.slot-2.5:(e.slot-6)%6-2.5;
  const row=e.role==='raider'?Math.floor(e.slot/4):e.slot<6?0:1+Math.floor((e.slot-6)/6);
  z.x=clamp(o.x-o.dy*col*35-o.dx*row*36,20,WPX-20);z.y=clamp(o.y+o.dx*col*35-o.dy*row*36,20,HPX-20);
  z.face=Math.atan2(o.dy,o.dx);z.spd=e.role==='raider'?72:34;z.dmg*=e.role==='shield'?.8:1;
  // Raiders approach from their own front, then use the existing building-hunt AI.
  if(e.role==='raider'){
   const targets=buildings.filter(b=>b.alive&&b.type==='harvester');
   targets.sort((a,b)=>dist(a.x,a.y,z.x,z.y)-dist(b.x,b.y,z.x,z.y));
   z.huntB=targets[0]||G.base;
   z.flankWaypoint={x:clamp(z.huntB.x-o.dx*350,32,WPX-32),y:clamp(z.huntB.y-o.dy*350,32,HPX-32)};
  }
 }
 v5WaveStart=function(plan){
  old.start(plan);if(ACT2||!plan.encounter)return;
  G.tacticalWave={...plan.encounter,wave:WAVE,t0:G.time,raidWarned:false,broken:0,finished:false};
  banner(`SPLIT ASSAULT<small>Shield column: ${SECN[plan.encounter.main]}. Raiders follow from the ${SECN[plan.encounter.flank]}. Break shields with a Bulwark rush or bypass them with piercing fire.</small>`,'#e1b47b',6);
 };
 function commission(){
  if(ACT2||G.firstCommission||G.wave>WAVE||G.kills<COMMISSION_KILLS)return;
  const candidates=units.filter(u=>!u.dead&&!u.temp&&!u.unranked&&u.utype==='warrior').sort((a,b)=>b.rank-a.rank);
  const u=candidates[0];if(!u)return;G.firstCommission=true;
  while(u.rank<10)giveMinionXP(u,(rankXP(u.rank)-u.xp+.01)/M('rxp')/drillMul());
  __game.officerTactics.refresh();
  toast('FIELD COMMISSION · Your leading skeleton earned officer training. Open Officers: choose Bulwark for a commanded shield-breaking rush, or Reaver for sweeps.','#e5ca83');
 }
 function breakGuard(z,u){
  if(!z.encounter||z.encounter.role==='raider')return;
  const fresh=!(z.guardBrokenUntil>G.time);z.guardBrokenUntil=G.time+6;
  if(fresh&&z.encounter.role==='shield'){
   if(G.tacticalWave)G.tacticalWave.broken++;
   if(inView(z.x,z.y,150)){
    burst(z.x,z.y-z.r,8,'rgba(220,198,153,1)',100,.5,3);
    if(u?.manualRush&&u.guardFeedbackSerial!==u.rushSerial){u.guardFeedbackSerial=u.rushSerial;ftext(z.x,z.y-zTop(z)-12,'SHIELDS BROKEN','#f1d89b',true);}
   }
  }
 }
 function rush(u,x,y){
  if(!ready(u)||G.mode!=='play')return false;
  if(!Number.isFinite(x)||!Number.isFinite(y)||dist(u.x,u.y,x,y)>700)return false;
  const tile=tileAt(x,y);if(tile<0||!explored[tile]||bAt[tile])return false;
  const shift=input.keys.Shift;input.keys.Shift=false;
  try{issueOrder([u],'amove',x,y);}finally{input.keys.Shift=shift;}
  u.chargeOrder={x,y};return true;
 }
 function aim(){
  aiming=G.sel.find(ready)||null;if(!aiming){toast('Select a ready Bulwark officer to command Shield Rush.','#e1bd8d');return false;}
  G.build=null;G.amove=false;G.aim=null;
  toast('SHIELD RUSH · Click open ground through the enemy line (within 700). Right-click or Esc cancels.','#e5ca83');return true;
 }
 issueOrder=function(list,...args){for(const u of list)delete u.chargeOrder;return old.issue(list,...args);};
 updateUnit=function(u,dt){
  const order=u.chargeOrder;
  if(order&&!u.dead){
   if(G.paused)return;
   if(u.stagT>0||u.rise>0)return old.unit(u,dt);
   if(!heavy(u)){delete u.chargeOrder;return old.unit(u,dt);}
   const d=dist(u.x,u.y,order.x,order.y);
   if(d<=175){
    delete u.chargeOrder;u.chargeReady=G.time+COOLDOWN;u.roleCd=COOLDOWN;
    G.rushSerial=(G.rushSerial||0)+1;u.rushSerial=G.rushSerial;u.manualRush=true;u.rushHits=0;
    u.rushFace=u.face=Math.atan2(order.y-u.y,order.x-u.x);
    const travel=Math.min(155,Math.max(35,d));u.rushLeft=.32;
    u.rushVX=Math.cos(u.face)*travel/.32;u.rushVY=Math.sin(u.face)*travel/.32;
    if(inView(u.x,u.y,200))sfx('horn',u.x,u.y,.4);
   }else{
    u.chargeTravel=(u.chargeTravel||0)+dt;
    if(u.chargeTravel>12){delete u.chargeOrder;u.chargeTravel=0;toast('Shield Rush approach cancelled. Choose a closer, reachable point.','#d4ba91');}
    else{uMove(u,order.x,order.y,dt);return;}
   }
  }
  if(!u.chargeOrder)u.chargeTravel=0;
  const result=old.unit(u,dt);
  if(u.manualRush&&!u.rushLeft)delete u.manualRush;
  return result;
 };
 updateZombie=function(z,dt){
  if(!ACT2&&z.encounter&&!z.mad&&!z.hidden&&z.rise<=0&&!(z.frozenUntil>G.time)&&!(z.airLeft>0)&&Math.hypot(z.knockVX||0,z.knockVY||0)<12&&!z.fearT&&!z.stunT){
   if(z.flankWaypoint){const p=z.flankWaypoint;
    if(dist(z.x,z.y,p.x,p.y)<60||z.stuck>1.5)delete z.flankWaypoint;
    else if(!nearestU(z.x,z.y,100)){zMove(z,p.x,p.y,dt);z.flash=Math.max(0,z.flash-dt);z.slowT=Math.max(0,z.slowT-dt);return;}
   }
   // Followers keep their column until contact or a broken shield opens the formation.
   if(z.encounter.role==='column'&&!(z.guardBrokenUntil>G.time)&&!nearestU(z.x,z.y,125)){
    const leader=zombies.find(o=>o.alive&&o.encounter?.role==='shield'&&o.encounter.slot===z.encounter.slot%6);
    if(leader&&!(leader.guardBrokenUntil>G.time)){
     const row=1+Math.floor((z.encounter.slot-6)/6),x=leader.x-Math.cos(leader.face)*row*36,y=leader.y-Math.sin(leader.face)*row*36;
     if(dist(z.x,z.y,x,y)>12&&z.stuck<1.5){zMove(z,x,y,dt);z.flash=Math.max(0,z.flash-dt);z.slowT=Math.max(0,z.slowT-dt);return;}
    }
   }
  }return old.zombie(z,dt);
 };
 function shielded(z,by){
  if(!z.encounter||z.encounter.role==='raider'||z.guardBrokenUntil>G.time)return false;
  const frontal=!by||((by.x-z.x)*Math.cos(z.face)+(by.y-z.y)*Math.sin(z.face))>0;
  if(!frontal)return false;if(z.encounter.role==='shield')return true;
  let cover=false;hashQuery(zh,z.x,z.y,120,s=>{if(s.alive&&s.encounter?.role==='shield'&&!(s.guardBrokenUntil>G.time)&&dist(s.x,s.y,z.x,z.y)<120)cover=true;});return cover;
 }
 hurtZ=function(z,amount,src,pierce,by){
  if(!ACT2&&z.encounter&&!pierce&&shielded(z,by))amount*=.65;
  return old.hurt(z,amount,src,pierce,by);
 };
 updateWaves=function(dt){
  const t=G.tacticalWave;
  // Finish the tactical problem before the next wave buries its outcome.
  if(!ACT2&&t&&!t.finished&&G.wave===WAVE&&G.counting&&G.nextIn<=1&&zombies.filter(z=>z.alive&&z.encounterWave===WAVE).length>4)G.nextIn=1+dt;
  return old.waves(dt);
 };
 startWave=function(...args){
  if(!ACT2&&G.wave===WAVE&&G.tacticalWave&&!G.tacticalWave.finished&&remaining()>4){
   toast('Break the shield assault before calling the next wave.','#e1bd8d');return false;
  }return old.startWave(...args);
 };
 v5Tick=function(dt){
  old.tick(dt);if(ACT2)return;commission();const t=G.tacticalWave;if(!t||t.finished)return;
  if(!t.raidWarned&&G.time>=t.t0+t.raidAt-6){t.raidWarned=true;banner(`RAIDERS ON THE ${SECN[t.flank]} FLANK<small>Your towers can delay them. Decide where your army is needed.</small>`,'#e8ae79',4);}
  if(!G.emitters.length&&G.counting&&zombies.filter(z=>z.alive&&z.encounterWave===WAVE).length<=4){
   t.finished=true;G.nextIn=Math.max(G.nextIn,18);toast('ASSAULT BROKEN · Repair and regroup. Next wave in '+Math.ceil(G.nextIn)+'s.','#bed29a');
  }
 };
 drawZombie=function(z,t){
  old.draw(z,t);if(!z.encounter||z.encounter.role!=='shield'||z.hidden||!z.alive)return;
  ctx.save();const broken=z.guardBrokenUntil>G.time;
  const x=z.x+Math.cos(z.face)*z.r*.7,y=z.y-zTop(z)*.43+Math.sin(z.face)*z.r*.35;
  ctx.translate(x,y);ctx.rotate(Math.cos(z.face)*.14);ctx.fillStyle=broken?'#423c35':'#746959';ctx.strokeStyle=broken?'#8d7961':'#d9c9a7';ctx.lineWidth=2;
  ctx.beginPath();ctx.moveTo(-11,-17);ctx.lineTo(11,-17);ctx.lineTo(12,4);ctx.lineTo(0,18);ctx.lineTo(-12,4);ctx.closePath();ctx.fill();ctx.stroke();
  ctx.strokeStyle=broken?'#25211d':'#bcb59e';ctx.beginPath();ctx.moveTo(-7,broken?-9:0);ctx.lineTo(0,broken?0:8);ctx.lineTo(7,broken?8:0);ctx.stroke();ctx.restore();
 };
 drawShopRings=function(t){old.rings(t);const u=aiming;if(!u||!ready(u)||G.mode!=='play')return;
  const p=screenToWorld(input.mx,input.my),a=Math.atan2(p.y-u.y,p.x-u.x),d=Math.min(700,dist(p.x,p.y,u.x,u.y));
  ctx.save();ctx.strokeStyle='#e1c58d';ctx.lineWidth=3;ctx.setLineDash([9,6]);ctx.beginPath();ctx.moveTo(u.x,u.y);ctx.lineTo(u.x+Math.cos(a)*d,u.y+Math.sin(a)*d);ctx.stroke();ctx.restore();
 };
 drawMini=function(t){old.mini(t);const e=G.tacticalWave;if(ACT2||!e||e.finished)return;
  mg.save();for(const [sec,col]of [[e.main,'#d6b16e'],[e.flank,'#d17d66']]){
   const a=SECTOR_ANCHOR[sec],x=clamp(a[0]*mini.width,5,mini.width-5),y=clamp(a[1]*mini.height,5,mini.height-5);
   mg.fillStyle=col;mg.beginPath();mg.moveTo(x,y-5);mg.lineTo(x+5,y+4);mg.lineTo(x-5,y+4);mg.closePath();mg.fill();
  }mg.restore();
 };
 leftClick=function(x,y,shift){if(!aiming)return old.left(x,y,shift);const u=aiming,p=screenToWorld(x,y);
  if(rush(u,p.x,p.y)){aiming=null;toast(G.paused?'Shield Rush planned. Resume to execute.':'Shield Rush ordered.','#e5ca83');}
  else toast('Choose explored open ground within 700 of a ready Bulwark.','#e3b183');
 };
 rightClick=function(...args){if(aiming){aiming=null;return;}return old.right(...args);};
 addEventListener('keydown',e=>{
  if(e.target.closest?.('input,select,textarea')||G.mode!=='play')return;
  if(e.key==='Escape'&&aiming){aiming=null;e.preventDefault();e.stopImmediatePropagation();}
  if(e.shiftKey&&!e.ctrlKey&&!e.altKey&&e.key.toLowerCase()==='r'&&G.sel.some(heavy)){e.preventDefault();e.stopImmediatePropagation();if(!e.repeat)aim();}
 },true);
 updateHUD=function(...args){
  const r=old.hud(...args),u=G.sel.find(heavy),p=$('selP');
  if(u&&!G.selB&&p.style.display!=='none'){
   let b=$('shieldRush');if(!b){b=document.createElement('button');b.id='shieldRush';b.className='btn';b.style.cssText='display:block;margin:6px 0';p.insertBefore(b,p.children[1]||null);b.onclick=aim;}
   const left=Math.max(0,Math.ceil((u.chargeReady||0)-G.time));b.disabled=!ready(u);
   b.textContent=u.chargeOrder?'Shield Rush · approaching':left?'Shield Rush · '+left+'s':'Shield Rush [Shift+R]';
   b.title='Click, then target open ground through a formation. Breaks shields for 6s. Cooldown 14s. Can be planned while paused.';
  }
  if(!ACT2&&G.mode==='play'){
   const active=G.tacticalWave&&!G.tacticalWave.finished&&G.wave===WAVE;
   const e=active?G.tacticalWave:G.counting?G.plan?.encounter:G.curPlan?.encounter;
   if(e&&$('tacticsIntel'))$('tacticsIntel').textContent=`${!active&&G.counting?'Next: ':''}Split Assault · Shields ${e.main}; raiders ${e.flank}. Bulwark rush breaks shields; piercing fire bypasses them.`;
   if(active&&G.counting&&remaining()>4){
    $('timer').textContent=`Break the assault · ${remaining()} troops remain`;
    $('nextBtn').disabled=true;$('nextBtn').textContent='Assault in progress';
    if($('tacticsIntel'))$('tacticsIntel').textContent=`Split Assault · Shields ${e.main}; raiders ${e.flank}. Bulwark rush breaks shields; piercing fire bypasses them.`;
   }
  }return r;
 };
 loadGameData=function(...args){aiming=null;return old.load(...args);};
 newGame=function(...args){aiming=null;return old.newGame(...args);};
 Object.assign(__game,{combatLoop:{WAVE,COMMISSION_KILLS,COOLDOWN,applySpawn,breakGuard,rush,aim,commission,shielded,ready},
  buildWave:(...a)=>buildWave(...a),loadGameData:(...a)=>loadGameData(...a),updateUnit:(...a)=>updateUnit(...a)});
})();
