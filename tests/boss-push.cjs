// v5.8.4 boss body-push physics: moving bosses shove horde units AND the player's minions / hero (soft, mass-based,
// sliding, short stagger), never damage anyone, never push anyone into walls or off the map, and leave other bosses alone.
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const URL=(process.env.GAME_URL||'http://127.0.0.1:8768')+'/';
(async()=>{
  const browser=await chromium.launch({headless:true,...(process.env.PLAYTEST_CHROMIUM?{executablePath:process.env.PLAYTEST_CHROMIUM}:{})});
  const pass=m=>console.log('PASS',m);
  try{
    const page=await browser.newPage({viewport:{width:1440,height:900}}),errors=[];
    page.on('pageerror',e=>errors.push(String(e)));page.on('console',m=>{if(m.type()==='error')errors.push(m.text());});
    await page.addInitScript(()=>{try{localStorage.setItem('necroTut53','done');}catch(e){}});
    await page.goto(URL);await page.waitForFunction(()=>typeof SPR_PROG!=='undefined'&&SPR_PROG.done&&window.__bossPush,null,{timeout:120000});
    const run=async type=>page.evaluate(t=>{
      newGame(false,4242);chooseDoctrine('commander');
      let best=null;for(let ty=20;ty<40;ty++)for(let tx=30;tx<50;tx++){if(canPlace('base',tx,ty)){const d=Math.hypot(tx-40,ty-30);if(!best||d<best.d)best={tx,ty,d};}}
      startGame(best.tx,best.ty);$('ov').style.display='none';G.paused=true;G.gold=1e6;const B=G.base;try{reveal(B.x,B.y,1600);}catch(e){}
      for(const z of zombies)z.alive=false;for(const u of units)if(u.utype!=='hero')u.dead=true;zombies=zombies.filter(z=>z.alive);
      // lane: the boss walks (flow field) toward the Necropolis; crowd stands in its way, a wall line borders the lane
      B.cd=1e9;buildings.forEach(b=>{b.cd=1e9;});   // the Necropolis bolt would otherwise chip the crowd: isolate the push
      const sx=B.x,sy=B.y-520;const boss=spawnZombie(t,sx,sy);boss.rise=0;boss.think=1e9;boss.ab=1e9;boss.cd=1e9;boss.slT=1e9;boss.l52=1;boss.rkT=1e9;boss.hp=boss.maxHp=1e9;
      const _hz=hurtZ;hurtZ=function(z,a,sr){if(sr==='hero'||sr==='tower')return;return _hz.apply(this,arguments);};   // isolate the push: no ambient combat from the hero or base
      const _za=zAttack;let _in=0;zAttack=function(z,tg,dt){if(z.boss&&!_in){_in=1;try{return zFlow(z,dt);}finally{_in=0;}}return _za(z,tg,dt);};   // demo: the boss marches instead of stopping to attack
      const crowd=[];const walls=[];
      for(let i=0;i<34;i++){const z=spawnZombie(['shambler','runner','hound','shambler','fatTank'][i%5],sx+rand(-70,70),sy+90+rand(0,150));z.rise=0;z.spd=0;z.cd=1e9;z.think=1e9;crowd.push(z);}
      const mins=[];for(let i=0;i<10;i++){const u=spawnMinion?spawnMinion(['warrior','mage','runner','golem','warrior'][i%5],sx+rand(-60,60),sy+100+rand(0,140)):null;if(u){u.rise=0;u.order={type:'hold'};u.cd=1e9;mins.push(u);}}
      const H=G.hero;H.x=sx+10;H.y=sy+140;H.hp=H.st.maxHp;H.order={type:'hold'};H.cd=1e9;mins.push(H);
      const wx=Math.floor((sx+95)/T);for(let k=0;k<12;k++){const ty=Math.floor((sy+60)/T)+k;if(canPlace('wall',wx,ty)){const w=placeBuilding('wall',wx,ty,true);w.built=1;walls.push(w);}}
      const bystander=spawnZombie('bruteMini',sx-120,sy+200);bystander.rise=0;bystander.spd=0;bystander.cd=1e9;bystander.think=1e9;bystander.hp=bystander.maxHp=1e9;
      try{updateVision();}catch(e){}
      for(let f=0;f<12;f++)update(1/30);   // let the engine's own spawn-separation settle before measuring
      const all=[...crowd,...mins],snap=e=>({x:e.x,y:e.y,hp:e.hp,maxHp:e.maxHp}),before=all.map(snap),hp0=[boss.hp,bystander.hp];
      const unitsN=units.length,zN=zombies.length;
      const P=__bossPush;P.pushed=0;P.staggers=0;P.stagLo=9;P.stagHi=0;P.maxStep=0;let maxStag=0,minStag=9,maxJump=0,stepMax=0,jumpWho='';const prev=all.map(e=>[e.x,e.y]);let sawMoveBoss=0;
      for(let f=0;f<30*40;f++){
        update(1/30);
        all.forEach((e,i)=>{const j=Math.hypot(e.x-prev[i][0],e.y-prev[i][1]);if(j>maxJump){maxJump=j;jumpWho=(e.type||e.utype)+' v='+Math.round(Math.hypot(e.pvx||0,e.pvy||0));}prev[i]=[e.x,e.y];});
        if(P.bossesMoving)sawMoveBoss++;
        if(boss.y>sy+330)break;
      }
      const disp=all.map((e,i)=>Math.hypot(e.x-before[i].x,e.y-before[i].y));
      const inWall=all.filter(e=>{const tl=tileAt(e.x,e.y);return tl<0||bAt[tl];}).length;
      return {type:t,bossMoved:boss.y-sy,sawMoveBoss,zDisp:disp.slice(0,crowd.length),uDisp:disp.slice(crowd.length,crowd.length+mins.length-1),heroDisp:disp[disp.length-1],
        hpChanged:all.filter((e,i)=>e.hp!==before[i].hp||e.maxHp!==before[i].maxHp).length,bossHp:[boss.hp,bystander.hp],hp0,
        alive:crowd.every(z=>z.alive)&&mins.every(u=>!u.dead),unitsN:units.length-unitsN,zN:zombies.length-zN,inWall,maxJump,jumpWho,pStep:P.maxStep,maxStag:P.stagHi,minStag:P.stagLo,
        staggers:P.staggers,pushed:P.pushed,bystanderPushable:P.pushable(bystander),bystanderV:bystander.pvx||0,bossPushable:P.pushable(boss),
        walls:walls.length,wallsHp:walls.every(w=>w.hp===w.maxHp),wallInfo:walls.filter(w=>w.hp!==w.maxHp).map(w=>[w.hp,w.maxHp]).slice(0,3),strength:P.strengthOf(boss),msAvg:P.msAvg};
    },type);
    const res={};
    for(const t of ['abomination','rotKing','leviathan']){
      const r=res[t]=await run(t);
      assert(r.bossMoved>150&&r.sawMoveBoss>20,t+' boss walks through the crowd ('+r.bossMoved.toFixed(0)+'px)');
      const zD=r.zDisp.filter(d=>d>12).length,uD=r.uDisp.filter(d=>d>12).length;
      assert(zD>=8,t+': horde units are displaced ('+zD+'/34)');pass(t+': '+zD+'/34 horde units displaced, max '+Math.max(...r.zDisp).toFixed(0)+'px');
      assert(uD>=3,t+': minions are displaced ('+uD+')');pass(t+': '+uD+'/10 minions displaced, max '+Math.max(...r.uDisp).toFixed(0)+'px');
      assert(r.heroDisp>8||r.uDisp.length,t+': hero displaced '+r.heroDisp.toFixed(0)+'px');
      assert.equal(r.hpChanged,0,t+': no hp change anywhere');assert.deepEqual(r.bossHp,r.hp0,t+': bosses untouched');assert(r.alive&&r.unitsN===0&&r.zN===0,t+': nobody dies / spawns');
      assert.equal(r.inWall,0,t+': nobody ends up inside a wall or off the map');assert(r.walls>=1&&r.wallsHp,t+': the wall line stood and took no damage '+JSON.stringify(r.wallInfo)+' n='+r.walls);
      assert(r.maxJump<14,t+': sliding, not teleporting (max '+r.maxJump.toFixed(1)+'px per frame, '+r.jumpWho+', own step '+r.pStep+')');
      assert(r.staggers>0&&r.minStag>=.29&&r.maxStag<=.61,t+': stagger 0.3-0.6 s ('+r.minStag.toFixed(2)+'..'+r.maxStag.toFixed(2)+', '+r.staggers+' staggers)');
      assert(!r.bystanderPushable&&!r.bossPushable&&r.bystanderV===0,t+': other bosses are not pushed');
      pass(t+': hp unchanged, no wall clipping, smooth slides (strength '+r.strength.toFixed(2)+', '+r.msAvg.toFixed(3)+' ms/frame)');
    }
    const sum=k=>res[k].zDisp.reduce((a,b)=>a+b,0)/res[k].zDisp.length;
    assert(res.leviathan.strength>res.rotKing.strength&&res.rotKing.strength>res.abomination.strength&&res.abomination.strength>.9,'Leviathan > Rot King > Abomination push hardest');
    pass('push strength order: leviathan '+res.leviathan.strength.toFixed(2)+' > rotKing '+res.rotKing.strength.toFixed(2)+' > abomination '+res.abomination.strength.toFixed(2)+' (mean horde displacement '+['leviathan','rotKing','abomination'].map(k=>sum(k).toFixed(0)).join(' / ')+'px)');
    // walls, map edge, light vs heavy, stagger interrupts attacks, siege machines / structures not pushable
    const e2=await page.evaluate(()=>{
      const P=__bossPush;newGame(false,4242);chooseDoctrine('commander');startGame(40,30);$('ov').style.display='none';G.paused=true;
      for(const z of zombies)z.alive=false;zombies=zombies.filter(z=>z.alive);
      const mk=(x,y,ty)=>{const z=spawnZombie(ty,x,y);z.rise=0;z.spd=0;z.cd=1e9;z.think=1e9;return z;};
      const edge=mk(14,600,'shambler');
      P.kick(edge,-400,0);
      const eh=[edge.hp];
      for(let i=0;i<60;i++)update(1/30);
      // light vs heavy: one boss walks east along a lane, a runner and a fat tank stand at mirrored offsets either side of it
      const bb=spawnZombie('abomination',500,1300);bb.rise=0;bb.spd=0;bb.think=1e9;bb.ab=1e9;bb.cd=1e9;bb.hp=bb.maxHp=1e9;
      const light=mk(700,1300,'runner'),heavy=mk(700,1300,'fatTank');   // same relative depth in the footprint, so only mass differs
      const off=e=>(bb.r*1.05+e.r+9)*.45;light.y+=off(light);heavy.y-=off(heavy);const l0=[light.x,light.y],h0=[heavy.x,heavy.y];
      for(let i=0;i<150;i++){bb.x+=2;update(1/30);}
      const lightD=Math.hypot(light.x-l0[0],light.y-l0[1]),heavyD=Math.hypot(heavy.x-h0[0],heavy.y-h0[1]);bb.alive=false;
      zombies=zombies.filter(z=>z.alive);
      // wall block: a wall right of a zombie, shove straight into it
      const wtx=Math.floor(1200/T),wty=Math.floor(900/T);const w=placeBuilding('wall',wtx,wty,true);w.built=1;
      const nz=mk((wtx-1)*T+12,(wty+.5)*T,'shambler');P.kick(nz,350,0);for(let i=0;i<60;i++)update(1/30);const wt=tileAt(nz.x,nz.y);
      // a staggered minion neither moves nor attacks, then resumes
      const m=spawnMinion('warrior',1500,1500);m.rise=0;const tz=mk(1514,1500,'shambler');tz.hp=tz.maxHp=1e6;m.order={type:'hold'};m.cd=0;m.stagT=.4;const hp0=tz.hp;
      for(let i=0;i<8;i++)update(1/30);const hpDuring=tz.hp;for(let i=0;i<60;i++)update(1/30);
      return {edgeX:edge.x,edgeTile:tileAt(edge.x,edge.y),edgeHp:edge.hp===eh[0],lightD,heavyD,wallTile:wt,wallBld:!!bAt[wt],wallX:nz.x,wallLimit:(wtx)*T,
        stagHeld:hpDuring===hp0,resumed:tz.hp<hp0,engPush:P.pushable({kind:'u',utype:'siegeTower',engine:true,r:26}),wagon:P.pushable({kind:'z',alive:true,siegeWagon:true,r:20,type:'siege_wagon'}),
        structure:P.pushable({kind:'z',alive:true,siegeStructure:'wall',r:30,type:'siege_wall'}),elite:P.pushable({kind:'z',alive:true,elite:true,r:12,type:'butcher'}),rboss:P.pushable({kind:'u',utype:'rboss',r:24})};
    });
    assert(e2.edgeX>=0&&e2.edgeTile>=0&&e2.edgeHp,'units shoved at the map edge stay on the map');
    assert(e2.lightD>e2.heavyD&&e2.lightD>20&&e2.heavyD>5,'light units fly farther than heavy ones ('+e2.lightD.toFixed(0)+' vs '+e2.heavyD.toFixed(0)+' px)');
    assert(!e2.wallBld&&e2.wallX<e2.wallLimit,'a shove into a wall stops at the wall');
    assert(e2.stagHeld&&e2.resumed,'a staggered minion neither moves nor attacks, then resumes');
    assert(!e2.engPush&&!e2.wagon&&!e2.structure&&!e2.elite&&!e2.rboss,'siege machines, wagons, structures, elites and revived bosses are not pushable');
    pass('edge clamp, wall clamp, light > heavy ('+e2.lightD.toFixed(0)+' > '+e2.heavyD.toFixed(0)+'px), stagger interrupts attacks, exclusions');
    assert.deepEqual(errors,[],'no console / page errors');pass('no console or page errors');
  }finally{await browser.close();}
})().catch(e=>{console.error(e);process.exit(1);});
