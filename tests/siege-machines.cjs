const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];
  page.on('pageerror',e=>{errors.push(String(e));console.error(e);});
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text());}});
  await page.goto('http://127.0.0.1:8768/?act=2');await page.waitForFunction(()=>window.__game?.engineArt?.ready,null,{timeout:60000});
  const checks=await page.evaluate(async()=>{
   newGame(false,42424);chooseDoctrine('commander');startGame(20,65);G.paused=true;
   const api=window.__game.siege,art=window.__game.engineArt,passed=[],check=(ok,label)=>{if(!ok)throw Error(label);passed.push(label);};
   const towers=zombies.filter(z=>z.siegeStructure==='tower'),gate=G.siege.gate;
   check(towers.length===6&&gate.maxHp===30000,'Stronghold has six towers and a substantially tougher gate');
   const approach={x:gate.x-gate.size*T/2-35,y:gate.y};
   check(towers.filter(z=>dist(z.x,z.y,approach.x,approach.y)<z.weaponRange).length>=2,'At least two defensive towers cover the main gate approach');
   check(zombies.filter(z=>z.fortressGuard).length===54&&zombies.filter(z=>z.fortressGuard&&z.post).length===54&&zombies.filter(z=>z.fortressGuard).every(z=>z.maxHp>z.def.hp*1.5),'The fortress garrison (42 posted defenders plus the 12-strong standard guard) has dedicated strengthened defenders');
   check(zombies.filter(z=>z.siegeStructure).every(z=>{
    for(let y=z.ty;y<z.ty+z.size;y++)for(let x=z.tx;x<z.tx+z.size;x++)if(bAt[I(x,y)]?.siegeEnemy!==z)return false;return true;
   }),'Layered defences have distinct collision footprints');
   const heart=G.siege.heart;let hp=heart.hp;hurtZ(heart,1000,'none',true);
   const shielded=hp-heart.hp;G.siege.battery.alive=false;hp=heart.hp;hurtZ(heart,1000,'none',true);const exposed=hp-heart.hp;G.siege.battery.alive=true;heart.hp=heart.maxHp;
   check(shielded===62.5&&exposed===250,'Destroying the soul battery removes the throne’s stronger ward');
   const save=serializeGame();save.G.siege.defenceVersion=1;const savedGate=save.L.z.find(z=>z.siegeStructure==='gate');savedGate.hp=2000;savedGate.maxHp=4000;
   loadGameData(JSON.parse(JSON.stringify(save)));G.paused=true;
   check(G.siege.gate.hp===15000&&G.siege.defenceVersion===3,'Existing saves gain stronger defences while preserving damage percentage');
   loadGameData(JSON.parse(JSON.stringify(serializeGame())));G.paused=true;check(G.siege.gate.hp===15000,'Reloading does not apply the strength upgrade twice');
   const wall=zombies.find(z=>z.alive&&z.siegeStructure==='wall'&&!z.cracked),siege=api.spawnEngine('siegeTower',wall.x-160,wall.y);
   G.souls=100;siege.order={type:'attack',target:wall};siege.cd=0;
   const hp0=wall.hp;updateUnit(siege,.05);for(let i=0;i<30;i++)for(const p of projs)if(!p.done)updateProj(p,.05);
   check(wall.hp<hp0&&wall.alive,'An independent siege cannon damages a reinforced wall without deleting it in one shot');
   for(let shot=0;shot<60&&wall.alive;shot++){siege.cd=0;updateUnit(siege,.05);for(let i=0;i<30;i++)for(const p of projs)if(!p.done)updateProj(p,.05);}
   check(!wall.alive&&G.siege.breached,'Dedicated siege fire can still open a breach');
   killU(siege);
   const emptyTower=api.spawnEngine('siegeTower',1070,2220),emptyTank=api.spawnEngine('assaultTank',1310,2230),loadedTower=api.spawnEngine('siegeTower',1070,2470),loadedTank=api.spawnEngine('assaultTank',1310,2480);
   for(const u of [emptyTower,emptyTank,loadedTower,loadedTank]){u.face=Math.PI/4;u.rise=0;u.order={type:'hold'};}
   for(let i=0;i<6;i++)api.spawnRecruit('mage',loadedTower.x+20,loadedTower.y+i*3,'barracks');
   for(let i=0;i<8;i++)api.spawnRecruit('warrior',loadedTank.x+20,loadedTank.y+i*3,'barracks');
   api.loadPassengers(loadedTower);api.loadPassengers(loadedTank);
      window.machinePreview={loadedTower,loadedTank};
   check(loadedTower.passengers.length===6&&loadedTank.passengers.length===8,'Detailed machines display the actual six mages and eight skeleton passengers');
      check(Array.from({length:8},(_,i)=>{
       const unit={...loadedTank,face:i*Math.PI/4},seats=Array.from({length:8},(_,k)=>art.crewPosition(unit,k));
       return seats.filter(s=>s.rail===0).length===4&&seats.filter(s=>s.rail===1).length===4&&new Set(seats.map(s=>s.x.toFixed(2)+','+s.y.toFixed(2))).size===8&&seats.every(s=>s.y<unit.y-12);
      }).every(Boolean),'Every tank facing keeps four distinct soldiers on each raised exterior ledge');
      check(Array.from({length:8},(_,i)=>{
       const unit={...loadedTower,face:i*Math.PI/4},seats=Array.from({length:6},(_,k)=>art.crewPosition(unit,k));
       return seats.filter(s=>s.rail===0).length===3&&seats.filter(s=>s.rail===1).length===3&&Math.max(...seats.map(s=>s.y))-Math.min(...seats.map(s=>s.y))>25;
      }).every(Boolean),'Every tower facing keeps three mages in each balcony');
      const target=spawnZombie('shambler',loadedTower.x+90,loadedTower.y,1);hashAdd(zh,target);
      const mage=loadedTower.passengers[0];mage.cd=0;const shots=projs.length;updateUnit(mage,.05);
      check(projs.length>shots&&projs[projs.length-1].y<loadedTower.y-40,'Mounted mages fire from the balcony rather than the vehicle’s wheels');
      target.alive=false;projs=[];
   check(Array.from({length:8},(_,i)=>art.direction({face:i*Math.PI/4})===i).every(Boolean),'All eight facing directions select the corresponding artwork');
   check(uTop(loadedTower)>140&&uTop(loadedTank)>100,'Health bars are positioned above the new silhouettes');
   check(unitAt({x:loadedTower.x,y:loadedTower.y-130})===loadedTower,'The tall tower can be selected by clicking its upper body');
   const metadata=await fetch('assets/siege/atlas.json').then(r=>r.json());let decoded=0;
   for(const entry of Object.values(metadata.units)){const im=new Image();im.src='assets/siege/'+entry.file;await im.decode();decoded+=im.width*im.height*4;const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const g=c.getContext('2d');g.drawImage(im,0,0);const alpha=g.getImageData(0,0,1,1).data[3];check(alpha===0,'Packed '+entry.file+' has a clear background');}
   check(decoded===4*1024*1024,'Both directional atlases fit a four-megabyte decoded image budget');
   G.hero.x=1000;G.hero.y=2330;G.bannerT=0;$('banner').style.opacity=0;updateVision();centerOn(1110,2320);setSel([loadedTower]);updateHUD();render();
   check(art.draws>=4,'The battlefield renderer uses the new artwork for all four machines');
   return passed;
  });
  checks.forEach(c=>console.log('PASS '+c));
  await page.waitForFunction(()=>sprReady,null,{timeout:180000});
  await page.evaluate(()=>{G.paused=true;parts=[];rings=[];marks=[];texts=[];FX54.length=0;updateVision();render();});
  await page.waitForTimeout(650);
  await page.screenshot({path:path.resolve(__dirname,'../act2-machines-preview.png'),timeout:30000});
  await page.screenshot({path:path.resolve(__dirname,'../act2-machines-closeup.png'),clip:{x:650,y:130,width:500,height:520},timeout:30000});
  const sheets=await page.evaluate(()=>{
   const result=[];
   for(const [name,source]of Object.entries(window.machinePreview)){
    const c=document.createElement('canvas');c.width=1280;c.height=640;const g=c.getContext('2d'),saved=ctx;ctx=g;
    try{
     g.fillStyle='#211e29';g.fillRect(0,0,c.width,c.height);
     for(let i=0;i<8;i++){
      g.fillStyle='#c8baa4';g.font='15px Georgia';g.textAlign='center';g.fillText(['E','SE','S','SW','W','NW','N','NE'][i],i%4*320+160,Math.floor(i/4)*320+26);
      drawMinion({...source,x:i%4*320+160,y:Math.floor(i/4)*320+275,face:i*Math.PI/4,selected:false,flash:0},0);
     }
    }finally{ctx=saved;}
    result.push({name,png:c.toDataURL('image/png').split(',')[1]});
   }return result;
  });
  for(const sheet of sheets)require('node:fs').writeFileSync(path.resolve(__dirname,'../act2-'+sheet.name+'-mounted.png'),Buffer.from(sheet.png,'base64'));
  assert.deepEqual(errors,[],'No artwork or siege runtime errors');console.log(checks.length+' machine/stronghold checks passed');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
