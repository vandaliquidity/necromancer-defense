const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.goto('http://127.0.0.1:8768/?lowmem=1');
  await page.waitForFunction(()=>window.__game?.repairAll,null,{timeout:60000});
  await page.evaluate(()=>{newGame(false,831);chooseDoctrine('commander');startGame(60,48);$('ov').style.display='none';tutStop(true);G.paused=true;G.gold=10000;G.base.hp=G.base.maxHp/2;const b=placeBuilding('wall',68,52,true);b.hp=b.maxHp/2;updateHUD();});
  const before=await page.evaluate(()=>({gold:G.gold,cost:__game.repairAll.quote().cost,baseCost:Math.max(25,.25*(500+tCost('wall'))),targets:__game.repairAll.quote().targets.length,time:G.time}));
  assert.equal(before.targets,2);assert(before.cost>25);
  assert.match(await page.locator('#repairAll').innerText(),new RegExp(before.cost+'g'));
  await page.locator('#repairAll').click();
  const after=await page.evaluate(()=>({gold:G.gold,uses:G.repairAllUses,time:G.time,missing:__game.repairAll.quote().targets.length}));
  assert.equal(after.gold,before.gold-before.cost);assert.equal(after.uses,1);assert.equal(after.missing,0);assert.equal(after.time,before.time);
  assert(await page.locator('#repairAll').isDisabled());
  console.log('PASS Real button displays and charges the exact quote, fully repairs base/walls, and preserves pause');
  const repeat=await page.evaluate(()=>{G.base.hp=G.base.maxHp/2;buildings.find(b=>b.type==='wall').hp=buildings.find(b=>b.type==='wall').maxHp/2;return __game.repairAll.quote().cost;});
  assert.equal(repeat,Math.ceil(before.baseCost*1.05));assert(repeat>before.cost);
  const poor=await page.evaluate(()=>{G.gold=0;updateHUD();const hp=G.base.hp,uses=G.repairAllUses;return{ok:__game.repairAll.repair(),hpUnchanged:G.base.hp===hp,usesUnchanged:G.repairAllUses===uses,gold:G.gold};});
  assert.deepEqual(poor,{ok:false,hpUnchanged:true,usesUnchanged:true,gold:0});assert(await page.locator('#repairAll').isDisabled());
  console.log('PASS Repeat-use cost rises by 5%; insufficient gold cannot partially repair or increase the surcharge');
  const saved=await page.evaluate(()=>{G.gold=10000;const d=serializeGame();loadGameData(d);G.paused=true;return{uses:G.repairAllUses,cost:__game.repairAll.quote().cost,carry:act2Carry().repairAllUses};});
  assert.equal(saved.uses,1);assert.equal(saved.cost,repeat);assert.equal(saved.carry,1);
  const empty=await page.evaluate(()=>{__game.repairAll.repair();const gold=G.gold,uses=G.repairAllUses;return{ok:__game.repairAll.repair(),unchanged:G.gold===gold&&G.repairAllUses===uses};});
  assert.deepEqual(empty,{ok:false,unchanged:true});
  const reset=await page.evaluate(()=>{newGame(false,832);return G.repairAllUses;});assert.equal(reset,0);
  console.log('PASS Save/load and Act II carry preserve the surcharge; full-health clicks cost nothing and new runs reset it');
  await page.goto('http://127.0.0.1:8768/?act=2&lowmem=1');
  await page.waitForFunction(()=>window.__game?.repairAll,null,{timeout:60000});
  const machines=await page.evaluate(()=>{
   newGame(false,833);G.a2carry={doc:'commander',hero:{level:20},army:[],gold:10000,souls:100,repairAllUses:4};
   chooseDoctrine('commander');startGame(20,65);$('ov').style.display='none';G.paused=true;G.gold=10000;
   const engine=__game.siege.spawnEngine('assaultTank',G.hero.x+50,G.hero.y),soldier=spawnMinion('warrior',G.hero.x+90,G.hero.y);
   engine.hp=engine.maxHp/2;soldier.hp=soldier.maxHp/2;G.hero.hp=G.hero.st.maxHp/2;
   const enemy=zombies.find(z=>z.siegeStructure);enemy.hp=enemy.maxHp/2;
   const dead=__game.siege.spawnEngine('siegeTower',G.hero.x+100,G.hero.y);dead.dead=true;dead.hp=0;
   const ruined=buildings.find(b=>b.type!=='base');ruined.alive=false;ruined.hp=0;
   const heroHP=G.hero.hp,soldierHP=soldier.hp,enemyHP=enemy.hp,q=__game.repairAll.quote(),gold=G.gold;
   const ok=__game.repairAll.repair();
   return{carried:q.multiplier,cost:q.cost,spent:gold-G.gold,ok,engine:engine.hp===engine.maxHp,hero:G.hero.hp===heroHP,soldier:soldier.hp===soldierHP,enemy:enemy.hp===enemyHP,dead:dead.hp===0&&dead.dead,ruined:ruined.hp===0&&!ruined.alive};
  });
  assert.equal(machines.carried,1.2);assert.equal(machines.cost,machines.spent);
  for(const key of ['ok','engine','hero','soldier','enemy','dead','ruined'])assert.equal(machines[key],true,key);
  console.log('PASS Act II restores machines, retains carried surcharge and excludes soldiers, hero, enemy defences and destroyed objects');
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
