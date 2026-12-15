// Soulmark pilot: ownership cues for the baked Leviathan and the hero marker. Visual-only, never touches simulation state.
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const BASE=process.env.GAME_URL||'http://127.0.0.1:8768';
const SCENE=`(()=>{newGame(false,4242);startGame(60,48);tutStop(true);G.paused=true;G.counting=true;G.nextIn=99999;G.emitters=[];zombies=[];lairs=[];
 for(let y=30;y<75;y++)for(let x=40;x<110;x++){HGT[I(x,y)]=0;GRV[I(x,y)]=0;RAMP[I(x,y)]=0;explored[I(x,y)]=1;VIS[I(x,y)]=1;}
 G.hero.level=5;recalcHero();G.hero.mana=G.hero.st.maxMana;G.gold=9999;
 for(let ty=42;ty<=56;ty++)placeBuilding('wall',72,ty,true);
 G.hero.x=70*T;G.hero.y=49*T;window.updateCamera=()=>{};cam.z=1;
 window.SPY={paint:[],hero:0};const P=Soulmark.paint,H=Soulmark.hero;
 Soulmark.paint=function(g,z){SPY.paint.push(z.utype==='rboss'?'ally':'enemy');return P.apply(this,arguments);};
 Soulmark.hero=function(){SPY.hero++;return H.apply(this,arguments);};
 updateVision();return true;})()`;
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{}),args:['--no-sandbox']});
 const open=async q=>{const p=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];p.errors=errors;p.on('pageerror',e=>errors.push(String(e)));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await p.addInitScript(()=>{try{localStorage.setItem('necroTut53','done');}catch(e){}});await p.goto(BASE+'/'+q);
  await p.waitForFunction(()=>window.__game?.levMotion&&window.Soulmark&&__assetGate.ready,null,{timeout:240000});return p;};
 const settle=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 try{
  const p=await open('?baked=1&lowmem=0');
  await p.evaluate(SCENE);
  await p.evaluate(()=>{window.W=spawnZombie('leviathan',77*T,49*T);W.rise=0;W.face=W._bkF=Math.PI;updateVision();centerOn(W.x,W.y);});
  await p.waitForFunction(()=>{__assetGate.tick();return __baked2.IMG['leviathan_0.webp'];},null,{timeout:120000});
  // 1. hostile approach
  await settle(p);let s=await p.evaluate(()=>({spy:SPY.paint.slice(-2),owner:__baked2.lastBossOwner,hero:SPY.hero}));
  assert(s.spy.length&&s.spy.every(x=>x==='enemy'));assert.equal(s.owner,'enemy');assert(s.hero>0);
  console.log('PASS Hostile Leviathan gets the amber enemy mark; hero marker drawn');
  // purity: drawing with and without Soulmark leaves simulation state identical
  const pure=await p.evaluate(()=>{const snap=()=>JSON.stringify([W.x,W.y,W.hp,W.face,W.rise,G.hero.x,G.hero.mana,G.time,zombies.length,units.length]);const a=snap();window.soulmarkOff=false;render();const b=snap();window.soulmarkOff=true;render();const c=snap();window.soulmarkOff=false;return a===b&&b===c;});
  assert(pure);console.log('PASS Rendering with Soulmark on or off writes no simulation state');
  // 2. damage stages keep the old atlas selection and keep the mark
  const st=await p.evaluate(async()=>{const out=[];for(const f of [1,.5,.2]){W.hp=W.maxHp*f;SPY.paint.length=0;render();out.push([f,__baked2.lastBossFile,SPY.paint.length>0]);}W.hp=W.maxHp;return out;});
  assert.deepEqual(st.map(x=>x[1]),['leviathan_0.webp','leviathan_1.webp','leviathan_2.webp']);assert(st.every(x=>x[2]));
  console.log('PASS Three damage stages still pick atlas 0/1/2 and each keeps the mark');
  // 3. corpse + failed casts
  const fail=await p.evaluate(()=>{hurtZ(W,1e6,'hero',true,G.hero);update(1/30);SPY.paint.length=0;render();const out={corpse:corpses.filter(c=>c.type==='boss').length,paintedCorpse:SPY.paint.length};
   const h=G.hero;h.x=W.x-90;h.y=W.y+10;
   h.level=4;recalcHero();h.mana=h.st.maxMana;let m0=h.mana;castRevive(h);out.lowLevel={revived:units.filter(u=>u.utype==='rboss').length,mana:h.mana===m0,corpse:corpses.length};
   h.level=5;recalcHero();h.mana=h.st.maxMana*.5;m0=h.mana;castRevive(h);out.lowMana={revived:units.filter(u=>u.utype==='rboss').length,mana:h.mana===m0,corpse:corpses.length};
   return out;});
  assert.equal(fail.corpse,1);assert.equal(fail.paintedCorpse,0);assert.deepEqual(fail.lowLevel,{revived:0,mana:true,corpse:1});assert.deepEqual(fail.lowMana,{revived:0,mana:true,corpse:1});
  console.log('PASS Corpse remains; Lv4 and low-mana casts fail without spending mana or consuming the corpse');
  // 4. valid revive, once
  const rv=await p.evaluate(()=>{const h=G.hero;h.mana=h.st.maxMana;recalcHero();h.mana=h.st.maxMana;const before=G.revived||0;castRevive(h);const R=units.filter(u=>u.utype==='rboss');window.R=R[0];const m1=h.mana;castRevive(h);
   return{n:R.length,rise:R[0]&&R[0].rise,mana:m1,revived:(G.revived||0)-before,again:units.filter(u=>u.utype==='rboss').length,src:R[0]&&R[0].srcType,corpses:corpses.filter(c=>c.type==='boss').length};});
  assert.deepEqual(rv,{n:1,rise:1.2,mana:0,revived:1,again:1,src:'leviathan',corpses:0});
  console.log('PASS Valid Revive Boss: one rboss, mana spent once, rise 1.2, second cast cannot duplicate it');
  await p.evaluate(()=>{SPY.paint.length=0;});await settle(p);
  const ally=await p.evaluate(()=>({spy:SPY.paint.slice(-2),owner:__baked2.lastBossOwner}));
  assert(ally.spy.length&&ally.spy.every(x=>x==='ally'));assert.equal(ally.owner,'revived');
  console.log('PASS Revived boss is painted as ally (mint) while rising');
  // 5. first attack as ally, across 1x/2x/3x and pause
  const atk=await p.evaluate(()=>{for(let i=0;i<200;i++)update(1/30);R.x=77*T;R.y=50*T;const e=spawnZombie('shambler',R.x-130,R.y);e.face=0;const hp0=e.hp;let hit=false,t=0;
   for(const sp of [1,2,3]){G.speed=sp;for(let i=0;i<40;i++){update(1/30);render();if(!e.alive||e.hp<hp0)hit=true;}}G.speed=1;
   const t0=G.time;G.paused=true;render();render();return{hit,paused:G.time===t0,alive:R.hp>0};});
  assert(atk.hit&&atk.paused&&atk.alive);console.log('PASS Ally boss attacks the next enemy; 1x/2x/3x and pause run clean');
  // reduced effects, soulmarkOff
  const fx=await p.evaluate(()=>{G.fxLow=true;SPY.paint.length=0;render();const low=SPY.paint.length;G.fxLow=false;window.soulmarkOff=true;SPY.paint.length=0;SPY.hero=0;render();const off=[SPY.paint.length,SPY.hero];window.soulmarkOff=false;return{low,off};});
  assert(fx.low>0);assert.deepEqual(fx.off,[0,0]);console.log('PASS Reduced effects still mark; window.soulmarkOff=true removes every cue');
  // save/reload
  const sv=await p.evaluate(()=>{window.soulmarkOff=false;const d=serializeGame();loadGameData(d);G.paused=true;window.R=units.find(u=>u.utype==='rboss');SPY.paint.length=0;render();return{has:!!R,src:R&&R.srcType,paint:SPY.paint.slice(-2)};});
  assert(sv.has&&sv.src==='leviathan'&&sv.paint.every(x=>x==='ally')&&sv.paint.length);console.log('PASS Save/reload restores the revived boss with its ally mark');
  assert.deepEqual(p.errors,[]);await p.close();
  // classic fallbacks never touch Soulmark and never throw
  for(const q of ['?lowmem=1','?baked2=0']){const c=await browser.newPage({viewport:{width:1440,height:900}}),errs=[];c.on('pageerror',e=>errs.push(String(e)));
   await c.addInitScript(()=>{try{localStorage.setItem('necroTut53','done');}catch(e){}});await c.goto(BASE+'/'+q);await c.waitForFunction(()=>window.__game?.levMotion&&window.Soulmark,null,{timeout:240000});
   const r=await c.evaluate(SCENE+";(()=>{const W=spawnZombie('leviathan',77*T,49*T);W.rise=0;updateVision();centerOn(W.x,W.y);for(let i=0;i<5;i++)render();hurtZ(W,1e6,'hero',true,G.hero);G.hero.x=W.x-90;G.hero.mana=G.hero.st.maxMana;castRevive(G.hero);for(let i=0;i<60;i++)update(1/30);render();return{bakedOn:__baked2.on,paint:SPY.paint.length,rboss:units.filter(u=>u.utype==='rboss').length};})()");
   assert.equal(r.bakedOn,false);assert.equal(r.paint,0);assert.equal(r.rboss,1);assert.deepEqual(errs,[]);console.log('PASS '+q+' classic fallback revives and renders with no Soulmark and no errors');await c.close();}
  console.log('soulmark: all checks passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
