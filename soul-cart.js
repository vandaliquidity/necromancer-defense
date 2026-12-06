'use strict';
// The Reliquary of the Vanquished: a single support cart, saved trophies and bounded auras.
(()=>{
 const old={spawn:spawnMinion,unit:updateUnit,move:uMove,draw:drawMinion,top:uTop,pick:unitAt,mini:drawMini,hit:hurtP,kill:killU,xp:giveMinionXP,revive:reviveBoss,carry:act2Carry,start:startGame,load:loadGameData,hud:updateHUD,tick:update,rings:drawShopRings};
 const traits={
  abomination:{name:'Abomination',title:'Unbroken',color:'#a4db97',text:'Resistance to shove and stagger',base:.15,cap:.3,percent:true},
  plagueMother:{name:'Plague Mother',title:'Quiet Mending',color:'#dbc883',text:'Maximum health restored per second outside combat',base:.004,cap:.008,percent:true},
  gravelord:{name:'Gravelord',title:'Lessons of the Grave',color:'#c6a2f0',text:'Ranked troop experience gained',base:.1,cap:.2,percent:true},
  stalker:{name:'Stalker',title:'Silent Procession',color:'#b4c7d0',text:'Marching speed',base:.06,cap:.12,percent:true},
  rotKing:{name:'Rot King',title:'Royal Endurance',color:'#abce82',text:'Incoming damage reduction',base:.06,cap:.12,percent:true},
  leviathan:{name:'Leviathan',title:'Siegebreaker',color:'#93cbd7',text:'Siege cannon, catapult and mortar cooldown recovery',base:.08,cap:.16,percent:true},
  alphaHound:{name:'Alpha Hound',title:'Hunting Rhythm',color:'#d8ac8c',text:'Ranked troop attack cooldown recovery',base:.05,cap:.1,percent:true},
  bruteMini:{name:'Bone Captain',title:'Second Breath',color:'#c4c7ae',text:'Health restored per second outside combat',base:1.5,cap:3,percent:false}
 };
 const aliases={matriarch:'plagueMother',bloat:'plagueMother',herald:'plagueMother',butcher:'abomination'};
 const reviveDescription=SKILLS[4].desc;SKILLS[4].desc=(...args)=>reviveDescription(...args)+' Alternatively, open Reliquary to absorb the corpse for a support trophy instead of a fighter.';
 MINIONS.soulCart={name:'Reliquary of the Vanquished',hp:2400,dmg:0,range:0,cd:99,spd:52,r:22,armor:12,cost:0,support:true};
 let ritual=null,uiClock=0,images={},loading=null;
 const cart=()=>units.find(u=>!u.dead&&u.soulCart);
 const state=()=>G.reliquary;
 const sum=s=>(s?.heads||[]).reduce((n,h)=>n+h.count,0);
 const growth=s=>1+.6*(1-Math.exp(-Math.max(0,sum(s)-1)/6));
 const radius=s=>300+60*(1-Math.exp(-Math.max(0,sum(s)-1)/5));
 function progression(s){let xp=sum(s)*100,level=1,next=150;const total=xp;while(level<9&&xp>=next){xp-=next;level++;next=100+level*50;}return {level,xp:level===9?0:xp,next:level===9?0:next,total,healing:.004+.0005*(level-1),damage:.04+.0075*(level-1)};}
 const maxHealth=s=>2400+350*(progression(s).level-1);
 const headKey=c=>{const key=c?.snap?.type||c?.zt;return traits[key]?key:aliases[key]||'bruteMini';};
 const value=(s,key)=>{const h=s?.heads.find(h=>h.key===key),t=traits[key];return !h||!t?0:Math.min(t.cap,t.base*growth(s)*(1+.25*(1-Math.exp(-(h.count-1)/3))));};
 function bonus(u,key){const s=state();if(!s||s.wrecked||u.kind!=='u'||u.dead||u.host||!s.active.includes(key))return 0;const c=cart();return !c||u===c||dist(u.x,u.y,c.x,c.y)>radius(s)?0:value(s,key);}
 function baseBonus(u){const s=state(),c=cart();return s&&!s.wrecked&&c&&u.kind==='u'&&!u.dead&&!u.host&&u!==c&&dist(u.x,u.y,c.x,c.y)<=radius(s)?progression(s).damage:0;}
 const oldDamage=effDmg;effDmg=function(u){return oldDamage(u)*(1+baseBonus(u));};
 function nearBase(u){return !!u&&buildings.some(b=>b.alive&&b.type==='base'&&dist(b.x,b.y,u.x,u.y)<300);}
 function location(x,y){
  const origin=tileAt(x,y);for(let ring=0;ring<8;ring++)for(let k=0;k<12;k++){
   const a=k/12*Math.PI*2,p={x:x+Math.cos(a)*ring*18,y:y+Math.sin(a)*ring*18},t=tileAt(p.x,p.y);
   if(t>=0&&!bAt[t]&&(origin<0||HGT[t]===HGT[origin]))return p;
  }return {x:G.hero.x,y:G.hero.y};
 }
 function loadArt(){
  if(loading)return loading;
  const meta=window.SOUL_CART_ART;if(!meta)return Promise.resolve(false);
  const entries=[['cart',meta.cart],['wreck',meta.wreck],...Object.entries(meta.heads)];
  loading=Promise.all(entries.map(([key,m])=>new Promise(resolve=>{const im=new Image();im.onload=()=>{images[key]=im;resolve(true);};im.onerror=()=>resolve(false);im.src='assets/soul-cart/'+m.file;}))).then(v=>v.every(Boolean));return loading;
 }
 function spawnCart(x,y){
  if(cart())return cart();const p=location(x,y),u=old.spawn('soulCart',p.x,p.y,1);
  Object.assign(u,{soulCart:true,unranked:true,maxHp:maxHealth(state()),hp:maxHealth(state()),dmg:0,range:0,speed:52,armor:12,r:22,rise:0,bname:MINIONS.soulCart.name,order:{type:'follow'}});
  delete u.rank;u.xp=0;loadArt();return u;
 }
 function canUseCorpse(c){
  const h=G.hero;if(!h||h.dead||G.mode!=='play')return 'Your Necromancer must be alive.';
  if(h.level<5)return 'Requires Necromancer level 5.';
  if(!c||c.type!=='boss'||!c.snap||!corpses.includes(c)||c.t<=0)return 'This boss corpse is no longer available.';
  if(dist(c.x,c.y,h.x,h.y)>360)return 'Bring the Necromancer within 360 of the corpse.';
  if((h.cds.revive||0)>0)return 'Revive / absorption is cooling down.';
  if(h.mana<h.st.maxMana*.8)return 'Requires at least 80% mana; consumes all mana.';
  return '';
 }
 function payMana(){const h=G.hero;h.mana=0;h.cds.revive=bossReviveCooldown(h);h.castT=.6;}
 function absorb(c){
  const reason=canUseCorpse(c);if(reason){toast(reason,'#e9be91');return false;}
  if(state()?.wrecked){toast('Recover and rebuild the Reliquary before absorbing another soul.','#e9be91');return false;}
  const key=headKey(c),h=G.hero;
  G.reliquary||={version:2,heads:[],active:[],rebuilds:0,wrecked:false};const s=state(),previousLevel=progression(s).level;
  let entry=s.heads.find(x=>x.key===key);if(entry)entry.count++;else{s.heads.push({key,count:1});if(s.active.length<3)s.active.push(key);}
  const u=cart()||spawnCart(h.x-100,h.y+70),fraction=u.hp/u.maxHp;
  u.maxHp=maxHealth(s);u.hp=u.maxHp*fraction;
  corpses.splice(corpses.indexOf(c),1);if(G.selC===c)G.selC=null;
  payMana();ritual={x:c.x,y:c.y,key,start:G.time,life:2.4};
  burst(c.x,c.y-c.r,24,traits[key].color,80,.8,3,true);ring(c.x,c.y,55,traits[key].color,.8,3);sfx('raise',c.x,c.y);sfx('horn',u.x,u.y,.45);
  const p=progression(s);banner(`SOUL BOUND<small>${traits[key].name} · +100 Reliquary XP${p.level>previousLevel?' · LEVEL '+p.level+'!':' · '+p.xp+'/'+p.next+' XP'}</small>`,'#cbd9b0',3);
  refresh();return true;
 }
 function reviveChoice(c){
  const reason=canUseCorpse(c);if(reason){toast(reason,'#e9be91');return false;}
  if(units.filter(u=>!u.dead&&u.utype==='rboss').length>=maxRevived(G.hero)){toast('Your revived boss slots are full.','#e9be91');return false;}
  const u=reviveBoss(G.hero,c);if(!u)return false;if(nr('legion'))u.dmg*=1.2;payMana();refresh();return true;
 }
 reviveBoss=function(h,c){if(!c||!corpses.includes(c))return null;return old.revive(h,c);};
 function toggle(key){
  const s=state(),u=cart();if(!s||!u||!nearBase(u)||!s.heads.some(h=>h.key===key)){toast('Bring the Reliquary to the Necropolis to change active heads.','#e9be91');return false;}
  const i=s.active.indexOf(key);if(i>=0)s.active.splice(i,1);else if(s.active.length<3)s.active.push(key);else{toast('Three heads can be active. Unbind one first.','#e9be91');return false;}
  refresh();return true;
 }
 function recover(){const s=state();if(!s?.wrecked||s.recovered||!s.wreck||dist(G.hero.x,G.hero.y,s.wreck.x,s.wreck.y)>160||G.hero.dead)return false;s.recovered=true;toast('Trophies recovered. Return to the Necropolis to rebuild.','#cbd9b0');refresh();return true;}
 const rebuildCost=s=>300+75*(s?.rebuilds||0);
 function rebuild(){const s=state();if(!s?.wrecked||!s.recovered||!nearBase(G.hero)||G.gold<rebuildCost(s))return false;G.gold-=rebuildCost(s);s.rebuilds=(s.rebuilds||0)+1;s.wrecked=false;s.recovered=false;s.wreck=null;spawnCart(G.base.x+110,G.base.y+110);refresh();return true;}
 old.kill=killU;
 killU=function(u){if(u.soulCart&&!u.dead&&state()){const s=state();s.wrecked=true;s.recovered=false;s.wreck={x:u.x,y:u.y,face:u.face||0};toast('Reliquary destroyed. Its trophies await recovery.','#d8ac8c');}return old.kill(u);};
 hurtP=function(u,amount){if(amount>0)u.soulLastHit=G.time;return old.hit(u,amount*(1-bonus(u,'rotKing')));};
 giveMinionXP=function(u,n){return old.xp(u,n*(1+bonus(u,'gravelord')));};
 uMove=function(u,x,y,dt){const speed=u.speed;u.speed*=1+bonus(u,'stalker');try{return old.move(u,x,y,dt);}finally{u.speed=speed;}};
 updateUnit=function(u,dt){
  if(!u.soulCart)return old.unit(u,dt);
  if(u.dead)return;u.flash=Math.max(0,u.flash-dt);u.cd=99;u.atkAnim=0;u.dmg=0;
  const o=u.order||{type:'follow'},h=G.hero;let p=null;
  if(['move','amove','regroup','garrison'].includes(o.type))p=o;
  else if(o.type==='follow'){
   const target=h&&!h.dead?h:G.base;if(target&&dist(u.x,u.y,target.x,target.y)>145)p={x:target.x-85*Math.cos(target.face||0),y:target.y-85*Math.sin(target.face||0)};
  }else if(o.type==='guard'||o.type==='defend')p=o;
  // A support cart interprets attack orders as Hold; it never approaches a target or attacks.
  if(p&&dist(u.x,u.y,p.x,p.y)>15)uMove(u,p.x,p.y,dt);else u.vx=u.vy=0;
  const moved=Math.hypot(u.x-(u.cartX??u.x),u.y-(u.cartY??u.y));u.cartStride=(u.cartStride||0)+Math.min(20,moved);u.cartX=u.x;u.cartY=u.y;
 };
 function auraTick(dt){
  const s=state(),c=cart();if(!s||s.wrecked||!c)return;const R=radius(s),stats=progression(s);
  for(const u of units){if(u.dead||u===c||u.host||dist(u.x,u.y,c.x,c.y)>R)continue;
   const maximum=u.utype==='hero'?u.st.maxHp:u.maxHp;
   if(maximum&&!u.engine&&u.hp<maximum)u.hp=Math.min(maximum,u.hp+maximum*stats.healing*dt);
   const brace=s.active.includes('abomination')?value(s,'abomination'):0;
   if(brace){const friction=Math.exp(-brace*6*dt);for(const key of ['pvx','pvy','knockVX','knockVY'])if(u[key])u[key]*=friction;if(u.stagT>0)u.stagT=Math.max(0,u.stagT-brace*dt);}
   if(u.engine&&s.active.includes('leviathan')&&u.cd>0)u.cd=Math.max(0,u.cd-dt*value(s,'leviathan'));
   else if(u.rank!==undefined&&!u.temp&&u.utype!=='hero'&&s.active.includes('alphaHound')&&u.cd>0)u.cd=Math.max(0,u.cd-dt*value(s,'alphaHound'));
   if(maximum&&u.hp<maximum&&(s.active.includes('plagueMother')||s.active.includes('bruteMini'))&&G.time-(u.soulLastHit??-99)>5&&G.time-(c.soulLastHit??-99)>5&&!(u.atkAnim>0)&&!nearestZ(u.x,u.y,240)){
    const max=u.utype==='hero'?u.st.maxHp:u.maxHp;if(!max||u.engine)continue;
    const heal=(s.active.includes('plagueMother')?max*value(s,'plagueMother'):0)+(s.active.includes('bruteMini')?value(s,'bruteMini'):0);u.hp=Math.min(max,u.hp+heal*dt);
   }
  }
  if(s.active.includes('leviathan'))for(const b of buildings)if(b.alive&&['catapult','mortar'].includes(b.type)&&dist(b.x,b.y,c.x,c.y)<=radius(s)&&b.cd>0)b.cd=Math.max(0,b.cd-dt*value(s,'leviathan'));
 }
 update=function(dt){const before=G.time;old.tick(dt);if(G.mode==='play'&&G.time>before)auraTick(Math.min(.2,G.time-before));if(ritual&&G.time-ritual.start>ritual.life)ritual=null;};
 function projection(u,p){const c=Math.cos(u.face||0),s=Math.sin(u.face||0);return {x:u.x+c*p[0]-s*p[1],y:u.y+s*p[0]+c*p[1]-Math.cos(48*Math.PI/180)*p[2]};}
 function glow(x,y,r,color){const h=color.replace('#','');drawGlow(x,y,r,`rgba(${parseInt(h.slice(0,2),16)},${parseInt(h.slice(2,4),16)},${parseInt(h.slice(4,6),16)},.75)`);}
 function frame(key,meta,dir,fr,x,y,scale=1){
  const im=images[key],art=window.SOUL_CART_ART;if(!im||!meta||!art)return false;
  const i=dir*meta.nc+Math.min(meta.nc-1,fr),p=scale/art.P;ctx.drawImage(im,(i%meta.cols)*meta.w,Math.floor(i/meta.cols)*meta.h,meta.w,meta.h,x-meta.ax*p,y-meta.ay*p,meta.w*p,meta.h*p);return true;
 }
 function drawCart(u,t,wreck=false){
  const s=state();if(!s)return;const art=window.SOUL_CART_ART,dir=((Math.round((u.face||0)/Math.PI/2*8)%8)+8)%8;
  const gait=Math.floor((u.cartStride||0)/5)%4;
  if(!frame(wreck?'wreck':'cart',art?.[wreck?'wreck':'cart'],dir,gait,u.x,u.y)){
   ctx.fillStyle='#312b30';ctx.fillRect(u.x-35,u.y-18,48,24);ctx.strokeStyle='#a5987a';ctx.lineWidth=4;ctx.strokeRect(u.x-35,u.y-18,48,24);ctx.beginPath();ctx.arc(u.x-10,u.y-20,25,Math.PI,0);ctx.stroke();
  }
  if(wreck)return;
  const active=s.active.map(key=>s.heads.find(h=>h.key===key)).filter(Boolean);
  const heads=active.map((h,i)=>({h,p:art?.points['head'+i]||[-24,(i-1)*14,68],scale:1}));
  s.heads.filter(h=>!s.active.includes(h.key)).forEach((h,i)=>heads.push({h,p:[-35+i*7,18,39],scale:.5}));
  const repeats=s.heads.filter(h=>h.count>1),garland=Math.min(8,sum(s)-s.heads.length);
  if(repeats.length)for(let i=0;i<garland;i++)heads.push({h:repeats[i%repeats.length],p:[-45+i*5.5,-19,25],scale:.3});
  heads.sort((a,b)=>projection(u,a.p).y-projection(u,b.p).y);
  for(const {h,p,scale} of heads){const q=projection(u,p);q.y+=Math.sin(t*1.7+h.key.length)*1.4;frame(h.key,art?.heads[h.key],dir,0,q.x,q.y,scale);}
  for(let k=0;k<active.length;k++){const q=projection(u,art?.points['jar'+k]||[-19,(k-1)*14,40]);glow(q.x,q.y,5+growth(s)*2,traits[active[k].key].color);}
  if(u.selected){ctx.save();ctx.strokeStyle='#c3d0a555';ctx.lineWidth=1.5;ctx.setLineDash([8,12]);ctx.beginPath();ctx.arc(u.x,u.y,radius(s),0,Math.PI*2);ctx.stroke();ctx.restore();}
 }
 drawMinion=function(u,t){if(u.soulCart){drawCart(u,t);return;}return old.draw(u,t);};
 uTop=function(u){return u.soulCart?90:old.top(u);};
 unitAt=function(w){const picked=old.pick(w);if(picked)return picked;const c=cart();if(c){const bier=projection(c,[-24,0,46]),horse=projection(c,[48,0,39]);if(Math.hypot((w.x-bier.x)/44,(w.y-bier.y)/43)<1||Math.hypot((w.x-horse.x)/27,(w.y-horse.y)/29)<1)return c;}return null;};
 drawMini=function(t){old.mini(t);const s=state(),u=cart()||s?.wreck;if(!u)return;const x=u.x/WPX*240,y=u.y/HPX*182;mg.save();mg.translate(x,y);mg.rotate(Math.PI/4);mg.fillStyle=s?.wrecked?'#8c7970':'#ead092';mg.fillRect(-3,-3,6,6);mg.strokeStyle='#211525';mg.lineWidth=1;mg.strokeRect(-3,-3,6,6);mg.restore();};
 drawShopRings=function(t){old.rings(t);const s=state();if(s?.wrecked&&s.wreck&&explored[tileAt(s.wreck.x,s.wreck.y)]&&inView(s.wreck.x,s.wreck.y,150)){
   drawCart(s.wreck,t,true);if(!s.recovered){ctx.font='bold 11px Georgia';ctx.textAlign='center';ctx.fillStyle='#cdbca3';ctx.fillText('Recover trophies',s.wreck.x,s.wreck.y-30);}
  }
  const c=cart();if(!ritual||!c)return;const k=clamp((G.time-ritual.start)/ritual.life,0,1),to=projection(c,[-20,0,48]),color=traits[ritual.key].color;
  ctx.save();ctx.strokeStyle=color;ctx.lineWidth=2;ctx.globalAlpha=Math.sin(k*Math.PI)*.8;ctx.beginPath();ctx.moveTo(ritual.x,ritual.y-20);ctx.quadraticCurveTo((ritual.x+to.x)/2,Math.min(ritual.y,to.y)-110,to.x,to.y);ctx.stroke();
  for(let j=0;j<18;j++){const p=clamp(k*1.6-j*.025,0,1),x=(1-p)*(1-p)*ritual.x+2*(1-p)*p*(ritual.x+to.x)/2+p*p*to.x,y=(1-p)*(1-p)*(ritual.y-20)+2*(1-p)*p*(Math.min(ritual.y,to.y)-110)+p*p*to.y;glow(x+Math.sin(p*22+j)*7,y+Math.cos(p*18+j)*5,3.5,color);}
  ctx.restore();
 };
 const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const number=(s,key)=>{const t=traits[key],n=value(s,key);return t.percent?(n*100).toFixed(n<.01?2:1)+'%':n.toFixed(1);};
 function growthHTML(s){const p=progression(s);return `<div><b>Reliquary Level ${p.level}</b> · ${p.next?p.xp+'/'+p.next+' XP':'MAX LEVEL'}<div role="progressbar" aria-label="Reliquary experience" aria-valuemin="0" aria-valuemax="${p.next||1}" aria-valuenow="${p.next?p.xp:1}" style="height:7px;background:#21182c;border:1px solid #786345;margin:4px 0"><div style="height:100%;width:${p.next?100*p.xp/p.next:100}%;background:#b6c982"></div></div>Base aura: ${(p.healing*100).toFixed(2)}% health/sec · +${(p.damage*100).toFixed(1)}% damage<br>Each absorbed boss: +100 XP. Levels improve both auras and cart health.</div>`;}
 const button=document.createElement('button');button.id='soulCartButton';button.className='btn';button.textContent='Reliquary';$('top').appendChild(button);
 const panel=document.createElement('section');panel.id='soulCartPanel';panel.className='panel';panel.style.cssText='display:none;position:absolute;right:8px;top:85px;width:360px;max-height:65vh;overflow:auto;padding:12px;z-index:25;font:12px/1.5 Georgia;color:#d9cfb9';document.body.appendChild(panel);
 function corpseRows(){return corpses.filter(c=>c.type==='boss'&&c.snap&&c.t>0&&explored[tileAt(c.x,c.y)]).map(c=>{
  G.reliquaryCorpseSerial||=0;c.reliquaryCorpseId||=++G.reliquaryCorpseSerial;
  const key=headKey(c),i=c.reliquaryCorpseId,reason=canUseCorpse(c),next=JSON.parse(JSON.stringify(state()||{heads:[],active:[]}));let h=next.heads.find(h=>h.key===key);if(h)h.count++;else next.heads.push({key,count:1});
  return `<div style="border-top:1px solid #68543d;padding:8px 0"><b>${esc(c.snap.name||traits[key].name)}</b> · ${Math.ceil(c.t)}s remaining<button class="btn" data-locate="${i}">Locate</button><div>${esc(traits[key].title)}: ${number(state(),key)} → ${number(next,key)}<br>${esc(traits[key].text)}</div><button class="btn" data-revive="${i}" ${reason?'disabled':''}>Revive fighter</button><button class="btn" data-absorb="${i}" ${reason||state()?.wrecked?'disabled':''}>Absorb soul</button><small style="display:block">${esc(reason||'Both choices consume all mana and this corpse. Absorption permanently gives up its revival.')}</small></div>`;
 }).join('');}
 function refresh(){
  const s=state(),u=cart();button.style.display=G.mode==='play'&&(G.hero?.level>=5||s)?'':'none';button.textContent='Reliquary'+(s?' · '+sum(s):'');
  panel.style.top=Math.max(85,$('top').getBoundingClientRect().bottom+8,($('cmdIntel')?.getBoundingClientRect().bottom||0)+8)+'px';
  if(panel.style.display==='none')return;
  panel.innerHTML='<button class="btn" id="soulCartClose" style="float:right">Close</button><b>RELIQUARY OF THE VANQUISHED</b><div>A boss soul can command a fighter or sustain your veterans.</div>'+(!s?'<p>At level 5, absorb a fallen boss instead of reviving it. The first soul creates your support cart.</p>':`<p>${sum(s)} souls · ${s.heads.length} trophies · ${s.active.length}/3 active<br>Aura radius ${Math.round(radius(s))} · ${s.wrecked?'Passives disabled':Math.ceil(u?.hp||0)+'/'+Math.round(u?.maxHp||maxHealth(s))+' HP'} · No attacks</p>${growthHTML(s)}${s.wrecked?`<div>${s.recovered?'Trophies recovered. Rebuild near the Necropolis.':'Bring the Necromancer within 160 of the wreck.'}</div><button class="btn" id="soulCartRecover" ${s.recovered?'disabled':''}>Recover trophies</button><button class="btn" id="soulCartRebuild" ${!s.recovered||!nearBase(G.hero)||G.gold<rebuildCost(s)?'disabled':''}>Rebuild · ${rebuildCost(s)}g</button>`:'<button class="btn" id="soulCartFind">Find cart</button><button class="btn" id="soulCartFollow">Follow Necromancer</button><div>Change active heads with the cart near your Necropolis. Absorbed bosses grant XP to improve base healing, damage and cart health. Trophies add their own effects.</div>'}`+s.heads.map(h=>`<div style="border-top:1px solid #68543d;padding:7px 0"><b style="color:${traits[h.key].color}">${esc(traits[h.key].name)}</b> · ${h.count} soul${h.count>1?'s':''}<div>${esc(traits[h.key].title)} · ${number(s,h.key)}<br>${esc(traits[h.key].text)}</div><button class="btn" data-head="${h.key}" ${!u||!nearBase(u)?'disabled':''}>${s.active.includes(h.key)?'Unbind':'Activate'}</button></div>`).join(''))+'<div style="margin-top:12px"><b>Fallen bosses</b></div>'+ (corpseRows()||'<small>Scouted boss corpses appear here. Revived bosses cannot also be absorbed.</small>');
  $('soulCartClose').onclick=()=>panel.style.display='none';
  panel.querySelectorAll('[data-head]').forEach(b=>b.onclick=()=>toggle(b.dataset.head));
  const findCorpse=id=>corpses.find(c=>c.reliquaryCorpseId===Number(id));
  panel.querySelectorAll('[data-locate]').forEach(b=>b.onclick=()=>{const c=findCorpse(b.dataset.locate);if(c){G.selC=c;centerOn(c.x,c.y);}});
  panel.querySelectorAll('[data-absorb]').forEach(b=>b.onclick=()=>absorb(findCorpse(b.dataset.absorb)));
  panel.querySelectorAll('[data-revive]').forEach(b=>b.onclick=()=>reviveChoice(findCorpse(b.dataset.revive)));
  if($('soulCartFind'))$('soulCartFind').onclick=()=>{if(u){setSel([u]);centerOn(u.x,u.y);}};
  if($('soulCartFollow'))$('soulCartFollow').onclick=()=>{if(u)u.order={type:'follow'};};
  if($('soulCartRecover'))$('soulCartRecover').onclick=()=>{recover();refresh();};
  if($('soulCartRebuild'))$('soulCartRebuild').onclick=()=>{rebuild();refresh();};
 }
 button.onclick=()=>{panel.style.display=panel.style.display==='none'?'block':'none';if($('officerRoster'))$('officerRoster').style.display='none';refresh();};
 $('officerButton')?.addEventListener('click',()=>panel.style.display='none');
 function selectionDetails(){
  if(!G.selC&&!G.selB&&!G.selE&&G.sel.length===1&&G.sel[0].soulCart&&!$('soulCartDetails')){const u=G.sel[0];$('selP').innerHTML=`<h3>${MINIONS.soulCart.name}</h3><div>${Math.ceil(u.hp)}/${Math.round(u.maxHp)} HP · Support cart · No attacks</div>${growthHTML(state())}<div>${sum(state())} souls · ${state()?.active.length||0}/3 active heads</div><button class="btn" id="soulCartDetails">Manage trophies</button>`;$('soulCartDetails').onclick=()=>{panel.style.display='block';refresh();};}
  if(G.selC&&corpses.includes(G.selC)&&!$('soulCorpseChoice')){const c=G.selC,d=document.createElement('div');d.id='soulCorpseChoice';d.innerHTML='<hr><b>Choose its fate</b><div>Revive a fighter or bind its soul to the Reliquary. Both consume this corpse and all mana.</div><button class="btn" id="soulCorpseRevive">Revive fighter</button><button class="btn" id="soulCorpseAbsorb">Absorb soul</button>';$('selP').appendChild(d);$('soulCorpseRevive').onclick=()=>reviveChoice(c);$('soulCorpseAbsorb').onclick=()=>absorb(c);}
 }
 updateHUD=function(...args){old.hud(...args);selectionDetails();if(--uiClock<=0){uiClock=15;refresh();}};
 act2Carry=function(){const c=old.carry();if(state()){c.reliquary=jclean(state());if(c.reliquary.wrecked){c.reliquary.recovered=true;c.reliquary.wreck=null;}}return c;};
 function initialise(){
  ritual=null;G.reliquaryCorpseSerial=Math.max(G.reliquaryCorpseSerial||0,...corpses.map(c=>c.reliquaryCorpseId||0));const s=state();if(s){s.heads=(s.heads||[]).filter(h=>traits[h.key]&&h.count>0);s.active=(s.active||[]).filter((k,i,L)=>traits[k]&&s.heads.some(h=>h.key===k)&&L.indexOf(k)===i).slice(0,3);s.version=2;
   const carts=units.filter(u=>!u.dead&&u.soulCart);for(const u of carts.slice(1)){u.dead=true;units.splice(units.indexOf(u),1);}for(const u of carts.slice(0,1)){const fraction=clamp(u.hp/u.maxHp,0,1);u.maxHp=maxHealth(s);u.hp=u.maxHp*fraction;u.armor=12;}if(!s.wrecked&&!carts.length&&s.heads.length)spawnCart(G.hero.x-100,G.hero.y+70);if(s.heads.length)loadArt();
  }refresh();
 }
 startGame=function(...args){const carried=G.a2carry?.reliquary;const r=old.start(...args);if(carried)G.reliquary=jclean(carried);initialise();return r;};
 loadGameData=function(...args){const r=old.load(...args);initialise();return r;};
 window.__game.soulCart={traits,cart,state,sum,growth,progression,baseBonus,radius,maxHealth,value,bonus,absorb,reviveChoice,toggle,recover,rebuild,rebuildCost,canUseCorpse,spawnCart,auraTick,refresh,loadArt,drawCart,projection,get images(){return images;},get ritual(){return ritual;}};
 Object.assign(window.__game,{reviveBoss:(...a)=>reviveBoss(...a),act2Carry:(...a)=>act2Carry(...a),loadData:d=>loadGameData(d)});
 refresh();
})();
