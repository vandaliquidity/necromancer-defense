const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto('http://127.0.0.1:8768/?act=2');await page.waitForFunction(()=>window.__game?.officerTactics,null,{timeout:60000});
  await page.waitForFunction(()=>sprReady,null,{timeout:180000});
  await page.evaluate(()=>{
   newGame(false,67231);chooseDoctrine('commander');startGame(20,65);G.paused=true;G.gold=100000;G.souls=100000;
   units=[G.hero];zombies=[];G.siege.reserve=0;G.siege.think=G.siege.sortie=G.siege.reinforce=9999;for(const c of G.siege.encampments)c.cleared=true;
   const a=__game.officerTactics;
   for(let k=0;k<6;k++){
    const u=spawnMinion(k%2?'mage':'warrior',2200+(k%2)*170,2900+Math.floor(k/2)*170);u.rank=k<2?0:k<4?10:15;u.rise=0;u.order={type:'hold'};u.roleCd=9999;
    if(k>=2){a.choose(u,k%2?'frost':'bulwark');if(k>=4)a.colonel(u,k%2?'glacier':'breaker');u.officerName=k%2?'Vesper':'Cairn';u.pinned=true;u.roleCd=9999;}
   }
   const chilled=spawnZombie('fatTank',2680,2960,100),frozen=spawnZombie('shambler',2680,3170,100);
   for(const z of [chilled,frozen]){z.homeX=z.x;z.homeY=z.y;z.dmg=0;z.task='guard';}
   chilled.iceStacks=2;chilled.iceUntil=100;chilled.slow=.36;chilled.slowT=100;frozen.frozenUntil=100;frozen.iceUntil=100;
   G.hero.x=2400;G.hero.y=3350;updateVision();centerOn(2430,3050);G.bannerT=0;$('banner').style.opacity=0;parts=[];rings=[];texts=[];document.querySelectorAll('.toast').forEach(e=>e.remove());
   updateHUD();render();drawMini(0);
  });
  await page.screenshot({path:path.resolve(__dirname,'../officer-ranks-and-ice.png')});
  await page.click('#officerButton');await page.screenshot({path:path.resolve(__dirname,'../officer-roster-preview.png')});
  await page.click('#officerClose');
  const evidence=await page.evaluate(()=>{
   const a=__game.officerTactics,heavy=units.find(u=>u.specialisation==='bulwark'&&u.rank===15),frost=units.find(u=>u.specialisation==='frost'&&u.rank===15);
   heavy.x=2450;heavy.y=3080;heavy.face=heavy.rushFace=0;
   const front=[];for(let k=0;k<7;k++){const z=spawnZombie(k===3?'fatTank':'shambler',2520+(k%2)*20,3000+k*27,100);z.dmg=0;z.homeX=z.x;z.homeY=z.y;z.task='guard';front.push(z);}
   hashClear(zh);for(const z of zombies)if(z.alive)hashAdd(zh,z);a.impact(heavy);
   for(let i=0;i<3;i++){G.time+=.025;for(const z of front)updateZombie(z,.025);}
   for(let k=0;k<3;k++)a.chill(front[0],frost);updateVision();render();drawMini(G.time);
   return {airborne:front.filter(z=>z.airLeft>0).length,frozen:front.filter(z=>z.frozenUntil>G.time).length};
  });
  assert(evidence.airborne>=3,'Shield impact launches several front-rank enemies');
  await page.screenshot({path:path.resolve(__dirname,'../officer-shield-impact.png')});
  assert.deepEqual(errors,[]);console.log('PASS Live ranks, per-enemy ice, roster and shield impact render',evidence);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
