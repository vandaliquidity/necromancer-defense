const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto('http://127.0.0.1:8768/?act=2');await page.waitForFunction(()=>__game?.siege);
  const checks=await page.evaluate(()=>{
   const out=[],check=(ok,label)=>{if(!ok)throw Error(label);out.push(label);},api=__game.siege;
   const fresh=()=>{newGame(false,9137);chooseDoctrine('commander');startGame(20,65);G.paused=true;};fresh();
   check(units.filter(u=>u.utype==='rboss').length===1&&units.filter(u=>(u.rank||0)>=13).length>=8,'Standalone start includes a revived boss and eight officers');
   const well=G.wells[1],mad=[];hashClear(zh);
   for(let k=0;k<10;k++){const z=spawnZombie('shambler',well.x+(k%3)*8,well.y+Math.floor(k/3)*8);z.siegeSoldier=true;z.homeX=well.x;z.homeY=well.y;mad.push(z);hashAdd(zh,z);}
   EXEC.madness(G.hero,well.x,well.y,3);check(mad.every(z=>z.mad),'Real Madness curse affects ten camp guards');
   const save=JSON.parse(JSON.stringify(serializeGame()));loadGameData(save);G.paused=true;
   hashClear(zh);for(const z of zombies)if(z.alive)hashAdd(zh,z);
   const restored=zombies.filter(z=>z.mad);for(let t=0;t<42;t++)for(const z of restored)if(z.alive)updateZombie(z,1);
   check(restored.every(z=>!z.alive),'Maddened guards burn out after save/load in Act II');
   reveal(well.x,well.y,200);check(canPlace('harvester',well.tx,well.ty),'Madness victims no longer block the well permanently');
   const gate=G.siege.gate;hashClear(zh);hashAdd(zh,gate);EXEC.madness(G.hero,gate.x,gate.y,3);
   check(!gate.mad&&!gate.hidden&&gate.stunT>0,'Fortress structures are dazed rather than made invisible by Madness');
   gate.mad=1;gate.hidden=true;loadGameData(JSON.parse(JSON.stringify(serializeGame())));G.paused=true;
   check(!G.siege.gate.mad&&!G.siege.gate.hidden,'Loading repairs already corrupted fortress Madness flags');
   fresh();const g=units.find(api.general);G.gold=100000;G.souls=100000;g.raiseClock=0;
   const generals=[g];for(let k=0;k<11;k++){const u=spawnMinion('warrior',g.x+k*3,g.y);u.rank=16;u.xp=0;generals.push(u);}
   const gold=G.gold,souls=G.souls;
   for(let t=0;t<60;t+=.25){G.time=t;for(const u of generals)updateUnit(u,.25);}
   const raised=units.filter(u=>u.source==='general').length;
   check(raised<=40&&raised>=20,'Twelve generals raise at most forty replacements per minute');
   check(G.gold<gold&&G.souls<souls&&generals.every(u=>units.filter(v=>v.commander===u).length<=api.LIMITS.detachment),'General recruiting consumes gold and souls and retains the six-unit detachment cap');
   fresh();const w=G.siege.gate,army=units.find(u=>u.utype==='mage'),engine=api.spawnEngine('siegeTower',w.x-180,w.y);
   let hp=w.hp;hurtZ(w,1000,'minion',true,army);const ordinary=hp-w.hp;hp=w.hp;hurtZ(w,1000,'minion',true,engine);
   check(w.maxHp===30000&&ordinary===250&&hp-w.hp===1000,'Gate is tougher and resists ordinary troops while siege machines retain damage');
   setSel([]);G.selB=buildings.find(b=>b.type==='workshop');api.refreshUI(true);
   const gold1=G.gold,soul1=G.souls,cost=api.exchangeCost();$('scExchange').click();check(G.gold===gold1-cost&&G.souls===soul1+20&&api.exchangeCost()>cost,'Soulforge button consumes gold and grows more expensive');
   G.gold=100000;G.souls=1000;engine.hp=engine.maxHp*.5;const ratio=engine.hp/engine.maxHp,baseDamage=engine.dmg;
   check(api.workshopAction('upgrade')&&Math.abs(engine.hp/engine.maxHp-ratio)<1e-9&&engine.dmg>baseDamage,'Siege upgrades improve machines without granting a free repair');
   const newEngine=api.spawnEngine('assaultTank',900,2300);check(newEngine.engineLevel===1,'Future machines receive purchased upgrades');
   const carry=act2Carry(),before={gold:G.gold,souls:G.souls};carry.mission=0;carry.completed=[];localStorage.setItem(CARRY_KEY,JSON.stringify(carry));
   newGame(false,9137);G.a2carry=carry;chooseDoctrine(carry.doc);startGame(20,65);G.paused=true;
   check(!!localStorage.getItem(CARRY_KEY)&&G.gold===before.gold&&G.souls===before.souls,'Starting a campaign retains the Act I backup and all banked resources');
   showOverlay('over');check(!!$('siegeRestartCarry'),'Defeat offers a restart using the protected Act I army');$('ov').style.display='none';
   check(G.siege.engineLevel===1&&G.siege.exchangeUses===1,'Soulforge investments persist between maps');
   const first={gate:[G.siege.gate.x,G.siege.gate.y],heart:[G.siege.heart.x,G.siege.heart.y]};
   killZ(G.siege.general,'hero');killZ(G.siege.heart,'hero');for(const z of zombies)if(z.alive&&!z.siegeStructure&&dist(z.x,z.y,G.siege.standard.x,G.siege.standard.y)<195)z.alive=false;G.hero.x=G.siege.standard.x;G.hero.y=G.siege.standard.y;api.standardTick(8);
   check(G.siege.won&&!localStorage.getItem(CARRY_KEY),'First stronghold victory retires the recovery backup');
   check(JSON.parse(localStorage.getItem(SKEY('auto'))).G.siege.won,'Retiring the carry backup leaves a victorious autosave');
   api.nextStronghold();startGame(20,65);G.paused=true;
   check(G.siege.gate.y!==first.gate[1]&&G.siege.heart.y!==first.heart[1],'Architect fortress objectives occupy different map positions');
   check(zombies.filter(z=>z.alive&&z.siegeStructure).every(z=>{for(let y=z.ty;y<z.ty+z.size;y++)for(let x=z.tx;x<z.tx+z.size;x++)if(bAt[I(x,y)]?.siegeEnemy!==z)return false;return true;}),'Shifted fortress structures retain correct collision footprints');
   api.engageStronghold();G.time=100;G.siege.sortie=0;G.siege.intel=[{type:'base',tx:G.base.tx,ty:G.base.ty,x:G.base.x,y:G.base.y,seen:100}];
   api.enemyThink();check(zombies.some(z=>z.alive&&z.task==='raid'&&z.raidTarget?.tx===G.base.tx),'Architect launches a raid against an observed Necropolis');
   return out;
  });checks.forEach(c=>console.log('PASS '+c));
  await page.goto('http://127.0.0.1:8768/?lowmem=1');await page.waitForFunction(()=>__game?.siege);
  const act1=await page.evaluate(()=>{
   newGame(false,831);chooseDoctrine('commander');startGame(60,48);G.paused=true;
   const out=[],check=(ok,label)=>{if(!ok)throw Error(label);out.push(label);};
   check(TSTEPS.length===8&&TSTEPS.at(-1).last,'Act I onboarding has eight essential steps with the existing skip option');
   check(minionCap()<=28,'Act I retains its smaller personal army cap');
   const tactics=__game.officerTactics;
   const plans=Array.from({length:5},(_,k)=>buildWave(k+7,{seed:17,graves:graveTiles}));
   check(new Set(plans.map(p=>p.tacticsProfile)).size===5&&plans.every(p=>p.tacticsProfile==='balanced'||p.spawns.filter(s=>!s.boss&&s.type!=='leviathan').filter(s=>s.type===tactics.aspects[p.tacticsProfile].type).length/p.spawns.filter(s=>!s.boss&&s.type!=='leviathan').length>=.73),'Real Act I waves rotate through five doctrines with a dominant enemy type');
   check(G.wellEconomy===2&&G.wells.every(w=>w.max>2000),'Act I wells have extended reserves');
   G.wells[0].max=1000;G.wells[0].amt=0;G.wellEconomy=1;
   loadGameData(JSON.parse(JSON.stringify(serializeGame())));G.paused=true;
   check(G.wells[0].max===2500&&G.wells[0].amt===1500,'Older depleted Act I wells receive the extra reserve once');
   loadGameData(JSON.parse(JSON.stringify(serializeGame())));G.paused=true;check(G.wells[0].amt===1500,'Reloading cannot repeatedly refill wells');
   const p=buildWave(23,{seed:1337,graves:graveTiles});check(p.total===p.spawns.length&&p.total<900&&p.spawns.every(s=>s.hpMul>0),'Late Act I waves retain deterministic plans with fewer ordinary enemies');
   G.wave=23;G.emitters=[];G.counting=false;zombies=Array.from({length:100},()=>({alive:true,elite:false}));updateWaves(.1);
   check(!G.counting,'Act I waits for the remaining horde before scheduling another automatic wave');
   return out;
  });act1.forEach(c=>console.log('PASS '+c));assert.deepEqual(errors,[]);console.log(checks.length+act1.length+' launch checks passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
