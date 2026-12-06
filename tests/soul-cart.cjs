const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto('http://127.0.0.1:8768/?lowmem=1');await page.waitForFunction(()=>window.__game?.soulCart,null,{timeout:90000});
  const result=await page.evaluate(()=>{
   newGame(false,831);chooseDoctrine('commander');startGame(60,48);G.paused=true;
   const a=__game.soulCart,h=G.hero,out=[],check=(ok,label)=>{if(!ok)throw Error(label);out.push(label);};
   h.level=10;recalcHero();G.gold=10000;
   function corpse(type){const c={type:'boss',zt:type,t:250,r:20,x:G.hero.x+30,y:G.hero.y,snap:{type,name:type,maxHp:2000,dmg:55,armor:5,spd:70,r:22,cd:2}};corpses.push(c);explored[tileAt(c.x,c.y)]=1;return c;}
   function ready(){G.hero.mana=G.hero.st.maxMana;G.hero.cds.revive=0;}
   const first=corpse('gravelord');ready();
   check(a.absorb(first),'A level-five-plus Necromancer can absorb an available boss corpse');
   check(a.cart()&&units.filter(u=>!u.dead&&u.soulCart).length===1&&a.sum(a.state())===1,'The first soul creates exactly one support cart');
   check(h.mana===0&&h.cds.revive>0&&!corpses.includes(first),'Absorption consumes the corpse, all mana and the shared revival cooldown');
   check(!a.absorb(first)&&!reviveBoss(h,first),'An absorbed boss cannot be absorbed twice or revived through a stale reference');
   const next=corpse('abomination');h.mana=h.st.maxMana;
   check(!a.absorb(next),'Revival cooldown prevents consecutive absorption');ready();
   const held=h.mana;next.x=h.x+400;check(!a.absorb(next)&&h.mana===held&&corpses.includes(next),'An out-of-range corpse cannot be consumed or spend mana');next.x=h.x+30;
   a.cart().hp=a.cart().maxHp*.5;
   check(a.absorb(next)&&a.sum(a.state())===2&&units.filter(u=>!u.dead&&u.soulCart).length===1,'A second absorption strengthens the same cart');
   check(Math.abs(a.cart().hp/a.cart().maxHp-.5)<.001,'Absorbing another soul preserves cart injuries rather than granting a free repair');
   for(const type of ['plagueMother','rotKing']){ready();a.absorb(corpse(type));}
   check(a.state().heads.length===4&&a.state().active.length===3,'All heads are collected but only three are active');
   const c=a.cart();c.x=G.base.x+80;c.y=G.base.y+80;
   check(!a.toggle('rotKing')&&a.toggle('abomination')&&a.toggle('rotKing'),'At the Necropolis, changing active heads requires freeing one of three slots');
   c.x=h.x+700;c.y=h.y;check(!a.toggle('rotKing'),'Active heads cannot be switched in the field');c.x=h.x+80;c.y=h.y;
   const veteran=spawnMinion('warrior',c.x+30,c.y),remote=spawnMinion('warrior',c.x+500,c.y);veteran.rank=remote.rank=10;veteran.xp=remote.xp=0;
   giveMinionXP(veteran,10);giveMinionXP(remote,10);
   check(veteran.xp>remote.xp,'A nearby ranked troop gains the Gravelord experience bonus');
   veteran.armor=remote.armor=0;veteran.hp=remote.hp=1000;hurtP(veteran,100);hurtP(remote,100);
   check(veteran.hp>remote.hp,'Only nearby units receive the active Rot King damage protection');
   hashClear(zh);G.time=20;veteran.soulLastHit=0;c.soulLastHit=0;veteran.hp=veteran.maxHp*.5;const hurt=veteran.hp;
   a.auraTick(1);check(veteran.hp>hurt,'Quiet Mending heals injured troops outside combat');
   veteran.soulLastHit=G.time;const inCombat=veteran.hp;a.auraTick(1);check(Math.abs(veteran.hp-inCombat-veteran.maxHp*a.progression(a.state()).healing)<.001,'Recent combat suppresses trophy healing while the base healing aura remains active');
   const chosen=[...a.state().active],owned=[...a.state().heads];a.state().heads.push({key:'alphaHound',count:1},{key:'leviathan',count:1});a.state().active=['abomination','alphaHound','leviathan'];veteran.stagT=1;veteran.pvx=200;veteran.pvy=100;veteran.cd=1;
   const machine={kind:'u',utype:'assaultTank',engine:true,x:c.x+20,y:c.y,cd:1,maxHp:100,hp:100,dead:false};units.push(machine);a.auraTick(.2);
   check(veteran.stagT<1&&veteran.pvx<200&&veteran.pvy<100,'Abomination support softens existing shove velocity and stagger');
   check(veteran.cd<1&&machine.cd<1,'Hound and Leviathan trophies accelerate the appropriate troop and machine cooldowns');
   units.splice(units.indexOf(machine),1);a.state().active=chosen;a.state().heads=owned;
   const enemy=spawnZombie('shambler',c.x+25,c.y);c.order={type:'attack',target:enemy};const enemyHp=enemy.hp,n=projs.length;
   for(let k=0;k<10;k++)updateUnit(c,.1);
   check(c.dmg===0&&enemy.hp===enemyHp&&projs.length===n,'The cart never attacks or fires, even with an attack order');
   const start=c.x;c.order={type:'move',x:c.x+100,y:c.y};updateUnit(c,.2);check(c.x!==start,'The cart accepts movement orders');
   check(unitAt(a.projection(c,[-24,0,60]))===c,'The tall funeral bier can be selected above its ground footprint');
   ready();const fighter=corpse('stalker');check(a.reviveChoice(fighter)&&!a.absorb(fighter),'Choosing revival likewise prevents absorbing the same boss');
   const hp=c.maxHp,dmg=c.dmg;
   loadGameData(JSON.parse(JSON.stringify(serializeGame())));G.paused=true;
   check(a.state().heads.length===4&&a.state().active.includes('rotKing')&&Math.abs(a.cart().maxHp-hp)<.001&&a.cart().dmg===dmg,'Trophies, active effects and cart health survive save/load');
   const saved=a.cart();const carry=act2Carry();check(carry.reliquary.heads.length===4&&carry.reliquary.active.includes('rotKing'),'Act I carry includes all trophies and their active choices');
   saved.x=G.base.x+600;saved.y=G.base.y+150;killU(saved);check(a.state().wrecked&&!a.cart()&&a.bonus(units.find(u=>u.rank===10),'rotKing')===0,'Destroying the cart leaves a wreck and disables all auras');
   loadGameData(JSON.parse(JSON.stringify(serializeGame())));G.paused=true;
   check(a.state().wrecked&&a.state().wreck&&!a.cart(),'A saved wreck preserves its trophies without resurrecting the cart');
   ready();check(!a.absorb(corpse('alphaHound')),'A destroyed cart cannot absorb more souls');
   G.hero.x=a.state().wreck.x+500;G.hero.y=a.state().wreck.y;check(!a.recover(),'Trophies must be recovered near the actual wreck');
   // loadGameData replaces the hero; use the current object from here onward.
   G.hero.x=a.state().wreck.x;G.hero.y=a.state().wreck.y;check(a.recover(),'The Necromancer can recover trophies from the wreck');
   check(!a.rebuild(),'Rebuilding requires returning to the Necropolis');G.hero.x=G.base.x;G.hero.y=G.base.y;
   const gold=G.gold,price=a.rebuildCost(a.state());check(a.rebuild()&&G.gold===gold-price&&a.state().heads.length===4,'Rebuilding restores the trophy cart for gold without losing heads');
   check(a.rebuildCost(a.state())>price,'Subsequent rebuilds become more expensive');
   ready();const target=corpse('alphaHound');setSel([a.cart()]);G.selC=target;updateHUD();
   check(!!document.getElementById('soulCorpseAbsorb')&&!document.getElementById('soulCartDetails'),'Selecting a corpse after the cart shows the corpse choice instead of overwriting it with cart details');
   document.getElementById('soulCartButton').click();a.refresh();
   const consume=document.querySelector(`[data-absorb="${target.reliquaryCorpseId}"]`),prior=a.sum(a.state());
   corpses.unshift({type:'shambler',x:G.hero.x,y:G.hero.y,t:10});consume.click();
   check(!corpses.includes(target)&&a.sum(a.state())===prior+1,'The actual Absorb button consumes its chosen corpse even when corpse indices shift');
   const enormous={heads:Object.keys(a.traits).map(key=>({key,count:10000})),active:['gravelord','rotKing','plagueMother']};
   check(a.radius(enormous)<=360&&a.value(enormous,'rotKing')<=.12&&a.value(enormous,'gravelord')<=.2,'Absorption has bounded aura growth and passive strengths');
   G.hero.level=4;recalcHero();G.hero.mana=G.hero.st.maxMana;G.hero.cds.revive=0;const tooEarly={type:'boss',t:250,x:G.hero.x,y:G.hero.y,snap:{type:'gravelord'}};corpses.push(tooEarly);
   check(!a.absorb(tooEarly),'Absorption remains locked below Necromancer level five');
   return {out,carry};
  });result.out.forEach(c=>console.log('PASS '+c));
  await page.goto('http://127.0.0.1:8768/?act=2');await page.waitForFunction(()=>window.__game?.soulCart,null,{timeout:90000});
  const transfer=await page.evaluate(carry=>{
   newGame(false,831);chooseDoctrine('commander');G.a2carry=carry;startGame(20,65);G.paused=true;
   const a=__game.soulCart;
   if(a.state().heads.length!==4||!a.cart())throw Error('Cart failed to transfer to Act II');
   __game.siege.nextStronghold();startGame(20,65);G.paused=true;
   if(a.state().heads.length!==4||units.filter(u=>!u.dead&&u.soulCart).length!==1)throw Error('Cart failed between strongholds');
   const doomed=a.cart();killU(doomed);const data=act2Carry();if(!data.reliquary.recovered||data.reliquary.wreck)throw Error('Old-map wreck cannot be rebuilt after marching');
   return true;
  },result.carry);assert(transfer);console.log('PASS Cart and trophies transfer into Act II and between strongholds; marching recovers old-map wrecks');
  assert.deepEqual(errors,[]);console.log(result.out.length+1+' soul-cart checks passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
