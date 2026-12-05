// v5.8.6 Banners & Bounties: commander banners (no text), bounty on commander kill, disorganised troops, free-upgrade tokens,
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
      let a=991;const rnd=()=>{a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};Math.random=rnd;
      render=function(){};const API=CMD_AI;
      const fresh=()=>{newGame(false,4242);chooseDoctrine('commander');$('ov').style.display='none';startGame(66,50);G.paused=true;G.gold=1e6;};
      const B=()=>G.base;const put=(t,dx,dy)=>{const b=B();for(let r=0;r<6;r++)for(let k=0;k<12;k++){const tx=b.tx+1+dx+Math.round(Math.cos(k/12*6.28)*r),ty=b.ty+1+dy+Math.round(Math.sin(k/12*6.28)*r);if(canPlace(t,tx,ty))return placeBuilding(t,tx,ty);}return null;};
      const adv=s=>{for(let i=0;i<s*20;i++)update(.05);};
      const toasts=()=>[...document.querySelectorAll('#toasts > div')].map(d=>d.textContent).join(' | ');
      // ---- 1. banner on the commander, no text label
      fresh();for(const[t,dx,dy]of[['pylon',-4,0],['pylon',4,0],['spike',0,-5],['pyre',0,5]])put(t,dx,dy);
      G.wave=14;G.plan=null;G.counting=true;startWave();const plan=G.curPlan;const main=plan.cmd.groups.find(g=>g.role==='main');
      let g=null;for(let i=0;i<1600&&!(g&&g.cmd&&g.state==='march'&&g.t>3);i++){update(.05);g=API.groups.get(main.id);}
      check(g&&g.cmd&&g.cmd.alive,'Commander group is on the field ('+(g&&g.state)+')');
      const c=g.cmd;c.vis=true;centerOn(c.x,c.y);const texts=[];const ft=ctx.fillText;ctx.fillText=function(s){texts.push(String(s));return ft.apply(this,arguments);};
      g.barkT=0;const n0=API.bannerDraws||0;ctx.save();ctx.setTransform(cam.z,0,0,cam.z,-cam.x*cam.z,-cam.y*cam.z);v5DrawWorldOverlay(1);ctx.restore();ctx.fillText=ft;
      check((API.bannerDraws||0)>n0,'The commander carries a drawn banner');
      check(!texts.some(s=>s.includes(g.title)||s.includes('⚑')),'No floating title label on the commander (texts drawn: '+JSON.stringify(texts.slice(0,4))+')');
      // ---- 2. kill the commander: bounty, banner falls, formation breaks, troops disorganised
      const members=g.members.filter(z=>z.alive);const spd0=new Map(members.map(z=>[z,z.spd]));const gold0=G.gold,souls0=G.souls||0;
      const exp=API.bountyFor(g,c,G.wave);hurtZ(c,1e9,'hero',true);
      check(g.state==='done','Killing the commander breaks its formation');
      check(G.gold-gold0>=exp.gold&&(G.souls-souls0)>=exp.souls,`Bounty paid: +${exp.gold} gold, +${exp.souls} souls (gold delta ${Math.round(G.gold-gold0)})`);
      check(/banner taken/.test(toasts()),'Bounty shown as a toast: '+toasts().slice(-120));
      check(API.fx.some(f=>f.k==='bounty')&&API.fx.some(f=>f.k==='fall'),'Bounty glow and falling banner effects play');
      check(members.every(z=>!z.cbuff&&!z.cg),'Troops lose the commanded buff');
      const alive=members.filter(z=>z.alive);check(alive.length>0&&alive.every(z=>z.disorgU>G.time&&z.spd<spd0.get(z)),`Troops are disorganised (${alive.length} slowed for ${API.DISORG.t}s)`);
      const zt=alive[0];zt.hp=zt.maxHp=1e6;const h0=zt.hp;hurtZ(zt,100,'tower',true);check(Math.abs((h0-zt.hp)-100*API.DISORG.taken)<2,'Disorganised troops take +'+Math.round((API.DISORG.taken-1)*100)+'% damage');
      adv(API.DISORG.t+1);check(alive.filter(z=>z.alive).every(z=>!(z.disorgU>G.time)&&Math.abs(z.spd-spd0.get(z))<1e-6),'They recover after '+API.DISORG.t+'s');
      // ---- 3. bounty scaling
      const gC={role:'main',tough:1.2,title:'x'},gB={role:'main',tough:1.2,title:'x'},gF={role:'feint',tough:1.2,title:'x'};
      const b16=API.bountyFor(gC,{captain:1},16),b24=API.bountyFor({role:'main',tough:2.4},{captain:1},24),bb=API.bountyFor(gB,{boss:true},16),bf=API.bountyFor(gF,{captain:1},16);
      check(b24.gold>b16.gold&&b24.souls>b16.souls,`Bounty scales with wave and toughness (w16 ${b16.gold}g → w24 ${b24.gold}g)`);
      check(bb.gold>b16.gold&&b16.gold>bf.gold,`Warlord > captain > feint captain (${bb.gold}/${b16.gold}/${bf.gold} gold)`);
      // ---- 4. free upgrade token + relic (forced rolls)
      Math.random=()=>0;const gi0=gitems.length;const tk0=API.tokens();const fake={id:777,role:'main',title:'Bone Captain',tough:1.5};
      const zc=spawnZombie('fatTank',B().x+300,B().y);zc.captain=1;const pb=API.payBounty(fake,zc);Math.random=rnd;
      check(pb.tok&&API.tokens()===tk0+1,'A commander can drop a free tower upgrade');check(gitems.length>gi0&&pb.relic,'…and occasionally a relic ('+pb.relic+')');
      const sp=buildings.find(b=>b.alive&&b.type==='spike');G.gold=0;const l0=sp.lvl;upgrade(sp);
      check(sp.lvl===l0+1&&G.gold===0&&API.tokens()===tk0,'The token pays for the next tower upgrade');G.gold=1e6;
      G.cmdAdapt.noTok=0;Math.random=()=>.99;let got=0;for(let i=0;i<API.BOUNTY.tok.pity;i++)if(API.payBounty(fake,zc).tok)got++;Math.random=rnd;check(got===1,'Pity timer: a token at least every '+API.BOUNTY.tok.pity+' commander kills');
      // ---- 5. target-commander priority
      G.wave=16;for(const z of zombies)z.alive=false;const near=spawnZombie('shambler',sp.x+40,sp.y);const cm=spawnZombie('fatTank',sp.x+150,sp.y);
      const gg={id:4242,role:'main',title:'Bone Captain',members:[],state:'engage',t:0,dt:1,ax:cm.x,ay:cm.y,hx:0,hy:1,cmd:cm,wave:16,tactics:[],scatterT:0,tough:1};API.groups.set(4242,gg);cm.cmdG=4242;cm.cg=4242;near.spd=cm.spd=0;update(.01);
      const shoot=()=>{const n=projs.length;sp.cd=0;updateBuilding(sp,.05);const p=projs[n];return p&&p.target;};
      sp.tgtCmd=0;const t1=shoot();sp.tgtCmd=1;const t2=shoot();check(t1===near&&t2===cm,'"Target commanders" makes a tower shoot the commander first');
      G.selB=sp;$('selP').style.display='block';API.panelTick();check(!!$('cmdPrioB'),'The priority toggle appears in the tower panel');
      API.groups.delete(4242);cm.alive=false;near.alive=false;
      // ---- 6. adaptation cap
      const hist=(o)=>Object.assign({w:20,side:[0,0,0,0,0,0,0,0],splash:0,single:0,tower:1000,minion:0,mageD:0,hero:0,spells:{},area:0,minions:4,mages:0,walls:0,splashW:0,singleW:0},o);
      const many=hist({splash:9000,single:1000,splashW:3000,singleW:600,side:[8000,0,0,0,1000,0,0,1000],minions:24,mages:12,minion:5000,mageD:3000,area:8,areaSp:{meteor:8},walls:30});
      G.cmdAdapt={hist:[many],active:[],nid:50};const trig=API.chooseAdaptations(API.profile(),API.readDefence());check(trig.length>=3,'Several adaptations trigger ('+trig.map(x=>x.k)+')');
      const pc=buildWave(19,{graves:graveTiles,seed:G.seed});API.shapePlan(pc);
      check(pc.cmd.adapt.length===API.CAP.max&&pc.cmd.adapt.join()===trig.slice(0,2).map(x=>x.k).join(),`Only the ${API.CAP.max} highest-priority adaptations are active (${pc.cmd.adapt})`);
      check(pc.cmd.suppressed.length===trig.length-2,'The rest are suppressed ('+pc.cmd.suppressed+')');
      check(API.intelLines().filter(l=>!/toughness|scavengers/.test(l)).length<=API.CAP.max,'Intel line lists at most two adaptations');
      const seq=[];const st={streak:{}};const two=[{k:'a',score:.9},{k:'b',score:.85},{k:'c',score:.8}];for(let i=0;i<4;i++)seq.push(API.capAdaptations(two,st).map(x=>x.k).join(''));
      check(seq[0]==='ab'&&seq.some(s=>s.includes('c')),'Habits used two waves running fade so others rotate in ('+seq.join(' → ')+')');
      // ---- 7. recovery waves
      const count=p=>p.spawns.filter(s=>s.sector!=='GRAVE').length;
      G.cmdAdapt={hist:[hist({})],active:[],nid:60,press:.36,lastTough:1.5,prevAd:[{k:'rush',txt:'rushes your single-target towers (70%)',score:.7}]};
      const base16=buildWave(16,{graves:graveTiles,seed:G.seed});base16.spawns.forEach(s=>{s._h=s.hpMul||base16.hpMul||1;});const norm=JSON.parse(JSON.stringify(base16)),rec=JSON.parse(JSON.stringify(base16));
      G.cmdAdapt.lastW=99;API.shapePlan(norm);const normTough=norm.cmdTough;G.cmdAdapt.lastTough=1.5;G.cmdAdapt.prevAd=[{k:'rush',txt:'rushes your single-target towers (70%)',score:.7}];
      Object.assign(G.cmdAdapt,{lastW:15,lastBoss:true,held:true,lastRecov:false});API.shapePlan(rec);
      check(rec.recovery&&rec.recovery.reason==='boss','The wave after a boss wave is a recovery (scavenger) wave');
      check(count(rec)<count(norm)*.72,`Scavenger wave is lighter: ${count(rec)} vs ${count(norm)} troops`);
      check(rec.cmdTough===1.5&&normTough>1.5,`Escalation held (x${rec.cmdTough}, would be x${normTough})`);
      const sR=rec.spawns.find(s=>!s.boss&&s.sector!=='GRAVE'&&!s.cmd&&s._h);const hpR=sR.hpMul/sR._h;check(Math.abs(hpR-1.5*API.RECOV.hp)<.02,'Scavengers are weaker (hp x'+hpR.toFixed(2)+')');
      check(rec.cmd.adapt.join()==='rush'&&G.cmdAdapt.prevAd.length===1,'No new adaptation on a scavenger wave');
      Object.assign(G.cmdAdapt,{lastW:17,lastBoss:false,held:false,lastRecov:false});const r18=buildWave(18,{graves:graveTiles,seed:G.seed});API.shapePlan(r18);check(r18.recovery&&r18.recovery.reason==='bad','A wave that hurt you is followed by a scavenger wave');
      Object.assign(G.cmdAdapt,{lastW:19,lastBoss:false,held:false,lastRecov:false});const r20=buildWave(20,{graves:graveTiles,seed:G.seed});API.shapePlan(r20);check(!r20.recovery,'Boss waves are never scavenger waves');
      Object.assign(G.cmdAdapt,{lastW:20,lastBoss:true,held:false,lastRecov:true});const r21=buildWave(21,{graves:graveTiles,seed:G.seed});API.shapePlan(r21);check(!r21.recovery,'Never two scavenger waves in a row');
      G.curPlan=rec;API.cur.w=16;API.cur.base0=1;G.base.hp=G.base.maxHp;const pr0=G.cmdAdapt.press;API.finishWaveStats();check(G.cmdAdapt.press===pr0&&G.cmdAdapt.lastRecov,'Pressure is frozen over a scavenger wave');
      // full path: banner note
      fresh();G.wave=15;G.cmdAdapt={hist:[hist({})],active:[],nid:70,lastTough:1.3};API.cur.w=15;API.cur.base0=1;API.cur.tw0=0;G.curPlan={wave:15,spawns:[{boss:true}]};G.plan=null;G.counting=true;startWave();
      check(G.curPlan.recovery&&/Scavenger wave/.test($('banner').innerHTML),'The wave banner quietly marks the scavenger wave');
      // ---- 8. save/load keeps the new state
      G.cmdAdapt.tok=2;G.cmdAdapt.bounty={kills:3,gold:500,souls:30,tokens:2,relics:1};const sp2=put('spike',0,-5)||buildings.find(b=>b.alive&&b.type==='spike');sp2.tgtCmd=1;
      const zd=spawnZombie('shambler',B().x+400,B().y);const sd=zd.spd;zd.disorgU=G.time+3;zd.dsSpd=sd;zd.dsDmg=zd.dmg;zd.spd=sd*.8;
      const sv=JSON.parse(JSON.stringify(serializeGame()));loadGameData(sv);G.paused=true;
      check(API.tokens()===2&&G.cmdAdapt.bounty.kills===3&&G.cmdAdapt.lastTough===1.3&&G.curPlan.recovery,'Tokens, bounty totals, escalation and recovery state survive save/load');
      check(buildings.some(b=>b.alive&&b.type==='spike'&&b.tgtCmd),'Tower priority survives save/load');
      check(zombies.filter(z=>z.alive&&z.type==='shambler').every(z=>!(z.disorgU>0)&&z.dsSpd==null),'Loaded troops are restored from disorganised state');
      fresh();check(!G.cmdAdapt||!G.cmdAdapt.tok,'A new game starts with no tokens or commander memory');
      return res;});
    for(const l of out)console.log('ok -',l);
    assert.deepEqual(errors,[],'page errors: '+errors.join('\n'));
    console.log(`commander-banners: ${out.length} checks passed`);
  }finally{if(browser)await browser.close();server.close();}
})().catch(e=>{console.error(e);process.exit(1);});
