'use strict';
(()=>{
 const api=window.__game?.siege;if(!api)return;
 const missions=api.MISSIONS,points=[[90,248],[225,130],[380,225],[525,105],[680,180],[805,75]];
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 let bookmark=null,selected=0;
 const style=document.createElement('style');style.textContent=`
 #campaignMap{position:fixed;inset:0;z-index:90;background:#090a11ed;display:none;align-items:center;justify-content:center;padding:18px}
 #campaignMap .campaignBox{width:min(1000px,96vw);max-height:94vh;overflow:auto;padding:24px;border:1px solid #877452;background:#17191f;box-shadow:0 20px 80px #000}
 .campaignRoute{position:relative;border:1px solid #534a3e;background:radial-gradient(ellipse at 20% 100%,#38423980,transparent 60%),linear-gradient(130deg,#282d2d,#171b24 70%,#372932);margin:15px 0;overflow:hidden;border-radius:8px}
 .campaignRoute svg{display:block;width:100%;height:auto;max-height:330px}.campaignRoute svg>image,.campaignRoute svg>rect,.campaignRoute svg>path{pointer-events:none}.campaignRoute [data-mission]{cursor:pointer;outline:none;pointer-events:bounding-box}.campaignRoute [data-mission]:focus circle{stroke:#fff;stroke-width:5}
 .campaignRoute text{font-family:Georgia,serif;paint-order:stroke;stroke:#151820;stroke-width:4px;stroke-linejoin:round}
 .campaignBox h2{font:28px Georgia;color:#ddc491;margin:0}.campaignDetail{min-height:55px;font:14px/1.5 Georgia;color:#d9cfb9}
 .campaignActions{display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap}.campaignLegend{font:12px Georgia;color:#aea792}.campaignRoute .routeTitle{font-size:15px;fill:#827b70;letter-spacing:5px}
 `;document.head.appendChild(style);
 function html(s=G.siege){
  const current=s?.mission||0,done=new Set(s?.completed||[]);
  const links=points.slice(1).map((p,i)=>`<path d="M${points[i][0]},${points[i][1]} Q${p[0]-60},${points[i][1]-20} ${p[0]},${p[1]}" fill="none" stroke="${done.has(i)?'#bba36a':'#69675e'}" stroke-opacity=".6" stroke-width="2.5" stroke-dasharray="${done.has(i)?'0':'8 9'}"/>`).join('');
  return `<div class="campaignRoute"><svg viewBox="0 0 900 330" role="img" aria-label="Campaign road through six strongholds to the Undead King"><image href="assets/campaign/road-to-king.webp" width="900" height="330" preserveAspectRatio="none"/><rect width="900" height="330" fill="#080b10" opacity=".14"/><text x="295" y="310" class="routeTitle">THE ROAD TO THE DEAD KING</text>${links}${missions.map((m,i)=>{
   const [x,y]=points[i],cleared=done.has(i),active=i===current&&!cleared,color=cleared?'#a8c38a':active?'#ead09a':'#818189';
   return `<g data-mission="${i}" role="button" tabindex="0" aria-label="${esc(m.name)}: ${cleared?'secured':active?'current stronghold':'locked'}"><circle cx="${x}" cy="${y}" r="${i===5?19:16}" fill="${active?'#574338dd':'#20242bdd'}" stroke="${color}" stroke-width="${active?4:2}"/><text x="${x}" y="${y+5}" fill="${color}" font-size="14" text-anchor="middle">${i+1}</text><text x="${x}" y="${y+45}" fill="${color}" font-size="16" text-anchor="middle">${esc(m.name)}</text><text x="${x}" y="${y+62}" fill="${color}" font-size="12" text-anchor="middle">${cleared?'SECURED':active?'CURRENT':i===5?'FINAL SIEGE':'LOCKED'}</text></g>`;
  }).join('')}</svg></div>`;
 }
 function bind(root){
  for(const node of root.querySelectorAll('[data-mission]')){
   const choose=()=>{selected=Number(node.dataset.mission);const m=missions[selected],d=root.querySelector('.campaignDetail');if(d)d.innerHTML=`<b>${selected+1}. ${esc(m.title)} — ${esc(m.name)}</b><br>${esc(m.description)}`;};
   node.onclick=choose;node.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();choose();}};
  }
 }
 const modal=document.createElement('section');modal.id='campaignMap';modal.setAttribute('role','dialog');modal.setAttribute('aria-modal','true');modal.setAttribute('aria-label','Siege campaign map');document.body.appendChild(modal);
 modal.addEventListener('keydown',e=>{if(e.key!=='Escape')e.stopPropagation();});
 function close(){modal.style.display='none';if(bookmark?.siege===G.siege){G.paused=bookmark.paused;$('pauseBtn').textContent=G.paused?'▶':'⏸';}bookmark=null;}
 function open(){
  if(!ACT2)return;if(modal.style.display==='flex')return;
  bookmark={siege:G.siege,paused:G.paused};if(G.mode==='play'){G.paused=true;$('pauseBtn').textContent='▶';}
  const s=G.siege,current=s?.mission||0;selected=current;
  modal.innerHTML=`<div class="campaignBox panel"><h2>The Siege Campaign</h2><p class="campaignLegend">Secure each stronghold to open the next road. Your army marches toward the Undead King.</p>${html(s)}<div class="campaignDetail"><b>${current+1}. ${esc(missions[current].title)} — ${esc(missions[current].name)}</b><br>${esc(missions[current].description)}</div><p class="campaignLegend">Gold: current objective · Green: secured · Grey: future siege. Click a stronghold to inspect its commander.</p><div class="campaignActions">${s?.won&&current<missions.length-1?'<button class="btn" id="campaignMarch">Deploy at '+esc(missions[current+1].title)+'</button>':''}<button class="btn" id="campaignClose">${s?'Return to battlefield':'Back'}</button></div></div>`;
  modal.style.display='flex';bind(modal);$('campaignClose').onclick=close;
  if($('campaignMarch'))$('campaignMarch').onclick=()=>{close();$('ov').style.display='none';api.nextStronghold();};
  $('campaignClose').focus();
 }
 const button=document.createElement('button');button.className='btn';button.id='campaignMapButton';button.textContent='Campaign Map';button.onclick=open;$('top').appendChild(button);
 const oldHUD=updateHUD;updateHUD=function(...args){const r=oldHUD(...args);button.style.display=ACT2&&G.siege&&G.mode==='play'?'':'none';return r;};button.style.display='none';
 const oldOverlay=showOverlay;showOverlay=function(kind){
  oldOverlay(kind);if(!ACT2||!['intro','win'].includes(kind))return;
  const box=$('ov').querySelector('.box');if(!box)return;box.style.maxWidth='980px';
  const route=document.createElement('div');route.innerHTML=html(kind==='intro'?null:G.siege);const title=box.querySelector('h1');title?.after(route);bind(box);
  if(kind==='win'&&$('siegeNext')){$('siegeNext').textContent='Open the campaign map';$('siegeNext').onclick=open;}
 };
 const oldReset=newGame;newGame=function(...args){modal.style.display='none';bookmark=null;return oldReset(...args);};
 const oldLoad=loadGameData;loadGameData=function(...args){modal.style.display='none';bookmark=null;return oldLoad(...args);};
 addEventListener('keydown',e=>{if(e.key==='Escape'&&modal.style.display==='flex'){e.preventDefault();e.stopImmediatePropagation();close();}},true);
 window.__game.campaignMap={open,close,html,modal,get selected(){return selected;}};
 if(ACT2&&G.mode==='intro')showOverlay('intro');
})();
