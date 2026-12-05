// v5.8.0 "Grave Arcana": layered spell visuals on top of the v5.4 effect system (vfx54 / FX54).
// Every player spell gets: a cast wind-up (glyph circle + rising motes on the Necromancer), a main effect built from
// ray-traced props (bone spikes, grasping hands, frost crystals from tools/baker/spells.py) and cached procedural
// sprites (glyphs, soul-fire columns, curse/frost waves), an impact flash, ground light, lingering marks and enemy hit
// flashes. Skeleton-mage mini spells and revived-boss revives use scaled-down versions of the same effects.
// Purely visual: no gameplay numbers are read or changed. Particles are pooled, sprites are pre-baked/cached, and all
// additive drawing happens in two batched passes (ground + air).
(function(){
 if(typeof vfx54!=='function'||typeof drawDecals52!=='function'||typeof drawEdgeWarnings!=='function')return;
 const off=/[?&]spellfx=0/.test(location.search);
 const api={on:!off};window.__spellFx=api;
 const TAU=Math.PI*2,rnd=(a,b)=>a+Math.random()*(b-a);
 const lowFx=()=>!!(typeof G!=='undefined'&&G.fxLow);
 // ---------------- clock (pause / game-speed aware) ----------------
 let clock=0,last=performance.now();
 function tickClock(){const n=performance.now();let dt=Math.min(.05,(n-last)/1000);last=n;if(typeof G==='undefined'||G.paused)dt=0;else dt*=(G.speed||1);clock+=dt;return dt;}
 const SCHED=[];function later(d,fn){SCHED.push({at:clock+d,fn});}
 // ---------------- cached sprites ----------------
 const C={};const mk=(w,h)=>{const c=(typeof mkCanvas==='function')?mkCanvas(w,h):Object.assign(document.createElement('canvas'),{width:w,height:h});return c;};
 const rgba=(col,a)=>col.replace(/[\d.]+\)$/,a+')');
 function glyphSpr(col){const k='g'+col;if(C[k])return C[k];const N=256,c=mk(N,N),g=c.getContext('2d');g.translate(N/2,N/2);g.strokeStyle=col;g.fillStyle=col;g.shadowColor=col;g.shadowBlur=6;
  g.lineWidth=3.2;g.beginPath();g.arc(0,0,120,0,TAU);g.stroke();g.lineWidth=1.6;g.beginPath();g.arc(0,0,106,0,TAU);g.stroke();g.beginPath();g.arc(0,0,62,0,TAU);g.stroke();
  g.lineWidth=1.6;g.globalAlpha=.7;g.beginPath();for(let i=0;i<=5;i++){const a=i*2.5133-1.5708;const x=Math.cos(a)*104,y=Math.sin(a)*104;i?g.lineTo(x,y):g.moveTo(x,y);}g.stroke();g.globalAlpha=1;
  // rune ticks between the rings
  g.lineWidth=2;for(let i=0;i<24;i++){const a=i/24*TAU;g.save();g.rotate(a);g.beginPath();g.moveTo(0,-118);g.lineTo(0,-108);if(i%3===0){g.moveTo(-4,-114);g.lineTo(4,-110);}g.stroke();g.restore();}
  for(let i=0;i<6;i++){const a=i/6*TAU+.26;g.save();g.rotate(a);g.translate(0,-84);g.beginPath();g.arc(0,0,7,0,TAU);g.stroke();g.beginPath();g.moveTo(-5,-5);g.lineTo(5,5);g.moveTo(5,-5);g.lineTo(-5,5);g.stroke();g.restore();}
  g.beginPath();g.arc(0,0,10,0,TAU);g.fill();return C[k]=c;}
 function colSpr(col){const k='c'+col;if(C[k])return C[k];const W=64,H=256,c=mk(W,H),g=c.getContext('2d');
  const v=g.createLinearGradient(0,0,0,H);v.addColorStop(0,rgba(col,0));v.addColorStop(.35,rgba(col,.55));v.addColorStop(.85,col);v.addColorStop(1,'rgba(255,255,240,1)');g.fillStyle=v;g.fillRect(0,0,W,H);
  const hz=g.createLinearGradient(0,0,W,0);hz.addColorStop(0,'rgba(0,0,0,0)');hz.addColorStop(.3,'rgba(0,0,0,.7)');hz.addColorStop(.5,'rgba(0,0,0,1)');hz.addColorStop(.7,'rgba(0,0,0,.7)');hz.addColorStop(1,'rgba(0,0,0,0)');
  g.globalCompositeOperation='destination-in';g.fillStyle=hz;g.fillRect(0,0,W,H);
  g.globalCompositeOperation='lighter';const core=g.createLinearGradient(0,0,W,0);core.addColorStop(.38,'rgba(255,255,255,0)');core.addColorStop(.5,'rgba(255,255,235,.55)');core.addColorStop(.62,'rgba(255,255,255,0)');
  const cv=mk(W,H),cg=cv.getContext('2d');cg.fillStyle=core;cg.fillRect(0,H*.25,W,H*.75);const fade=cg.createLinearGradient(0,0,0,H);fade.addColorStop(0,'rgba(0,0,0,0)');fade.addColorStop(.5,'rgba(0,0,0,1)');cg.globalCompositeOperation='destination-in';cg.fillStyle=fade;cg.fillRect(0,0,W,H);g.drawImage(cv,0,0);return C[k]=c;}
 function ringSpr(col){const k='r'+col;if(C[k])return C[k];const N=256,c=mk(N,N),g=c.getContext('2d'),gr=g.createRadialGradient(N/2,N/2,0,N/2,N/2,N/2);
  gr.addColorStop(0,rgba(col,0));gr.addColorStop(.62,rgba(col,.05));gr.addColorStop(.84,rgba(col,.55));gr.addColorStop(.93,'rgba(255,255,255,.9)');gr.addColorStop(1,rgba(col,0));g.fillStyle=gr;g.fillRect(0,0,N,N);return C[k]=c;}
 function dotSpr(col){const k='d'+col;if(C[k])return C[k];const N=32,c=mk(N,N),g=c.getContext('2d'),gr=g.createRadialGradient(16,16,0,16,16,16);gr.addColorStop(0,'rgba(255,255,255,1)');gr.addColorStop(.25,col);gr.addColorStop(1,rgba(col,0));g.fillStyle=gr;g.fillRect(0,0,N,N);return C[k]=c;}
 function lightSpr(col){const k='l'+col;if(C[k])return C[k];const N=128,c=mk(N,N),g=c.getContext('2d'),gr=g.createRadialGradient(64,64,0,64,64,64);gr.addColorStop(0,rgba(col,.55));gr.addColorStop(.45,rgba(col,.22));gr.addColorStop(1,rgba(col,0));g.fillStyle=gr;g.fillRect(0,0,N,N);return C[k]=c;}
 // ---------------- pools ----------------
 const PMAX=520,PART=[];for(let i=0;i<PMAX;i++)PART.push({on:0});let pN=0;          // particles (motes, sparks, embers, homing wisps)
 function part(x,y,z,vx,vy,vz,life,sz,col,o){if(lowFx()&&Math.random()<.5)return;let p=null;for(let i=0;i<PMAX;i++){const q=PART[(pN+i)%PMAX];if(!q.on){p=q;pN=(pN+i+1)%PMAX;break;}}if(!p)return;
  p.on=1;p.x=x;p.y=y;p.z=z;p.vx=vx;p.vy=vy;p.vz=vz;p.t=0;p.life=life;p.sz=sz;p.spr=dotSpr(col);p.g=o&&o.g||0;p.drag=o&&o.drag||0;p.hx=o&&o.hx;p.hy=o&&o.hy;p.st=o&&o.st||0;}
 const GROUND=[],AIR=[],PROPS=[],HITS=[];
 const cap=(L,n)=>{while(L.length>n)L.shift();};
 function glyph(x,y,R,col,life,o){GROUND.push({k:'glyph',x,y,R,col,t:0,life,spin:(o&&o.spin)||.8,a:(o&&o.a)||1,fin:(o&&o.fin)||.18});cap(GROUND,60);}
 function light(x,y,R,col,life,a){GROUND.push({k:'light',x,y,R,col,t:0,life,a:a||1});cap(GROUND,60);}
 function wave(x,y,R,col,life,a){GROUND.push({k:'wave',x,y,R,col,t:0,life,a:a||1});cap(GROUND,60);}
 function column(x,y,w,h,col,life,delay){AIR.push({k:'col',x,y,w,h,col,t:-(delay||0),life});cap(AIR,50);}
 function flash(x,y,R,col,life){AIR.push({k:'flash',x,y,R,col,t:0,life:life||.28});cap(AIR,50);}
 function prop(kind,x,y,sc,life,delay,grow){const L=FXL()&&FXL()[kind];if(!L)return;PROPS.push({c:L[(Math.random()*L.length)|0],x,y,sc,t:-(delay||0),life,grow:grow||.12});cap(PROPS,lowFx()?40:90);}
 function mark(x,y,kind,r,life){try{if(window.__baked&&__baked.decal)__baked.decal(x,y,kind,r,life);}catch(e){}}
 function shake(v){try{if(typeof shake54==='function')shake54(v);}catch(e){}}
 function FXL(){return window.BAKED&&BAKED.fx&&BAKED.fx.lay;}
 function motes(x,y,R,n,col,up){for(let i=0;i<n;i++){const a=Math.random()*TAU,r=Math.random()*R;part(x+Math.cos(a)*r,y+Math.sin(a)*r*.7,rnd(0,6),rnd(-8,8),rnd(-6,6),up||rnd(40,90),rnd(.6,1.2),rnd(3,6),col,{drag:.6});}}
 function burst(x,y,z,n,col,sp){for(let i=0;i<n;i++){const a=Math.random()*TAU,s=rnd(.4,1)*(sp||160);part(x,y,z,Math.cos(a)*s,Math.sin(a)*s*.7,rnd(20,120),rnd(.3,.6),rnd(2,4),col,{g:-260,drag:2.2});}}
 function homing(x0,y0,x1,y1,n,col){for(let i=0;i<n;i++){const d=Math.hypot(x1-x0,y1-y0);part(x0+rnd(-12,12),y0+rnd(-12,12),rnd(4,18),0,0,0,Math.max(.35,d/420)+i*.03,rnd(3,5),col,{hx:x1,hy:y1,st:i*.03});}}
 // ---------------- spell recipes ----------------
 const COL={spear:'rgba(235,220,190,1)',frost:'rgba(150,220,255,1)',meteor:'rgba(140,255,90,1)',chain:'rgba(170,220,255,1)',drain:'rgba(255,60,100,1)',hex:'rgba(200,100,255,1)',
  plague:'rgba(150,240,60,1)',ward:'rgba(235,225,200,1)',empower:'rgba(255,215,106,1)',raise:'rgba(120,255,120,1)',mage:'rgba(170,110,255,1)',golem:'rgba(120,255,120,1)',
  sacrifice:'rgba(255,90,60,1)',step:'rgba(120,255,200,1)',cata:'rgba(255,80,50,1)',madness:'rgba(255,50,120,1)',revive:'rgba(110,255,150,1)'};
 const BIG={meteor:1,cata:1,revive:1,sacrifice:1,frost:1};
 function windup(h,id,S){const c=COL[id]||COL.hex,k=S||1;glyph(h.x,h.y+4,(BIG[id]?46:34)*k,c,.75,{spin:2.2});light(h.x,h.y,90*k,c,.7,.9);motes(h.x,h.y,22*k,Math.round(10*k),c,rnd(70,110));flash(h.x,h.y-18,26*k,c,.22);}
 const R={};
 R.spear=(h,x,y,r)=>{const a=Math.atan2(y-h.y,x-h.x),L=460,N=lowFx()?7:12,c=COL.spear;
  for(let i=0;i<N;i++){const f=(i+.6)/N,j=rnd(-14,14),px=h.x+Math.cos(a)*L*f-Math.sin(a)*j,py=h.y+Math.sin(a)*L*f+Math.cos(a)*j;
   prop('bspike',px,py,rnd(.75,1.15)*(i===N-1?1.35:1),.95,i*.028,.09);if(i%3===1)light(px,py,70,'rgba(190,140,255,1)',.8,.8);
   later(i*.028,()=>{burst(px,py,4,4,c,120);});}
  const ex=h.x+Math.cos(a)*L,ey=h.y+Math.sin(a)*L;later(N*.028,()=>{flash(ex,ey-10,46,'rgba(220,190,255,1)');burst(ex,ey,8,10,c,200);});
  for(let i=0;i<3;i++)mark(h.x+Math.cos(a)*L*(.3+i*.3),h.y+Math.sin(a)*L*(.3+i*.3),'shards',26,40);};
 function frostRing(x,y,Rr,S,n){const c=COL.frost;wave(x,y,Rr*1.05,c,.6);glyph(x,y,Rr*.55,c,.9,{spin:-1.2});light(x,y,Rr*1.2,c,1,.9);flash(x,y-10,Rr*.35,'rgba(220,245,255,1)',.3);
  for(let i=0;i<n;i++){const a=i/n*TAU+rnd(-.2,.2),d=Rr*rnd(.45,.92);prop('icesp',x+Math.cos(a)*d,y+Math.sin(a)*d*.8,rnd(.7,1.1)*S,1.2,d/Rr*.22,.08);}
  motes(x,y,Rr*.9,Math.round(14*S),'rgba(220,245,255,1)',30);}
 R.frost=(h,x,y,r)=>{const Rr=(150+15*r)*((typeof nr==='function'&&nr('tempest'))?1.3:1);frostRing(h.x,h.y,Rr,1,lowFx()?8:14);};
 function soulBlast(x,y,Rr,S,c){column(x,y,64*S,300*S,c,.85);flash(x,y-20,Rr*.8,'rgba(230,255,200,1)',.35);light(x,y,Rr*2,c,1.4,1);wave(x,y,Rr*1.25,c,.55);
  burst(x,y,10,Math.round(26*S),c,260*S);for(let i=0;i<Math.round(6*S);i++){const a=i/6*TAU+rnd(-.3,.3),d=Rr*rnd(.5,.85);prop('bspike',x+Math.cos(a)*d,y+Math.sin(a)*d*.8,rnd(.6,.9)*S,.9,rnd(0,.08),.08);}
  mark(x,y,'crater',Rr*.6,60);mark(x+rnd(-10,10),y+rnd(-8,8),'scorch',Rr*.9,50);}
 R.meteor=(h,x,y,r)=>{const c=COL.meteor;glyph(x,y,95,c,.8,{spin:1.6,a:.8});light(x,y,110,c,.8,.6);later(.7,()=>{soulBlast(x,y,95,1,c);});};
 R.chain=(h,x,y,r)=>{};               // the arcs come from the chainLightning hook below
 R.drain=(h,x,y,r)=>{const c=COL.drain;let tx=x,ty=y;try{const b=beams[beams.length-1];if(b&&b.col==='255,60,90'){tx=b.x1;ty=b.y1;}}catch(e){}
  glyph(tx,ty,30,c,.7,{spin:-2.5});flash(tx,ty-12,30,c,.25);homing(tx,ty-10,h.x,h.y-14,lowFx()?6:14,c);light(tx,ty,70,c,.7);light(h.x,h.y,70,c,.9);};
 function curse(x,y,Rr,c,S){glyph(x,y,Rr,c,1.4,{spin:1.1});wave(x,y,Rr*1.1,c,.7);wave(x,y,Rr*.6,c,.5,.7);light(x,y,Rr*1.3,c,1.2,.8);motes(x,y,Rr*.8,Math.round(16*S),c,rnd(30,60));flash(x,y-10,Rr*.4,c,.3);}
 R.hex=(h,x,y,r)=>{curse(x,y,130+10*r,COL.hex,1);shake(1.5);};
 function hands(x,y,Rr,n,S,life){for(let i=0;i<n;i++){const a=Math.random()*TAU,d=Rr*Math.sqrt(Math.random())*.9;prop('bhand',x+Math.cos(a)*d,y+Math.sin(a)*d*.8,rnd(.75,1.05)*S,life||1.6,rnd(0,.35),.16);}}
 R.plague=(h,x,y,r)=>{const c=COL.plague;glyph(x,y,110,c,1.5,{spin:-.8,a:.8});light(x,y,140,c,1.5,.8);wave(x,y,120,c,.6);hands(x,y,110,lowFx()?4:8,1,1.7);motes(x,y,100,14,c,35);mark(x,y,'ichor',60,45);shake(2);};
 R.ward=(h,x,y,r)=>{const c=COL.ward,n=lowFx()?6:10;for(let i=0;i<n;i++){const a=i/n*TAU;prop('bspike',h.x+Math.cos(a)*46,h.y+Math.sin(a)*38,.62,1.1,i*.02,.08);}wave(h.x,h.y,260,c,.7,.7);light(h.x,h.y,120,c,1);
  try{for(const u of units)if(!u.dead&&Math.hypot(u.x-h.x,u.y-h.y)<260)flash(u.x,u.y-12,18,c,.5);}catch(e){}};
 R.empower=(h,x,y,r)=>{const c=COL.empower;glyph(h.x,h.y,70,c,1,{spin:2});wave(h.x,h.y,320,c,.7,.6);light(h.x,h.y,150,c,1);
  try{let k=0;for(const u of units){if(u.dead||u.utype==='hero'||Math.hypot(u.x-h.x,u.y-h.y)>320)continue;if(k++>14)break;column(u.x,u.y,16,70,c,.6,k*.03);motes(u.x,u.y,10,3,c,80);}}catch(e){}};
 function raiseAt(x,y,c,S){glyph(x,y,26*S,c,.9,{spin:-2});prop('bhand',x-8*S,y+2,.8*S,.8,0,.12);prop('bhand',x+9*S,y+4,.7*S,.8,.06,.12);column(x,y,26*S,90*S,c,.55);light(x,y,70*S,c,.9);burst(x,y,2,8,'rgba(150,120,90,1)',90);mark(x,y,'crater',14*S,25);}
 function freshUnits(){const out=[];try{for(let i=units.length-1;i>=0&&out.length<4;i--){const u=units[i];if(u.dead||u.utype==='hero'||u.fx58)continue;u.fx58=1;out.push(u);}}catch(e){}return out;}
 R.raise=(h)=>{for(const u of freshUnits())raiseAt(u.x,u.y,COL.raise,1);};
 R.mage=(h)=>{for(const u of freshUnits())raiseAt(u.x,u.y,COL.mage,1);};
 R.golem=(h)=>{for(const u of freshUnits()){raiseAt(u.x,u.y,COL.golem,1.6);shake(3);}};
 R.sacrifice=(h,x,y,r)=>{const c=COL.sacrifice;column(x,y,56,240,c,.7);flash(x,y-16,70,'rgba(255,200,150,1)',.32);wave(x,y,140,c,.55);light(x,y,180,c,1.1);burst(x,y,10,22,'rgba(235,220,190,1)',240);
  for(let i=0;i<6;i++){const a=i/6*TAU;prop('bspike',x+Math.cos(a)*50,y+Math.sin(a)*40,.7,.8,.03*i,.07);}mark(x,y,'crater',40,50);};
 R.step=(h)=>{const c=COL.step;column(h.x,h.y,40,220,c,.6);glyph(h.x,h.y,50,c,.8,{spin:3});flash(h.x,h.y-20,50,c,.3);motes(h.x,h.y,40,16,c,120);light(h.x,h.y,120,c,.8);};
 R.cata=(h,x,y,rank)=>{const Rr=190,c=COL.cata,v='rgba(190,80,255,1)',d=1.2;glyph(x,y,Rr,c,d+.5,{spin:.9,a:.9});glyph(x,y,Rr*.62,v,d+.5,{spin:-1.4,a:.8});light(x,y,Rr*1.2,c,d,.5);
  later(d,()=>{column(x,y,110,420,c,1.1);for(let i=0;i<8;i++){const a=i/8*TAU;column(x+Math.cos(a)*Rr*.72,y+Math.sin(a)*Rr*.58,40,220,i%2?v:c,.9,.04*i);}
   const n=lowFx()?8:16;for(let i=0;i<n;i++){const a=i/n*TAU+rnd(-.15,.15),dd=Rr*rnd(.35,.95);prop('bspike',x+Math.cos(a)*dd,y+Math.sin(a)*dd*.8,rnd(.9,1.35),1.4,dd/Rr*.25,.08);}
   hands(x,y,Rr*.8,lowFx()?3:6,1.2,1.6);wave(x,y,Rr*1.5,c,.8,.7);wave(x,y,Rr*1.1,v,.6,.5);flash(x,y-30,Rr*.5,'rgba(255,230,200,1)',.35);light(x,y,Rr*2.2,c,1.8,.55);burst(x,y,20,30,c,380);
   for(let i=0;i<3;i++)mark(x+rnd(-40,40),y+rnd(-30,30),'crater',rnd(50,80),70);mark(x,y,'scorch',Rr,70);});};
 R.madness=(h,x,y,r)=>{const c=COL.madness;const Rr=(typeof madR55==='function')?madR55(r):100;curse(x,y,Rr,c,1);shake(2.5);};
 R.revive=(u)=>{const c=COL.revive,x=u.x,y=u.y;glyph(x,y,90,c,2,{spin:1});column(x,y,90,360,c,1.2);flash(x,y-30,110,'rgba(220,255,230,1)',.45);light(x,y,240,c,2,1);wave(x,y,200,c,.8);
  hands(x,y,90,lowFx()?3:7,1.15,1.8);for(let i=0;i<5;i++){const a=i/5*TAU;prop('bspike',x+Math.cos(a)*70,y+Math.sin(a)*56,1.1,1.6,.1+i*.04,.1);}burst(x,y,20,30,c,300);mark(x,y,'crater',60,70);shake(6);};
 api.R=R;
 // ---------------- hooks ----------------
 // replace the flat v5.4 pentagram runes with the new glyphs, and the flat smoke / poison discs with the baked puffs
 let puffN=0;if(typeof fx54==='function'){const _f=fx54;fx54=function(o){if(api.on&&o){try{const B=window.__baked;
   if(o.k==='rune')return null;
   if((o.k==='smoke'||o.k==='cloud')&&B&&B.on&&B.puff){if((++puffN&1)||(B.PUFFS&&B.PUFFS.length>70))return null;B.puff(o.x,o.y,o.k==='cloud'?'ley':'smoke',Math.max(.25,Math.min(.9,(o.sz||20)/40)),(o.life||1.5)*1.1,{vx:(o.vx||0)*.6,vy:Math.min(-6,(o.vy||0)*.6),a:o.k==='cloud'?.42:.5,grow:1.5});return null;}}catch(e){}}return _f.apply(this,arguments);};}
 const _v=vfx54;vfx54=function(id,h,x,y,r,ok){_v.apply(this,arguments);if(!api.on||ok===false||!h||!R[id])return;try{windup(h,id,1);R[id](h,x,y,r);}catch(e){console.error(e);}};
 if(typeof EXEC==='object'&&EXEC.madness){const _m=EXEC.madness;EXEC.madness=function(h,x,y,r){const o=_m.apply(this,arguments);if(api.on&&o!==false){try{windup(h,'madness',1);R.madness(h,x,y,r);}catch(e){}}return o;};}
 if(typeof reviveBoss==='function'){const _rb=reviveBoss;reviveBoss=function(h){const u=_rb.apply(this,arguments);if(api.on&&u){try{windup(h,'revive',1.3);R.revive(u);}catch(e){}}return u;};}
 if(typeof chainLightning==='function'){const _cl=chainLightning;chainLightning=function(x0,y0,t,n,dmg,src,by,slow){_cl.apply(this,arguments);if(!api.on||(src!=='hero'&&src!=='minion'))return;
   try{const z=zaps[zaps.length-1];if(!z||!z.pts)return;const S=src==='hero'?1:.55,c=COL.chain;if(src==='hero')windup(G.hero,'chain',1);
    for(let i=1;i<z.pts.length;i++){const p=z.pts[i];light(p[0],p[1],70*S,c,.5,.9);flash(p[0],p[1]-8,22*S,'rgba(220,240,255,1)',.2);if(src==='hero'||i%2)burst(p[0],p[1],10,src==='hero'?5:2,c,160);}
    if(src==='hero')mark(z.pts[z.pts.length-1][0],z.pts[z.pts.length-1][1],'scorch',22,30);}catch(e){}};}
 // skeleton-mage (MAJ+) mini spells: same recipes at about half size. Detect which one fired from the kit counters.
 if(typeof mageKit56==='function'&&typeof HFS56==='object'){const _mk=mageKit56;mageKit56=function(u,dt){const f=HFS56.mFrost,p=HFS56.mPlague,m=HFS56.mMad;let ring=null;
   const _rf=ringFx54;if(api.on)ringFx54=function(x,y,R2){if(!ring)ring={x,y,R:R2};return _rf.apply(this,arguments);};
   try{_mk.apply(this,arguments);}finally{ringFx54=_rf;}
   if(!api.on)return;try{const S=.5;
    if(HFS56.mFrost>f){flash(u.x,u.y-14,20,COL.frost,.2);frostRing(u.x,u.y,ring?ring.R:95,.6,lowFx()?4:7);}
    else if(HFS56.mPlague>p){const c=(typeof CL56!=='undefined'&&CL56[CL56.length-1])||ring;if(c){glyph(c.x,c.y,(c.r||c.R)*.9,COL.plague,1.2,{spin:-1,a:.7});hands(c.x,c.y,c.r||c.R||70,lowFx()?2:4,.75,1.5);light(c.x,c.y,90,COL.plague,1.2,.7);}}
    else if(HFS56.mMad>m&&ring){curse(ring.x,ring.y,ring.R,COL.madness,S);}}catch(e){}};}
 // enemy hit reactions for spell damage: a white-hot flash on the body (no gameplay effect)
 {const _hz=hurtZ;hurtZ=function(z,amt,src,pierce,by){const r=_hz.apply(this,arguments);if(api.on&&src==='hero'&&z&&(!(z.hr58>clock-.12))){z.hr58=clock;HITS.push({z,t:0});if(HITS.length>80)HITS.shift();}return r;};}
 // ---------------- update ----------------
 function update(dt){for(let i=SCHED.length-1;i>=0;i--)if(SCHED[i].at<=clock){const s=SCHED.splice(i,1)[0];try{s.fn();}catch(e){}}
  if(!dt)return;
  for(const p of PART){if(!p.on)continue;p.t+=dt;if(p.t>=p.life){p.on=0;continue;}
   if(p.hx!==undefined){if(p.t<p.st)continue;const k=Math.min(1,dt*7);p.x+=(p.hx-p.x)*k;p.y+=(p.hy-p.y)*k;p.z+=(14-p.z)*k;continue;}
   if(p.drag){const d=Math.exp(-p.drag*dt);p.vx*=d;p.vy*=d;p.vz*=d;}p.vz+=p.g*dt;p.x+=p.vx*dt;p.y+=p.vy*dt;p.z=Math.max(0,p.z+p.vz*dt);}
  for(const L of [GROUND,AIR,PROPS,HITS])for(let i=L.length-1;i>=0;i--){L[i].t+=dt;if(L[i].t>=(L[i].life||.18))L.splice(i,1);}}
 // ---------------- draw ----------------
 function drawGround(){if(!GROUND.length)return;ctx.save();ctx.globalCompositeOperation='lighter';
  for(const e of GROUND){if(!inView(e.x,e.y,e.R*1.3+20))continue;const f=e.t/e.life;
   if(e.k==='light'){ctx.globalAlpha=e.a*Math.min(1,e.t*8)*(1-f)*(1-f*.3);const s=lightSpr(e.col);ctx.drawImage(s,e.x-e.R,e.y-e.R*.72,e.R*2,e.R*1.44);}
   else if(e.k==='glyph'){const a=Math.min(1,e.t/e.fin)*Math.min(1,(e.life-e.t)/.35)*e.a;ctx.globalAlpha=a*.5;const m=ctx.getTransform(),rot=e.t*e.spin,co=Math.cos(rot),si=Math.sin(rot),sc=e.R/120*(.85+.15*Math.min(1,e.t/e.fin));
    // flattened, rotating glyph disc: M * T(x,y) * S(1,.72) * R(rot) * S(sc)
    const A=co*sc,B=si*sc*.72,Cc=-si*sc,D=co*sc*.72;ctx.setTransform(m.a*A+m.c*B,m.b*A+m.d*B,m.a*Cc+m.c*D,m.b*Cc+m.d*D,m.a*e.x+m.c*e.y+m.e,m.b*e.x+m.d*e.y+m.f);ctx.drawImage(glyphSpr(e.col),-128,-128);ctx.setTransform(m);}
   else if(e.k==='wave'){const k=1-Math.pow(1-f,2.4),R2=e.R*(.15+.85*k);ctx.globalAlpha=e.a*(1-f);ctx.drawImage(ringSpr(e.col),e.x-R2,e.y-R2*.72,R2*2,R2*1.44);}}
  ctx.restore();}
 function drawAir(){const n=PROPS.length+AIR.length+HITS.length;let anyP=false;for(const p of PART)if(p.on){anyP=true;break;}if(!n&&!anyP)return;
  ctx.save();ctx.setTransform(cam.z,0,0,cam.z,-cam.x*cam.z,-cam.y*cam.z);
  const im=window.__baked&&__baked.IMG&&__baked.IMG.fx,FX=window.BAKED&&BAKED.fx;
  if(im&&FX&&PROPS.length){PROPS.sort((a,b)=>a.y-b.y);const cols=FX.cols,CE=FX.cell;
   for(const p of PROPS){if(p.t<0||!inView(p.x,p.y,60))continue;const g=Math.min(1,p.t/p.grow),k=1-Math.pow(1-g,3),out=Math.max(0,(p.t-(p.life-.3))/.3),w=80*p.sc,hh=80*p.sc*k*(1-out*.6);
    ctx.globalAlpha=1-out;const cx=(p.c%cols)*CE,cy=((p.c/cols)|0)*CE;ctx.drawImage(im,cx,cy,CE,CE,p.x-w/2,p.y-hh*(115/128)+out*6,w,hh);}
   ctx.globalAlpha=1;}
  ctx.globalCompositeOperation='lighter';
  for(const e of AIR){if(e.t<0||!inView(e.x,e.y,(e.R||e.h||60)+20))continue;const f=e.t/e.life;
   if(e.k==='col'){const a=.8*Math.min(1,e.t*10)*(1-f*f),w=e.w*(1+.25*Math.sin(e.t*40))*(1-f*.4);ctx.globalAlpha=a;ctx.drawImage(colSpr(e.col),e.x-w/2,e.y-e.h,w,e.h+8);}
   else{ctx.globalAlpha=(1-f)*(1-f);const R2=e.R*(.6+.6*f);ctx.drawImage(dotSpr(e.col),e.x-R2,e.y-R2,R2*2,R2*2);}}
  for(const p of PART){if(!p.on)continue;const a=1-p.t/p.life;ctx.globalAlpha=a;const s=p.sz*(.6+.4*a);ctx.drawImage(p.spr,p.x-s,p.y-p.z-s,s*2,s*2);}
  for(const h of HITS){const z=h.z;if(!z.alive)continue;const a=1-h.t/.18;ctx.globalAlpha=a*.85;const r=(z.r||10)*1.5;ctx.drawImage(dotSpr('rgba(255,250,235,1)'),z.x-r,z.y-(z.r||10)*.8-r,r*2,r*2);}
  // lingering curse sigils over hexed / maddened enemies
  try{let k=0;for(const z of zombies){if(!z.alive||z.hidden&&!z.mad)continue;const hx=z.hexT>G.time,md=z.mad;if(!hx&&!md)continue;if(!inView(z.x,z.y,30))continue;if(++k>60)break;
    const c=md?COL.madness:COL.hex,y=z.y-(z.r||10)*2.2-4,s=4+Math.sin(clock*6+z.x)*1;ctx.globalAlpha=.85;ctx.drawImage(dotSpr(c),z.x-s*2,y-s*2,s*4,s*4);}}catch(e){}
  ctx.restore();}
 const _dd=drawDecals52;drawDecals52=function(t){_dd.apply(this,arguments);if(!api.on)return;try{update(tickClock());drawGround();}catch(e){console.error(e);}};
 const _de=drawEdgeWarnings;drawEdgeWarnings=function(t){if(api.on){try{drawAir();}catch(e){console.error(e);}}return _de.apply(this,arguments);};
 api.stats=()=>({parts:PART.filter(p=>p.on).length,ground:GROUND.length,air:AIR.length,props:PROPS.length,hits:HITS.length});
 api.toggle=v=>{api.on=v===undefined?!api.on:!!v;return api.on;};
})();
