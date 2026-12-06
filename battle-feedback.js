'use strict';
// Explicit pause ownership, transactional placement feedback, and HUD-only selection/respite panels.
(()=>{
 const old={tree:toggleTree,close:closeTree,click:leftClick,build:selectBuild,hud:updateHUD,damage:v5HurtP,destroy:destroyBuilding,draw:drawBuilding,mini:drawMini,reset:newGame,load:loadGameData};
 let treePause=null,feedbackUntil=0,lastAlarm=-99,alertIndex=0,wasDocked=false;
 const attacks=new Map();
 const style=document.createElement('style');style.textContent=`
 #bottom #selP{position:relative;left:auto;right:auto;bottom:auto;width:225px;min-width:185px;max-width:250px;max-height:185px;overflow:auto;flex-shrink:0;margin:0;padding:8px;zoom:1!important;font-size:12px}
 #bottom #selP h3{font-size:14px}#selectionClose{float:right;position:sticky;top:0;padding:1px 7px;z-index:1}
 #top #respite{position:static;transform:none;padding:3px 8px;max-width:360px;text-align:left;border:1px solid #6c8054;border-radius:4px;box-shadow:none;white-space:nowrap}
 #top #respite .rt,#top #respite .rc{display:inline;font:12px Georgia;letter-spacing:0;text-shadow:none;margin-right:7px}#top #respite .rs{display:none}#top #respite #skipBtn{margin:0!important;padding:3px 6px;font-size:11px}
 #buildFeedback{position:absolute;left:50%;bottom:210px;transform:translateX(-50%);max-width:min(620px,90vw);padding:9px 15px;background:#24171be8;border:1px solid #d88c75;border-radius:5px;color:#ffd0b7;font:14px Georgia;pointer-events:none;z-index:24;display:none}
 #buildingAlert.critical{border-color:#e69a7d;color:#ffd0b5}#buildingAlert{max-width:340px;font-size:11px}
 `;document.head.appendChild(style);
 const feedback=document.createElement('div');feedback.id='buildFeedback';feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');document.body.appendChild(feedback);
 const attackButton=document.createElement('button');attackButton.id='buildingAlert';attackButton.className='btn';attackButton.style.display='none';$('top').appendChild(attackButton);
 $('invP').before($('selP'));$('nextBtn').after($('respite'));
 function syncPause(){if($('pauseBtn'))$('pauseBtn').textContent=G.paused?'▶':'⏸';if(!G.paused)G.bannerT=0;}
 toggleTree=function(...args){if(!treeOpen()&&(G.mode==='play'||G.mode==='over'))treePause={hero:G.hero,paused:G.paused};const r=old.tree(...args);if(treeOpen()&&G.mode==='play'){G.paused=true;syncPause();}return r;};
 closeTree=function(...args){const r=old.close(...args);if(treePause&&treePause.hero===G.hero){G.paused=treePause.paused;syncPause();}treePause=null;return r;};
 function failed(message){feedback.textContent=message;feedbackUntil=performance.now()+3800;feedback.style.display='block';sfx('click');}
 function clearSelection(){setSel([]);G.selB=G.selE=G.selC=null;}
 function dock(){
  const panel=$('selP'),shown=panel.style.display!=='none'&&!G.build;
  if(G.build)panel.style.display='none';$('invP').style.display='';
  if(shown!==wasDocked){wasDocked=shown;requestAnimationFrame(fitBottom53);}
  if(shown&&!$('selectionClose')){const b=document.createElement('button');b.id='selectionClose';b.className='btn';b.textContent='×';b.title='Clear selection';b.onclick=()=>{clearSelection();updateHUD();};panel.prepend(b);}
  if(shown&&G.sel.some(u=>!u.dead&&u.utype!=='hero')&&!G.selB&&!G.selC&&!$('armyDefend')){const b=document.createElement('button');b.id='armyDefend';b.className='btn';b.textContent='Defend Here [H]';b.title='Keep each selected minion at its current position. Attack within range, return after displacement, never chase.';b.onclick=()=>{issueOrder(G.sel.filter(u=>!u.dead&&u.utype!=='hero'),'defend');toast('Minions defend their positions. Right-click to move or F to follow.');};panel.appendChild(b);}
  if(performance.now()>feedbackUntil)feedback.style.display='none';
 }
 selectBuild=function(type){
  if(G.mode==='play'&&TOWERS[type]&&!towerUnlocked(type)){G.build=null;G.amove=false;failed(`${TOWERS[type].name} is locked — unlocks at ${unlockText(type)}.`);dock();return;}
  const result=old.build(type);dock();return result;
 };
 leftClick=function(x,y,shift){
  const building=G.mode==='placeBase'?'base':G.build,w=screenToWorld(x,y),special=G.aim||G.amove||G.fortPlace||window.__game?.siege?.targeting;
  if(building&&!special&&TOWERS[building]){
   const D=TOWERS[building];let tx=Math.floor(w.x/T-D.size/2+.5),ty=Math.floor(w.y/T-D.size/2+.5);
   if(building==='harvester'){const well=wellNear(w.x,w.y,110);if(well){tx=well.tx;ty=well.ty;}}
   if(building!=='base'&&!towerUnlocked(building)){G.build=null;failed(`${D.name} is locked — unlocks at ${unlockText(building)}.`);return;}
   if(building!=='base'&&G.gold<tCost(building)){failed(`Not enough gold for ${D.name}: ${tCost(building)}g needed, ${Math.floor(G.gold)}g available.`);return;}
   if(!canPlace(building,tx,ty)){failed(building==='base'?baseReason53(tx,ty):placeReason(building,tx,ty));return;}
  }
  const result=old.click(x,y,shift);
  if(!building&&!special&&!shift&&G.mode==='play'){
   const tile=tileAt(w.x,w.y);if(!unitAt(w)&&!zombieAt(w)&&!(tile>=0&&bAt[tile])&&!bossCorpseAt(w))clearSelection();
  }
  dock();return result;
 };
 function listAlerts(){
  for(const [b,a] of attacks)if(G.time-a.time>9)attacks.delete(b);
  return [...attacks].sort((a,b)=>(a[0].alive?a[0].hp/a[0].maxHp:0)-(b[0].alive?b[0].hp/b[0].maxHp:0));
 }
 function showAlerts(){const list=listAlerts();attackButton.style.display=list.length&&G.mode==='play'?'':'none';if(!list.length)return;const b=list[alertIndex%list.length][0];attackButton.textContent=`⚠ ${TOWERS[b.type]?.name||'Building'} · ${b.alive?Math.round(b.hp/b.maxHp*100)+'% HP':'LOST'}${list.length>1?' · '+list.length+' sites':''}`;attackButton.classList.toggle('critical',!b.alive||b.hp/b.maxHp<.5);}
 function warn(b,lost=false){attacks.set(b,{time:G.time,lost});if(G.time-lastAlarm>5){lastAlarm=G.time;toast(`${lost?'Lost':'Under attack'}: ${TOWERS[b.type]?.name||'building'} — click the warning in the top bar to locate it.`,'#ffb38c');sfx('alarm');}showAlerts();}
 attackButton.onclick=()=>{const list=listAlerts();if(!list.length)return;const b=list[alertIndex++%list.length][0];centerOn(b.x,b.y);if(b.alive){G.selB=b;G.selE=G.selC=null;}showAlerts();};
 v5HurtP=function(b,amount){
  let damage=old.damage(b,amount);if(b.kind!=='b'||!b.alive||b.type==='wall'||damage<=0)return damage;
  const quiet=G.time-(b.battleLastHit??-99)>8;
  if(quiet){b.battleHitStart=G.time;b.battleGraceSpent=0;warn(b);}
  b.battleLastHit=G.time;attacks.set(b,{time:G.time,lost:false});
  // Only the opening four seconds are protected; sustained attacks still destroy exposed towers.
  if(!ACT2&&G.act!==2&&!['base','wall'].includes(b.type)&&G.time-b.battleHitStart<4){const allowance=b.maxHp*(.18+.12*Math.max(0,G.time-b.battleHitStart));damage=Math.min(damage,Math.max(0,allowance-(b.battleGraceSpent||0)));b.battleGraceSpent=(b.battleGraceSpent||0)+damage;}
  return damage;
 };
 destroyBuilding=function(b,...args){const was=b.alive,r=old.destroy(b,...args);if(was&&!b.alive&&!['base','wall'].includes(b.type))warn(b,true);return r;};
 drawBuilding=function(b,t){old.draw(b,t);if(b.alive&&b.battleLastHit!==undefined&&G.time-b.battleLastHit<3){ctx.save();ctx.strokeStyle=b.hp/b.maxHp<.5?'#f49370':'#e0c394';ctx.globalAlpha=.4+.3*Math.sin(t*6);ctx.lineWidth=2;ctx.strokeRect(b.tx*T-3,b.ty*T-3,b.size*T+6,b.size*T+6);ctx.restore();}};
 drawMini=function(t){old.mini(t);mg.save();mg.strokeStyle='#ffbd86';mg.lineWidth=1.5;for(const[b]of listAlerts().slice(0,4)){mg.beginPath();mg.arc(b.x/WPX*240,b.y/HPX*182,4+Math.sin(t*5),0,Math.PI*2);mg.stroke();}mg.restore();};
 updateHUD=function(...args){old.hud(...args);dock();showAlerts();};
 function reset(){treePause=null;attacks.clear();lastAlarm=-99;alertIndex=0;feedbackUntil=0;feedback.style.display='none';old.close();}
 newGame=function(...args){reset();return old.reset(...args);};
 loadGameData=function(...args){reset();const r=old.load(...args);for(const b of buildings)if(b.battleLastHit!==undefined&&G.time-b.battleLastHit<9)attacks.set(b,{time:b.battleLastHit,lost:false});dock();showAlerts();return r;};
 Object.assign(window.__game,{battleFeedback:{failed,dock,clearSelection,listAlerts,feedback,attackButton},toggleTree:(...a)=>toggleTree(...a),closeTree:(...a)=>closeTree(...a)});
})();

// One transaction repairs the fort and siege machines, with a persistent mobilisation surcharge.
(()=>{
 const old={hud:updateHUD,reset:newGame,carry:act2Carry,start:startGame};
 const button=document.createElement('button');button.id='repairAll';button.className='btn';$('top').appendChild(button);
 function uses(){return Math.max(0,Math.floor(Number(G.repairAllUses)||0));}
 function quote(){
  const targets=[...buildings.filter(b=>b.alive&&!b.siegeEnemy),...units.filter(u=>!u.dead&&u.engine)];
  const damaged=targets.filter(o=>Number.isFinite(o.hp)&&Number.isFinite(o.maxHp)&&o.hp>0&&o.maxHp>o.hp);
  let value=0,hp=0;
  for(const o of damaged){
   const replacement=o.engine?(MINIONS[o.utype]?.gold||500):(o.type==='base'?500:tCost(o.type))*(1+.5*(o.lvl||0));
   hp+=o.maxHp-o.hp;value+=replacement*.5*(o.maxHp-o.hp)/o.maxHp;
  }
  const multiplier=1+.05*uses();
  return {targets:damaged,hp,cost:damaged.length?Math.ceil(Math.max(25,value)*multiplier):0,multiplier};
 }
 function refresh(){
  const q=quote(),playing=G.mode==='play'&&G.base?.alive;
  button.style.display=playing?'':'none';button.textContent=q.cost?`Repair All · ${q.cost}g`:'Repair All · Full HP';
  button.disabled=!playing||!q.cost||G.gold<q.cost;
  button.title=`Restore all surviving friendly buildings and siege machines. ${q.targets.length} damaged; ${Math.ceil(q.hp)} HP missing. Cost: ${q.cost} gold. Surcharge: +${uses()*5}%; increases by 5 percentage points per use. Destroyed structures must be rebuilt.${q.cost>G.gold?' Not enough gold.':''}`;
  return q;
 }
 function repair(){
  const q=quote();
  if(G.mode!=='play'||!G.base?.alive)return false;
  if(!q.targets.length){toast('Buildings and siege machines are already fully repaired.');return false;}
  if(G.gold<q.cost){toast(`Repair All needs ${q.cost} gold; you have ${Math.floor(G.gold)}.`,'#ffb38c');refresh();return false;}
  G.gold-=q.cost;for(const o of q.targets)o.hp=o.maxHp;G.repairAllUses=uses()+1;
  toast(`Repaired ${q.targets.length} buildings / machines for ${q.cost} gold. Next repair surcharge: +${uses()*5}%.`,'#9fe36d');
  sfx('click');updateHUD();return true;
 }
 button.onclick=repair;
 updateHUD=function(...args){const r=old.hud(...args);refresh();return r;};
 newGame=function(...args){const r=old.reset(...args);G.repairAllUses=0;refresh();return r;};
 act2Carry=function(...args){const c=old.carry(...args);c.repairAllUses=uses();return c;};
 startGame=function(...args){const carried=G.a2carry?.repairAllUses||0,r=old.start(...args);G.repairAllUses=carried;refresh();return r;};
 Object.assign(window.__game,{repairAll:{quote,repair,refresh,button},act2Carry:(...a)=>act2Carry(...a),startGame:(...a)=>startGame(...a)});
 refresh();
})();
