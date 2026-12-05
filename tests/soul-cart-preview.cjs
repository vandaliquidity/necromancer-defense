const assert=require('node:assert/strict'),path=require('node:path');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
  await page.goto('http://127.0.0.1:8768/?lowmem=1');await page.waitForFunction(()=>window.__game?.soulCart,null,{timeout:90000});
  await page.waitForFunction(()=>sprReady,null,{timeout:180000});
  const report=await page.evaluate(async()=>{
   newGame(false,831);chooseDoctrine('commander');startGame(60,48);G.paused=true;$('ov').style.display='none';tutStop(true);
   const h=G.hero,a=__game.soulCart;h.level=15;recalcHero();
   for(const key of ['abomination','plagueMother','gravelord','stalker','rotKing','abomination']){
    const c={type:'boss',zt:key,t:250,r:20,x:h.x+60,y:h.y,snap:{type:key,name:a.traits[key].name,maxHp:2000,dmg:50,armor:5,spd:60,r:20,cd:2}};corpses.push(c);explored[tileAt(c.x,c.y)]=1;h.mana=h.st.maxMana;h.cds.revive=0;a.absorb(c);
   }
   if(!await a.loadArt())throw Error('Artwork failed to decode');
   let bytes=0;for(const im of Object.values(a.images))bytes+=im.width*im.height*4;
   const c=a.cart();c.x=h.x+180;c.y=h.y-20;c.face=2.45;c.order={type:'hold'};
   for(const key of ['warrior','mage']){const u=spawnMinion(key,c.x-100,c.y+110);u.rank=15;u.rise=0;u.order={type:'hold'};__game.officerTactics.choose(u,key==='mage'?'frost':'bulwark');}
   explored.fill(1);VIS.fill(1);G.fogDirty=true;centerOn(c.x,c.y);G.selC=null;setSel([c]);G.bannerT=0;$('banner').style.opacity=0;parts=[];rings=[];texts=[];document.querySelectorAll('.toast').forEach(e=>e.remove());
   updateHUD();$('toasts').innerHTML='';render();drawMini(G.time);
   // Draw an export sheet directly from the same runtime sprites.
   const preview=document.createElement('canvas');preview.id='soulCartArtPreview';preview.width=1200;preview.height=820;preview.style.cssText='display:none;position:fixed;left:0;top:0;z-index:1000;width:1200px;height:820px';document.body.appendChild(preview);
   const g=preview.getContext('2d'),M=SOUL_CART_ART,C=Math.cos(48*Math.PI/180);
   g.fillStyle='#17151d';g.fillRect(0,0,1200,820);g.textAlign='center';g.fillStyle='#d8c49a';g.font='24px Georgia';g.fillText('RELIQUARY OF THE VANQUISHED',600,40);
   const draw=(key,m,dir,x,y,scale)=>{const im=a.images[key],i=dir*m.nc;g.drawImage(im,(i%m.cols)*m.w,Math.floor(i/m.cols)*m.h,m.w,m.h,x-m.ax/M.P*scale,y-m.ay/M.P*scale,m.w/M.P*scale,m.h/M.P*scale);};
   for(let d=0;d<8;d++){
    const x=150+(d%4)*300,y=375+Math.floor(d/4)*350,scale=1.7,ang=d/8*Math.PI*2,co=Math.cos(ang),si=Math.sin(ang);
    draw('cart',M.cart,d,x,y,scale);
    ['abomination','plagueMother','gravelord'].map((key,k)=>{const p=M.points['head'+k];return {key,x:x+(co*p[0]-si*p[1])*scale,y:y+(si*p[0]+co*p[1]-C*p[2])*scale};}).sort((a,b)=>a.y-b.y).forEach(p=>draw(p.key,M.heads[p.key],d,p.x,p.y,scale));
   }
   return {bytes,files:Object.keys(a.images).length,heads:a.state().heads.length};
  });assert(report.bytes<=8*1024*1024,'Cart artwork decoded budget exceeded: '+report.bytes);assert.equal(report.files,10);
  await page.screenshot({path:path.resolve(__dirname,'../soul-cart-gameplay.png')});
  const binding=await page.evaluate(()=>{G.time+=.9;render();return !!__game.soulCart.ritual;});assert(binding,'Absorption retains its bounded soul-binding animation');
  await page.screenshot({path:path.resolve(__dirname,'../soul-cart-binding.png')});
  await page.click('#soulCartButton');await page.screenshot({path:path.resolve(__dirname,'../soul-cart-trophies.png')});
  await page.evaluate(()=>document.getElementById('soulCartArtPreview').style.display='block');
  await page.locator('#soulCartArtPreview').screenshot({path:path.resolve(__dirname,'../soul-cart-directions.png')});
  assert.deepEqual(errors,[]);console.log('PASS Directional horse/cart, individual heads, trophy UI and gameplay render',report);
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
