// Reproducible synthetic late-wave load, not a claim about the player's laptop or a full campaign replay.
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1366,height:768}});
  await page.goto('http://127.0.0.1:8768/?lowmem=1');await page.waitForFunction(()=>window.__game?.repairAll,null,{timeout:90000});
  await page.waitForFunction(()=>sprReady,null,{timeout:90000});
  await page.evaluate(()=>{
   newGame(false,831);chooseDoctrine('commander');startGame(60,48);G.paused=true;G.wave=17;G.counting=false;G.emitters=[];G.gold=10000;$('ov').style.display='none';tutStop(true);gfxSet563('medium');
   G.base.maxHp=G.base.hp=1e9;G.hero.maxHp=G.hero.hp=1e9;G.hero.st.maxHp=1e9;
   for(let y=42;y<65;y++)for(let x=48;x<80;x++){HGT[I(x,y)]=0;GRV[I(x,y)]=0;RAMP[I(x,y)]=0;}
   zombies=[];for(let k=0;k<400;k++){const z=spawnZombie(k%5===0?'runner':'shambler',(49+k%25)*T,(45+Math.floor(k/25))*T,3,1);z.rise=0;z.vis=true;}
   for(let k=0;k<16;k++){const u=spawnMinion(k%3===0?'mage':'warrior',(58+k%6)*T,(49+Math.floor(k/6))*T);u.rank=10;u.rise=0;}
   explored.fill(1);VIS.fill(1);centerOn(G.base.x,G.base.y);computeFlow();
  });
  const cdp=await page.context().newCDPSession(page);await cdp.send('Profiler.enable');await cdp.send('Profiler.start');
  const result=await page.evaluate(()=>{
   const samples=[];for(let k=0;k<100;k++){const t=performance.now();update(1/60);samples.push(performance.now()-t);}
   samples.sort((a,b)=>a-b);for(let k=0;k<12;k++){render();drawMini(k/60);}const r=[];for(let k=0;k<24;k++){const t=performance.now();render();drawMini(k/60);r.push(performance.now()-t);}
   const t=performance.now();for(let k=0;k<20;k++)updateHUD();
   return{synthetic:true,spritesReady:sprReady,zombies:zombies.length,units:units.length,glowCaches:[Object.keys(glowCache).length,Object.keys(glowC54).length],updateMeanMs:samples.reduce((a,b)=>a+b,0)/samples.length,updateP95Ms:samples[95],renderMeanMs:r.reduce((a,b)=>a+b,0)/r.length,hudMeanMs:(performance.now()-t)/20};
  });
  const {profile}=await cdp.send('Profiler.stop');const counts=new Map();for(const s of profile.samples||[])counts.set(s,(counts.get(s)||0)+1);
  result.cpu=profile.nodes.filter(n=>counts.has(n.id)).sort((a,b)=>counts.get(b.id)-counts.get(a.id)).slice(0,12).map(n=>({fn:n.callFrame.functionName,line:n.callFrame.lineNumber+1,samples:counts.get(n.id)}));
  console.log(JSON.stringify(result,null,2));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
