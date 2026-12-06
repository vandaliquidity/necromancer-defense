const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1366,height:768}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto('http://127.0.0.1:8768/?lowmem=1');await page.waitForFunction(()=>window.__game?.repairAll,null,{timeout:90000});
  const results=await page.evaluate(()=>{
   newGame(false,831);chooseDoctrine('commander');startGame(60,48);G.paused=true;G.gold=10000;$('ov').style.display='none';tutStop(true);
   const out=[],check=(ok,label)=>{if(!ok)throw Error(label);out.push(label);},a=__game.soulCart,h=G.hero;
   h.level=15;recalcHero();for(let y=45;y<60;y++)for(let x=65;x<80;x++){HGT[I(x,y)]=0;GRV[I(x,y)]=0;RAMP[I(x,y)]=0;}
   zombies=[];corpses=[];
   function corpse(){const c={type:'boss',zt:'abomination',t:250,r:20,x:h.x+30,y:h.y,snap:{type:'abomination',name:'Abomination',maxHp:2000,dmg:55,armor:5,spd:70,r:22,cd:2}};corpses.push(c);h.cds.revive=0;h.mana=h.st.maxMana;return c;}
   a.absorb(corpse());const cart=a.cart(),baseHP=cart.maxHp,p1=a.progression(a.state());a.state().active=[];
   const u=spawnMinion('warrior',cart.x+35,cart.y);u.rise=0;u.hp=u.maxHp*.5;u.soulLastHit=G.time;
   const hp=u.hp,dmg=effDmg(u);a.auraTick(1);
   check(u.hp>hp&&dmg>u.dmg&&a.baseBonus(u)===.04,'Base healing and 4% damage work in combat with no trophy equipped');
   u.x=cart.x+600;const distant=u.hp;a.auraTick(1);check(u.hp===distant&&a.baseBonus(u)===0,'Base auras respect the cart radius');
   cart.hp=cart.maxHp*.4;a.absorb(corpse());const p2=a.progression(a.state());
   check(p2.total===p1.total+100&&p2.level>p1.level&&cart.maxHp>baseHP&&Math.abs(cart.hp/cart.maxHp-.4)<.001&&p2.healing>p1.healing&&p2.damage>p1.damage,'Boss absorption earns 100 XP and raises base stats while preserving cart injury percentage');
   check(baseHP===2400&&cart.armor===12,'The cart starts with doubled health and stronger armour');
   const q=a.progression({heads:[{count:10000}]}),max=a.maxHealth({heads:[{count:10000}]});
   check(q.level===9&&q.next===0&&q.damage<=.100001&&q.healing<=.008001&&max===5200,'Base progression is capped at level nine, 10% damage, 0.8% healing and 5200 cart HP');
   const saved=serializeGame();loadGameData(saved);G.paused=true;
   check(a.progression(a.state()).total===p2.total&&Math.abs(a.cart().hp/a.cart().maxHp-.4)<.001,'XP and injured cart survive save/load without free healing');
   const warrior=units.find(v=>v===u)||units.find(v=>v.utype==='warrior');warrior.x=70*T;warrior.y=52*T;warrior.rise=0;
   issueOrder([warrior],'defend');const anchor={x:warrior.x,y:warrior.y};
   const foe=spawnZombie('shambler',warrior.x+150,warrior.y);foe.rise=0;hashClear(zh);hashAdd(zh,foe);
   for(let k=0;k<40;k++)updateUnit(warrior,.05);
   check(dist(warrior.x,warrior.y,anchor.x,anchor.y)<1,'Defend never chases an enemy beyond melee range');
   foe.x=warrior.x+warrior.r+foe.r+3;foe.hp=foe.maxHp=1e6;hashClear(zh);hashAdd(zh,foe);warrior.cd=0;updateUnit(warrior,.05);
   check(foe.hp<1e6&&dist(warrior.x,warrior.y,anchor.x,anchor.y)<1,'Defending troops still strike enemies in range');
   foe.alive=false;hashClear(zh);warrior.x+=50;for(let k=0;k<80;k++)updateUnit(warrior,.05);
   check(dist(warrior.x,warrior.y,anchor.x,anchor.y)<7,'A displaced defender returns to its saved anchor');
   const close=spawnMinion('warrior',warrior.x+1,warrior.y+1);close.rise=0;issueOrder([warrior,close],'defend');
   const x=warrior.x,y=warrior.y;G.wave=17;G.counting=false;G.emitters=[];for(let k=0;k<30;k++)update(.016);
   check(dist(warrior.x,warrior.y,x,y)<1,'Crowd separation cannot gradually drift defenders off their positions');
   const restored=serializeGame();loadGameData(restored);G.paused=true;
   check(units.some(v=>v.order.type==='defend'&&Math.abs(v.order.x-x)<.001),'Defend anchors survive save/load');
   const hero=G.hero;hero.level=18;hero.tree={raise:1,hex:1};recalcHero();const tx=72*T,ty=57*T;
   hashClear(zh);const a0=spawnZombie('shambler',tx,ty),a1=spawnZombie('shambler',tx+210,ty);
   for(const z of [a0,a1]){z.hp=z.maxHp=100000;z.rise=0;z.armor=z===a0?1000:0;hashAdd(zh,z);}
   EXEC.cata(hero,tx,ty,3);v5SkillTick(1.21);
   check(100000-a0.hp>2000&&Math.abs(a0.hp-a1.hp)<.001&&a0.stunT===2,'Cataclysm scales with hero level, pierces armour, reaches beyond the old radius and stuns for two seconds');
   check(skillInfo('cata').ar===260&&/armour-piercing/.test(slotTip(5)),'Aim preview and skill tooltip match the stronger Cataclysm');
   const cds=[5,10,15,20,25].map(level=>{hero.level=level;return bossReviveCooldown(hero)/(M('cdr')*M('ultcd'));});
   check(JSON.stringify(cds)==='[60,50,40,30,25]','Boss revival and absorption use shorter level-based cooldowns');
   for(let k=0;k<2000;k++){glowSpr(`rgba(255,200,80,${k/2000})`);glowSpr54(`rgba(${k%255},40,80,${k/2000})`);}
   check(Object.keys(glowCache).length<=128&&Object.keys(glowC54).length<=128&&glowSpr('rgba(255,200,80,0.351)')===glowSpr('rgba(255,200,80,0.352)'),'Animated glow caches have a hard bound and reuse nearby alpha values');
   return out;
  });results.forEach(x=>console.log('PASS '+x));
  await page.evaluate(()=>{setSel(units.filter(u=>!u.dead&&u.utype!=='hero'));G.selB=G.selC=G.selE=null;updateHUD();});
  await page.waitForTimeout(200);
  const layout=await page.evaluate(()=>{const s=$('selP').getBoundingClientRect(),i=$('invP').getBoundingClientRect();return{inventory:getComputedStyle($('invP')).display,overlap:Math.min(s.right,i.right)-Math.max(s.left,i.left),inWindow:i.left>=0&&i.right<=innerWidth+1,defend:!!$('armyDefend')};});
  assert.notEqual(layout.inventory,'none');assert(layout.overlap<=1);assert(layout.inWindow);assert(layout.defend);
  await page.locator('#armyDefend').click();assert(await page.evaluate(()=>G.sel.every(u=>u.order.type==='defend')));
  await page.keyboard.press('f');assert(await page.evaluate(()=>G.sel.every(u=>u.order.type==='follow')));
  await page.keyboard.press('h');assert(await page.evaluate(()=>G.sel.every(u=>u.order.type==='defend')));
  console.log('PASS Select-all leaves inventory visible and unobstructed; Defend button/H and Follow/F issue real orders');
  const cooldown=await page.evaluate(()=>{
   const h=G.hero,a=__game.soulCart;h.level=25;recalcHero();h.mana=h.st.maxMana;h.cds.revive=0;
   const c={type:'boss',zt:'stalker',t:250,r:20,x:h.x+20,y:h.y,snap:{type:'stalker',name:'Stalker',maxHp:2000,dmg:55,armor:5,spd:70,r:22,cd:2}};corpses.push(c);
   castRevive(h);const key=h.cds.revive,expected=bossReviveCooldown(h);
   h.mana=h.st.maxMana;h.cds.revive=0;const c2={...c,snap:{...c.snap}};corpses.push(c2);a.reviveChoice(c2);
   const button=h.cds.revive;const cart=a.cart();a.state().version=1;cart.maxHp=1200;cart.hp=600;
   loadGameData(serializeGame());G.paused=true;return{key,button,expected,migrated:a.cart().maxHp>=2400&&Math.abs(a.cart().hp/a.cart().maxHp-.5)<.001};
  });assert.equal(cooldown.key,cooldown.expected);assert.equal(cooldown.button,cooldown.expected);assert(cooldown.migrated);
  console.log('PASS Keyboard/button revival agree on cooldown; legacy cart saves gain health without losing their injury ratio');
  await page.goto('http://127.0.0.1:8768/?act=2&lowmem=1');await page.waitForFunction(()=>window.__game?.repairAll,null,{timeout:90000});
  const siege=await page.evaluate(()=>{
   newGame(false,831);chooseDoctrine('commander');startGame(20,65);G.paused=true;G.gold=10000;G.souls=1000;
   const api=__game.siege,g=units.find(api.general),anchor={x:g.x,y:g.y};issueOrder([g],'defend');g.raiseClock=0;g.commandClock=0;
   const enemy=spawnZombie('shambler',g.x+100,g.y);enemy.rise=0;hashClear(zh);hashAdd(zh,enemy);
   for(let k=0;k<25;k++)updateUnit(g,.1);
   const fixed=dist(g.x,g.y,anchor.x,anchor.y)<6&&g.order.type==='defend',raising=units.some(u=>u.commander===g&&u.order.type==='defend');
   setSel([g]);api.commandGenerals('siege',g.x+500,g.y);const released=g.order.type!=='defend'&&g.command.type==='siege';
   const engine=api.spawnEngine('assaultTank',G.hero.x+50,G.hero.y);issueOrder([engine],'defend');const position={x:engine.x,y:engine.y};
   for(let k=0;k<20;k++)updateUnit(engine,.1);
   return{fixed,raising,released,machine:dist(engine.x,engine.y,position.x,position.y)<1};
  });assert.deepEqual(siege,{fixed:true,raising:true,released:true,machine:true});
  console.log('PASS Defend anchors Act II generals and engines, preserves recruitment, and releases on a new campaign command');
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
