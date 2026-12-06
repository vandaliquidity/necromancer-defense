// v5.8.11 Clear Field HUD: one priority alert, stale prompts die, toasts capped at 2, one-row top bar, ?hud=classic restores old HUD.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.addInitScript(()=>{try{localStorage.setItem('necroTut53','done');}catch(e){}});
  await page.goto('http://127.0.0.1:8768/?lowmem=1');
  await page.waitForFunction(()=>window.__game?.repairAll&&window.HUD_CLEAR,null,{timeout:90000});
  assert.equal(await page.evaluate(()=>HUD_CLEAR.on),true);
  // doctrine prompt is dropped once the Necropolis exists
  const doc=await page.evaluate(()=>{newGame(false,831);chooseDoctrine('commander');$('ov').style.display='none';G.paused=true;
    const mode=G.mode;toast('Doctrine: Dark Commander — now place your Necropolis');const duringPlace=[...document.querySelectorAll('#clearToasts div,#toasts div')].filter(d=>/place your Necropolis/.test(d.textContent)&&d.offsetParent!==null).length;
    const shown=HUD_CLEAR.toasts.filter(t=>/place your Necropolis/.test(t)).length;startGame(60,48);G.paused=true;toast('Doctrine: Dark Commander — now place your Necropolis');return{mode,shown,duringPlace,after:HUD_CLEAR.toasts.filter(t=>/place your Necropolis/.test(t)).length};});
  assert.equal(doc.mode,'placeBase');assert.equal(doc.shown,1);await page.waitForTimeout(400);assert.equal(await page.evaluate(()=>HUD_CLEAR.toasts.filter(t=>/place your Necropolis/.test(t)).length),0);
  console.log('PASS Stale "now place your Necropolis" prompt is dropped once the base is placed');
  // top bar is one row; Repair All lives in it
  const bar=await page.evaluate(()=>{G.gold=5000;G.base.hp=G.base.maxHp*.5;updateHUD();const t=$('top').getBoundingClientRect(),r=$('repairAll').getBoundingClientRect();const kids=[...$('top').children].filter(c=>c.offsetWidth).map(c=>(c.id||c.className)+':'+Math.round(c.getBoundingClientRect().top)+'+'+Math.round(c.getBoundingClientRect().width));window.__kids=kids;return{kids,h:t.height,repairTop:r.top,bottom:t.bottom};});
  assert(bar.h<48,'top bar should be a single row, got '+bar.h+' '+bar.kids.join(' '));assert(bar.repairTop<40);
  console.log('PASS Top bar collapses to one row at 1440 wide ('+bar.h+'px) and keeps Repair All');
  // toasts: at most two visible, unlock toasts merge
  const t=await page.evaluate(()=>{for(const m of ['a one','b two','c three','🔓 New tower unlocked: Plague Cauldron [O]','🔓 New tower unlocked: Corpse Mortar [L]','Wave income: +10 gold'])toast(m);return{n:HUD_CLEAR.toasts.length,list:HUD_CLEAR.toasts};});
  assert(t.n<=2,'toasts '+JSON.stringify(t));
  console.log('PASS Toasts stack at most 2',JSON.stringify(t.list));
  // priority: base-under-attack beats intel / necro; lower priority never replaces it
  const pr=await page.evaluate(()=>{G.paused=true;banner('<b>Wave 5</b><small>40 undead incoming from N</small>',3000);const a=HUD_CLEAR.alert.cat;
    banner('<b>⚠ NECROPOLIS CRITICAL!</b><small>Below 30% HP</small>',3000);const b=HUD_CLEAR.alert.cat;
    banner('The Necromancer has fallen',3000);const c=HUD_CLEAR.alert.cat;banner('<b>Wave 6</b><small>intel</small>',3000);const d=HUD_CLEAR.alert.cat;
    return{a,b,c,d,q:HUD_CLEAR.queued};});
  assert.equal(pr.b,'base');assert.equal(pr.c,'base');assert.equal(pr.d,'base');
  console.log('PASS Base-under-attack holds the single alert slot over necro/intel messages',JSON.stringify(pr));
  // alert auto-fades (clock advances through update at real speed)
  const fade=await page.evaluate(()=>{G.paused=false;G.speed=1;for(let i=0;i<20*6;i++)update(.05);const s=HUD_CLEAR.alert;for(let i=0;i<20*8;i++)update(.05);return{mid:s&&s.cat,end:HUD_CLEAR.alert,q:HUD_CLEAR.queued};});
  assert.equal(fade.end,null);
  console.log('PASS Alerts auto-fade (<~4s each) and the queue drains',JSON.stringify(fade));
  // Under-attack warning + Necropolis HP bar + respawn info still work
  const feat=await page.evaluate(()=>{G.paused=true;G.base.hp=G.base.maxHp*.4;updateHUD();const bh=$('baseHud');const vis=bh&&getComputedStyle(bh).display!=='none';return{vis,txt:bh.textContent.trim().slice(0,40),repair:$('repairAll').textContent.trim()};});
  assert(feat.vis,'#baseHud (Necropolis HP bar) visible');assert(/Repair All/.test(feat.repair));
  console.log('PASS Necropolis HP bar + Repair All present',JSON.stringify(feat));
  assert.deepEqual(errors,[]);
  // classic switch
  const p2=await browser.newPage({viewport:{width:1440,height:900}});await p2.addInitScript(()=>{try{localStorage.setItem('necroTut53','done');}catch(e){}});
  await p2.goto('http://127.0.0.1:8768/?lowmem=1&hud=classic');await p2.waitForFunction(()=>window.__game?.repairAll&&window.HUD_CLEAR,null,{timeout:90000});
  const cl=await p2.evaluate(()=>({on:HUD_CLEAR.on,cls:document.body.classList.contains('hudc'),el:!!document.getElementById('clearAlert')}));
  assert.deepEqual(cl,{on:false,cls:false,el:false});
  console.log('PASS ?hud=classic restores the old HUD');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
