const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const page=await browser.newPage(),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto((process.env.GAME_URL||'http://127.0.0.1:8768')+'/?lowmem=1');await page.waitForFunction(()=>window.__game?.officerTactics,null,{timeout:60000});
  const checks=await page.evaluate(()=>{
   newGame(false,831);chooseDoctrine('commander');startGame(60,48);G.paused=true;
   const h=G.hero,a=__game.officerTactics,out=[],check=(ok,label)=>{if(!ok)throw Error(label);out.push(label);};
   check(!ACT2&&minionCap()===8&&h.st.minions===8,'Act I starts with a smaller allowance, including the Commander bonus');
   h.level=4;recalcHero();check(minionCap()===9,'Allowance grows once every three hero levels');
   h.level=25;recalcHero();check(minionCap()===14,'Commander base army stops growing at fourteen allowance');
   h.tree.legion=1;G.res.legion=1;G.res.undying=1;G._mc={};recalcHero();
   check(minionCap()===18&&h.st.minions===18,'Research and Legion Lord respect the eighteen-allowance ceiling shown in the HUD');
   check([1,2,3].map(armyN).join(',')==='6,8,10','Legacy temporary army sizes stay bounded rather than growing with hero level');
   h.level=1;h.tree.legion=0;G.res={};G._mc={};recalcHero();
   const u=spawnMinion('warrior',h.x+30,h.y,1),base=MINIONS.warrior,mul=1+h.st.spell;
   check(Math.abs(u.maxHp-base.hp*mul*M('mhp')*1.6)<.001,'Individual Act I skeletons have sixty percent more health');
   check(Math.abs(u.dmg-base.dmg*mul*M('mdmg')*1.45)<.001,'Individual Act I skeletons have forty-five percent more damage');
   const mage=spawnMinion('mage',h.x-30,h.y,1);
   check(Math.abs(mage.maxHp-MINIONS.mage.hp*mul*M('mhp')*1.6)<.001&&Math.abs(mage.dmg-MINIONS.mage.dmg*mul*M('mdmg')*1.45)<.001,'Act I mages receive the same individual strength increase');
   const boss=spawnMinion('rboss',h.x+60,h.y);
   check(!boss.personalAct1,'Revived bosses do not receive an unintended summon multiplier');
   u.rank=10;const normalTop=uTop({...u,rank:0});
   check(uTop(u)>normalTop&&a.choose(u,'bulwark'),'Act I officers receive their visual tier and specialisation');
   u.rank=15;u.officerName='Cairn the First';u.pinned=true;
   check(a.colonel(u,'breaker')&&uTop(u)>uTop({...u,rank:10}),'Colonels gain advanced training and a second visual tier in Act I');
   // Model a pre-change save with an injured officer, without the new strength marker.
   u.maxHp/=1.6;u.dmg/=1.45;delete u.personalAct1;u.hp=u.maxHp*.37;
   const oldHp=u.maxHp,oldDamage=u.dmg;
   loadGameData(JSON.parse(JSON.stringify(serializeGame())));G.paused=true;
   const veteran=units.find(x=>x.officerName==='Cairn the First');
   check(Math.abs(veteran.maxHp-oldHp*1.6)<.001&&Math.abs(veteran.dmg-oldDamage*1.45)<.001,'Older Act I officers receive the strength migration');
   check(Math.abs(veteran.hp/veteran.maxHp-.37)<.001,'Migration preserves an injured veteran’s health percentage');
   const hp=veteran.maxHp,dmg=veteran.dmg;
   loadGameData(JSON.parse(JSON.stringify(serializeGame())));G.paused=true;
   const saved=units.find(x=>x.officerName==='Cairn the First');
   check(saved.maxHp===hp&&saved.dmg===dmg&&saved.specialisation==='bulwark'&&saved.colonelTraining==='breaker'&&saved.pinned,'Reloading preserves identity and training without multiplying strength again');
   const carried=act2Carry().army.find(x=>x.officerName==='Cairn the First');
   check(carried&&carried.maxHp===saved.maxHp&&carried.dmg===saved.dmg&&carried.colonelTraining==='breaker','Stronger named veterans carry their actual stats and training to Act II');
   while(minionUsed()<minionCap())summon(G.hero,'warrior',1,1);
   for(let k=0;k<6;k++)summon(G.hero,'warrior',1,1);
   const revenants=units.filter(x=>!x.dead&&x.revenant);
   check(revenants.length===1&&revenants[0].life===14,'Repeated Reinforce refreshes one revenant instead of accumulating a crowd');
   hashClear(uh);hashAdd(uh,saved);saved.hp=saved.maxHp*.4;summon(G.hero,'warrior',1,1);
   check(saved.hp>saved.maxHp*.4,'Reinforce still heals veterans when the smaller army is full');
   for(let k=0;k<20;k++)spawnThrall(G.hero.x,G.hero.y,null);
   check(units.filter(x=>!x.dead&&x.utype==='thrall').length===6,'Boss and Cataclysm thralls share a six-unit limit');
   for(let k=0;k<15;k++)spawnMinion('warrior',G.hero.x,G.hero.y);
   const count=units.filter(x=>!x.dead&&!x.temp).length;
   loadGameData(JSON.parse(JSON.stringify(serializeGame())));G.paused=true;
   check(units.filter(x=>!x.dead&&!x.temp).length===count&&minionUsed()>minionCap(),'Older over-cap Act I armies remain intact after loading');
   const before=units.filter(x=>!x.dead&&!x.temp).length;summon(G.hero,'warrior',2,1);
   check(units.filter(x=>!x.dead&&!x.temp).length===before,'An over-cap army can reinforce but cannot add permanent troops');
   return out;
  });checks.forEach(c=>console.log('PASS '+c));assert.deepEqual(errors,[]);console.log(checks.length+' Act I personal army checks passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
