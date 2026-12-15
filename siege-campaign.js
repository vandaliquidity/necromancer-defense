'use strict';

// Act II: one defended stronghold per map. Runtime navigation caches never enter saves.
(() => {
  const VERSION = 1;
  const MAJOR = 13, FIRST_GENERAL = 16, LAST_GENERAL = 20;
  const LIMITS = { army: 48, barracks: 16, machines: 4, enemies: 300, detachment: 6 };
  const WELL_SITES = [[33,65,1],[49,43,2],[52,85,2],[78,64,3],[96,34,3],[104,94,4],[113,45,4]];
  const LANDMARKS = [
    {tx:41,ty:58,name:'Fallen Convoy',kind:'convoy',guards:16},
    {tx:64,ty:76,name:'Pilgrim’s Rest',kind:'graveyard',guards:20},
    {tx:86,ty:47,name:'Shattered Watch',kind:'ruin',guards:24},
    {tx:98,ty:76,name:'Siege Graveyard',kind:'wrecks',guards:30}
  ];
  const SIGHT = {hero:620,general:520,army:360,boss:500,scout:900,machine:540,base:800,harvester:440,building:360};
  const MISSIONS = [
    { name: 'The Butcher', style: 'aggressive', title: 'The Red Gate', unit: 'abomination', mix: ['runner','shambler','fatTank'], description: 'Defeat the Butcher, clear the banner court, then hold the war standard for eight seconds. Crypt warbands attack your Necropolis: leave a home guard or destroy the crypt.' },
    { name: 'The Architect', style: 'fortifier', title: 'The Boneworks', unit: 'gravelord', mix: ['fatTank','spitter','shambler'], description: 'Layered defences and repairs. Silence the soul battery before the inner assault.' },
    { name: 'The Gravekeeper', style: 'resurrector', title: 'The Silent Ossuary', unit: 'gravelord', mix: ['shambler','shambler','spitter'], description: 'The crypt recycles fallen defenders. Destroy it to stop their return.' },
    { name: 'The Deceiver', style: 'raider', title: 'The Hollow Crown', unit: 'stalker', mix: ['runner','hound','spitter'], description: 'Fast raids against observed weak points. Scout the flanks and defend your wells.' },
    { name: 'The Fanatic', style: 'fanatic', title: 'The Ashen Sanctum', unit: 'plagueMother', mix: ['fatTank','exploder','spitter'], description: 'Lost outer defences strengthen the inner guard. Prepare before committing.' },
    { name: 'The Undead King', style: 'king', title: 'Heart of the Enemy', unit: 'rotKing', mix: ['fatTank','hound','spitter'], description: 'The royal reserve answers your breach. Defeat the King and destroy his throne.' }
  ];
  let topology = 0, pathBudget = 8, targetMode = null, uiClock = 0, nextId = 1;
  const routes = new Map();
  const old = {};
  const liveSiege = () => ACT2 && !!G.siege;
  const mission = () => MISSIONS[G.siege?.mission || 0];
  const general = u => !u.dead && !u.unranked && u.utype !== 'hero' && !u.temp && !u.revenant && (u.rank || 0) >= FIRST_GENERAL;
  const troopCount = () => units.filter(u => !u.dead && u.utype !== 'hero' && !u.soulCart).length;
  const activeEnemies = () => zombies.filter(z => z.alive && !z.siegeStructure).length;
  const squad = u => units.filter(v => !v.dead && v.commander === u);
  const ownBuilding = b => b && b.alive && !b.siegeEnemy;
  const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const point = (x,y) => ({ x: clamp(x, 2*T, WPX-2*T), y: clamp(y, 2*T, HPX-2*T) });
  function invalidateRoutes() { topology++; routes.clear(); }
  function notify(message) { toast(message, '#d5c496'); }
  function upgradeAct1Wells(){
    if(ACT2||G.wellEconomy===2)return;
    for(const w of G.wells||[]){const extra=w.max*1.5;w.max+=extra;w.amt+=extra;}
    for(const b of buildings||[])if(b.type==='harvester')b.dry=false;
    G.wellEconomy=2;
  }
  old.genWells=genWells;
  genWells=function(){old.genWells();if(!ACT2){G.wellEconomy=0;upgradeAct1Wells();}};
  if(!ACT2){
    const essentials=new Set(['Raise your Necropolis','Move the Necromancer','Raise your first minion','Command your horde','Build a tower','Power: the Ley Gauge','Claim a Soul Well','Start the first wave']);
    const short=TSTEPS.filter(s=>essentials.has(s.t));TSTEPS.splice(0,TSTEPS.length,...short);
    TIPS55.push({id:'upgradeLaunch',c:()=>G.wave>=4,t:'Upgrade before expanding',b:'Select an existing tower and press U. Walls and stronger tower levels help you hold the growing assault.'});
    old.buildWave=buildWave;
    buildWave=function(wave,opts){
      const p=old.buildWave(wave,opts);if(wave<14||wave>30)return p;
      let n=0;const factor=wave<20?.9:wave<25?.8:.7;
      p.spawns=p.spawns.filter(s=>s.boss||s.type==='leviathan'||(++n*factor|0)!==((n-1)*factor|0));
      for(const s of p.spawns)if(!s.boss&&s.type!=='leviathan')s.hpMul*=.85;
      p.total=p.spawns.length;
      const edge=p.spawns.filter(s=>s.sector!=='GRAVE').length;
      for(const warning of p.warnings){warning.count=p.spawns.filter(s=>s.sector===warning.sector&&s.sector!=='GRAVE').length;warning.intensity=warning.count/Math.max(1,edge);}
      return p;
    };
  }

  // Retain the original rank labels; generals extend the officer ladder in Act II.
  if (RANKS.length === 16) {
    RANKS.push(['BG ★','Brigadier General'], ['MG ★★','Major General'], ['LG ★★★','Lieutenant General'], ['GEN ★★★★','General'], ['GOA ★★★★★','General of the Army']);
    OFFICER_HP.push(2.65, 2.8, 2.95, 3.1, 3.25);
  }
  old.insignia = insignia;
  insignia = function(rank) {
    if (rank < FIRST_GENERAL) return old.insignia(rank);
    if (insCache[rank]) return insCache[rank];
    const c = mkCanvas(44,16), g = c.getContext('2d');
    g.font = 'bold 12px sans-serif'; g.textAlign = 'center'; g.fillStyle = '#ffd76a';
    g.strokeStyle = '#211709'; g.lineWidth = 2;
    const text = '★'.repeat(Math.min(5,rank-FIRST_GENERAL+1));
    g.strokeText(text,22,12,43); g.fillText(text,22,12,43); return insCache[rank] = c;
  };
  old.giveMinionXP = giveMinionXP;
  old.ultMsg=ultMsg;
  ultMsg=function(message,color){return old.ultMsg(String(message).replace('1 at Lv5, 2 at Lv10, 3 at Lv15','1–5 bosses at Lv5/10/15/20/25'),color);};
  SKILLS[4].desc=()=> 'Unlocks at hero level 5. Revive a nearby slain boss with at least 80% mana; consumes all mana. Maximum 1/2/3/4/5 revived bosses at levels 5/10/15/20/25. Act II enemy generals cannot be revived.';
  if(typeof NODE!=='undefined'&&NODE.revive)NODE.revive.desc=SKILLS[4].desc;
  giveMinionXP = function(u,n) {
    if (u.unranked || u.engine) return;
    if (!ACT2 || (u.rank || 0) < 15) old.giveMinionXP(u,n);
    else if (u.rank < LAST_GENERAL) u.xp += n*M('rxp')*drillMul();
    if (!ACT2 || u.temp || u.revenant || u.rank == null) return;
    while (u.rank < LAST_GENERAL && u.xp >= rankXP(u.rank)) {
      u.xp -= rankXP(u.rank); u.rank++; u.dmg *= 1.06;
      u.maxHp *= 1.04; applyOfficer(u); u.hp = Math.min(u.maxHp,u.hp+u.maxHp*.2);
      G.maxRankEver = Math.max(G.maxRankEver||0,u.rank);
      ring(u.x,u.y,38,'#ffd76a',.6,3);
      notify(`${u.bname || MINIONS[u.utype].name} promoted to ${RANKS[u.rank][1]}`);
      if (general(u)) initialiseGeneral(u);
    }
  };
  function initialiseGeneral(u) {
    u.command ||= { type:'defend', x:u.x, y:u.y };
    u.mageShare ??= 2;u.mageShare=Math.min(LIMITS.detachment,u.mageShare);u.raiseClock ??= 12; u.commandClock ??= 0;
    u.generalMana ??= 100; u.healClock ??= 0; u.siegeId ||= nextId++;
  }

  function armyRecord(u) {
    const keys = ['maxHp','dmg','armor','r','atkCd','speed','range','rangedSplash','srcType','bname','snap','offMul','sl','rank','xp','mageShare','honours','gateBreaks','wellHolds','specialisation','colonelTraining','officerName','tacticsId','pinned'];
    const out = {t:u.utype}; for (const k of keys) if (u[k] !== undefined) out[k] = jclean(u[k]);
    return out;
  }
  old.act2Carry = act2Carry;
  act2Carry = function() {
    const c = old.act2Carry();
    c.v = 2;
    c.gold=G.gold;c.souls=G.souls;
    c.goldF=G.goldF||0;c.soulF=G.soulF||0;
    c.soulFraction=G.siege?.soulFraction||0;
    c.engineLevel=G.siege?.engineLevel||0;c.exchangeUses=G.siege?.exchangeUses||0;
    c.army = units.filter(u => !u.dead && !u.temp && !u.revenant && !u.unranked && !u.engine && u.utype !== 'hero' && ((u.rank||0)>=MAJOR || u.utype==='rboss')).map(armyRecord);
    c.mission = G.siege ? Math.min(MISSIONS.length-1,G.siege.mission+1) : 0;
    c.completed = G.siege?.completed || [];
    c.doc = G.doc || 'commander';
    return c;
  };

  // A mana-priced heal is available to the hero in both acts, independently of the seven bound slots.
  function heal(caster, weak=false) {
    if (!caster || caster.dead || G.mode!=='play') return false;
    const mana = weak ? caster.generalMana : caster.mana, cost = weak ? 35 : 55;
    if ((caster.healClock||0)>0 || mana<cost) return false;
    const radius = weak ? 170 : 230, fraction = weak ? .10 : .24;
    const wounded = units.filter(u => !u.dead && !u.engine && dist(caster.x,caster.y,u.x,u.y)<radius && u.hp<(u.st?.maxHp||u.maxHp));
    if (!wounded.length) return false;
    if (weak) caster.generalMana-=cost; else caster.mana-=cost;
    caster.healClock = weak ? 14 : 9;
    for (const u of wounded) u.hp = Math.min(u.st?.maxHp||u.maxHp,u.hp+(u.st?.maxHp||u.maxHp)*fraction);
    ring(caster.x,caster.y,radius,'rgba(110,240,150,.7)',.7,3); sfx('raise',caster.x,caster.y,.4);
    return true;
  }

  TOWERS.barracks = {name:'Raising Barracks',key:';',cost:300,size:3,hp:[1500],armor:[5],up:[],desc:'Trains weaker, unranked skeletons and mages. Queues repeat on request. Uses gold and souls; 16 barracks troops maximum.'};
  TOWERS.workshop = {name:'Ossuary Workshop',key:"'",cost:500,size:3,hp:[1900],armor:[6],up:[],desc:'Builds mage siege towers and skeleton assault tanks. Four siege machines maximum.'};
  const ENGINE = {
    siegeTower: {name:'Ossuary Siege Tower',hp:2600,dmg:80,range:350,cd:2.6,spd:48,r:26,armor:12,cost:0,proj:'mbolt',gold:650,souls:18,time:22,capacity:6,passenger:'mage'},
    assaultTank: {name:'Bonebreaker Assault Tank',hp:3500,dmg:110,range:220,cd:3.2,spd:52,r:27,armor:16,cost:0,proj:'mbolt',gold:750,souls:22,time:25,capacity:8,passenger:'warrior'}
  };
  Object.assign(MINIONS,ENGINE);
  MINIONS.shade = {name:'Spectral Scout',hp:100,dmg:0,range:0,cd:10,spd:145,r:7,armor:0,cost:0};
  MINIONS.boneEngineer = {name:'Bone Engineer',hp:160,dmg:6,range:14,cd:1.5,spd:85,r:8,armor:2,cost:0};
  MSPR.boneEngineer='m_warrior';
  const TRAIN = {warrior:{gold:70,souls:3,time:10},mage:{gold:100,souls:5,time:14},shade:{gold:80,souls:3,time:8},boneEngineer:{gold:90,souls:3,time:8},...ENGINE};
  for (const type of ['barracks','workshop']) {
    if (!BUILD_ORDER.includes(type)) BUILD_ORDER.push(type);
    const el=document.createElement('div'); el.className='bb'; el.dataset.t=type;
    el.innerHTML=`<span class="hk">${escape(TOWERS[type].key)}</span><canvas width="56" height="46"></canvas><div class="cost">${TOWERS[type].cost}g</div><div class="nm53">${type==='barracks'?'Barracks':'Workshop'}</div>`;
    el.onclick=()=>selectBuild(type); bindTip(el,()=>`<h4>${TOWERS[type].name}</h4><div>${TOWERS[type].desc}</div>`); buildEl.appendChild(el);
    el.style.display=ACT2?'':'none';
  }

  old.canPlace = canPlace;
  canPlace = function(type,tx,ty) {
    if (type==='merc' && ACT2) return false;
    if (!ACT2 && (type==='barracks'||type==='workshop')) return false;
    if (ACT2 && type==='base' && !G.base && (tx<12||tx>27||ty<52||ty>78)) return false;
    return old.canPlace(type,tx,ty);
  };
  old.placeReason = placeReason;
  placeReason = function(type,tx,ty) {
    if (ACT2 && type==='merc') return 'Mercenaries are unavailable in Act II.';
    if (ACT2 && type==='base' && !G.base && (tx<12||tx>27||ty<52||ty>78)) return 'Deploy in the western foothold: the marked camp on the minimap.';
    return old.placeReason(type,tx,ty);
  };
  old.selectBuild = selectBuild;
  selectBuild = function(type) { if(ACT2&&type==='merc')return; return old.selectBuild(type); };
  old.hireMerc = hireMerc;
  hireMerc = function(...args) { if(ACT2)return; return old.hireMerc(...args); };
  old.minionUsed = minionUsed;
  minionUsed = function() {
    if(!liveSiege())return old.minionUsed();
    return units.reduce((n,u)=>n+(!u.dead&&!u.unranked&&!u.engine&&u.utype!=='hero'&&!u.temp?(MINIONS[u.utype]?.cost||0):0),0);
  };
  old.spawnMinion = spawnMinion;
  spawnMinion = function(...args) {
    const u=old.spawnMinion(...args);
    if(liveSiege())u.siegeId=nextId++;
    return u;
  };
  function spawnRecruit(type,x,y,source,commander=null) {
    if(troopCount()>=LIMITS.army)return null;
    const u=spawnMinion(type,x,y,1);
    u.unranked=true; delete u.rank; u.xp=0; u.source=source; u.commander=commander;
    u.maxHp*=source==='barracks'?.9:1.05; u.hp=u.maxHp; u.dmg*=source==='barracks'?.85:1;
    u.order={type:'guard',x,y}; u.rise=.5;
    return u;
  }
  function spawnEngine(type,x,y) {
    if(troopCount()>=LIMITS.army)return null;
    const u=spawnMinion(type,x,y); const d=ENGINE[type];
    Object.assign(u,{engine:true,unranked:true,maxHp:d.hp,hp:d.hp,dmg:d.dmg,speed:d.spd,range:d.range,armor:d.armor,passengers:[],ammoClock:0,source:'workshop'});
    delete u.rank; u.order={type:'guard',x,y}; return calibrateEngine(u);
  }
  function calibrateEngine(u){
    const level=G.siege?.engineLevel||0,ratio=(1+.15*level)/(1+.15*(u.engineLevel||0));
    u.hp*=ratio;u.maxHp*=ratio;u.dmg*=ratio;u.engineLevel=level;return u;
  }
  function exchangeCost(){return Math.ceil(800*Math.pow(1.15,G.siege.exchangeUses||0));}
  function workshopAction(action){
    if(!liveSiege()||G.siege.won||G.mode!=='play'||!buildings.some(b=>b.alive&&b.type==='workshop'&&b.built>=1))return false;
    const s=G.siege;
    if(action==='souls'){
      const cost=exchangeCost();if(G.gold<cost)return false;
      G.gold-=cost;G.souls+=20;s.exchangeUses=(s.exchangeUses||0)+1;
    }else if(action==='upgrade'){
      const level=s.engineLevel||0,cost=[2500,4000,6500][level];if(cost===undefined||G.gold<cost||G.souls<15+level*10)return false;
      G.gold-=cost;G.souls-=15+level*10;s.engineLevel=level+1;
      for(const u of units)if(!u.dead&&u.engine)calibrateEngine(u);
    }else return false;
    refreshUI(true);return true;
  }
  function queue(b,type) {
    if(!liveSiege()||G.siege.won||!ownBuilding(b)||!TRAIN[type])return false;
    if((ENGINE[type]&&b.type!=='workshop')||(!ENGINE[type]&&b.type!=='barracks'))return false;
    b.queue ||= []; if(b.queue.length>=8)return false;
    b.queue.push(type); return true; // Resources are spent when training starts, not on a blocked queue.
  }
  function production(b,dt) {
    b.built=Math.min(1,b.built+dt*3); b.flash=Math.max(0,b.flash-dt);
    if(b.built<1)return;
    if(b.training) {
      b.training.remaining-=dt;
      if(b.training.remaining>0)return;
      const type=b.training.type;
      const exit=freePoint(b.x,b.y+(b.size/2+1.5)*T,0);
      if(!exit)return;
      let u=ENGINE[type]?spawnEngine(type,exit.x,exit.y):spawnRecruit(type,exit.x,exit.y,'barracks');
      if(!u)return;
      const rally=b.rally||G.siege.rally;
      if(rally)u.order={type:'amove',x:rally.x,y:rally.y};
      b.training=null; if(b.repeat&&b.queue.length<8)b.queue.push(type);
    }
    const type=b.queue?.[0], d=TRAIN[type]; if(!d)return;
    const pending=buildings.filter(o=>o.alive&&o.training).map(o=>o.training.type);
    if(troopCount()+pending.length>=LIMITS.army)return;
    if(ENGINE[type]&&units.filter(u=>!u.dead&&u.engine).length+pending.filter(t=>ENGINE[t]).length>=LIMITS.machines)return;
    if(!ENGINE[type]&&units.filter(u=>!u.dead&&u.source==='barracks').length+pending.filter(t=>!ENGINE[t]).length>=LIMITS.barracks)return;
    if(type==='shade'&&units.filter(u=>!u.dead&&u.utype==='shade').length+pending.filter(t=>t==='shade').length>=4)return;
    if(type==='boneEngineer'&&units.filter(u=>!u.dead&&u.utype==='boneEngineer').length+pending.filter(t=>t==='boneEngineer').length>=3)return;
    if(G.gold<d.gold||G.souls<d.souls)return;
    G.gold-=d.gold; G.souls-=d.souls; b.queue.shift(); b.training={type,remaining:d.time};
  }
  old.updateBuilding=updateBuilding;
  updateBuilding=function(b,dt) {
    if(liveSiege()&&(b.type==='barracks'||b.type==='workshop'))return production(b,dt);
    return old.updateBuilding(b,dt);
  };

  // All fortress structures are hostile targets; none can be captured or revived.
  const STRUCTURES = {
    wall:{name:'Bone Curtain Wall',size:2,hp:7000,armor:20},
    gate:{name:'Ossuary Gatehouse',size:4,hp:30000,armor:24,range:280,dmg:65,rate:2.6},
    tower:{name:'Skullwatch Tower',size:2,hp:10000,armor:16,range:390,dmg:110,rate:2.3},
    crypt:{name:'Raising Crypt',size:3,hp:14000,armor:12},
    battery:{name:'Soul Battery',size:2,hp:10000,armor:12,range:430,dmg:75,rate:2.6},
    heart:{name:'Throne of the Dead',size:4,hp:45000,armor:22,range:360,dmg:130,rate:2.4},
    outpost:{name:'Guard Raising Outpost',size:2,hp:3000,armor:14,range:310,dmg:65,rate:2.8},
    palisade:{name:'Bone Palisade',size:1,hp:1500,armor:12}
  };
  for(const [key,d]of Object.entries(STRUCTURES)) {
    BOSSES['siege_'+key]={name:d.name,hp:d.hp,speed:0,dmg:d.dmg||0,armor:d.armor,bounty:0,size:d.size,cd:2.5};
    ZCOL['siege_'+key]=ZCOL.gravelord;
  }
  BOSSES.siege_general={name:'Enemy General',hp:16000,speed:.45,dmg:115,armor:18,bounty:0,size:3,cd:1.8};
  ZCOL.siege_general=ZCOL.gravelord;
  BOSSES.siege_wagon={name:'Bone Supply Wagon',hp:2400,speed:1,dmg:0,armor:10,bounty:0,size:2,cd:3};
  ZCOL.siege_wagon=ZCOL.gravelord;
  function occupy(z) {
    for(let y=z.ty;y<z.ty+z.size;y++)for(let x=z.tx;x<z.tx+z.size;x++) {
      const t=I(x,y); bAt[t]={kind:'b',type:'wall',tx:z.tx,ty:z.ty,size:z.size,x:z.x,y:z.y,lvl:0,hp:z.hp,maxHp:z.maxHp,alive:true,siegeEnemy:z};
    }
  }
  function clearOccupancy(z) {
    for(let y=z.ty;y<z.ty+z.size;y++)for(let x=z.tx;x<z.tx+z.size;x++)if(bAt[I(x,y)]?.siegeEnemy===z)bAt[I(x,y)]=null;
    invalidateRoutes(); G.flowDirty=true;
  }
  function structure(kind,tx,ty) {
    const d=STRUCTURES[kind], z=spawnZombie('siege_'+kind,(tx+d.size/2)*T,(ty+d.size/2)*T);
    Object.assign(z,{siegeStructure:kind,tx,ty,size:d.size,boss:false,r:d.size*T*.48,hp:d.hp*(1+G.siege.mission*.22),maxHp:d.hp*(1+G.siege.mission*.22),armor:d.armor,dmg:(d.dmg||0)*(1+G.siege.mission*.12),weaponRange:d.range||0,weaponRate:d.rate||2.6,cd:1,homeX:z.x,homeY:z.y});
    occupy(z); return z;
  }
  function freePoint(x,y,offset=0) {
    for(let ring=0;ring<8;ring++)for(let k=0;k<(ring?12:1);k++) {
      const a=(k+offset)*Math.PI/6, p=point(x+Math.cos(a)*ring*T,y+Math.sin(a)*ring*T),t=tileAt(p.x,p.y);
      if(t>=0&&!bAt[t]&&!GRV[t])return p;
    }
    return null;
  }
  function guard(type,x,y,homeX=x,homeY=y,tag='guard') {
    // Leave room for offensive warbands even while passive well/camp guards fill the map.
    if(activeEnemies()>=(tag==='raid'?LIMITS.enemies:LIMITS.enemies-36))return null;
    const p=freePoint(x,y); if(!p)return null;
    const z=spawnZombie(type,p.x,p.y,1.8+G.siege.mission*.32,1);
    Object.assign(z,{siegeSoldier:true,homeX,homeY,task:tag,orderClock:Math.random()*.3,raidTarget:null,defender:true});
    z.dmg*=.85; return z;
  }
  function fortressApproach(distance=150,offset=0){
    const [nx,ny]=[[-1,0],[0,-1],[1,0],[0,1]][G.siege.layout?.turn||0],gate=G.siege.gate;
    return {x:gate.x+nx*distance-ny*offset,y:gate.y+ny*distance+nx*offset,nx,ny};
  }
  // v5.8.15 fortress garrison. Defenders stand in clusters that man the gate, towers and wall faces (tile coordinates in the
  // unrotated Red Gate frame; the layout transform moves them with the fortress). Before this the 24 defenders sat on a loose
  // 5x5 lattice three tiles apart, seven or more tiles behind the wall, so nobody was in reach of anything attacking the wall.
  const TOWER_SITES=[[126,56],[126,70],[142,56],[142,70],[134,60],[134,68]];
  const WALL_POSTS=[[131,53.5],[140,53.5],[131,76],[140,76]];
  const GATE_FLANKS=[[125.5,59.5],[125.5,68.5]];
  function garrisonPlan(m,mission=0) {
    const melee=m.mix.filter(t=>t!=='spitter'),pickMelee=k=>k%2===0?'fatTank':(melee[k%Math.max(1,melee.length)]||'fatTank');
    const plan=[],add=(post,x,y,types)=>types.forEach((type,k)=>plan.push({post,x,y,type,k,n:types.length}));
    // Gate court: heavy infantry that sortie through the gate when the attackers close in.
    const extra=Math.min(8,mission*2);
    add('gate',128,63.5,Array.from({length:8+extra},(_,k)=>pickMelee(k)));
    // Every tower has a spitter on its inner face and a bodyguard.
    // They stand on the wall side of the tower: a spitter reaches 4.5 tiles, so it has to be at the wall to hit anyone outside it.
    for(const [tx,ty] of TOWER_SITES){const dx=Math.sign(tx+1-137)*2.2,dy=Math.sign(ty+1-64)*2.2;add('tower',tx+1+dx,ty+1+dy,['spitter',pickMelee(tx+ty)]);}
    // Wall posts: two spitters and a shield-bearer behind each stretch of the north and south wall, a pair on each side of the gate.
    for(const [x,y] of WALL_POSTS)add('wall',x,y,['spitter','spitter',pickMelee(x+y)]);
    for(const [x,y] of GATE_FLANKS)add('wall',x,y,['spitter',pickMelee(x+y)]);
    // Keep: close guard around the throne, the crypt and the battery.
    add('keep',135,64,['spitter','spitter',pickMelee(1)]);
    add('keep',141,67,[pickMelee(3),'spitter',pickMelee(4)]);
    return plan;
  }
  function placeFortressDefenders(m) {
    const placed=[];
    for(const p of garrisonPlan(m,G.siege.mission)){
      const a=p.k*2.39996,rad=p.n<=2?14:20+Math.sqrt(p.k)*15;
      const z=guard(p.type,p.x*T+Math.cos(a)*rad,p.y*T+Math.sin(a)*rad);
      if(!z)continue;fortifyGuard(z);z.homeX=z.x;z.homeY=z.y;z.post=p.post;placed.push(z);
    }
    return placed;
  }
  function makeBattlefield() {
    const s=G.siege, m=mission();
    // Two wall flanks and one large gate make genuinely different breach approaches.
    for(let y=50;y<=76;y+=2)if(y<62||y>64)structure('wall',122,y);
    for(let y=52;y<=76;y+=2)structure('wall',146,y);
    for(let x=124;x<=146;x+=2){structure('wall',x,50);structure('wall',x,78);}
    s.gate=structure('gate',122,62); s.heart=structure('heart',137,62);
    s.crypt=structure('crypt',136,71); s.battery=structure('battery',131,56);
    for(const [x,y]of [[126,56],[126,70],[142,56],[142,70],[134,60],[134,68]])structure('tower',x,y);
    if(m.style==='fortifier')for(const y of [58,60,70,72])structure('wall',132,y);
    if(m.style==='raider'){structure('tower',118,56);s.gate.hp*=.7;s.gate.maxHp=s.gate.hp;}
    const weakWall=zombies.find(z=>z.siegeStructure==='wall'&&z.tx===132&&z.ty===50);
    if(weakWall){weakWall.hp*=.55;weakWall.maxHp=weakWall.hp;weakWall.cracked=true;}
    const z=spawnZombie('siege_general',141*T,68*T);
    Object.assign(z,{boss:false,siegeGeneral:true,name:m.name,def:{...BOSSES.siege_general,name:m.name},hp:16000*(1+s.mission*.3),maxHp:16000*(1+s.mission*.3),dmg:115*(1+s.mission*.18),armor:18+s.mission,homeX:z.x,homeY:z.y,orderClock:0});
    s.general=z;
    initialiseStrongholdCombat();
    G.wells=[];
    WELL_SITES.forEach(([tx,ty,tier],i)=>{
      const max=2200+tier*1700, w={tx,ty,x:(tx+1)*T,y:(ty+1)*T,amt:max,max,rich:tier>=3,tier,soulRate:.22+tier*.10};
      G.wells.push(w);
    });
    placeFortressDefenders(m);
    for(let k=0;k<3;k++){const scout=guard('hound',(80+k)*T,42*T,80*T,42*T,'patrol');if(scout)scout.patrolIndex=k%2;}
    placeLandmarkCamps();
    // Revealed starting well; the rest are discovered by your army and scouts.
    reveal(G.wells[0].x,G.wells[0].y,170);
    invalidateRoutes();
    s.defenceVersion=3;
    // Fresh maps move the complete fortress, including its guard homes and collision grid.
    const [dx,dy]=[[0,0],[2,12],[0,-10],[4,6],[2,-6],[0,0]][s.mission];
    const turn=[0,1,3,2,1,0][s.mission];s.layout={dx,dy,turn};
    const defenders=zombies.filter(e=>!e.encampmentId&&(e.siegeStructure||e.siegeGeneral||e.fortressGuard));
    for(const e of defenders)if(e.siegeStructure)clearOccupancy(e);
    const transform=(x,y)=>{let rx=x-135*T,ry=y-65*T;for(let i=0;i<turn;i++)[rx,ry]=[-ry,rx];return{x:(135+dx)*T+rx,y:(65+dy)*T+ry};};
    for(const e of defenders){const p=transform(e.x,e.y),h=transform(e.homeX,e.homeY);e.x=p.x;e.y=p.y;e.homeX=h.x;e.homeY=h.y;if(e.siegeStructure){e.tx=e.x/T-e.size/2;e.ty=e.y/T-e.size/2;occupy(e);}}
    paintFortressRoad();
  }
  function fortifyGuard(z){if(!z||z.fortressGuard)return z;z.fortressGuard=true;z.maxHp*=1.7;z.hp=z.maxHp;z.dmg*=1.25;z.armor+=4;return z;}
  function initialiseStrongholdCombat(){
    const s=G.siege;if(!s)return;
    s.skirmishClock??=35;s.skirmishNumber??=0;s.engaged??=!!(s.breached||s.general?.hp<s.general?.maxHp||s.heart?.hp<s.heart?.maxHp);
    s.foothold||={x:G.base.x,y:G.base.y,tx:G.base.tx,ty:G.base.ty};
    if(s.mission!==0||s.combatVersion===1)return;
    s.standard||={x:s.heart.x,y:s.heart.y+4*T,progress:s.won?8:0,required:8,captured:!!s.won};
    if(s.general?.alive){const z=s.general,ratio=clamp(z.hp/z.maxHp,0,1);z.maxHp=22000;z.hp=z.maxHp*ratio;z.dmg=145;z.armor=22;z.spd=78;z.butcher=true;z.cleaveClock=4;z.chargeClock=6;}
    if(!s.won)for(let k=0;k<12;k++){
      const a=k/12*Math.PI*2,p=freePoint(s.standard.x+Math.cos(a)*130,s.standard.y+Math.sin(a)*130);
      const z=p&&fortifyGuard(guard(k%3===0?'spitter':'fatTank',p.x,p.y,p.x,p.y));if(z){z.standardGuard=true;z.post='standard';}
    }
    s.combatVersion=1;
  }
  function standardTick(dt){
    const s=G.siege,f=s?.standard;if(!f||s.mission!==0||s.won)return;
    const present=units.some(u=>!u.dead&&!u.host&&!u.engine&&!u.soulCart&&dist(u.x,u.y,f.x,f.y)<125);
    const enemies=zombies.some(z=>z.alive&&!z.siegeStructure&&dist(z.x,z.y,f.x,f.y)<195);
    f.blocked=s.general?.alive?'Defeat the Butcher':enemies?'Clear the banner court':!present?'Bring troops to the flag':'';
    if(!f.blocked)f.progress=Math.min(f.required,f.progress+dt);
    else if(enemies||s.general?.alive)f.progress=Math.max(0,f.progress-dt*.5);
    if(f.progress>=f.required){f.captured=true;notify('The Butcher’s standard is yours. The Red Gate has fallen.');completeSiege();}
  }
  function skirmishTick(dt){
    const s=G.siege;if(s.won||!s.engaged||!G.base?.alive||!s.crypt?.alive)return;
    s.skirmishClock-=dt;if(s.skirmishClock>0)return;
    const active=zombies.filter(z=>z.alive&&z.necroRaid).length;
    if(active>=18||activeEnemies()>LIMITS.enemies-8){s.skirmishClock=8;return;}
    const n=Math.min(12,8+s.mission+(mission().style==='aggressive'?2:0),LIMITS.enemies-activeEnemies(),24-active);
    let sent=0;for(let k=0;k<n;k++){
      const p=fortressApproach(240,(s.skirmishNumber%2?400:-400)+(k%5-2)*T),type=k%5===0?'fatTank':k%4===0?'spitter':k%2?'runner':'shambler';
      const z=guard(type,p.x,p.y,p.x,p.y,'raid');if(!z)continue;
      z.necroRaid=true;z.raidTarget={...s.foothold};sent++;
    }
    if(sent){s.skirmishNumber++;s.skirmishClock=mission().style==='aggressive'?65:80;s.lastAction=`Warband ${s.skirmishNumber} marching on the Necropolis`;notify(`${mission().name}: a warband is marching on your Necropolis. Destroy the Raising Crypt to stop these attacks.`);}
    else s.skirmishClock=8;
  }
  function engageStronghold(){
    const s=G.siege;if(!s||s.won||s.engaged)return;
    s.engaged=true;s.skirmishClock=35;s.sortie=Math.min(s.sortie,5);s.lastAction='Fortress alarm raised — counterattacks mobilising';
    notify(`${mission().name} has raised the alarm. Small warbands will attack your Necropolis while the Raising Crypt stands.`);
  }
  function upgradeFortress(){
    const s=G.siege;if(!s||s.won||(s.defenceVersion||0)>=3)return;
    const legacy=(s.defenceVersion||0)<2;
    for(const z of zombies)if(z.alive&&z.siegeStructure&&!z.encampmentId){
      const d=STRUCTURES[z.siegeStructure],ratio=clamp(z.hp/z.maxHp,0,1),weak=z.cracked ? .55 : (z.siegeStructure==='gate'&&mission().style==='raider' ? .7 : 1);
      z.maxHp=d.hp*(1+s.mission*.22)*weak;z.hp=z.maxHp*ratio;z.armor=d.armor;
      z.dmg=(d.dmg||0)*(1+s.mission*.12);z.weaponRange=d.range||0;z.weaponRate=d.rate||2.6;
      if(legacy&&!s.breached&&z.siegeStructure==='tower'&&[126,142].includes(z.tx)&&[53,74].includes(z.ty)){
        clearOccupancy(z);z.ty=z.ty===53?56:70;z.y=(z.ty+z.size/2)*T;z.homeY=z.y;
      }
    }
    if(s.general?.alive){const z=s.general,ratio=clamp(z.hp/z.maxHp,0,1);z.maxHp=16000*(1+s.mission*.3);z.hp=z.maxHp*ratio;z.dmg=115*(1+s.mission*.18);z.armor=18+s.mission;}
    for(const z of zombies)if(z.alive&&z.siegeSoldier&&z.homeX>122*T)fortifyGuard(z);
    if(legacy&&!s.breached)for(const [x,y]of [[134,60],[134,68]])if(!zombies.some(z=>z.alive&&z.siegeStructure==='tower'&&z.tx===x&&z.ty===y))structure('tower',x,y);
    s.defenceVersion=3;
  }
  function placeLandmarkCamps(){
    initialiseEncampments();
  }

  // Rarity is independent of campaign tier. Contents are fixed before opening and saved.
  const LOOT_ODDS={field:[.72,.25,.028,.002],general:[.30,.58,.11,.01],king:[.20,.60,.18,.02]};
  function lootRarity(kind,r=Math.random()){
    const odds=LOOT_ODDS[kind]||LOOT_ODDS.field;
    for(let i=0;i<odds.length;i++){r-=odds[i];if(r<0)return i;}return 3;
  }
  function pinLoot(c,kind=c.tier>=6?'general':'field'){
    if(c.siegeLoot||c.opened)return;
    // Position/map seed gives old caches a stable roll too, without replacing Math.random.
    let seed=((G.mseed||mapSeed||1)^Math.imul(Math.round(c.x),73856093)^Math.imul(Math.round(c.y),19349663)^c.tier)>>>0;
    const rng=()=>{seed=(seed+0x6D2B79F5)|0;let n=seed;n=Math.imul(n^(n>>>15),n|1);n^=n+Math.imul(n^(n>>>7),n|61);return((n^(n>>>14))>>>0)/4294967296;};
    const gear=kind!=='field'||rng()<.45;
    const items=[];
    if(gear)items.push(makeItem(GEAR[Math.floor(rng()*GEAR.length)],lootRarity(kind,rng()),lootPower(c.tier)));
    if(rng()<.4)items.push(makeItem(rng()<.5?'hpot':'mpot'));
    for(const it of items)for(const key in it.stats)it.stats[key]=Math.round(it.stats[key]*1000)/1000;
    c.siegeLoot={kind,gold:Math.round(35*c.tier*(.8+rng()*.5)),souls:kind==='field'?2:6,items};
  }
  old.dropChest=dropChest;
  dropChest=function(...args){old.dropChest(...args);if(liveSiege())pinLoot(chests[chests.length-1]);};
  old.openChest=openChest;
  openChest=function(c){
    if(!liveSiege())return old.openChest(c);
    if(c.opened)return;
    pinLoot(c);const loot=c.siegeLoot;c.opened=true;c.t=1.5;
    G.gold+=loot.gold;G.souls+=loot.souls;let best=0;
    loot.items.forEach((it,i)=>{best=Math.max(best,it.rar||0);dropItem(it,c.x,c.y,(i?1:-1)*55,-35);});
    c.rar=best;ftext(c.x,c.y-30,`+${loot.gold}g · +${loot.souls} souls`,'#ffd76a',true);
    sfx(best>=2?'legendary':'chest',c.x,c.y);
    if(loot.items.some(it=>GEAR.includes(it.base)))banner(`${RAR[best].toUpperCase()} LOOT!`,RCOL[best],2);
    else notify('Supplies recovered.');
    ring(c.x,c.y,65,hexA(RCOL[best],.8),.6,3);
  };

  function strengthenCampGuard(z,c){
    if(z.campGuard)return;z.campGuard=true;z.encampmentId=c.id;
    z.maxHp*=1.45+c.tier*.12;z.hp*=1.45+c.tier*.12;
    z.dmg*=1.15+c.tier*.05;z.armor+=c.tier*2;
    window.__game.officerTactics?.applyProfile(z,c.tacticsProfile||'balanced');
  }
  function initialiseEncampments(){
    const s=G.siege;if(s.encampmentVersion||s.won)return;
    const migrating=!!s.explorationVersion;s.encampments=[];
    const sites=[...G.wells.map((w,i)=>({id:'well:'+i,x:w.x,y:w.y,tier:w.tier,total:[0,8,16,26,36][w.tier],well:i})),
      ...LANDMARKS.map((l,i)=>({id:'landmark:'+i,x:l.tx*T,y:l.ty*T,tier:Math.min(4,i+1),total:l.guards,landmark:i}))];
    for(const site of sites){
      const existing=zombies.filter(z=>z.alive&&z.siegeSoldier&&z.task==='guard'&&dist(z.homeX,z.homeY,site.x,site.y)<5);
      const chest=chests.find(c=>dist(c.x,c.y,site.x,site.y)<10);
      const owned=site.well!==undefined&&buildings.some(b=>b.alive&&b.type==='harvester'&&b.wi===site.well);
      const cleared=migrating&&(owned||chest?.opened||(!existing.length&&explored[tileAt(site.x,site.y)]));
      const c={...site,cleared:!!cleared,pending:[],reserve:cleared?0:4+site.tier*2,reinforce:10,alertUntil:0};
      s.encampments.push(c);
      if(cleared)continue;
      for(const z of existing)strengthenCampGuard(z,c);
      for(let k=existing.length;k<c.total;k++)c.pending.push({type:k%4===0?'spitter':k%3===0?'fatTank':mission().mix[k%mission().mix.length]});
      window.__game.officerTactics?.prepareCamp(c);
      const tx=Math.floor(c.x/T),ty=Math.floor(c.y/T);
      for(const [kind,dx,dy]of [['outpost',3,-3],['palisade',-4,-4],['palisade',2,4]]){
        const d=STRUCTURES[kind];let free=true;
        for(let y=ty+dy;y<ty+dy+d.size;y++)for(let x=tx+dx;x<tx+dx+d.size;x++)if(bAt[I(x,y)])free=false;
        if(!free)continue;
        const z=structure(kind,tx+dx,ty+dy);z.encampmentId=c.id;
        z.hp*=1+c.tier*.18;z.maxHp=z.hp;z.dmg*=1+c.tier*.1;
      }
      if(!migrating&&c.landmark!==undefined&&Math.random()<.65)dropChest(c.x,c.y,3+Math.floor(s.mission/2));
    }
    s.encampmentVersion=1;s.explorationVersion=2;encampmentTick(0);
  }
  function encampmentTick(dt){
    const s=G.siege;s.campClock=(s.campClock||0)-dt;if(s.campClock>0)return;s.campClock=.75;
    const friends=units.filter(u=>!u.dead&&!u.host).concat(buildings.filter(ownBuilding));
    for(const c of s.encampments||[]){
      if(c.cleared)continue;
      const post=zombies.find(z=>z.alive&&z.encampmentId===c.id&&z.siegeStructure==='outpost');
      let guards=zombies.filter(z=>z.alive&&z.encampmentId===c.id&&!z.siegeStructure);
      const near=friends.some(u=>dist(u.x,u.y,c.x,c.y)<900);
      if(near){
        c.quietSince=null;
        if(post&&c.alertUntil>G.time){c.reinforce-=.75;if(c.reinforce<=0){c.reinforce=10;const n=Math.min(6,c.reserve);for(let k=0;k<n;k++)c.pending.push({type:k%3===0?'spitter':'fatTank'});c.reserve-=n;}}
        while(c.pending.length&&activeEnemies()<LIMITS.enemies){
          const spec=c.pending[0],k=guards.length,a=k*2.39996,r=110+(k%4)*24;
          const z=guard(spec.type,c.x+Math.cos(a)*r,c.y+Math.sin(a)*r,c.x,c.y);
          if(!z)break;strengthenCampGuard(z,c);c.pending.shift();guards.push(z);
        }
      }else{
        c.quietSince??=G.time;
        // Only untouched, idle defenders sleep. Wounded or targeted enemies stay simulated.
        if(G.time-c.quietSince>20&&c.alertUntil<G.time)for(const z of guards){
          if(z.mad||z.hp<z.maxHp||z.siegeTarget&&!z.siegeTarget.dead||dist(z.x,z.y,c.x,c.y)>220||projs.some(p=>!p.done&&p.target===z)||units.some(u=>!u.dead&&u.order?.target===z))continue;
          c.pending.push({type:z.type});z.alive=false;routes.delete(z);
        }
      }
      if(!post)c.reserve=0;
      if(!post&&!c.pending.length&&!zombies.some(z=>z.alive&&z.encampmentId===c.id&&!z.siegeStructure))c.cleared=true;
    }
  }

  // Six finite shipments per map; cargo and escorts are drawn from the existing reserve.
  function initialiseMapLife(){
    const s=G.siege;s.caravans||=[];s.caravanClock??=35;s.shipmentsSent??=0;s.scars||=[];
  }
  function dispatchCaravan(){
    const s=G.siege;initialiseMapLife();
    if(s.won||!s.engaged||!s.crypt?.alive||!s.heart?.alive||s.shipmentsSent>=6||s.reserve<10||activeEnemies()>LIMITS.enemies-5||s.caravans.filter(c=>c.status==='travelling').length>=2)return null;
    const sources=(s.encampments||[]).filter(c=>!c.cleared&&(c.shipments||0)<1&&c.x<115*T&&zombies.some(z=>z.alive&&z.encampmentId===c.id&&z.siegeStructure==='outpost')&&!units.some(u=>!u.dead&&dist(u.x,u.y,c.x,c.y)<220));
    const source=sources[(s.shipmentsSent+s.mission)%sources.length];if(!source)return null;
    const p=freePoint(source.x-50,source.y+80);if(!p)return null;
    const id=++s.shipmentsSent,wagon=spawnZombie('siege_wagon',p.x,p.y),route=[[p.x,p.y]];
    for(const [x,y]of [[62,59],[79,65],[100,65]])if(x*T>source.x+T)route.push([x*T,y*T]);
    const approach=fortressApproach((s.gate.size/2+3)*T);route.push([approach.x,approach.y]);
    Object.assign(wagon,{siegeWagon:true,boss:false,caravanId:id,caravanWaypoint:1,spd:52,r:21,hp:2400*(1+s.mission*.18),maxHp:2400*(1+s.mission*.18),dmg:0});
    const c={id,sourceId:source.id,status:'travelling',wagon,escorts:[],route,cargo:6,seen:false,created:G.time};
    s.caravans.push(c);s.reserve-=6;source.shipments=(source.shipments||0)+1;
    for(let k=0;k<4;k++){
      const z=guard(k===0?'spitter':k===1?'fatTank':mission().mix[k%mission().mix.length],p.x+(k%2?60:-60),p.y+(k<2?-45:45),p.x,p.y,'escort');
      if(z){Object.assign(z,{caravanId:id,escortSlot:k,defender:false});fortifyGuard(z);c.escorts.push(z);s.reserve--;}
    }
    return c;
  }
  function finishCaravan(c,intercepted){
    if(!c||c.status!=='travelling')return;
    const s=G.siege,wagon=c.wagon;c.status=intercepted?'intercepted':'delivered';
    if(intercepted){
      recordScar('wagon',wagon);G.gold+=180+s.mission*40;G.souls+=8;G.kills++;giveXP(100);
      s.reinforce=Math.max(s.reinforce,24);s.sortie=Math.max(s.sortie,18);s.lastAction='Supply caravan lost; reinforcements delayed';
      ftext(wagon.x,wagon.y-45,`+${180+s.mission*40}g · +8 souls`,'#e9ca79',true);
      notify('Supply caravan destroyed. Enemy reinforcement supplies lost.');burst(wagon.x,wagon.y,16,'rgba(155,130,100,1)',70,.6,3);
    }else{
      s.reserve+=c.cargo;if(c.seen)notify('An enemy supply caravan reached the fortress.');
    }
    wagon.alive=false;
    for(const z of c.escorts)if(z.alive){
      z.task='guard';z.caravanId=null;z.homeX=intercepted?z.x:c.route.at(-1)[0];z.homeY=intercepted?z.y:c.route.at(-1)[1]+(z.escortSlot-1.5)*48;
    }
    // Completed records retain no dead entity graph or circular target references.
    c.wagon=null;c.escorts=[];
  }
  function caravanTick(dt){
    initialiseMapLife();const s=G.siege;s.caravanClock-=dt;
    if(s.caravanClock<=0){s.caravanClock=75;dispatchCaravan();}
    for(const c of s.caravans)if(c.status==='travelling'&&c.wagon?.alive){
      c.escorts=c.escorts.filter(z=>z.alive);
      const w=c.wagon;
      if(!c.seen&&visAt(w.x,w.y)){c.seen=true;notify('Enemy supply caravan spotted. Destroy the wagon to deny reinforcements.');}
      const last=c.route[c.route.length-1];if(w.caravanWaypoint>=c.route.length||dist(w.x,w.y,last[0],last[1])<50)finishCaravan(c,false);
    }
  }

  if(ACT2) {
    old.genMap=genMap;
    genMap=function() {
      mapSeed=(Math.random()*1e9)|0; HGT.fill(0); RAMP.fill(0); GRV.fill(0); RDX.fill(0); RDY.fill(0);
      graves=[]; graveTiles=[]; G.plateaus=[];G.campaignTerrain=true;
    };
  }
  // Landmarks and roads are baked once into the terrain, including on save regeneration.
  // Scenery remains traversable so it cannot silently block a siege route or well.
  const REGIONS=[
    {name:'Forsaken Village',x:49,y:53,rx:22,ry:20,color:'#79624d'},
    {name:'Corpsewater Marsh',x:73,y:88,rx:25,ry:20,color:'#3e665b'},
    {name:'Cathedral of Ash',x:94,y:38,rx:23,ry:21,color:'#66516c'},
    {name:'Royal Burial Grounds',x:137,y:65,rx:25,ry:30,color:'#61545a'}
  ];
  function paintRegions(g){
    for(const r of REGIONS){
      g.save();g.translate(r.x*T,r.y*T);g.scale(r.rx*T,r.ry*T);
      const wash=g.createRadialGradient(0,0,.1,0,0,1);wash.addColorStop(0,r.color+'b0');wash.addColorStop(.65,r.color+'65');wash.addColorStop(1,r.color+'00');
      g.fillStyle=wash;g.fillRect(-1,-1,2,2);g.restore();
    }
    // Ground pools, rushes and bone islands are baked; they do not add path obstacles.
    for(let k=0;k<38;k++){
      const x=rand(55,91)*T,y=rand(75,104)*T,rx=rand(24,85),ry=rand(10,30);
      g.fillStyle='#203f3d55';g.beginPath();g.ellipse(x,y,rx,ry,rand(-.3,.3),0,7);g.fill();
      g.strokeStyle='#81978850';g.lineWidth=2;g.beginPath();g.ellipse(x,y-2,rx*.65,ry*.6,0,.2,2.8);g.stroke();
      g.strokeStyle='#83856b';g.lineWidth=1.5;
      for(let j=0;j<6;j++){const px=x+rand(-rx,rx),py=y+rand(-ry,ry);g.beginPath();g.moveTo(px,py);g.lineTo(px+rand(-5,5),py-rand(8,18));g.stroke();}
    }
    const house=(x,y,s)=>{
      g.fillStyle='#24232d55';g.beginPath();g.ellipse(x+10,y+18,58*s,25*s,0,0,7);g.fill();
      g.fillStyle='#665951';g.fillRect(x-35*s,y-28*s,70*s,49*s);g.fillStyle='#3c353a';g.fillRect(x+5*s,y-28*s,30*s,49*s);
      g.fillStyle='#49404a';g.beginPath();g.moveTo(x-45*s,y-28*s);g.lineTo(x-10*s,y-63*s);g.lineTo(x+44*s,y-29*s);g.lineTo(x+3*s,y-35*s);g.lineTo(x-7*s,y-19*s);g.closePath();g.fill();
      g.strokeStyle='#b0a18a';g.lineWidth=3;g.beginPath();g.moveTo(x-41*s,y-29*s);g.lineTo(x-10*s,y-61*s);g.lineTo(x+40*s,y-29*s);g.stroke();
      g.fillStyle='#17171c';g.fillRect(x-11*s,y-6*s,16*s,28*s);g.fillRect(x+17*s,y-14*s,10*s,12*s);
      g.fillStyle='#9a8c79';for(let j=0;j<7;j++)g.fillRect(x+rand(-48,48)*s,y+rand(18,32)*s,rand(3,9)*s,3*s);
    };
    for(const [x,y,s]of [[40,48,1.3],[45,50,1],[55,54,1.2],[57,60,1],[47,60,.9],[60,49,1.25]])house(x*T,y*T,s);
    // A broken nave and freestanding arches give the cathedral a large readable silhouette.
    const cx=89*T,cy=31*T;
    g.fillStyle='#36333e55';g.fillRect(cx-130,cy-65,260,165);
    for(let j=0;j<4;j++){
      const x=cx-100+j*65;g.fillStyle='#76707a';g.fillRect(x-8,cy-52,16,135);
      g.strokeStyle='#a9a0a0';g.lineWidth=9;g.beginPath();g.moveTo(x,cy-42);g.quadraticCurveTo(x+30,cy-107,x+60,cy-42);g.stroke();
      g.fillStyle='#34303b';g.fillRect(x-5,cy-42,7,120);
    }
    g.strokeStyle='#91848b';g.lineWidth=12;g.beginPath();g.moveTo(cx-130,cy+100);g.lineTo(cx-130,cy-85);g.lineTo(cx-62,cy-85);g.moveTo(cx+140,cy+100);g.lineTo(cx+140,cy-65);g.stroke();
    for(const side of [-1,1])for(let k=0;k<8;k++){
      const x=(129+k*2.5)*T,y=(side<0?44:86)*T;
      g.fillStyle='#39313e55';g.beginPath();g.ellipse(x+8,y+9,25,12,0,0,7);g.fill();
      g.fillStyle='#827b7e';g.fillRect(x-12,y-40,24,46);g.fillStyle='#bab0a2';g.fillRect(x-16,y-46,32,8);
      g.strokeStyle='#b8a78a';g.lineWidth=3;g.beginPath();g.moveTo(x+18,y-5);g.lineTo(x+18,y-75);g.stroke();
      g.fillStyle='#713b51';g.beginPath();g.moveTo(x+19,y-75);g.lineTo(x+46,y-69);g.lineTo(x+40,y-39);g.lineTo(x+20,y-45);g.fill();
    }
    // Royal tomb rows continue along the outer eastern flank of the fortress.
    for(let row=0;row<5;row++)for(let col=0;col<3;col++){
      const x=(151+col*3)*T,y=(56+row*4)*T;
      g.fillStyle='#2c273b55';g.beginPath();g.ellipse(x+8,y+12,30,16,0,0,7);g.fill();
      g.fillStyle='#5c5664';g.fillRect(x-23,y-10,46,28);g.fillStyle='#a39b99';g.fillRect(x-26,y-17,52,22);
      g.strokeStyle='#beb19b';g.lineWidth=2;g.strokeRect(x-24,y-15,48,18);
      g.fillStyle='#696172';g.fillRect(x-2,y-13,4,14);g.fillRect(x-8,y-9,16,3);
      g.fillStyle='#80717b';g.beginPath();g.moveTo(x-24,y-24);g.lineTo(x,y-34);g.lineTo(x+24,y-24);g.lineTo(x+24,y-17);g.lineTo(x-24,y-17);g.fill();
    }
  }
  function paintScar(g,scar){
    const {x,y,size,kind}=scar,r=size*T*.55;
    g.save();g.translate(x,y);
    g.fillStyle='#211b2580';g.beginPath();g.ellipse(0,6,r+14,r*.45+8,0,0,7);g.fill();
    const metal=kind==='machine'||kind==='wagon';
    for(let k=0;k<14;k++){
      const a=k*2.39996,rr=(.25+(k%5)/6)*r,px=Math.cos(a)*rr,py=Math.sin(a)*rr*.55;
      g.fillStyle=k%3===0?'#b1a18a':metal?'#4e4246':'#656069';g.save();g.translate(px,py);g.rotate(a);g.fillRect(-7,-4,8+(k%4)*4,5+(k%3)*3);g.restore();
    }
    if(metal){g.strokeStyle='#312c36';g.lineWidth=6;for(const side of [-1,1]){g.beginPath();g.ellipse(side*r*.65,2,9,15,0,0,7);g.stroke();}g.strokeStyle='#91816a';g.lineWidth=4;g.beginPath();g.moveTo(-r*.5,-9);g.lineTo(r*.25,7);g.lineTo(r*.55,-13);g.stroke();}
    else{g.fillStyle='#8c8279';g.fillRect(-r*.6,-12,r*.35,18);g.fillRect(r*.32,-9,r*.3,12);}
    g.restore();
  }
  function paintScars(){
    if(!liveSiege())return;
    for(const scar of G.siege.scars||[])paintScar(tg,scar);
    miniTerr.getContext('2d').drawImage(terr,0,0,240,182);
  }
  function paintFortressRoad(){
    const s=G.siege;if(!s?.layout||(!s.layout.dx&&!s.layout.dy&&!s.layout.turn))return;
    const p=fortressApproach(150),g=tg;g.save();g.lineCap='round';g.lineJoin='round';g.beginPath();g.moveTo(118*T,64*T);g.lineTo(p.x,p.y);g.lineTo(s.gate.x,s.gate.y);
    g.strokeStyle='#4d454a80';g.lineWidth=46;g.stroke();g.strokeStyle='#88776590';g.lineWidth=32;g.stroke();g.restore();
    miniTerr.getContext('2d').drawImage(terr,0,0,240,182);
  }
  function recordScar(kind,obj){
    if(!liveSiege())return;
    const scars=G.siege.scars||=[],x=Math.round(obj.x),y=Math.round(obj.y);
    if(scars.length>=200||scars.some(s=>s.kind===kind&&s.x===x&&s.y===y))return;
    const scar={kind,x,y,size:obj.size||2};scars.push(scar);paintScar(tg,scar);
    const g=miniTerr.getContext('2d');g.save();g.scale(240/WPX,182/HPX);paintScar(g,scar);g.restore();
  }
  function paintCampaignTerrain(){
    const g=tg;
    const prop=(sheet,tag,x,y,scale)=>{
      const p=typeof sprReady!=='undefined'&&sprReady&&SPR[sheet],row=p?.tags?.indexOf(tag);
      if(!p||row<0||row==null)return false;
      const s=scale/p.P;g.drawImage(p.img,0,row*p.h,p.w,p.h,x-p.ax*s,y-p.ay*s,p.w*s,p.h*s);return true;
    };
    const road=(points,width=40)=>{
      g.lineJoin='round';g.lineCap='round';g.beginPath();points.forEach(([x,y],i)=>i?g.lineTo(x*T,y*T):g.moveTo(x*T,y*T));
      g.strokeStyle='rgba(47,44,49,.08)';g.lineWidth=width+18;g.stroke();
      g.strokeStyle='rgba(47,44,49,.14)';g.lineWidth=width+8;g.stroke();
      g.strokeStyle='rgba(106,95,83,.40)';g.lineWidth=width;g.stroke();
      g.strokeStyle='rgba(181,170,147,.12)';g.lineWidth=width*.48;g.stroke();
      for(let i=1;i<points.length;i++){
        const [ax,ay]=points[i-1],[bx,by]=points[i],len=Math.hypot(bx-ax,by-ay),nx=-(by-ay)/(len||1),ny=(bx-ax)/(len||1);
        for(let d=1;d<len;d+=1.6){const t=d/len,x=(ax+(bx-ax)*t)*T,y=(ay+(by-ay)*t)*T;
          g.fillStyle='rgba(52,48,47,.24)';g.fillRect(x+nx*12-3,y+ny*12-2,7,4);g.fillRect(x-nx*12-3,y-ny*12-2,7,4);
        }
        for(let d=.3;d<len;d+=.45){const t=d/len,offset=rand(-width*.4,width*.4),x=(ax+(bx-ax)*t)*T+nx*offset,y=(ay+(by-ay)*t)*T+ny*offset;
          g.fillStyle=d%1>.5?'rgba(190,181,164,.28)':'rgba(41,36,42,.25)';g.fillRect(x,y,rand(4,9),rand(3,6));
        }
      }
    };
    const grave=(x,y,s=1)=>{
      if(prop('props','g'+Math.abs(Math.floor(x+y)%3),x,y,s*1.5))return;
      g.fillStyle='#25252e55';g.beginPath();g.ellipse(x+5,y+6,16*s,6*s,0,0,7);g.fill();
      g.fillStyle='#575663';g.fillRect(x-5*s,y-15*s,10*s,19*s);g.beginPath();g.arc(x,y-15*s,5*s,Math.PI,0);g.fill();
      g.fillStyle='#dddde2';g.fillRect(x-5*s,y-16*s,10*s,3*s);g.strokeStyle='#98909a';g.lineWidth=s;
      g.beginPath();g.moveTo(x,y-11*s);g.lineTo(x,y-3*s);g.moveTo(x-3*s,y-8*s);g.lineTo(x+3*s,y-8*s);g.stroke();
    };
    const tree=(x,y,s=1)=>{
      const variation=Math.abs(Math.floor(x*3+y));
      if(prop(variation%3?'props_snow':'props',variation%3?(variation%5?'p'+variation%3:'d0'):'t'+variation%3,x,y,s*1.65))return;
      g.strokeStyle='#30303925';g.lineWidth=8*s;g.beginPath();g.moveTo(x,y);g.lineTo(x+25*s,y+13*s);g.stroke();
      g.strokeStyle='#48414a';g.lineWidth=4*s;g.beginPath();g.moveTo(x,y);g.lineTo(x-3*s,y-42*s);g.lineTo(x+3*s,y-65*s);g.moveTo(x-2*s,y-31*s);g.lineTo(x-19*s,y-47*s);g.lineTo(x-21*s,y-59*s);g.moveTo(x-1*s,y-43*s);g.lineTo(x+18*s,y-57*s);g.stroke();
      g.strokeStyle='#d1d3da';g.lineWidth=1.3*s;g.beginPath();g.moveTo(x-18*s,y-49*s);g.lineTo(x-3*s,y-34*s);g.moveTo(x+3*s,y-46*s);g.lineTo(x+17*s,y-58*s);g.stroke();
    };
    const ruin=(x,y,s=1)=>{
      g.fillStyle='#30303944';g.beginPath();g.ellipse(x,y+7,48*s,21*s,0,0,7);g.fill();
      g.fillStyle='#5f5b65';g.fillRect(x-40*s,y-30*s,15*s,40*s);g.fillRect(x+25*s,y-43*s,15*s,53*s);g.fillRect(x-27*s,y-12*s,55*s,14*s);
      g.fillStyle='#d0c9c0';g.fillRect(x-40*s,y-32*s,15*s,4*s);g.fillRect(x+25*s,y-45*s,15*s,4*s);
      for(let k=0;k<8;k++){g.fillStyle=k%2?'#aaa39c':'#57515d';g.fillRect(x+rand(-43,43)*s,y+rand(-4,24)*s,rand(5,12)*s,rand(3,7)*s);}
    };
    const wagon=(x,y,s=1)=>{
      g.save();g.translate(x,y);g.rotate(rand(-.4,.4));g.fillStyle='#27212d66';g.fillRect(-29*s,-8*s,63*s,33*s);
      g.strokeStyle='#4e4244';g.lineWidth=5*s;for(const dx of[-24,24]){g.beginPath();g.arc(dx*s,10*s,10*s,0,7);g.stroke();}
      g.fillStyle='#786457';g.fillRect(-31*s,-19*s,62*s,28*s);g.strokeStyle='#3b343b';g.lineWidth=2*s;
      for(let k=-24;k<30;k+=10){g.beginPath();g.moveTo(k*s,-19*s);g.lineTo(k*s,8*s);g.stroke();}
      g.strokeStyle='#c5b79d';g.lineWidth=3*s;g.beginPath();g.moveTo(-24*s,-20*s);g.lineTo(23*s,-20*s);g.stroke();g.restore();
    };
    g.save();
    paintRegions(g);
    road([[22,66],[34,66],[41,58],[62,59],[79,65],[100,65],[119,64],[124,64]],42);
    road([[34,66],[42,48],[50,44]]);road([[41,58],[46,76],[53,86]]);
    road([[62,59],[64,76],[53,86]]);road([[79,65],[86,47],[97,35]]);
    road([[100,65],[98,76],[105,95]]);road([[86,47],[105,47],[114,46]]);
    road([[98,76],[113,77],[122,70]],34);
    for(let i=0;i<26;i++){
      const x=rand(32,116)*T,y=rand(19,113)*T;
      if(LANDMARKS.some(l=>dist(x,y,l.tx*T,l.ty*T)<260)||WELL_SITES.some(([tx,ty])=>dist(x,y,(tx+1)*T,(ty+1)*T)<230))continue;
      for(let k=0;k<rand(9,18);k++)tree(x+rand(-130,130),y+rand(-110,110),rand(.7,1.4));
    }
    for(let i=0;i<18;i++){
      const x=rand(34,116)*T,y=rand(24,108)*T;
      if(WELL_SITES.some(([tx,ty])=>dist(x,y,(tx+1)*T,(ty+1)*T)<210)||LANDMARKS.some(l=>dist(x,y,l.tx*T,l.ty*T)<230))continue;
      if(i%3===0)ruin(x,y,rand(.7,1.2));else for(let k=0;k<8;k++)grave(x+(k%4)*26,y+Math.floor(k/4)*35,rand(.8,1.2));
    }
    for(const l of LANDMARKS){
      const x=l.tx*T,y=l.ty*T;
      g.fillStyle='#44404c30';g.beginPath();g.ellipse(x,y,170,110,0,0,7);g.fill();
      if(l.kind==='convoy'){wagon(x-80,y+10,1.4);wagon(x+75,y-25,1.15);ruin(x-5,y-80,.65);}
      else if(l.kind==='graveyard'){for(let k=0;k<24;k++)grave(x-95+(k%6)*34,y-80+Math.floor(k/6)*34,1.15);ruin(x,y-125,1.15);}
      else if(l.kind==='ruin'){ruin(x-90,y,1.5);ruin(x+85,y-35,1.6);ruin(x,y-110,1.1);}
      else{wagon(x-95,y,1.5);wagon(x+80,y+20,1.5);for(let k=0;k<4;k++){g.strokeStyle='#a49b87';g.lineWidth=5;g.beginPath();g.arc(x+k*15-25,y-60,35+k*4,Math.PI,Math.PI*1.8);g.stroke();}}
      g.font='bold 17px Georgia';g.textAlign='center';g.lineWidth=4;g.strokeStyle='#393642aa';g.strokeText(l.name,x,y+115);g.fillStyle='#d2c9b6';g.fillText(l.name,x,y+115);
    }
    for(const [tx,ty]of WELL_SITES){for(let k=0;k<5;k++)grave((tx+1)*T+Math.cos(k*1.26)*145,(ty+1)*T+Math.sin(k*1.26)*130,.85);}
    g.font='italic 18px Georgia';g.textAlign='center';g.strokeStyle='#28232c99';g.lineWidth=4;g.fillStyle='#c8bfad';
    for(const r of REGIONS){const x=r.x*T,y=(r.y+r.ry*.65)*T;g.strokeText(r.name,x,y);g.fillText(r.name,x,y);}
    g.restore();
  }
  old.renderTerrain=renderTerrain;
  function weatherTerrain(){
    const g=tg,tile=mkCanvas(96,96),p=tile.getContext('2d'),data=p.createImageData(96,96),rnd=wrng((G.mseed||0)^0x19d3);
    for(let k=0;k<data.data.length;k+=4){const tone=70+Math.floor(rnd()*120);data.data[k]=tone;data.data[k+1]=tone;data.data[k+2]=tone-5;data.data[k+3]=35+Math.floor(rnd()*40);}
    p.putImageData(data,0,0);g.save();g.globalCompositeOperation='saturation';g.globalAlpha=.48;g.fillStyle='#878787';g.fillRect(0,0,WPX,HPX);
    g.globalCompositeOperation='multiply';g.globalAlpha=.35;g.fillStyle='#a5a99c';g.fillRect(0,0,WPX,HPX);g.globalAlpha=.42;g.fillStyle=g.createPattern(tile,'repeat');g.fillRect(0,0,WPX,HPX);
    g.globalCompositeOperation='source-over';g.globalAlpha=.24;
    for(let k=0;k<2200;k++){const x=rnd()*WPX,y=rnd()*HPX;g.strokeStyle=k%3?'#252a29':'#b1aa94';g.lineWidth=k%4?.7:1.3;g.beginPath();g.moveTo(x,y);g.lineTo(x+4+rnd()*16,y-1-rnd()*5);g.stroke();}
    g.restore();
  }
  renderTerrain=function(){
    old.renderTerrain();
    if(ACT2&&G.campaignTerrain){withSeed((G.mseed||0)^0x51e9e,paintCampaignTerrain);weatherTerrain();miniTerr.getContext('2d').drawImage(terr,0,0,240,182);}
    paintFortressRoad();paintScars();
  };
  old.resetState=resetState;
  resetState=function() {old.resetState(); G.act=ACT2?2:1; G.siege=null; G.groups={}; G.a2carry=null;G.campaignTerrain=false;targetMode=null; routes.clear(); nextId=1;};
  old.startGame=startGame;
  startGame=function(tx,ty) {
    if(!ACT2)return old.startGame(tx,ty);
    const c=G.a2carry, h=makeHero((tx+1.5)*T,(ty+4)*T);
    G.base=placeBuilding('base',tx,ty,true); G.base.built=1; G.mode='play'; G.act=2; G.v5=1;
    G.runId=c?.runId||Date.now(); G.wave=30; G.maxWave=999; G.counting=false; G.nextIn=0; G.emitters=[]; G.plan=null; G.endless=false;
    if(c) {
      Object.assign(G,{res:c.res||{},souls:c.souls??0,goldF:c.goldF??0,soulF:c.soulF??0,unl:c.unl||{},kills:c.kills||0,raised:c.raised||0,revived:c.revived||0,maxRankEver:c.maxRankEver||MAJOR});
      G._mc={};
      Object.assign(h,jclean(c.hero)); h.cds={}; h.healClock=0;
      if(c.itemUid)itemUid=Math.max(itemUid,c.itemUid);
    } else {h.level=20; h.sp+=19; G.souls=180;}
    G.gold=c?(c.gold??0):3500;
    recalcHero(); h.hp=h.st.maxHp; h.mana=h.st.maxMana;
    const mi=clamp(c?.mission||0,0,MISSIONS.length-1);
    if(c&&mi===0)try{if(!localStorage.getItem(CARRY_KEY))localStorage.setItem(CARRY_KEY,JSON.stringify(c));}catch(e){}
    G.siege={version:VERSION,mission:mi,completed:c?.completed||[],rally:{x:h.x+100,y:h.y},think:2,reserve:80+mi*18,reinforce:12,sortie:35,lastAction:'Holding the stronghold',intel:[],breached:false,won:false,wellSeen:[],recycled:0,soulFraction:c?.soulFraction??0};
    G.siege.engineLevel=c?.engineLevel||0;G.siege.exchangeUses=c?.exchangeUses||0;
    const army=c?c.army.filter(a=>(a.rank||0)>=MAJOR||a.t==='rboss'):[{t:'warrior',rank:16},...Array.from({length:7},(_,i)=>({t:i%2?'warrior':'mage',rank:i<2?15:13})),{t:'rboss',rank:13,xp:0,maxHp:6000,dmg:100,armor:10,r:24,atkCd:1.8,speed:65,range:180,rangedSplash:60,srcType:'gravelord',bname:'Veteran Gravelord'}];
    army.forEach((a,k)=>{
      if(!MINIONS[a.t]||MINIONS[a.t].merc)return;
      const p=freePoint(h.x+60+(k%5)*30,h.y+50+Math.floor(k/5)*30)||{x:h.x,y:h.y+80};
      const u=spawnMinion(a.t,p.x,p.y,a.sl||1);
      if(a.maxHp){const {t,...props}=a;Object.assign(u,jclean(props));}
      else for(let r=0;r<(a.rank||0);r++){u.rank++;u.dmg*=1.08;u.maxHp*=1.05;applyOfficer(u);}
      u.hp=u.maxHp; u.order={type:'guard',x:u.x,y:u.y}; u.rise=0; if(general(u))initialiseGeneral(u);
      if(u.utype==='rboss'){u.abT=1.5;u.gT=4;}
    });
    makeBattlefield();initialiseMapLife(); G.a2carry=null; G.caps=[]; G.pitsTotal=0; G.deadPits=[]; G.pitsDone=false;
    const barracks=placeBuilding('barracks',tx-4,ty+1,true), workshop=placeBuilding('workshop',tx+5,ty+1,true);
    barracks.built=workshop.built=1; barracks.queue=[]; workshop.queue=[];
    buildShop(shopTier()); G.shopTier=shopTier(); setSel([h]); updateVision(); centerOn(G.base.x,G.base.y);
    $('ov').style.display='none'; if(TUT.on)tutStop(false);
    banner(`${mission().title}<small>${mi===0?'Defeat the Butcher. Clear his flag court and hold the standard for eight seconds.':'Secure soul wells. Break the fortress. Defeat '+mission().name+' and destroy the throne.'}</small>`,'#d8bd7a',6);
    // The Act I carry remains available as a recovery backup until the first victory.
    refreshUI(true);
    saveGame('auto',`Stronghold ${mi+1} · foothold`);
  };

  // Ground armies share immutable routes; each soldier only keeps its own cursor.
  for(const k of ['navRoute','navCursor','navGoal','navTopology','navTimer','navStill','navLOS','navLosClock','routeIssue','siegeCache','skip','stuckT','post_'])SKIPK.add(k);
  old.uMove=uMove;
  uMove=function(u,x,y,dt) {
    if(!liveSiege()||(u.kind!=='z'&&(u.wallLevel||rampAtTile(tileAt(u.x,u.y))||wallAtTile(tileAt(x,y)))))return old.uMove(u,x,y,dt);
    const p=point(x,y); x=p.x;y=p.y;
    if(dist(u.x,u.y,x,y)<5){u.vx=u.vy=0;u.routeIssue=null;return true;}
    u.navLosClock=(u.navLosClock||0)-dt;
    const changed=!u.navGoal||dist(u.navGoal.x,u.navGoal.y,x,y)>36||u.navTopology!==topology;
    if(changed||u.navLosClock<=0){u.navLOS=walkLOS(u.x,u.y,x,y);u.navLosClock=.35;}
    let gx=x,gy=y;
    if(!u.navLOS) {
      u.navTimer=(u.navTimer||0)-dt;
      if(changed||!u.navRoute||u.navTimer<=0) {
        const sx=Math.floor(u.x/(T*4)),sy=Math.floor(u.y/(T*4)),key=`${topology}:${sx},${sy}:${Math.floor(x/T)},${Math.floor(y/T)}`;
        let route=routes.get(key);
        if(!route&&pathBudget>0){pathBudget--;route=findPath(u.x,u.y,x,y);routes.set(key,route);if(routes.size>512)routes.delete(routes.keys().next().value);}
        if(!route){u.vx=u.vy=0;return false;}
        u.navRoute=route;u.navCursor=0;u.navGoal={x,y};u.navTopology=topology;u.navTimer=2.5;
      }
      while(u.navCursor<u.navRoute.length&&dist(u.x,u.y,u.navRoute[u.navCursor].x,u.navRoute[u.navCursor].y)<12)u.navCursor++;
      const next=u.navRoute[u.navCursor];
      if(!next){u.routeIssue={x:u.x,y:u.y,gx:x,gy:y};u.vx=u.vy=0;return false;}
      gx=next.x;gy=next.y;
    } else {u.navGoal={x,y};u.navTopology=topology;}
    const d=dist(u.x,u.y,gx,gy)||1,step=Math.min(d,u.speed*(u.spdT>0?1.25:1)*dt),ox=u.x,oy=u.y;
    u.face=Math.atan2(gy-u.y,gx-u.x);tryMove(u,(gx-u.x)/d*step,(gy-u.y)/d*step);
    u.vx=(u.x-ox)/dt;u.vy=(u.y-oy)/dt;u.anim+=dt*u.speed*.07;
    if(dist(ox,oy,u.x,u.y)<step*.1){u.navStill=(u.navStill||0)+dt;if(u.navStill>1){u.navTimer=0;u.routeIssue={x:u.x,y:u.y,gx:x,gy:y};}}
    else{u.navStill=0;u.routeIssue=null;}
    return false;
  };
  function approach(z,u,margin=22) {
    const l=z.tx*T-margin,r=(z.tx+z.size)*T+margin,t=z.ty*T-margin,b=(z.ty+z.size)*T+margin;
    const candidates=[{x:l,y:clamp(u.y,t,b)},{x:r,y:clamp(u.y,t,b)},{x:clamp(u.x,l,r),y:t},{x:clamp(u.x,l,r),y:b}];
    return candidates.sort((a,b)=>dist2(a.x,a.y,u.x,u.y)-dist2(b.x,b.y,u.x,u.y)).find(p=>!bAt[tileAt(p.x,p.y)])||candidates[0];
  }
  old.uAttack=uAttack;
  uAttack=function(u,z,dt) {
    if(liveSiege()&&z.siegeStructure) {
      const d=rectDist(u.x,u.y,z),range=effRange(u)+u.r;
      // Melee troops used to stop 21-25px from the wall (approach margin r+12, arrival slack 5px) while their reach is only
      // ~23px, so whole blocks of infantry stood against a wall and never swung. Close to well inside reach, and allow a
      // small tolerance so a unit pinned by the crowd still strikes.
      if(d>range+8){
        const p=approach(z,u,Math.max(u.r*.5,Math.min(u.r+12,range-14)));uMove(u,p.x,p.y,dt);
        // Boxed in by comrades at a crowded gate or wall face: shelve this segment so the unit works along to the next one.
        if(Math.hypot(u.vx||0,u.vy||0)<4&&u.order.type!=='attack'&&!u.host){
          u.stuckT=(u.stuckT||0)+dt;
          if(u.stuckT>1.2){u.stuckT=0;(u.skip||=new Map()).set(z,G.time+5);u.cur=null;u.acqT=0;}
        }else u.stuckT=0;
        return;
      }
      u.stuckT=0;
      const radius=z.r;z.r=Math.max(0,dist(u.x,u.y,z.x,z.y)-d+Math.max(0,d-range));
      try{return old.uAttack(u,z,dt);}finally{z.r=radius;}
    }
    if(liveSiege()&&!z.siegeStructure&&u.utype!=='hero'){
      // A target that cannot be walked to (behind a wall, no route) must not freeze the unit: shelve it and pick another.
      const reach=effRange(u)+u.r+z.r,far=dist(u.x,u.y,z.x,z.y)>reach+6;
      old.uAttack(u,z,dt);
      if(far&&Math.hypot(u.vx||0,u.vy||0)<4&&!u.host){
        u.stuckT=(u.stuckT||0)+dt;
        if(u.stuckT>1){
          // Shelve the target and everything standing around it: a whole group behind the same wall is just as unreachable.
          u.stuckT=0;const skip=(u.skip||=new Map());skip.set(z,G.time+6);
          hashQuery(zh,z.x,z.y,60,e=>{if(e.alive&&!e.siegeStructure&&dist(e.x,e.y,u.x,u.y)>effRange(u)+u.r+e.r+6)skip.set(e,G.time+4);});
          if(skip.size>16)for(const [k,t] of skip)if(t<G.time)skip.delete(k);
          u.cur=null;u.acqT=0;u.path=null;u.navRoute=null;u.navGoal=null;
        }
      }else u.stuckT=0;
      return;
    }
    return old.uAttack(u,z,dt);
  };
  // Targets shelved by uAttack above are skipped when acquiring, so the unit moves on to the next enemy in reach.
  old.acquire=acquire;
  acquire=function(u,r) {
    if(!liveSiege()||!u.skip||!u.skip.size)return old.acquire(u,r);
    const now=G.time;if(u.cur&&u.skip.get(u.cur)>now)u.cur=null;
    u.acqT-=1;if(u.cur&&u.cur.alive&&!u.cur.hidden&&dist(u.x,u.y,u.cur.x,u.cur.y)-u.cur.r<r&&u.acqT>0)return u.cur;
    u.acqT=8;const reach=effRange(u)+u.r+6;u.cur=nearestZ(u.x,u.y,r,z=>!(u.skip.get(z)>now)||dist(u.x,u.y,z.x,z.y)-z.r<reach);return u.cur;
  };
  old.issueOrder=issueOrder;
  issueOrder=function(list,type,x,y,target) {
    const aboard=list.filter(u=>u.host);for(const u of aboard)unload(u.host);
    old.issueOrder(list,type,x,y,target);
    for(const u of list){u.navRoute=null;u.navGoal=null;u.routeIssue=null;if(general(u)){
      initialiseGeneral(u);
      if(type==='attack')u.command={type:'assault',x:target.x,y:target.y,target};
      else if(type==='move'||type==='amove')u.command={type:type==='amove'?'assault':'defend',x,y};
      else if(type==='hold'||type==='stop'||type==='defend')u.command={type:'defend',x:u.x,y:u.y};
    }}
  };
  function commandGenerals(type,x,y) {
    const list=G.sel.filter(general); if(!list.length)return false;
    const p=freePoint(x,y)||point(x,y);
    for(const u of list){
      for(const v of [u,...squad(u)]){v.orderQueue=[];delete v.plannedAction;delete v.pendingPlannedOrder;if(v.order.type==='defend')v.order={type:'hold'};}
      initialiseGeneral(u);u.command={type,x:p.x,y:p.y};u.navGoal=null;u.commandClock=0;
    }
    notify(`${list.length} general${list.length>1?'s':''}: ${type}`);return true;
  }
  function generalTick(u,dt) {
    initialiseGeneral(u);u.cd-=dt;u.flash=Math.max(0,u.flash-dt);u.healClock=Math.max(0,u.healClock-dt);
    u.atkAnim=Math.max(0,(u.atkAnim||0)-dt);
    unitAbilities(u,dt);if(u.dead)return;
    u.generalMana=Math.min(100,u.generalMana+2*dt);u.raiseClock-=dt;u.commandClock-=dt;
    if(u.raiseClock<=0){
      u.raiseClock=.5+(u.siegeId%7)*.08;
      const soldiers=squad(u),mages=soldiers.filter(v=>v.utype==='mage').length;
      const type=mages<u.mageShare?'mage':'warrior',cost=type==='mage'?5:3,gold=type==='mage'?30:20;
      if(G.time>=(G.siege.raiseNext||0)&&soldiers.length<LIMITS.detachment&&troopCount()<LIMITS.army&&G.souls>=cost&&G.gold>=gold){
        const p=freePoint(u.x+Math.cos(u.face+Math.PI)*35,u.y+Math.sin(u.face+Math.PI)*35);
        if(p){const v=spawnRecruit(type,p.x,p.y,'general',u);if(v){G.souls-=cost;G.gold-=gold;u.raiseClock=12;G.siege.raiseNext=G.time+1.5;}}
      }
    }
    if(u.rank>=17&&u.healClock<=0){const wounded=squad(u).some(v=>v.hp<v.maxHp*.7);if(wounded||u.hp<u.maxHp*.6)heal(u,true);}
    const anchored=u.order.type==='defend';if(anchored)u.command={type:'defend',x:u.order.x,y:u.order.y};const o=u.command;
    if(u.commandClock<=0){
      u.commandClock=.45+Math.random()*.15;
      const enemies=[];hashQuery(zh,u.x,u.y,240,z=>{if(z.alive&&!z.hidden&&!z.siegeStructure)enemies.push(z);});
      const threat=enemies.sort((a,b)=>dist2(a.x,a.y,u.x,u.y)-dist2(b.x,b.y,u.x,u.y))[0];
      let destination=point(o.x,o.y);u.withdrawing=false;
      if(!anchored&&u.hp<u.maxHp*.3){destination=G.base?freePoint(G.base.x,G.base.y+140)||destination:destination;u.withdrawing=true;}
      else if(!anchored&&threat&&dist(u.x,u.y,threat.x,threat.y)<155){const d=dist(u.x,u.y,threat.x,threat.y)||1;destination=point(u.x+(u.x-threat.x)/d*150,u.y+(u.y-threat.y)/d*150);u.withdrawing=true;}
      else if(o.type==='siege'){
        const engines=units.filter(v=>!v.dead&&v.engine&&dist(v.x,v.y,o.x,o.y)<700);
        const engine=engines.sort((a,b)=>dist2(a.x,a.y,u.x,u.y)-dist2(b.x,b.y,u.x,u.y))[0];
        if(engine){const dx=engine.x-o.x,dy=engine.y-o.y,d=Math.hypot(dx,dy)||1;destination=point(engine.x+dx/d*85,engine.y+dy/d*85);}
        else destination=point(o.x,o.y);
      }
      else if(o.type==='assault'){
        const target=o.target?.alive?o.target:nearestSiegeTarget(o.x,o.y,600);
        if(target){const dx=u.x-target.x,dy=u.y-target.y,d=Math.hypot(dx,dy)||1;destination=freePoint(target.x+dx/d*(target.r+240),target.y+dy/d*(target.r+240))||destination;}
      }
      else if(o.type==='garrison'){
        const b=buildings.filter(b=>ownBuilding(b)&&!['pylon','harvester'].includes(b.type)&&dist(b.x,b.y,o.x,o.y)<220).sort((a,b)=>dist2(a.x,a.y,o.x,o.y)-dist2(b.x,b.y,o.x,o.y))[0];
        if(b){destination=b.type==='wall'?{x:b.x,y:b.y}:freePoint(b.x,b.y+b.size*T/2+24)||destination;u.garrison=b;}
      }
      u.commandDestination=destination;
      const soldiers=squad(u).filter(v=>!v.host);
      soldiers.forEach((v,k)=>{
        if(v.plannedAction&&(['move','amove','attack','regroup','garrison'].includes(v.order.type)||v.orderQueue?.length))return;
        if(anchored&&v.order.type==='defend')return;
        if(o.type==='assault'){
          const target=o.target?.alive?o.target:nearestSiegeTarget(o.x,o.y,650);
          if(target)v.order={type:'attack',target,prev:{type:'guard',x:o.x,y:o.y}};
          else v.order={type:'amove',x:o.x,y:o.y};
        }else if(o.type==='siege'){
          const a=k/Math.max(1,soldiers.length)*Math.PI*2,p=freePoint(destination.x+Math.cos(a)*100,destination.y+Math.sin(a)*100,k)||destination;
          v.order={type:'guard',x:p.x,y:p.y,leash:150};
        }else if(o.type==='garrison'&&u.garrison?.type==='wall'){
          const walls=buildings.filter(b=>b.alive&&b.type==='wall'&&dist(b.x,b.y,u.garrison.x,u.garrison.y)<180);
          const wall=walls[k%Math.max(1,walls.length)]||u.garrison;
          v.order={type:'garrison',x:wall.x,y:wall.y};
        }else{
          const angle=k/Math.max(1,soldiers.length)*Math.PI*2,p=freePoint(o.x+Math.cos(angle)*90,o.y+Math.sin(angle)*90,k);
          v.order={type:anchored?'defend':'guard',x:p?.x||o.x,y:p?.y||o.y,leash:180};
        }
      });
    }
    const p=u.commandDestination;
    if(p&&dist(u.x,u.y,p.x,p.y)>16)uMove(u,p.x,p.y,dt);else{u.vx=u.vy=0;}
    // A general only fights an immediate threat; its detachment leads the attack.
    const t=nearestZ(u.x,u.y,effRange(u)+u.r);if(t&&u.cd<=0)uAttack(u,t,dt);
  }
  function nearestSiegeTarget(x,y,r) {
    let best=null,score=Infinity;
    for(const z of zombies){if(!z.alive||z.hidden||!z.vis)continue;const d=dist(x,y,z.x,z.y);if(d>r)continue;const s=d+(z.siegeStructure?0:180);if(s<score){score=s;best=z;}}
    return best;
  }

  function loadPassengers(engine) {
    if(!engine?.engine||engine.dead)return 0;
    const d=ENGINE[engine.utype];engine.passengers ||= [];
    const available=units.filter(u=>!u.dead&&!u.host&&!u.engine&&u.utype===d.passenger&&!general(u)&&dist(u.x,u.y,engine.x,engine.y)<160);
    for(const u of available){if(engine.passengers.length>=d.capacity)break;u.host=engine;u.wallLevel=0;u.rise=0;u.routeIssue=null;u.navRoute=null;engine.passengers.push(u);}
    return engine.passengers.length;
  }
  function unload(engine) {
    if(!engine?.passengers)return;
    engine.passengers=engine.passengers.filter(u=>!u.dead);
    const remaining=[];
    engine.passengers.forEach((u,k)=>{
      const p=freePoint(engine.x+Math.cos(k*2.4)*70,engine.y+Math.sin(k*2.4)*70,k);
      if(!p){remaining.push(u);return;}
      delete u.host;u.x=p.x;u.y=p.y;u.order={type:'guard',x:p.x,y:p.y};u.navGoal=null;
    });engine.passengers=remaining;
  }
  function passengerTick(u,dt) {
    const host=u.host;if(host.dead){delete u.host;return;}
    const k=Math.max(0,host.passengers.indexOf(u)),tower=host.utype==='siegeTower';
    u.x=host.x+(k%2?1:-1)*(tower?17:30);u.y=host.y+(Math.floor(k/2)-1)*17;
    u.cd-=dt;u.flash=Math.max(0,u.flash-dt);u.face=host.face;
    u.atkAnim=Math.max(0,(u.atkAnim||0)-dt);
    unitAbilities(u,dt);if(u.dead)return;
    const range=tower?u.range:65,target=nearestZ(u.x,u.y,range+u.r);
    if(target&&u.cd<=0){
      const previous=u.range,first=projs.length;u.range=range;try{uAttack(u,target,dt);}finally{u.range=previous;}
      const seat=window.__game.engineArt?.crewPosition(host,k);
      if(seat)for(let i=first;i<projs.length;i++){const p=projs[i];p.x=seat.x;p.y=seat.y-22*(seat.scale||1);if(p.sx!=null)p.sx=p.x;if(p.sy!=null)p.sy=p.y;}
    }
  }
  function engineTick(u,dt) {
    u.cd-=dt;u.flash=Math.max(0,u.flash-dt);u.shotFlash=Math.max(0,(u.shotFlash||0)-dt);u.rise=0;
    const o=u.order;
    if(o.type==='defend'&&dist(u.x,u.y,o.x,o.y)>6){uMove(u,o.x,o.y,dt);return;}
    if(o.type==='move'||o.type==='amove'||o.type==='regroup'){
      if(uMove(u,o.x,o.y,dt))u.order={type:o.type==='regroup'?'hold':'guard',x:o.x,y:o.y};
      if(o.type==='move'||o.type==='regroup')return;
    }
    const target=o.type==='attack'&&o.target?.alive?o.target:nearestZ(u.x,u.y,u.range+u.r);
    if(!target)return;
    const d=target.siegeStructure?rectDist(u.x,u.y,target):dist(u.x,u.y,target.x,target.y)-target.r;
    if(d>u.range){if(o.type==='attack'){const p=target.siegeStructure?approach(target,u,100):target;uMove(u,p.x,p.y,dt);}return;}
    u.face=Math.atan2(target.y-u.y,target.x-u.x);
    if(u.cd<=0&&G.souls>=1){G.souls--;u.cd=u.atkCd*(u.ammunition?1.15:1);u.shotFlash=.18;const muzzle=window.__game.engineArt?.muzzle(u)||{x:u.x,y:u.y-25};projs.push({kind:'mbolt',x:muzzle.x,y:muzzle.y,target,spd:320,dmg:u.dmg*(1+(window.__game.soulCart?.baseBonus(u)||0))*(target.siegeStructure?2.5:1)*(u.ammunition==='focused'?1.3:u.ammunition==='explosive'?.8:1),src:'minion',by:u,splash:u.ammunition==='explosive'?75:0});sfx('catapult',u.x,u.y,.4);}
  }
  old.updateUnit=updateUnit;
  updateUnit=function(u,dt) {
    if(u.utype==='hero')u.healClock=Math.max(0,(u.healClock||0)-dt);
    if(!liveSiege()||u.dead)return old.updateUnit(u,dt);
    if(u.host)return passengerTick(u,dt);
    if(u.engine)return engineTick(u,dt);
    if(general(u))return generalTick(u,dt);
    if(u.order.type==='regroup'||u.order.type==='garrison'){
      const o=u.order;u.flash=Math.max(0,u.flash-dt);u.rise=Math.max(0,(u.rise||0)-dt);u.cd-=dt;
      if(uMove(u,o.x,o.y,dt))u.order={type:'hold'};return;
    }
    if(u.utype==='shade'){
      const o=u.order;u.flash=Math.max(0,u.flash-dt);u.rise=0;
      if(o.x!=null&&uMove(u,o.x,o.y,dt))u.order={type:'hold'};return;
    }
    if(u.utype==='boneEngineer'){
      u.repairClock=(u.repairClock||0)-dt;
      if(u.repairClock<=0&&G.gold>=3){
        u.repairClock=1;
        const target=[...units.filter(v=>!v.dead&&v.engine),...buildings.filter(ownBuilding)].find(v=>v.hp<v.maxHp&&dist(v.x,v.y,u.x,u.y)<135);
        if(target){G.gold-=3;target.hp=Math.min(target.maxHp,target.hp+20);}
      }
    }
    return old.updateUnit(u,dt);
  };
  old.spawnThrall=spawnThrall;
  spawnThrall=function(...args){
    if(liveSiege()&&(troopCount()>=LIMITS.army||(general(args[2]||{})&&squad(args[2]).length>=LIMITS.detachment)))return null;
    const u=old.spawnThrall(...args);
    if(u&&liveSiege()&&general(args[2]||{})){u.commander=args[2];u.source='general';u.unranked=true;delete u.rank;}
    return u;
  };
  old.summon=summon;
  summon=function(h,type,n,r){if(liveSiege()){n=Math.min(n,LIMITS.army-troopCount());if(n<=0){notify('Army supply is full.');return false;}}return old.summon(h,type,n,r);};
  old.armyOfDead=armyOfDead;
  armyOfDead=function(h,l){if(liveSiege()&&troopCount()+armyN(l)>LIMITS.army){notify('Make room in army supply before raising the temporary army.');return;}return old.armyOfDead(h,l);};
  old.tryMove=tryMove;
  tryMove=function(e,mx,my){if(e.host)return;return old.tryMove(e,mx,my);};
  old.unitAt=unitAt;
  unitAt=function(w){const aboard=units.filter(u=>!u.host);const all=units;try{units=aboard;return old.unitAt(w);}finally{units=all;}};
  old.killU=killU;
  killU=function(u) {
    if(!u.dead&&u.engine)recordScar('machine',u);
    if(u.engine){unload(u);for(const p of u.passengers||[])delete p.host;}
    if(u.host)u.host.passengers=u.host.passengers.filter(v=>v!==u);
    for(const v of squad(u)){v.commander=null;v.source='orphan';v.order={type:'guard',x:v.x,y:v.y};}
    old.killU(u);
  };

  function enemyThink() {
    const s=G.siege,m=mission();
    if(!s.engaged&&units.some(u=>!u.dead&&!u.host&&(dist(u.x,u.y,s.gate.x,s.gate.y)<400||dist(u.x,u.y,s.heart.x,s.heart.y)<500)))engageStronghold();
    // Knowledge comes from enemy observation, not the player's hidden positions.
    for(const b of buildings)if(b.alive&&zombies.some(z=>z.alive&&!z.siegeStructure&&dist(z.x,z.y,b.x,b.y)<400)){
      let entry=s.intel.find(i=>i.tx===b.tx&&i.ty===b.ty);if(!entry){entry={tx:b.tx,ty:b.ty,type:b.type,x:b.x,y:b.y};s.intel.push(entry);}entry.seen=G.time;
    }
    s.intel=s.intel.filter(i=>G.time-i.seen<100);
    if(!s.engaged)return;
    const visibleThreats=units.filter(u=>!u.dead&&!u.host&&zombies.some(z=>z.alive&&dist(z.x,z.y,u.x,u.y)<380));
    const machines=visibleThreats.filter(u=>u.engine);
    const pressure=visibleThreats.filter(u=>dist(u.x,u.y,s.gate.x,s.gate.y)<650).length;
    if(G.time>=(s.scoutNext||25)&&s.reserve>=2&&activeEnemies()<LIMITS.enemies-2){
      s.scoutNext=G.time+90;
      const post=zombies.find(z=>z.alive&&z.siegeStructure==='outpost');
      if(post)for(let k=0;k<2;k++){const z=guard('hound',post.x-60,post.y+k*30,post.x,post.y,'raid');if(z){z.raidTarget={x:27*T,y:66*T};s.reserve--;}}
    }
    if(s.sortie<=0&&s.reserve>=6&&activeEnemies()<LIMITS.enemies-6){
      let target=null,reason='';
      if(machines.length){target=machines[0];reason='Sortie: destroy the siege machines';}
      else{
        const wells=s.intel.filter(i=>i.type==='harvester').map(i=>({...i,guards:units.filter(u=>!u.dead&&dist(u.x,u.y,i.x,i.y)<230).length})).sort((a,b)=>a.guards-b.guards);
        if(wells.length&&(m.style==='raider'||wells[0].guards<6)){target=wells[0];reason='Raid: exposed soul harvester';}
        else if(s.intel.some(i=>i.type==='base')&&(m.style==='aggressive'||G.time>90)){target=s.intel.find(i=>i.type==='base');reason='Assault: the Necropolis has been located';}
        else if(pressure>0){target=visibleThreats.find(u=>dist(u.x,u.y,s.gate.x,s.gate.y)<650);reason='Sortie: drive back the besiegers';}
      }
      if(target){
        const profile=window.__game.officerTactics?.sortieProfile(s);const n=Math.round((m.style==='aggressive'?14:10)*(profile?.scale||1));
        for(let k=0;k<n&&s.reserve>0;k++){
          const p=fortressApproach(150,(k%6-2)*T),z=guard(profile&&k%4!==3?profile.type:m.style==='raider'?'hound':m.mix[k%m.mix.length],p.x,p.y,p.x,p.y,'raid');
          if(z){if(profile)window.__game.officerTactics.applyProfile(z,profile.key);z.raidTarget={x:target.x,y:target.y,tx:target.tx,ty:target.ty};s.reserve--;}
        }
        s.lastAction=reason;s.sortie=m.style==='aggressive'?28:45;notify(`${m.name}: ${reason.toLowerCase()}`);
      }else{s.lastAction='Holding reserves; no exposed target observed';s.sortie=8;}
    }
    if(m.style==='fortifier'&&s.battery?.alive){
      const damaged=zombies.filter(z=>z.alive&&z.siegeStructure&&z.hp<z.maxHp&&!visibleThreats.some(u=>dist(u.x,u.y,z.x,z.y)<300));
      for(const z of damaged.slice(0,3)){z.hp=Math.min(z.maxHp,z.hp+z.maxHp*.012);for(let y=z.ty;y<z.ty+z.size;y++)for(let x=z.tx;x<z.tx+z.size;x++)if(bAt[I(x,y)]?.siegeEnemy===z)bAt[I(x,y)].hp=z.hp;}
      if(damaged.length)s.lastAction='Repairing sheltered defences through the soul battery';
    }
    if(s.breached&&pressure>0)s.lastAction='Falling back to the inner defensive line';
  }
  // The walled enclosure of the stronghold, in world pixels (unrotated frame: tiles 122-148 x 50-80, moved with the layout).
  function fortRect() {
    const l=G.siege.layout||{},tr=(x,y)=>{let rx=x-135*T,ry=y-65*T;for(let i=0;i<(l.turn||0);i++)[rx,ry]=[-ry,rx];return{x:(135+(l.dx||0))*T+rx,y:(65+(l.dy||0))*T+ry};};
    const a=tr(122*T,50*T),b=tr(148*T,80*T);return{x0:Math.min(a.x,b.x),x1:Math.max(a.x,b.x),y0:Math.min(a.y,b.y),y1:Math.max(a.y,b.y)};
  }
  // Open standing room around the throne for fallback and reinforcement troops (the throne itself is solid, so a home
  // inside it left them jammed against the building with no route).
  function musterPoint(k) {
    const h=G.siege.heart,rad=h.size*T/2+60+(k%3)*26,a=1.2+k*2.39996;
    return freePoint(h.x+Math.cos(a)*rad,h.y+Math.sin(a)*rad,k)||{x:h.x,y:h.y+h.size*T/2+70};
  }
  function enemyMove(z,p,dt) {
    // Reuse the army path cache without giving the enemy player-only orders or abilities.
    const gate=G.siege.gate,speed=z.speed,spd=z.spd*(z.slowT>0?1-z.slow:1);
    // Defenders can open their own gate. Players still have to breach it.
    if(gate?.alive&&!z.encampmentId&&(z.siegeGeneral||z.fortressGuard)){
      const n=fortressApproach(gate.size*T/2+z.r+16),side=(q)=>(q.x-gate.x)*n.nx+(q.y-gate.y)*n.ny;
      if(z.gateTransit){
        const q=z.gateTransit,d=dist(z.x,z.y,q.x,q.y)||1,step=Math.min(d,spd*dt),x=z.x,y=z.y;
        const nx=z.x+(q.x-z.x)/d*step,ny=z.y+(q.y-z.y)/d*step,t=tileAt(nx+Math.sign(q.x-z.x)*z.r*.55,ny+Math.sign(q.y-z.y)*z.r*.55),block=t>=0?bAt[t]:null;
        if(block?.alive&&block.siegeEnemy!==gate){z.vx=z.vy=0;if(!block.siegeEnemy&&z.cd<=0){z.cd=1.5;hostileShot(z,block);}return;}
        z.x=nx;z.y=ny;z.face=Math.atan2(q.y-y,q.x-x);z.vx=(z.x-x)/dt;z.vy=(z.y-y)/dt;z.anim+=dt*spd*.07;
        if(d<=step+2)z.gateTransit=null;return;
      }
      const rect=fortRect(),inside=q=>q.x>rect.x0&&q.x<rect.x1&&q.y>rect.y0&&q.y<rect.y1;
      // Use the walled enclosure, not the gate's plane: a target outside the north or south wall is reached through the gate too.
      if(inside(z)!==inside(p)){
        const direction=inside(z)?-1:1,entry={x:gate.x+n.nx*(gate.size*T/2+z.r+16)*direction,y:gate.y+n.ny*(gate.size*T/2+z.r+16)*direction};
        if(dist(z.x,z.y,entry.x,entry.y)<22){z.gateTransit={x:gate.x-(entry.x-gate.x),y:gate.y-(entry.y-gate.y)};return;}
        p=entry;
      }
    }else z.gateTransit=null;
    z.speed=spd;try{uMove(z,p.x,p.y,dt);}finally{z.speed=speed;}
    if(z.task==='raid'&&z.routeIssue){const b=buildings.find(b=>b.alive&&rectDist(z.x,z.y,b)<z.r+25);if(b&&z.cd<=0){z.cd=z.def.cd||1.2;hostileShot(z,b);}}
  }
  function butcherTick(z,dt){
    const s=G.siege,f=s.standard||s.heart;
    z.cleaveClock=Math.max(0,(z.cleaveClock||0)-dt);z.chargeClock=Math.max(0,(z.chargeClock||0)-dt);
    if(z.cleaveWindup>0){
      z.cleaveWindup-=dt;z.vx=z.vy=0;
      if(z.cleaveWindup<=0){let hits=0;hashQuery(uh,z.x,z.y,160,u=>{if(hits>=8||u.dead||u.host||dist(u.x,u.y,z.x,z.y)>145+u.r)return;hostileShot(z,u);u.stagT=Math.max(u.stagT||0,.35);hits++;});ring(z.x,z.y,145,'#ed9278',.35,5);sfx('boom',z.x,z.y,.6);}return;
    }
    if(z.chargeLeft>0){
      const d=dist(z.x,z.y,z.chargePoint.x,z.chargePoint.y)||1,n=Math.max(1,Math.ceil(340*dt/9)),x=z.x,y=z.y;
      for(let k=0;k<n;k++)tryMove(z,(z.chargePoint.x-z.x)/d*340*dt/n,(z.chargePoint.y-z.y)/d*340*dt/n);
      z.face=Math.atan2(z.chargePoint.y-y,z.chargePoint.x-x);z.chargeLeft-=dt;
      if(d<45||dist(x,y,z.x,z.y)<1||z.chargeLeft<=0){z.chargeLeft=0;z.cleaveWindup=.55;z.cleaveClock=7;ring(z.x,z.y,145,'#ee8a69',.55,3);}return;
    }
    if(z.orderClock<=0){
      z.orderClock=.3;
      const candidates=units.filter(u=>!u.dead&&!u.host&&dist(u.x,u.y,f.x,f.y)<1050&&(dist(z.x,z.y,u.x,u.y)<550||u===s.alertTarget&&G.time<s.alertUntil));
      candidates.sort((a,b)=>(dist(z.x,z.y,a.x,a.y)-(a.engine?180:a.utype==='mage'?70:0))-(dist(z.x,z.y,b.x,b.y)-(b.engine?180:b.utype==='mage'?70:0)));
      z.siegeTarget=candidates[0]||null;
    }
    const t=z.siegeTarget;
    if(!t||t.dead||dist(t.x,t.y,f.x,f.y)>1100){z.siegeTarget=null;z.combatState='Guarding the standard';if(dist(z.x,z.y,f.x+70,f.y)>90)enemyMove(z,{x:f.x+70,y:f.y},dt);return;}
    const d=dist(z.x,z.y,t.x,t.y),reach=z.r+t.r+18;z.face=Math.atan2(t.y-z.y,t.x-z.x);
    if(d<145&&z.cleaveClock<=0){z.combatState='Cleave — move!';z.cleaveClock=7;z.cleaveWindup=.8;ring(z.x,z.y,145,'#ff967d',.8,4);ftext(z.x,z.y-75,'BUTCHER CLEAVE','#ffc4a0',true);return;}
    if(d>180&&d<430&&z.chargeClock<=0&&walkLOS(z.x,z.y,t.x,t.y)){
      z.combatState='Charging the siege line';z.chargeClock=10;z.chargePoint={x:t.x,y:t.y};z.chargeLeft=Math.min(.9,d/340);ring(t.x,t.y,65,'#ed9d72',.9,3);sfx('horn',z.x,z.y,.4);return;
    }
    if(d>reach){z.combatState=t.engine?'Hunting a siege machine':'Intercepting the attackers';enemyMove(z,t,dt);}
    else if(z.cd<=0){z.combatState='Fighting at the standard';z.cd=1.5;hostileShot(z,t);z.atkAnim=.25;}
  }
  function nearestReachableU(z,r) {
    if(!z.skip||!z.skip.size)return nearestU(z.x,z.y,r);
    let best=null,bd=1e18;
    const reach=z.def.ranged?z.def.ranged.range*T:z.r+8;
    hashQuery(uh,z.x,z.y,r+20,u=>{if(u.dead)return;const d=dist(z.x,z.y,u.x,u.y)-u.r;if(z.skip.get(u)>G.time&&d>reach)return;if(d<=r&&d<bd){bd=d;best=u;}});
    return best;
  }
  function hostileShot(z,target) {
    if(!target||target.dead||target.alive===false)return;
    if(target.wallLevel&&!z.def.ranged&&!z.siegeGeneral&&!z.siegeStructure)target=wallAtTile(tileAt(target.x,target.y))||target;
    hurtP(target,z.dmg);
    if(inView(z.x,z.y,100)||inView(target.x,target.y,100))zaps.push({t:.16,pts:[[z.x,z.y-25],[target.x,target.y-10]]});
  }
  old.updateZombie=updateZombie;
  updateZombie=function(z,dt) {
    if(!liveSiege())return old.updateZombie(z,dt);
    if(z.mad&&(z.siegeStructure||z.siegeGeneral||z.siegeWagon)){z.mad=0;z.hidden=false;}
    if(z.mad||(z.madAgg?.alive&&z.madAgg.mad&&G.time<z.madAggT&&dist(z.x,z.y,z.madAgg.x,z.madAgg.y)<220&&!z.def.ranged))return old.updateZombie(z,dt);
    if(!z.alive||G.siege.won)return;z.flash=Math.max(0,z.flash-dt);z.cd-=dt;z.rise=Math.max(0,(z.rise||0)-dt);
    if(z.rise>0)return;
    if(z.stunT>0){z.stunT-=dt;return;}
    if(z.slowT>0)z.slowT-=dt;
    if(z.siegeWagon){
      const c=G.siege.caravans?.find(c=>c.id===z.caravanId&&c.status==='travelling');if(!c)return;
      const p=c.route[z.caravanWaypoint];if(!p)return;
      if(dist(z.x,z.y,p[0],p[1])<42){z.caravanWaypoint++;return;}
      enemyMove(z,{x:p[0],y:p[1]},dt);return;
    }
    if(z.siegeStructure){
      if(z.weaponRange&&z.cd<=0){const t=nearestU(z.x,z.y,z.weaponRange);if(t){z.cd=z.weaponRate||2.6;hostileShot(z,t);}}
      return;
    }
    z.orderClock=(z.orderClock||0)-dt;
    if(z.butcher){butcherTick(z,dt);return;}
    if(z.orderClock<=0){z.orderClock=.3+Math.random()*.15;z.siegeTarget=nearestReachableU(z,z.siegeGeneral?360:z.encampmentId?360:z.post?(z.def.ranged?300:340):230);}
    if(z.siegeTarget?.dead)z.siegeTarget=null;
    if(z.siegeGeneral){
      const t=z.siegeTarget;
      if(t){const d=dist(z.x,z.y,t.x,t.y);if(d<190){const p=point(z.x+(z.x-t.x)/(d||1)*100,z.y+(z.y-t.y)/(d||1)*100);enemyMove(z,p,dt);}if(d<330&&z.cd<=0){z.cd=2;hostileShot(z,t);}}
      else if(dist(z.x,z.y,z.homeX,z.homeY)>40)enemyMove(z,{x:z.homeX,y:z.homeY},dt);
      return;
    }
    if(z.task==='escort'){
      const c=G.siege.caravans?.find(c=>c.id===z.caravanId&&c.status==='travelling'),w=c?.wagon;
      if(w?.alive){
        z.homeX=w.x;z.homeY=w.y;
        if(!z.siegeTarget||dist(z.siegeTarget.x,z.siegeTarget.y,w.x,w.y)>310){
          const p=point(w.x+(z.escortSlot%2?58:-58),w.y+(z.escortSlot<2?-48:48));
          if(dist(z.x,z.y,p.x,p.y)>32)enemyMove(z,p,dt);return;
        }
      }else{z.task='guard';z.caravanId=null;}
    }
    const t=z.siegeTarget;
    // Posted defenders stay near their post (the gate court sorties furthest) but always return fire at anything in weapon range.
    const leash=z.encampmentId?600:z.post==='gate'?560:z.post==='keep'?480:z.post?360:390;
    if(t&&(z.task==='raid'||dist(t.x,t.y,z.homeX,z.homeY)<leash||dist(z.x,z.y,t.x,t.y)<=(z.def.ranged?z.def.ranged.range*T:z.r+t.r+8))){
      const range=z.def.ranged?z.def.ranged.range*T:z.r+t.r+8;
      if(dist(z.x,z.y,t.x,t.y)<=range){z.stuckT=0;if(z.cd<=0){z.cd=z.def.cd||1.1;z.atkAnim=.25;hostileShot(z,t);}return;}
      enemyMove(z,t,dt);
      // No route to the target (walls, closed gate on the far side): shelve it for a few seconds instead of freezing in place.
      if(Math.hypot(z.vx||0,z.vy||0)<4&&!z.gateTransit){
        z.stuckT=(z.stuckT||0)+dt;
        if(z.stuckT>1){
          z.stuckT=0;const skip=(z.skip||=new Map());skip.set(t,G.time+6);
          hashQuery(uh,t.x,t.y,60,e=>{if(!e.dead&&dist(e.x,e.y,z.x,z.y)>(z.def.ranged?z.def.ranged.range*T:z.r+e.r+8))skip.set(e,G.time+4);});
          if(skip.size>16)for(const [k,e] of skip)if(e<G.time)skip.delete(k);
          z.siegeTarget=null;z.orderClock=0;
        }
      }else z.stuckT=0;
      return;
    }
    if(z.task==='raid'&&z.raidTarget){
      const rt=z.raidTarget,b=buildings.find(b=>b.alive&&dist(b.x,b.y,rt.x,rt.y)<70);
      if(b&&rectDist(z.x,z.y,b)<z.r+18){if(z.cd<=0){z.cd=1.2;hostileShot(z,b);}return;}
      if(dist(z.x,z.y,rt.x,rt.y)<70&&!b){z.task='guard';z.raidTarget=null;return;}
      const p=b?{x:b.x,y:b.y+b.size*T/2+z.r+6}:rt;enemyMove(z,p,dt);return;
    }
    if(z.task==='patrol'){
      const stops=[G.wells[0],G.wells[2],G.wells[3],G.wells[4]],p=stops[(z.patrolIndex||0)%stops.length];
      if(dist(z.x,z.y,p.x,p.y)<75)z.patrolIndex=((z.patrolIndex||0)+1)%stops.length;
      else enemyMove(z,p,dt);return;
    }
    if(dist(z.x,z.y,z.homeX,z.homeY)>60)enemyMove(z,{x:z.homeX,y:z.homeY},dt);
    else{z.vx=z.vy=0;}
  };
  old.hurtZ=hurtZ;
  hurtZ=function(z,amount,src,pierce,by) {
    if(liveSiege()&&amount>0&&(src==='hero'||src==='minion'||src==='tower')&&(z.siegeGeneral||z.fortressGuard||z.siegeStructure&&!z.encampmentId))engageStronghold();
    if(liveSiege()&&G.siege.mission===0&&(z.siegeGeneral||z.siegeStructure&&!z.encampmentId)){
      const attacker=by&&!by.dead?by:src==='hero'?G.hero:null;
      if(attacker){G.siege.alertTarget=attacker;G.siege.alertUntil=G.time+14;if(G.siege.general?.alive)G.siege.general.orderClock=0;}
    }
    if(liveSiege()&&z.siegeStructure&&!z.encampmentId&&!by?.engine)amount*=['crypt','battery'].includes(z.siegeStructure)?.65:.25;
    if(liveSiege()&&amount>0&&z.alive&&!z.encampmentId&&(z.siegeStructure||z.fortressGuard)&&G.time>=(G.siege.alertAt||0)){
      // The garrison answers whoever is hitting its walls: posts within ~17 tiles of the victim turn on the attacker.
      const attacker=by&&!by.dead&&by.utype?by:src==='hero'&&!G.hero.dead?G.hero:null;
      if(attacker){G.siege.alertAt=G.time+.6;for(const e of zombies)if(e.alive&&e.post&&e!==z&&(!e.siegeTarget||e.siegeTarget.dead)&&dist(e.x,e.y,z.x,z.y)<560&&!(e.skip&&e.skip.get(attacker)>G.time)){e.siegeTarget=attacker;e.orderClock=.8;}}
    }
    if(liveSiege()&&z.encampmentId&&z.alive){
      const camp=G.siege.encampments?.find(c=>c.id===z.encampmentId);
      if(camp){camp.alertUntil=G.time+12;const attacker=by&&!by.dead?by:src==='hero'?G.hero:null;
        if(attacker)for(const e of zombies)if(e.alive&&e.encampmentId===camp.id&&!e.siegeStructure){e.siegeTarget=attacker;e.orderClock=.8;}}
    }
    if(liveSiege()&&G.siege.battery?.alive){if(z.siegeStructure==='heart')amount*=.25;else if(z.siegeGeneral)amount*=.65;}
    if(liveSiege()&&z.siegeStructure&&(by?.commander||by)?.honours?.includes('Gatebreaker'))amount*=1.05;
    return old.hurtZ(z,amount,src,pierce,by);
  };
  old.killZ=killZ;
  killZ=function(z,src) {
    if(!liveSiege())return old.killZ(z,src);
    if(!z.alive)return;
    const s=G.siege;
    if(z.siegeWagon){finishCaravan(s.caravans.find(c=>c.id===z.caravanId),true);return;}
    if(z.siegeGeneral||z.siegeStructure){
      if(!z.alive)return;z.alive=false;G.kills++;
      const objectiveXP=z.encampmentId?(z.siegeStructure==='outpost'?400:60):z.siegeGeneral?2500:z.siegeStructure==='heart'?1800:z.siegeStructure==='wall'?450:900;
      for(const u of units)if(!u.dead&&!u.unranked&&!u.temp&&(u.rank||0)>=MAJOR&&dist(u.x,u.y,z.x,z.y)<800)giveMinionXP(u,objectiveXP);
      if(z.siegeStructure){recordScar('structure',z);clearOccupancy(z);G.gold+=z.siegeStructure==='wall'?15:100;
        if(z.siegeStructure==='gate'||z.siegeStructure==='wall'){
          if(!s.breached){
            s.breached=true;s.sortie=0;
            let mk=0;for(const e of zombies)if(e.alive&&e.fortressGuard&&e.task==='guard'&&e.post!=='tower'){const mp=musterPoint(mk++);e.homeX=mp.x;e.homeY=mp.y;}
            const count=Math.min(mission().style==='king'?18:8,s.reserve);
            for(let k=0;k<count;k++){const mp=musterPoint(k+20),z=fortifyGuard(guard(mission().mix[k%mission().mix.length],mp.x,mp.y,mp.x,mp.y));if(z){z.post='keep';s.reserve--;}}
            notify('A breach is open. The enemy is forming an inner defensive line.');
          }
          const credited=z.lastBy?.commander||z.lastBy;
          if(credited&&!credited.unranked){credited.gateBreaks=(credited.gateBreaks||0)+1;if(credited.gateBreaks>=3){credited.honours||=[];if(!credited.honours.includes('Gatebreaker'))credited.honours.push('Gatebreaker');}}
          if(mission().style==='fanatic')for(const e of zombies)if(e.alive&&!e.siegeStructure&&dist(e.x,e.y,s.heart.x,s.heart.y)<550)e.dmg*=1.025;
        }
      } else {
        G.gold+=600;G.souls+=30;giveXP(500);
        dropChest(z.x,z.y,6);
        if(s.mission===MISSIONS.length-1){const c=chests[chests.length-1];delete c.siegeLoot;pinLoot(c,'king');}
        notify(`${mission().name} defeated: equipment, gold and souls. Their binding cannot be claimed.`);
      }
      ring(z.x,z.y,z.r+25,'rgba(200,150,90,.8)',.8,4);burst(z.x,z.y,16,'rgba(170,150,120,1)',80,.7,3);
      if(s.mission!==0&&!s.general.alive&&!s.heart.alive)completeSiege();
      return;
    }
    if(z.defender&&mission().style==='resurrector'&&s.crypt?.alive&&s.recycled<30){s.recycled++;s.reserve++;}
    if(z.lastBy?.commander&&!z.lastBy.commander.dead)giveMinionXP(z.lastBy.commander,z.bounty*6);
    old.killZ(z,src);
  };
  old.updateWaves=updateWaves;
  updateWaves=function(dt){if(liveSiege())return;return old.updateWaves(dt);};
  old.startWave=startWave;
  startWave=function(){if(liveSiege())return;return old.startWave();};
  old.v5Tick=v5Tick;
  v5Tick=function(dt) {
    if(!liveSiege())return old.v5Tick(dt);
    const s=G.siege;if(s.won)return;
    harvTick(dt);encampmentTick(dt);caravanTick(dt);if(typeof v5SkillTick==='function')v5SkillTick(dt);
    standardTick(dt);if(s.won)return;skirmishTick(dt);
    for(const b of buildings)if(b.alive&&b.type==='harvester'&&b.built>=1){
      const w=G.wells[b.wi];if(w?.amt>0){s.soulFraction=(s.soulFraction||0)+w.soulRate*dt*powerEff();const n=Math.floor(s.soulFraction);if(n){G.souls+=n;s.soulFraction-=n;}}
    }
    s.think-=dt;if(s.engaged){s.sortie-=dt;s.reinforce-=dt;}
    s.autosaveClock=(s.autosaveClock||0)+dt;
    if(s.autosaveClock>=120){s.autosaveClock=0;saveGame('auto',`Stronghold ${s.mission+1} · campaign`);}
    if(s.think<=0){s.think=3.2;enemyThink();}
    if(s.engaged&&s.reinforce<=0){
      s.reinforce=mission().style==='resurrector'?10:14;
      if(s.crypt?.alive&&s.reserve>0&&activeEnemies()<LIMITS.enemies){for(let k=0;k<6&&s.reserve>0;k++){const mp=musterPoint(k+10),z=fortifyGuard(guard(mission().mix[k%mission().mix.length],s.crypt.x-100+k*25,s.crypt.y+70,mp.x,mp.y));if(z){z.post='keep';s.reserve--;}}}
    }
    uiClock-=dt;if(uiClock<=0){uiClock=.25;refreshUI();}
  };
  old.update=update;
  update=function(dt){pathBudget=8;return old.update(dt);};
  // Campaign defenders follow their own orders through the shared route cache.
  // The old "all roads lead to the Necropolis" field is only for Act I/legacy waves.
  old.computeFlow=computeFlow;
  computeFlow=function(){
    if(liveSiege()){G.flowDirty=false;FJ563=null;return;}
    return old.computeFlow();
  };
  old.flowTick=flowTick563;
  flowTick563=function(){
    if(liveSiege()){G.flowDirty=false;FJ563=null;return;}
    return old.flowTick();
  };
  old.placeBuilding=placeBuilding;
  placeBuilding=function(...args){const b=old.placeBuilding(...args);invalidateRoutes();return b;};
  old.destroyBuilding=destroyBuilding;
  destroyBuilding=function(b){if(b.alive)recordScar('structure',b);old.destroyBuilding(b);invalidateRoutes();};

  function completeSiege() {
    const s=G.siege;if(s.won||G.mode!=='play'||!G.base?.alive)return;
    if(s.mission===0&&!s.standard?.captured)return;
    s.won=true;G.won=true;G.victoryShown=true;G.paused=true;
    if(!s.completed.includes(s.mission))s.completed.push(s.mission);
    if(s.mission===0&&saveGame('auto','First stronghold secured'))try{localStorage.removeItem(CARRY_KEY);}catch(e){}
    showOverlay('win');
  }
  function nextStronghold() {
    if(!liveSiege()||!G.siege.won||G.siege.mission>=MISSIONS.length-1)return false;
    const c=act2Carry();
    // The same save/transfer format is used for map transitions and Act I's ending.
    newGame(false,(G.mseed+104729)|0);G.a2carry=c;chooseDoctrine(c.doc);$('ov').style.display='none';centerOn(21*T,66*T);
    notify('Choose a Necropolis site in the western foothold. Your surviving veterans march with you.');return true;
  }

  // Purpose-built, small canvas art: the large concept images are never loaded into the battle.
  function drawBone(x,y,r=3){ctx.fillStyle='#d9ccb0';ctx.beginPath();ctx.arc(x,y,r,0,7);ctx.fill();ctx.fillStyle='#352a38';ctx.fillRect(x-r*.55,y-r*.15,r*.35,r*.4);ctx.fillRect(x+r*.2,y-r*.15,r*.35,r*.4);}
  function crystal(x,y,size=8,col='#b38dff'){
    ctx.fillStyle=col;ctx.beginPath();ctx.moveTo(x,y-size);ctx.lineTo(x+size*.6,y);ctx.lineTo(x,y+size*.5);ctx.lineTo(x-size*.6,y);ctx.closePath();ctx.fill();
    ctx.fillStyle='#e3d2ff';ctx.beginPath();ctx.moveTo(x,y-size);ctx.lineTo(x,y+size*.5);ctx.lineTo(x-size*.6,y);ctx.closePath();ctx.fill();
  }
  function buildingArt(kind,x,y,size,enemy=false) {
    const w=size*T*.8,h=kind==='heart'?100:kind==='tower'?85:kind==='outpost'?72:kind==='wall'||kind==='palisade'?32:58;
    ctx.save();ctx.translate(x,y);ctx.fillStyle='#0006';ctx.beginPath();ctx.ellipse(0,7,w*.65,14,0,0,7);ctx.fill();
    ctx.fillStyle='#25212c';ctx.strokeStyle='#84765c';ctx.lineWidth=2;ctx.fillRect(-w/2,-h,w,h+7);ctx.strokeRect(-w/2,-h,w,h+7);
    ctx.fillStyle='#403644';ctx.fillRect(0,-h,w/2,h+7);
    ctx.strokeStyle='#c9ba98';ctx.lineWidth=4;
    for(let i=0;i<4;i++){const xx=-w/2+5+i*(w-10)/3;ctx.beginPath();ctx.moveTo(xx,5);ctx.quadraticCurveTo(xx-8,-h*.6,xx,-h-7);ctx.stroke();drawBone(xx,-h-6,4);}
    if(kind==='wall'||kind==='palisade'){ctx.fillStyle='#c0b092';for(let xx=-w/2;xx<w/2;xx+=13)ctx.fillRect(xx,-h-8,8,10);}
    else if(kind==='outpost'){
      ctx.fillStyle='#100d15';ctx.fillRect(-w*.32,-38,w*.64,44);
      ctx.strokeStyle='#c0b092';ctx.lineWidth=4;
      for(const side of [-1,1]){ctx.beginPath();ctx.moveTo(side*w*.4,7);ctx.lineTo(side*w*.4,-h-6);ctx.stroke();drawBone(side*w*.4,-h-6,5);}
      ctx.fillStyle='#80715c';ctx.fillRect(-w*.52,-h,w*1.04,9);drawBone(0,-h-10,9);
      ctx.strokeStyle='#b7a283';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(w*.35,-h);ctx.lineTo(w*.35,-h-37);ctx.stroke();
      ctx.fillStyle='#8e343e';ctx.beginPath();ctx.moveTo(w*.35,-h-37);ctx.lineTo(w*.35+24,-h-31);ctx.lineTo(w*.35+16,-h-17);ctx.lineTo(w*.35,-h-20);ctx.fill();
    }
    else if(kind==='gate'){ctx.fillStyle='#100c15';ctx.fillRect(-w*.25,-h*.8,w*.5,h*.8+6);ctx.strokeStyle='#a4916e';ctx.lineWidth=3;for(let xx=-w*.22;xx<=w*.22;xx+=9){ctx.beginPath();ctx.moveTo(xx,-h*.78);ctx.lineTo(xx,5);ctx.stroke();}}
    else if(kind==='crypt'||kind==='barracks'){ctx.fillStyle='#0d0a12';ctx.beginPath();ctx.arc(0,-10,18,Math.PI,0);ctx.lineTo(18,6);ctx.lineTo(-18,6);ctx.closePath();ctx.fill();drawBone(0,-h+15,10);ctx.fillStyle=enemy?'#ff805e':'#9fe36d';ctx.fillRect(-8,-18,16,3);}
    else if(kind==='workshop'){ctx.strokeStyle='#b4a68d';ctx.lineWidth=5;ctx.beginPath();ctx.moveTo(-20,-8);ctx.lineTo(0,-43);ctx.lineTo(20,-8);ctx.stroke();crystal(0,-h+8,10);}
    else {crystal(0,-h-4,kind==='heart'?20:12,enemy?'#ff8976':'#bb98ff');drawBone(0,-h*.48,kind==='heart'?15:10);}
    ctx.restore();
  }
  const rawBuildingArt=buildingArt,buildingSprites=new Map();
  buildingArt=function(kind,x,y,size,enemy=false){
    const key=`${kind}:${size}:${enemy}`;let sprite=buildingSprites.get(key);
    if(!sprite){
      const w=Math.ceil(size*T*1.5+12),c=mkCanvas(w,170),previous=ctx;
      try{ctx=c.getContext('2d');rawBuildingArt(kind,w/2,135,size,enemy);}finally{ctx=previous;}
      sprite={c,w};buildingSprites.set(key,sprite);
    }
    ctx.drawImage(sprite.c,x-sprite.w/2,y-135);
  };
  function drawEngine(u,t) {
    const tower=u.utype==='siegeTower',x=u.x,y=u.y,w=tower?56:78,h=tower?82:35;
    ctx.save();ctx.translate(x,y);ctx.fillStyle='#0007';ctx.beginPath();ctx.ellipse(0,12,w*.65,15,0,0,7);ctx.fill();
    ctx.fillStyle='#27212b';ctx.strokeStyle='#b5a388';ctx.lineWidth=2;ctx.fillRect(-w/2,-h,w,h+8);ctx.strokeRect(-w/2,-h,w,h+8);
    ctx.fillStyle='#564641';for(const side of[-1,1]){ctx.fillRect(side*w/2-8,-4,16,18);for(let k=0;k<3;k++)ctx.fillRect(side*w/2-7+k*5,-2,2,14);}
    ctx.strokeStyle='#d1c2a1';ctx.lineWidth=4;for(const side of[-1,1]){ctx.beginPath();ctx.moveTo(side*(w/2-4),8);ctx.lineTo(side*(w/2-4),-h-3);ctx.stroke();drawBone(side*(w/2-4),-h-4,5);}
    if(tower){ctx.strokeStyle='#c3b391';ctx.lineWidth=3;for(const yy of[-35,-67]){ctx.beginPath();ctx.moveTo(-w/2,yy);ctx.lineTo(w/2,yy);ctx.stroke();}}
    else{ctx.fillStyle='#766957';ctx.beginPath();ctx.moveTo(-25,-5);ctx.lineTo(-15,-40);ctx.lineTo(15,-40);ctx.lineTo(25,-5);ctx.fill();}
    crystal(0,-h-9,10);
    ctx.save();ctx.translate(0,tower?-17:-25);ctx.rotate(u.face||0);ctx.fillStyle='#8e7c65';ctx.fillRect(0,-6,38,12);ctx.fillStyle='#c99aff';ctx.fillRect(26,-4,13,8);ctx.restore();
    (u.passengers||[]).filter(p=>!p.dead).forEach((p,k)=>{
      const px=(k%2?1:-1)*(tower?16:35),py=tower?-43-Math.floor(k/2)*14:-8-Math.floor(k/2)*9;
      drawBone(px,py,4);ctx.strokeStyle='#cbbd9e';ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(px,py+4);ctx.lineTo(px,py+12);ctx.moveTo(px,py+7);ctx.lineTo(px+(px>0?12:-12),py+(tower?-5:2));ctx.stroke();
      if(tower)crystal(px+(px>0?12:-12),py-5,3);
    });
    if(u.selected){ctx.strokeStyle='#a9e87e';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,13,w*.67,18,0,0,7);ctx.stroke();}
    ctx.restore();
  }
  old.drawBuilding=drawBuilding;
  function drawStandard(t){
    const f=G.siege?.standard;if(!liveSiege()||!f||!explored[tileAt(f.x,f.y)])return;
    const x=f.x,y=f.y,col=f.captured?'#a8d391':'#c9aa72';
    ctx.save();ctx.translate(x,y);ctx.fillStyle='#07060b99';ctx.beginPath();ctx.ellipse(0,10,57,20,0,0,7);ctx.fill();
    for(let k=0;k<3;k++){ctx.fillStyle=['#39323d','#56484c','#786451'][k];ctx.fillRect(-37+k*7,5-k*8,74-k*14,9);}
    ctx.strokeStyle='#b5a384';ctx.lineWidth=6;ctx.beginPath();ctx.moveTo(0,-12);ctx.lineTo(0,-134);ctx.stroke();
    ctx.strokeStyle='#65515b';ctx.lineWidth=2;for(let k=0;k<9;k++){ctx.beginPath();ctx.moveTo(-4,-22-k*11);ctx.lineTo(4,-27-k*11);ctx.stroke();}
    drawBone(0,-139,9);ctx.strokeStyle='#a08c6d';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(-8,-119);ctx.lineTo(79,-119);ctx.stroke();
    const sway=Math.sin(t*2.5)*5;ctx.fillStyle=f.captured?'#304b3d':'#6d2539';ctx.strokeStyle=col;ctx.lineWidth=2;ctx.beginPath();ctx.moveTo(6,-117);ctx.lineTo(77,-117+sway);ctx.lineTo(73,-59+sway);ctx.lineTo(61,-67);ctx.lineTo(49,-52+sway);ctx.lineTo(37,-63);ctx.lineTo(9,-68);ctx.closePath();ctx.fill();ctx.stroke();
    ctx.strokeStyle='#c6b397';ctx.lineWidth=4;ctx.beginPath();ctx.moveTo(23,-102);ctx.lineTo(60,-73);ctx.moveTo(61,-103);ctx.lineTo(24,-74);ctx.stroke();drawBone(42,-91,12);
    ctx.fillStyle='#ece0bf';ctx.fillRect(37,-83,10,8);for(const xx of[-24,24])drawBone(xx,-10,6);
    ctx.font='bold 11px Georgia';ctx.textAlign='center';ctx.fillStyle=col;ctx.fillText(f.captured?'STANDARD SECURED':'BUTCHER’S STANDARD',0,-158);
    if(f.progress>0){bar(0,-149,90,f.progress/f.required,'#c7cf8e',5);ctx.fillText(`${f.progress.toFixed(1)} / ${f.required}s`,0,33);}
    if(units.some(u=>!u.dead&&!u.host&&dist(u.x,u.y,x,y)<350)){ctx.setLineDash([7,10]);ctx.strokeStyle=col+'88';ctx.lineWidth=2;ctx.beginPath();ctx.ellipse(0,0,125,125,0,0,7);ctx.stroke();ctx.setLineDash([]);}
    ctx.restore();
  }
  const beforeStandardOverlay=v5DrawWorldOverlay;
  v5DrawWorldOverlay=function(t){beforeStandardOverlay(t);drawStandard(t);};
  old.drawMiniStandard=drawMini;
  drawMini=function(t){old.drawMiniStandard(t);const f=G.siege?.standard;if(!liveSiege()||!f)return;const x=f.x/WPX*240,y=f.y/HPX*182;mg.strokeStyle=f.captured?'#a8d391':'#efd291';mg.lineWidth=2;mg.beginPath();mg.moveTo(x-3,y+5);mg.lineTo(x-3,y-6);mg.lineTo(x+5,y-4);mg.lineTo(x-3,y-1);mg.stroke();};
  drawBuilding=function(b,t){if(b.type==='barracks'||b.type==='workshop'){buildingArt(b.type,b.x,b.y,b.size);return;}return old.drawBuilding(b,t);};
  old.drawMinion=drawMinion;
  drawMinion=function(u,t){
    if(u.host)return;if(u.engine)return drawEngine(u,t);
    if(u.utype==='shade'){ctx.save();ctx.globalAlpha=.6;ctx.fillStyle='#ad91dd';ctx.beginPath();ctx.moveTo(u.x,u.y-20);ctx.quadraticCurveTo(u.x+16,u.y,u.x+8,u.y+8);ctx.lineTo(u.x,u.y+3);ctx.lineTo(u.x-8,u.y+8);ctx.quadraticCurveTo(u.x-16,u.y,u.x,u.y-20);ctx.fill();drawBone(u.x,u.y-11,4);ctx.restore();return;}
    return old.drawMinion(u,t);
  };
  // The gameplay fields for spells are separate from these cosmetic collections.
  // Keep rank insignia and telegraphed danger; bound redundant glows, debris and numbers.
  old.gfxApply=gfxApply563;
  gfxApply563=function(){
    old.gfxApply();if(!ACT2)return;
    const high=GFX563.tier==='high',low=GFX563.tier==='low';
    GFX563.partCap=high?300:low?100:180;GFX563.fxCap=high?160:low?50:90;
    GFX563.txtCap=high?60:low?20:35;GFX563.corpseCap=high?160:80;
  };
  gfxApply563();
  let glowBudget=60;
  old.drawGlow=drawGlow;
  drawGlow=function(...args){if(liveSiege()&&glowBudget--<=0)return;return old.drawGlow(...args);};
  old.ftext=ftext;
  ftext=function(x,y,text,...args){
    if(liveSiege()&&/^\d+(?:\.\d+)?$/.test(String(text))){
      const selected=G.selE||G.sel[0];
      if(!selected||dist(x,y,selected.x,selected.y)>90)return;
    }
    return old.ftext(x,y,text,...args);
  };
  old.drawFx54=drawFx54;
  drawFx54=function(t){
    if(liveSiege()){
      for(let i=FX54.length-1;i>=0;i--)if(!inView(FX54[i].x,FX54[i].y,180))FX54.splice(i,1);
      if(FX54.length>GFX563.fxCap)FX54.splice(0,FX54.length-GFX563.fxCap);
    }
    return old.drawFx54(t);
  };
  old.render=render;
  render=function(){
    glowBudget=GFX563.tier==='high'?90:GFX563.tier==='low'?30:55;
    if(liveSiege()){
      if(rings.length>48)rings.splice(0,rings.length-48);
      if(zaps.length>24)zaps.splice(0,zaps.length-24);
    }
    return old.render();
  };
  old.drawZombie=drawZombie;
  const wagonSprites=new Map();
  function drawSupplyWagon(z){
    const direction=((Math.round((z.face||0)/(Math.PI/4))%8)+8)%8;
    let sprite=wagonSprites.get(direction);
    if(!sprite){
      sprite=mkCanvas(128,112);const g=sprite.getContext('2d');g.translate(64,70);
      g.fillStyle='#15131d66';g.beginPath();g.ellipse(0,8,45,20,0,0,7);g.fill();
      g.save();g.scale(1,.7);g.rotate(direction*Math.PI/4);
      g.strokeStyle='#a99778';g.lineWidth=4;g.beginPath();g.moveTo(28,-12);g.lineTo(51,-12);g.moveTo(28,12);g.lineTo(51,12);g.stroke();
      for(const side of [-1,1])for(const x of [-24,24]){g.fillStyle='#282430';g.fillRect(x-7,side*24-7,14,14);g.strokeStyle='#a08e73';g.lineWidth=2;g.strokeRect(x-7,side*24-7,14,14);}
      g.fillStyle='#55434b';g.fillRect(-33,-23,66,46);g.strokeStyle='#b2a186';g.lineWidth=3;g.strokeRect(-33,-23,66,46);
      for(let k=0;k<6;k++){g.strokeStyle=k%2?'#c1b398':'#93816e';g.lineWidth=4;g.beginPath();g.moveTo(-25+k*9,-17);g.lineTo(-22+k*9,17);g.stroke();}
      g.fillStyle='#35303b';g.fillRect(-16,-15,30,30);g.strokeStyle='#c0b39e';g.lineWidth=4;g.beginPath();g.moveTo(-12,-9);g.lineTo(10,9);g.moveTo(-12,9);g.lineTo(10,-9);g.stroke();
      g.fillStyle='#b5a78c';g.beginPath();g.arc(-1,-2,9,0,7);g.fill();g.fillStyle='#332a3c';g.fillRect(-7,-4,4,4);g.fillRect(2,-4,4,4);
      g.restore();g.strokeStyle='#b7a17c';g.lineWidth=3;g.beginPath();g.moveTo(-22,-10);g.lineTo(-22,-50);g.stroke();
      g.fillStyle='#783749';g.beginPath();g.moveTo(-21,-51);g.lineTo(5,-45);g.lineTo(-2,-30);g.lineTo(-21,-35);g.fill();
      g.fillStyle='#c294ed';g.beginPath();g.arc(23,-19,5,0,7);g.fill();wagonSprites.set(direction,sprite);
    }
    ctx.drawImage(sprite,z.x-64,z.y-70);
    if(z.flash>0){ctx.fillStyle='#ffffff44';ctx.beginPath();ctx.ellipse(z.x,z.y-8,31,18,0,0,7);ctx.fill();}
  }
  old.zTop=zTop;
  zTop=function(z){return z.siegeWagon?55:old.zTop(z);};
  drawZombie=function(z,t){
    if(z.siegeWagon){drawSupplyWagon(z);return;}
    if(z.siegeStructure){buildingArt(z.siegeStructure,z.x,z.y,z.size,true);if(z.hp<z.maxHp)bar(z.x,z.y-z.size*T*.8,55,z.hp/z.maxHp,'#d46d60',4);return;}
    if(z.siegeGeneral){
      const proxy={...z,type:mission().unit,def:{...z.def,name:z.name},boss:true};old.drawZombie(proxy,t);
      bar(z.x,z.y-70,75,z.hp/z.maxHp,'#e46a5a',5);ctx.fillStyle='#ffcf9a';ctx.font='bold 12px sans-serif';ctx.textAlign='center';ctx.fillText(z.name,z.x,z.y-78);return;
    }return old.drawZombie(z,t);
  };
  old.zombieAt=zombieAt;
  zombieAt=function(w){if(liveSiege())for(const z of zombies)if(z.alive&&z.siegeStructure&&z.vis&&!z.hidden&&Math.abs(w.x-z.x)<z.size*T/2&&w.y>z.y-z.size*T&&w.y<z.y+z.size*T/2)return z;return old.zombieAt(w);};
  old.updateVision=updateVision;
  updateVision=function(){
    if(!liveSiege())return old.updateVision();
    VIS.fill(0);
    const circles=new Map(),shrouds=zombies.filter(z=>z.alive&&z.type==='shroud'&&!z.hidden);
    const add=(x,y,r)=>{
      if(shrouds.some(z=>dist(z.x,z.y,x,y)<260+r*.3))r*=.7;
      const bx=Math.floor(x/128),by=Math.floor(y/128),key=bx+','+by;
      const prev=circles.get(key);if(!prev||prev.r<r)circles.set(key,{x:bx*128+64,y:by*128+64,r});
    };
    for(const u of units)if(!u.dead&&!u.host){const r=u.utype==='hero'?SIGHT.hero:u.utype==='shade'?SIGHT.scout:u.engine?SIGHT.machine:general(u)?SIGHT.general:u.utype==='rboss'?SIGHT.boss:SIGHT.army;add(u.x,u.y,r);}
    for(const b of buildings)if(b.alive){const r=b.type==='base'?SIGHT.base:b.type==='harvester'?SIGHT.harvester:b.type==='wall'?160:b.type==='pylon'?240:SIGHT.building;add(b.x,b.y,r);}
    for(const c of circles.values())reveal(c.x,c.y,c.r+91);
    for(const z of zombies)z.vis=z.alive&&visAt(z.x,z.y);
    const known=G.siege.knownStructures ||= {};
    const present=new Set();
    for(const z of zombies)if(z.alive&&z.siegeStructure){
      const key=z.tx+','+z.ty;present.add(key);
      if(z.vis)known[key]={kind:z.siegeStructure,tx:z.tx,ty:z.ty,x:z.x,y:z.y,size:z.size};
    }
    for(const [key,z]of Object.entries(known))if(visAt(z.x,z.y)&&!present.has(key))delete known[key];
    revealLairs();G.fogDirty=true;
  };
  old.drawDecals52=drawDecals52;
  drawDecals52=function(t){
    old.drawDecals52(t);
    if(!liveSiege())return;
    ctx.save();ctx.globalAlpha=.55;
    for(const z of Object.values(G.siege.knownStructures||{}))if(!visAt(z.x,z.y)&&inView(z.x,z.y,160))buildingArt(z.kind,z.x,z.y,z.size,true);
    ctx.restore();
  };
  old.redrawFog=redrawFog;
  old.drawShopRings=drawShopRings;
  drawShopRings=function(t){
    old.drawShopRings(t);if(!liveSiege())return;
    const mouse=screenToWorld(input.mx,input.my);
    ctx.save();ctx.font='bold 12px Georgia';ctx.textAlign='center';
    for(const c of G.siege.encampments||[])if(!c.cleared&&visAt(c.x,c.y)&&(G.build==='harvester'||dist(mouse.x,mouse.y,c.x,c.y)<100)){
      const guards=c.pending.length+zombies.filter(z=>z.alive&&z.encampmentId===c.id&&!z.siegeStructure).length;
      ctx.fillStyle='#18121fe6';ctx.fillRect(c.x-125,c.y+65,250,49);ctx.fillStyle='#e9be91';
      ctx.fillText(`Tier ${c.tier} · ${guards} guards + ${c.reserve} reserves`,c.x,c.y+80);
      ctx.fillText(window.__game?.officerTactics?.aspects[c.tacticsProfile]?.name||'Mixed force',c.x,c.y+94);
      ctx.fillText('Destroy the outpost to stop reserves',c.x,c.y+108);
    }ctx.restore();
  };
  redrawFog=function(){
    if(!liveSiege())return old.redrawFog();
    const d=fogImg.data;
    for(let i=0;i<N;i++){const k=i*4;d[k]=explored[i]?18:0;d[k+1]=explored[i]?22:0;d[k+2]=explored[i]?32:0;d[k+3]=VIS[i]?0:explored[i]?55:255;}
    fogG.putImageData(fogImg,0,0);G.fogDirty=false;
  };
  old.drawMini=drawMini;
  drawMini=function(t){
    old.drawMini(t);if(!ACT2)return;
    const sx=240/WPX,sy=182/HPX;
    mg.save();mg.strokeStyle='#d5bd7a';mg.lineWidth=1;mg.strokeRect(12*T*sx,52*T*sy,18*T*sx,30*T*sy);
    mg.fillStyle='#df775f';mg.fillRect((G.siege?.heart?.x||137*T)*sx-3,(G.siege?.heart?.y||64*T)*sy-3,6,6);
    if(liveSiege()){
      for(const c of G.siege.caravans||[])if(c.status==='travelling'&&c.wagon?.alive&&c.wagon.vis){
        const w=c.wagon,x=w.x*sx,y=w.y*sy;mg.fillStyle='#efc46f';mg.beginPath();mg.moveTo(x,y-4);mg.lineTo(x+4,y);mg.lineTo(x,y+4);mg.lineTo(x-4,y);mg.closePath();mg.fill();
      }
      for(const w of G.wells){if(!explored[tileAt(w.x,w.y)])continue;const owned=buildings.some(b=>b.alive&&b.type==='harvester'&&b.wi===G.wells.indexOf(w));mg.fillStyle=owned?'#9fe36d':'#8ecce8';mg.beginPath();mg.arc(w.x*sx,w.y*sy,2.5,0,7);mg.fill();}
      for(const u of units)if(u.routeIssue&&!u.dead){const x=u.x*sx,y=u.y*sy;mg.strokeStyle='#ff5548';mg.beginPath();mg.moveTo(x-3,y-3);mg.lineTo(x+3,y+3);mg.moveTo(x+3,y-3);mg.lineTo(x-3,y+3);mg.stroke();}
      const r=G.siege.rally;if(r){mg.strokeStyle='#a9e87e';mg.beginPath();mg.moveTo(r.x*sx,r.y*sy+5);mg.lineTo(r.x*sx,r.y*sy-5);mg.lineTo(r.x*sx+5,r.y*sy-3);mg.stroke();}
    }mg.restore();
  };

  const style=document.createElement('style');style.textContent=`
    #siegeCommand{position:absolute;left:8px;top:86px;width:300px;max-height:calc(100vh - 330px);overflow:auto;z-index:12;padding:10px;box-sizing:border-box;color:#d9ccaa;font:12px/1.45 Georgia,serif}
    #siegeCommand h3{margin:0;color:#e1c98f;font-size:15px}#siegeCommand .scrow{display:flex;gap:5px;flex-wrap:wrap;margin-top:6px}#siegeCommand .btn{font-size:10px;padding:5px 7px}#siegeCommand small{color:#b2a8ba}
    #siegeCommand hr{border:0;border-top:1px solid #655136;margin:8px 0}#siegeCommand select{background:#19121f;color:#ddd0ae;border:1px solid #806b43;font:12px Georgia;padding:4px}
    #siegeCommand details>summary{cursor:pointer;color:#d8bd7a}#siegeCommand .muted{color:#a69aaf}#siegeCommand #scCompact{float:right}#siegeCommand.compact #scBody{display:none}
    #siegeCommand .scstat{font-variant-numeric:tabular-nums}#siegeCommand .scprogress{height:3px;background:#322837;margin:5px 0}#siegeCommand .scprogress i{display:block;height:3px;background:#a9c782}
    @media(max-width:1000px){#siegeCommand{width:245px;top:105px;max-height:calc(100vh - 360px)}}`;
  document.head.appendChild(style);
  const panel=document.createElement('section');panel.id='siegeCommand';panel.className='panel';panel.style.display='none';document.body.appendChild(panel);
  const healButton=document.createElement('button');healButton.id='necroHeal';healButton.className='btn';healButton.textContent='Mend [8]';healButton.title='Restore 24% health to nearby allied units. 55 mana, 9s cooldown. Does not repair machines or buildings.';
  healButton.onclick=()=>{if(!heal(G.hero))notify('Mend needs 55 mana, a ready cooldown and a wounded ally nearby.');};
  $('top').appendChild(healButton);
  function regroup() {
    if(!liveSiege())return;const r=G.siege.rally;
    const list=units.filter(u=>!u.dead&&u.utype!=='hero'&&!u.host);
    list.forEach((u,k)=>{
      u.orderQueue=[];delete u.plannedAction;delete u.pendingPlannedOrder;
      const p=freePoint(r.x+(k%10-4.5)*26,r.y+(Math.floor(k/10)-Math.floor(list.length/20))*26,k)||r;
      if(general(u)){u.command={type:'defend',x:p.x,y:p.y};u.commandDestination=p;u.commandClock=0;}
      else u.order={type:'regroup',x:p.x,y:p.y};u.navGoal=null;
    });notify('Army regrouping at the rally point.');
  }
  function refreshUI(force=false) {
    panel.style.display=liveSiege()&&G.mode==='play'?'block':'none';
    if(!liveSiege())return;
    const top=$('top').getBoundingClientRect().bottom+8;
    panel.style.top=top+'px';
    const bossTop=rbEl.children.length&&rbEl.style.display!=='none'?rbEl.getBoundingClientRect().top:innerHeight-330;
    panel.style.maxHeight=Math.max(150,Math.min(innerHeight-330,bossTop-8)-top)+'px';
    const s=G.siege,m=mission(),selected=G.sel.filter(u=>!u.dead),g=selected.find(general),engine=selected.find(u=>u.engine),b=G.selB;
    const productionBuilding=b&&['barracks','workshop'].includes(b.type)?b:null;
    const owned=G.wells.filter((w,i)=>buildings.some(b=>b.alive&&b.type==='harvester'&&b.wi===i&&w.amt>0)).length;
    const objective=s.mission===0?`Flag ${s.standard?.captured?'secured':s.standard?.blocked||'hold the court'} · ${(s.standard?.progress||0).toFixed(1)}/8s`:`Throne ${s.heart?.alive?Math.ceil(s.heart.hp):'destroyed'}`;
    const objectivePercent=s.mission===0?(s.standard?.progress||0)/8*100:s.heart?.alive?s.heart.hp/s.heart.maxHp*100:0;
    let context='';
    if(g){const n=squad(g).length;context=`<hr><b>${escape(g.bname||MINIONS[g.utype].name)} · ${escape(RANKS[g.rank][0])}</b><div>${n}/${LIMITS.detachment} troops · ${Math.floor(g.generalMana||0)} command mana${g.withdrawing?' · Withdrawing':''}</div><div class="scrow">${['defend','siege','garrison','assault'].map(t=>`<button class="btn" data-command="${t}">${t}</button>`).join('')}</div><div class="scrow"><label>Mages <select id="scMix">${[0,2,4,6].map(n=>`<option value="${n}" ${g.mageShare===n?'selected':''}>${n} / ${LIMITS.detachment}</option>`).join('')}</select></label></div><small>Order: ${escape(g.command?.type||'defend')} · 12s per recruit; mage 30g + 5 souls, skeleton 20g + 3 souls.${g.rank>=17?' Lesser Mend: 35 mana.':''}</small>${g.honours?.length?`<div>${g.honours.map(escape).join(' · ')}</div>`:''}`;}
    else if(engine){const d=ENGINE[engine.utype];context=`<hr><b>${d.name}</b><div>${engine.passengers.filter(u=>!u.dead).length}/${d.capacity} ${d.passenger==='mage'?'mages':'skeletons'} aboard · 1 soul per cannon shot</div><div class="scrow"><button class="btn" id="scLoad">Load nearby ${d.passenger==='mage'?'mages':'skeletons'}</button><button class="btn" id="scUnload">Unload</button></div><small>${d.passenger==='mage'?'Bring mages beside this tower, then load them into its six balconies.':'Bring skeleton warriors beside the tank to mount its eight fighting ledges.'}</small>`;}
    else if(productionBuilding){
      const types=b.type==='workshop'?['siegeTower','assaultTank']:['warrior','mage','shade','boneEngineer'];
      context=`<hr><b>${TOWERS[b.type].name}</b><div class="scrow">${types.map(t=>`<button class="btn" data-train="${t}" title="${TRAIN[t].time}s to train">${MINIONS[t].name}<br>${TRAIN[t].gold}g · ${TRAIN[t].souls} souls</button>`).join('')}</div><div>${b.training?`Training ${MINIONS[b.training.type].name}: ${Math.ceil(b.training.remaining)}s`:'Idle'} · Queue ${(b.queue||[]).length}/8</div><div class="scrow"><button class="btn" id="scRepeat">Repeat: ${b.repeat?'on':'off'}</button><button class="btn" id="scCancel">Clear waiting queue</button><button class="btn" id="scProdRally">Set rally</button></div><small>Resources are charged when training starts. Waiting queues pause at supply limits.</small>`;
    }else context='<hr><small>Select a general for army orders, a barracks to train, or a siege machine to load passengers.</small>';
    if(productionBuilding?.type==='workshop'){
      const level=s.engineLevel||0;
      context+=`<hr><b>Soulforge</b><div class="scrow"><button class="btn" id="scExchange">Bind 20 souls · ${exchangeCost()}g</button>${level<3?`<button class="btn" id="scCalibrate">Siege upgrade ${level+1} · ${[2500,4000,6500][level]}g + ${15+level*10} souls</button>`:'<span>Siege upgrades complete</span>'}</div><small>Each exchange costs 15% more. Each siege upgrade adds 15% base health and damage to current and future machines. Both investments persist between strongholds.</small>`;
    }
    const body=`<button class="btn" id="scCompact">${panel.classList.contains('compact')?'+':'−'}</button><h3>${escape(m.title)}</h3><div id="scBody"><div class="muted">Stronghold ${s.mission+1}/${MISSIONS.length} · ${escape(m.name)}</div><div class="scstat">Army ${troopCount()}/${LIMITS.army} · Wells ${owned}/${G.wells.length} · Barracks ${units.filter(u=>!u.dead&&u.source==='barracks').length}/${LIMITS.barracks} · Machines ${units.filter(u=>!u.dead&&u.engine).length}/${LIMITS.machines}</div><div class="scprogress"><i style="width:${objectivePercent}%"></i></div><div>${objective} · General ${s.general?.alive?'alive':'defeated'}</div><small>${escape(s.lastAction)}${s.battery?.alive?' · Soul ward active':''}${!s.engaged?' · Fortress not alerted':s.crypt?.alive?' · Next Necropolis warband '+Math.max(0,Math.ceil(s.skirmishClock||0))+'s':' · Crypt destroyed: warbands stopped'}</small><div class="scrow"><button class="btn" id="scRally">Set rally</button><button class="btn" id="scRegroup">Regroup [F]</button><button class="btn" id="scObjective">Stronghold</button>${s.won?'<button class="btn" id="scVictory">Siege complete</button>':''}</div>${context}<details style="margin-top:8px"><summary>Orders & resources</summary><p style="margin:5px 0">${escape(m.description)}</p><div>Harvesters yield gold and souls. Troops, cannon ammunition and training consume souls. Buildings cannot be captured. Enemy generals drop loot and cannot be revived.</div><div>Ctrl+F1–F9 saves a selection; F1–F9 recalls it. Ctrl+Shift+S/L quick saves/loads. [8] casts Mend.</div><div>Red minimap crosses mark blocked routes. Click a location after choosing a general order.</div></details></div>`;
    // Preserve focus while the player is choosing a composition; avoid replacing controls mid-click.
    if(!force&&(panel.contains(document.activeElement)&&document.activeElement.tagName==='SELECT'))return;
    if(panel._body===body)return;panel._body=body;panel.innerHTML=body;
    $('scCompact').onclick=()=>{panel.classList.toggle('compact');refreshUI(true);};
    $('scRally').onclick=()=>{targetMode={type:'rally'};notify('Click the ground to place the army rally point.');};
    $('scRegroup').onclick=regroup;$('scObjective').onclick=()=>{const p=G.siege.standard||G.siege.heart;centerOn(p.x,p.y);};
    if($('scVictory'))$('scVictory').onclick=()=>showOverlay('win');
    panel.querySelectorAll('[data-command]').forEach(el=>el.onclick=()=>{targetMode={type:el.dataset.command};notify(`Click a position for ${el.dataset.command}.`);});
    if($('scMix'))$('scMix').onchange=e=>{g.mageShare=Number(e.target.value);};
    if($('scLoad'))$('scLoad').onclick=()=>{loadPassengers(engine);refreshUI(true);};
    if($('scUnload'))$('scUnload').onclick=()=>{unload(engine);refreshUI(true);};
    if($('scExchange'))$('scExchange').onclick=()=>{if(!workshopAction('souls'))notify('Not enough gold to bind souls.');};
    if($('scCalibrate'))$('scCalibrate').onclick=()=>{if(!workshopAction('upgrade'))notify('Not enough gold or souls for this siege upgrade.');};
    panel.querySelectorAll('[data-train]').forEach(el=>el.onclick=()=>{queue(b,el.dataset.train);refreshUI(true);});
    if($('scRepeat'))$('scRepeat').onclick=()=>{b.repeat=!b.repeat;refreshUI(true);};
    if($('scCancel'))$('scCancel').onclick=()=>{b.queue=[];refreshUI(true);};
    if($('scProdRally'))$('scProdRally').onclick=()=>{targetMode={type:'productionRally',b};notify('Click to set this building’s reinforcement rally point.');};
  }
  old.leftClick=leftClick;
  leftClick=function(x,y,shift){
    if(liveSiege()&&targetMode){const p=screenToWorld(x,y),mode=targetMode;targetMode=null;
      if(mode.type==='rally'){const dest=freePoint(p.x,p.y);if(dest)G.siege.rally=dest;}
      else if(mode.type==='productionRally'){if(ownBuilding(mode.b))mode.b.rally=freePoint(p.x,p.y)||p;}
      else commandGenerals(mode.type,p.x,p.y);
      refreshUI(true);return;
    }return old.leftClick(x,y,shift);
  };
  old.rightClick=rightClick;
  rightClick=function(...args){if(targetMode){targetMode=null;return;}return old.rightClick(...args);};
  let lastGroup='',lastGroupTime=0;
  addEventListener('keydown',e=>{
    if(/INPUT|TEXTAREA|SELECT/.test(e.target?.tagName))return;
    if(e.key==='8'&&!e.ctrlKey&&!e.altKey&&G.mode==='play'){e.preventDefault();e.stopImmediatePropagation();healButton.click();return;}
    if(!ACT2)return;
    if(e.key==='Escape'&&targetMode){targetMode=null;e.stopImmediatePropagation();return;}
    if(/^F[1-9]$/.test(e.key)&&G.mode==='play'){
      e.preventDefault();e.stopImmediatePropagation();G.groups ||= {};
      if(e.ctrlKey){G.groups[e.key]=G.sel.filter(u=>!u.dead&&!u.host);notify(`${e.key}: ${G.groups[e.key].length} units assigned`);}
      else{const list=(G.groups[e.key]||[]).filter(u=>!u.dead&&units.includes(u)&&!u.host);setSel(list);if(lastGroup===e.key&&performance.now()-lastGroupTime<400&&list.length)centerOn(list.reduce((n,u)=>n+u.x,0)/list.length,list.reduce((n,u)=>n+u.y,0)/list.length);lastGroup=e.key;lastGroupTime=performance.now();}return;
    }
    if(e.ctrlKey&&e.shiftKey&&['s','l'].includes(e.key.toLowerCase())){e.preventDefault();e.stopImmediatePropagation();if(e.key.toLowerCase()==='s')saveGame('quick');else loadGame('quick');return;}
    if(e.key.toLowerCase()==='f'&&!e.ctrlKey&&!e.altKey&&liveSiege()){e.preventDefault();e.stopImmediatePropagation();regroup();}
  },true);
  old.updateHUD=updateHUD;
  updateHUD=function(){
    old.updateHUD();
    if(G.hero){healButton.disabled=G.hero.dead||G.hero.mana<55||(G.hero.healClock||0)>0;healButton.textContent=G.hero.healClock>0?`Mend ${Math.ceil(G.hero.healClock)}s`:'Mend [8]';}
    if(!liveSiege())return;
    $('wave').textContent=G.siege.mission+1;$('wmax').textContent=MISSIONS.length;
    $('timer').textContent='Siege campaign';$('nextBtn').textContent='Locate stronghold';$('nextBtn').disabled=false;
    $('nextBtn').onclick=()=>centerOn(G.siege.heart.x,G.siege.heart.y);
    for(const el of buildEl.children)if(el.dataset.t==='merc')el.style.display='none';
    if(G.sel.length===1&&!G.selB&&!G.selE){const u=G.sel[0],p=$('selP');if(p&&u.unranked){p.style.display='block';p.innerHTML=`<h3>${MINIONS[u.utype].name}</h3><div>Unranked · ${u.engine?'Siege machine':u.source==='general'?'General’s detachment':'Barracks reinforcement'}</div><div>${Math.ceil(u.hp)}/${Math.round(u.maxHp)} HP</div>`;}else if(p&&u.rank>=15){const max=u.rank>=LAST_GENERAL;p.style.display='block';p.innerHTML=`<h3>${escape(u.bname||MINIONS[u.utype].name)}</h3><div>${escape(RANKS[u.rank][1])}</div><div>${max?'Maximum rank':`XP ${Math.floor(u.xp)} / ${rankXP(u.rank)} → ${escape(RANKS[u.rank+1][0])}`}</div><div>HP ${Math.ceil(u.hp)}/${Math.round(u.maxHp)} · Damage ${Math.round(effDmg(u))}</div>`;}}
    refreshUI();
  };

  old.showOverlay=showOverlay;
  showOverlay=function(kind){
    old.showOverlay(kind);
    const o=$('ov');
    if(!ACT2&&kind==='win'){
      const b=$('act2Btn');if(b)b.textContent='Continue to Act II: The Siege Campaign';
      const sub=o.querySelector('.sub');if(sub){const added=sub.querySelector('div');if(added)added.remove();sub.insertAdjacentHTML('beforeend','<div style="color:#d8bd7a;margin-top:8px">Take the offensive: guarded soul wells, six strongholds and the Undead King. Your hero, MAJ-and-above veterans and existing revived bosses carry over.</div>');}
    }
    if(!ACT2)return;
    if(kind==='intro'){
      let c=null;try{c=JSON.parse(localStorage.getItem(CARRY_KEY)||'null');}catch(e){}
      o.innerHTML=`<div class="box panel" style="max-width:740px"><h1>ACT II <span>THE SIEGE CAMPAIGN</span></h1><div class="sub">The Rot King’s fall exposed the road into the enemy’s heart. Defeat five defending generals, then besiege the Undead King.</div><p>One stronghold per map. Secure guarded soul wells, protect your harvesters, raise detachments and bring siege machines to the breach. Enemy generals react to what they can observe.</p><p>${c?`Carry-over: hero level ${c.hero.level}, ${c.army.filter(a=>(a.rank||0)>=MAJOR||a.t==='rboss').length} veterans and revived bosses.`:'Veteran start: level 20 necromancer, a one-star general, seven officers, a revived Gravelord, 3,500 gold and 180 souls.'}</p><p>Barracks and a workshop are included at your foothold. [8] heals nearby allies using mana. Mercenaries and capturable buildings are unavailable.</p><div class="cta"><button class="btn" id="siegeBegin">Begin the campaign</button><button class="btn" id="siegeLoad">Load game</button><button class="btn" id="siegeBack">Act I</button></div></div>`;
      $('siegeBegin').onclick=()=>{newGame(false);G.a2carry=c;chooseDoctrine(c?.doc||'commander');o.style.display='none';centerOn(21*T,66*T);notify('Raise your Necropolis in the western foothold marked on the minimap.');};
      $('siegeLoad').onclick=openMenu;$('siegeBack').onclick=()=>location.href=actURL(false);
    }
    if(kind==='win'&&G.siege){
      const final=G.siege.mission===MISSIONS.length-1;
      o.innerHTML=`<div class="box panel"><h1>${final?'THE KING HAS FALLEN':'STRONGHOLD BROKEN'}</h1><div class="sub">${G.siege.mission===0?'The Butcher has fallen. His war standard is secured.':escape(mission().name)+' defeated. The throne is destroyed.'}</div><p>${final?'Your army has conquered the heart of the enemy.':`The road to ${escape(MISSIONS[G.siege.mission+1].title)} is open. Your surviving MAJ-and-above veterans and revived bosses will march onward.`}</p><p>Loot remains on the battlefield. You can collect it before leaving.</p><div class="cta">${!final?'<button class="btn" id="siegeNext">March to the next stronghold</button>':''}<button class="btn" id="siegeReturn">Return to battlefield</button><button class="btn" id="siegeSave">Save campaign</button></div></div>`;
      if($('siegeNext'))$('siegeNext').onclick=nextStronghold;
      $('siegeReturn').onclick=()=>{o.style.display='none';G.paused=false;$('pauseBtn').textContent='⏸';};
      $('siegeSave').onclick=()=>saveGame('quick','Siege campaign');
    }
    if(kind==='over'&&G.siege){
      o.innerHTML=`<div class="box panel"><h1>FOOTHOLD <span>LOST</span></h1><div class="sub">Your Necropolis fell during the siege of ${escape(mission().title)}.</div><p>Resume from the latest autosave, or choose another saved campaign.</p><div class="cta"><button class="btn" id="siegeAutoLoad">Load autosave</button><button class="btn" id="siegeChooseSave">Choose save</button></div></div>`;
      $('siegeAutoLoad').onclick=()=>loadGame('auto');$('siegeChooseSave').onclick=()=>{o.style.display='none';openMenu();};
      try{if(localStorage.getItem(CARRY_KEY)){const b=document.createElement('button');b.className='btn';b.id='siegeRestartCarry';b.textContent='Restart with Act I army';b.onclick=()=>showOverlay('intro');o.querySelector('.cta').appendChild(b);}}catch(e){}
    }
    if(kind==='help'||kind==='howto'){
      o.innerHTML=`<div class="box panel" style="max-width:760px;text-align:left"><h1>ACT II <span>SIEGE ORDERS</span></h1><p><b>Objective:</b> at the Red Gate, defeat the Butcher and hold his cleared war standard for eight seconds. Later strongholds require defeating their general and destroying the throne. Surviving MAJ-and-above veterans, existing revived bosses and your hero march to the next stronghold.</p><p><b>Economy:</b> scout guarded wells, clear their defenders and build harvesters. Gold pays for buildings, training and engineer repairs; souls pay for troops and cannon fire. Enemy scouts can discover your harvesters and call raids against exposed positions.</p><p><b>Army:</b> veterans gain ranks up to five-star general. Each general raises up to 6 unranked skeletons/mages. Barracks train weaker, unranked reinforcements, fast scouts and repair engineers. Mercenaries are unavailable.</p><p><b>Orders:</b> select a general, choose Defend, Siege, Garrison or Assault in the command panel, then click a position. Generals stay behind their troops and withdraw from danger. Set a rally point and press F to regroup.</p><p><b>Siege machines:</b> workshops build mage towers (6 mages) and assault tanks (8 skeletons). Select a machine to load nearby troops or unload. Both cannons fire independently and consume one soul per shot.</p><p><b>Healing:</b> [8] casts Mend for 55 mana. Two-star generals use a weaker heal with their own mana. Engineers repair nearby damaged machines/buildings using gold.</p><p><b>Fortress:</b> buildings cannot be captured. Destroy the crypt to stop reinforcements and the soul battery to weaken the throne’s ward. Break a gate or a wall to make an entrance. Enemy generals drop loot and cannot be revived.</p><p><b>Controls:</b> Ctrl+F1–F9 assigns groups; F1–F9 recalls. Ctrl+Shift+S/L quick saves/loads. Right-click moves/attacks; A attack-moves; H holds. Red minimap crosses mark blocked routes.</p><div class="cta"><button class="btn" id="siegeHelpBack">Back</button></div></div>`;
      $('siegeHelpBack').onclick=()=>{if(G.mode==='intro')showOverlay('intro');else o.style.display='none';};
    }
  };

  old.serializeGame=serializeGame;
  serializeGame=function(){
    if(liveSiege())for(const k in G.groups||{})G.groups[k]=G.groups[k].filter(u=>!u.dead&&units.includes(u));
    const d=old.serializeGame();if(liveSiege()){d.siegeVersion=VERSION;d.meta.mission=G.siege.mission;d.meta.name ||= 'Siege campaign';}return d;
  };
  old.loadGameData=loadGameData;
  loadGameData=function(d){
    if(ACT2&&d?.act===2&&d.G?.siege&&d.siegeVersion!==VERSION)throw Error('Unsupported siege campaign save version.');
    const campaignMap=genMap;
    if(ACT2&&d?.act===2&&!d.G?.siege&&old.genMap)genMap=old.genMap;
    try{old.loadGameData(d);}finally{genMap=campaignMap;}
    if(!liveSiege()){if(!ACT2)upgradeAct1Wells();return;}
    G.counting=false;G.emitters=[];G.maxWave=999;targetMode=null;routes.clear();
    upgradeFortress();initialiseStrongholdCombat();
    initialiseEncampments();
    initialiseMapLife();paintFortressRoad();paintScars();
    for(const z of zombies)if(z.mad&&(z.siegeStructure||z.siegeGeneral||z.siegeWagon)){z.mad=0;z.hidden=false;}
    for(const u of units)if(u.engine)calibrateEngine(u);
    for(const c of chests)pinLoot(c);
    if(!G.siege.knownStructures){
      G.siege.knownStructures={};
      for(const z of zombies)if(z.alive&&z.siegeStructure&&explored[tileAt(z.x,z.y)])G.siege.knownStructures[z.tx+','+z.ty]={kind:z.siegeStructure,tx:z.tx,ty:z.ty,x:z.x,y:z.y,size:z.size};
    }
    for(const z of zombies)if(z.alive&&z.siegeStructure)occupy(z);
    for(const u of units){if(u.siegeId)nextId=Math.max(nextId,u.siegeId+1);if(general(u))initialiseGeneral(u);if(u.engine)u.passengers=(u.passengers||[]).filter(p=>units.includes(p)&&!p.dead);}
    invalidateRoutes();updateVision();refreshUI(true);
  };
  Object.assign(window.__game,{
    siege:{VERSION,LIMITS,MISSIONS,SIGHT,LANDMARKS,REGIONS,LOOT_ODDS,TRAIN,fortressApproach,workshopAction,exchangeCost,lootRarity,encampmentTick,dispatchCaravan,caravanTick,engageStronghold,standardTick,skirmishTick,butcherTick,enemyMove,general,heal,queue,spawnRecruit,spawnEngine,loadPassengers,unload,commandGenerals,regroup,nextStronghold,enemyThink,refreshUI,completeSiege,
      get routeCacheSize(){return routes.size;},get topology(){return topology;},get targeting(){return !!targetMode;}},
    act2Carry,goAct2,startGame:(...a)=>startGame(...a),maxRevived,serialize:()=>serializeGame(),loadData:d=>loadGameData(d),giveMinionXP:(...a)=>giveMinionXP(...a)
  });
  if(ACT2){
    document.title='Necromancer Defense — Act II: The Siege Campaign';
    $('wave').parentNode.firstChild.textContent='Stronghold ';
    $('menuBtn').title='Save / Load (Ctrl+Shift+S quick save · Ctrl+Shift+L quick load)';
    if($('ver53'))$('ver53').textContent='Act II preview';
    $('souls').parentElement.title='Souls: harvested from wells and earned in battle. Used for reinforcements, siege ammunition and research.';
    for(const el of document.querySelectorAll('#menu .panel > div'))if(el.innerHTML.includes('Hotkeys:'))el.innerHTML=el.innerHTML.replace('<b>F5</b>','<b>Ctrl+Shift+S</b>').replace('<b>F9</b>','<b>Ctrl+Shift+L</b>');
    old.renderSlots=renderSlots;
    renderSlots=function(){old.renderSlots();for(const el of document.querySelectorAll('#slots .slotrow > b'))if(el.textContent==='Quick (F5/F9)')el.textContent='Quick';};
  }
  for(const el of buildEl.children)if(['barracks','workshop'].includes(el.dataset.t))drawBuildIcon(el.querySelector('canvas'),el.dataset.t);
  if(ACT2){
    let pending=null;try{pending=sessionStorage.getItem(PEND_KEY)||localStorage.getItem(PEND_KEY);sessionStorage.removeItem(PEND_KEY);localStorage.removeItem(PEND_KEY);}catch(e){}
    if(pending){try{loadGameData(JSON.parse(pending));}catch(e){console.error(e);newGame(true);notify('The campaign save could not be loaded: '+e.message);}}
    else newGame(true);
  }
})();
