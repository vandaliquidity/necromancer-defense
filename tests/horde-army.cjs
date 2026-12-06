// v5.8.8 Horde Marshal (wave 20+): army of 3-4 formations, staged siege (rams batter while the rest hold out of range),
// the charge, probe/reserve/recall, Marshal kill breaks coordination + big bounty, save/load mid-siege, visuals.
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
      let a=4711;Math.random=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};
      render=function(){};const API=CMD_AI,AR=API.ARMY;
      const B=()=>G.base;const put=(t,dx,dy)=>{const b=B();for(let r=0;r<6;r++)for(let k=0;k<12;k++){const tx=b.tx+1+dx+Math.round(Math.cos(k/12*6.28)*r),ty=b.ty+1+dy+Math.round(Math.sin(k/12*6.28)*r);if(canPlace(t,tx,ty))return placeBuilding(t,tx,ty);}return null;};
      const fresh=(w)=>{newGame(false,4242);chooseDoctrine('commander');$('ov').style.display='none';startGame(66,50);G.paused=true;G.gold=1e6;
        for(const[t,dx,dy]of[['pylon',-4,0],['pylon',4,0],['spike',0,-5],['pyre',0,5],['spike',5,3],['pyre',-5,-3],['catapult',3,-6],['spike',-6,4]])put(t,dx,dy);
        for(let k=0;k<40;k++){const b=B();const tx=b.tx+1+Math.round(Math.cos(k/40*6.28)*10),ty=b.ty+1+Math.round(Math.sin(k/40*6.28)*10);if(canPlace('wall',tx,ty))placeBuilding('wall',tx,ty);}
        G.base.maxHp=G.base.hp=1e8;G.wave=w-1;G.plan=null;G.counting=true;startWave();G.gold=900;};
      const ar=()=>Object.values(API.armies())[0];const F=()=>API.armyGroups(ar());
      const until=(f,s)=>{for(let i=0;i<(s||200)*20;i++){update(.05);if(f())return true;}return false;};
      // ---- 1. plan: one Marshal, 3-4 formations with roles
      fresh(22);const P=G.curPlan,cm=P.cmd;check(cm&&cm.army&&cm.groups.every(g=>g.role==='army'),'Wave 22 is shaped into a Horde Marshal army');
      const roles=cm.groups.map(g=>g.arole).sort().join(',');check(roles==='line,screen,siege,wing',`Four formations: ${roles} (sizes ${JSON.stringify(cm.army.sizes)})`);
      const sg=cm.groups.find(g=>g.arole==='siege');check(sg.rams>=AR.rams,`The siege column brings ${sg.rams} rams`);
      check(P.spawns.filter(s=>s.marshal&&s.cmd).length===1&&P.spawns.find(s=>s.marshal).cg===cm.groups.find(g=>g.arole==='line').id,'Exactly one Marshal, leading the battle line');
      check(cm.groups.every(g=>P.spawns.filter(s=>s.cg===g.id&&!s.cmd).every(s=>s.sector===g.sector)),'Each formation spawns together on its own front');
      check(/Horde Marshal leads 4 formations/.test(API.waveIntelText(P)),'Centre intel announces the plan: '+API.waveIntelText(P).replace(/<[^>]+>/g,''));
      // ---- 2. deploy: formations march to posts, then the siege begins while the others hold out of range
      check(until(()=>ar()&&ar().phase==='deploy',60),'The Marshal deploys his formations');const a1=ar();check(a1.axis>=0&&Object.keys(F()).length>=3,'An axis of attack is chosen ('+['N','NE','E','SE','S','SW','W','NW'][a1.axis]+')');
      check(until(()=>ar().phase==='siege',90),'The siege phase starts once the column and the battle line are in place');
      const f2=F();check(f2.siege.state==='advance'&&f2.siege.siege&&f2.siege.wallT&&(f2.siege.wallT.type==='wall'||/gate/i.test(f2.siege.wallT.type)),'The siege column advances on a wall/gate');
      check(f2.line.state==='hold'&&(!f2.wing||['hold','march'].includes(f2.wing.state)),'The battle line (and wing) hold back while the rams go in');
      until(()=>API.dressed(F().line)>=.8,10);const L=F().line;
      const twR=Math.min(...buildings.filter(b=>b.alive&&TOWERS[b.type]&&TOWERS[b.type].dmg&&b.type!=='wall').map(b=>Math.hypot(b.x-L.cmd.x,b.y-L.cmd.y)-bStat(b,'range')));
      check(twR>0,`The holding line waits out of tower range (${Math.round(twR)} px clear)`);
      let ok=0,idle=0;for(const z of L.members){const p=API.slotPos(L,z);if(p&&Math.hypot(z.x-p[0],z.y-p[1])<40)ok++;if(p&&Math.hypot(z.x-p[0],z.y-p[1])<6||!z.vx&&!z.vy)idle++;}
      check(ok>=L.members.length*.7,`Neat ranks: ${ok}/${L.members.length} holding troops within 40 px of their slot`);check(idle>=L.members.length*.6,`They stand still, not milling (${idle}/${L.members.length} idle)`);
      check(L.slots&&new Set([...L.slots.values()].map(o=>Math.round(o[0]))).size>=3,'The line is several ranks deep');
      let rd=1e9;until(()=>{const s=F().siege;if(!s||!s.wallT)return true;for(const r of s.members)if(r.alive&&r.crole==='ram')rd=Math.min(rd,rectDist(r.x,r.y,s.wallT)-r.r);return rd<40||ar().phase!=='siege';},AR.siegeMax);
      check(rd<40,`Rams reach the wall and batter it (${Math.round(rd)} px)`);
      // ---- 3. the charge
      check(until(()=>ar().phase==='charge',AR.siegeMax+5),'The Marshal sounds the charge ('+ar().why+' after '+ar().chargeAt+' s)');
      check(['breach','timer','fall','harass','opening'].includes(ar().why)&&ar().chargeAt<=AR.siegeMax+1,'Charge trigger is a breach, a fallen column, harassment or the timer');
      check(F().line.state==='advance'&&F().line.charge,'The battle line surges forward');check(API.fx.some(f=>f.k==='horn'),'Horn rings mark the charge');check(/sounds the charge/.test(API.lastIntelC),'Centre intel: '+API.lastIntelC);
      check(F().line.raiseT>0,'The Marshal raises his banner');
      check(API.log.some(e=>e.k==='probe')||ar().chargeAt<AR.probeAt+1,'The skirmish screen probes a neighbouring side during the siege');
      if(F().wing&&!ar().flank){until(()=>ar().reserved,AR.reserveDelay+2);check(ar().reserved&&API.log.some(e=>e.k==='reserve'),'The reserve is committed where the defence is weakest');}
      // ---- 4. overlay: Marshal standard, sub-banners, halt lines
      fresh(22);until(()=>ar()&&ar().phase==='siege',150);API.roleDraws={};API.haltDraws=0;for(const z of zombies)z.vis=true;ctx.save();ctx.setTransform(cam.z,0,0,cam.z,-cam.x*cam.z,-cam.y*cam.z);v5DrawWorldOverlay(1);ctx.restore();
      check(API.roleDraws.marshal>=1&&(API.roleDraws.siege||API.roleDraws.screen||API.roleDraws.wing),'Marshal standard and sub-banners are drawn: '+JSON.stringify(API.roleDraws));check(API.haltDraws>=1,'Holding formations show a halt line');
      // ---- 5. save/load mid-siege keeps the army and its phase
      for(const q of zombies)if(q.type==='stalker')q.alive=false;const ph=ar().phase,id=ar().id;const sv=JSON.parse(JSON.stringify(serializeGame()));loadGameData(sv);G.paused=true;render=function(){};
      check(G.cmdArmies&&G.cmdArmies[id]&&G.cmdArmies[id].phase===ph,'The army phase survives save/load ('+ph+')');
      check([...API.groups.values()].filter(g=>g.army===id).length>=3,'Formations are rebuilt after loading');until(()=>false,2);
      check(ar().phase==='charge'||Object.values(F()).some(g=>g.state==='hold'||g.state==='march')&&(!F().siege||['advance','engage'].includes(F().siege.state)),'After loading the line returns to its post and the rams resume the siege ('+Object.entries(F()).map(([k,g])=>k+':'+g.state).join(',')+' phase '+ar().phase+')');
      check(until(()=>ar().phase==='charge',AR.siegeMax+10),'…and the charge still comes');
      // ---- 6. killing the Marshal breaks coordination and pays a big bounty
      fresh(23);until(()=>ar()&&ar().phase==='siege',150);const a6=ar(),f6=F(),M=f6.line.cmd,g0=G.gold,others=Object.values(f6).filter(g=>g.arole!=='line'&&g.cmd&&g.cmd.alive);
      const bb=API.bountyFor({role:'army'},M,G.wave),bBoss=API.bountyFor({role:'main'},{},G.wave);check(bb.kind==='marshal'&&bb.gold>=bBoss.gold*1.4,`Marshal bounty ${bb.gold} gold (boss ${bBoss.gold})`);
      hurtZ(M,1e9,'hero',true);check(a6.phase==='broken','Killing the Marshal breaks the army');check(G.gold>=g0+bb.gold*.9,'The big bounty is paid ('+(G.gold-g0)+' gold)');
      check(others.every(g=>!g.army&&(g.role==='main'||g.state==='done')),'The other formations fall back to independent commander behaviour');
      check(others.some(g=>g.members.some(z=>z.disorgU>G.time)),'…and are disorganised for a moment');check(API.log.some(e=>e.k==='marshalDown'),'Marshal death is logged');
      until(()=>false,20);check(others.filter(g=>g.cmd&&g.cmd.alive).every(g=>['mass','advance','engage','march','retreat','done','broken'].includes(g.state)),'Leaderless formations attack on their own');
      // ---- 7. waves 20 (dog wave) and 19
      fresh(20);check(G.curPlan.cmd.army&&G.curPlan.cmd.army.n>=3,'Wave 20 (hound wave) still brings a Marshal army of '+G.curPlan.cmd.army.n+' formations');
      fresh(19);check(!G.curPlan.cmd.army&&G.curPlan.cmd.groups.every(g=>g.role!=='army'),'Wave 19 keeps the v5.8 commanders');
      return res;});
    for(const l of out)console.log('ok -',l);
    assert.deepEqual(errors,[],'page errors: '+errors.join('\n'));
    console.log(`horde-army: ${out.length} checks passed`);
  }finally{if(browser)await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
