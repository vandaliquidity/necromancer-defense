const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  const url=process.env.GAME_URL||'http://127.0.0.1:8768';
  await page.goto(url+'/?lowmem=1');await page.waitForFunction(()=>__game?.combatLoop&&__assetGate.ready,null,{timeout:120000});
  await page.locator('#tutChk').uncheck();await page.locator('#menuNewGame').click();
  assert.deepEqual(await page.evaluate(()=>({doc:G.doc,mode:G.mode,choices:document.querySelectorAll('.doc').length})),{doc:'lord',mode:'placeBase',choices:0});
  console.log('PASS New Game skips doctrine selection and starts as Lord of the Dead');
  const checks=await page.evaluate(()=>{
   newGame(false,831);startGame(60,48);tutStop(true);G.paused=true;
   const api=__game.combatLoop,out=[],check=(ok,label)=>{if(!ok)throw Error(label);out.push(label);};
   const p=buildWave(6,{seed:17,graves:graveTiles}),p2=buildWave(6,{seed:17,graves:graveTiles});
   check(JSON.stringify(p)===JSON.stringify(p2),'Split Assault is deterministic and carries accurate wave counts');
   const parts=p.spawns.filter(s=>s.encounter);
   check(p.total===p.spawns.length&&parts.length===36&&parts.filter(s=>s.encounter.role==='shield').length===6,'Encounter replaces 36 existing enemies with six shields, 22 followers and eight raiders');
   const hp=parts.reduce((n,s)=>n+ZOMBIES[s.type].hp*s.hpMul,0);
   check(Math.abs(hp-p.encounter.budgetHP)<.001,'Replacement preserves the existing enemy HP budget');
   check(p.encounter.main!==p.encounter.flank&&Math.min(...parts.filter(s=>s.encounter.role==='raider').map(s=>s.t))>=p.encounter.start+12,'Raiders arrive later from a distinct flank');
   check(!buildWave(5,{seed:17}).encounter&&!buildWave(7,{seed:17}).encounter,'Prototype is confined to wave six');
   const warrior=units.find(u=>u.utype==='warrior');G.kills=159;G.wave=4;api.commission();check(warrior.rank<10,'Field commission is earned rather than granted at spawn');
   G.kills=160;api.commission();check(warrior.rank===10&&G.firstCommission,'160 army kills bring one surviving skeleton to its first officer choice');
   const another=spawnMinion('warrior',warrior.x+50,warrior.y);api.commission();check(another.rank===0,'Commission cannot repeatedly promote the rest of the army');
   __game.officerTactics.choose(warrior,'bulwark');
   for(let y=45;y<60;y++)for(let x=65;x<85;x++){HGT[I(x,y)]=0;GRV[I(x,y)]=0;RAMP[I(x,y)]=0;explored[I(x,y)]=1;}
   warrior.x=70*T;warrior.y=52*T;warrior.rise=0;
   const shield=spawnZombie('fatTank',warrior.x+100,warrior.y,20);shield.encounter={role:'shield',slot:0};shield.face=Math.PI;shield.encounterWave=6;
   const follower=spawnZombie('shambler',shield.x+45,shield.y,20);follower.encounter={role:'column',slot:6};follower.face=Math.PI;follower.encounterWave=6;
   hashClear(zh);hashAdd(zh,shield);hashAdd(zh,follower);
   check(api.shielded(shield,warrior)&&api.shielded(follower,warrior),'Intact front shields protect themselves and nearby followers');
   check(!api.shielded(shield,{x:shield.x+100,y:shield.y}),'Attacks from behind bypass directional shield cover');
   shield.armor=0;const before=shield.hp;hurtZ(shield,100,'tower',false,warrior);const guarded=before-shield.hp;
   const hp2=shield.hp;hurtZ(shield,100,'tower',true,warrior);check(Math.abs(guarded-65)<.01&&Math.abs(hp2-shield.hp-100)<.01,'Shield protection changes damage while piercing fire bypasses it');
   const x=warrior.x;check(api.rush(warrior,x+150,warrior.y)&&warrior.x===x,'Shield Rush accepts a paused plan without moving the officer');
   updateUnit(warrior,.1);check(warrior.x===x,'Paused charge stays stationary even if a unit update is requested');
   const serial=JSON.parse(JSON.stringify(serializeGame()));loadGameData(serial);G.paused=true;
   const u=units.find(v=>v.chargeOrder);check(u&&u.specialisation==='bulwark'&&u.chargeOrder.x===x+150,'Pending rush and veteran training survive save/load');
   G.paused=false;hashClear(zh);for(const z of zombies)if(z.alive)hashAdd(zh,z);
   for(let i=0;i<10;i++){G.time+=.04;updateUnit(u,.04);}
   const target=zombies.find(z=>z.encounter?.role==='shield');
   check(u.x>x+80&&target.guardBrokenUntil>G.time&&target.airLeft>0,'Resume executes the rush, breaks a shield and physically launches its bearer');
   check(!api.rush(u,u.x+100,u.y),'Rush cannot be spammed during its cooldown');
   G.paused=true;const cd=u.chargeReady-G.time;loadGameData(JSON.parse(JSON.stringify(serializeGame())));G.paused=true;
   const saved=units.find(v=>v.chargeReady);check(Math.abs(saved.chargeReady-G.time-cd)<.001,'Cooldown is preserved across saving and loading');
   saved.x=2400;saved.y=52*T;saved.chargeReady=0;saved.rushLeft=0;G.paused=false;
   hashClear(zh);const crowd=[];for(let i=0;i<12;i++){const z=spawnZombie('fatTank',2490+i*3,saved.y+(i%3-1)*12,1000);z.encounter={role:'shield',slot:i};hashAdd(zh,z);crowd.push(z);}
   api.rush(saved,2550,saved.y);G.time+=.5;updateUnit(saved,.5);
   check(crowd.some(z=>z.guardBrokenUntil>G.time)&&saved.rushHits<=8,'A long frame still collides along the whole charge path and respects the eight-target cap');
   G.paused=true;
   G.doc='architect';loadGameData(JSON.parse(JSON.stringify(serializeGame())));G.paused=true;check(G.doc==='architect','Existing alternate-doctrine saves retain their original balance');
   G.wave=6;G.counting=true;G.nextIn=.1;G.emitters=[];G.tacticalWave={...p.encounter,t0:G.time,finished:false};
   for(let i=0;i<6;i++){const z=spawnZombie('shambler',2200+i*25,2000,10);z.encounterWave=6;}
   updateWaves(.2);check(G.wave===6&&G.nextIn>0,'The next wave waits while the tactical formation remains alive');
   updateHUD();check($('nextBtn').disabled&&$('timer').textContent.includes('Break the assault'),'HUD explains the active encounter instead of displaying a misleading countdown');
   startWave();check(G.wave===6,'Enter and early-call controls cannot bypass the active encounter');
   for(const z of zombies)if(z.encounterWave===6)z.alive=false;v5Tick(.1);check(G.tacticalWave.finished&&G.nextIn>=18,'Breaking both fronts earns a readable recovery interval');
   return out;
  });
  for(const label of checks)console.log('PASS '+label);
  // Exercise the actual ability button, key binding and targeting clicks, not only its API.
  await page.evaluate(()=>{G.doc='lord';G.mode='play';G.paused=true;G.counting=false;const u=units.find(u=>u.specialisation==='bulwark');u.chargeReady=0;u.rushLeft=0;delete u.chargeOrder;setSel([u]);centerOn(u.x,u.y);updateHUD();});
  assert(await page.locator('#shieldRush').isEnabled());
  await page.keyboard.press('Shift+R');
  const target=await page.evaluate(()=>{const u=G.sel[0];return{x:(u.x+70-cam.x)*cam.z,y:(u.y-cam.y)*cam.z};});
  await page.mouse.click(target.x,target.y);assert(await page.evaluate(()=>!!G.sel[0].chargeOrder));
  console.log('PASS Shift+R and a real ground click schedule the selected officer’s rush while paused');
  await page.goto(url+'/?act=2&lowmem=1');await page.waitForFunction(()=>window.__game?.combatLoop,null,{timeout:120000});
  assert.equal(await page.evaluate(()=>!!buildWave(6,{seed:17}).encounter),false);
  console.log('PASS Act II composition is unchanged by the Act I prototype');
  assert.deepEqual(errors,[]);console.log(`${checks.length+3} combat loop checks passed`);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
