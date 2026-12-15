const assert=require('node:assert/strict'),{chromium}=require('playwright');
(async()=>{
 const b=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const p=await b.newPage({viewport:{width:1280,height:900}}),errors=[];p.on('pageerror',e=>errors.push(String(e)));
  await p.goto((process.env.GAME_URL||'http://127.0.0.1:8768')+'/?baked=1&lowmem=0');
  await p.waitForFunction(()=>window.__game?.levMotion&&__assetGate.ready,null,{timeout:180000});
  await p.evaluate(()=>{
   newGame(false,4242);startGame(60,48);tutStop(true);G.paused=true;G.counting=true;G.nextIn=99999;G.emitters=[];
   zombies=[];lairs=[];G.hero.level=20;recalcHero();G.hero.mana=G.hero.st.maxMana;G.hero.x=2400;G.hero.y=1920;
   for(let y=55;y<80;y++)for(let x=30;x<145;x++){HGT[I(x,y)]=0;GRV[I(x,y)]=0;RAMP[I(x,y)]=0;explored[I(x,y)]=1;VIS[I(x,y)]=1;}
   window.whale=spawnZombie('leviathan',2600,1920);whale.rise=0;whale.face=1.2;G.hero.x=2500;updateVision();centerOn(whale.x,whale.y);render();drawZombie(whale,G.time);
  });
  await p.waitForFunction(()=>{drawZombie(whale,G.time);__assetGate.tick();return __assetGate.ready&&__baked2.IMG['leviathan_0.webp'];},null,{timeout:120000});
  const before=await p.evaluate(()=>{
   drawZombie(whale,G.time);const enemy={name:__baked2.lastBoss,owner:__baked2.lastBossOwner,file:__baked2.lastBossFile};
   hurtZ(whale,1e6,'hero',true,G.hero);castRevive(G.hero);window.risen=units.find(u=>u.utype==='rboss');
   if(!risen)throw Error('Normal boss revival failed');drawRBoss(risen,G.time);return{enemy,face:risen.face};
  });
  await p.waitForFunction(()=>__assetGate.ready,null,{timeout:120000});
  const render=await p.evaluate(()=>{const hp=risen.hp;drawRBoss(risen,G.time);updateRBList();return{name:__baked2.lastBoss,owner:__baked2.lastBossOwner,file:__baked2.lastBossFile,draws:__baked2.risenDraws,portrait:rbEl.querySelector('canvas')?.dataset.bakedBoss,hp:hp===risen.hp};});
  assert.deepEqual(before.enemy,{name:'leviathan',owner:'enemy',file:'leviathan_0.webp'});
  assert.equal(render.name,'leviathan');assert.equal(render.owner,'revived');assert(render.file===before.enemy.file||render.file==='leviathan_risen_0.webp',render.file);/* v5.8.15: the baked risen sheet of the same stage once it has loaded */assert(render.draws>0&&render.hp);assert.equal(render.portrait,'leviathan');assert.equal(before.face,1.2);
  console.log('PASS Normal revive preserves facing and uses the identical detailed whale sheet, not the legacy tinted sprite');
  const checks=await p.evaluate(()=>{
   const a=__game.levMotion,out=[],check=(ok,label)=>{if(!ok)throw Error(label);out.push(label);};
   risen.rise=0;const inherited=risen.face;uMove(risen,risen.x-200,risen.y-200,.05);
   check(Math.abs(Math.atan2(Math.sin(risen.face-inherited),Math.cos(risen.face-inherited)))<=1.25*.05+.001,'The first order after resurrection turns gradually from the corpse facing');
   risen.x=2250;risen.y=2000;risen.face=0;delete risen._levMotion;risen.speed=55;
   const start=risen.x;uMove(risen,2600,2000,.05);const first=risen.x-start;
   for(let i=0;i<30;i++){G.time+=.05;uMove(risen,2600,2000,.05);}
   check(first>0&&first<55*.05*.5&&risen.x>start+40,'Heavy bodies accelerate instead of instantly sliding at full speed');
   const heading=risen.face;uMove(risen,risen.x,risen.y-300,.05);
   check(Math.abs(Math.atan2(Math.sin(risen.face-heading),Math.cos(risen.face-heading)))<=1.25*.05+.001,'Turns obey a bounded angular speed');
   check(a.trailCount>0&&a.pose(risen).phase>0,'Travel drives the articulated walk cycle and persistent belly/fin ground marks');
   const n=a.trailCount,phase=a.pose(risen).phase;for(let i=0;i<20;i++){drawRBoss(risen,G.time);drawDecals52(G.time);}
   check(a.trailCount===n&&a.pose(risen).phase===phase,'Paused rendering creates no trails or movement animation');
   const save=JSON.parse(JSON.stringify(serializeGame()));loadGameData(save);G.paused=true;
   window.risen=units.find(u=>u.utype==='rboss');check(a.trailCount===n&&Math.abs(a.pose(risen).phase-phase)<.001,'Motion phase and the bounded trail data survive save/load');
   const z=spawnZombie('leviathan',2500,2100);z.rise=0;z.spd=50;z.face=0;const wall=placeBuilding('wall',80,65,true);wall.built=1;
   for(let i=0;i<140;i++){G.time+=.05;zMove(z,wall.x+100,z.y,.05);}
   check(z.x<wall.tx*T&&!bAt[tileAt(z.x,z.y)],'Inertia uses substeps and cannot carry the creature through a wall');
   G.fxLow=true;risen.x=1200;risen.y=2200;risen.face=0;delete risen._levMotion;
   for(let i=0;i<2400;i++){G.time+=.05;uMove(risen,i<1200?4300:1200,2200,.05);}
   check(a.trailCount<=128,'Low quality bounds persistent contact marks to 128');
   G.levTrails.forEach(m=>m.t=G.time-a.TTL-1);zombies=[];units=units.filter(u=>u.utype==='hero');G.paused=false;update(.05);
   check(a.trailCount===0,'Old marks expire instead of accumulating forever');
   // Isolate physical body contact from spell damage, using an ordinary Move order.
   const u=spawnMinion('rboss',2000,2100);Object.assign(u,{srcType:'leviathan',r:45.7,speed:55,rise:0,face:0,cd:9999,gT:9999,abT:9999,k56:{slam:9999,cleave:9999,roar:9999,nova:9999},order:{type:'move',x:2400,y:2100}});
   const crowd=[];for(let i=0;i<6;i++){const z=spawnZombie('shambler',2130+i*12,2100+(i%2?12:-12),1000);z.spd=0;z.cd=z.think=9999;crowd.push({z,x:z.x,y:z.y});}
   G.hero.x=1500;G.hero.y=1800;G.hero.cd=9999;G.hero.order={type:'hold'};for(const b of buildings)b.cd=9999;
   const pushes=__bossPush.pushed;for(let i=0;i<70;i++)update(.04);
   check(__bossPush.pushed>pushes&&crowd.some(c=>Math.hypot(c.z.x-c.x,c.z.y-c.y)>20),'Risen Leviathans physically displace the hostile horde with their long body');
   check(crowd.every(c=>!bAt[tileAt(c.z.x,c.z.y)]),'Contact displacement keeps enemies out of buildings');
   return out;
  });checks.forEach(c=>console.log('PASS '+c));assert.deepEqual(errors,[]);
  // Check the existing low-memory fallback still loads without demanding large sheets.
  await p.goto((process.env.GAME_URL||'http://127.0.0.1:8768')+'/?lowmem=1');await p.waitForFunction(()=>window.__game?.levMotion,null,{timeout:120000});
  assert.equal(await p.evaluate(()=>__baked2.active()),false);
  console.log('PASS Low-memory mode keeps its existing art fallback');console.log(checks.length+2,'Leviathan checks passed');
 }finally{await b.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
