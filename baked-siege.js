// v5.8.1 "Siege & Sovereigns": baked bosses (32 headings, walk cycles, damage stages, ruins), bone-and-stone walls,
// gates and ramps, Act II stronghold walls / gatehouse, and baked siege machines. Sheets come from tools/baker/bake2.py
// (assets/baked2, window.BAKED2). Purely visual: no gameplay state is read for decisions or written except private _b2* fields.
(function(){
 const B=window.BAKED2;if(!B||typeof sprUnit!=='function')return;
 const TAU=Math.PI*2,C48=Math.cos(48*Math.PI/180);
 const api={on:true,IMG:{},want:{},used:{},draws:0,B};window.__baked2=api;
 // Act II runs the classic atlases (SPR_LOW) to save memory, but its walls, gatehouse and machines are only a few
 // lazily loaded sheets, so baked2 stays on there; ?lowmem=1, small-memory devices, ?baked2=0 or the baked-art
 // toggle switch it off.
 const ACT2_=()=>(typeof ACT2!=='undefined'&&ACT2)||(typeof G!=='undefined'&&G.act===2);
 try{const q=location.search;if(/baked2=0/.test(q)||/lowmem=1/.test(q)||localStorage.getItem('necroBaked')==='0')api.on=false;
  else if(!/lowmem=0|baked=1/.test(q)){const mob=matchMedia('(pointer:coarse)').matches&&Math.min(screen.width,screen.height)<=900;if(mob||(navigator.deviceMemory&&navigator.deviceMemory<=4))api.on=false;}}catch(e){}
 const bakedOn=()=>api.on&&(ACT2_()||!window.__baked||window.__baked.on);
 api.active=bakedOn;
 const V=(typeof V5_VERSION!=='undefined'?V5_VERSION:'')+'.'+(B.version||1);
 const gtime=()=>(typeof G!=='undefined'&&G.time)||0;
 // lazy sheet loader: a sheet is fetched the first time something needs it and dropped after 25 s unused
 function img(f){const I=api.IMG[f];api.used[f]=performance.now();if(I)return I;if(!api.want[f]&&bakedOn()){api.want[f]=1;const im=new Image();im.decoding='async';
   im.onload=()=>{api.IMG[f]=im;api.used[f]=performance.now();};im.onerror=()=>{console.warn('baked2 sheet missing',f);};im.src='assets/baked2/'+f+'?v='+V;}return null;}
 api.img=img;
 setInterval(()=>{const now=performance.now();for(const f in api.IMG){if(now-(api.used[f]||0)>25000){delete api.IMG[f];delete api.want[f];}}},5000);
 const cell=(M,i)=>[(i%M.cols)*M.w,((i/M.cols)|0)*M.h];
 const dir32=f=>((Math.round((f||0)/TAU*32)%32)+32)%32;
 const GLC={plague:'rgba(140,255,80,',soul:'rgba(90,255,220,',ember:'rgba(255,140,50,',frost:'rgba(140,210,255,'};
 // ---------------------------------------------------------------- bosses
 const BOSSN={stalker2:'stalker'};
 const bossM=n=>B.boss[BOSSN[n]||n];
 const stageOf=(z,n)=>{if(n==='stalker2')return 2;const f=z.maxHp?z.hp/z.maxHp:1;return f<.34?2:f<.67?1:0;};
 let CUR=null;
 function drawBoss(n,z,x,y,r,face,fr,o){let M=bossM(n);if(!M)return false;
  let st=stageOf(z,n),im=null,nat=false;
  // v5.8.15: a revived boss with its own baked risen sheets (Leviathan: spectral palette baked in) uses them once loaded; until then the enemy sheet.
  if(z.utype==='rboss'&&M.risen&&!window.risenOff){const RM=M._R||(M._R=Object.assign({},M,M.risen));let ri=img(RM.files[st]);for(let k=0;k<3&&!ri;k++)ri=api.IMG[RM.files[k]];if(ri){M=RM;im=ri;nat=true;}}
  if(!im)im=img(M.files[st]);
  if(!im){for(let k=st-1;k>=0&&!im;k--)im=api.IMG[M.files[k]];if(!im)for(let k=st+1;k<3&&!im;k++)im=api.IMG[M.files[k]];if(!im)return false;}
  const rs=r/M.r0*(n==='stalker2'?1.08:1),s=rs/M.P*(o&&o.sc!=null?o.sc:1),t=gtime();
  const pose=n==='leviathan'&&window.__game?.levMotion?.pose(z);
  const di=dir32(face);let c0,c1=-1,a=0;
  if(fr>=5)c0=M.walk;else if(fr===4){c0=M.walk;a=0;}
  else{const ph=pose?pose.phase:((z.anim||0)/.08)/(M.stride*rs);const f=((ph*M.walk)%M.walk+M.walk)%M.walk;c0=Math.floor(f);c1=(c0+1)%M.walk;a=f-c0;}
  const br=(pose?pose.heave:Math.sin(t*2.1+(z.ox||0))*.9)*rs;
  const dx=x-M.ax*s,dy=y+r*.35-M.ay*s-Math.max(0,br),w=M.w*s,h=M.h*s;
  const[sx0,sy0]=cell(M,di*M.nc+c0);ctx.drawImage(im,sx0,sy0,M.w,M.h,dx,dy,w,h);
  if(c1>=0&&a>.12){const ga=ctx.globalAlpha;ctx.globalAlpha=ga*Math.min(1,a*1.15);const[sx1,sy1]=cell(M,di*M.nc+c1);ctx.drawImage(im,sx1,sy1,M.w,M.h,dx,dy,w,h);ctx.globalAlpha=ga;}
  // baked spectral glow: a slow, subtle intensity pulse of the risen sheet's own glow layer (half-res, additive). Static with fxLow.
  if(nat&&M.glow&&!(G&&G.fxLow)){const GM=M.glow,gi=img(GM.file);if(gi){const ga=ctx.globalAlpha,k=di*M.nc+c0;ctx.globalCompositeOperation='lighter';ctx.globalAlpha=ga*(.14+.1*Math.sin(t*2.2+(z.ox||0)));ctx.drawImage(gi,(k%GM.cols)*GM.w,((k/GM.cols)|0)*GM.h,GM.w,GM.h,dx,dy,w,h);ctx.globalCompositeOperation='source-over';ctx.globalAlpha=ga;}}
  if(o&&o.flash>0){const ga=ctx.globalAlpha;ctx.globalCompositeOperation='lighter';ctx.globalAlpha=ga*Math.min(1,o.flash*6)*(o.fa||.55)*.6;ctx.drawImage(im,sx0,sy0,M.w,M.h,dx,dy,w,h);ctx.globalCompositeOperation='source-over';ctx.globalAlpha=ga;}
  // weak point: pulsing glow at the projected core, brighter as the armour is torn away
  const P=M.pts&&M.pts.core;if(P&&!(G&&G.fxLow&&st===0)){const cf=Math.cos(face),sf=Math.sin(face);const px=x+(cf*P[0]-sf*P[1])*rs,py=y+r*.35+(sf*P[0]+cf*P[1]-C48*P[2])*rs-Math.max(0,br);
   const pu=.6+.4*Math.sin(t*(3+st*2)+(z.ox||0));const ga=ctx.globalAlpha;ctx.globalCompositeOperation='lighter';ctx.globalAlpha=ga*(.35+.3*st)*pu;drawGlow(px,py,(10+st*9)*rs*1.2,(GLC[M.el]||GLC.soul)+'.8)');ctx.globalCompositeOperation='source-over';ctx.globalAlpha=ga;
   if(st===2&&Math.random()<.12&&typeof part==='function')part(px+rand(-6,6),py,rand(-12,12),-rand(20,45),.7,(GLC[M.el]||GLC.soul)+'1)',2,true);}
  if(n==='leviathan'&&window.Soulmark&&!window.soulmarkOff)
    Soulmark.paint(ctx,z,x,y,r,face,o?.sc??1,t,br,G.fxLow,nat);
  api.lastBoss=n;api.lastBossOwner=z.utype==='rboss'?'revived':'enemy';api.lastBossFile=M.files[st];api.lastBossPhase=pose?.phase;api.draws++;if(z.utype==='rboss')api.risenDraws=(api.risenDraws||0)+1;return true;}
 const _su=sprUnit;
 // ---------------------------------------------------------------- Necromancer (v5.8.14 remodel): four baked forms, 32 headings, 6 walk cells + 1 cast cell.
 // Form by hero level: 0 hooded mage Lv1-4, 1 skull pauldrons + gold ribcage Lv5-12, 2 unhooded lich Lv13-20, 3 horned crown Lv21-25 (the odd tiers of
 // officer-art's HERO_LV 5/13/21). Visual only; only the active form's sheet stays decoded (the shared 25 s idle eviction drops the others).
 const heroForm=u=>{const L=(u&&u.level)||1;return L<5?0:L<13?1:L<21?2:3;};
 const heroOk=()=>bakedOn()&&B.hero&&!window.necroOff&&!/necro=0/.test(location.search);
 api.heroModel=u=>{if(!u||u!==(typeof G!=='undefined'&&G.hero)||!heroOk())return false;const H=B.hero;return !!api.IMG[H.files[heroForm(u)]];};
 api.heroForm=heroForm;
 const heroF=fm=>{const H=B.hero;if(!H.forms)return H;return (H._F=H._F||H.forms.map(F=>Object.assign({},H,F)))[fm];};
 // v4: the sprite is drawn H.vs times the r0 footprint (1x again; v3 tried 1.5x); the hitbox/radius never change. Bars and the Lv tag sit just above the
 // model's real top (crown and horns included); the cast glow sits on the staff orb of the cast cell for the drawn heading, incl. the staff's
 // per-heading sideways offset (H.oy).
 api.heroTop=u=>{const H=heroF(heroForm(u));return Math.max(u.r,(H.ay/H.P)*(u.r/H.r0)*(H.vs||1)-u.r*.35+3);};
 api.heroOrb=u=>{if(!api.heroModel(u))return null;const H=B.hero,o=H.orb;if(!o)return null;const k=(u.r/H.r0)*(H.vs||1),di=dir32(u.face),a=di/H.dirs*Math.PI*2,c=Math.cos(a),sn=Math.sin(a),oy=o[1]+((H.oy&&H.oy[heroForm(u)]||[])[di]||0);
  return [u.x+(c*o[0]-sn*oy)*k,u.y+u.r*.35+(sn*o[0]+c*oy-.66913*o[2])*k,k];};
 // Stage-3 (lich) flame skulls are NOT baked into the body frames: three small sprites from necro_skull.webp orbit on G.time, so they keep moving while the
 // hero stands still. Orbit is in world axes (screen = x, y - .669 z); skulls on the near (south) half draw after the body, far ones before it.
 api.heroSkulls=(u,t)=>{const H=B.hero;if(!H||!H.skull||heroForm(u)!==2)return [];const k=(u.r/H.r0)*(H.vs||1),out=[];
  for(let i=0;i<3;i++){const a=t*1.1+i*Math.PI*2/3,z=[40,31,22][i]+2.2*Math.sin(t*1.7+i*2.1),R=15;
   out.push({x:u.x+Math.cos(a)*R*k,y:u.y+u.r*.35+(Math.sin(a)*R-.66913*z)*k,front:Math.sin(a)>0,di:((Math.round((a+Math.PI/2)/(2*Math.PI)*H.skull.n)%H.skull.n)+H.skull.n)%H.skull.n,k});}
  return out;};
 function drawSkulls(u,t,front,H){const S=H.skull,im=img(S.file);if(!im)return;api.lastSkulls=api.lastSkulls||0;const sk=api.heroSkulls(u,t),s=(u.r/H.r0)*(H.vs||1)/S.P*1.25;
  for(const q of sk){if(q.front!==front)continue;api.lastSkulls++;const [sx,sy]=cell(S,q.di);
   if(!G.fxLow&&typeof drawGlow==='function'){ctx.globalCompositeOperation='lighter';drawGlow(q.x,q.y,9*q.k*(.9+.1*Math.sin(t*9+q.x)),'rgba(150,70,255,.55)');ctx.globalCompositeOperation='source-over';}
   ctx.drawImage(im,sx,sy,S.w,S.h,q.x-S.ax*s,q.y-S.ay*s,S.w*s,S.h*s);}}
 if(typeof uTop==='function'){const _ut=uTop;uTop=function(u){return u&&u.utype==='hero'&&api.heroModel(u)?api.heroTop(u):_ut(u);};}
 function drawHero(x,y,r,face,fr,o){const H0=B.hero,u=G.hero,fm=heroForm(u),H=heroF(fm),f=H0.files[fm],im=img(f);if(!im)return false;
  api.lastHeroFile=f;const s=(r/H.r0)*(H.vs||1)/H.P,di=dir32(face),walkN=H.walk;
  const c=fr>=4?H.nc-1:Math.floor((((u&&u.anim)||0)*2/4)%1*walkN+walkN)%walkN;
  const [sx,sy]=cell(H,di*H.nc+c),dx=x-H.ax*s,dy=y+r*.35-H.ay*s-((o&&o.lift)||0),w=H.w*s,h=H.h*s;
  const sk=H.skull&&u&&heroForm(u)===2&&Math.abs(x-u.x)<1&&Math.abs(y-u.y)<1;api.lastSkulls=0;
  if(sk)drawSkulls(u,G.time,false,H);
  ctx.drawImage(im,sx,sy,H.w,H.h,dx,dy,w,h);
  if(sk)drawSkulls(u,G.time,true,H);
  if(o&&o.flash>0){const ga=ctx.globalAlpha;ctx.globalCompositeOperation='lighter';ctx.globalAlpha=ga*Math.min(1,o.flash*6)*(o.fa||.55);ctx.drawImage(im,sx,sy,H.w,H.h,dx,dy,w,h);ctx.globalCompositeOperation='source-over';ctx.globalAlpha=ga;}
  return true;}
 sprUnit=function(name,x,y,r,face,fr,o){if(name==='hero'&&heroOk()&&!(o&&o.tint)){try{if(drawHero(x,y,r,face,fr,o))return true;}catch(e){console.warn(e);}}if(CUR&&bakedOn()&&(!(o&&o.tint)||CUR.utype==='rboss')&&bossM(name)){try{if(drawBoss(name,CUR,x,y,r,face,fr,o))return true;}catch(e){console.warn(e);}}return _su.apply(this,arguments);};
 // Revived bosses use the same sculpted body, damage stages and walk cycle. Their
 // existing soul aura/health bar carries ownership; a flat green legacy tint must not replace the model.
 const _rb=drawRBoss;
 drawRBoss=function(u,t){const previous=CUR;CUR=u;try{return _rb.apply(this,arguments);}finally{CUR=previous;}};
 const _ut=uTop;
 uTop=function(u){const M=u.utype==='rboss'&&bakedOn()&&bossM(u.srcType);if(M&&api.IMG[M.files[0]])return Math.max(u.r,M.top*(u.r/M.r0)*.92-u.r*.35);return _ut.apply(this,arguments);};
 const _rl=updateRBList;
 updateRBList=function(){
  _rl.apply(this,arguments);if(!bakedOn())return;
  const list=units.filter(u=>u.utype==='rboss'&&!u.dead);
  list.forEach((u,i)=>{const M=bossM(u.srcType),c=rbEl.children[i]?.querySelector('canvas');if(!M||!c||c.dataset.bakedBoss===u.srcType)return;
   // A tiny portrait must not force a large, offscreen boss atlas into memory.
   const im=api.IMG[M.files[0]];if(!im)return;const g=c.getContext('2d'),[sx,sy]=cell(M,24*M.nc),s=Math.min((c.width-4)/M.w,(c.height-4)/M.h);
   g.setTransform(1,0,0,1,0,0);g.clearRect(0,0,c.width,c.height);g.drawImage(im,sx,sy,M.w,M.h,(c.width-M.w*s)/2,(c.height-M.h*s)/2,M.w*s,M.h*s);c.dataset.bakedBoss=u.srcType;
  });
 };
 const _dz=drawZombie;
 drawZombie=function(z,t){
  if(z.siegeStructure&&(z.siegeStructure==='wall'||z.siegeStructure==='gate'||z.siegeStructure==='palisade')&&bakedOn()&&B.wall){try{if(drawStructure(z))return;}catch(e){console.warn(e);}}
  if(z.siegeWagon&&window.__baked2m&&__baked2m.wagon){try{if(__baked2m.wagon(z,t))return;}catch(e){console.warn(e);}}
  const p=CUR;CUR=z;try{return _dz.apply(this,arguments);}finally{CUR=p;}};
 const _zt=zTop;
 zTop=function(z){const n=z.type==='stalker'&&z.ph2?'stalker2':z.type,M=bakedOn()&&bossM(n);if(M&&api.IMG[M.files[0]]){return Math.max(z.r,M.top*(z.r/M.r0)*.92-z.r*.35);}return _zt.apply(this,arguments);};
 // corpses of baked bosses: buckle -> topple -> broken heap of armour, bone and cooling core
 if(typeof corpse563==='function'){const _c=corpse563;corpse563=function(c,d){const M=bakedOn()&&c.type==='boss'&&bossM(c.zt);
   if(M&&M.ruin){const R=M.ruin,im=img(R.file);if(im){const now=gtime();if(c._b2t===undefined){c._b2t=now;try{if(window.__baked&&__baked.shardBurst)__baked.shardBurst(c.x,c.y,c.r*1.4);}catch(e){}}
     const age=now-c._b2t,fr=age<.3?0:age<.7?1:2,rs=c.r/M.r0,s=rs/M.P,di=((Math.round((c.face||0)/TAU*8)%8)+8)%8;
     const i=di*R.nc+fr,sx=(i%R.cols)*R.w,sy=((i/R.cols)|0)*R.h;const ga=ctx.globalAlpha;ctx.globalAlpha=Math.min(1,c.t/2);
     ctx.drawImage(im,sx,sy,R.w,R.h,c.x-R.ax*s,c.y+c.r*.35-R.ay*s,R.w*s,R.h*s);ctx.globalAlpha=ga;
     if(fr===2&&Math.random()<.04&&window.__baked&&__baked.puff)try{__baked.puff(c.x+rand(-c.r,c.r)*.6,c.y+rand(-6,6),'smoke',.3,1.6,{vy:-10,a:.35});}catch(e){}
     return true;}}
   return _c.apply(this,arguments);};}

 // ---------------------------------------------------------------- walls, ramps, fort gates (Act I) and the Act II stronghold
 const WM=B.wall||{};
 function piece(kind,key,x,y,alpha,flash){const M=WM[kind];if(!M)return false;const i=M.idx[key];if(i===undefined)return false;const im=img(M.file);if(!im)return false;
  const s=1/M.P,[sx,sy]=cell(M,i),dx=x-M.ax*s,dy=y-M.ay*s,ga=ctx.globalAlpha;if(alpha!=null)ctx.globalAlpha=ga*alpha;
  ctx.drawImage(im,sx,sy,M.w,M.h,dx,dy,M.w*s,M.h*s);
  if(flash>0){ctx.globalCompositeOperation='lighter';ctx.globalAlpha=ga*Math.min(.45,flash*2);ctx.drawImage(im,sx,sy,M.w,M.h,dx,dy,M.w*s,M.h*s);ctx.globalCompositeOperation='source-over';}
  ctx.globalAlpha=ga;api.draws++;return true;}
 api.piece=piece;
 const hpStage=o=>{const f=o.maxHp?o.hp/o.maxHp:1;return f>.75?0:f>.5?1:f>.25?2:3;};
 const ownWall=(tx,ty)=>{const b=typeof wallAtTile==='function'?wallAtTile(I(tx,ty)):null;return tx>=0&&ty>=0&&tx<MW&&ty<MH&&b?b:null;};
 function wallMask(b){let m=0;if(ownWall(b.tx,b.ty-1))m|=1;if(ownWall(b.tx+1,b.ty))m|=2;if(ownWall(b.tx,b.ty+1))m|=4;if(ownWall(b.tx-1,b.ty))m|=8;return m;}
 const rubble=[];api.rubble=rubble;
 function addRubble(kind,key,x,y){if(rubble.length>240)rubble.shift();rubble.push({kind,key,x,y,t0:gtime()});}
 const wallsOn=()=>bakedOn()&&WM.wall&&!(typeof G!=='undefined'&&G.lowMem);
 const _db=drawBuilding;
 drawBuilding=function(b,t){
  if(wallsOn()&&b.alive!==false&&!b.siegeEnemy&&(b.type==='wall'||b.type==='ramp')){
   let ok=false;
   try{if(b.type==='wall')ok=piece('wall',(Math.min(4,b.lvl||0))+'_'+hpStage(b)+'_'+wallMask(b),b.x,b.y,b.built<1?.45+.55*b.built:null,b.flash);
    else{const e=typeof rampEnds==='function'?rampEnds(b):{dx:0,dy:-1};const d=e.dy<0?0:e.dx>0?1:e.dy>0?2:3;ok=piece('ramp',d+'_'+(b.maxHp&&b.hp/b.maxHp<.5?1:0),b.x,b.y,b.built<1?.5:null,b.flash);}}catch(e){console.warn(e);ok=false;}
   if(ok){if(G.selB===b){ctx.save();ctx.strokeStyle='#9fe36d';ctx.lineWidth=2;ctx.strokeRect(b.tx*T,b.ty*T,T,T);ctx.restore();}
    if(b.type==='wall'&&b.fort&&cam.z>.6){ctx.save();ctx.fillStyle='#c9a6ff';ctx.fillRect(b.tx*T+T-7,b.ty*T+2,5,5);ctx.restore();}
    return;}}
  return _db.apply(this,arguments);};
 if(typeof destroyBuilding==='function'){const _dB=destroyBuilding;destroyBuilding=function(b){const was=b&&b.alive;const r=_dB.apply(this,arguments);
   try{if(was&&!b.siegeEnemy&&(b.type==='wall'||b.type==='ramp')&&WM.wall){addRubble('wall','rubble_'+((b.tx*7+b.ty*3)%3),b.x,b.y);if(window.__baked&&__baked.shardBurst)__baked.shardBurst(b.x,b.y-10,16);}}catch(e){}return r;};}
 // fort gates: a gatehouse arch over each 2-tile gap; damage follows the weaker flanking wall, rubble once a flank falls
 function fortGates(){const f=G.base&&G.base.alive!==false&&G.base.fort;if(!f||!WM.gate)return;const R=5,{cx,cy}=f;
  const sides=[[cx+1,cy-R,0,[cx-1,cy-R],[cx+2,cy-R]],[cx+1,cy+R,0,[cx-1,cy+R],[cx+2,cy+R]],[cx-R,cy+1,1,[cx-R,cy-1],[cx-R,cy+2]],[cx+R,cy+1,1,[cx+R,cy-1],[cx+R,cy+2]]];
  for(const[gx,gy,o,a,c]of sides){const x=o===0?gx*T:(gx+.5)*T,y=o===0?(gy+.5)*T:gy*T;if(!inView(x,y,120))continue;
   const A=ownWall(a[0],a[1]),Cc=ownWall(c[0],c[1]);if(!A&&!Cc)continue;
   const key=!A||!Cc?o+'_r':o+'_'+Math.max(hpStage(A),hpStage(Cc));piece('gate',key,x,y,null,Math.max(A&&A.flash||0,Cc&&Cc.flash||0));}}
 // Act II stronghold pieces
 const SK={wall:1,gate:1,tower:1,heart:0};
 function structAt(tx,ty){const o=bAt[I(tx,ty)];return o&&o.siegeEnemy&&o.siegeEnemy.alive?o.siegeEnemy:null;}
 function curtainMask(z){let m=0;const k=z.size||2;const ok=o=>o&&o!==z&&(o.siegeStructure==='wall'||o.siegeStructure==='gate'||o.siegeStructure==='tower');
  if(ok(structAt(z.tx,z.ty-1)))m|=1;if(ok(structAt(z.tx+k,z.ty)))m|=2;if(ok(structAt(z.tx,z.ty+k)))m|=4;if(ok(structAt(z.tx-1,z.ty)))m|=8;return m;}
 function palMask(z){let m=0;const ok=o=>o&&o!==z&&(o.siegeStructure==='palisade'||o.siegeStructure==='outpost');
  if(ok(structAt(z.tx,z.ty-1)))m|=1;if(ok(structAt(z.tx+1,z.ty)))m|=2;if(ok(structAt(z.tx,z.ty+1)))m|=4;if(ok(structAt(z.tx-1,z.ty)))m|=8;return m;}
 function gateOrient(z){const w=o=>o&&o!==z&&o.siegeStructure==='wall';return w(structAt(z.tx,z.ty-1))||w(structAt(z.tx,z.ty+z.size))?0:1;}
 const seen=new Map();api.seen=seen;
 function drawStructure(z){const k=z.siegeStructure;let ok=false;const st=hpStage(z);
  if(k==='wall')ok=piece('curtain',st+'_'+curtainMask(z),z.x,z.y,null,z.flash);
  else if(k==='palisade')ok=piece('palisade',st+'_'+palMask(z),z.x,z.y,null,z.flash);
  else if(k==='gate'){if(z._b2o==null)z._b2o=gateOrient(z);ok=piece('gatehouse',z._b2o+'_'+st,z.x,z.y,null,z.flash);}
  if(ok){seen.set(z,{kind:k,x:z.x,y:z.y,tx:z.tx,ty:z.ty,o:z._b2o});if(z.hp<z.maxHp&&typeof bar==='function')bar(z.x,z.y-z.size*T*.8,55,z.hp/z.maxHp,'#d46d60',4);}
  return ok;}
 function sweepStructures(){for(const[z,s]of seen){if(z.alive)continue;seen.delete(z);
   if(s.kind==='wall')addRubble('curtain','rubble_'+((s.tx+s.ty)%2),s.x,s.y);else if(s.kind==='palisade')addRubble('palisade','rubble_'+((s.tx+s.ty)%2),s.x,s.y);else addRubble('gatehouse',(s.o||0)+'_r',s.x,s.y);
   try{if(window.__baked&&__baked.shardBurst)__baked.shardBurst(s.x,s.y-20,s.kind==='gate'?60:30);}catch(e){}}}
 function drawRubble(){const now=gtime();for(let i=rubble.length-1;i>=0;i--){const r=rubble[i],age=now-r.t0;if(age>150||age<0){rubble.splice(i,1);continue;}
   if(!inView(r.x,r.y,80))continue;
   // a wall square rebuilt on the spot hides its old rubble
   if(r.kind==='wall'){const o=bAt[tileAt(r.x,r.y)];if(o&&o.alive)continue;}
   piece(r.kind,r.key,r.x,r.y,Math.min(1,age*4,(150-age)/20));
   if(age<6&&Math.random()<.05&&window.__baked&&__baked.puff)try{__baked.puff(r.x+rand(-10,10),r.y-4,'smoke',.25,1.4,{vy:-8,a:.3});}catch(e){}}}
 const _dsr=drawShopRings;
 drawShopRings=function(t){if(wallsOn()){try{sweepStructures();drawRubble();fortGates();}catch(e){console.warn(e);}}if(window.__baked2m&&__baked2m.ground)try{__baked2m.ground(t);}catch(e){console.warn(e);}return _dsr.apply(this,arguments);};
 api.toggle=v=>{api.on=v===undefined?!api.on:!!v;return api.on;};
 try{Object.assign(window.__game,{baked2:api});}catch(e){}
})();
