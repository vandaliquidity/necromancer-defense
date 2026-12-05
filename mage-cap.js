// v5.8.0 mage balance: Skeleton Mages cost more mana (see NODES 'mage') and are capped by Necromancer level,
// so a mage line builds up gradually instead of holding the horde on its own from the first waves.
// Cap: 1 at Lv1-3, +1 every 3 levels, max 8 (Lv22+). The overall army cap is unchanged.
// Temporary units (Army of the Dead, Bone Revenants, thralls) do not count and are not limited.
(function(){'use strict';
if(typeof EXEC==='undefined'||typeof summon!=='function')return;
const MAX=8,STEP=3;
function capAt(lv){return Math.max(1,Math.min(MAX,1+Math.floor((Math.max(1,lv|0)-1)/STEP)));}
function mageCap58(){const h=G&&G.hero;return capAt(h?h.level:1);}
function magesUsed58(){let n=0;for(const u of units)if(u&&!u.dead&&u.utype==='mage'&&!u.temp&&!u.revenant)n++;return n;}
function nextCapLv(){const h=G&&G.hero;if(!h)return 0;const c=mageCap58();return c>=MAX?0:1+c*STEP;}
window.mageCap58=mageCap58;window.magesUsed58=magesUsed58;
const _mage=EXEC.mage;
EXEC.mage=function(h,x,y,r){const used=magesUsed58(),cap=mageCap58();
  if(used>=cap){const nl=nextCapLv();try{toast(`Mages ${used}/${cap} — the mage cap rises with Necromancer level${nl?` (next at Lv${nl})`:''}.`,'#b78cff');}catch(e){}
    return false;}
  return _mage.apply(this,arguments);};
// UI: a small "Mages n/cap" badge on the Raise Mage slot, plus the tooltip and skill-tree lines.
const css=document.createElement('style');css.textContent='.sk .mcap58{position:absolute;left:11px;right:1px;top:2px;z-index:3;text-align:center;font:700 8.5px/11px Georgia,serif;background:rgba(10,4,18,.72);border-radius:3px;color:#cdb6ff;text-shadow:0 1px 2px #000,0 0 4px #000;pointer-events:none;white-space:nowrap}.sk .mcap58.full{color:#ff9a7a}';document.head.appendChild(css);
function badge(){if(typeof sbDom==='undefined'||!sbDom.length||!G.hero)return;const used=magesUsed58(),cap=mageCap58();
  for(let i=0;i<sbDom.length;i++){const D=sbDom[i];if(!D||!D.sk)continue;const on=slotId(i)==='mage';let b=D.mcap;
    if(!on){if(b&&b.style.display!=='none')b.style.display='none';continue;}
    if(!b){b=D.mcap=document.createElement('span');b.className='mcap58';D.sk.appendChild(b);}
    const t=`Mages ${used}/${cap}`;b.title='Skeleton Mages raised / cap (rises with Necromancer level)';if(b.textContent!==t)b.textContent=t;b.style.display='';b.classList.toggle('full',used>=cap);
    if(used>=cap)D.sk.classList.add('nomana');}}
if(typeof v5HUD==='function'){const _h=v5HUD;v5HUD=function(h){const r=_h.apply(this,arguments);try{badge();}catch(e){}return r;};}
if(typeof NODE!=='undefined'&&NODE.mage){const _d=NODE.mage.desc;NODE.mage.desc=function(r){let s=_d.apply(this,arguments);try{if(G&&G.hero)s+=` Mages ${magesUsed58()}/${mageCap58()}${nextCapLv()?` (next at Lv${nextCapLv()})`:''}.`;}catch(e){}return s;};}
try{if(window.__game)Object.assign(window.__game,{mageCap58,magesUsed58,mageCapAt58:capAt});}catch(e){}
})();
