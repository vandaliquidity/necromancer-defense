// Technical sprite packing: generated artwork is unchanged; low-alpha matte pixels
// are discarded like an engine's alpha-test material, then frames are normalised.
const fs=require('node:fs'),path=require('node:path');
const {chromium}=require('playwright');
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const page=await browser.newPage();await page.goto('http://127.0.0.1:8768/assets/siege/siege-tower-directions-v3.png');
  const results=await page.evaluate(async()=>{
   const output=[];
   for(const spec of [{key:'siegeTower',file:'siege-tower-directions-v3.png',cutoff:175,scale:.70},{key:'assaultTank',file:'assault-tank-directions-v1.png',cutoff:96,scale:.62}]){
    const im=new Image();im.src=spec.file;await im.decode();
    const source=document.createElement('canvas');source.width=im.width;source.height=im.height;const sg=source.getContext('2d');sg.drawImage(im,0,0);
    const data=sg.getImageData(0,0,im.width,im.height),pixels=data.data;
    for(let i=3;i<pixels.length;i+=4)pixels[i]=pixels[i]<spec.cutoff?0:Math.min(255,Math.round((pixels[i]-spec.cutoff)/(255-spec.cutoff)*255));
    sg.putImageData(data,0,0);
    const boxes=[];
    for(let f=0;f<8;f++){
     const x0=Math.round(f%4*im.width/4),x1=Math.round((f%4+1)*im.width/4),y0=Math.round(Math.floor(f/4)*im.height/2),y1=Math.round((Math.floor(f/4)+1)*im.height/2);
     let l=x1,r=x0,t=y1,b=y0;
     for(let y=y0;y<y1;y++)for(let x=x0;x<x1;x++)if(pixels[(y*im.width+x)*4+3]>20){l=Math.min(l,x);r=Math.max(r,x);t=Math.min(t,y);b=Math.max(b,y);}
     boxes.push({x:l,y:t,w:r-l+1,h:b-t+1});
    }
    const fit=Math.min(232/Math.max(...boxes.map(b=>b.w)),232/Math.max(...boxes.map(b=>b.h)));
    const atlas=document.createElement('canvas');atlas.width=1024;atlas.height=512;const g=atlas.getContext('2d');g.imageSmoothingQuality='high';
    const frames=boxes.map((b,f)=>{
     const w=b.w*fit,h=b.h*fit,dx=f%4*256+128-w/2,dy=Math.floor(f/4)*256+240-h;
     g.drawImage(source,b.x,b.y,b.w,b.h,dx,dy,w,h);
     return {x:f%4*256,y:Math.floor(f/4)*256,w:256,h:256,anchorX:128,anchorY:240,bodyHeight:h,bodyWidth:w};
    });
    output.push({key:spec.key,png:atlas.toDataURL('image/png').split(',')[1],meta:{file:spec.key+'-atlas.png',scale:spec.scale,frames,source:spec.file,alphaCutoff:spec.cutoff}});
   }return output;
  });
  const dir=path.resolve(__dirname,'../assets/siege'),meta={version:1,directions:['E','SE','S','SW','W','NW','N','NE'],units:{}};
  for(const r of results){fs.writeFileSync(path.join(dir,r.meta.file),Buffer.from(r.png,'base64'));meta.units[r.key]=r.meta;console.log(r.key,r.meta.frames.map(f=>Math.round(f.bodyHeight)));}
  fs.writeFileSync(path.join(dir,'atlas.json'),JSON.stringify(meta,null,2)+'\n');
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exitCode=1;});
