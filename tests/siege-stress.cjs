// Synthetic CPU/render workload. This is not a hardware FPS guarantee.
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
(async()=>{
  const server=http.createServer((req,res)=>{
    const name=new URL(req.url,'http://localhost').pathname,file=path.resolve(root,'.'+(name==='/'?'/index.html':name));
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)){res.writeHead(404).end();return;}
    res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':'text/html');fs.createReadStream(file).pipe(res);
  });
  await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
  try{
    browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
    const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];
    page.on('pageerror',e=>{errors.push(String(e));console.error(e);});
    await page.goto(`http://127.0.0.1:${server.address().port}/?act=2`);
    await page.waitForFunction(()=>!!window.__game?.siege,null,{timeout:60000});
    console.log('Waiting for the real sprite atlases to finish decoding');
    await page.waitForFunction(()=>sprReady,null,{timeout:180000});
    console.log('Sprite atlases ready');
    const report=await page.evaluate(()=>{
      newGame(false,12345);chooseDoctrine('commander');startGame(20,65);G.paused=true;$('ov').style.display='none';
      const api=window.__game.siege;G.gold=100000;G.souls=100000;units=[G.hero];
      function place(u,k){u.x=(108+k%15)*T;u.y=(58+Math.floor(k/15))*T;u.rise=0;u.hp=u.maxHp||u.st.maxHp;return u;}
      const generals=[];
      for(let i=0;i<32;i++){
        const u=place(spawnMinion(i%3===0?'mage':'warrior',0,0),i);
        u.rank=i<6?16:13;u.maxHp*=8;u.hp=u.maxHp;
        if(i<6){generals.push(u);u.command={type:'siege',x:124*T,y:64*T};u.raiseClock=999;}
        else u.order={type:'amove',x:125*T,y:64*T};
      }
      for(let i=0;i<4;i++){const u=place(spawnMinion('rboss',0,0),32+i);u.bname='Veteran Boss';u.maxHp=10000;u.hp=u.maxHp;u.order={type:'amove',x:125*T,y:64*T};}
      for(let i=0;i<120;i++){const u=api.spawnRecruit(i%3===0?'mage':'warrior',0,0,'general',generals[Math.floor(i/20)]);place(u,36+i);u.maxHp*=5;u.hp=u.maxHp;u.order={type:'amove',x:125*T,y:64*T};}
      for(let i=0;i<60;i++){const u=api.spawnRecruit(i%3===0?'mage':'warrior',0,0,'barracks');place(u,156+i);u.maxHp*=5;u.hp=u.maxHp;u.order={type:'amove',x:125*T,y:64*T};}
      for(let i=0;i<4;i++){const u=api.spawnEngine(i<2?'siegeTower':'assaultTank',(117+i)*T,(64+i)*T);u.rise=0;u.order={type:'attack',target:G.siege.gate};api.loadPassengers(u);}
      const slots=[];for(let y=54;y<77;y++)for(let x=126;x<145;x++)if(!bAt[I(x,y)])slots.push({x:(x+.5)*T,y:(y+.5)*T});
      zombies=zombies.filter(z=>z.siegeStructure||z.siegeGeneral);
      for(let i=1;i<api.LIMITS.enemies;i++){const p=slots[i%slots.length],z=spawnZombie(i%4===0?'spitter':'shambler',p.x,p.y,12);Object.assign(z,{siegeSoldier:true,task:'guard',homeX:p.x,homeY:p.y,orderClock:0});}
      G.siege.reserve=0;G.siege.reinforce=999;G.siege.sortie=999;
      explored.fill(1);VIS.fill(1);for(const z of zombies){z.vis=true;z.hidden=false;}
      G.fogDirty=true;centerOn(123*T,64*T);gfxSet563('medium');G.bannerT=0;$('banner').style.opacity=0;setSel([]);updateHUD();
      const start={allies:units.length-1,mobileEnemies:zombies.filter(z=>!z.siegeStructure).length,structures:zombies.filter(z=>z.siegeStructure).length};
      function measure(speed){
        G.paused=false;G.speed=speed;
        const samples=[];
        for(let i=0;i<56;i++){
          const t0=performance.now();for(let j=0;j<speed;j++)update(1/60);const t1=performance.now();
          render();drawMini(G.time);if(i%6===0)updateHUD();const t2=performance.now();
          if(i>=8)samples.push({update:t1-t0,render:t2-t1,total:t2-t0});
        }
        const totals=samples.map(s=>s.total).sort((a,b)=>a-b),mean=k=>samples.reduce((n,s)=>n+s[k],0)/samples.length;
        return {speed,samples:samples.length,meanUpdateMs:mean('update'),meanRenderMs:mean('render'),meanFrameWorkMs:mean('total'),medianFrameWorkMs:totals[Math.floor(totals.length*.5)],p95FrameWorkMs:totals[Math.floor(totals.length*.95)]};
      }
      const one=measure(1),three=measure(3);G.paused=true;render();
      return {kind:'Synthetic headless Chromium frame workload; excludes browser scheduling and input latency',spritesReady:sprReady,lowMemorySprites:SPR_LOW,graphics:GFX563.tier,viewport:[innerWidth,innerHeight],start,end:{allies:units.length-1,mobileEnemies:zombies.filter(z=>z.alive&&!z.siegeStructure).length},one,three,routeCacheSize:api.routeCacheSize};
    });
    if(errors.length)throw Error(errors.join('\n'));
    fs.writeFileSync(path.join(root,'act2-benchmark.json'),JSON.stringify(report,null,2)+'\n');
    await page.screenshot({path:path.join(root,'act2-battle-preview.png'),timeout:30000});
    console.log(JSON.stringify(report,null,2));
  }finally{if(browser)await browser.close();await new Promise(r=>server.close(r));}
})().catch(e=>{console.error(e);process.exitCode=1;});
