// Headless Act I balance sim: drives update() at a fixed 0.05 s step (no rendering) with a scripted
// player bot. Usage: node tools/sim/horde-sim.cjs <style> <seed> [maxWave] [root]
//   style: balanced | splash | single | fortress
// Prints one JSON line: waves reached, per-wave base damage / leaks / tactics (if the commander system exists).
const fs=require('node:fs'),http=require('node:http'),path=require('node:path');
let chromium;try{({chromium}=require('playwright'));}catch(e){({chromium}=require('/workspace/necro-art-work/node_modules/playwright'));}
const STYLE=process.argv[2]||'balanced',SEED=+(process.argv[3]||1),MAXW=+(process.argv[4]||40);
const root=path.resolve(process.argv[5]||path.join(__dirname,'..','..'));
(async()=>{
  const server=http.createServer((req,res)=>{const name=decodeURIComponent(new URL(req.url,'http://x').pathname),file=path.resolve(root,'.'+(name==='/'?'/index.html':name));
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
    const ext=path.extname(file);res.setHeader('Content-Type',({'.html':'text/html','.js':'text/javascript','.json':'application/json','.webp':'image/webp','.png':'image/png'})[ext]||'application/octet-stream');fs.createReadStream(file).pipe(res);});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const browser=await chromium.launch({headless:true,executablePath:process.env.GAME_BROWSER||'/usr/bin/google-chrome',args:['--no-sandbox','--disable-background-timer-throttling','--disable-renderer-backgrounding']});
  const page=await browser.newPage({viewport:{width:1440,height:900}}),errs=[];
  page.on('pageerror',e=>errs.push(String(e.message)+' @'+String(e.stack||'').split('\n')[1]));
  if(!process.env.SIM_SPRITES)await page.route(/sprites56\.js|\.webp(\?|$)/,r=>r.abort()); // logic-only sim: skip the big sprite atlases (saves ~1 GB per page)
  await page.addInitScript(()=>{try{localStorage.setItem('necroTut53','done');}catch(e){}});
  await page.goto(`http://127.0.0.1:${server.address().port}/`);
  await page.waitForFunction(()=>!!window.__game,null,{timeout:90000});
  await page.evaluate(({STYLE,SEED})=>{
    let a=(SEED*2654435761)>>>0;Math.random=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
    render=function(){};drawMini=function(){};
    newGame(false,1000+SEED);chooseDoctrine('commander');$('ov').style.display='none';
    outer:for(let r=0;r<20;r++)for(let k=0;k<16;k++){const tx=Math.round(66+Math.cos(k/16*6.28)*r),ty=Math.round(50+Math.sin(k/16*6.28)*r);if(canPlace('base',tx,ty)){startGame(tx,ty);break outer;}}
    G.paused=true;window.__simStyle=STYLE;
  },{STYLE,SEED});
  const botSrc=fs.readFileSync(path.join(__dirname,'sim-bot.js'),'utf8');
  await page.evaluate(botSrc);
  const t0=Date.now();let last=-1;
  for(;;){
    const s=await page.evaluate(MAXW=>window.__simRun(2400,MAXW),MAXW);
    if(s.wave!==last){last=s.wave;process.stderr.write(`${STYLE}#${SEED} w${s.wave} t${s.t} z${s.z} ${(Date.now()-t0)/1000|0}s\n`);}
    if(s.done)break;
    if(Date.now()-t0>(+process.env.SIM_WALL||3600)*1000){process.stderr.write('wall timeout\n');break;}
  }
  const R=await page.evaluate(()=>window.__simReport());R.style=STYLE;R.seed=SEED;R.errors=errs.slice(0,5);R.wallSec=Math.round((Date.now()-t0)/1000);
  console.log(JSON.stringify(R));await browser.close();server.close();
})().catch(e=>{console.error(e);process.exit(1);});
