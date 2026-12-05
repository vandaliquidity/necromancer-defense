// v5.8.0 Grave Arcana: every hero spell and the mage mini spells cast with the layered spell effects and no errors,
// the effects never change spell numbers, pools stay bounded, ?spellfx=0 turns them off, and Skeleton Mages
// cost more mana and are capped by Necromancer level (army cap unchanged).
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const URL='http://127.0.0.1:8768/';
async function boot(page,q){await page.addInitScript(()=>{try{localStorage.setItem('necroTut53','done');}catch(e){}});
  await page.goto(URL+(q||''));await page.waitForFunction(()=>typeof SPR_PROG!=='undefined'&&SPR_PROG.done&&window.__baked,null,{timeout:120000});
  await page.evaluate(()=>{newGame(false,4242);chooseDoctrine('commander');
    let best=null;for(let ty=20;ty<40;ty++)for(let tx=30;tx<50;tx++){if(canPlace('base',tx,ty)){const d=Math.hypot(tx-40,ty-30);if(!best||d<best.d)best={tx,ty,d};}}
    startGame(best.tx,best.ty);$('ov').style.display='none';G.paused=false;});}
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
  const pass=m=>console.log('PASS',m);
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
    await boot(page);
    // mage balance at the start of a run
    const m=await page.evaluate(()=>{const h=G.hero;h.tree.mage=1;const cap0=minionCap();const out={lv:h.level,cap:mageCap58(),used:magesUsed58(),mana:skillInfo('mage').mana};
      const tryc=()=>{h.mana=999;h.cds.mage=0;return doCast('mage',h.x,h.y);};
      out.blocked=tryc()===false&&magesUsed58()===out.used;h.level=7;out.cap7=mageCap58();
      let n=0;for(let i=0;i<6;i++)if(tryc())n++;out.raised=n;out.used7=magesUsed58();out.armyCap=minionCap()-cap0;
      out.caps=[1,3,4,10,19,22,40].map(l=>__game.mageCapAt58(l));h.level=1;return out;});
    assert.equal(m.mana,80,'Raise Mage costs 80 mana at rank 1 (was 50)');
    assert.deepEqual(m.caps,[1,1,2,4,7,8,8],'mage cap rises every 3 levels to 8');
    assert.ok(m.blocked&&m.cap===1&&m.used===1,'the starter mage fills the Lv1 cap and a second raise is refused without spending mana '+JSON.stringify(m));
    assert.ok(m.cap7===3&&m.used7===3&&m.raised===2,'at Lv7 the cap is 3 and raising stops there '+JSON.stringify(m));
    pass('Skeleton Mages cost 80+ mana and are capped by Necromancer level (1 → 8)');
    // every spell and skill with the effects on
    const r=await page.evaluate(async()=>{const h=G.hero;h.level=15;h.dead=false;h.st.maxHp=h.hp=1e7;G.base.maxHp=G.base.hp=1e8;G.nextIn=1e8;G.paused=false;for(const n of NODES)if(n.max)h.tree[n.id]=n.max;h.tree.madness=3;for(const u of units)if(u.utype==='mage'&&!u.temp)u.dead=true;
      const b=G.base,zs=[];for(let i=0;i<14;i++)zs.push(spawnZombie(i%5?'shambler':'fatTank',h.x+140+(i%4)*24,h.y+60+(i>>2)*22));for(const z of zs){z.rise=0;z.hp=z.maxHp=1e5;}
      const ids=['spear','frost','meteor','chain','drain','hex','plague','madness','ward','empower','raise','mage','sacrifice','cata'],res={},info0={};
      for(const id of ids)info0[id]=JSON.stringify(skillInfo(id));
      for(const id of ids){h.mana=1e4;h.cds[id]=0;if(id==='sacrifice'){spawnMinion('warrior',h.x+150,h.y+80,1);spawnMinion('warrior',h.x+20,h.y+10,1);}const s0=__spellFx.stats();let ok=false;try{ok=doCast(id,h.x+150,h.y+80);}catch(e){res[id]='ERR '+e;continue;}
        const count=()=>{const s=__spellFx.stats();return s.parts+s.ground+s.air+s.props;};let seen=count();
        for(let i=0;i<30;i++){update(.05);render();seen=Math.max(seen,count());}res[id]=ok!==false&&seen>0;}
      __spellFx.toggle(false);const off=JSON.stringify(ids.map(id=>skillInfo(id)));__spellFx.toggle(true);
      const same=ids.every(id=>info0[id]===JSON.stringify(skillInfo(id)))&&off===JSON.stringify(ids.map(id=>skillInfo(id)));
      // mage mini spells (Major rank and up)
      const mg=spawnMinion('mage',h.x+60,h.y+40,4);mg.rank=15;mg.temp=true;const c0=JSON.stringify(HFS56);
      for(let i=0;i<160;i++){update(.05);if(i%10===0)render();}const minis=JSON.stringify(HFS56)!==c0;
      let peak=0;for(let k=0;k<6;k++){for(const id of ['meteor','cata','frost','plague']){h.mana=1e4;h.cds[id]=0;try{doCast(id,h.x+150,h.y+80);}catch(e){}}for(let i=0;i<6;i++){update(.05);render();const s=__spellFx.stats();peak=Math.max(peak,s.parts);}}
      return{res,same,minis,peak};});
    const bad=Object.entries(r.res).filter(([k,v])=>v!==true);
    assert.deepEqual(bad,[],'every spell casts and draws its layered effect');pass('All 14 tree spells cast with layered effects and no errors');
    assert.ok(r.same,'spell numbers are identical with the effects on or off');pass('Spell effects never change spell mana, cooldown, damage or radius');
    assert.ok(r.minis,'a Major+ mage casts its mini spells');pass('Major+ mages cast their mini spells with the scaled-down effects');
    assert.ok(r.peak>0&&r.peak<=520,'particle pool stays within its 520 cap: '+r.peak);pass('Spell particles stay inside the pooled 520 budget under spam ('+r.peak+')');
    const p2=await browser.newPage({viewport:{width:800,height:600}});const e2=[];p2.on('pageerror',e=>e2.push(String(e)));
    await boot(p2,'?spellfx=0');const off=await p2.evaluate(()=>{const h=G.hero;h.tree.meteor=1;h.mana=1e4;doCast('meteor',h.x+100,h.y);for(let i=0;i<20;i++){update(.05);render();}return{on:__spellFx.on,s:__spellFx.stats()};});
    assert.ok(off.on===false&&off.s.parts===0&&off.s.props===0,'?spellfx=0 keeps the classic effects '+JSON.stringify(off));pass('?spellfx=0 turns the new spell effects off');
    assert.deepEqual(errors.concat(e2),[],'no browser runtime errors');pass('No browser runtime errors');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
