const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,executablePath:process.env.PLAYTEST_CHROMIUM});
 try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto('http://127.0.0.1:8768/?act=2');await page.waitForFunction(()=>window.__game?.siege);
  const passed=await page.evaluate(()=>{
   newGame(false,54321);chooseDoctrine('commander');startGame(20,65);G.paused=true;
   const api=__game.siege,passed=[],check=(ok,label)=>{if(!ok)throw Error(label);passed.push(label);};
   const count=()=>zombies.filter(z=>z.alive&&!z.siegeStructure).length;
   const tick=()=>{G.siege.campClock=0;api.encampmentTick(.75);};
   check(G.siege.encampments.length===11,'All seven wells and four landmarks have encounters');
   check(G.siege.encampments.every(c=>c.pending.length+zombies.filter(z=>z.alive&&!z.siegeStructure&&z.encampmentId===c.id).length===c.total),'Every encounter retains its full larger garrison');
   check(G.siege.encampments.filter(c=>c.well!==undefined).map(c=>c.total).join(',')==='8,16,16,26,26,36,36','Wells scale from eight to thirty-six guards');
   check(zombies.filter(z=>z.siegeStructure==='outpost').length===11&&zombies.filter(z=>z.siegeStructure==='palisade').length===22,'Every site has an armed outpost and two palisades');
   check(zombies.filter(z=>z.alive&&!z.siegeStructure&&!z.fortressGuard).length<40,'Distant garrisons do not consume active simulation slots at deployment (camps and scouts only; the stronghold garrison is counted separately)');
   const sleeping=G.siege.encampments.find(c=>c.id==='landmark:3');
   G.hero.x=sleeping.x;G.hero.y=sleeping.y;tick();
   const sleeper=zombies.find(z=>z.alive&&!z.siegeStructure&&z.encampmentId===sleeping.id);
   hurtZ(sleeper,1,'none',true);const woundedHp=sleeper.hp;
   G.hero.x=G.base.x;G.hero.y=G.base.y;tick();G.time+=35;const kills=G.kills,gold0=G.gold;tick();
   check(sleeping.pending.length===29&&sleeper.alive&&sleeper.hp===woundedHp&&G.kills===kills&&G.gold===gold0,'Remote untouched guards sleep without rewards; wounded defenders retain their health');
   G.hero.x=sleeping.x;G.hero.y=sleeping.y;tick();
   check(sleeping.pending.length===0&&zombies.filter(z=>z.alive&&!z.siegeStructure&&z.encampmentId===sleeping.id).length===30,'Returning restores the same finite garrison without multiplying it');
   newGame(false,54321);chooseDoctrine('commander');startGame(20,65);G.paused=true;
   const camp=G.siege.encampments.find(c=>c.id==='well:6');G.hero.x=camp.x;G.hero.y=camp.y;tick();
   let guards=zombies.filter(z=>z.alive&&!z.siegeStructure&&z.encampmentId===camp.id);
   check(guards.length===36&&guards.every(z=>z.campGuard&&z.armor>=8),'Approaching a rich well deploys its entire strengthened horde');
   const post=zombies.find(z=>z.alive&&z.encampmentId===camp.id&&z.siegeStructure==='outpost');
   hashClear(uh);hashAdd(uh,G.hero);const hp=G.hero.hp;post.rise=0;post.cd=0;updateZombie(post,.05);
   check(G.hero.hp<hp,'Outpost fires at an approaching hero');
   hurtZ(guards[0],1,'hero',true,G.hero);
   check(guards.every(z=>z.siegeTarget===G.hero)&&camp.alertUntil>G.time,'Attacking one defender alerts the local horde');
   camp.reinforce=0;tick();check(camp.reserve===6&&zombies.filter(z=>z.alive&&!z.siegeStructure&&z.encampmentId===camp.id).length===42,'Alerted outpost deploys six finite reserves');
   const wall=zombies.find(z=>z.alive&&z.encampmentId===camp.id&&z.siegeStructure==='palisade');killZ(wall,'hero');
   check(!G.siege.breached,'Destroying a field palisade does not trigger the stronghold breach');
   killZ(post,'hero');tick();check(camp.reserve===0,'Destroying the outpost stops its reserves');
   for(const c of G.siege.encampments){G.hero.x=c.x;G.hero.y=c.y;tick();check(count()<=api.LIMITS.enemies,'Active enemies stay within the configured limit');}
   check(count()>140,'Several explored garrisons can now exceed the previous 140-enemy cap');
   const sample=100000;
   for(const kind of ['field','general','king']){
    const bins=[0,0,0,0];for(let i=0;i<sample;i++)bins[api.lootRarity(kind,(i+.5)/sample)]++;
    check(bins.every((v,i)=>Math.abs(v/sample-api.LOOT_ODDS[kind][i])<.00002),kind+' rarity distribution matches published odds');
   }
   dropChest(500,500,3);const chest=chests[chests.length-1],plan=JSON.stringify(chest.siegeLoot);
   check(chest.siegeLoot.items.filter(i=>GEAR.includes(i.base)).length<=1,'A field cache never sprays multiple equipment items');
   const saved=JSON.parse(JSON.stringify(serializeGame()));loadGameData(saved);G.paused=true;
   const restored=chests.find(c=>c.x===500&&c.y===500);
   check(JSON.stringify(restored.siegeLoot)===plan,'All loot contents and stats survive save/load unchanged');
   check(G.siege.encampments.every(c=>c.pending.every(p=>typeof p.type==='string')),'Dormant garrison rosters survive the save graph');
   const gold=G.gold;openChest(restored);const after=G.gold,n=gitems.length;openChest(restored);
   check(after>gold&&G.gold===after&&gitems.length===n,'A cache pays out exactly once');
   const original=Math.random;Math.random=()=>0;
   try{const n0=gitems.length;killZ(G.siege.general,'hero');const reward=chests[chests.length-1];check(gitems.length===n0&&reward.siegeLoot.items.filter(i=>GEAR.includes(i.base)).length===1,'General gives one rolled equipment item with no separate guaranteed epic');}finally{Math.random=original;}
   const oldSave=JSON.parse(JSON.stringify(serializeGame()));delete oldSave.G.siege.encampmentVersion;delete oldSave.G.siege.encampments;
   const owned=G.wells[0];oldSave.L.z.forEach(z=>{if(z.encampmentId==='well:0')z.alive=false;});
   // Mark a cleared, explored site in the legacy format; do not revive it during migration.
   reveal(owned.x,owned.y,180);oldSave.explored=serializeGame().explored;
   loadGameData(oldSave);G.paused=true;
   check(G.siege.encampments[0].cleared,'Previously cleared explored sites stay cleared during migration');
   const sites=G.siege.encampments.length,posts=zombies.filter(z=>z.alive&&z.siegeStructure==='outpost').length;
   loadGameData(JSON.parse(JSON.stringify(serializeGame())));G.paused=true;
   check(G.siege.encampments.length===sites&&zombies.filter(z=>z.alive&&z.siegeStructure==='outpost').length===posts,'Reload does not duplicate outposts or encounters');
   return passed;
  });
  passed.forEach(p=>console.log('PASS '+p));assert.deepEqual(errors,[]);console.log(passed.length+' checks passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
