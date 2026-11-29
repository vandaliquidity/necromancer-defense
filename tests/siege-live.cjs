const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];
  page.on('pageerror',e=>{errors.push(String(e));console.error(e);});
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text());}});
  await page.goto('http://127.0.0.1:8768/?act=2');
  await page.waitForFunction(()=>!!window.__game?.siege,null,{timeout:60000});
  await page.evaluate(()=>{
   window.liveFrames=0;window.flowStarts=0;window.longestUpdate=0;
   const fs=flowStart563;flowStart563=function(){window.flowStarts++;return fs();};
   const up=update;update=function(dt){const t=performance.now();const result=up(dt);window.longestUpdate=Math.max(window.longestUpdate,performance.now()-t);return result;};
   const loop=()=>{window.liveFrames++;requestAnimationFrame(loop);};requestAnimationFrame(loop);
  });
  await page.click('#siegeBegin');
  const p=await page.evaluate(()=>({x:21.5*T-cam.x,y:66.5*T-cam.y}));
  await page.mouse.click(p.x,p.y);
  // Leave the real frame loop running: pausing here hid the startup bug.
  await page.waitForFunction(()=>G.time>=3&&window.liveFrames>=30,null,{timeout:20000});
  const initial=await page.evaluate(()=>({time:G.time,frames:window.liveFrames,flowStarts:window.flowStarts,longestUpdateMs:window.longestUpdate}));
  assert.equal(initial.flowStarts,0,'Siege startup does not build the unused Act I flow field');
  assert(initial.longestUpdateMs<500,'No multi-second update after deployment');
  console.log('PASS Live deployment continues rendering and simulating',initial);
  await page.click('#build [data-t="barracks"]');
  const before=await page.evaluate(()=>{
   for(let ty=70;ty<76;ty++)for(let tx=22;tx<31;tx++)if(canPlace('barracks',tx,ty))return {buildings:buildings.length,time:G.time,x:((tx+1.5)*T-cam.x)*cam.z,y:((ty+1.5)*T-cam.y)*cam.z};
   throw Error('No legal barracks site in the foothold');
  });
  await page.mouse.click(before.x,before.y);
  await page.waitForFunction(n=>buildings.length===n+1,before.buildings,{timeout:5000});
  await page.waitForFunction(t=>G.time>t+1,before.time,{timeout:10000});
  assert.equal(await page.evaluate(()=>window.flowStarts),0,'Later building placement also avoids the wave flow field');
  console.log('PASS Live simulation continues after a second building');
  await page.keyboard.press('Control+Shift+S');
  const saved=await page.evaluate(()=>JSON.parse(localStorage.getItem(SKEY('quick'))).G.time);
  await page.keyboard.press('Control+Shift+L');
  console.log('After load',await page.evaluate(()=>({time:G.time,paused:G.paused,mode:G.mode,prof:G.prof})));
  await page.waitForFunction(t=>G.time>t+1,saved,{timeout:20000});
  assert.equal(await page.evaluate(()=>window.flowStarts),0,'Campaign load does not rebuild the wave flow field');
  console.log('PASS Saved campaign resumes without hanging');
  const legacy=await page.evaluate(()=>{
   G.paused=true;
   flowStart563();flowRun563(0);
   const job=FJ563;if(!job)throw Error('Expected a partially completed field on the large map');
   const keys=FHK563.slice(0,job.n),values=FHV563.slice(0,job.n);
   findPath(G.hero.x,G.hero.y,35*T,60*T);
   if(FJ563!==job||keys.some((v,i)=>v!==FHK563[i])||values.some((v,i)=>v!==FHV563[i]))throw Error('A* overwrote the pending flow-field heap');
   const t=performance.now();while(FJ563&&performance.now()-t<2000)flowRun563(5);
   if(FJ563)throw Error('Large-map flow field did not complete within the watchdog');
   if(FD[tileAt(G.base.x,G.base.y)]!==0)throw Error('Completed field lost its base source');
   return {largeMapFlowMs:performance.now()-t,separateHeaps:true};
  });
  console.log('PASS Legacy flow field completes; A* preserves pending jobs',legacy);
  assert.deepEqual(errors,[],'No browser errors');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
