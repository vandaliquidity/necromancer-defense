// v5.8.8 officer plate: rank/level -> visual tier, distinct pixels per tier, promotion motes (no text popup), save/load keeps the tier,
// covers warrior/mage/archer/runner/golem/colossus + the Necromancer, lowmem and ?officerart=0 fallbacks, no page errors.
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
(async()=>{
  const server=http.createServer((req,res)=>{const name=decodeURIComponent(new URL(req.url,'http://x').pathname),file=path.resolve(root,'.'+(name==='/'?'/index.html':name));
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
    const e=path.extname(file);res.setHeader('Content-Type',{'.js':'text/javascript','.html':'text/html','.webp':'image/webp','.png':'image/png','.json':'application/json'}[e]||'application/octet-stream');fs.createReadStream(file).pipe(res);});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;const errors=[];
  const run=async(qs,fn)=>{const page=await browser.newPage({viewport:{width:1440,height:900}});page.on('pageerror',e=>errors.push(qs+' '+String(e)));
    await page.addInitScript(()=>{try{localStorage.setItem('necroTut53','done');}catch(e){}});
    await page.goto(`http://127.0.0.1:${server.address().port}/${qs}`,{waitUntil:'domcontentloaded',timeout:0});
    await page.waitForFunction(()=>!!window.__game&&!!window.OFFICER_ART_API,null,{timeout:180000});await page.waitForFunction(()=>typeof sprReady!=='undefined'&&sprReady,null,{timeout:180000}).catch(()=>{});
    const out=await fn(page);await page.close();return out;};
  const body=async page=>{
    // set up, draw each unit type at ranks 9..15 and hash a patch of the canvas
    await page.evaluate(()=>{render=function(){};newGame(false,4242);chooseDoctrine('commander');$('ov').style.display='none';startGame(66,50);G.paused=true;G.gold=1e6;window.__draw=(type,rank,lv)=>{
      const B=G.base;const u=type==='hero'?G.hero:spawnMinion(type,B.x+200,B.y+120);if(type!=='hero'){u.utype=type;u.r=MINIONS[type].r;}if(type==='hero'){u.level=lv;u.x=B.x+200;u.y=B.y+120;}else{u.rise=0;u.rank=rank;if(rank>=10)applyOfficer(u);}u.face=Math.PI/2;u.anim=0;u.atkAnim=0;u.castT=0;
      cam.z=3;cam.x=u.x-240;cam.y=u.y-150;ctx.setTransform(1,0,0,1,0,0);ctx.fillStyle='#303030';ctx.fillRect(0,0,ctx.canvas.width,ctx.canvas.height);ctx.setTransform(cam.z,0,0,cam.z,-cam.x*cam.z,-cam.y*cam.z);
      (type==='hero'?drawHero:drawMinion)(u,1);ctx.setTransform(1,0,0,1,0,0);
      const px=Math.round((u.x-cam.x)*cam.z),py=Math.round((u.y-cam.y)*cam.z);const d=ctx.getImageData(px-70,py-110,140,150).data;let h=2166136261;for(let i=0;i<d.length;i+=4){h=Math.imul(h^d[i]^(d[i+1]<<8)^(d[i+2]<<16),16777619);}if(type!=='hero')u.dead=true;return h>>>0;};});
    return page.evaluate(async()=>{const res=[],check=(ok,l)=>{if(!ok)throw Error('FAILED: '+l);res.push(l);};const A=OFFICER_ART_API;
      // 1. tier mapping
      check([8,9,10,11,12,13,14,15].map(r=>A.tierOf({utype:'warrior',rank:r})).join()==='0,0,1,2,3,4,5,6','minion rank 8-15 -> tiers 0,0,1,2,3,4,5,6');
      check([1,4,5,8,9,12,13,16,17,20,21,24,25].map(L=>A.tierOf({level:L,utype:undefined})).join()==='0,0,1,1,2,2,3,3,4,4,5,5,6','hero level thresholds 5/9/13/17/21/25 -> tiers 1..6');
      check(Array.isArray(OFFICER_ART.mage.tip)&&OFFICER_ART.mage.tip.length===6&&OFFICER_ART.mage.tip[0].length===8,'mage sheet carries a baked staff-tip position per tier and heading (glow anchor)');
      // 2. every rank 9..15 draws differently (after the sheets have loaded)
      const types=['warrior','mage','archer','runner','colossus','golem'];const dist={};
      for(const t of types){__draw(t,12,1);await new Promise(r=>setTimeout(r,700));const hs=[];for(let r=9;r<=15;r++)hs.push(__draw(t,r,1));dist[t]=new Set(hs).size;
        check(dist[t]===7,`${t}: ranks 9-15 give 7 distinct images (got ${dist[t]})`);}
      const hh=[];__draw('hero',0,25);await new Promise(r=>setTimeout(r,700));for(const L of [4,5,9,13,17,21,25])hh.push(__draw('hero',0,L));
      check(new Set(hh).size===7,`Necromancer: levels 4,5,9,13,17,21,25 give 7 distinct images (got ${new Set(hh).size})`);
      return res;});};
  try{
    browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM||process.env.GAME_BROWSER?{executablePath:process.env.PLAYTEST_CHROMIUM||process.env.GAME_BROWSER}:{})});
    const r1=await run('',async page=>{const res=await body(page);
      const r2=await page.evaluate(async()=>{const out=[],check=(ok,l)=>{if(!ok)throw Error('FAILED: '+l);out.push(l);};const A=OFFICER_ART_API;
        // promotion: no text popup, gold motes timer set
        const B=G.base;const u=spawnMinion('warrior',B.x+100,B.y+100);u.rise=0;u.rank=9;u.xp=rankXP(9)-1;texts.length=0;const before=A.tierOf(u);giveMinionXP(u,50);
        check(u.rank>=10&&A.tierOf(u)===1&&before===0,'giveMinionXP promotes 3WO->2LT and the visual tier follows');check(u._promoAt!==undefined,'promotion starts the gold-mote effect');
        check(!texts.some(t=>/▲/.test(String(t.txt))),'no "▲ 2LT" text popup on officer promotion');
        const u2=spawnMinion('warrior',B.x+120,B.y+100);u2.rise=0;u2.rank=5;u2.xp=rankXP(5)-1;texts.length=0;giveMinionXP(u2,50);
        const h=G.hero;h.level=4;h.xp=xpNeed(4)-1;giveXP(5);check(h.level===5&&A.tierOf(h)===1&&h._promoAt!==undefined,'hero Lv5 promotes to tier 1 with motes');
        // save/load keeps the tier
        u.rank=14;applyOfficer(u);h.level=21;const key=G.units?0:0;const d=JSON.parse(JSON.stringify(serializeGame()));const idx=units.indexOf(u);
        loadGameData(d);const u3=units.find(x=>x.rank===14&&x.utype==='warrior');check(!!u3&&A.tierOf(u3)===5,'save/load keeps a LTC warrior at tier 5');check(A.tierOf(G.hero)===5,'save/load keeps the Necromancer at tier 5 (level 21)');
        return out;});
      return [...res,...r2];});
    // lowmem + off
    const r3=await run('?lowmem=1',async page=>{await page.evaluate(()=>{render=function(){};newGame(false,4242);chooseDoctrine('commander');$('ov').style.display='none';startGame(66,50);G.paused=true;const B=G.base;for(const t of ['warrior','golem','colossus']){const u=spawnMinion(t,B.x+200,B.y+120);u.utype=t;u.r=MINIONS[t].r;u.rise=0;u.rank=15;applyOfficer(u);}G.hero.level=25;for(let i=0;i<5;i++){ctx.setTransform(1,0,0,1,0,0);for(const u of units)drawMinion(u,1);drawHero(G.hero,1);}});await page.waitForTimeout(800);
      return page.evaluate(()=>{for(const u of units)drawMinion(u,1);drawHero(G.hero,1);return['lowmem draws officer tiers without errors'];});});
    const r4=await run('?officerart=0',async page=>page.evaluate(()=>{render=function(){};newGame(false,4242);chooseDoctrine('commander');$('ov').style.display='none';startGame(66,50);const u=spawnMinion('warrior',G.base.x+50,G.base.y+50);u.rank=15;u.rise=0;if(OFFICER_ART_API.covers(u))throw Error('art should be off');drawMinion(u,1);return['?officerart=0 falls back to the old uniform'];}));
    assert.deepEqual(errors,[],'page errors: '+errors.join(' | '));
    for(const l of [...r1,...r3,...r4])console.log('ok -',l);console.log('officer-art tests passed');
  }finally{if(browser)await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
