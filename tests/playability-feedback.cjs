const assert=require('node:assert/strict');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto('http://127.0.0.1:8768/?lowmem=1');await page.waitForFunction(()=>window.__game?.battleFeedback,null,{timeout:60000});
  await page.evaluate(()=>{newGame(false,831);chooseDoctrine('commander');startGame(60,48);$('ov').style.display='none';tutStop(true);G.tutRan55=0;G.paused=true;G.gold=10000;explored.fill(1);centerOn(68*T,52*T);for(let y=49;y<58;y++)for(let x=65;x<77;x++){HGT[I(x,y)]=0;GRV[I(x,y)]=0;RAMP[I(x,y)]=0;}updateHUD();});
  // Every failure is exercised through the real mouse path, without a hover prerequisite.
  const point=await page.evaluate(()=>({x:((68+1)*T-cam.x)*cam.z,y:((52+1)*T-cam.y)*cam.z}));
  const gold=await page.evaluate(()=>G.gold);
  await page.evaluate(()=>{selectBuild('spike');GRV[I(68,52)]=1;});await page.mouse.click(point.x,point.y);
  assert.match(await page.locator('#buildFeedback').innerText(),/graveyard/i);assert.equal(await page.evaluate(()=>G.gold),gold);console.log('PASS Placement: fast graveyard click reports the reason and spends no gold');
  await page.evaluate(()=>{GRV[I(68,52)]=0;placeBuilding('wall',68,52,true);selectBuild('spike');if(!G.build)selectBuild('spike');});await page.mouse.click(point.x,point.y);
  assert.match(await page.locator('#buildFeedback').innerText(),/building.*way/i);assert.equal(await page.evaluate(()=>G.gold),gold);console.log('PASS Placement: occupied click reports the obstruction and spends no gold');
  await page.evaluate(()=>{G.wave=0;G.build='spike';});await page.locator('#build [data-t="soulLance"]').click();
  assert.match(await page.locator('#buildFeedback').innerText(),/locked.*wave/i);assert.equal(await page.evaluate(()=>G.build),null);
  await page.mouse.click(point.x+150,point.y);assert.equal(await page.evaluate(()=>G.gold),gold);console.log('PASS Placement: clicking a locked tower cancels the old build tool and cannot accidentally spend on it');
  const actor=await page.evaluate(()=>{const u=spawnMinion('rboss',G.hero.x+40,G.hero.y);u.bname='Revived Brute';u.srcType='bruteMini';u.maxHp=u.hp=6000;u.rise=0;setSel([u]);G.selB=G.selC=G.selE=null;updateHUD();return true;});assert(actor);
  await page.waitForTimeout(100);const layout=await page.evaluate(()=>{const p=$('selP').getBoundingClientRect(),b=$('bottom').getBoundingClientRect();return{top:p.top,bottom:p.bottom,btop:b.top,parent:$('selP').parentElement.id,map:document.elementFromPoint(1030,500).id};});
  assert.equal(layout.parent,'bottom');assert(layout.top>=layout.btop-1);assert.equal(layout.map,'c');console.log('PASS Selection: Brute card is contained in the bottom HUD and does not intercept middle-right map clicks');
  await page.evaluate(()=>{G.build=null;G.amove=false;G.aim=null;});await page.mouse.click(point.x+150,point.y+80);
  assert.equal(await page.evaluate(()=>G.sel.length),0);console.log('PASS Selection: clicking empty terrain clears the army selection');
  await page.evaluate(()=>{G.paused=true;});await page.locator('#treeBtn').click();assert.equal(await page.evaluate(()=>G.paused&&treeOpen()),true);
  const paused=await page.evaluate(()=>G.time);await page.locator('#treeX').click();await page.waitForTimeout(250);
  assert.equal(await page.evaluate(()=>G.paused),true);assert.equal(await page.evaluate(()=>G.time),paused);console.log('PASS Pause: closing Skills preserves a pre-existing manual pause and the simulation clock stays stopped');
  await page.evaluate(()=>{G.paused=false;});await page.locator('#treeBtn').click();assert.equal(await page.evaluate(()=>G.paused),true);await page.locator('#treeX').click();
  assert.equal(await page.evaluate(()=>G.paused),false);await page.evaluate(()=>{G.paused=true;G.respite=true;G.counting=true;G.nextIn=90;});
  await page.waitForTimeout(180);const respite=await page.evaluate(()=>{const r=$('respite').getBoundingClientRect(),t=$('top').getBoundingClientRect();return{parent:$('respite').parentElement.id,bottom:r.bottom,top:t.bottom,display:getComputedStyle($('respite')).display};});
  assert.equal(respite.parent,'top');assert.notEqual(respite.display,'none');assert(respite.bottom<=respite.top+1);console.log('PASS Respite: break controls stay inside the top HUD rather than covering the base');
  const defence=await page.evaluate(()=>{G.wave=10;G.time=20;const b=placeBuilding('soulLance',74,54,true),max=b.maxHp;for(let i=0;i<20;i++)hurtP(b,max*2);const opening=b.hp/max;updateHUD();const warned=$('buildingAlert').textContent;G.time+=1;hurtP(b,max*2);const second=b.hp/max;G.time+=3.1;hurtP(b,max*2);return{opening,second,alive:b.alive,warned,lost:$('buildingAlert').textContent};});
  assert(defence.opening>.8&&defence.second>.69);assert.match(defence.warned,/Soul Lance/);assert(!defence.alive);assert.match(defence.lost,/LOST/);console.log('PASS Towers: opening burst is bounded, attack warning names the building, and sustained exposure can still destroy it');
  assert.deepEqual(errors,[]);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
