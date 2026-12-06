// Visual review of baked regional terrain and the live caravan renderer.
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1600,height:1000}}),errors=[];
  page.on('pageerror',e=>errors.push(String(e)));
  await page.goto('http://127.0.0.1:8768/?act=2');await page.waitForFunction(()=>window.__game?.siege,null,{timeout:60000});
  await page.waitForFunction(()=>sprReady,null,{timeout:180000});
  const image=await page.evaluate(()=>{
   newGame(false,73021);chooseDoctrine('commander');startGame(20,65);G.paused=true;
   const canvas=mkCanvas(1600,1100),g=canvas.getContext('2d');g.fillStyle='#17121e';g.fillRect(0,0,1600,1100);
   __game.siege.REGIONS.forEach((r,i)=>{
    const x=(i%2)*800,y=Math.floor(i/2)*550;
    const cx=i===3?150*T:r.x*T,cy=i===3?59*T:r.y*T;
    g.drawImage(terr,cx-560,cy-380,1120,760,x+8,y+42,784,500);
    g.fillStyle='#dfcfb0';g.font='bold 23px Georgia';g.fillText(r.name,x+20,y+31);
   });
   return canvas.toDataURL('image/png').split(',')[1];
  });
  fs.writeFileSync(path.resolve(__dirname,'../act2-regions-preview.png'),Buffer.from(image,'base64'));
  await page.evaluate(()=>{
   __game.siege.engageStronghold();const c=__game.siege.dispatchCaravan(),w=c.wagon;
   G.hero.x=w.x-180;G.hero.y=w.y+160;
   // Reveal the live convoy for review; no fog bypass or altered unit count.
   updateVision();centerOn(w.x+80,w.y+40);G.bannerT=0;$('banner').style.opacity=0;
   parts=[];rings=[];texts=[];updateHUD();render();drawMini(0);
  });
  await page.screenshot({path:path.resolve(__dirname,'../act2-caravan-preview.png')});
  if(errors.length)throw Error(errors.join('\n'));
  console.log('PASS Regional terrain and live caravan rendered without browser errors');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
