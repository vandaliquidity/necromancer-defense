// v5.8.5 boss body-push physics. A boss that is moving shoves every unit in its path or overlapping its footprint
// (enemy horde units AND the player's minions and hero) outward from its body and a little along its travel
// direction. Soft, mass-based impulse -> push velocity that decays with friction, so units visibly slide; a hard
// shove also staggers the unit for 0.3-0.6 s (movement and attacks interrupted, the same for both sides), with a
// short immunity afterwards so nobody is stun-locked. NO damage and no hp change of any kind.
//
// Runs AFTER the normal frame (movement, separation) as a wrapper around update(): it only nudges x/y of pushed
// units (against buildings / map edge, per axis, in small steps) and sets a stagger timer. Shared code touched:
// nothing except wrapping update(), updateUnit() and the draw functions (lean). Spatial grid = the game's own
// zombie / unit hash, so cost is ~ a few cells per moving boss. ?bosspush=0 or __bossPush.on=false turns it off.
(function(){
 if(typeof zombies==='undefined'||typeof update!=='function'||typeof hashQuery!=='function'||typeof tileAt!=='function')return;
 const cfg={
  base:210,       // px/s push speed for strength 1, mass ratio 1
  vcap:330,       // never faster than this
  friction:5.4,   // 1/s exponential decay of push velocity (slides ~ v/5.4 px)
  accel:16,       // 1/s: how fast push velocity chases the target while in contact (soft)
  minSpeed:7,     // boss must move at least this fast (px/s) to push
  margin:9,       // extra reach beyond body + victim radius
  hardAt:.1,     // 'hard' shove level that triggers a stagger
  stagMin:.3,stagMax:.6,
  stagImmune:.9,  // s of stagger immunity after a stagger ends (slide still applies)
  dustEvery:.32,
 };
 const api={stagLo:9,stagHi:0,on:true,cfg,pushed:0,staggers:0,dust:0,maxStep:0,active:0,bossesMoving:0,lastMs:0,msAvg:0};
 try{if(/[?&]bosspush=0/.test(location.search))api.on=false;}catch(e){}
 window.__bossPush=api;
 // strength = type multiplier x size; Leviathan > Rot King > Abomination push hardest
 const TYPE_MULT={leviathan:1.6,rotKing:1.4,abomination:1.55,gravelord:1.0,plagueMother:1.0,stalker:.9,bruteMini:.9,alphaHound:.55};
 const strengthOf=b=>(TYPE_MULT[b.type||b.srcType]||.85)*Math.min(1.5,Math.max(.55,b.r/32));
 api.strengthOf=strengthOf;
 const isBoss=z=>(z.alive&&z.boss&&!z.siegeStructure&&!z.siegeWagon&&!z.hidden&&z.type!=='pit'||!z.dead&&z.utype==='rboss'&&z.srcType==='leviathan')&&!(z.rise>0);
 // who can be shoved: ordinary horde units and the player's minions / hero. Other bosses, elites, structures, siege
 // machines, revived bosses, passengers and units up on a wall walkway are left alone.
 function pushable(e){
  if(e.kind==='z'){
   return e.alive&&!e.boss&&!e.elite&&!e.siegeStructure&&!e.siegeWagon&&!e.siegeGeneral&&!e.hidden&&!(e.rise>0)&&e.type!=='pit';}
  return !e.dead&&!e.host&&!e.engine&&!e.wallLevel&&!(e.rise>0)&&e.utype!=='rboss'&&e.r<22;}
 api.pushable=pushable;
 function blocked(x,y,r){const pr=Math.min(r*.6,9);
  for(let i=0;i<4;i++){const t=tileAt(x+((i&1)?pr:-pr),y+((i&2)?pr:-pr));if(t<0)return true;const b=bAt[t];if(b&&b.alive!==false)return true;}
  return false;}
 api.blocked=blocked;
 const act=[];                              // entities currently sliding (the only ones integrated each frame)
 function activate(e){if(!e._pa){e._pa=1;act.push(e);}}
 function dustAt(e,hard){const T0=G.time;if(e._pdT>T0||api.dust>=1e9)return;e._pdT=T0+cfg.dustEvery;
  if(frameDust>=3)return;frameDust++;api.dust++;
  const bk=window.__baked;
  try{if(bk&&bk.puff)bk.puff(e.x+rand(-3,3),e.y+e.r*.3,'smoke',.16+.16*hard,.9,{vy:-9,a:.3+.2*hard});}catch(_){}
  if(typeof part==='function'){const n=1+(hard>.6?2:0);for(let i=0;i<n;i++)part(e.x+rand(-5,5),e.y+e.r*.35,rand(-40,40)+e.pvx*.15,-rand(8,26),rand(.35,.6),'rgba(150,126,96,1)',rand(1.6,2.8),false,40);}}
 let frameDust=0;
 function shove(b,dir,speed,dt,e){
  const R=b.r,S=strengthOf(b);
  let cx=b._pcx,cy=b._pcy;const whale=(b.type||b.srcType)==='leviathan';
  if(whale){const a=b._levMotion?.heading??b.face,ax=Math.cos(a),ay=Math.sin(a),along=Math.max(-R*1.7,Math.min(R*2.2,(e.x-b.x)*ax+(e.y-b.y)*ay));cx=b.x+ax*along;cy=b.y+ay*along;}
  const dx=e.x-cx,dy=e.y-cy,d=Math.hypot(dx,dy),rr=R*(whale?.8:1.05)+e.r+cfg.margin;
  if(d>=rr||!pushable(e))return;
  {const t0=tileAt(e.x,e.y);if(t0<0||bAt[t0])return;}                              // inside a building tile / ramp / off map
  let nx,ny;if(d>.5){nx=dx/d;ny=dy/d;}else{nx=-dir.y;ny=dir.x;}
  let px=nx*.9+dir.x*.4,py=ny*.9+dir.y*.4;const pl=Math.hypot(px,py)||1;px/=pl;py/=pl;
  const depth=1-d/rr;
  const mu=e.r*e.r,q=R*R/(R*R+mu);             // mass ratio: heavier boss / lighter victim -> bigger share of the impulse
  const light=Math.min(1.7,Math.max(.45,Math.pow(10/e.r,1.6)));  // light units fly farther than heavy ones
  const sf=.55+.45*Math.min(1,speed/Math.max(20,b.spd||b.speed||30));
  const vt=Math.min(cfg.vcap,cfg.base*S*q*light*(.3+.7*depth)*sf);
  e.pvx=e.pvx||0;e.pvy=e.pvy||0;
  const cur=e.pvx*px+e.pvy*py;
  if(cur<vt){const add=(vt-cur)*Math.min(1,dt*cfg.accel);e.pvx+=px*add;e.pvy+=py*add;}
  const sp=Math.hypot(e.pvx,e.pvy);if(sp>cfg.vcap){e.pvx*=cfg.vcap/sp;e.pvy*=cfg.vcap/sp;}
  activate(e);
  const hard=Math.min(1,Math.max(0,(vt-60)/150));
  if(hard>cfg.hardAt){
   if(G.time>=(e._pImm||0)){const st=cfg.stagMin+(cfg.stagMax-cfg.stagMin)*hard;e._pImm=G.time+st+cfg.stagImmune;api.staggers++;api.stagLo=Math.min(api.stagLo,st);api.stagHi=Math.max(api.stagHi,st);
    if(e.kind==='u')e.stagT=Math.max(e.stagT||0,st);else e.stunT=Math.max(e.stunT||0,st);e._pst=st;}
   dustAt(e,hard);}
  api.pushed++;}
 function tick(dt){
  frameDust=0;
  // 1) bosses that are actually moving shove whatever is in their footprint
  let moving=0;
  for(let side=0;side<2;side++){const list=side?units:zombies;
  for(let i=0;i<list.length;i++){const b=list[i];if(!isBoss(b))continue;
   const px=b._bpx,py=b._bpy;b._bpx=b.x;b._bpy=b.y;if(px===undefined||dt<=0)continue;
   const ddx=b.x-px,ddy=b.y-py,dd=Math.hypot(ddx,ddy);if(dd>70)continue;                 // spawn / teleport: ignore
   const sp=dd/dt;b._bv=(b._bv||0)*.6+sp*.4;                                           // smoothed speed
   if(b._bv<cfg.minSpeed)continue;
   if(dd>.01){const k=.5;b._bdx=(b._bdx===undefined?ddx/dd:b._bdx*(1-k)+ddx/dd*k);b._bdy=(b._bdy===undefined?ddy/dd:b._bdy*(1-k)+ddy/dd*k);}
   let dl=Math.hypot(b._bdx||0,b._bdy||0);if(dl<.05)continue;const dir={x:b._bdx/dl,y:b._bdy/dl};
   moving++;
   const lead=Math.min(b.r*.5,b._bv*.3);b._pcx=b.x+dir.x*lead;b._pcy=b.y+dir.y*lead;
   const reach=(b.type||b.srcType)==='leviathan'?b.r*3.1+cfg.margin+22:b.r*1.05+lead+cfg.margin+22;
   hashQuery(zh,b._pcx,b._pcy,reach,e=>{if(e!==b&&e.alive)shove(b,dir,b._bv,dt,e);});
   if(b.kind!=='u')hashQuery(uh,b._pcx,b._pcy,reach,e=>{if(!e.dead)shove(b,dir,b._bv,dt,e);});}}
  api.bossesMoving=moving;
  // 2) integrate sliding units: small sub-steps, clamped per axis against buildings and the map edge
  const fr=Math.exp(-dt*cfg.friction);let n=0;
  for(let i=act.length-1;i>=0;i--){const e=act[i];
   const gone=e.kind==='u'?e.dead:!e.alive;
   let sp=Math.hypot(e.pvx,e.pvy);
   if(gone||sp<5||e.host){e.pvx=e.pvy=0;e._pa=0;e._pl=0;act[i]=act[act.length-1];act.pop();continue;}
   const steps=Math.min(6,Math.ceil(sp*dt/4)),h=dt/steps;let mvd=0;
   for(let s=0;s<steps;s++){
    const nx=e.x+e.pvx*h;if(!blocked(nx,e.y,e.r)){mvd+=Math.abs(nx-e.x);e.x=nx;}else e.pvx*=-.12;
    const ny=e.y+e.pvy*h;if(!blocked(e.x,ny,e.r)){mvd+=Math.abs(ny-e.y);e.y=ny;}else e.pvy*=-.12;}
   if(mvd>api.maxStep)api.maxStep=mvd;
   e.pvx*=fr;e.pvy*=fr;e._pl=sp;n++;}
  api.active=n;
 }
 // test / scripting hook: give an entity a push velocity (still obeys walls, edges and friction)
 api.kick=(e,vx,vy)=>{e.pvx=(e.pvx||0)+vx;e.pvy=(e.pvy||0)+vy;activate(e);};
 // ---- hooks ----
 const _upd=update;
 update=function(dt){const t0=G.time;_upd.apply(this,arguments);
  if(!api.on||G.mode!=='play'||G.time===t0||dt<=0)return;
  const m0=performance.now();tick(dt);const ms=performance.now()-m0;api.lastMs=ms;api.msAvg=api.msAvg*.97+ms*.03;};
 // stagger for the player's side: interrupts movement and attacks (cooldowns keep running so it stays fair)
 const _uu=updateUnit;
 updateUnit=function(u,dt){
  if(u.stagT>0&&!u.dead&&!(u.rise>0)){u.stagT-=dt;u.flash=Math.max(0,u.flash-dt);u.cd-=dt;u.atkAnim=Math.max(0,(u.atkAnim||0)-dt);u.vx=u.vy=0;
   if(u.utype==='hero'){if(u.scd)for(let i=0;i<u.scd.length;i++)u.scd[i]=Math.max(0,u.scd[i]-dt);u.castT=Math.max(0,(u.castT||0)-dt);}
   return;}
  return _uu.apply(this,arguments);};
 // lean: the body lags behind the shove (rotate about the feet, proportional to the slide speed, so it eases out)
 function leaned(fn){return function(e,t){
  if(e._pl>25&&api.on&&!e.host){const k=Math.max(-.42,Math.min(.42,-e.pvx/300*.5));
   ctx.save();const fy=e.y+(e.r||8)*.35;ctx.translate(e.x,fy);ctx.rotate(k);ctx.translate(-e.x,-fy);
   try{return fn.apply(this,arguments);}finally{ctx.restore();}}
  return fn.apply(this,arguments);};}
 if(typeof drawZombie==='function')drawZombie=leaned(drawZombie);
 if(typeof drawMinion==='function')drawMinion=leaned(drawMinion);
 if(typeof drawHero==='function')drawHero=leaned(drawHero);
 try{Object.assign(window.__game,{bossPush:api});}catch(e){}
})();
