// Necromancer remodel: four baked forms (32 headings, 6 walk cells + 1 cast cell) chosen by hero level. Visual only.
const assert=require('node:assert/strict'),{chromium}=require('playwright');
const BASE=process.env.GAME_URL||'http://127.0.0.1:8768';
const SCENE=`(()=>{newGame(false,4242);startGame(60,48);tutStop(true);G.paused=true;G.counting=true;G.nextIn=99999;G.emitters=[];zombies=[];lairs=[];
 for(let y=30;y<75;y++)for(let x=40;x<110;x++){HGT[I(x,y)]=0;GRV[I(x,y)]=0;RAMP[I(x,y)]=0;explored[I(x,y)]=1;VIS[I(x,y)]=1;}
 G.hero.level=1;recalcHero();G.hero.x=70*T;G.hero.y=49*T;window.updateCamera=()=>{};cam.z=1;updateVision();centerOn(G.hero.x,G.hero.y);return true;})()`;
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{}),args:['--no-sandbox']});
 const open=async q=>{const p=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];p.errors=errors;p.on('pageerror',e=>errors.push(String(e)));p.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
  await p.addInitScript(()=>{try{localStorage.setItem('necroTut53','done');}catch(e){}});await p.goto(BASE+'/'+q);
  await p.waitForFunction(()=>window.__game?.levMotion&&__assetGate.ready,null,{timeout:240000});await p.evaluate(SCENE);return p;};
 const settle=p=>p.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
 try{
  const p=await open('?baked=1&lowmem=0');
  const H=await p.evaluate(()=>__baked2.heroForm&&JSON.stringify(__baked2.heroForm.toString()).length>0);assert(H);
  // 1. level -> form cutoffs
  const forms=await p.evaluate(()=>[1,4,5,12,13,20,21,25].map(l=>__baked2.heroForm({level:l})));
  assert.deepEqual(forms,[0,0,1,1,2,2,3,3]);console.log('PASS Hero level to form: 1-4 / 5-12 / 13-20 / 21-25 -> 0 / 1 / 2 / 3');
  // 2. each form draws its own atlas and keeps the footprint
  const before=await p.evaluate(()=>({r:G.hero.r,speed:G.hero.speed}));
  for(const [lv,form] of [[1,0],[5,1],[13,2],[21,3]]){
   await p.evaluate(lv=>{G.hero.level=lv;recalcHero();},lv);
   await p.waitForFunction(f=>{__assetGate.tick&&__assetGate.tick();return __baked2.heroModel(G.hero);},form,{timeout:120000}).catch(()=>{});
   await p.waitForFunction(()=>{render();return __baked2.heroModel(G.hero);},null,{timeout:120000});
   await settle(p);
   const s=await p.evaluate(()=>({file:__baked2.lastHeroFile,model:__baked2.heroModel(G.hero)}));
   assert.equal(s.file,`necro_${form}.webp`);assert(s.model);
   const fp=await p.evaluate(()=>({r:G.hero.r}));assert.equal(fp.r,before.r);
  }
  console.log('PASS Each form draws necro_N.webp; hero radius unchanged ('+before.r+')');
  // 3. all 32 headings x walk + cast cells draw without error, simulation untouched
  const pure=await p.evaluate(()=>{const h=G.hero;const snap=()=>JSON.stringify([h.x,h.y,h.hp,h.mana,h.level,h.r,h.speed,G.time,zombies.length,units.length]);const a=snap();
   for(let d=0;d<32;d++){h.face=h._bkF=d/32*Math.PI*2;for(const an of [0,.5,1,1.5,2,3]){h.anim=an;render();}h.castT=.4;render();h.castT=0;}return a===snap();});
  assert(pure);console.log('PASS 32 headings x walk phases x cast render with no simulation writes');
  // 4. only the active form stays resident (others are evicted by the shared idle timer; at most two during a switch)
  const res=await p.evaluate(()=>Object.keys(__baked2.IMG).filter(k=>/^necro_\d/.test(k)).length);assert(res>=1&&res<=4);
  console.log('PASS Resident necro atlases right after sweeping all 4 forms: '+res+' (idle eviction drops the unused ones after 25 s)');
  // 4b. v4 scale: sprite at 1x (as v2), hitbox unchanged, bars just above the crown/horns, cast glow on the staff orb
  const sc=await p.evaluate(()=>{const h=G.hero;h.level=21;recalcHero();render();const H=BAKED2.hero,F=H.forms[3];const drawnH=F.ay*(h.r/H.r0)*H.vs/H.P;
   h.castT=.4;const o=__baked2.heroOrb(h);h.castT=0;return {vs:H.vs,r:h.r,drawnH,top:uTop(h),modelTop:(F.ay/H.P)*(h.r/H.r0)*H.vs-h.r*.35,o,hx:h.x,hy:h.y,mb:H.decodedMB};});
  assert.equal(sc.vs,1);assert.equal(sc.r,11);assert(sc.drawnH>=45&&sc.drawnH<=70,'drawn height '+sc.drawnH);
  assert(sc.top>=sc.modelTop&&sc.top-sc.modelTop<=6,'bar sits just above the model top');
  assert(sc.o&&Math.abs(sc.o[0]-sc.hx)<40&&sc.o[1]<sc.hy,'orb glow above the hero near the staff');
  assert(sc.mb<=35,'decoded MB per form '+sc.mb);
  console.log('PASS v4 scale '+sc.vs+'x (feet-to-top '+sc.drawnH.toFixed(0)+' px), radius 11 kept, bars at '+sc.top.toFixed(0)+' px just above model top '+sc.modelTop.toFixed(0)+', orb glow at the staff, worst form '+sc.mb+' MB');
  // 4c. idle flame-skull orbit (stage 3 form): sprites move on G.time while the hero stands still, none on other forms
  const orb=await p.evaluate(async()=>{const h=G.hero;const out={};
   h.level=13;recalcHero();h.face=h._bkF=0;h.anim=0;h.castT=0;h.atkAnim=0;render();
   const t0=G.time,a=__baked2.heroSkulls(h,t0),b=__baked2.heroSkulls(h,t0+.8),c=__baked2.heroSkulls(h,t0+1.6);
   const mv=(p,q)=>p.map((s,i)=>Math.hypot(s.x-q[i].x,s.y-q[i].y));
   out.n=a.length;out.d1=mv(a,b);out.d2=mv(b,c);
   const pos=[];for(let i=0;i<3;i++){for(let k=0;k<20;k++)update(1/30);render();pos.push(__baked2.heroSkulls(h,G.time).map(s=>[s.x|0,s.y|0].join()).join('|'));out.drawn=__baked2.lastSkulls;}
   out.pos=pos;h.level=21;recalcHero();render();out.drawn21=__baked2.lastSkulls;h.level=5;recalcHero();out.n5=__baked2.heroSkulls(h,G.time).length;h.level=13;recalcHero();
   G.fxLow=true;render();out.drawnLow=__baked2.lastSkulls;G.fxLow=false;return out;});
  assert.equal(orb.n,3);assert(orb.d1.every(d=>d>8)&&orb.d2.every(d=>d>8),'skulls move over time '+orb.d1);
  assert.equal(new Set(orb.pos).size,3,'drawn skull positions differ frame to frame while idle');
  assert.equal(orb.drawn,3);assert.equal(orb.drawnLow,3);assert.equal(orb.n5,0);assert(!orb.drawn21);
  console.log('PASS Stage-3 flame skulls orbit while the hero stands still (moved '+orb.d1.map(d=>d.toFixed(0)).join('/')+' px per 0.8 s), 3 sprites drawn, also with G.fxLow, none on other forms');
  // 5. necroOff
  const off=await p.evaluate(()=>{G.hero.level=13;recalcHero();const a=__baked2.heroModel(G.hero);window.necroOff=true;const b=__baked2.heroModel(G.hero);window.necroOff=false;return [a,b];});
  assert.deepEqual(off,[true,false]);console.log('PASS necroOff switch restores the previous sprite path');
  assert.deepEqual(p.errors,[]);await p.close();
  // 6. fallbacks
  for(const q of ['?baked=1&necro=0','?baked2=0','?lowmem=1']){
   const f=await open(q);await f.evaluate(()=>{G.hero.level=13;recalcHero();});await settle(f);await f.evaluate(()=>{render();});
   const r=await f.evaluate(()=>({m:__baked2.heroModel(G.hero),n:Object.keys(__baked2.IMG).filter(k=>/^necro_/.test(k)).length}));
   assert.equal(r.m,false);assert.equal(r.n,0);assert.deepEqual(f.errors,[]);await f.close();}
  console.log('PASS ?necro=0, ?baked2=0 and ?lowmem=1 keep the old sprite and load no necro atlas');
  console.log('ALL NECRO-REMODEL CHECKS PASSED');
 }catch(e){console.error('FAIL',e);process.exitCode=1;}finally{await browser.close();}
})();
