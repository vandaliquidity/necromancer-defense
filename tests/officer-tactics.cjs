const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto((process.env.GAME_URL||'http://127.0.0.1:8768')+'/?act=2');await page.waitForFunction(()=>window.__game?.officerTactics,null,{timeout:60000});
  const checks=await page.evaluate(()=>{
   newGame(false,67231);chooseDoctrine('commander');startGame(20,65);G.paused=true;G.gold=100000;G.souls=100000;
   const a=__game.officerTactics,s=__game.siege,out=[],check=(ok,label)=>{if(!ok)throw Error(label);out.push(label);};
   const officer=(type,x=2100,y=3200)=>{const u=spawnMinion(type,x,y);u.rank=10;u.rise=0;u.order={type:'hold'};return u;};
   check(s.LIMITS.army===48&&s.LIMITS.detachment===6&&s.LIMITS.barracks===16,'Allied caps favour a smaller army while enemies retain their horde cap');
   const heavy=officer('warrior'),mage=officer('mage',2150,3200);a.refresh();
   check(a.choose(heavy,'bulwark')&&!a.choose(heavy,'reaver')&&!a.choose(mage,'reaver'),'Officer roles are typed, mutually exclusive choices');
   check(a.choose(mage,'frost')&&!hasRS(mage,'Chain Lightning'),'Frost officers give up the universal lightning toolkit');
   const target=spawnZombie('shambler',2240,3200,1000);target.homeX=target.x;target.homeY=target.y;
   for(let k=0;k<3;k++)hurtZ(target,1,'minion',true,mage);
   check(target.slow>=.5&&target.iceStacks===3&&!(target.frozenUntil>G.time),'Officer frost coats and slows individual enemies before Colonel training');
   mage.rank=15;check(a.colonel(mage,'glacier')&&!a.colonel(mage,'shatter'),'Colonel training is a second mutually exclusive choice');
   for(let k=0;k<3;k++)hurtZ(target,1,'minion',true,mage);
   const x=target.x,y=target.y;updateZombie(target,.1);
   check(target.frozenUntil>G.time&&target.x===x&&target.y===y,'Higher-rank frost actually freezes movement');
   const hp=target.hp;a.push(target,1,0,450,heavy);
   check(!target.frozenUntil&&target.hp<hp&&target.airLeft>0,'A physical impact shatters frozen armour and launches the target');
   const light=spawnZombie('shambler',2500,3100,1000),armoured=spawnZombie('fatTank',2500,3350,1000);hashClear(zh);hashAdd(zh,light);hashAdd(zh,armoured);
   a.push(light,1,0,450,heavy);a.push(armoured,1,0,450,heavy);
   for(let i=0;i<8;i++){G.time+=.05;updateZombie(light,.05);updateZombie(armoured,.05);}
   check(light.x-2500>(armoured.x-2500)*1.7,'Knockback displacement depends on enemy mass');
   const wall=placeBuilding('wall',84,100,true),pushed=spawnZombie('shambler',84*T-24,100*T+16,1000);hashClear(zh);hashAdd(zh,pushed);
   a.push(pushed,1,0,620,heavy);for(let k=0;k<20;k++){G.time+=.025;updateZombie(pushed,.025);}
   check(pushed.x<wall.tx*T,'Substepped impulses cannot tunnel through a wall');
   centerOn(heavy.x,heavy.y);const fodder=spawnZombie('shambler',heavy.x+35,heavy.y);fodder.hp=1;hashClear(zh);hashAdd(zh,fodder);heavy.rushFace=0;a.impact(heavy);
   check(!fodder.alive&&a.debrisCount>0,'Lethal shield impacts retain a short flying body instead of vanishing '+JSON.stringify({alive:fodder.alive,hp:fodder.hp,view:inView(fodder.x,fodder.y,180),debris:a.debrisCount,xy:[fodder.x,fodder.y],cam:[cam.x,cam.y]}));
   v5Tick(.7);check(a.debrisCount===0,'Flying bodies are bounded transient effects');
   heavy.vx=heavy.vy=0;heavy.rushLeft=0;hashClear(uh);hashAdd(uh,heavy);
   const ally=officer('warrior',heavy.x+35,heavy.y),plain=officer('warrior',heavy.x+350,heavy.y);ally.armor=plain.armor=0;ally.hp=plain.hp=1000;
   hurtP(ally,100);hurtP(plain,100);check(ally.hp===920&&plain.hp===900,'A braced Bulwark protects nearby allies without stacking unlimited armour');
   const tower=placeBuilding('spike',Math.floor(heavy.x/T),Math.floor(heavy.y/T)-1,true);tower.armor=0;const towerHp=tower.hp;hurtP(tower,100);
   check(towerHp-tower.hp<100,'Bulwark protection also supports a nearby tower');
   const hexer=officer('mage',2100,3100);a.choose(hexer,'hex');const foe=spawnZombie('fatTank',2150,3100,1000);foe.armor=30;hashClear(zh);hashAdd(zh,foe);hexer.roleCd=0;unitAbilities(hexer,.1);
   check(foe.hexOfficerUntil>G.time&&foe.hexOfficerPower===.5,'Hex officers mark heavy enemies and weaken their armour');
   const before=foe.hp;hurtZ(foe,100,'tower',false);check(before-foe.hp>85&&foe.armor===30,'Tower fire exploits a mark without permanently corrupting armour stats');
   const engine=s.spawnEngine('siegeTower',2200,3200);check(a.chooseAmmo(engine,'explosive')&&!a.chooseAmmo(engine,'focused'),'Siege ammunition is a paid, committed choice');
   const cannonTarget=spawnZombie('fatTank',2250,3200,100);engine.order={type:'attack',target:cannonTarget};engine.cd=0;const count=projs.length;updateUnit(engine,.05);
   check(projs.length>count&&projs.at(-1).splash===75,'Explosive siege ammunition changes actual cannon projectiles');
   const general=units.find(s.general);general.rank=16;general.command={type:'siege',x:engine.x+150,y:engine.y};general.commandClock=0;general.raiseClock=999;
   const recruit=s.spawnRecruit('warrior',general.x,general.y,'general',general);hashClear(zh);updateUnit(general,.1);
   check(recruit.order.type==='guard'&&recruit.order.leash===150,'Siege orders screen the machines with a limited pursuit radius');
   const objective=G.siege.gate;objective.vis=true;general.command={type:'assault',x:objective.x,y:objective.y,target:objective};general.commandClock=0;updateUnit(general,.1);
   check(recruit.order.type==='attack'&&recruit.order.target===objective,'Assault orders commit the detachment to its designated target');
   const name='Vesper Test';heavy.rank=15;heavy.officerName=name;heavy.pinned=true;const carry=act2Carry();
   check(carry.army.some(u=>u.specialisation==='bulwark'&&u.officerName===name),'Ranked veterans retain role and identity in campaign carry-over');
   const save=JSON.parse(JSON.stringify(serializeGame()));loadGameData(save);G.paused=true;
   check(units.some(u=>u.officerName===name&&u.specialisation==='bulwark'&&u.pinned)&&units.some(u=>u.engine&&u.ammunition==='explosive'),'Roles, personal names and ammunition survive save/load');
   for(let w=7;w<=11;w++){
    const p=buildWave(w,{seed:17,graves:graveTiles}),key=p.tacticsProfile,ordinary=p.spawns.filter(z=>!z.boss&&z.type!=='leviathan');
    check(JSON.stringify(p)===JSON.stringify(buildWave(w,{seed:17,graves:graveTiles})),'Wave '+w+' composition is deterministic');
    if(key!=='balanced')check(ordinary.filter(z=>z.type===a.aspects[key].type).length/ordinary.length>=.73,'Wave '+w+' has a dominant tactical aspect plus supporting troops');
    check(p.total===p.spawns.length&&p.spawns.every(z=>z.boss||z.type==='leviathan'||ZOMBIES[z.type].unlock<=w),'Wave '+w+' respects unlocks, bosses and accurate counts');
   }
   check(G.siege.encampments.every(c=>a.aspects[c.tacticsProfile]),'Act II camps have saved tactical doctrines');
   const elite=units.find(u=>u.officerName===name);elite.x=G.base.x;elite.y=G.base.y+120;const gold=G.gold,souls=G.souls;
   check(a.retrain(elite)&&!elite.specialisation&&G.gold===gold-200&&G.souls===souls-5,'An officer can be retrained at the base at a real resource cost');
   while(units.filter(u=>!u.dead&&u.utype!=='hero').length<48)s.spawnRecruit('warrior',900,2300,'barracks');
   check(!s.spawnRecruit('warrior',900,2300,'barracks'),'Production respects the reduced allied army cap');
   for(let k=0;k<8;k++)spawnMinion('warrior',900,2300);
   const legacyCount=units.filter(u=>!u.dead&&u.utype!=='hero').length;
   loadGameData(JSON.parse(JSON.stringify(serializeGame())));G.paused=true;
   check(units.filter(u=>!u.dead&&u.utype!=='hero').length===legacyCount&&legacyCount>48&&!s.spawnRecruit('warrior',900,2300,'barracks'),'Older armies above the new cap survive loading; further recruitment waits');
   const ui=units.find(a.eligible);delete ui.specialisation;delete ui.colonelTraining;ui.rank=15;a.refresh();document.getElementById('officerButton').click();
   document.querySelector(`[data-role="${ui.utype==='mage'?'frost':'bulwark'}"][data-unit="${ui.tacticsId}"]`).click();
   document.querySelector(`[data-colonel][data-unit="${ui.tacticsId}"]`).click();
   const input=document.querySelector(`[data-name="${ui.tacticsId}"]`);input.value='The Returned';input.dispatchEvent(new Event('change'));
   check(ui.specialisation&&ui.colonelTraining&&ui.officerName==='The Returned','Roster buttons select a role and Colonel training, and rename the officer');
   return out;
  });checks.forEach(c=>console.log('PASS '+c));assert.deepEqual(errors,[]);console.log(checks.length+' officer tactics checks passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
