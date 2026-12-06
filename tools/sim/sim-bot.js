// Scripted player for horde-sim.cjs (ported from the v5.6 active playtest bot). Runs inside the page.
(()=>{const STYLE0=window.__simStyle||'balanced';const NOV=STYLE0==='novice',CAS=STYLE0==='casual'||NOV;const STYLE=CAS?'balanced':STYLE0;
// casual: approximates a human on normal: reacts every ~1.6 s, fewer towers and upgrades, no research rush, few harvesters, no shop, sloppier spells, never calls waves early
const R=()=>Math.random();
const T={waves:{},heroDeaths:0,casts:{},leakIds:new Set()};window.__T=T;
const cur=()=>{const w=G.wave;return T.waves[w]||(T.waves[w]={w,baseMin:1,bdmg:0,leaks:0,zMax:0,tw:0,walls:0,mins:0,mages:0,tactics:[]});};
const _ku=killU;killU=function(u){if(u.utype==='hero'&&!u.dead)T.heroDeaths++;return _ku.apply(this,arguments);};
const _hp=hurtP;hurtP=function(e,a){const before=e.hp;const r=_hp.apply(this,arguments);if(e===G.base){cur().bdmg+=Math.max(0,before-e.hp);const z=window.__simZ;if(z&&!z.__leak){z.__leak=1;cur().leaks++;}}return r;};
const _uz=updateZombie;updateZombie=function(z,dt){window.__simZ=z;try{return _uz.apply(this,arguments);}finally{window.__simZ=null;}};
const B=()=>G.base,H=()=>G.hero;
const count=t=>buildings.filter(x=>x.alive&&x.type===t).length;
const towersN=()=>buildings.filter(x=>x.alive&&!['base','wall','merc','lantern','pylon','harvester','ramp'].includes(x.type)).length;
const tryPlace=(type,cx,cy,r0,r1)=>{const cost=tCost(type);if(G.gold<cost)return false;for(let tr=0;tr<50;tr++){const a=Math.random()*6.28,r=r0+Math.random()*(r1-r0);const tx=Math.round(cx+Math.cos(a)*r),ty=Math.round(cy+Math.sin(a)*r);if(canPlace(type,tx,ty)){G.gold-=cost;placeBuilding(type,tx,ty);return true;}}return false;};
const PW={spike:2,obelisk:2,pyre:3,catapult:3,soulLance:3,cauldron:3,lich:4,mortar:4,bell:4,sniper:5,beacon:3};
const PICK={balanced:[['spike','obelisk','pyre','spike','catapult','pyre'],['soulLance','cauldron','lich','mortar','sniper']],
  splash:[['pyre','obelisk','catapult','pyre'],['cauldron','lich','mortar']],
  single:[['spike','spike','spike','obelisk'],['soulLance','sniper','soulLance']],
  fortress:[['spike','obelisk','pyre','spike','catapult','pyre'],['soulLance','cauldron','lich','mortar','sniper']]}[STYLE]||null;
const towerPick=n=>{const ex=PICK[1].filter(t=>towerUnlocked(t));const base=PICK[0];return(ex.length&&n%2===1)?ex[(n/2|0)%ex.length]:base[n%base.length];};
function buildDefense(maxT){const b=B(),bx=b.tx+1,by=b.ty+1,n=towersN();const want=towerPick(n);
  if(n<maxT&&G.gold>=tCost(want)){if(powerUsed()+PW[want]>powerCap()){if(G.gold>=tCost('pylon'))tryPlace('pylon',bx,by,3,6);return;}tryPlace(want,bx,by,3,6+n*.25);return;}
  const up=buildings.filter(x=>x.alive&&x.type!=='base'&&x.type!=='wall'&&x.type!=='lantern'&&x.type!=='ramp'&&x.lvl<2&&TOWERS[x.type].up&&TOWERS[x.type].up.length>x.lvl).sort((a,c)=>TOWERS[c.type].cost-TOWERS[a.type].cost)[0];
  if(up&&!NOV&&(!CAS||(up.lvl<1&&G.wave>=10))&&G.gold>upgradeCost(up)+(CAS?200:80)){const pw=x=>Math.round((PW[up.type]||(up.type==='harvester'?1:0))*(1+.5*x));if(up.type==='pylon'||powerUsed()+pw(up.lvl+1)-pw(up.lvl)<=powerCap())upgrade(up);else if(G.gold>=tCost('pylon'))tryPlace('pylon',bx,by,3,6);}}
function buildWalls(){if(STYLE!=='fortress'||G.wave<5||G.gold<120)return;const b=B(),cx=b.tx+1,cy=b.ty+1,R=10;let n=0;
  for(let k=0;k<72&&n<6&&G.gold>=60;k++){const a=k/72*6.283;if(Math.abs(Math.sin(a*2))<.12)continue; // four gaps (N,E,S,W-ish) so the horde has lanes
    const tx=Math.round(cx+Math.cos(a)*R),ty=Math.round(cy+Math.sin(a)*R);if(canPlace('wall',tx,ty)){G.gold-=tCost('wall');placeBuilding('wall',tx,ty);n++;}}}
const res=()=>{if(NOV)return;if(CAS&&(G.wave<8||R()<.92))return;for(const br of ['army','tower','fort','hero']){const nd=RESEARCH[br].nodes.find(n=>!G.res[n[0]]);if(nd&&research(nd[0]))break;}};
const LEARN=['raise','hex','spear','focus','frost','meteor','empower','chain','focus','conflux','meteor','tempest','harden','madness','spear','frost','meteor','chain','pact','drain','conflux','plague','raise','mage','sacrifice','legion'];
const learn=h=>{let g=0;while(h.sp>0&&g++<30){const id=LEARN.find(i=>!canLearn(i));if(!id)break;learnNode(id);}};
const cast=(id,x,y)=>{if(CAS&&(id==='step'||id==='cata'||id==='madness'||R()<(NOV?.75:.6)))return false;let ok=false;try{ok=castAt(id,x,y);}catch(e){}if(ok){T.casts[id]=(T.casts[id]||0)+1;return true;}return false;};
function cluster(h,R,range){let best=null,bn=0;const zs=zombies.filter(z=>z.alive&&!z.hidden&&z.rise<=0&&Math.hypot(z.x-h.x,z.y-h.y)<range);for(let i=0;i<zs.length;i+=Math.max(1,zs.length/40|0)){const c=zs[i];let n=0;for(const z of zs)if(Math.hypot(z.x-c.x,z.y-c.y)<R)n+=z.boss||z.elite?5:1;if(n>bn){bn=n;best=c;}}return best?{x:best.x,y:best.y,n:bn}:null;}
function bot(){if(G.mode!=='play')return;const b=B(),h=H();
  if(!CAS&&G.counting&&G.nextIn>12&&!G.respite)G.nextIn=Math.min(G.nextIn,22);
  if(!CAS&&G.respite&&G.nextIn>40)G.nextIn=40;
  if(CAS&&G.respite&&G.nextIn>60)G.nextIn=60;
  res();
  if(window.__game&&__game.repairAll&&b&&b.hp<b.maxHp*(CAS?.35:.7)&&(!CAS||G.time-(window.__lastRep||-999)>(NOV?120:75))){try{if(__game.repairAll.repair())window.__lastRep=G.time;}catch(e){}}
  const wells=G.wells.map((w,i)=>({w,i,d:Math.hypot(w.x-b.x,w.y-b.y)})).filter(o=>o.w.amt>0&&!buildings.some(x=>x.alive&&x.type==='harvester'&&x.wi===o.i)).sort((a,c)=>a.d-c.d);
  const harvN=buildings.filter(x=>x.alive&&x.type==='harvester'&&G.wells[x.wi]&&G.wells[x.wi].amt>0).length;
  if(wells.length&&harvN<(CAS?1+G.wave/10:2+G.wave/5)&&G.gold>=tCost('harvester')+30&&wells[0].d<1500+G.wave*60){const o=wells[0];if(powerUsed()+1>powerCap()){if(G.gold>=tCost('pylon'))tryPlace('pylon',b.tx+1,b.ty+1,3,6);}
    else if(canPlace('harvester',o.w.tx,o.w.ty)){G.gold-=tCost('harvester');placeBuilding('harvester',o.w.tx,o.w.ty);}}
  else if(!CAS&&G.wave>=6&&G.gold>350){const far=buildings.find(x=>x.alive&&x.type==='harvester'&&Math.hypot(x.x-b.x,x.y-b.y)>650&&!x.guarded);if(far&&powerUsed()+3<=powerCap()){if(tryPlace('pyre',far.tx+1,far.ty+1,2,4))far.guarded=1;}}
  buildWalls();buildDefense(NOV?3+G.wave*.25:CAS?4+G.wave*.3:14+G.wave*.6);
  if(!h||h.dead)return;learn(h);
  if(h.hp<h.st.maxHp*(CAS?.2:.35))usePotion('hp');if(!CAS&&h.mana<50)usePotion('mp');
  try{if(!CAS&&nearShop()&&G.gold>260){const it=shopItems.find(s=>!s.it.cons&&h.inv.includes(null)&&G.gold>=s.price+120);if(it)buyItem(it);}}catch(e){}
  const anchors=[b,...buildings.filter(x=>x.alive&&(x.type==='harvester'||x.type==='pylon'))];
  let best=null,bd=1e9;for(const z of zombies){if(!z.alive||z.hidden||z.elite&&z.mode==='guard')continue;let d=1e9;for(const a of anchors)d=Math.min(d,Math.hypot(z.x-a.x,z.y-a.y));if(d<bd){bd=d;best=z;}}
  if(best&&bd<700&&Math.hypot(best.x-h.x,best.y-h.y)>1300){let sb=null,sd=1e9;for(const x of buildings)if(x.alive&&(x.type==='base'||x.type==='outpost')){const d=Math.hypot(x.x-best.x,x.y-best.y);if(d<sd){sd=d;sb=x;}}if(sb&&cast('step',sb.x,sb.y))return;}
  const c=cluster(h,170,640);
  if(c&&c.n>=10&&Math.hypot(c.x-h.x,c.y-h.y)<640)cast('cata',c.x,c.y);
  if(c&&c.n>=8&&Math.hypot(c.x-h.x,c.y-h.y)<510)cast('madness',c.x,c.y);if(c&&c.n>=4&&Math.hypot(c.x-h.x,c.y-h.y)<510){cast('hex',c.x,c.y);cast('meteor',c.x,c.y);}
  let nz=null,nd=1e9,near=0;for(const z of zombies){if(!z.alive||z.hidden)continue;const d=Math.hypot(z.x-h.x,z.y-h.y);if(d<nd){nd=d;nz=z;}if(d<170)near++;}
  if(minionUsed()<minionCap()&&nz&&nd<700)cast('raise',h.x,h.y);
  if(near>=4)cast('frost',h.x,h.y);if(nz&&nd<440){cast('spear',nz.x,nz.y);cast('chain',nz.x,nz.y);}
  if(nz&&nd<500){cast('raise',h.x,h.y);if(units.filter(u=>!u.dead&&u.utype!=='hero'&&Math.hypot(u.x-h.x,u.y-h.y)<320).length>=4)cast('empower',h.x,h.y);}
  else if(units.length<6)cast('raise',h.x,h.y);
  if(h.level>=5)castSkill(4);
  if(h.hp<h.st.maxHp*.3&&h.pots.hp===0){issueOrder([h],'move',b.x,b.y+60);}
  else if(best&&bd<1000){issueOrder([h],'amove',best.x,best.y);for(const m of units)if(m.utype!=='hero'&&!m.dead&&m.order&&m.order.type!=='follow')m.order={type:'follow'};}
  else if(Math.hypot(h.x-b.x,h.y-b.y)>300)issueOrder([h],'move',b.x,b.y+60);}
function sample(){const W=cur(),bs=G.base;if(bs)W.baseMin=Math.min(W.baseMin,+(bs.hp/bs.maxHp).toFixed(2));let a=0;for(const z of zombies)if(z.alive)a++;W.zMax=Math.max(W.zMax,a);W.tw=towersN();W.walls=count('wall');
  const ms=units.filter(u=>!u.dead&&u.utype!=='hero');W.mins=ms.length;W.mages=ms.filter(u=>u.utype==='mage').length;W.lvl=H().level;
  if(window.CMD_AI){const L=CMD_AI.log;for(;W._li===undefined?(W._li=0,true):false;);}}
let botAcc=0,botEvery=NOV?3.2:CAS?2.4:.4,smpAcc=0,logI=0;
window.__simBot=bot;window.__simSample=sample;window.__simRun=function(steps,maxW){const dt=.05;for(let i=0;i<steps;i++){if(G.mode!=='play')break;update(dt);botAcc+=dt;smpAcc+=dt;if(botAcc>=botEvery){botAcc=0;try{bot();}catch(e){T.botErr=String(e);}}if(smpAcc>=1){smpAcc=0;sample();}
    {const W=cur(),P=G.curPlan;if(P&&P.wave===G.wave){W.recov=P.recovery?P.recovery.reason:0;W.tough=P.cmdTough||0;W.adapt=P.cmd?P.cmd.adapt:[];}}
    if(window.CMD_AI){const L=CMD_AI.log;while(logI<L.length){const e=L[logI++];const W=T.waves[e.w]||cur();W.tactics.push(e.k);}}
    if(G.wave>maxW||G.victoryShown)break;}
  let z=0;for(const q of zombies)if(q.alive)z++;return{wave:G.wave,t:Math.round(G.time),z,done:G.mode!=='play'||G.wave>maxW||!!G.victoryShown};};
window.__simReport=function(){const ws=Object.values(T.waves).map(w=>{const o={...w};delete o._li;return o;});
  return{final:{wave:G.wave,mode:G.mode,won:!!G.victoryShown,time:Math.round(G.time),lvl:H().level,heroDeaths:T.heroDeaths,casts:T.casts,botErr:T.botErr||null,adapt:window.CMD_AI?CMD_AI.intelLines():null},waves:ws};};
})();
