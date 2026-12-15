const assert=require('node:assert/strict');
const {chromium}=require('playwright');
// Act II engagement: every unit on both sides must fight when an opponent is in reach, and the stronghold garrison must be
// dense, clustered and posted on the gate, towers and walls. (v5.8.15)
(async()=>{
 const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
 try{
  const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
  page.on('pageerror',e=>{errors.push(String(e));console.error(e);});
  page.on('console',m=>{if(m.type()==='error'){errors.push(m.text());console.error(m.text());}});
  await page.goto((process.env.GAME_URL||'http://127.0.0.1:8768/')+'?act=2');await page.waitForFunction(()=>window.__game?.siege,null,{timeout:60000});
  const report=await page.evaluate(async()=>{
   const passed=[],check=(ok,label,info)=>{if(!ok)throw Error(label+(info!==undefined?' '+JSON.stringify(info):''));passed.push(label);};
   const api=window.__game.siege;
   const fresh=seed=>{newGame(false,seed);chooseDoctrine('commander');startGame(20,65);G.paused=true;G.gold=99999;G.souls=9999;};
   // ---- 1. Garrison layout -------------------------------------------------------------------------------------------
   fresh(42424);
   const guards=zombies.filter(z=>z.alive&&z.fortressGuard&&!z.standardGuard),std=zombies.filter(z=>z.alive&&z.standardGuard);
   const structs=zombies.filter(z=>z.alive&&z.siegeStructure&&!z.encampmentId);
   const edge=structs.filter(z=>['wall','tower','gate'].includes(z.siegeStructure));
   const near=(a,list,r)=>list.filter(b=>b!==a&&Math.hypot(a.x-b.x,a.y-b.y)<r).length;
   const wallDist=z=>Math.min(...edge.map(w=>Math.hypot(w.x-z.x,w.y-z.y)-w.r));
   const garrison={total:guards.length,standard:std.length,posts:{},ranged:guards.filter(z=>z.type==='spitter').length};
   for(const z of guards)garrison.posts[z.post||'none']=(garrison.posts[z.post||'none']||0)+1;
   check(guards.length>=40&&guards.length<=56,'Stronghold garrison is dense (40-56 defenders; was 24 on a lattice)',garrison);
   check(guards.every(z=>z.post),'Every defender is assigned to the gate, a tower, a wall post or the keep',garrison);
   check((garrison.posts.gate||0)>=8&&(garrison.posts.tower||0)>=12&&(garrison.posts.wall||0)>=12,'The gate, towers and wall faces each have a crew',garrison);
   check(guards.every(z=>near(z,guards,90)>=1),'No defender stands alone: each has a neighbour within three tiles');
   const nn=z=>Math.min(...guards.filter(o=>o!==z).map(o=>Math.hypot(o.x-z.x,o.y-z.y))),meanNN=guards.reduce((s,z)=>s+nn(z),0)/guards.length;
   garrison.meanNearestNeighbourPx=Math.round(meanNN);
   check(meanNN<=55,'Defenders stand shoulder to shoulder in clusters (mean nearest-neighbour distance 55px or less; the old lattice was 96px)',garrison);
   check(guards.filter(z=>wallDist(z)<120).length>=guards.length*.85,'Defenders man the walls, towers and gate instead of the open yard');
   const towerCrews=structs.filter(z=>z.siegeStructure==='tower').map(t=>guards.filter(z=>Math.hypot(z.x-t.x,z.y-t.y)<120).length);
   check(towerCrews.every(n=>n>=2),'Every tower has at least two defenders beside it',towerCrews);
   check(guards.every(z=>!bAt[tileAt(z.homeX,z.homeY)]),'No defender is posted inside a solid structure');
   // ---- 2. Wall-hugging infantry strike the wall -----------------------------------------------------------------------
   const step=(n,dt=.05)=>{for(let i=0;i<n;i++)update(dt);};
   {
    fresh(1234);const wall=zombies.find(z=>z.alive&&z.siegeStructure==='wall'&&z.tx===122&&z.ty===56);
    const crew=[];for(let k=0;k<10;k++){const u=api.spawnRecruit('warrior',wall.x-60-(k%2)*30,wall.y-90+k*20,'barracks');u.order={type:'attack',target:wall};u.rise=0;crew.push(u);}
    for(const z of zombies)if(z.alive&&z.siegeStructure)z.cd=99;
    const hits=new Map(crew.map(u=>[u,0]));
    for(let i=0;i<160;i++){update(.05);for(const u of crew)if(u.cd>(u._cd||0)+.01)hits.set(u,hits.get(u)+1);for(const u of crew)u._cd=u.cd;}
    check(crew.every(u=>hits.get(u)>0),'Every melee unit ordered onto a wall swings at it within eight seconds',crew.map(u=>hits.get(u)));
   }
   // ---- 3. Full assault on the fortress -------------------------------------------------------------------------------
   const assault=(seed,secs)=>{
    fresh(seed);
    const gens=units.filter(u=>!u.dead&&u.utype!=='hero'),real=gens.find(u=>(u.rank||0)>=16);
    if(real)for(let n=0;n<6;n++)api.spawnRecruit(n%3===2?'mage':'warrior',real.x+Math.cos(n)*45,real.y+30+Math.sin(n)*45,'general',real);
    for(let n=0;n<30;n++)api.spawnRecruit(n%3===2?'mage':n%7===6?'runner':'warrior',700+(n%8)*24,2280+Math.floor(n/8)*24,'barracks');
    const army=units.filter(u=>!u.dead&&!u.engine);
    for(const u of army){u.x=113*T+(Math.random()-.5)*160;u.y=64*T+(Math.random()-.5)*160;u.order={type:'guard',x:u.x,y:u.y};u.navRoute=null;}
    issueOrder(army,'amove',139*T,64*T);
    const defenders=zombies.filter(z=>z.alive&&z.fortressGuard&&z.post&&z.post!=='keep'&&z.post!=='standard');
    const S=new Map(),get=e=>{let s=S.get(e);if(!s){s={atk:0,cd:e.cd,streak:0,maxStreak:0,first:null,elig:null,eligAtk:null};S.set(e,s);}return s;};
    const t0=G.time,dt=.05;
    for(let i=0;i<Math.round(secs/dt);i++){
     update(dt);const now=G.time-t0;
     const liveZ=zombies.filter(z=>z.alive&&!z.hidden&&z.rise<=0),liveU=units.filter(u=>!u.dead&&!u.host);
     const nearest=(e,list)=>{let b=1e9;for(const o of list){if(o===e)continue;const d=Math.hypot(o.x-e.x,o.y-e.y)-(o.r||0);if(d<b)b=d;}return b;};
     for(const u of army){if(u.dead||u.host)continue;const s=get(u);const hit=u.cd>s.cd+.01;s.cd=u.cd;if(hit){s.atk++;s.first??=now;}
      const melee=!(MINIONS[u.utype]&&MINIONS[u.utype].proj),acq=u.utype==='hero'?effRange(u)+50:(melee?(u.utype==='rboss'?230:190):effRange(u)+50);
      const idle=!hit&&u.cd<-.5&&u.rise<=0&&Math.hypot(u.vx||0,u.vy||0)<3&&nearest(u,liveZ)<acq;
      s.streak=idle?s.streak+dt:0;s.maxStreak=Math.max(s.maxStreak,s.streak);}
     for(const z of defenders.concat(zombies.filter(z=>z.alive&&z.defender&&!z.encampmentId&&z.post==='keep'))){if(!z.alive){get(z).deadAt??=now;continue;}const s=get(z);const hit=z.cd>s.cd+.01;s.cd=z.cd;if(hit){s.atk++;s.first??=now;}
      const reach=(z.def.ranged?z.def.ranged.range*T:z.r+8)-12,d=nearest(z,liveU)+4;
      if(d<reach&&s.elig==null&&now<secs-8)s.elig=now;if(s.elig!=null&&s.eligAtk==null&&hit)s.eligAtk=now-s.elig;
      const idle=!hit&&z.cd<-.5&&!z.gateTransit&&Math.hypot(z.vx||0,z.vy||0)<4&&d<(z.post?300:230);
      s.streak=idle?s.streak+dt:0;s.maxStreak=Math.max(s.maxStreak,s.streak);}
    }
    const P=army.map(u=>S.get(u)).filter(Boolean),D=defenders.map(z=>S.get(z)).filter(Boolean);
    const fails=defenders.filter(z=>{const s=S.get(z);return s&&s.elig!=null&&(s.deadAt==null||s.deadAt-s.elig>=6)&&!(s.eligAtk!=null&&s.eligAtk<=6);}).map(z=>{const s=S.get(z);return [z.type,z.post,+s.elig.toFixed(1),s.eligAtk,s.deadAt&&+s.deadAt.toFixed(1),Math.round(z.x/T),Math.round(z.y/T),z.siegeTarget?'T':'-',z.cd.toFixed(1),z.alive];});
    const ef=defenders.filter(z=>{const s=S.get(z);return s&&s.maxStreak>5;}).map(z=>{let nb=null,bd=1e9;for(const u of units){if(u.dead||u.host)continue;const d=Math.hypot(u.x-z.x,u.y-z.y)-u.r;if(d<bd){bd=d;nb=u;}}return [z.type,z.post,z.alive,Math.round(z.x/T*10)/10,Math.round(z.y/T*10)/10,Math.round(z.homeX/T),Math.round(z.homeY/T),Math.round(bd),z.siegeTarget?'T':'-',(z.skip&&z.skip.size)||0,!!z.gateTransit,!!z.routeIssue,+S.get(z).maxStreak.toFixed(1)];});
    const pf=army.filter(u=>{const s=S.get(u);return s&&s.maxStreak>5;}).map(u=>{let nb=null,bd=1e9;for(const z of zombies){if(!z.alive||z.hidden)continue;const d=Math.hypot(z.x-u.x,z.y-u.y)-z.r;if(d<bd){bd=d;nb=z;}}return [u.utype,u.order.type,Math.round(u.x/T),Math.round(u.y/T),nb&&(nb.siegeStructure||nb.type),Math.round(bd),u.cur?'cur':'-',(u.skip&&u.skip.size)||0,+S.get(u).maxStreak.toFixed(1)];});
    return {player:{pf,n:P.length,never:P.filter(s=>s.atk===0).length,maxIdle:+Math.max(...P.map(s=>s.maxStreak)).toFixed(1),worstIdle:P.filter(s=>s.maxStreak>5).length,firstMax:+Math.max(...P.filter(s=>s.first!=null).map(s=>s.first)).toFixed(1)},
            enemy:{ef,fails,n:D.length,eligible:D.filter(s=>s.elig!=null&&(s.deadAt==null||s.deadAt-s.elig>=6)).length,attackedWhenEligible:D.filter(s=>s.elig!=null&&(s.deadAt==null||s.deadAt-s.elig>=6)&&s.eligAtk!=null&&s.eligAtk<=6).length,maxIdle:+Math.max(...D.map(s=>s.maxStreak)).toFixed(1),worstIdle:D.filter(s=>s.maxStreak>5).length,attackedAny:D.filter(s=>s.atk>0).length}};
   };
   const runs=[];
   for(const seed of [42424,54321,777]){
    const r=assault(seed,40);runs.push(r);
    check(r.player.n>=40,'Assault scenario fields a full army',r);
    check(r.player.never<=1,'Every player unit attacks within 40 seconds of the assault (at most one stray)',r);
    check(r.player.worstIdle<=1&&r.player.maxIdle<12,'No more than one player unit (a stunned or boxed-in straggler) stands idle for 5+ seconds with an enemy in reach',r);
    check(r.enemy.worstIdle<=1&&r.enemy.maxIdle<12,'No more than one defender (a gate-corridor jam) stands idle for 5+ seconds with an attacker in reach',r);
    check(r.enemy.attackedWhenEligible>=r.enemy.eligible*.9,'At least 90% of defenders that get an attacker in weapon range fire within six seconds',r);
   }
   check(runs.reduce((s,r)=>s+r.enemy.eligible,0)>=6,'The scenario put enough attackers in defenders\' weapon range to be meaningful',runs.map(r=>r.enemy.eligible));
   // ---- 4. A breach does not jam the garrison against the throne --------------------------------------------------------
   {
    fresh(42424);const s=G.siege,wall=zombies.find(z=>z.alive&&z.siegeStructure==='wall'&&z.tx===132&&z.ty===50);
    hurtZ(wall,1e9,'none',true,undefined);killZ(wall,'none');
    for(let i=0;i<20*20;i++)update(.05);
    const heart=s.heart;
    const stuck=zombies.filter(z=>z.alive&&z.fortressGuard&&z.task==='guard'&&bAt[tileAt(z.homeX,z.homeY)]);
    const piled=zombies.filter(z=>z.alive&&z.fortressGuard&&z.task==='guard'&&Math.hypot(z.x-z.homeX,z.y-z.homeY)>80&&z.routeIssue);
    check(s.breached,'The breach test opens the wall');
    check(stuck.length===0,'Fallback homes are open ground, not inside the throne',stuck.length);
    check(piled.length===0,'No fallback defender is jammed without a route',piled.length);
   }
   return {passed,garrison,runs};
  });
  assert.deepEqual(errors,[],'No browser errors');
  console.log('PASS Act II engagement',JSON.stringify(report.garrison),JSON.stringify(report.runs));
  report.passed.forEach(p=>console.log('  ok',p));
 }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
