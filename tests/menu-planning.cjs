const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto((process.env.GAME_URL||'http://127.0.0.1:8768')+'/?lowmem=1');await page.waitForFunction(()=>window.__game?.mainMenu&&window.__game?.plannedOrders&&window.__assetGate?.ready,null,{timeout:120000});
  const layout=await page.evaluate(()=>{const n=$('mainMenuNav').getBoundingClientRect(),c=$('menuBattle').getBoundingClientRect(),title=$('mainMenu').querySelector('h1');return{left:n.right<=c.left+1,canvas:$('menuBattle').width*$('menuBattle').height,titleFits:title.scrollWidth<=title.clientWidth+1};});
  assert(layout.left&&layout.titleFits);assert(layout.canvas<=1100*850);
  const before=await page.evaluate(()=>({t:G.time,units:units.length,zombies:zombies.length,clock:__game.mainMenu.clock}));await page.waitForTimeout(400);
  const after=await page.evaluate(()=>({t:G.time,units:units.length,zombies:zombies.length,clock:__game.mainMenu.clock}));
  assert(after.clock>before.clock);for(const k of ['t','units','zombies'])assert.equal(after[k],before[k]);
  assert.equal(await page.locator('#menuMotion').count(),0);await page.waitForFunction(()=>__game.mainMenu.stats.hits>0&&__game.mainMenu.stats.kills>0,null,{timeout:10000});const budget=await page.evaluate(()=>__game.mainMenu.stats);assert(budget.actors<=40&&budget.effects<=100&&budget.projectiles<=18);
  console.log('PASS Sleek left menu and autonomous combat register hits/deaths without advancing gameplay; no pause control and bounded actors/effects');
  await page.locator('#menuLoad').click();assert(await page.locator('#menu').isVisible());await page.locator('#menuX').click();
  await page.locator('#menuOptions').click();await page.locator('[data-quality="low"]').click();assert.equal(await page.evaluate(()=>GFX563.set),'low');await page.locator('#menuSettingsClose').click();
  await page.locator('#menuTutorial').click();assert(await page.locator('#ov').isVisible());await page.evaluate(()=>showOverlay('intro'));
  await page.locator('#menuNewGame').click();assert.equal(await page.locator('#ov .doc').count(),0);assert.deepEqual(await page.evaluate(()=>({doc:G.doc,mode:G.mode})),{doc:'lord',mode:'placeBase'});
  console.log('PASS Load Saves, graphics settings, tutorial and New Game use the real existing game controls');
  await page.evaluate(()=>{
   newGame(false,831);chooseDoctrine('commander');startGame(60,48);G.paused=true;$('ov').style.display='none';tutStop(true);G.wave=0;G.counting=false;G.emitters=[];zombies=[];
   for(let y=45;y<60;y++)for(let x=65;x<85;x++){HGT[I(x,y)]=0;GRV[I(x,y)]=0;RAMP[I(x,y)]=0;}
   const u=spawnMinion('warrior',70*T,52*T);u.rise=0;setSel([u]);centerOn(73*T,52*T);updateHUD();
  });
  const points=await page.evaluate(()=>{const u=G.sel[0],to=(x,y)=>({x:(x-cam.x)*cam.z,y:(y-cam.y)*cam.z});return{first:to(u.x+100,u.y),second:to(u.x+240,u.y+70),end:{x:u.x+240,y:u.y+70},start:{x:u.x,y:u.y},time:G.time};});
  await page.mouse.click(points.first.x,points.first.y,{button:'right'});await page.keyboard.down('Shift');await page.mouse.click(points.second.x,points.second.y,{button:'right'});await page.keyboard.up('Shift');
  await page.waitForTimeout(250);
  const planned=await page.evaluate(()=>({x:G.sel[0].x,y:G.sel[0].y,time:G.time,queue:G.sel[0].orderQueue.length,type:G.sel[0].order.type}));
  assert.equal(planned.x,points.start.x);assert.equal(planned.y,points.start.y);assert.equal(planned.time,points.time);assert.equal(planned.queue,1);assert.equal(planned.type,'move');
  assert.match(await page.locator('#plannedOrders').innerText(),/PAUSED/);
  const serial=await page.evaluate(()=>serializeGame());await page.evaluate(d=>{loadGameData(d);G.paused=true;const u=units.find(u=>u.orderQueue?.length);setSel([u]);updateHUD();},serial);
  assert.equal(await page.evaluate(()=>G.sel[0].orderQueue.length),1);
  await page.keyboard.press('p');await page.waitForFunction(p=>{const u=G.sel[0];return u&&dist(u.x,u.y,p.x,p.y)<15&&!u.orderQueue.length;},points.end,{timeout:20000});
  console.log('PASS Paused right-click + Shift-right-click plans two orders without motion; the queue survives save/load and executes on Resume');
  await page.keyboard.press('p');await page.evaluate(()=>{const u=G.sel[0];for(let k=0;k<20;k++)__game.plannedOrders.queue([u],'move',u.x+50+k*5,u.y);});assert.equal(await page.evaluate(()=>G.sel[0].orderQueue.length),8);
  await page.keyboard.press('h');assert.deepEqual(await page.evaluate(()=>({type:G.sel[0].order.type,queued:G.sel[0].orderQueue.length})),{type:'defend',queued:0});
  console.log('PASS Orders are capped at eight waiting steps; a new Defend command replaces the plan immediately while paused');
  const targetRefs=await page.evaluate(()=>{
   const u=G.sel[0],z=spawnZombie('shambler',u.x+250,u.y);z.rise=0;issueOrder([u],'move',u.x+60,u.y);__game.plannedOrders.queue([u],'attack',0,0,z);
   loadGameData(serializeGame());G.paused=true;const restored=units.find(v=>v.orderQueue?.length),target=restored.orderQueue[0].target;
   const linked=zombies.includes(target);target.alive=false;setSel([restored]);return linked;
  });assert(targetRefs);await page.keyboard.press('p');await page.waitForFunction(()=>!G.sel[0].orderQueue.length,null,{timeout:10000});
  console.log('PASS Queued attack targets keep their entity references through saves and are skipped if already dead');
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
