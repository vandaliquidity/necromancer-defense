'use strict';
// Small veteran roster, distinct doctrines, and bounded 2D impact/ice effects.
(()=>{
 const priorStats=heroStats,priorCap=minionCap,priorSpawn=spawnMinion,priorThrall=spawnThrall;
 function strengthenAct1(u){
  if(ACT2||u.personalAct1||u.utype==='hero'||u.utype==='rboss'||MINIONS[u.utype]?.merc||MINIONS[u.utype]?.support)return u;
  u.maxHp*=1.6;u.hp*=1.6;u.dmg*=1.45;u.personalAct1=1;return u;
 }
 heroStats=function(h){const s=priorStats(h);if(!ACT2){
  const equipment=(h.inv||[]).reduce((n,it)=>n+(it?.stats?.minions||0),0);
  s.minions=clamp(Math.min(12,6+Math.floor((h.level-1)/3)+equipment)+M('cap')+(G.doc==='lord'&&G.res.undying?1:0)+(nr('legion')?2:0),4,18);
 }return s;};
 minionCap=function(){return ACT2?priorCap():G.hero.st.minions;};
 spawnMinion=function(...args){return strengthenAct1(priorSpawn(...args));};
 spawnThrall=function(...args){if(!ACT2&&units.filter(u=>!u.dead&&u.utype==='thrall').length>=6)return;return priorThrall(...args);};
 const legionDescription=NODE.legion.desc;
 NODE.legion.desc=function(...args){return ACT2?legionDescription(...args):'Capstone: minion allowance +2 (maximum 18); minions burst for 40% of their max HP when they die; revived bosses +20% damage.';};
 const old={unit:unitAbilities,update:updateUnit,zombie:updateZombie,hurt:hurtZ,hurtP,attack:uAttack,move:uMove,draw:drawMinion,drawZ:drawZombie,top:uTop,has:hasRS,mage:mageKit56,wave:buildWave,hud:updateHUD,load:loadGameData,start:startGame};
 RSK.mage=RSK.mage.filter(([,name])=>!['Chain Lightning','Arcane Mastery'].includes(name));
 for(const type of ['mage','warrior']){
  RSK[type].push([10,'Officer Training','Open Officers to choose a specialisation.'],[15,'Colonel Training','Open Officers to choose advanced training for this veteran.']);
 }
 const eligible=u=>u&&!u.dead&&!u.unranked&&!u.temp&&!u.revenant&&['warrior','mage'].includes(u.utype)&&(u.rank||0)>=10;
 const roles={
  bulwark:{type:'warrior',name:'Bulwark',color:'#80bdd5',text:'Braces to reduce nearby allied and tower damage by 20%. Shield Rush drives the front rank backward. Slower movement and lighter attacks.',choices:{bastion:'Bastion: protection improves to 30%.',breaker:'Breaker: stronger rush and heavier collision impact.'}},
  reaver:{type:'warrior',name:'Reaver',color:'#db986c',text:'Faster movement and stronger attacks. A close-range sweep damages groups, with no protective aura.',choices:{whirlwind:'Whirlwind: wider sweeps hit more enemies.',pursuer:'Pursuer: faster movement and faster sweep recovery.'}},
  frost:{type:'mage',name:'Frostbinder',color:'#95e4f7',text:'Bolts build ice on individual enemies, slowing them. Lower direct damage. Colonel training unlocks freezing.',choices:{glacier:'Glacier: three ice stacks freeze ordinary enemies for 1.5 seconds.',shatter:'Shatter: four stacks freeze briefly; towers deal extra damage to chilled targets.'}},
  hex:{type:'mage',name:'Hexcaster',color:'#d3a0e6',text:'Marks a dangerous enemy, weakening its armour and amplifying allied damage. Gives up Frost Nova and the general-purpose mage spell kit.',choices:{rupture:'Rupture: marks strip 80% of armour.',doom:'Doom: towers and focused siege ammunition exploit the mark.'}}
 };
 const aspects={
  balanced:{name:'Mixed force',type:'shambler',scale:1,hint:'A steady frontline and a mix of splash and focused fire.'},
  swarm:{name:'Swarm',type:'shambler',scale:1.15,hint:'Pyres, mortars and Reaver sweeps; protect them with a holding line.'},
  armour:{name:'Armoured column',type:'fatTank',scale:.7,hint:'Hexes, Soul Lances and focused fire; splash alone is inefficient.'},
  ranged:{name:'Spitter battery',type:'spitter',scale:.85,hint:'Bulwark cover and a flanking assault; avoid a stationary exposed firing line.'},
  fast:{name:'Fast raiders',type:'runner',scale:1,hint:'Frost, Obelisks and defended choke points stop the rush.'}
 };
 const keys=['swarm','armour','fast','ranged','balanced'];
 const visible=z=>z.alive&&!z.hidden&&!z.burrow&&!(z.rise>0);
 let uiClock=0,selectedProfile='balanced';
 const art=new Map(),ice=new Map(),debris=[];
 const priorTick=v5Tick,priorRings=drawShopRings;
 function flingBody(z,dx,dy,power){
  if(debris.length>=24||!inView(z.x,z.y,180))return;
  const d=Math.hypot(dx,dy)||1,v=power/mass(z);
  debris.push({...z,alive:true,hidden:false,mad:0,flash:0,x:z.x,y:z.y,ghostLeft:.6,ghostVX:dx/d*v,ghostVY:dy/d*v,ghostTurn:0,lastBy:null,mtgt:null,siegeTarget:null});
 }
 v5Tick=function(dt){priorTick(dt);for(let i=debris.length-1;i>=0;i--){const z=debris[i];z.ghostLeft-=dt;if(z.ghostLeft<=0){debris.splice(i,1);continue;}const step=Math.min(.1,dt),n=Math.max(1,Math.ceil(Math.hypot(z.ghostVX,z.ghostVY)*step/8));for(let k=0;k<n;k++)tryMove(z,z.ghostVX*step/n,z.ghostVY*step/n);z.ghostVX*=Math.exp(-4*dt);z.ghostVY*=Math.exp(-4*dt);z.ghostTurn+=dt*5;}};
 drawShopRings=function(t){priorRings(t);for(const z of debris)if(visAt(z.x,z.y)&&inView(z.x,z.y,120)){const lift=Math.sin(Math.PI*(1-z.ghostLeft/.6))*25;ctx.save();ctx.globalAlpha=Math.min(1,z.ghostLeft*5);ctx.translate(z.x,z.y-lift);ctx.rotate(z.ghostTurn);ctx.translate(-z.x,-z.y);old.drawZ(z,t);ctx.restore();}};
 function identify(){G.tacticsSeq=Math.max(G.tacticsSeq||0,...units.map(u=>u.tacticsId||0));for(const u of units)if(eligible(u)){u.tacticsId||=++G.tacticsSeq;u.officerName||=['Ash','Rook','Cairn','Vesper','Flint','Morrow'][u.tacticsId%6]+' '+u.tacticsId;}}
 function choose(u,key){if(!eligible(u)||u.specialisation||roles[key]?.type!==u.utype)return false;u.specialisation=key;u.roleCd=2;refresh();return true;}
 function colonel(u,key){if(!eligible(u)||u.rank<15||u.colonelTraining||!roles[u.specialisation]?.choices[key])return false;u.colonelTraining=key;refresh();return true;}
 function retrain(u){
  if(!eligible(u)||!u.specialisation||G.gold<200||G.souls<5)return false;
  if(!buildings.some(b=>b.alive&&['base','workshop'].includes(b.type)&&dist(b.x,b.y,u.x,u.y)<300))return false;
  G.gold-=200;G.souls-=5;delete u.specialisation;delete u.colonelTraining;u.roleCd=5;refresh();return true;
 }
 function chooseAmmo(u,key){if(!u?.engine||u.dead||u.ammunition||!['focused','explosive'].includes(key)||G.gold<200||G.souls<5)return false;G.gold-=200;G.souls-=5;u.ammunition=key;refresh();return true;}
 hasRS=function(u,name){
  if(eligible(u)){
   if(u.utype==='mage'&&['Chain Lightning','Arcane Mastery'].includes(name))return false;
   if(u.utype==='mage'&&u.specialisation&&name==='Frost Nova')return false;
   if(u.specialisation==='bulwark'&&['Cleave','War Cry'].includes(name))return false;
  }return old.has(u,name);
 };
 mageKit56=function(u,dt){if(eligible(u)&&u.utype==='mage')return;return old.mage(u,dt);};
 function mass(z){return z.boss||z.elite||z.siegeGeneral?8:Math.max(.8,Math.pow(z.r/10,2));}
 function thawBurst(z){if(inView(z.x,z.y,100)){burst(z.x,z.y-z.r,7,'rgba(170,230,250,1)',75,.35,2);ring(z.x,z.y,25,'#ade9f0',.22,2);}}
 function chill(z,u){
  if(!visible(z)||z.siegeStructure||z.siegeWagon)return;
  z.iceStacks=Math.min(4,(G.time<(z.iceUntil||0)?z.iceStacks||0:0)+1);z.iceUntil=G.time+4;
  z.slow=Math.max(z.slow||0,Math.min(z.siegeGeneral||z.boss?.3:.6,z.iceStacks*.18));z.slowT=Math.max(z.slowT||0,4);
  const need=u.colonelTraining==='glacier'?3:4;
  if(u.rank>=15&&u.colonelTraining&&z.iceStacks>=need&&G.time>=(z.freezeReady||0)){
   const resistant=z.boss||z.elite||z.siegeGeneral;
   z.frozenUntil=G.time+(resistant?.3:u.colonelTraining==='glacier'?1.5:.8);z.freezeReady=G.time+5;z.iceUntil=Math.max(z.iceUntil,z.frozenUntil);z.iceStacks=0;
   if(inView(z.x,z.y,100))ring(z.x,z.y,Math.min(35,z.r+9),'#c4f5ff',.3,2);
  }
  if(u.colonelTraining==='shatter')z.iceTowerUntil=G.time+4;
 }
 function push(z,dx,dy,power,source){
  if(!z.alive||z.siegeStructure||z.siegeWagon)return false;
  const d=Math.hypot(dx,dy)||1,v=power/mass(z);
  z.knockVX=(z.knockVX||0)+dx/d*v;z.knockVY=(z.knockVY||0)+dy/d*v;
  const speed=Math.hypot(z.knockVX,z.knockVY);if(speed>650){z.knockVX*=650/speed;z.knockVY*=650/speed;}
  z.airDuration=z.airLeft=Math.min(.46,.13+v/1400);z.airHeight=Math.min(22,4+v/35);
  if(z.frozenUntil>G.time){z.frozenUntil=0;z.iceStacks=0;z.iceUntil=0;thawBurst(z);if(source)old.hurt(z,source.dmg*.65,'minion',false,source);}
  return true;
 }
 function impact(u){
  const angle=u.rushFace??u.face,dx=Math.cos(angle),dy=Math.sin(angle),power=u.colonelTraining==='breaker'?620:450;
  let count=0;hashQuery(zh,u.x+dx*35,u.y+dy*35,125,z=>{
   if(count>=8||!visible(z)||z.siegeStructure||dist(z.x,z.y,u.x,u.y)>120)return;
   const d=dist(z.x,z.y,u.x,u.y)||1;if(((z.x-u.x)*dx+(z.y-u.y)*dy)/d<-.1)return;
   count++;old.hurt(z,u.dmg*1.1,'minion',false,u);if(z.alive)push(z,dx+(z.x-u.x)/200,dy+(z.y-u.y)/200,power,u);else flingBody(z,dx,dy,power);
  });
  if(count&&inView(u.x,u.y,150)){ring(u.x+dx*25,u.y+dy*25,52,'#d4c6a6',.3,4);sfx('boom',u.x,u.y,.45);G.shake=Math.max(G.shake||0,2);}
 }
 function roleTick(u,dt){
  if(!eligible(u)||!u.specialisation)return;u.roleCd=(u.roleCd||0)-dt;if(u.roleCd>0)return;
  const spec=u.specialisation;
  if(spec==='bulwark'){
   const t=nearestZ(u.x,u.y,150);if(!t||t.siegeStructure){u.roleCd=.5;return;}
   const d=dist(u.x,u.y,t.x,t.y),advance=['attack','amove'].includes(u.order?.type)&&(!u.command||u.command.type==='assault')&&u.hp>u.maxHp*.4;
   if(!advance&&d>85){u.roleCd=.5;return;}
   u.roleCd=10;u.rushFace=Math.atan2(t.y-u.y,t.x-u.x);u.face=u.rushFace;
   const travel=advance?Math.min(95,Math.max(0,d-u.r-t.r-3)):0;
   if(travel>10){u.rushLeft=.25;u.rushVX=Math.cos(u.face)*travel/.25;u.rushVY=Math.sin(u.face)*travel/.25;}
   else impact(u);
  }else if(spec==='reaver'){
   if(!nearestZ(u.x,u.y,100)){u.roleCd=.5;return;}
   u.roleCd=u.colonelTraining==='pursuer'?5:7;const radius=u.colonelTraining==='whirlwind'?135:95;let n=0;
   hashQuery(zh,u.x,u.y,radius,z=>{if(n>=10||!visible(z)||z.siegeStructure||dist(z.x,z.y,u.x,u.y)>radius)return;n++;old.hurt(z,u.dmg*1.4,'minion',false,u);push(z,z.x-u.x,z.y-u.y,150,u);});
   if(inView(u.x,u.y,150))ring(u.x,u.y,radius,'#d8a27e',.25,3);
  }else if(spec==='frost'){
   if(!nearestZ(u.x,u.y,240)){u.roleCd=.5;return;}u.roleCd=8;let n=0;
   hashQuery(zh,u.x,u.y,240,z=>{if(n>=16||!visible(z)||z.siegeStructure||dist(z.x,z.y,u.x,u.y)>240)return;n++;chill(z,u);});
  }else if(spec==='hex'){
   let target=null,best=-Infinity;hashQuery(zh,u.x,u.y,320,z=>{if(!visible(z)||z.siegeStructure||dist(z.x,z.y,u.x,u.y)>320)return;const score=z.armor*20+Math.min(z.maxHp,3000)-dist(z.x,z.y,u.x,u.y);if(score>best){best=score;target=z;}});
   if(!target){u.roleCd=.5;return;}u.roleCd=7;target.hexOfficerUntil=G.time+6;target.hexOfficerPower=u.colonelTraining==='rupture'?.8:.5;target.doomOfficer=u.colonelTraining==='doom';
   if(inView(target.x,target.y,100))ring(target.x,target.y,Math.min(35,target.r+10),'#cb95ed',.35,2);
  }
 }
 unitAbilities=function(u,dt){old.unit(u,dt);if(!u.dead)roleTick(u,dt);};
 uAttack=function(u,z,dt){
  const damage=u.dmg,splash=u.splash,cd=u.atkCd,spec=u.specialisation;
  const scale=spec==='bulwark'?.8:spec==='reaver'?1.15:spec==='frost'?.75:spec==='hex'?.85:1;
  u.dmg*=scale;
  try{return old.attack(u,z,dt);}finally{u.dmg=damage;u.splash=splash;u.atkCd=cd;}
 };
 uMove=function(u,x,y,dt){const speed=u.speed,m=u.specialisation==='bulwark'?.85:u.specialisation==='reaver'?(u.colonelTraining==='pursuer'?1.25:1.1):1;u.speed*=m;try{return old.move(u,x,y,dt);}finally{u.speed=speed;}};
 hurtP=function(e,amount){
  let protection=1;if(e.kind==='u'||e.kind==='b')hashQuery(uh,e.x,e.y,115,u=>{if(!u.dead&&u.specialisation==='bulwark'&&!u.rushLeft&&Math.hypot(u.vx||0,u.vy||0)<15&&dist(e.x,e.y,u.x,u.y)<110)protection=Math.min(protection,u.colonelTraining==='bastion'?.7:.8);});
  return old.hurtP(e,amount*protection);
 };
 hurtZ=function(z,amount,src,pierce,by){
  if(!z.alive)return;
  if(z.hexOfficerUntil>G.time){amount*=z.doomOfficer&&(src==='tower'||by?.ammunition==='focused')?1.3:1.12;if(!pierce)amount+=z.armor*(z.hexOfficerPower||.5);}
  if(src==='tower'&&z.iceTowerUntil>G.time)amount*=1.25;
  old.hurt(z,amount,src,pierce,by);
  if(z.alive&&by?.specialisation==='frost')chill(z,by);
 };
 updateUnit=function(u,dt){
  if(u.stagT>0)return old.update(u,dt);
  if(!u.dead&&u.rushLeft>0){
   const step=Math.min(dt,u.rushLeft),n=Math.max(1,Math.ceil(Math.hypot(u.rushVX,u.rushVY)*step/8)),x=u.x,y=u.y;
   for(let k=0;k<n;k++)tryMove(u,u.rushVX*step/n,u.rushVY*step/n);
   u.rushLeft=Math.max(0,u.rushLeft-step);u.vx=u.rushVX;u.vy=u.rushVY;u.cd-=dt;u.roleCd=Math.max(0,(u.roleCd||0)-dt);
   if(!u.rushLeft||dist(u.x,u.y,x,y)<1){u.rushLeft=0;u.vx=u.vy=0;impact(u);}return;
  }return old.update(u,dt);
 };
 updateZombie=function(z,dt){
  z.airLeft=Math.max(0,(z.airLeft||0)-dt);
  if(z.iceUntil<=G.time){z.iceStacks=0;z.iceTowerUntil=0;}
  if(z.alive&&(Math.hypot(z.knockVX||0,z.knockVY||0)>12||z.frozenUntil>G.time)){
   if(z.mad){z.hp-=z.maxHp*(z.madR>=3?.025:.035)*dt;if(z.hp<=0){killZ(z,'madness');return;}}
   z.flash=Math.max(0,z.flash-dt);z.cd-=dt;
   if(z.slowT>0)z.slowT=Math.max(0,z.slowT-dt);
   const step=Math.min(dt,.1),vx=z.knockVX||0,vy=z.knockVY||0,n=Math.max(1,Math.ceil(Math.hypot(vx,vy)*step/8));
   const x=z.x,y=z.y;
   for(let k=0;k<n;k++)tryMove(z,vx*step/n,vy*step/n);
   if(Math.abs(z.x-x)<Math.abs(vx*step)*.25)z.knockVX=0;else z.knockVX=vx*Math.exp(-6*dt);
   if(Math.abs(z.y-y)<Math.abs(vy*step)*.25)z.knockVY=0;else z.knockVY=vy*Math.exp(-6*dt);
   let contacts=0;if(Math.hypot(vx,vy)>140)hashQuery(zh,z.x,z.y,z.r+30,o=>{
    if(contacts>=2||o===z||!o.alive||o.siegeStructure||o.knockStamp===G.time||dist(z.x,z.y,o.x,o.y)>z.r+o.r+2)return;
    o.knockStamp=G.time;contacts++;const transfer=Math.hypot(vx,vy)*.28;push(o,vx,vy,transfer,null);
   });
   z.vx=z.vy=0;return;
  }
  z.knockVX=z.knockVY=0;return old.zombie(z,dt);
 };
 function profileFor(wave,seed=0){if(wave<4)return 'balanced';if(wave===20)return 'fast';let key=keys[(wave-4+Math.abs(seed)%5)%5];if((key==='armour'&&wave<5)||(key==='ranged'&&wave<7))key='swarm';return key;}
 function applyProfile(z,key){
  if(z.tacticsProfile||z.boss||z.elite||z.siegeStructure||z.siegeGeneral)return;z.tacticsProfile=key;
  if(key==='armour'){z.maxHp*=1.25;z.hp*=1.25;z.armor+=10;z.spd*=.9;}
  if(key==='swarm'){z.maxHp*=.7;z.hp*=.7;}
  if(key==='ranged'){z.maxHp*=.85;z.hp*=.85;}
  if(key==='fast'){z.maxHp*=.85;z.hp*=.85;z.spd*=1.08;}
 }
 function prepareCamp(c){
  c.tacticsProfile||=c.id==='well:0'?'balanced':keys[((c.well??c.landmark??0)+(G.siege?.mission||0))%5];
  if(c.tacticsPrepared)return;c.tacticsPrepared=true;
  c.pending.forEach((p,i)=>{if(i%4!==3)p.type=aspects[c.tacticsProfile].type;});
 }
 function sortieProfile(s){const key=keys[((s.raidSerial||0)+s.mission)%5];s.raidSerial=(s.raidSerial||0)+1;s.lastAspect=key;return {key,...aspects[key]};}
 buildWave=function(wave,options){
  const p=old.wave(wave,options),key=profileFor(wave,options?.seed||0);p.tacticsProfile=key;
  if(wave<4)return p;
  const ordinary=p.spawns.filter(s=>!s.boss&&s.type!=='leviathan'),special=p.spawns.filter(s=>s.boss||s.type==='leviathan');
  if(wave!==20){
   const wanted=Math.max(1,Math.round(ordinary.length*aspects[key].scale)),result=[];
   for(let i=0;i<wanted;i++){
    const source=ordinary[Math.floor(i*ordinary.length/wanted)];if(!source)break;
    const s={...source,t:source.t+(i>=ordinary.length?.04:0)};
    if(i%4!==3&&key!=='balanced')s.type=aspects[key].type;
    if(ZOMBIES[s.type]?.unlock>wave)s.type=wave>=3?'runner':'shambler';
    s.tacticsProfile=key;result.push(s);
   }p.spawns=[...special,...result].sort((a,b)=>a.t-b.t);
  }else for(const s of ordinary)s.tacticsProfile=key;
  p.total=p.spawns.length;const edge=p.spawns.filter(s=>s.sector!=='GRAVE');for(const w of p.warnings){w.count=edge.filter(s=>s.sector===w.sector).length;w.intensity=w.count/Math.max(1,edge.length);}return p;
 };
 function iceArt(z){
  const frozen=z.frozenUntil>G.time,stacks=z.iceUntil>G.time?Math.max(1,z.iceStacks||0):0;if(!frozen&&!stacks)return;
  const r=Math.min(40,Math.ceil(z.r/4)*4),h=Math.max(25,Math.min(85,zTop(z))),key=r+':'+Math.round(h/10)+':'+(frozen?4:stacks);
  let entry=ice.get(key);if(!entry){
   const c=mkCanvas(128,128),g=c.getContext('2d');g.translate(64,112);const n=frozen?9:stacks*2;
   for(let k=0;k<n;k++){
    const x=Math.sin(k*2.4)*r*.8,y=-h*(.2+(k%4)*.17),size=frozen?12:7+stacks;
    g.fillStyle=frozen?'#9fdbf1b8':'#98dbedb0';g.strokeStyle='#d6f8ffdf';g.lineWidth=1;
    g.beginPath();g.moveTo(x-size*.5,y+size*.3);g.lineTo(x-size*.35,y-size);g.lineTo(x+size*.25,y-size*1.3);g.lineTo(x+size*.55,y+size*.4);g.closePath();g.fill();g.stroke();
   }entry=c;ice.set(key,c);
  }ctx.drawImage(entry,z.x-64,z.y-112);
 }
 drawZombie=function(z,t){
  const flight=z.airDuration>0&&z.airLeft>0?Math.sin(Math.PI*(1-z.airLeft/z.airDuration))*(z.airHeight||0):0;
  if(flight){ctx.save();ctx.fillStyle='#1116';ctx.beginPath();ctx.ellipse(z.x,z.y+3,z.r*.9,z.r*.35,0,0,7);ctx.fill();ctx.translate(0,-flight);}
  old.drawZ(z,t);iceArt(z);
  if(z.hexOfficerUntil>G.time){ctx.strokeStyle='#d7a3f0';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(z.x-7,z.y-zTop(z)-5);ctx.lineTo(z.x,z.y-zTop(z)-12);ctx.lineTo(z.x+7,z.y-zTop(z)-5);ctx.lineTo(z.x,z.y-zTop(z)+2);ctx.closePath();ctx.stroke();}
  if(flight)ctx.restore();
 };
 function drawUniform(u,part='all'){
  if(!eligible(u)||(window.OFFICER_ART_API&&OFFICER_ART_API.covers(u)))return;const tier=u.rank>=15?2:1,color=roles[u.specialisation]?.color||(u.utype==='mage'?'#b79ad4':'#a6b7c7'),top=old.top(u),y=u.y-(typeof wallLift==='function'?wallLift(u):0);
  const key=u.utype+':'+tier+':'+color;let entry=art.get(key);
  if(!entry){
   const back=mkCanvas(48,64),front=mkCanvas(48,64),b=back.getContext('2d'),f=front.getContext('2d');
   b.fillStyle=tier===2?'#713b59':'#344a69';b.strokeStyle=color;b.lineWidth=1.5;
   b.beginPath();b.moveTo(16,22);b.lineTo(9,52);b.lineTo(23,47);b.lineTo(36,53);b.lineTo(32,22);b.closePath();b.fill();b.stroke();
   f.fillStyle=u.utype==='warrior'?'#889aa8':'#4c476e';f.strokeStyle=color;f.lineWidth=2;
   f.beginPath();f.moveTo(15,26);f.lineTo(33,26);f.lineTo(30,42);f.lineTo(18,42);f.closePath();f.fill();f.stroke();
   if(u.utype==='warrior'){f.fillStyle='#b9c8cd';f.beginPath();f.moveTo(15,17);f.lineTo(17,6);f.lineTo(31,6);f.lineTo(33,17);f.lineTo(28,15);f.lineTo(28,10);f.lineTo(20,10);f.lineTo(20,15);f.closePath();f.fill();}
   else{f.fillStyle='#655a91';f.beginPath();f.moveTo(13,17);f.lineTo(23,2);f.lineTo(34,17);f.closePath();f.fill();f.stroke();}
   if(tier===2){f.fillStyle='#ddc58a';for(const x of [11,31])f.fillRect(x,24,7,6);f.beginPath();f.moveTo(21,5);f.lineTo(24,0);f.lineTo(27,5);f.closePath();f.fill();f.fillStyle=color;f.fillRect(22,29,4,9);}
   entry={back,front};art.set(key,entry);
  }
  const s=Math.max(.45,Math.min(.8,top/64)),x=u.x-24*s,py=y-55*s;
  if(part!=='front')ctx.drawImage(entry.back,x,py,48*s,64*s);
  if(part!=='back')ctx.drawImage(entry.front,x,py,48*s,64*s);
 }
 drawMinion=function(u,t){if(u.host||!eligible(u))return old.draw(u,t);if(u.rise>0)return old.draw(u,t);drawUniform(u,'back');old.draw(u,t);drawUniform(u,'front');if(u.pinned){ctx.font='bold 10px Georgia';ctx.textAlign='center';ctx.fillStyle=roles[u.specialisation]?.color||'#d8c69c';ctx.fillText(u.officerName||'',u.x,u.y-uTop(u)-40-(typeof wallLift==='function'?wallLift(u):0));}};
 uTop=function(u){return old.top(u)+(eligible(u)?(u.rank>=15?7:3):0);};
 const button=document.createElement('button');button.id='officerButton';button.className='btn';$('top').appendChild(button);
 const panel=document.createElement('section');panel.id='officerRoster';panel.className='panel';panel.style.cssText='display:none;position:absolute;right:8px;top:85px;width:365px;max-height:65vh;overflow:auto;z-index:24;padding:12px;font:12px/1.5 Georgia;color:#d8ceb8';document.body.appendChild(panel);
 const intel=document.createElement('div');intel.id='tacticsIntel';intel.className='panel';intel.style.cssText='position:absolute;right:8px;top:85px;max-width:310px;padding:7px;pointer-events:none;font:12px/1.4 Georgia;color:#dbc8a7;display:none;z-index:11';document.body.appendChild(intel);
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 function refresh(){
  const panelTop=Math.max(85,$('top').getBoundingClientRect().bottom+8,($('cmdIntel')?.getBoundingClientRect().bottom||0)+8);panel.style.top=intel.style.top=panelTop+'px';
  identify();const officers=units.filter(eligible).sort((a,b)=>(!!b.pinned)-(!!a.pinned)||(b.rank-a.rank));
  const pending=officers.filter(u=>!u.specialisation||u.rank>=15&&!u.colonelTraining).length;button.textContent='Officers'+(pending?' · '+pending:'');
  const key=ACT2?G.siege?.lastAspect||'balanced':(G.counting?G.plan?.tacticsProfile||profileFor(G.wave+1,G.seed):G.curPlan?.tacticsProfile||profileFor(G.wave,G.seed));
  const profile=aspects[key]||aspects.balanced;selectedProfile=key;
  intel.style.display=G.mode==='play'&&panel.style.display==='none'?'block':'none';
  intel.textContent=(ACT2?'Enemy doctrine: ':G.counting?'Next wave: ':'Current wave: ')+profile.name+' — '+profile.hint;
  if(panel.style.display==='none'||panel.contains(document.activeElement)&&document.activeElement.tagName==='INPUT')return;
  panel.innerHTML='<button class="btn" id="officerClose" style="float:right">Close</button><b>Officer roster</b><div>Choose a role at 2LT and advanced training at COL. Rank labels stay unchanged. Retraining near your base/workshop costs 200g + 5 souls.</div>'+officers.map(u=>{
   const role=roles[u.specialisation],choices=Object.entries(roles).filter(([,r])=>r.type===u.utype);
   return `<div style="border-top:1px solid #68543d;padding:8px 0"><input data-name="${u.tacticsId}" value="${esc(u.officerName)}" maxlength="24" style="width:135px;background:#211a2b;color:#e0d6bf"><button class="btn" data-focus="${u.tacticsId}">Find</button><button class="btn" data-pin="${u.tacticsId}">${u.pinned?'★':'☆'}</button><div>${RANKS[u.rank][0]} · ${role?.name||'Choose officer training'}</div>${!role?choices.map(([key,r])=>`<button class="btn" data-role="${key}" data-unit="${u.tacticsId}" title="${esc(r.text)}">${r.name}</button><div style="font-size:11px">${r.text}</div>`).join(''):`<small>${role.text}</small><button class="btn" data-retrain="${u.tacticsId}">Retrain</button>`}${role&&u.rank>=15&&!u.colonelTraining?Object.entries(role.choices).map(([key,text])=>`<button class="btn" data-colonel="${key}" data-unit="${u.tacticsId}" style="display:block;margin-top:4px">${text}</button>`).join(''):u.colonelTraining?'<div>COL training: '+esc(u.colonelTraining)+'</div>':''}</div>`;
  }).join('')+(officers.length?'':'<p>Skeletons and mages become eligible at 2LT. Barracks troops and temporary summons do not gain ranks.</p>')+units.filter(u=>!u.dead&&u.engine).map((u,i)=>{u.tacticsId||=++G.tacticsSeq;return `<div style="border-top:1px solid #68543d;padding:8px 0"><b>${MINIONS[u.utype].name} ${i+1}</b>${u.ammunition?'<div>Ammunition: '+u.ammunition+'</div>':`<div>Fit this machine for 200g + 5 souls:</div><button class="btn" data-ammo="focused" data-unit="${u.tacticsId}" title="30% more direct damage, no splash; 15% slower firing">Focused shot</button><button class="btn" data-ammo="explosive" data-unit="${u.tacticsId}" title="75px splash, 20% less direct damage; 15% slower firing">Explosive shot</button>`}</div>`;}).join('');
  const find=id=>units.find(u=>eligible(u)&&u.tacticsId===Number(id));
  $('officerClose').onclick=()=>{panel.style.display='none';refresh();};
  panel.querySelectorAll('[data-role]').forEach(b=>b.onclick=()=>choose(find(b.dataset.unit),b.dataset.role));
  panel.querySelectorAll('[data-colonel]').forEach(b=>b.onclick=()=>colonel(find(b.dataset.unit),b.dataset.colonel));
  panel.querySelectorAll('[data-retrain]').forEach(b=>b.onclick=()=>retrain(find(b.dataset.retrain)));
  panel.querySelectorAll('[data-focus]').forEach(b=>b.onclick=()=>{const u=find(b.dataset.focus);if(u){setSel([u]);centerOn(u.x,u.y);}});
  panel.querySelectorAll('[data-pin]').forEach(b=>b.onclick=()=>{const u=find(b.dataset.pin);if(u){u.pinned=!u.pinned;refresh();}});
  panel.querySelectorAll('[data-name]').forEach(b=>b.onchange=()=>{const u=find(b.dataset.name);if(u)u.officerName=b.value.trim().slice(0,24)||u.officerName;});
  panel.querySelectorAll('[data-ammo]').forEach(b=>b.onclick=()=>chooseAmmo(units.find(u=>u.tacticsId===Number(b.dataset.unit)),b.dataset.ammo));
 }
 button.onclick=()=>{panel.style.display=panel.style.display==='none'?'block':'none';refresh();};
 updateHUD=function(...args){old.hud(...args);uiClock--;if(uiClock<=0){uiClock=15;refresh();}};
 function initialise(){debris.length=0;if(!ACT2){for(const u of units)strengthenAct1(u);if(G.hero)recalcHero();}identify();for(const c of G.siege?.encampments||[])prepareCamp(c);refresh();}
 startGame=function(...args){const r=old.start(...args);initialise();return r;};
 loadGameData=function(...args){const r=old.load(...args);initialise();return r;};
 Object.assign(window.__game,{minionCap,spawnMinion});
 window.__game.officerTactics={roles,aspects,eligible,choose,colonel,retrain,chooseAmmo,push,chill,impact,profileFor,applyProfile,prepareCamp,sortieProfile,drawUniform,refresh,initialise,drawIce:iceArt,get debrisCount(){return debris.length;},get currentProfile(){return selectedProfile;}};
 initialise();
})();
