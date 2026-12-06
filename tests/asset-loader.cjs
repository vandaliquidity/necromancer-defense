const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1366,height:768}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  let release;const wait=new Promise(r=>release=r);
  await page.route('**/sprites56.js*',async route=>{await wait;await route.continue();});
  await page.goto('http://127.0.0.1:8768/?lowmem=1',{waitUntil:'domcontentloaded'});
  assert(await page.locator('#boot56').isVisible());assert(await page.evaluate(()=>__assetGate.blocked&&!sprReady&&!!document.elementFromPoint(innerWidth/2,innerHeight/2)?.closest('#boot56')));
  console.log('PASS Initial full-screen loading blocks unfinished menu sprites and clicks');
  release();await page.waitForFunction(()=>__assetGate.ready,null,{timeout:120000});assert(await page.evaluate(()=>sprReady&&__assetGate.pending===0));assert(!await page.locator('#boot56').isVisible());
  console.log('PASS Loading only finishes after sprite decoding and all requested artwork settle');
  let releaseLate;const late=new Promise(r=>releaseLate=r);
  await page.route('**/menu-battlefield.webp?delayed=1',async route=>{await late;await route.continue();});
  const before=await page.evaluate(()=>{newGame(false,831);chooseDoctrine('commander');startGame(60,48);$('ov').style.display='none';tutStop(true);G.wave=0;G.counting=false;G.emitters=[];G.paused=false;const im=window.testLateArt=new Image();im.src='assets/campaign/menu-battlefield.webp?delayed=1';return G.time;});
  await page.waitForTimeout(350);assert(await page.locator('#boot56').isVisible());assert.equal(await page.evaluate(()=>G.time),before);assert.equal(await page.evaluate(()=>G.paused),false);
  releaseLate();await page.waitForFunction(()=>__assetGate.ready,null,{timeout:60000});await page.waitForFunction(t=>G.time>t,before,{timeout:10000});
  console.log('PASS Later model loads show the same screen and freeze combat without changing manual pause');
  await page.route('**/missing-model.webp',r=>r.fulfill({status:404,body:''}));await page.evaluate(()=>{const im=window.testMissingArt=new Image();im.src='assets/campaign/missing-model.webp';});
  await page.waitForFunction(()=>__assetGate.failures.length>0,null,{timeout:10000});assert(await page.locator('#assetReload').isVisible());assert(await page.locator('#boot56').isVisible());
  console.log('PASS Failed art stays covered with a reload action instead of exposing fallback shapes');assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
