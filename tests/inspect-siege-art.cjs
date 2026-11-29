const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const p=await browser.newPage();await p.goto('http://127.0.0.1:8768/assets/siege/siege-tower-directions-v1.png');
  console.log(await p.evaluate(async()=>{
   const out=[];
   for(const file of ['siege-tower-directions-v3.png','assault-tank-directions-v1.png']){
    const im=new Image();im.src=file;await im.decode();const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const g=c.getContext('2d');g.drawImage(im,0,0);const d=g.getImageData(0,0,c.width,c.height).data;
    let transparent=0,solid=0,colouredFringe=0;for(let i=0;i<d.length;i+=4){if(d[i+3]===0)transparent++;if(d[i+3]>=128)solid++;if(d[i]>170&&d[i+1]<80&&d[i+2]<90&&d[i+3]>10)colouredFringe++;}
    out.push({file,width:c.width,height:c.height,transparent,solid,colouredFringe,corners:[...d.slice(0,4)]});
   }return out;
  }));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
