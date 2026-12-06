const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.goto('http://127.0.0.1:8768/?act=2');await page.waitForFunction(()=>window.__game?.siege,null,{timeout:60000});
  const passed=await page.evaluate(()=>{
   newGame(false,73021);chooseDoctrine('commander');startGame(20,65);G.paused=true;
   const api=__game.siege,passed=[],check=(ok,label)=>{if(!ok)throw Error(label);passed.push(label);};
   check(api.REGIONS.length===4&&new Set(api.REGIONS.map(r=>r.color)).size===4,'Four regions have distinct scenery and ground palettes');
   api.engageStronghold();const reserve=G.siege.reserve,c=api.dispatchCaravan();
   check(c&&c.escorts.length===4&&G.siege.reserve===reserve-10,'A wagon and four escorts use ten existing reserve troops');
   check(c.route.length>=2&&c.route.at(-1)[0]===G.siege.gate.x-(G.siege.gate.size/2+3)*T,'Supply route ends at the fortress approach');
   check(zombies.filter(z=>z.alive&&!z.siegeStructure).length<=api.LIMITS.enemies&&!c.wagon.boss,'Caravans respect the enemy cap and are not loot bosses');
   const origin={x:c.wagon.x,y:c.wagon.y};
   for(let k=0;k<60;k++){G.time+=.05;updateZombie(c.wagon,.05);for(const z of c.escorts)updateZombie(z,.05);}
   check(dist(c.wagon.x,c.wagon.y,origin.x,origin.y)>60,'Wagon actually follows its supply route through game navigation');
   check(c.escorts.every(z=>z.task==='escort'&&z.homeX===c.wagon.x),'Escorts follow the moving wagon');
   const data=JSON.parse(JSON.stringify(serializeGame()));loadGameData(data);G.paused=true;
   const loaded=G.siege.caravans[0];
   check(zombies.includes(loaded.wagon)&&loaded.escorts.every(z=>zombies.includes(z))&&loaded.route.length===c.route.length,'Saved convoy restores live entity references and route progress');
   const gold=G.gold,souls=G.souls,reserved=G.siege.reserve,items=gitems.length;
   killZ(loaded.wagon,'hero');
   check(loaded.status==='intercepted'&&G.gold===gold+180&&G.souls===souls+8&&G.siege.reserve===reserved,'Ambush grants supplies and permanently denies the cargo');
   check(G.siege.reinforce>=24&&G.siege.sortie>=18&&gitems.length===items,'Ambush delays the next response without adding equipment loot');
   const payout=G.gold;killZ(c.wagon,'hero');
   check(G.gold===payout&&loaded.wagon===null&&loaded.escorts.length===0,'A finished convoy cannot pay twice or retain dead graphs');
   check(G.siege.scars.some(s=>s.kind==='wagon'),'Destroyed caravan leaves a persistent wreck');
   const wall=zombies.find(z=>z.alive&&z.siegeStructure==='palisade');killZ(wall,'hero');
   check(!bAt[I(wall.tx,wall.ty)]&&G.siege.scars.some(s=>s.kind==='structure'&&s.x===Math.round(wall.x)),'Destroyed defence leaves rubble while clearing its collision footprint');
   const machine=api.spawnEngine('assaultTank',1000,2300);killU(machine);
   check(G.siege.scars.some(s=>s.kind==='machine'),'Lost allied siege machine leaves a wreck');
   const before=JSON.stringify(G.siege.scars),scar=G.siege.scars[0];
   const pixel=()=>Array.from(tg.getImageData(scar.x,scar.y+6,1,1).data).join(',');
   renderTerrain();const scarPixel=pixel();
   loadGameData(JSON.parse(JSON.stringify(serializeGame())));G.paused=true;
   check(JSON.stringify(G.siege.scars)===before&&pixel()===scarPixel,'Saved battle scars are reconstructed into terrain exactly once');
   const delivered=api.dispatchCaravan(),reserve1=G.siege.reserve,kills=G.kills,gold1=G.gold;
   check(!!delivered,'Another surviving outpost can launch a finite shipment');
   const escorts=delivered.escorts.slice();delivered.wagon.caravanWaypoint=delivered.route.length;api.caravanTick(0);
   check(delivered.status==='delivered'&&G.siege.reserve===reserve1+6&&G.kills===kills&&G.gold===gold1,'Delivery returns its escrowed cargo without kill credit or player rewards');
   check(escorts.every(z=>z.alive&&z.task==='guard'&&z.homeX===G.siege.gate.x-(G.siege.gate.size/2+3)*T),'Surviving escorts remain to defend the fortress approach');
   api.caravanTick(0);check(G.siege.reserve===reserve1+6,'Delivery credits its cargo only once');
   const legacy=JSON.parse(JSON.stringify(serializeGame()));delete legacy.G.siege.caravans;delete legacy.G.siege.scars;delete legacy.G.siege.shipmentsSent;delete legacy.G.siege.caravanClock;
   loadGameData(legacy);G.paused=true;
   check(Array.isArray(G.siege.caravans)&&Array.isArray(G.siege.scars)&&G.siege.caravanClock===35,'Earlier campaign saves gain safe defaults');
   G.siege.shipmentsSent=6;check(api.dispatchCaravan()===null,'Shipment count is finite');G.siege.shipmentsSent=0;
   G.siege.crypt.alive=false;check(api.dispatchCaravan()===null,'Destroying the raising crypt ends the supply network');G.siege.crypt.alive=true;
   const n=api.LIMITS.enemies-zombies.filter(z=>z.alive&&!z.siegeStructure).length;
   for(let k=0;k<n;k++)spawnZombie('shambler',1400+k,2000);
   check(api.dispatchCaravan()===null&&zombies.filter(z=>z.alive&&!z.siegeStructure).length===api.LIMITS.enemies,'Full battle capacity postpones caravans instead of exceeding the cap');
   return passed;
  });
  passed.forEach(p=>console.log('PASS '+p));
  assert.deepEqual(errors,[]);console.log(passed.length+' map-life checks passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
