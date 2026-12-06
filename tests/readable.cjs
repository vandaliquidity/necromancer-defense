// v5.8.7 readability + early game: path arrows/tint (no red box), big banner, centre intel line, heralds (8-14), wave 8-14 smoothing, Repair Necropolis.
// 'target commanders' priority, recovery (scavenger) waves, adaptation cap, save/load.
const assert=require('node:assert/strict'),fs=require('node:fs'),http=require('node:http'),path=require('node:path');
const {chromium}=require('playwright');
const root=path.resolve(__dirname,'..');
(async()=>{
  const server=http.createServer((req,res)=>{const name=decodeURIComponent(new URL(req.url,'http://x').pathname),file=path.resolve(root,'.'+(name==='/'?'/index.html':name));
    if(!file.startsWith(root+path.sep)||!fs.existsSync(file)||!fs.statSync(file).isFile()){res.writeHead(404).end();return;}
    res.setHeader('Content-Type',file.endsWith('.js')?'text/javascript':file.endsWith('.html')?'text/html':'application/octet-stream');fs.createReadStream(file).pipe(res);});
  await new Promise(r=>server.listen(0,'127.0.0.1',r));let browser;
  try{
    browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM||process.env.GAME_BROWSER?{executablePath:process.env.PLAYTEST_CHROMIUM||process.env.GAME_BROWSER}:{})});
    const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];page.on('pageerror',e=>errors.push(String(e)));
    await page.addInitScript(()=>{try{localStorage.setItem('necroTut53','done');}catch(e){}});
    await page.goto(`http://127.0.0.1:${server.address().port}/`,{waitUntil:'domcontentloaded',timeout:0});
    await page.waitForFunction(()=>!!window.__game&&!!window.CMD_AI&&CMD_AI.active,null,{timeout:180000});
    const out=await page.evaluate(()=>{const res=[],check=(ok,label)=>{if(!ok)throw Error('FAILED: '+label);res.push(label);};
      let a=4711;const rnd=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};Math.random=rnd;
      render=function(){};const API=CMD_AI,E=EARLY;
      const fresh=()=>{newGame(false,4242);chooseDoctrine('commander');$('ov').style.display='none';startGame(66,50);G.paused=true;G.gold=1e6;};
      const B=()=>G.base;const put=(t,dx,dy)=>{const b=B();for(let r=0;r<6;r++)for(let k=0;k<12;k++){const tx=b.tx+1+dx+Math.round(Math.cos(k/12*6.28)*r),ty=b.ty+1+dy+Math.round(Math.sin(k/12*6.28)*r);if(canPlace(t,tx,ty))return placeBuilding(t,tx,ty);}return null;};
      const adv=s=>{for(let i=0;i<s*20;i++)update(.05);};
      const overlay=()=>{const strokes=[];const d=Object.getOwnPropertyDescriptor(CanvasRenderingContext2D.prototype,'strokeStyle');const st=ctx.stroke;ctx.stroke=function(){strokes.push(String(ctx.strokeStyle));return st.apply(this,arguments);};
        ctx.save();ctx.setTransform(cam.z,0,0,cam.z,-cam.x*cam.z,-cam.y*cam.z);v5DrawWorldOverlay(1);ctx.restore();ctx.stroke=st;return strokes;};
      // ---- 1. herald on wave 8
      fresh();for(const[t,dx,dy]of[['pylon',-4,0],['pylon',4,0],['spike',0,-5],['pyre',0,5],['spike',5,3]])put(t,dx,dy);
      G.wave=7;G.plan=null;G.counting=true;startWave();const p8=G.curPlan;
      check(G.wave===8&&p8.cmd&&p8.cmd.herald&&p8.cmd.groups.length===1,'Wave 8 brings one herald group');
      const hs=p8.cmd.groups[0];check(/Herald/.test(hs.title)&&hs.members>=4&&hs.members<=API.HERALD.size0,`${hs.title} leads ${hs.members} troops (cap ${API.HERALD.size0})`);
      check(p8.cmd.adapt.length===0&&!p8.cmd.groups.some(g=>g.role==='feint'),'Heralds have no adaptation and no feint');
      let g=null;for(let i=0;i<2400&&!(g&&g.cmd&&g.state==='march'&&g.t>3&&g.members.length);i++){update(.05);g=API.groups.get(hs.id);}
      check(g&&g.cmd&&g.cmd.herald&&g.state==='march','The herald musters and marches ('+(g&&g.state)+')');
      const m=g.members.find(z=>z.alive);check(m&&Math.abs(m.cbuff-API.HERALD.dmg)<1e-9,'Herald troops get the smaller buff (x'+(m&&m.cbuff)+' damage)');
      m.hp=m.maxHp=1e6;hurtZ(m,100,'tower',true);check(Math.abs((1e6-m.hp)-100*API.HERALD.def)<1,'…and take '+Math.round((1-API.HERALD.def)*100)+'% less damage');
      check(g.tactics.some(k=>['column','lane','flank'].includes(k)),'The herald picks a lane ('+g.tactics+')');
      // ---- 2. path arrow, tint, banner, no red box
      const c=g.cmd;c.vis=true;cam.z=1;centerOn(c.x,c.y);const p0=API.pathDraws||0,t0=API.tintDraws||0,b0=API.bannerDraws||0;const strokes=overlay();
      check((API.pathDraws||0)>p0&&API.pathPoints(g).length>=2,'A path arrow shows the planned route ('+API.pathPoints(g).length+' points)');
      check((API.tintDraws||0)>t0,'The group gets a faint ground tint');
      check(!strokes.some(s=>/255,\s*90,\s*70/.test(s)||/#ff5a46/i.test(s)),'No red dotted formation box');
      check((API.bannerDraws||0)>b0,'The herald carries a banner');
      const top=API.drawStandard(c.x,c.y,c.r,1,'herald',0,1,false);check(c.y-top>=70,`Banner rises ${Math.round(c.y-top)} px above the commander at normal zoom`);
      check(API.pathKind({role:'feint',tactics:[]})==='feint'&&API.pathKind({role:'main',tactics:['flank']})==='flank'&&API.pathKind({role:'main',tactics:['pincer','flank']})==='pincer','Path styles: main / flank / pincer / feint');
      const gold0=G.gold;const exp=API.bountyFor(g,c,G.wave);hurtZ(c,1e9,'hero',true);check(exp.kind==='herald'&&G.gold-gold0>=exp.gold,`Herald bounty ${exp.gold} gold`);
      // ---- 3. wave 11+ herald flanks the weak side; 15 is the full system
      fresh();for(const[t,dx,dy]of[['pylon',-3,-3],['pylon',3,-3],['spike',0,-5],['pyre',-4,-5],['spike',4,-5],['catapult',0,-8]])put(t,dx,dy);
      const p11=buildWave(11,{graves:graveTiles,seed:G.seed});API.shapePlan(p11);check(p11.cmd.herald&&p11.cmd.weak>=0,'From wave 11 the herald goes for the weak side ('+p11.cmd.weak+')');
      const p15=buildWave(15,{graves:graveTiles,seed:G.seed});API.shapePlan(p15);check(!p15.cmd.herald&&p15.cmd.groups.length>=1,'Wave 15: full commanders');
      // ---- 4. centre intel line
      G.cmdAdapt={hist:[],active:[{k:'weakside',txt:'hits your weak north side',s:0}],nid:90};API.showWaveIntel({cmd:{groups:[],adapt:['weakside']}});
      const el=$('cmdIntelC');check(el&&/weak north side/.test(el.textContent),'Wave intel is shown mid-screen: '+(el&&el.textContent));
      G.mode='play';update(.05);adv(API.INTEL.delay+.2);check(el.style.opacity==='1','…fades in after the wave banner');adv(API.INTEL.show+.5);check(el.style.opacity==='0','…and fades out after a few seconds');
      API.showWaveIntel(p8);check(/Herald leads the push/.test(el.textContent),'Herald waves announce the herald');
      // ---- 5. wave smoothing
      let eased=0;for(let w=8;w<=14;w++){const p=buildWave(w,{graves:graveTiles,seed:G.seed});let hp=0;for(const s of p.spawns)if(!s.boss&&s.sector!=='GRAVE')hp+=(ZOMBIES[s.type]||{hp:0}).hp*(s.hpMul||p.hpMul);
        check(p.eased<=1&&(hp<=E.budget(w)*1.02||p.eased===E.EASE.floor),`Wave ${w}: ${Math.round(hp)} HP (budget ${Math.round(E.budget(w))}, x${p.eased})`);if(p.eased<1)eased++;}
      check(eased>=2,'Spiky early waves are smoothed');const p7=buildWave(7,{graves:graveTiles,seed:G.seed});check(!p7.eased,'Waves before 8 are untouched');
      // ---- 6. repair
      fresh();G.wave=10;G.mode='play';const b=B();b.hp=b.maxHp*.5;G.gold=1000;E.refresh();const btn=$('repairBtn');
      check(btn&&btn.style.display!=='none'&&!btn.disabled&&/Repair/.test(btn.textContent),'Repair button is visible: '+(btn&&btn.textContent));
      const c0=E.cost();check(c0===E.REPAIR.gold0+E.REPAIR.goldW*10,'Repair costs '+c0+' gold at wave 10');
      check(E.repair()&&Math.abs(b.hp/b.maxHp-.75)<.01&&G.gold===1000-c0,'Repair restores 25% for the gold');
      check(!E.repair()&&G.repairCd>0,'…then cools down ('+G.repairCd+' s)');E.refresh();check(btn.disabled&&/s$/.test(btn.textContent),'Button shows the cooldown: '+btn.textContent);
      const sv=JSON.parse(JSON.stringify(serializeGame()));loadGameData(sv);G.paused=true;check(G.repairCd>30,'Repair cooldown survives save/load');
      G.paused=false;adv(E.REPAIR.cd+1);check(E.canRepair(),'Ready again after the cooldown');
      return res;});
    for(const l of out)console.log('ok -',l);
    assert.deepEqual(errors,[],'page errors: '+errors.join('\n'));
    console.log(`readable: ${out.length} checks passed`);
  }finally{if(browser)await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
