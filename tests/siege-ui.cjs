const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
  try{
    const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];
    page.on('pageerror',e=>errors.push(String(e)));
    await page.goto('http://127.0.0.1:8768/?act=2');await page.waitForFunction(()=>!!window.__game?.siege,null,{timeout:60000});
    await page.evaluate(()=>{newGame(false,13579);chooseDoctrine('commander');startGame(20,65);G.paused=true;setSel([units.find(window.__game.siege.general)]);updateHUD();});
    assert((await page.locator('#wave').evaluate(el=>el.parentElement.textContent)).startsWith('Stronghold'),'Header uses the RTS objective');
    await page.click('[data-command="siege"]');
    const p=await page.evaluate(()=>({x:32*T-cam.x,y:72*T-cam.y}));await page.mouse.click(p.x,p.y);
    assert(await page.evaluate(()=>G.sel[0].command.type==='siege'),'General order is placed through the command panel and battlefield');
    await page.click('#scRally');const r=await page.evaluate(()=>({x:30*T-cam.x,y:73*T-cam.y}));await page.mouse.click(r.x,r.y);
    await page.keyboard.press('f');assert(await page.evaluate(()=>G.siege.rally.x===30*T&&units.filter(u=>!u.dead&&u.utype!=='hero').every(u=>u.command?.type==='defend'||u.order.type==='regroup')),'Rally and regroup use actual map and keyboard input');
    await page.evaluate(()=>{setSel([]);G.selB=buildings.find(b=>b.type==='workshop');updateHUD();});
    await page.click('[data-train="siegeTower"]');
    assert(await page.evaluate(()=>{const b=G.selB;updateBuilding(b,.1);updateBuilding(b,23);return units.some(u=>u.utype==='siegeTower'&&u.engine);}), 'Visible production button builds a siege tower');
    await page.evaluate(()=>{
      const engine=units.find(u=>u.engine);window.__game.siege.spawnRecruit('mage',engine.x+20,engine.y,'barracks');setSel([engine]);updateHUD();
    });
    await page.click('#scLoad');assert(await page.evaluate(()=>G.sel[0].passengers.length>0),'Load button boards nearby mages');
    await page.click('#scUnload');assert(await page.evaluate(()=>!G.sel[0].passengers.length),'Unload button releases passengers');
    await page.click('#helpBtn');assert(await page.locator('#siegeHelpBack').isVisible(),'Act II has its own siege help');await page.click('#siegeHelpBack');
    const limited=await page.evaluate(()=>{
      const api=window.__game.siege;while(units.length-1<api.LIMITS.army)api.spawnRecruit('warrior',G.hero.x+100,G.hero.y+100,'barracks');
      const n=units.length;
      return spawnThrall(G.hero.x,G.hero.y,null)===null&&!summon(G.hero,'warrior',2,1)&&units.length===n;
    });assert(limited,'Secondary summons respect the shared army supply limit');
    assert(await page.evaluate(()=>JSON.parse(localStorage.getItem(SKEY('auto'))).G.siege.mission===0),'The initial foothold has an autosave');
    assert(await page.evaluate(()=>{const n=G.siege.reserve;killZ(G.siege.gate,'hero');return G.siege.breached&&G.siege.reserve<n;}),'Breaching commits real enemy reserves');
    assert(await page.evaluate(()=>{destroyBuilding(G.base);killZ(G.siege.general,'hero');killZ(G.siege.heart,'hero');showOverlay('over');return G.mode==='over'&&!G.siege.won&&!!$('siegeAutoLoad');}),'Necropolis loss prevents late victory and offers recovery');
    assert.deepEqual(errors,[],'No command, help or production runtime errors');
    console.log('PASS 12 targeted UI, army-supply and defeat-recovery checks');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
