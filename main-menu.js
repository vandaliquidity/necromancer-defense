'use strict';
// The menu battle is a bounded vignette using the game's sprite atlases, not another running game.
(()=>{
 if(ACT2)return;
 const oldOverlay=showOverlay,oldRender=render,oldMini=drawMini;
 let active=false,scene=null,background=null,lastDraw=-99,clock=0,draws=0,battle=null;
 const backdrop=new Image();backdrop.onload=()=>background=null;backdrop.src='assets/campaign/menu-battlefield.webp';
 const style=document.createElement('style');style.textContent=`
 #ov.mainMenuOverlay{padding:0!important;display:block;background:#101116}#mainMenu{height:100dvh;width:100%;display:grid;grid-template-columns:clamp(280px,29vw,400px) minmax(0,1fr);color:#e4ddcb;text-align:left}
 #mainMenuNav{z-index:1;display:flex;flex-direction:column;padding:clamp(30px,5vh,65px) 38px;background:linear-gradient(90deg,#101215 78%,#151819);box-shadow:22px 0 70px #101215;overflow:auto}
 #mainMenu .menuEyebrow{font:9px 'Segoe UI',sans-serif;color:#9a937e;letter-spacing:3px}#mainMenu h1{font:clamp(25px,2.35vw,34px)/1.18 Georgia,serif;text-align:left;color:#e8dfc7;letter-spacing:1px;text-shadow:none;margin:24px 0 14px}#mainMenu h1 span{display:block;color:#a99a7d}
 #mainMenu .menuTagline{font:12px/1.7 'Segoe UI',sans-serif;color:#94968e;margin:0 0 clamp(25px,5vh,52px);max-width:230px}#mainMenu .menuButtons{display:flex;flex-direction:column;gap:0}#mainMenu .menuButtons button{position:relative;width:100%;text-align:left;min-height:45px;font:12px 'Segoe UI',sans-serif;letter-spacing:1.8px;text-transform:uppercase;padding:14px 0;color:#b6bab3;background:transparent;border:0;border-bottom:1px solid #c5c5aa13;border-radius:0;transition:color .18s,padding .18s,background .18s}#mainMenu .menuButtons #menuNewGame{font:19px Georgia,serif;letter-spacing:1px;text-transform:none;color:#e8d7ac;padding:15px 0 20px;margin-bottom:10px;border-bottom-color:#c8b07966}#mainMenu #menuNewGame::after{content:'→';position:absolute;right:5px;color:#b8a279}#mainMenu .menuButtons button:hover,#mainMenu .menuButtons button:focus-visible{padding-left:10px;color:#f1ead9;background:linear-gradient(90deg,#b7ad8a0a,transparent);outline:none}#mainMenu .menuButtons button:disabled{opacity:.3;cursor:default}
 #mainMenu .menuFooter{margin-top:auto;padding-top:30px;color:#686f6d;font:9px/1.8 'Segoe UI',sans-serif;letter-spacing:1.2px;text-transform:uppercase}#mainMenu label{display:block;margin:22px 0 0;font:11px/1.6 'Segoe UI',sans-serif;color:#89918c}#mainMenu input[type=checkbox]{accent-color:#a99973;width:11px;height:11px;margin:0 6px 0 0}#mainMenu label small{color:#626c68}
 #mainMenuScene{position:relative;min-width:0;overflow:hidden;background:#161c1d}#menuBattle{width:100%;height:100%;display:block;object-fit:cover}#mainMenuScene::after{content:'';position:absolute;inset:0;pointer-events:none;background:linear-gradient(90deg,#131718a8,transparent 20%),linear-gradient(0deg,#0c1116c9,transparent 23%,#0d101420)}
 #menuSceneCaption{position:absolute;left:7%;bottom:4%;right:5%;z-index:1;display:flex;gap:32px;justify-content:space-between;color:#c1c5b8;font:9px 'Segoe UI',sans-serif;letter-spacing:2.5px;border-top:1px solid #d6ddc226;padding-top:16px}
 #menuSettings{position:absolute;z-index:4;inset:10% 8%;background:#141a1ff5;border:1px solid #63685b;padding:28px;max-height:80%;overflow:auto;color:#d9dfd3;font:13px 'Segoe UI',sans-serif}#menuSettings h2{font:25px Georgia;color:#dbc89e}#menuSettings .settingsRow{display:flex;gap:8px;margin:15px 0;flex-wrap:wrap}#menuSettings .btn{background:#242c2d;border:1px solid #626a60;border-radius:0;color:#d9dfd3}
 @media(max-width:750px){#mainMenu{grid-template-columns:minmax(230px,42%) minmax(0,1fr)}#mainMenuNav{padding:30px 21px}#mainMenu h1{font-size:23px}#mainMenu .menuTagline{font-size:11px}#menuSceneCaption{font-size:8px;flex-direction:column;gap:10px;letter-spacing:1px}}@media(max-height:650px){#mainMenuNav{padding-top:20px;padding-bottom:18px}#mainMenu h1{font-size:27px;margin:12px 0}#mainMenu .menuTagline{margin-bottom:14px}#mainMenu .menuButtons button{min-height:33px;padding:10px 0;font-size:11px}#mainMenu .menuButtons #menuNewGame{padding:10px 0 15px;font-size:18px}#mainMenu label{margin-top:15px}}
 `;document.head.appendChild(style);
 function latest(){return [...SLOTS,'quick','auto'].map(slot=>({slot,meta:saveSlotMeta(slot)})).filter(s=>s.meta).sort((a,b)=>(Date.parse(a.meta.date)||0)-(Date.parse(b.meta.date)||0)||Number(a.meta.wave||0)-Number(b.meta.wave||0)).pop();}
 function show(){
  active=true;lastDraw=-99;clock=0;background=null;battle=null;
  let tutorial=true;try{tutorial=localStorage.getItem('necroTut53')!=='done';}catch(e){}
  const saved=latest(),o=$('ov');o.classList.add('mainMenuOverlay');o.style.display='block';
  o.innerHTML=`<div id="mainMenu"><nav id="mainMenuNav" aria-label="Main menu"><div class="menuEyebrow">A DARK FANTASY SIEGE</div><h1>NECROMANCER<span>DEFENSE</span></h1><p class="menuTagline">Raise the dead. Hold the line.<br>Then bring the war to their kingdom.</p><div class="menuButtons"><button id="menuNewGame">New Game</button><button id="menuContinue" ${saved?'':'disabled'}>Continue${saved?' · Wave '+saved.meta.wave:''}</button><button id="menuLoad">Load Saves</button><button id="menuTutorial">Tutorial & Field Guide</button><button id="menuOptions">Settings</button><button id="menuScores">High Scores</button></div><label><input id="tutChk" type="checkbox" ${tutorial?'checked':''}> Guided tutorial on a new run<br><small>You can skip it at any time.</small></label><div class="menuFooter">${typeof V5_VERSION!=='undefined'?V5_VERSION:''}<br>Development build</div></nav><section id="mainMenuScene" aria-label="Animated battle between the Necromancer and the undead"><canvas id="menuBattle" aria-hidden="true"></canvas><div id="menuSceneCaption"><span>ACT I — HOLD THE NECROPOLIS</span><span>ACT II — BREAK THE KINGDOM</span></div></section></div>`;
  scene=$('menuBattle');resizeScene();
  $('menuNewGame').onclick=()=>{__tutWant=$('tutChk').checked;showOverlay('doctrine');};
  $('menuContinue').onclick=()=>{if(saved)loadGame(saved.slot);};$('menuLoad').onclick=openMenu;
  $('menuTutorial').onclick=()=>showOverlay('howto');$('menuScores').onclick=()=>showOverlay('scores');$('menuOptions').onclick=settings;
 }
 function settings(){
  const panel=document.createElement('section');panel.id='menuSettings';panel.setAttribute('aria-label','Menu settings');
  panel.innerHTML=`<h2>Settings</h2><p>Graphics quality</p><div class="settingsRow">${['auto','high','medium','low'].map(q=>`<button class="btn" data-quality="${q}">${q[0].toUpperCase()+q.slice(1)}${GFX563.set===q?' ✓':''}</button>`).join('')}</div><p>Master volume <input id="menuMaster" aria-label="Master volume" type="range" min="0" max="100" value="${Math.round(AU.mv*100)}"></p><p>Effects volume <input id="menuEffects" aria-label="Effects volume" type="range" min="0" max="100" value="${Math.round(AU.sv*100)}"></p><button class="btn" id="menuSettingsClose">Back</button>`;
  $('mainMenuScene').appendChild(panel);panel.querySelectorAll('[data-quality]').forEach(b=>b.onclick=()=>{gfxSet563(b.dataset.quality);panel.remove();settings();});
  $('menuMaster').oninput=e=>{AU.mv=+e.target.value/100;setVolumes();saveAudio();};$('menuEffects').oninput=e=>{AU.sv=+e.target.value/100;setVolumes();saveAudio();};$('menuSettingsClose').onclick=()=>panel.remove();
 }
 function resizeScene(){if(!scene)return;const r=scene.getBoundingClientRect();scene.width=Math.max(1,Math.min(1100,Math.round(r.width)));scene.height=Math.max(1,Math.min(850,Math.round(r.height)));background=null;battle=null;}
 function paintBackground(w,h){
  background=mkCanvas(w,h);const g=background.getContext('2d');if(backdrop.complete&&backdrop.naturalWidth){g.drawImage(backdrop,0,0,w,h);g.fillStyle='#11192233';g.fillRect(0,0,w,h);return;}const grad=g.createLinearGradient(0,0,w,h);grad.addColorStop(0,'#343a35');grad.addColorStop(.5,'#262d2c');grad.addColorStop(1,'#171d23');g.fillStyle=grad;g.fillRect(0,0,w,h);
  let seed=2873;const rnd=()=>{seed=(Math.imul(seed,1664525)+1013904223)>>>0;return seed/4294967296;};
  for(let k=0;k<1500;k++){const x=rnd()*w,y=rnd()*h;g.fillStyle=k%2?'#c5b48e0a':'#00000016';g.fillRect(x,y,2+rnd()*14,1+rnd()*3);}
  const mist=g.createRadialGradient(w*.7,h*.32,10,w*.7,h*.32,w*.6);mist.addColorStop(0,'#a7ac8d22');mist.addColorStop(1,'#151b2000');g.fillStyle=mist;g.fillRect(0,0,w,h);
  for(let k=0;k<13;k++){const x=rnd()*w,y=h*.12+rnd()*h*.28,high=45+rnd()*95;g.fillStyle='#12181ad9';g.fillRect(x,y,10,high);g.beginPath();g.moveTo(x-6,y+10);g.lineTo(x+5,y-25);g.lineTo(x+17,y+10);g.fill();}
  for(let k=0;k<45;k++){const x=rnd()*w,y=h*.4+rnd()*h*.45;g.fillStyle='#11191c55';g.beginPath();g.ellipse(x+6,y+5,14,5,0,0,7);g.fill();g.fillStyle='#5d605583';g.fillRect(x-3,y-12,7,15);}
 }
 function actor(g,name,x,y,r,face,fr,col,flash=0){
  const previous=ctx;try{ctx=g;if(sprUnit(name,x,y,r,face,fr,{flash}))return;}finally{ctx=previous;}
  // Silhouettes while the existing atlas loader finishes.
  g.fillStyle=col;g.beginPath();g.arc(x,y-r*1.3,r*.45,0,7);g.fill();g.beginPath();g.moveTo(x,y-r);g.lineTo(x-r*.7,y+r*.4);g.lineTo(x+r*.7,y+r*.4);g.closePath();g.fill();
 }
 function createBattle(w,h){
  const s=Math.min(1.55,Math.max(.85,w/760)),front=w*.46,ground=h*.66,b={actors:[],bolts:[],fx:[],hits:0,kills:0,frost:1.8,quake:4.5,seed:7321,s,front,ground};
  const add=(name,side,x,y,hp,r,range,speed,damage,role='')=>b.actors.push({name,side,x,y,homeX:x,homeY:y,hp,maxHp:hp,r:r*s,range:range*s,speed:speed*s,damage,role,cd:0,anim:0,attackT:0,flash:0,ice:0,dead:0,pvx:0,pvy:0,air:0,face:side?Math.PI:0});
  for(let k=0;k<10;k++)add(k%4===0?'m_mage':'m_warrior',0,front-(k%3)*44*s,ground+(Math.floor(k/3)-1.4)*49*s,k%4===0?300:500,k===1?17:13,k%4===0?280:12,k%4===0?32:46,k%4===0?42:56,k===1?'officer':k%4===0?'mage':'');
  add('hero',0,front-170*s,ground+37*s,2000,20,390,28,115,'hero');
  for(let k=0;k<28;k++){const tank=k%7===0;add(tank?'fatTank':k%5===0?'runner':'shambler',1,front+48*s+k%7*69*s,ground+(Math.floor(k/7)-1.5)*56*s+(k%3)*6,tank?480:135,tank?22:12,11,tank?25:35,tank?28:15);}
  add('abomination',1,w*.9,ground-130*s,2500,45,24,22,55,'boss');return b;
 }
 function random(b){b.seed=(Math.imul(b.seed,1664525)+1013904223)>>>0;return b.seed/4294967296;}
 function effect(b,kind,x,y,r,color,life=.5){if(b.fx.length>=100)b.fx.shift();b.fx.push({kind,x,y,r,color,life,time:life});}
 function hit(b,a,damage,dx=0,dy=0,power=0){
  if(a.dead)return;a.hp-=damage;a.flash=.15;b.hits++;
  if(power){const d=Math.hypot(dx,dy)||1;a.pvx=dx/d*power;a.pvy=dy/d*power;a.air=.45;}
  effect(b,'hit',a.x,a.y-a.r,12*b.s,a.side?'#b6a48a':'#a9c8bd',.25);
  if(a.role==='hero')a.hp=Math.max(350,a.hp);
  if(a.hp<=0){a.dead=2.4+random(b)*2;a.deathAge=0;b.kills++;a.air=Math.max(a.air,.3);effect(b,'dust',a.x,a.y,25*b.s,'#ae9d85',.7);}
 }
 function stepBattle(b,dt,w){
  b.frost-=dt;b.quake-=dt;
  const enemies=b.actors.filter(a=>a.side&&!a.dead);
  if(b.frost<=0){b.frost=10;const target=enemies.reduce((best,a)=>!best||Math.abs(a.x-b.front-65*b.s)<Math.abs(best.x-b.front-65*b.s)?a:best,null);if(target){let n=0;for(const a of enemies)if(n<10&&Math.hypot(a.x-target.x,a.y-target.y)<170*b.s){a.ice=2.8;hit(b,a,25);n++;}effect(b,'frost',target.x,target.y,170*b.s,'#a9c6d0',.8);}}
  if(b.quake<=0){b.quake=12;effect(b,'ritual',b.front+95*b.s,b.ground,160*b.s,'#d9a079',1);}
  for(const a of b.actors){
   a.flash=Math.max(0,a.flash-dt);a.air=Math.max(0,a.air-dt);a.ice=Math.max(0,a.ice-dt);a.attackT=Math.max(0,a.attackT-dt);a.cd-=dt;
   if(a.dead){a.dead-=dt;a.deathAge+=dt;a.x+=a.pvx*dt;a.y+=a.pvy*dt;a.pvx*=Math.exp(-7*dt);a.pvy*=Math.exp(-7*dt);if(a.dead<=0){a.hp=a.maxHp;a.ice=0;a.x=a.side?w+a.r*2:a.homeX-100*b.s;a.y=a.homeY;a.dead=0;a.pvx=a.pvy=0;}continue;}
   a.x+=a.pvx*dt;a.y+=a.pvy*dt;const drag=Math.exp(-7*dt);a.pvx*=drag;a.pvy*=drag;
   if(a.ice>0)continue;
   let target=null,nearest=Infinity;
   for(const o of b.actors){if(o.side===a.side||o.dead)continue;const d=Math.hypot(o.x-a.x,o.y-a.y);if(d<nearest){nearest=d;target=o;}}
   if(!target)continue;a.face=Math.atan2(target.y-a.y,target.x-a.x);
   if(a.role==='officer'&&nearest<100*b.s&&a.cd<=0){
    let n=0;for(const o of b.actors)if(n<6&&o.side&&!o.dead&&Math.hypot(o.x-a.x,o.y-a.y)<120*b.s){hit(b,o,70,o.x-a.x,o.y-a.y,250*b.s);n++;}
    effect(b,'shock',a.x,a.y,120*b.s,'#d5c49c',.45);a.cd=6;a.attackT=.3;continue;
   }
   const reach=a.range+a.r+target.r;
   if(nearest<=reach){
    if(a.cd<=0){a.cd=a.role==='hero'?1.4:a.role==='mage'?1.9:a.side?1.7:.9;a.attackT=.28;
     if(a.role==='hero'||a.role==='mage'){if(b.bolts.length<18)b.bolts.push({x:a.x,y:a.y-a.r,fromX:a.x,fromY:a.y-a.r,target,damage:a.damage,color:a.role==='hero'?'#c8afdc':'#b0c9c8',time:0,life:.55});}
     else hit(b,target,a.damage,target.x-a.x,target.y-a.y,a.role==='boss'?95*b.s:0);
    }
   }else{
    const canAdvance=a.side||a.role!=='hero'&&a.role!=='mage'&&nearest<230*b.s;
    const tx=canAdvance?target.x:a.homeX,ty=canAdvance?target.y:a.homeY,d=Math.hypot(tx-a.x,ty-a.y)||1,step=Math.min(d,a.speed*dt);
    if(d>7){a.x+=(tx-a.x)/d*step;a.y+=(ty-a.y)/d*step;a.anim+=dt*6;}
   }
  }
  // Soft separation prevents the autonomous front line collapsing into a single sprite pile.
  for(let i=0;i<b.actors.length;i++){const a=b.actors[i];if(a.dead||a.role==='hero')continue;for(let j=i+1;j<b.actors.length;j++){const o=b.actors[j];if(o.dead||o.side!==a.side)continue;const dx=a.x-o.x,dy=a.y-o.y,d=Math.hypot(dx,dy),r=(a.r+o.r)*.65;if(d>0&&d<r){const p=(r-d)*.35;a.x+=dx/d*p;a.y+=dy/d*p;o.x-=dx/d*p;o.y-=dy/d*p;}}}
  for(const p of b.bolts){p.time+=dt;const t=Math.min(1,p.time/p.life);p.x=p.fromX+(p.target.x-p.fromX)*t;p.y=p.fromY+(p.target.y-p.target.r-p.fromY)*t-Math.sin(t*Math.PI)*30*b.s;if(t>=1){hit(b,p.target,p.damage);p.done=true;}}
  b.bolts=b.bolts.filter(p=>!p.done);
  for(const f of b.fx){f.time-=dt;if(f.kind==='ritual'&&f.time<=0){for(const a of b.actors)if(a.side&&!a.dead&&Math.hypot(a.x-f.x,a.y-f.y)<f.r)hit(b,a,220,a.x-f.x,a.y-f.y,180*b.s);effect(b,'eruption',f.x,f.y,f.r,'#c6b1d7',.9);}}
  b.fx=b.fx.filter(f=>f.time>0);
 }
 function draw(now){
  if(!active||!scene||!scene.isConnected||document.hidden)return;
  const interval=1000/(GFX563.tier==='low'?15:24);if(now-lastDraw<interval)return;
  const dt=lastDraw<0||window.__assetGate?.blocked?0:Math.min(.1,(now-lastDraw)/1000);lastDraw=now;clock+=dt;draws++;
  const g=scene.getContext('2d'),w=scene.width,h=scene.height,t=clock;if(!background)paintBackground(w,h);g.drawImage(background,0,0);
  battle||=createBattle(w,h);if(dt>0)stepBattle(battle,dt,w);
  for(const a of [...battle.actors].sort((a,b)=>a.y-b.y)){
   const D=typeof SPR!=='undefined'?SPR[a.name]:null,death=D?.lay?.death,fr=a.dead?(death?death[0]+Math.min(death[1]-1,Math.floor(a.deathAge*4)):5):a.attackT>0?4+Math.floor(a.attackT*9)%2:Math.floor(a.anim)%4;
   g.globalAlpha=a.dead?Math.min(.65,a.dead*.4):1;g.fillStyle='#00000040';g.beginPath();g.ellipse(a.x,a.y+5,a.r*1.3,a.r*.45,0,0,7);g.fill();
   const lift=a.air>0?Math.sin(a.air/.45*Math.PI)*28*battle.s:0;actor(g,a.name,a.x,a.y-lift,a.r,a.face,fr,a.side?'#938c76':'#bfb394',a.flash);
   if(a.ice>0&&!a.dead){g.fillStyle='#a7cbd055';g.strokeStyle='#d7ece4aa';g.lineWidth=1;for(let k=0;k<3;k++){const x=a.x+(k-1)*a.r*.55,y=a.y-a.r*(k%2?1.5:.8);g.beginPath();g.moveTo(x-5,y+12);g.lineTo(x-2,y-14);g.lineTo(x+7,y+9);g.closePath();g.fill();g.stroke();}}
  }g.globalAlpha=1;
  g.globalCompositeOperation='lighter';
  for(const p of battle.bolts){g.strokeStyle=p.color;g.lineWidth=3*battle.s;g.beginPath();g.moveTo(p.x-15,p.y+5);g.lineTo(p.x,p.y);g.stroke();}
  for(const f of battle.fx){const k=1-f.time/f.life;g.strokeStyle=f.color;g.fillStyle=f.color;g.globalAlpha=(1-k)*.75;g.lineWidth=f.kind==='eruption'?7:2;
   if(f.kind==='hit'||f.kind==='dust'){for(let j=0;j<4;j++){const a=j*Math.PI/2+k*2;g.fillRect(f.x+Math.cos(a)*f.r*k,f.y+Math.sin(a)*f.r*k,3,3);}}
   else{g.beginPath();g.ellipse(f.x,f.y,f.r*(f.kind==='ritual'?1:.2+.8*k),f.r*.48*(f.kind==='ritual'?1:.2+.8*k),0,0,7);g.stroke();if(f.kind==='eruption'){for(let j=0;j<12;j++){const x=f.x+Math.cos(j*2.4)*f.r*.7*k,y=f.y+Math.sin(j*2.4)*f.r*.3*k;g.beginPath();g.moveTo(x-5,y);g.lineTo(x,y-45*(1-k));g.lineTo(x+5,y);g.fill();}}}
  }g.globalAlpha=1;
  for(let k=0;k<16;k++){const x=(k*97+t*(7+k%4))%w,y=h-((t*25+k*57)%h);g.fillStyle=k%3?'#b49d7433':'#a5b8a344';g.fillRect(x,y,2,2);}
  g.globalCompositeOperation='source-over';
 }
 showOverlay=function(kind){active=false;$('ov').classList.remove('mainMenuOverlay');if(kind==='intro'){show();return;}return oldOverlay(kind);};
 // Local autonomous vignette, sharing only art: no gameplay entities, RNG, save state or extra RAF/timers.
 render=function(){if(active&&G.mode==='intro'&&$('ov').style.display!=='none'){draw(performance.now());return;}active=false;return oldRender();};
 drawMini=function(t){if(active)return;return oldMini(t);};
 const oldLoad=loadGameData;loadGameData=function(...args){active=false;$('ov').classList.remove('mainMenuOverlay');return oldLoad(...args);};
 addEventListener('resize',resizeScene);window.__game.mainMenu={show,draw,latest,get active(){return active;},get clock(){return clock;},get frames(){return draws;},get stats(){return{actors:battle?.actors.length||0,effects:battle?.fx.length||0,projectiles:battle?.bolts.length||0,hits:battle?.hits||0,kills:battle?.kills||0};}};
 if(G.mode==='intro')show();
})();
