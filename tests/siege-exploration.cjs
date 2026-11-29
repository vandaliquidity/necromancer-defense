const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];
  page.on('pageerror',e=>{errors.push(String(e));console.error(e);});
  await page.goto('http://127.0.0.1:8768/?act=2');await page.waitForFunction(()=>!!window.__game?.siege,null,{timeout:60000});
  const checks=await page.evaluate(()=>{
   newGame(false,54321);chooseDoctrine('commander');startGame(20,65);G.paused=true;
   const api=window.__game.siege,out=[];
   const check=(ok,label)=>{if(!ok)throw Error(label);out.push(label);};
   check(G.campaignTerrain&&api.LANDMARKS.length===4,'Campaign includes four named landmarks');
   check(chests.every(c=>c.siegeLoot&&c.siegeLoot.items.filter(i=>GEAR.includes(i.base)).length<=1),'Landmark caches have probabilistic, limited equipment rewards');
   check(api.LANDMARKS.every((l,i)=>G.siege.encampments.find(c=>c.id==='landmark:'+i)?.total===l.guards),'Each landmark has its own larger guarded encounter');
   const h=G.hero;h.x=60*T;h.y=60*T;
   const enemy=spawnZombie('shambler',h.x+450,h.y);updateVision();
   const memory=tileAt(enemy.x,enemy.y);
   check(enemy.vis&&VIS[memory]&&explored[memory],'Hero sees terrain and enemies well beyond the old sight radius');
   h.y=100*T;updateVision();redrawFog();
   check(!enemy.vis&&!VIS[memory]&&explored[memory]&&fogImg.data[memory*4+3]===55,'Explored terrain stays bright while enemies disappear outside current vision');
   const unknown=I(170,125);check(!explored[unknown]&&fogImg.data[unknown*4+3]===255,'Unvisited territory remains concealed');
   const shade=api.spawnRecruit('shade',75*T,75*T,'barracks');const distant=spawnZombie('shambler',shade.x+800,shade.y);
   updateVision();check(distant.vis,'Scouts reveal actual enemies at long range');
   shade.x=G.base.x;shade.y=G.base.y;
   const wall=zombies.find(z=>z.alive&&z.siegeStructure==='wall'),key=wall.tx+','+wall.ty;
   h.x=wall.x-250;h.y=wall.y;updateVision();check(!!G.siege.knownStructures[key],'Scouted enemy structures enter terrain memory');
   h.x=G.base.x;h.y=G.base.y;updateVision();
   check(!wall.vis&&!!G.siege.knownStructures[key],'Remembered structures persist without exposing current enemies');
   killZ(wall,'hero');updateVision();check(!!G.siege.knownStructures[key],'Unseen destruction does not leak through terrain memory');
   h.x=wall.x-200;h.y=wall.y;updateVision();check(!G.siege.knownStructures[key],'Revisiting updates remembered enemy structures');
   const saved=serializeGame();loadGameData(JSON.parse(JSON.stringify(saved)));G.paused=true;redrawFog();
   check(explored[memory]===1&&G.siege.knownStructures,'Exploration and structure memory survive save/load');
   const camps=api.LANDMARKS.map(l=>chests.filter(c=>Math.hypot(c.x-l.tx*T,c.y-l.ty*T)<2).length);
   loadGameData(JSON.parse(JSON.stringify(serializeGame())));G.paused=true;
   check(api.LANDMARKS.every((l,i)=>chests.filter(c=>Math.hypot(c.x-l.tx*T,c.y-l.ty*T)<2).length===camps[i]),'Loading again does not duplicate landmark rewards');
   G.hero.x=G.base.x;G.hero.y=G.base.y+150;updateVision();centerOn(39*T,62*T);G.bannerT=0;$('banner').style.opacity=0;updateHUD();render();
   return out;
  });
  checks.forEach(c=>console.log('PASS '+c));
  await page.waitForFunction(()=>sprReady,null,{timeout:180000});
  await page.evaluate(()=>{G.paused=true;updateVision();render();});
  await page.screenshot({path:path.resolve(__dirname,'../act2-exploration-preview.png'),timeout:30000});
  // Inspect the terrain itself separately from the visibility mask; no gameplay is changed.
  await page.evaluate(()=>{window.testFog=redrawFog;redrawFog=function(){const d=fogImg.data;for(let i=3;i<d.length;i+=4)d[i]=0;fogG.putImageData(fogImg,0,0);G.fogDirty=false;};G.fogDirty=true;centerOn(64*T,67*T);render();});
  await page.screenshot({path:path.resolve(__dirname,'../act2-terrain-preview.png'),timeout:30000});
  assert.deepEqual(errors,[],'No exploration/render errors');
  console.log(`${checks.length} exploration checks passed`);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
