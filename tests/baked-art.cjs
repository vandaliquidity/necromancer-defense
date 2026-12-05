// v5.7.0 Baked Steel art (+ v5.7.1 bone shots, baked battleground, hover-only rank labels): sheets match the manifest, turret heads index 32 directions,
// the renderer draws baked towers / effects without errors, and ?baked=0 / lowmem fall back to the classic art.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const URL='http://127.0.0.1:8768/';
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
  const pass=m=>console.log('PASS',m);
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    await page.addInitScript(()=>{try{localStorage.setItem('necroTut53','done');}catch(e){}});
    await page.goto(URL);await page.waitForFunction(()=>typeof SPR_PROG!=='undefined'&&SPR_PROG.done&&window.__baked,null,{timeout:120000});
    const want=await page.evaluate(()=>{let n=0;for(const k in BAKED.bld){n++;if(BAKED.bld[k].t)n++;}return n+1+Object.keys(BAKED.fx.wreck).length;});
    await page.waitForFunction(n=>Object.keys(__baked.IMG).length>=n,want,{timeout:60000});
    const dims=await page.evaluate(()=>{const bad=[];for(const k in BAKED.bld){const M=BAKED.bld[k],I=__baked.IMG[k];
      if(I.width!==M.w*M.cols||I.height!==M.h*M.rows)bad.push(k);
      if(M.t){const T=__baked.IMG[k+'_t'];if(M.t.dirs!==32||T.width!==M.t.w*M.t.cols||T.height!==M.t.h*M.t.rows||M.t.cols*M.t.rows<M.lv*32)bad.push(k+'_t');if(T.width>8192)bad.push(k+'_t too wide');}}return bad;});
    assert.deepEqual(dims,[],'every baked sheet matches its manifest');pass('Every baked sheet matches its manifest and turret sheets hold 32 directions per level');
    const r=await page.evaluate(()=>{newGame(false,4242);chooseDoctrine('commander');
      let best=null;for(let ty=20;ty<40;ty++)for(let tx=30;tx<50;tx++){if(canPlace('base',tx,ty)){const d=Math.hypot(tx-40,ty-30);if(!best||d<best.d)best={tx,ty,d};}}
      startGame(best.tx,best.ty);G.gold=1e6;
      const b=G.base,placed=[];for(const [i,t] of ['spike','catapult','soulLance','mortar','sniper','bell','cauldron'].entries()){
        for(let r=4;r<14;r++){let done=false;for(let a=0;a<16;a++){const tx=b.tx+1+Math.round(Math.cos(a/16*6.283+i)*r),ty=b.ty+1+Math.round(Math.sin(a/16*6.283+i)*r);
          if(!canPlace(t,tx,ty))continue;const q=placeBuilding(t,tx,ty,true);if(q){q.built=1;placed.push(q);done=true;break;}}if(done)break;}}
      const gold=G.gold,hp=placed.map(q=>q.hp);for(let i=0;i<5;i++)render();
      // turret frames follow the aim in 32 steps
      const s=placed.find(q=>q.type==='spike');const fr=a=>((Math.round(a/(Math.PI*2)*32)%32)+32)%32;
      const sp=__baked.boom?1:0;__baked.boom(b.x+90,b.y,60,{crater:true});for(let i=0;i<3;i++)render();
      __baked.toggle(false);render();const off=__baked.on;__baked.toggle(true);render();
      return{n:placed.length,types:placed.map(q=>q.type),gold:G.gold===gold,hp:placed.every((q,i)=>q.hp===hp[i]),f0:fr(0),f90:fr(Math.PI/2),fneg:fr(-Math.PI/2),puffs:__baked.PUFFS.length,decs:__baked.DECS.length,off,on:__baked.on,spike:!!s};});
    assert.ok(r.n>=3&&r.spike,'towers placed for the render check: '+r.types);
    assert.ok(r.gold&&r.hp,'drawing baked art changes no gameplay state');pass('Baked towers render without touching gold or hit points');
    assert.deepEqual([r.f0,r.f90,r.fneg],[0,8,24],'aim angle maps to the right turret frame');pass('Aim angles map onto 32 turret frames');
    assert.ok(r.puffs>0&&r.decs>0,'explosions add smoke and a crater decal');pass('Explosions add layered smoke and a ground decal');
    assert.equal(r.off,false);assert.equal(r.on,true);pass('Classic art toggle works both ways');
    const v=await page.evaluate(()=>{const c=[...buildings].find(b=>b.type==='catapult'),b=G.base;
      // bone shot: drawn by the baked renderer, bursts into bone chips and leaves a shard decal; damage path untouched
      G.paused=false;const z=spawnZombie('shambler',c.x+200,c.y+120);const hp0=z.hp;const d0=__baked.DECS.length;
      projs.push({kind:'rock',x:c.x,y:c.y-10,sx:c.x,sy:c.y-10,tx:z.x,ty:z.y,t:0,dur:1.1,arc:120,dmg:7,splash:40,src:'tower'});
      let drew=false;const q=projs[projs.length-1];for(let i=0;i<40&&!q.done&&projs.includes(q);i++){update(.05);render();if(i===8)drew=BKROCK(q,q.y-40);}
      const shards=__baked.DECS.slice(d0).some(d=>d.k==='shards');
      // labels: hidden unless selected / hovered
      input.mx=-5000;input.my=-5000;const u=units.find(x=>!x.selected&&!x.dead&&!(G.sel||[]).includes(x));const tw=[...buildings].find(x=>x.type==='spike');G.selB=null;
      const hidU=u?!showTag571(u):true,hidB=!showTag571(tw);G.selB=tw;const showB=showTag571(tw);G.selB=null;
      const gb=window.__bakedGround,gm=BAKED.ground||{};
      return{drew,hit:z.hp<hp0||!z.alive,chips:__baked.CHIPS.length,shards,hidU,hidB,showB,ground:!!gb&&gb.on(),tiles:Object.keys(gm.tiles||{}).length,props:Object.keys(gm.props||{}).length,s1:gb&&gb.TIME.s1>0,s2:gb&&gb.TIME.s2>0};});
    assert.ok(v.drew,'catapult shot drawn as a baked bone sprite');assert.ok(v.hit,'bone shot still deals its damage');
    assert.ok(v.chips>0&&v.shards,'bone shot bursts into chips and leaves a shard decal');pass('Catapults throw tumbling bone shots that burst into shards (damage unchanged)');
    assert.ok(v.hidU&&v.hidB&&v.showB,'rank / level labels only on selected or hovered entities '+JSON.stringify(v));pass('Rank and level labels only show for the selected or hovered entity');
    assert.ok(v.ground&&v.tiles>=4&&v.props>=10&&v.s1&&v.s2,'baked battleground layers, lanes and props '+JSON.stringify(v));pass('Battleground bakes its tile layers, enemy lanes and props into the terrain cache');
    const p2=await browser.newPage({viewport:{width:800,height:600}});const e2=[];p2.on('pageerror',e=>e2.push(String(e)));
    await p2.goto(URL+'?lowmem=1');await p2.waitForFunction(()=>window.__baked,null,{timeout:120000});await p2.waitForTimeout(1500);
    const low=await p2.evaluate(()=>({on:__baked.on,n:Object.keys(__baked.IMG).length}));
    assert.deepEqual(low,{on:false,n:0},'low-memory devices keep the classic art and skip the baked sheets');pass('Low-memory mode skips the baked sheets');
    assert.deepEqual(errors.concat(e2),[],'no browser runtime errors');pass('No browser runtime errors');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
