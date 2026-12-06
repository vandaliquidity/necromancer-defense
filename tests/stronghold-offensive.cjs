const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto('http://127.0.0.1:8768/?act=2&lowmem=1');await page.waitForFunction(()=>window.__game?.campaignMap,null,{timeout:90000});
  const results=await page.evaluate(()=>{
   const api=__game.siege,out=[],check=(ok,label)=>{if(!ok)throw Error(label);out.push(label);};
   function fresh(mission=0){newGame(false,831);chooseDoctrine('commander');if(mission)G.a2carry={mission,doc:'commander',hero:{level:20},army:[],gold:5000,souls:100};startGame(20,65);G.paused=true;$('ov').style.display='none';}
   fresh();const first=G.siege,guards=zombies.filter(z=>z.alive&&z.fortressGuard).length,reserve=first.reserve;
   for(let k=0;k<120;k++){G.time+=1;v5Tick(1);}
   check(!first.engaged&&first.skirmishNumber===0&&first.reserve===reserve&&!zombies.some(z=>z.necroRaid)&&zombies.filter(z=>z.alive&&z.fortressGuard).length===guards,'An untouched fortress keeps only its starting garrison: no reinforcements, supply shipments or attack waves');
   check(first.standard&&zombies.filter(z=>z.alive&&z.standardGuard).length===12&&zombies.filter(z=>z.alive&&z.siegeStructure==='tower').length>=6,'The first flag court has twelve extra bodyguards plus the fortified tower network');
   const f=first.standard;G.hero.x=f.x;G.hero.y=f.y;api.standardTick(9);check(!first.won&&f.progress===0,'The living Butcher prevents claiming his standard');
   killZ(first.general,'hero');api.standardTick(9);check(!first.won&&f.progress===0,'Remaining defenders contest the flag after the Butcher dies');
   for(const z of zombies)if(z.alive&&!z.siegeStructure&&dist(z.x,z.y,f.x,f.y)<195)z.alive=false;
   api.standardTick(3);check(f.progress===3&&!first.won,'A cleared flag must actually be held before victory');
   const data=serializeGame();loadGameData(data);G.paused=true;
   check(G.siege.standard.progress===3&&zombies.filter(z=>z.standardGuard).length<=12,'Capture progress survives loading and does not duplicate the flag garrison');
   G.hero.x=G.siege.standard.x;G.hero.y=G.siege.standard.y;api.standardTick(5);
   check(G.siege.won&&G.siege.standard.captured&&G.siege.heart.alive,'Securing the flag wins the first stronghold without destroying an unrelated throne');
   check(!!document.querySelector('#ov .campaignRoute')&&document.querySelectorAll('#ov [data-mission]').length===6,'Victory displays the six-stronghold campaign road to the Undead King');
   $('siegeReturn').click();const lootX=G.hero.x;issueOrder([G.hero],'move',lootX+80,G.hero.y);update(.1);
   check(G.hero.x>lootX,'Returning after victory allows the hero to move and collect battlefield loot');
   showOverlay('win');$('siegeNext').click();const deploy=$('campaignMarch');check(!!deploy,'The campaign map offers the newly unlocked deployment after victory');deploy.click();
   check(G.mode==='placeBase'&&G.a2carry.mission===1,'The actual campaign-map deployment advances to the Architect');
   fresh();const carrier=api.spawnEngine('assaultTank',G.hero.x+120,G.hero.y),passenger=api.spawnRecruit('warrior',carrier.x+10,carrier.y,'barracks');api.loadPassengers(carrier);
   issueOrder([passenger],'move',carrier.x+200,carrier.y);check(passenger.host===carrier&&!!passenger.pendingPlannedOrder,'Planning a passenger order does not unload it while paused');
   G.paused=false;updateUnit(passenger,.1);check(!passenger.host&&passenger.order.type==='move','A planned passenger command unloads and executes only after Resume');
   fresh();const s=G.siege,b=s.general,p=api.fortressApproach(220),tank=api.spawnEngine('assaultTank',p.x,p.y);
   hashClear(uh);hashAdd(uh,tank);const start=b.x,hp=tank.hp;hurtZ(s.gate,10,'minion',true,tank);
   for(let k=0;k<300;k++){G.time+=.1;updateZombie(b,.1);}
   const side=(b.x-s.gate.x)*p.nx+(b.y-s.gate.y)*p.ny;
   check(s.engaged&&Math.abs(b.x-start)>200&&side>s.gate.size*T/2,'Gate bombardment wakes the Butcher, who opens his own intact gate and pursues the siege line');
   check(tank.hp<hp,'The Butcher closes distance and actually damages a siege machine');killU(tank);
   for(const z of zombies)if(z!==s.crypt&&z!==s.gate)z.alive=false;
   s.skirmishClock=0;api.skirmishTick(.1);const raiders=zombies.filter(z=>z.alive&&z.necroRaid);
   check(raiders.length>=8&&raiders.every(z=>z.raidTarget.tx===G.base.tx)&&s.skirmishNumber===1,'An alerted fortress launches a small dedicated warband at the Necropolis');
   const runner=raiders.find(z=>z.type==='runner');const baseHP=G.base.hp;for(const u of units)u.dead=true;G.hero.respawnT=10000;
   for(let k=0;k<1200&&G.base.hp===baseHP;k++)update(.2);
   check(G.base.hp<baseHP,'A raider traverses the map and attacks the actual Necropolis');
   const before=zombies.length;s.crypt.alive=false;s.skirmishClock=0;api.skirmishTick(100);
   check(zombies.length===before,'Destroying the Raising Crypt stops further Necropolis warbands');
   fresh(1);const second=G.siege;G.hero.x=second.heart.x;G.hero.y=second.heart.y+150;api.enemyThink();
   check(second.engaged,'Entering a fortress raises its alarm even before dealing damage');
   killZ(second.general,'hero');killZ(second.heart,'hero');check(second.won&&!second.standard,'Later strongholds retain their general-and-throne objective');
   for(let mission=2;mission<6;mission++){
    fresh(mission);check(zombies.filter(z=>z.alive&&z.siegeStructure==='tower').length>=6&&zombies.some(z=>z.siegeStructure==='wall')&&zombies.filter(z=>z.fortressGuard).length>=24,`${api.MISSIONS[mission].name} starts with walls, towers and a substantial garrison`);
   }
   return out;
  });results.forEach(x=>console.log('PASS '+x));
  await page.evaluate(()=>{newGame(false,834);chooseDoctrine('commander');startGame(20,65);$('ov').style.display='none';G.paused=false;__game.campaignMap.open();});assert(await page.evaluate(()=>G.paused));await page.keyboard.press('p');assert(await page.evaluate(()=>G.paused));
  await page.locator('#campaignMap [data-mission="5"]').click();assert.match(await page.locator('#campaignMap .campaignDetail').innerText(),/Undead King/);
  assert.equal(await page.locator('#campaignMarch').count(),0);await page.locator('#campaignClose').click();assert.equal(await page.evaluate(()=>G.paused),false);
  await page.evaluate(()=>{G.paused=true;__game.campaignMap.open();});await page.keyboard.press('Escape');assert.equal(await page.evaluate(()=>G.paused),true);
  console.log('PASS Campaign map previews future commanders without unlocking them and restores the prior pause state');
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
