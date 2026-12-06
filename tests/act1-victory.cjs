const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1366,height:768}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto('http://127.0.0.1:8768/?lowmem=1');await page.waitForFunction(()=>window.__game?.repairAll,null,{timeout:90000});
  const result=await page.evaluate(()=>{
   newGame(false,831);chooseDoctrine('commander');startGame(60,48);G.paused=true;$('ov').style.display='none';tutStop(true);
   G.wave=30;G.counting=false;G.curPlan=buildWave(30,{seed:831,graves:graveTiles});G.emitters=[];zombies=[];corpses=[];
   const king=spawnZombie('rotKing',G.base.x+500,G.base.y),stray=spawnZombie('shambler',G.base.x+1000,G.base.y+500);
   const escort=spawnZombie('abomination',G.base.x+900,G.base.y+500);
   updateWaves(.01);if(G.won)throw Error('Premature victory with living King');
   // The final boss can fall before the remaining timed spawns: victory must stop those too.
   G.emitters=[{plan:{spawns:[{t:999,type:'shambler'}]},t:0,i:0,age:0}];
   const kills=G.kills,gold=G.gold;hurtZ(king,king.hp+king.maxHp,'hero',true);
   const rewarded=G.gold>gold&&G.kills===kills+1,corpse=corpses.some(c=>c.zt==='rotKing');
   updateWaves(.01);const won=G.won&&G.victoryShown&&G.paused&&G.emitters.length===0&&stray.alive&&escort.alive;
   const time=G.time,hp=G.base.hp;update(.1);const frozen=G.base.hp===hp;
   const carry=act2Carry(),resources=carry.gold===Math.floor(G.gold)&&carry.souls===G.souls;
   const once=G.kills;updateWaves(.01);
   return{rewarded,corpse,won,frozen,resources,once:G.kills===once,overlay:$('ov').style.display!=='none',act2:!!$('act2Btn')};
  });for(const [key,value]of Object.entries(result))assert.equal(value,true,key);
  console.log('PASS Rot King death awards loot and opens paused victory despite stragglers, escorts and pending spawns');
  console.log('PASS Victory provides Act II continuation, preserves resource carry and does not repeat rewards');
  assert(await page.evaluate(()=>{loadGameData(serializeGame());return G.paused&&G.victoryShown&&$('ov').style.display!=='none'&&!!$('act2Btn');}));
  console.log('PASS Reloading an already victorious save reopens the victory choices');
  await page.locator('#endBtn').click();
  assert.deepEqual(await page.evaluate(()=>({endless:G.endless,paused:G.paused,counting:G.counting,visible:$('ov').style.display!=='none'})),{endless:true,paused:false,counting:true,visible:false});
  console.log('PASS Choosing Endless resumes the simulation and its wave countdown');
  const legacy=await page.evaluate(()=>{
   newGame(false,832);chooseDoctrine('commander');startGame(60,48);G.paused=true;$('ov').style.display='none';tutStop(true);
   G.wave=30;G.counting=false;G.emitters=[];G.curPlan=buildWave(30,{seed:832,graves:graveTiles});zombies=[];corpses=[];
   spawnZombie('shambler',G.base.x+1200,G.base.y);
   const data=serializeGame();delete data.G.act1KingDefeated;
   loadGameData(data);G.paused=true;updateWaves(.01);
   return G.won&&G.victoryShown&&G.act1KingDefeated&&$('ov').style.display!=='none';
  });assert(legacy);console.log('PASS Old completed-wave saves recover victory even when the King corpse has expired or been consumed');
  const exclusions=await page.evaluate(()=>{
   newGame(false,833);chooseDoctrine('commander');startGame(60,48);G.paused=true;G.wave=29;
   const k=spawnZombie('rotKing',G.hero.x+20,G.hero.y);killZ(k,'hero');const early=!G.act1KingDefeated&&!act1FinalBossDefeated();
   G.wave=30;G.endless=true;G.act1KingDefeated=true;const endless=!act1FinalBossDefeated();
   G.endless=false;G.act=2;const act2=!act1FinalBossDefeated();
   return {early,endless,act2};
  });assert.deepEqual(exclusions,{early:true,endless:true,act2:true});
  console.log('PASS Earlier waves, Endless and Act II cannot trigger the Act I finale');assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
