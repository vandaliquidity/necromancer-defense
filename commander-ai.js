'use strict';
// v5.8 Commander AI (Act I, wave 15+): bosses lead their hordes as commanders. Formations, tactics and
// adaptation to the player's defence. Group-level steering only: one route per group, per-member slot targets.
(() => {
  const API = window.CMD_AI = { log: [], groups: new Map(), active: false, intelLines: () => [], version: 1 };
  if (typeof ACT2 !== 'undefined' && ACT2) return;
  const START = 15, MAX_MEMBERS = 110, FEINT_MAX = 26;
  // v5.8.7 heralds (waves 8-14): one small commander with a banner leads part of the main push. Lane choice only (weak-side
  // flank from wave 11), smaller buffs, no adaptation, no feint/warband/escalation. Grows each wave; full commanders from 15.
  const HSTART = 8, HERALD = API.HERALD = { dmg: 1.15, def: .9, size0: 16, sizeW: 4, hp: 3.5, armor: 1, hit: 1.25, flankFrom: 11 };
  // 'Commanded': followers fight harder while their commander lives (kill the commander to break them)
  const BUFF = API.BUFF = { dmg: 1.35, def: .75, warband: .2, perWave: .025, ramp: .14, late: .5, lateFrom: 21, bossLate: .8, pressUp: .12, pressDown: .3, pressMax: 1.2 };
  // v5.8.6: at most CAP adaptations at once; a habit used two waves running loses 15% priority so others can rotate in
  const CAP = API.CAP = { max: 2, fatigue: .85 };
  // v5.8.6 recovery ('scavenger') wave after a boss wave or a wave that hurt you: fewer, weaker troops, no new adaptation, escalation held
  const RECOV = API.RECOV = { cut: .3, hp: .85 };
  // v5.8.6 commander bounty: gold/souls scale with wave and the commander's toughness; sometimes a free tower upgrade or a relic
  const BOUNTY = API.BOUNTY = { gold0: 30, goldW: 5, soul0: 3, soulW: .3, boss: 1.5, captain: 1, feint: .5, herald: .6, tok: { boss: .35, captain: .2, feint: 0, herald: .1, pity: 4 }, relic: { boss: .2, captain: .08, herald: .03, feint: .03 } };
  // v5.8.6 disorganised: when the commander falls its troops lose the commanded buff and for a few seconds move/hit worse and take more damage
  const DISORG = API.DISORG = { t: 4, spd: .8, dmg: .85, taken: 1.15 };
  // v5.8.8 Horde Marshal (wave 20+): one army commander directs 3-4 formations (siege column, battle line, flank wing or
  // reserve, skirmish screen). Staged siege: rams batter while the rest hold neat ranks out of range, then the charge.
  const ARMY = API.ARMY = { start: 20, minPool: 40, four: 22, cap: { line: 150, wing: 70, screen: 30, sappers: 6 }, rams: 2, ramsLate: 3, ramsLateFrom: 24, wallsMore: 16, flankP: .6, shield: 8, haul: 10, dogConv: .45,
    stage: { siege: 40, line: 190, screen: 120, wing: 90, reserve: 250 }, lat: { screen: .5, reserve: -.5 }, deployMax: 40, siegeMax: 30, probeAt: 4, chargeSpd: 1.25, reserveDelay: 6,
    holdCoh: .7, holdSettle: 12, reformAt: .4, reformAfter: 8, holdLoss: .25, siegeFall: .3, siegeAdvMax: 60, marshalHp: 1.5, capMarshalHp: 1.8, subHp: 5 / 7 };
  BOUNTY.marshal = 2.2; BOUNTY.tok.marshal = .6; BOUNTY.relic.marshal = .35;
  const SPLASH = new Set(['obelisk', 'pyre', 'catapult', 'cauldron', 'lich', 'mortar', 'bell', 'base']);
  const SINGLE = new Set(['spike', 'soulLance', 'sniper', 'outpost']);
  const FREE_TYPES = new Set(['lanternEater', 'hound', 'sapper', 'burrower', 'shroud', 'leviathan', 'stalker', 'alphaHound', 'pit']);
  const TITLES = { bruteMini: ['Bone Marshal', 'Marrow Marshal', 'Skull Marshal'], abomination: ['Flesh Warlord', 'Stitched Warlord'], plagueMother: ['Plague Matriarch', 'Blight Matriarch'],
    gravelord: ['Gravelord', 'Grave Tyrant'], rotKing: ['Rot King'], captain: ['Bone Captain', 'Ash Captain', 'Rib Captain'], herald: ['Bone Herald', 'Ash Herald', 'Grave Herald'] };
  const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const DNAME = { N: 'north', NE: 'north-east', E: 'east', SE: 'south-east', S: 'south', SW: 'south-west', W: 'west', NW: 'north-west' };
  const DVEC = DIRS.map((d, i) => { const a = -Math.PI / 2 + i * Math.PI / 4; return [Math.cos(a), Math.sin(a)]; });
  const secIdx = s => Math.max(0, DIRS.indexOf(s));
  const angIdx = (dx, dy) => ((Math.round((Math.atan2(dy, dx) + Math.PI / 2) / (Math.PI / 4)) % 8) + 8) % 8;
  const secDiff = (a, b) => { const d = Math.abs(a - b) % 8; return Math.min(d, 8 - d); };
  const groups = API.groups;
  const live = () => !ACT2 && G.act !== 2 && G.mode === 'play';
  let curTT = null, curB = null; // tower type / building currently acting
  const cur = { w: 0, side: new Float64Array(8), splash: 0, single: 0, tower: 0, minion: 0, mage: 0, hero: 0, spells: {}, areaSp: {}, area: 0 };
  const AREA = new Set(['meteor', 'hex', 'plague', 'madness', 'sacrifice', 'cata', 'frost', 'tempest']);
  function resetCur() { cur.w = G.wave; cur.side.fill(0); cur.splash = cur.single = cur.tower = cur.minion = cur.mage = cur.hero = cur.area = 0; cur.spells = {}; cur.areaSp = {}; cur.base0 = baseFrac(); cur.tw0 = towerCount(); }
  function towerCount() { try { let n = 0; for (const b of buildings) if (b.alive && b !== G.base && b.type !== 'wall' && b.type !== 'base' && b.type !== 'ramp' && b.type !== 'gate') n++; return n; } catch (e) { return 0; } }
  function baseFrac() { try { const b = G && G.base; return b && b.maxHp ? b.hp / b.maxHp : 1; } catch (e) { return 1; } }
  const adapt = () => G.cmdAdapt || (G.cmdAdapt = { hist: [], active: [], nid: 1 });
  function lg(k, g, extra) { API.log.push(Object.assign({ w: G.wave, k, t: Math.round(G.time), g: g ? g.id : 0 }, extra || {})); if (API.log.length > 600) API.log.splice(0, 200); }

  // ---------------- defence reading ----------------
  function towerDps(b) { const r = bStat(b, 'rate') || 1, d = bStat(b, 'dmg') || 0; return d / Math.max(.2, r) * (SPLASH.has(b.type) ? 1.5 : 1); }
  function readDefence() {
    const B = G.base; const out = { str: new Float64Array(8), rdef: new Float64Array(8).fill(360), walls: new Int32Array(8), wallN: 0, splashW: 0, singleW: 0, tw: [] };
    if (!B) return out;
    const tw = [];
    for (const b of buildings) { if (!b.alive || b.siegeEnemy) continue;
      if (b.type === 'wall' || /gate/i.test(b.type)) { const d = Math.hypot(b.x - B.x, b.y - B.y); if (d < 800) { out.walls[angIdx(b.x - B.x, b.y - B.y)]++; out.wallN++; } continue; }
      const R = bStat(b, 'range'); if (!R || !TOWERS[b.type] || !TOWERS[b.type].dmg) continue;
      const w = (TOWERS[b.type].cost || 100) * (1 + (b.lvl || 0)); if (SPLASH.has(b.type)) out.splashW += w; else if (SINGLE.has(b.type)) out.singleW += w;
      tw.push({ x: b.x, y: b.y, R: R + 10, dps: towerDps(b) }); }
    for (let s = 0; s < 8; s++) { const [ux, uy] = DVEC[s];
      for (let d = 120; d <= 980; d += 70) { const px = B.x + ux * d, py = B.y + uy * d; let cov = 0;
        for (const t of tw) { const dx = px - t.x, dy = py - t.y; if (dx * dx + dy * dy < t.R * t.R) cov += t.dps; }
        if (cov > 0) { out.str[s] += cov * (d < 520 ? 1 : .5); out.rdef[s] = Math.max(out.rdef[s], d + 70); } } }
    out.tw = tw; return out;
  }
  // ---------------- adaptation profile ----------------
  function finishWaveStats() {
    if (!cur.w || cur.w < 10) { resetCur(); return; }
    const A = adapt(); const ms = units.filter(u => !u.dead && u.utype !== 'hero' && u.utype !== 'rboss');
    const def = readDefence();
    A.hist.push({ w: cur.w, side: Array.from(cur.side, v => Math.round(v)), splash: Math.round(cur.splash), single: Math.round(cur.single), tower: Math.round(cur.tower), minion: Math.round(cur.minion), mageD: Math.round(cur.mage),
      hero: Math.round(cur.hero), spells: cur.spells, areaSp: cur.areaSp, area: cur.area, minions: ms.length, mages: ms.filter(u => u.utype === 'mage').length, walls: def.wallN, splashW: Math.round(def.splashW), singleW: Math.round(def.singleW) });
    while (A.hist.length > 3) A.hist.shift();
    // war council: a wave the defence held cleanly makes the commanders send tougher veterans next time; a wave that hurt you eases off
    if (cur.w >= START) { const tl = cur.tw0 ? (cur.tw0 - towerCount()) / cur.tw0 : 0; const held = baseFrac() >= (cur.base0 == null ? 1 : cur.base0) - .05 && tl < .15; A.lostTw = Math.round(Math.max(0, tl) * 100);
      const cp = G.curPlan && G.curPlan.wave === cur.w ? G.curPlan : null; A.lastW = cur.w; A.lastBoss = cur.w % 5 === 0; // milestone boss waves (15/20/25/30); stray late bosses don't count A.lastRecov = !!(cp && cp.recovery);
      if (!A.lastRecov) A.press = Math.max(0, Math.min(BUFF.pressMax, (A.press || 0) + (held ? BUFF.pressUp : -BUFF.pressDown))); A.held = held; }
    resetCur();
  }
  function profile() {
    const H = adapt().hist; if (!H.length) return null; const wsum = H.reduce((s, h, i) => s + (i + 1), 0);
    const avg = f => H.reduce((s, h, i) => s + f(h) * (i + 1), 0) / wsum;
    const side = new Float64Array(8); for (let s = 0; s < 8; s++) side[s] = avg(h => h.side[s] || 0);
    const sideT = side.reduce((a, b) => a + b, 0) || 1;
    const dmgSplash = avg(h => h.splash), dmgSingle = avg(h => h.single), wSplash = avg(h => h.splashW), wSingle = avg(h => h.singleW);
    const splashShare = .5 * (dmgSplash / Math.max(1, dmgSplash + dmgSingle)) + .5 * (wSplash / Math.max(1, wSplash + wSingle));
    const spells = {}; for (const h of H) for (const k in (h.areaSp || {})) spells[k] = (spells[k] || 0) + h.areaSp[k] / H.length;
    const top = Object.entries(spells).sort((a, b) => b[1] - a[1])[0];
    const all = avg(h => h.tower + h.minion + h.hero) || 1;
    return { side, sideShare: Array.from(side, v => v / sideT), splashShare, minions: avg(h => h.minions), mageShare: avg(h => h.mages) / Math.max(1, avg(h => h.minions)), mageDmg: avg(h => h.mageD) / all,
      minionShare: avg(h => h.minion) / all, areaPerWave: avg(h => h.area), topSpell: top ? top[0] : null, topSpellN: top ? top[1] : 0, walls: avg(h => h.walls) };
  }
  const spellName = id => { if (id === 'cata') return 'Grave Cataclysm'; try { return (NODE[id] && NODE[id].name) || id; } catch (e) { return id; } };
  function chooseAdaptations(P, def) {
    const out = [];
    if (!P) return out;
    if (P.splashShare >= .56) out.push({ k: 'spread', score: P.splashShare, txt: `spreads out vs your splash towers (${Math.round(P.splashShare * 100)}%)` });
    else if (P.splashShare <= .36) out.push({ k: 'rush', score: 1 - P.splashShare, txt: `rushes your single-target towers (${Math.round((1 - P.splashShare) * 100)}%)` });
    const ss = P.sideShare, mx = Math.max(...ss), mi = ss.indexOf(mx);
    if (mx >= .3) out.push({ k: 'killzone', score: mx, s: mi, txt: `feints at your ${DNAME[DIRS[mi]]} kill zone` });
    const st = Array.from(def.str), smax = Math.max(...st), smin = Math.min(...st), wi = st.indexOf(smin);
    if (smax > 0 && smin < smax * .5) out.push({ k: 'weakside', score: 1 - smin / smax, s: wi, txt: `hits your weak ${DNAME[DIRS[wi]]} side` });
    if (P.minions >= 8 && (P.mageShare >= .3 || P.mageDmg >= .2)) out.push({ k: 'warded', score: Math.max(P.mageShare, P.mageDmg * 1.5), txt: `wards its ranks vs your mages (${Math.round(P.mageShare * 100)}% of your army)` });
    if (P.minions >= 18 || P.minionShare >= .45) out.push({ k: 'armored', score: Math.min(1, P.minions / 30 + P.minionShare), txt: `leads with armoured Fat Tanks vs your army of ${Math.round(P.minions)}` });
    if (P.areaPerWave >= 4) out.push({ k: 'scatter', score: Math.min(1, P.areaPerWave / 10), txt: `scatters from your ${P.topSpell ? spellName(P.topSpell) : 'area spells'} (${Math.round(P.areaPerWave)} area casts/wave)` });
    if (P.walls >= 16) out.push({ k: 'siege', score: Math.min(1, P.walls / 40), txt: `brings extra rams for your ${Math.round(P.walls)} walls` });
    out.sort((a, b) => b.score - a.score);
    return out.slice(0, 4);
  }
  // cap: keep only the CAP.max highest-priority triggered adaptations; the rest are suppressed this wave
  function capAdaptations(ad, A) { const st = A.streak || (A.streak = {});
    const sc = ad.map(a => Object.assign({}, a, { score: a.score * ((st[a.k] || 0) >= 2 ? CAP.fatigue : 1) })).sort((a, b) => b.score - a.score);
    const keep = sc.slice(0, CAP.max), sup = sc.slice(CAP.max); const ks = new Set(keep.map(a => a.k));
    for (const k of Object.keys(st)) if (!ks.has(k)) st[k] = 0; for (const k of ks) st[k] = (st[k] || 0) + 1;
    A.suppressed = sup.map(a => a.k); return keep; }
  // recovery wave: right after a boss wave (15+) or a wave that hurt the base/towers; never a boss wave, never twice in a row
  function recoveryFor(plan, A) { const w = plan.wave; if (w < START + 1 || w % 5 === 0 || A.lastW !== w - 1 || A.lastRecov) return null;
    if (A.lastBoss && A.lastW >= START) return 'boss'; if (A.held === false) return 'bad'; return null; }
  // ---------------- plan shaping (next wave, at wave start) ----------------
  function titleFor(type, used) { const L = TITLES[type] || [((BOSSES[type] || ZOMBIES[type] || {}).name || 'Warlord')]; const n = used[type] = (used[type] || 0) + 1; return L[(n - 1) % L.length] + (n > L.length ? ' ' + 'II III IV V'.split(' ')[Math.min(3, Math.floor((n - 1) / L.length) - 1)] : ''); }
  function shapePlan(plan) {
    if (!plan || plan.cmd || ACT2) return plan;
    if (plan.wave < START) return plan.wave >= HSTART ? shapeHerald(plan) : plan;
    const A = adapt(), P = profile(), def = readDefence(), recov = recoveryFor(plan, A);
    const ad = recov ? (A.prevAd || []).map(a => Object.assign({}, a)) : capAdaptations(chooseAdaptations(P, def), A), has = k => ad.find(a => a.k === k);
    if (!recov) A.prevAd = ad.map(a => ({ k: a.k, txt: a.txt, s: a.s, score: a.score }));
    A.active = ad.map(a => ({ k: a.k, txt: a.txt, s: a.s }));
    const R = Math.random; const S = plan.spawns; const W = MW, H = MH;
    if (recov) { let acc = 0; for (let i = S.length - 1; i >= 0; i--) { const s = S[i]; if (s.sector === 'GRAVE' || s.boss) continue; acc += RECOV.cut; if (acc >= 1) { acc -= 1; S.splice(i, 1); } }
      plan.recovery = { reason: recov, cut: RECOV.cut, hp: RECOV.hp }; A.recovN = (A.recovN || 0) + 1; }
    const pushable = s => s.sector !== 'GRAVE' && !s.boss && !FREE_TYPES.has(s.type) && !s.cg;
    let cmds = S.filter(s => s.boss && !FREE_TYPES.has(s.type));
    const fronts = plan.fronts && plan.fronts.length ? plan.fronts : (plan.sectors || ['N']);
    if (!cmds.length) { // no boss this wave: a Bone Captain (promoted Fat Tank) leads the main push
      let c = S.find(s => s.push && s.type === 'fatTank') || S.find(s => s.push && pushable(s)) || S.find(pushable);
      if (c) { c.type = 'fatTank'; c.captain = 1; cmds = [c]; } }
    const used = {}; const specs = [];
    cmds.forEach((c, i) => { const id = A.nid++; const sec = fronts[i % fronts.length]; c.sector = sec; Object.assign(c, randomEdgePoint(sec, W, H, R)); c.cg = id; c.cmd = 1;
      specs.push({ id, role: 'main', title: titleFor(c.captain ? 'captain' : c.type, used), sector: sec, members: 0, rams: 0 }); });
    // members: the main push (and its rams), split by front
    const pool = S.filter(s => s.push && pushable(s));
    const bySpec = specs.map(() => []);
    pool.forEach((s, i) => { let k = specs.findIndex(sp => sp.sector === s.sector); if (k < 0 || specs.filter(sp => sp.sector === s.sector).length > 1) k = i % specs.length; if (bySpec[k].length < MAX_MEMBERS) bySpec[k].push(s); });
    // feint: a detachment from the biggest group strikes another side first
    const big = bySpec.reduce((bi, l, i) => l.length > bySpec[bi].length ? i : bi, 0);
    let feint = null;
    if (specs.length && bySpec[big].length >= 34 && (has('killzone') || R() < .4)) {
      const kz = has('killzone'); const mainS = secIdx(specs[big].sector);
      let fs = kz && secDiff(kz.s, mainS) >= 2 ? kz.s : (mainS + (R() < .5 ? 2 : 6) + (R() < .4 ? 1 : 0)) % 8;
      const n = Math.min(FEINT_MAX, Math.round(bySpec[big].length * .2)); const det = bySpec[big].filter(s => s.type !== 'boneWhale').slice(-n);
      bySpec[big] = bySpec[big].filter(s => !det.includes(s));
      const cap = det.find(s => s.type === 'fatTank') || det[0];
      if (cap) { const id = A.nid++; cap.type = 'fatTank'; cap.captain = 1; cap.cmd = 1; cap.cg = id; det.splice(det.indexOf(cap), 1); det.unshift(cap);
        feint = { id, role: 'feint', title: titleFor('captain', used), sector: DIRS[fs], members: 0, rams: 0, of: specs[big].id, kz: !!(kz && kz.s === fs) };
        specs.push(feint); bySpec.push(det); } }
    // adaptation: composition changes (fair caps)
    const conv = (list, from, to, frac) => { let n = Math.round(list.length * frac); for (const s of list) { if (n <= 0) break; if (s.type === from && !s.cmd) { s.type = to; n--; } } };
    if (!recov) bySpec.forEach((list, k) => { if (specs[k].role !== 'main') return;
      if (has('rush')) conv(list, 'shambler', 'runner', .2);
      if (has('armored')) conv(list, 'shambler', 'fatTank', .1);
      if (has('siege') && plan.wave >= 16) { const base = list[0] || cmds[k]; if (base) { list.push({ t: base.t, type: 'boneWhale', sector: specs[k].sector, x: 0, y: 0, hpMul: plan.hpMul, spdMul: 1, push: 1 }); S.push(list[list.length - 1]); } } });
    // warband: each commander brings reinforcements of its own troop mix (+20% at wave 15, +2.5%/wave after)
    if (!recov) bySpec.forEach((list, k) => { if (specs[k].role !== 'main') return; const inf = list.filter(s => !s.cmd && s.type !== 'boneWhale'); const n = Math.min(MAX_MEMBERS + 30 - list.length, Math.round(inf.length * (BUFF.warband + BUFF.perWave * (plan.wave - START))));
      for (let i = 0; i < n && inf.length; i++) { const src = inf[i % inf.length]; const c = Object.assign({}, src); delete c.cmd; list.push(c); S.push(c); } });
    // escalation: veterans get tougher every wave past 15, more so while your defence keeps holding
    const tough = recov && A.lastTough ? A.lastTough : 1 + BUFF.ramp * (plan.wave - START + 1) + BUFF.late * Math.max(0, plan.wave - BUFF.lateFrom) + (A.press || 0); plan.cmdTough = +tough.toFixed(2); if (!recov) A.lastTough = plan.cmdTough;
    const hpK = recov ? RECOV.hp : 1;
    for (const s of S) { if (s.sector === 'GRAVE') continue; s.hpMul = (s.hpMul || plan.hpMul || 1) * (s.boss ? 1 + (tough - 1) * (plan.wave >= BUFF.lateFrom ? BUFF.bossLate : .5) : tough * hpK); }
    A.active.push(recov ? { k: 'veterans', txt: `scavengers regroup — no new adaptation, escalation held at +${Math.round((tough - 1) * 100)}%`, s: -1 }
      : { k: 'veterans', txt: `veterans +${Math.round((tough - 1) * 100)}% toughness${A.held === false ? ' (eased: your line buckled last wave)' : A.press >= .1 ? ' (your defence held — they escalate)' : ''}`, s: -1 });
    // positions + timing: members gather at their commander's edge point and march out together
    bySpec.forEach((list, k) => { const sp = specs[k]; const c = list[0] && list[0].cmd ? list[0] : S.find(s => s.cg === sp.id && s.cmd);
      if (!c) return; if (c.sector !== sp.sector) { c.sector = sp.sector; Object.assign(c, randomEdgePoint(sp.sector, W, H, R)); }
      const mem = list.filter(s => s !== c); const tMin = Math.min(c.t, ...mem.map(s => s.t)), tMax = Math.max(c.t, ...mem.map(s => s.t)), span = Math.max(.1, tMax - tMin);
      let t0 = tMin; if (sp.role === 'feint') t0 = Math.max(1, tMin - 6);
      c.t = +t0.toFixed(2);
      mem.forEach((s, i) => { s.cg = sp.id; s.sector = sp.sector; s.x = c.x + (R() - .5) * 3; s.y = c.y + (R() - .5) * 3; s.t = +(t0 + .4 + (s.t - tMin) / span * Math.min(9, span)).toFixed(2);
        s.crole = s.type === 'boneWhale' ? 'ram' : s.type === 'runner' ? 'skirm' : s.type === 'fatTank' ? 'shield' : s.type === 'spitter' ? 'rear' : 'line'; });
      sp.members = mem.length; sp.rams = mem.filter(s => s.crole === 'ram').length; });
    S.sort((a, b) => a.t - b.t);
    plan.total = S.length; plan.duration = Math.max(plan.duration || 0, ...S.map(s => s.t));
    const cnt = {}; S.forEach(s => { if (s.sector !== 'GRAVE') cnt[s.sector] = (cnt[s.sector] || 0) + 1; }); const en = S.filter(s => s.sector !== 'GRAVE').length;
    plan.warnings = Object.entries(cnt).map(([sector, n]) => ({ sector, count: n, intensity: n / Math.max(1, en), boss: S.some(s => s.boss && s.sector === sector) }));
    plan.cmd = { groups: specs, adapt: ad.map(a => a.k), rush: !!has('rush'), spread: !!has('spread') || !!has('scatter'), scatter: !!has('scatter'), warded: !!has('warded'), weak: has('weakside') ? has('weakside').s : -1, kz: has('killzone') ? has('killzone').s : -1, tough: plan.cmdTough, recovery: recov || null, suppressed: recov ? [] : (A.suppressed || []).slice() };
    if (plan.wave >= ARMY.start) shapeArmy(plan);
    return plan;
  }
  function shapeHerald(plan) {
    const A = adapt(), R = Math.random, S = plan.spawns, W = MW, H = MH;
    const pushable = s => s.sector !== 'GRAVE' && !s.boss && !FREE_TYPES.has(s.type) && !s.cg;
    const c = S.find(s => s.push && s.type === 'fatTank' && pushable(s)) || S.find(s => s.push && pushable(s)) || S.find(pushable); if (!c) return plan;
    const id = A.nid++; c.type = 'fatTank'; c.herald = 1; c.cmd = 1; c.cg = id; const sec = c.sector; Object.assign(c, randomEdgePoint(sec, W, H, R));
    const max = HERALD.size0 + HERALD.sizeW * (plan.wave - HSTART);
    let mem = S.filter(s => s !== c && s.push && pushable(s) && s.sector === sec); if (mem.length < max) mem = mem.concat(S.filter(s => s !== c && s.push && pushable(s) && s.sector !== sec && !mem.includes(s)));
    mem = mem.slice(0, max); const spec = { id, role: 'main', title: titleFor('herald', {}), sector: sec, members: mem.length, rams: 0, herald: true };
    const tMin = Math.min(c.t, ...mem.map(s => s.t)), tMax = Math.max(c.t, ...mem.map(s => s.t)), span = Math.max(.1, tMax - tMin); c.t = +tMin.toFixed(2);
    mem.forEach(s => { s.cg = id; s.sector = sec; s.x = c.x + (R() - .5) * 3; s.y = c.y + (R() - .5) * 3; s.t = +(tMin + .4 + (s.t - tMin) / span * Math.min(8, span)).toFixed(2);
      s.crole = s.type === 'runner' ? 'skirm' : s.type === 'fatTank' ? 'shield' : s.type === 'spitter' ? 'rear' : 'line'; });
    S.sort((a, b) => a.t - b.t); plan.total = S.length; plan.duration = Math.max(plan.duration || 0, ...S.map(s => s.t));
    let weak = -1; if (plan.wave >= HERALD.flankFrom) { const d = readDefence(), st = Array.from(d.str), mx = Math.max(...st), mn = Math.min(...st); if (mx > 0 && mn < mx * .5) weak = st.indexOf(mn); }
    A.active = [];
    plan.cmd = { groups: [spec], adapt: [], rush: false, spread: false, scatter: false, warded: false, weak, kz: -1, tough: 1, recovery: null, suppressed: [], herald: true };
    return plan;
  }
  API.shapeHerald = shapeHerald;
  // ---------------- runtime groups ----------------
  function specFor(id) { for (const e of G.emitters) { const c = e.plan && e.plan.cmd; if (c) { const s = c.groups.find(g => g.id === id); if (s) return { s, plan: e.plan }; } } return null; }
  function makeGroup(id, f0) {
    const f = f0 || specFor(id); if (!f) return null; const { s, plan } = f;
    const g = { id, role: s.role, title: s.title, sector: s.sector, expect: s.members, of: s.of || 0, kz: s.kz, wave: G.wave, cmd: null, members: [], state: 'muster', t: 0, dt: 0, ax: 0, ay: 0, hx: 0, hy: 1,
      form: 'column', herald: !!s.herald, spread: plan.cmd.spread ? 1.6 : 1, rush: plan.cmd.rush, scatter: plan.cmd.scatter, warded: plan.cmd.warded, weak: plan.cmd.weak, kzS: plan.cmd.kz, route: [], ri: 0, peak: 0, slots: null, tactics: [], retreated: false, target: null, scatterT: 0, wallT: null, tough: plan.cmd.tough || plan.cmdTough || 1, recov: !!plan.cmd.recovery };
    if (s.army) { g.army = s.army; g.arole = s.arole; g.spread = plan.cmd.spread ? 1.3 : 1; g.rush = s.arole === 'screen'; g.scatter = false; }
    groups.set(id, g); return g;
  }
  function attach(z, s) {
    if (!s.cg || !live()) return; let g = groups.get(s.cg) || makeGroup(s.cg); if (!g) return;
    if (s.cmd) { g.cmd = z; z.cmdG = g.id; z.cg = g.id; g.ax = z.x; g.ay = z.y; const B = G.base; if (B) { const d = Math.hypot(B.x - z.x, B.y - z.y) || 1; g.hx = (B.x - z.x) / d; g.hy = (B.y - z.y) / d; }
      if (s.marshal) { z.marshal = 1; if (s.boss) { z.maxHp *= ARMY.marshalHp; z.hp = z.maxHp; z.r *= 1.08; } else { z.captain = 1; z.maxHp *= 7 * ARMY.capMarshalHp; z.hp = z.maxHp; z.armor += 4; z.dmg *= 1.6; z.r *= 1.26; z.bounty *= 6; } z.cmdTitle = g.title; return; }
      if (s.subcap) { z.captain = 1; z.subcap = 1; z.maxHp *= 7 * ARMY.subHp; z.hp = z.maxHp; z.armor += 2; z.dmg *= 1.4; z.r *= 1.14; z.bounty *= 4; z.cmdTitle = g.title; return; }
      if (s.herald) { z.captain = 1; z.herald = 1; z.maxHp *= HERALD.hp; z.hp = z.maxHp; z.armor += HERALD.armor; z.dmg *= HERALD.hit; z.r *= 1.12; z.bounty *= 3; }
      else if (s.captain) { z.captain = 1; z.maxHp *= 7; z.hp = z.maxHp; z.armor += 3; z.dmg *= 1.6; z.r *= 1.18; z.bounty *= 6; }
      z.cmdTitle = g.title; return; }
    if (!g.cmd || !g.cmd.alive) { return; } // commander gone: stragglers fight on their own
    if (g.members.length >= MAX_MEMBERS + 30) return;
    z.cg = g.id; buff(z, g); z.crole = s.crole || 'line'; if (g.warded) { z.cward = 1; if (z.type === 'fatTank') z.armor += 2; }
    g.members.push(z); g.peak = Math.max(g.peak, g.members.length); g.slots = null;
  }
  function buff(z, g) { if (!z.cbuff) { const h = g && g.herald; z.cbuff = h ? HERALD.dmg : BUFF.dmg; z.cdef = h ? HERALD.def : BUFF.def; z.dmg *= z.cbuff; } }
  function unbuff(z) { if (z.cbuff) { z.dmg /= z.cbuff === 1 ? BUFF.dmg : z.cbuff; z.cbuff = 0; z.cdef = 0; } }
  function recruit(g, z, role) { if (g.members.length >= MAX_MEMBERS || z.cg || z.boss || z.elite || FREE_TYPES.has(z.type)) return; z.cg = g.id; buff(z, g); z.crole = role; if (g.warded) z.cward = 1; g.members.push(z); g.peak = Math.max(g.peak, g.members.length); g.slots = null; }
  function bark(g, text, col) {
    const el = document.getElementById('cmdBark'); if (el) { el.innerHTML = text; el.style.color = col || '#ffcf8a'; el.style.opacity = 1; el._t = 3.6; }
    if (g && g.cmd && g.cmd.alive) { g.barkTxt = text.replace(/<[^>]+>/g, ''); g.barkT = 3.2; }
    try { sfx('bossHorn'); } catch (e) {}
  }
  function tactic(g, k, text) { if (!g.tactics.includes(k)) g.tactics.push(k); lg(k, g); if (text) bark(g, text); }
  const nm = g => g.cmd && g.cmd.captain ? `The ${g.title}` : `The ${g.title}`;
  // route around the defence: points outside every tower's reach
  function stagePoint(sIdx, def, extra) { const B = G.base; const [ux, uy] = DVEC[sIdx]; const r = Math.max(380, def.rdef[sIdx] + (extra || 40));
    return { x: clamp(B.x + ux * r, 3 * T, WPX - 3 * T), y: clamp(B.y + uy * r, 3 * T, HPX - 3 * T) }; }
  function legPath(ax, ay, bx, by) { let p = []; try { p = findPath(ax, ay, bx, by); } catch (e) { p = []; } if (!p.length || dist(p[p.length - 1].x, p[p.length - 1].y, bx, by) > 3 * T) p.push({ x: bx, y: by }); return p; }
  function planRoute(g, toS, def, endPt) {
    const B = G.base, c = g.cmd; const fromS = angIdx(c.x - B.x, c.y - B.y); const pts = [];
    const dirn = ((toS - fromS + 8) % 8) <= 4 ? 1 : -1; let s = fromS; let guard = 0; const arcR = Math.max(...def.rdef) + 140;
    const curD = Math.hypot(c.x - B.x, c.y - B.y);
    while (s !== toS && guard++ < 8) { s = (s + dirn + 8) % 8; if (s === toS) break; const [ux, uy] = DVEC[s]; const r = Math.min(Math.max(arcR, 420), Math.max(curD * .95, def.rdef[s] + 160));
      pts.push({ x: clamp(B.x + ux * r, 3 * T, WPX - 3 * T), y: clamp(B.y + uy * r, 3 * T, HPX - 3 * T) }); }
    const st = endPt || stagePoint(toS, def, 60); pts.push(st);
    let route = [], px = c.x, py = c.y; for (const p of pts) { route = route.concat(legPath(px, py, p.x, p.y)); px = p.x; py = p.y; }
    g.route = route; g.ri = 0; g.stage = st; g.toS = toS;
  }
  function decide(g) {
    const B = G.base; if (!B || !g.cmd) return; const def = readDefence(); const c = g.cmd; const S0 = angIdx(c.x - B.x, c.y - B.y);
    g.def = def; const ram = g.members.some(m => m.alive && m.crole === 'ram');
    if (g.role === 'feint') { planRoute(g, S0, def); g.rush = true; tactic(g, 'feint', `${nm(g)} feints from the <b>${DNAME[DIRS[S0]].toUpperCase()}</b>!`); g.state = 'march'; return; }
    // choose a lane: spawn side and its neighbours, scored by tower strength (+walls) and detour length
    const smax = Math.max(1, ...def.str); let best = S0, bs = 1e18;
    for (const dS of [0, 1, -1, 2, -2, 3, -3]) { const s = (S0 + dS + 8) % 8; let sc = def.str[s] / smax + Math.abs(dS) * .16 + (ram ? 0 : def.walls[s] * .02);
      if (g.weak === s) sc -= .25; if (g.kzS === s) sc += .2; for (const o of groups.values()) if (o !== g && o.role === 'main' && o.toS === s && o.state !== 'done') sc += .12;
      if (sc < bs) { bs = sc; best = s; } }
    planRoute(g, best, def); g.state = 'march';
    const dd = secDiff(best, S0), where = DNAME[DIRS[best]];
    if (dd >= 2) tactic(g, 'flank', `${nm(g)} flanks <b>${where}</b>!`);
    else if (dd === 1) tactic(g, 'lane', `${nm(g)} shifts to the <b>${where}</b> approach`);
    else tactic(g, 'column', `${nm(g)} marches from the <b>${where}</b> in column`);
    if (g.weak === best) lg('weakside', g);
    // siege: rams + walls on that side -> shield wall in front of the rams, go for the wall/gate
    if (ram && def.walls[best] > 0) { g.siege = true; }
  }
  function nearestWall(g) { const B = G.base; let bb = null, bd = 1e18; const st = g.stage || { x: g.ax, y: g.ay };
    for (const b of buildings) { if (!b.alive || b.siegeEnemy || !(b.type === 'wall' || /gate/i.test(b.type))) continue; const d = dist(b.x, b.y, st.x, st.y); if (d < bd && d < 700) { bd = d; bb = b; } } return bb; }
  function nearestTarget(g) { let bb = null, bd = 1e18; for (const b of buildings) { if (!b.alive || b.siegeEnemy || b.type === 'wall' || b.type === 'ramp') continue; const d = dist(b.x, b.y, g.ax, g.ay); if (d < bd) { bd = d; bb = b; } } return bb || G.base; }
  function setHeading(g, tx, ty) { const dx = tx - g.ax, dy = ty - g.ay, d = Math.hypot(dx, dy); if (d > 1) { const nx = dx / d, ny = dy / d; g.hx += (nx - g.hx) * .25; g.hy += (ny - g.hy) * .25; const n = Math.hypot(g.hx, g.hy) || 1; g.hx /= n; g.hy /= n; } }
  // ---------------- formation slots ----------------
  function buildSlots(g) {
    const M = g.members.filter(z => z.alive && z.cg === g.id); g.members = M;
    const spBase = 28 * g.spread * (g.scatterT > 0 ? 1.7 : 1); const roles = { ram: [], skirm: [], shield: [], line: [], rear: [] };
    for (const z of M) (roles[z.crole] || roles.line).push(z);
    const out = new Map(); const form = g.form;
    const place = (list, cols, f0, sp, df) => { list.forEach((z, k) => { const row = Math.floor(k / cols), col = k % cols, inRow = Math.min(cols, list.length - row * cols);
      out.set(z, [f0 - row * (df || sp), (col - (inRow - 1) / 2) * sp]); }); return Math.ceil(list.length / cols); };
    if (g.arole === 'screen' && form !== 'column') { // skirmish screen: a loose, wide double line
      const L = M.filter(z => z !== g.cmd), cols = Math.max(4, Math.ceil(L.length / 2)); place(L, cols, spBase * 2.2, spBase * 1.75, spBase * 1.3);
    } else if (g.army && form === 'line') { // army block: shield wall in front, line, rear ranks, all the same width; runners on the flanks
      const fl = roles.skirm.slice(0, 16), core = roles.shield.concat(roles.line, roles.skirm.slice(16), roles.ram, roles.rear).filter(z => z !== g.cmd), cols = clamp(Math.round(Math.sqrt(core.length * 2.2)), 6, 18);
      place(core, cols, spBase * 1.6, spBase); const width = cols * spBase;
      fl.forEach((z, k) => { const side = k % 2 ? 1 : -1, j = Math.floor(k / 2), row = Math.floor(j / 2), file = j % 2; out.set(z, [spBase * (1.6 - row), side * (width / 2 + spBase * (1.3 + file))]); });
    } else if (form === 'column') {
      const core = roles.shield.concat(roles.line, roles.ram, roles.rear); const cols = clamp(Math.round(Math.sqrt(core.length / 3)), 3, 7);
      place(core, cols, -spBase * 1.2, spBase);
      roles.skirm.forEach((z, k) => { const side = k % 2 ? 1 : -1, row = Math.floor(k / 2); out.set(z, [-row * spBase * 1.6, side * (cols / 2 + 2.4) * spBase]); });
    } else {
      // line / wedge / shield: engage formations facing the target
      const front = form === 'shield' ? roles.shield.concat(roles.line) : roles.shield.concat(roles.line);
      const cols = clamp(Math.round(Math.sqrt(front.length * 3)), 5, 16);
      if (form === 'wedge') { let k = 0, row = 0; while (k < front.length) { const n = 2 * row + 1; for (let j = 0; j < n && k < front.length; j++, k++) out.set(front[k], [spBase * (2.2 - row * .9), (j - (n - 1) / 2) * spBase]); row++; } }
      else { const rows = place(front, cols, spBase * (form === 'shield' ? 3 : 2), form === 'shield' ? spBase * .85 : spBase); }
      const width = cols * spBase;
      roles.ram.forEach((z, k) => out.set(z, [spBase * .3, (k - (roles.ram.length - 1) / 2) * spBase * 2.4]));
      roles.rear.forEach((z, k) => out.set(z, [-spBase * 2.4 - Math.floor(k / 8) * spBase, ((k % 8) - 3.5) * spBase]));
      roles.skirm.forEach((z, k) => { const side = k % 2 ? 1 : -1, row = Math.floor(k / 2); out.set(z, [spBase * (1.5 - row * .9), side * (width / 2 + spBase * 2.3)]); });
    }
    g.slots = out; g.slotT = .3;
  }
  function slotPos(g, z) { const o = g.slots && g.slots.get(z); if (!o) return null; const nx = -g.hy, ny = g.hx; return [g.ax + g.hx * o[0] + nx * o[1], g.ay + g.hy * o[0] + ny * o[1]]; }
  function pace(g, lead) { const c = g.cmd; const wm = Math.min(1.35, 1 + .015 * (G.wave - 1)); let p = Math.max(.75 * SPD * wm, (c ? c.spd0 || c.spd : 0)); if (g.rush) p *= 1.2; if (g.charge) p *= ARMY.chargeSpd; const B = G.base;
    if (B && !(c && c.vis) && Math.hypot(g.ax - B.x, g.ay - B.y) > 850) p *= 1.5; if (g.state === 'retreat') p *= 1.2; else if (lead && (g.state === 'march' || g.state === 'advance')) p *= g.coh < .4 ? .35 : g.coh < .65 ? .7 : 1; return p; }
  // ---------------- per-group tick (5 Hz decisions, anchor every frame) ----------------
  function groupTick(g, dt) {
    const c = g.cmd; g.t += dt; g.barkT = Math.max(0, (g.barkT || 0) - dt); if (g.raiseT > 0) g.raiseT -= dt; g.scatterT = Math.max(0, g.scatterT - dt);
    if (!c || !c.alive) { if (g.state !== 'done' && g.state !== 'broken') breakGroup(g, c); return; }
    g.ax = c.x; g.ay = c.y; g.slotT = (g.slotT || 0) - dt; if (!g.slots || g.slotT <= 0) buildSlots(g);
    const alive = g.members.length; g.dt -= dt; if (g.dt > 0) return; g.dt = .2;
    if (g.slots && alive) { let ok = 0, n = 0; for (const z of g.members) { if (z.cfight > G.time) continue; n++; const p = slotPos(g, z); if (p && Math.abs(z.x - p[0]) + Math.abs(z.y - p[1]) < 110) ok++; } g.coh = n ? ok / n : 1; } else g.coh = 1;
    if (g.army && armyGroupTick(g)) return;
    if (g.state === 'muster') { const spawned = alive + (g.lost || 0); if (spawned >= g.expect * .7 || g.t > 10 || (g.expect === 0 && g.t > 1.5)) decide(g); return; }
    if (g.state === 'march') { if (g.ri >= g.route.length) { g.state = 'mass'; g.massT = 0; g.form = g.siege ? 'shield' : (g.rush ? 'wedge' : 'line');
        if (g.role === 'feint' || g.rush) { startAdvance(g); return; }
        tactic(g, 'mass', `${nm(g)} masses out of range in the <b>${DNAME[DIRS[g.toS]]}</b>…`); g.slots = null; } return; }
    if (g.state === 'mass') { g.massT += .2; let ready = 0; for (const z of g.members) { const p = slotPos(g, z); if (p && dist(z.x, z.y, p[0], p[1]) < 60) ready++; }
      const frac = alive ? ready / alive : 1; let wait = g.massT < 3 || (frac < .75 && g.massT < 9);
      const feint = [...groups.values()].find(o => o.role === 'feint' && o.of === g.id && o.state !== 'done');
      if (feint && !(feint.state === 'engage' && feint.engT > 5) && feint.state !== 'broken' && g.massT < 18) wait = true;
      const ally = [...groups.values()].find(o => o !== g && o.role === 'main' && o.wave === g.wave && (o.state === 'march' || o.state === 'mass' || o.state === 'muster') && secDiff(o.toS ?? 0, g.toS) >= 3);
      if (ally && g.massT < 14 && ally.state !== 'mass') wait = true; else if (ally && ally.state === 'mass' && !g.pincer) { g.pincer = ally.pincer = true; tactic(g, 'pincer', `Pincer! ${nm(g)} and the ${ally.title} strike together`); }
      if (!wait) { if (feint) tactic(g, 'mainbody', `The ${g.title}'s main body hits the <b>${DNAME[DIRS[g.toS]].toUpperCase()}</b>!`); startAdvance(g); } return; }
    if (g.state === 'advance') { const tg = g.target; if (!tg || !tg.alive) { g.target = g.siege ? nearestWall(g) || nearestTarget(g) : nearestTarget(g); }
      let fighting = 0; for (const z of g.members) if (z.cfight > G.time) fighting++;
      const d = g.target ? rectDist(g.ax, g.ay, g.target) : 0; g.advT = (g.advT || 0) + .2;
      if (g.siege) { if (!g.wallT || !g.wallT.alive) { g.wallT = nearestWall(g); if (!g.wallT) { release(g); return; } }
        if (g.advT > 40) release(g); return; }
      if (d < 110 || fighting > alive * .25 || g.advT > 30 || c.stuck > 2) release(g); return; }
    if (g.state === 'engage') { g.engT = (g.engT || 0) + .2;
      if (!g.retreated && g.role === 'main' && c.type !== 'rotKing' && !c.captain && g.peak >= 30 && alive >= 8 && alive < g.peak * .35 && c.hp < c.maxHp * .45 && g.engT > 6) startRetreat(g); return; }
    if (g.state === 'retreat') { g.retT += .2; const st = g.stage;
      if (dist(c.x, c.y, st.x, st.y) < 60 || g.retT > 14) { g.regT = (g.regT || 0) + .2; c.hp = Math.min(c.maxHp, c.hp + c.maxHp * .02 * .2);
        if (g.regT < 1) { let n = 0; hashQuery(zh, c.x, c.y, 320, o => { if (n < 30 && o.alive && !o.cg && !o.boss && !o.elite && o.rise <= 0 && !FREE_TYPES.has(o.type)) { recruit(g, o, o.type === 'runner' ? 'skirm' : o.type === 'fatTank' ? 'shield' : 'line'); n++; } }); }
        if (g.regT > 6) { tactic(g, 'reform', `${nm(g)} returns to the attack!`); startAdvance(g); } } return; }
  }
  function startAdvance(g) { g.state = 'advance'; g.advT = 0; g.form = g.siege ? 'shield' : (g.rush || g.role === 'feint' ? 'wedge' : 'line'); g.slots = null;
    if (g.siege) { g.wallT = nearestWall(g); if (g.wallT) tactic(g, 'siege', `${nm(g)} brings rams against your wall — shield wall forward!`); else g.siege = false; }
    g.target = g.siege ? g.wallT : nearestTarget(g);
    if (g.rush && g.role !== 'feint') tactic(g, 'rush', `${nm(g)} rushes your towers!`);
    else if (!g.siege && g.role !== 'feint') tactic(g, 'charge', `${nm(g)} charges!`); }
  function release(g) { g.state = 'engage'; g.engT = 0; g.slots = null; lg('engage', g); }
  function startRetreat(g) { const B = G.base, c = g.cmd; g.retreated = true; g.state = 'retreat'; g.retT = 0; g.regT = 0; g.form = 'column'; g.slots = null;
    const def = readDefence(); const s = angIdx(c.x - B.x, c.y - B.y); g.stage = stagePoint(s, def, 160); g.route = legPath(c.x, c.y, g.stage.x, g.stage.y); g.ri = 0;
    tactic(g, 'retreat', `${nm(g)} pulls back to regroup!`); }
  function breakGroup(g, c) {
    const was = g.state; g.state = g.members.length ? 'broken' : 'done'; lg('broken', g);
    const x = c ? c.x : g.ax, y = c ? c.y : g.ay; let n = 0;
    for (const z of g.members) { if (!z.alive) continue; z.cg = 0; unbuff(z); disorg(z); if (dist(z.x, z.y, x, y) < 420) { z.fearT = .6 + Math.random() * .7; z.fx = x; z.fy = y; n++; } }
    if (c && !c.alive) dropBanner(g, c);
    g.members = [];
    if (was !== 'done') bark(null, `${nm(g)} has fallen — ${n ? 'the horde panics!' : 'its warband scatters'}`, '#9fe36d');
    g.state = 'done';
  }
  // ---------------- disorganised troops ----------------
  const disorgList = [];
  function disorg(z) { if (z.disorgU > G.time) { z.disorgU = G.time + DISORG.t; return; } z.disorgU = G.time + DISORG.t; z.dsSpd = z.spd; z.dsDmg = z.dmg; z.spd *= DISORG.spd; z.dmg *= DISORG.dmg; disorgList.push(z); }
  function undisorg(z) { if (z.dsSpd != null) { z.spd = z.dsSpd; z.dmg = z.dsDmg; } z.dsSpd = z.dsDmg = null; z.disorgU = 0; }
  function disorgTick() { for (let i = disorgList.length - 1; i >= 0; i--) { const z = disorgList[i]; if (!z.alive || !(z.disorgU > G.time)) { if (z.alive) undisorg(z); disorgList.splice(i, 1); } } }
  // ---------------- bounty ----------------
  const fx = API.fx = [];
  const kindOf = (g, c) => c && c.marshal ? 'marshal' : g.herald ? 'herald' : g.role === 'feint' ? 'feint' : c && c.captain ? 'captain' : 'boss';
  function bountyFor(g, c, w) { const k = kindOf(g, c), m = BOUNTY[k], f = .6 + .4 * Math.max(1, g.tough || 1);
    return { kind: k, gold: Math.round((BOUNTY.gold0 + BOUNTY.goldW * w) * f * m / 5) * 5, souls: Math.round((BOUNTY.soul0 + BOUNTY.soulW * w) * f * m) }; }
  API.bountyFor = bountyFor;
  function payBounty(g, c) {
    const A = adapt(), w = G.wave, b = bountyFor(g, c, w), Bt = A.bounty || (A.bounty = { kills: 0, gold: 0, souls: 0, tokens: 0, relics: 0 });
    G.gold += b.gold; G.souls = (G.souls || 0) + b.souls; Bt.kills++; Bt.gold += b.gold; Bt.souls += b.souls;
    let tok = false, relic = null;
    if (b.kind !== 'feint' && b.kind !== 'herald') { A.noTok = (A.noTok || 0) + 1; if (Math.random() < BOUNTY.tok[b.kind] || A.noTok >= BOUNTY.tok.pity) { tok = true; A.noTok = 0; A.tok = (A.tok || 0) + 1; Bt.tokens++; } }
    if (Math.random() < BOUNTY.relic[b.kind]) { try { const tier = Math.min(5, 1 + Math.floor(w / 6)); relic = makeItem(GEAR[Math.floor(Math.random() * GEAR.length)], Math.random() < .25 ? 3 : 2, lootPower(tier)); dropItem(relic, c.x, c.y); Bt.relics++; } catch (e) { relic = null; } }
    fx.push({ k: 'bounty', x: c.x, y: c.y, t: 0, dur: 1.6, r: c.r || 20 });
    try { toast(`⚑ ${g.title}'s banner taken — <b style="color:#ffd76a">${b.gold} gold</b> · <b style="color:#c9e6ff">${b.souls} souls</b>${tok ? ' · <b style="color:#e8dcc0">free tower upgrade</b>' : ''}${relic ? ` · relic: <b>${relic.name}</b>` : ''}`, '#d9c08a'); } catch (e) {}
    try { sfx('coin'); } catch (e) {}
    lg('bounty', g, { gold: b.gold, souls: b.souls, tok, relic: !!relic }); return Object.assign(b, { tok, relic: relic ? relic.name : null });
  }
  API.payBounty = payBounty;
  function dropBanner(g, c) { fx.push({ k: 'fall', x: c.x, y: c.y, r: c.r || 20, t: 0, dur: 2.4, role: g.role, recov: !!g.recov, dir: Math.random() < .5 ? -1 : 1 }); }
  // ---------------- member steering ----------------
  function steer(z, dt) {
    const g = groups.get(z.cg); if (!g || g.state === 'done' || g.state === 'broken' || g.state === 'engage') { if (g && g.state === 'engage') return false; z.cg = 0; unbuff(z); return false; }
    if (z.rise > 0 || z.stunT > 0 || z.fearT > 0 || z.mad || z.madAgg || z.burrow) return false;
    if (z.cmdG && g.state === 'advance' && g.siege) { if (!g.army) return false; // army siege master: directs from just behind the rams
      const ram = g.members.find(m => m.alive && m.crole === 'ram'), b = g.wallT; if (!ram || !b || !b.alive) return false;
      const dx = b.x - ram.x, dy = b.y - ram.y, d = Math.hypot(dx, dy) || 1, tx = ram.x - dx / d * 70, ty = ram.y - dy / d * 70;
      if (dist(z.x, z.y, tx, ty) > 12) { const s0 = z.spd; z.spd = pace(g) * 1.1; zMove(z, tx, ty, dt); z.spd = s0; } else { z.vx = z.vy = 0; z.face = Math.atan2(dy, dx); } return true; }
    // housekeeping that the normal update would have done
    z.flash = Math.max(0, z.flash - dt); if (z.late) lateTick(z, dt); if (z.slowT > 0) z.slowT -= dt; z.lunge = Math.max(0, (z.lunge || 0) - dt);
    if (z.boss) bossAbilities(z, dt);
    if (!z.alive) return true;
    // contact: fight what is in reach, then fall back into formation
    z.cnT = (z.cnT || 0) - dt; if (z.cnT <= 0) { z.cnT = .2 + Math.random() * .1; const R = z.def.ranged ? z.def.ranged.range * T : 70; const u = nearestU(z.x, z.y, z.cmdG ? 90 : R);
      z.cnear = !!u || (g.state === 'advance' && !!adjBuilding(z)); if (z.cnear) z.cfight = G.time + 1.5; }
    if (z.cnear) return false;
    if (z.cmdG) { // the commander walks the route; the formation follows
      const sp0 = z.spd; z.spd = pace(g, true);
      try {
        if (g.state === 'muster' || g.state === 'mass' || g.state === 'hold' || (g.state === 'retreat' && g.ri >= g.route.length)) { const B = G.base; if (B) setHeading(g, B.x, B.y); z.vx = z.vy = 0; z.face = Math.atan2(g.hy, g.hx); if (g.state === 'mass' && g.target === undefined) {} return true; }
        if (g.state === 'march' || g.state === 'retreat') { const p = g.route[g.ri]; if (!p) return true; if (dist(z.x, z.y, p.x, p.y) < 24) { g.ri++; return true; }
          if (z.stuck > 1.5) { z.stuck = 0; g.route.splice(g.ri, 0, ...legPath(z.x, z.y, p.x, p.y).slice(0, -1)); }
          setHeading(g, p.x, p.y); zMove(z, p.x, p.y, dt); return true; }
        if (g.state === 'advance') { const tg = g.target || G.base; if (!tg) return true; setHeading(g, tg.x, tg.y); z.spd = pace(g, true) * (g.role === 'feint' || g.rush ? 1 : .9);
          if (!tg.pseudo && rectDist(z.x, z.y, tg) <= z.r + 6) { zAttack(z, tg, dt); return true; } if (z.stuck > 1) return false; zMove(z, tg.x, tg.y, dt); return true; }
      } finally { z.spd = sp0; }
      return true;
    }
    // siege: rams hammer the target wall, the shield wall stands in front of them
    if (g.state === 'advance' && g.siege && g.wallT && g.wallT.alive) {
      if (z.crole === 'ram') { const b = g.wallT; if (rectDist(z.x, z.y, b) <= z.r + 6) { zAttack(z, b, dt); return true; } const s0 = z.spd; z.spd = Math.max(z.spd, pace(g) * .8); zMove(z, b.x, b.y, dt); z.spd = s0; return true; }
      const ram = g.members.find(m => m.crole === 'ram' && m.alive); const b = g.wallT;
      if (ram) { const dx = b.x - ram.x, dy = b.y - ram.y, d = Math.hypot(dx, dy) || 1; const o = g.slots && g.slots.get(z) || [40, 0]; const lat = o[1], fw = Math.min(d - 30, 60 + (o[0] > 0 ? o[0] * .4 : 0));
        const tx = ram.x + dx / d * fw - dy / d * lat * .8, ty = ram.y + dy / d * fw + dx / d * lat * .8; if (dist(z.x, z.y, tx, ty) > 8) { const s0 = z.spd; z.spd = Math.max(z.spd, pace(g)); zMove(z, tx, ty, dt); z.spd = s0; } else { z.vx = z.vy = 0; z.face = Math.atan2(dy, dx); } return true; }
      return false;
    }
    const p = slotPos(g, z); if (!p) return false;
    const d = dist(z.x, z.y, p[0], p[1]);
    if (z.stuck > 1.2) { z.cunst = 1; z.stuck = 0; } if (z.cunst > 0) { z.cunst -= dt; zFlow(z, dt); return true; }
    if (d < 5) { z.vx = z.vy = 0; z.face = Math.atan2(g.hy, g.hx); return true; }
    const P = pace(g); const s0 = z.spd; z.spd = d > 90 ? P * 1.7 : d > 30 ? P * 1.3 : Math.min(P * 1.05, Math.max(P * .6, d * 3));
    try { zMove(z, p[0], p[1], dt); } finally { z.spd = s0; }
    return true;
  }
  // ---------------- v5.8.8 Horde Marshal army (wave 20+) ----------------
  // Plan: the commander groups shapePlan made are re-cut into formations under one Marshal. Runtime: an army-level phase
  // machine (muster -> deploy -> siege -> charge) gives orders; formation groups only march, hold, advance or engage.
  const PRI = { rotKing: 5, gravelord: 4, plagueMother: 3, abomination: 2, bruteMini: 1 };
  const AROLE_TITLE = { line: 'Horde Marshal', siege: 'Siege Master', wing: 'Wing Captain', screen: 'Skirmish Captain' };
  const armiesData = () => G.cmdArmies || (G.cmdArmies = {});
  function shapeArmy(plan) {
    const S = plan.spawns, A = adapt(), R = Math.random, W = MW, H = MH, recov = !!(plan.cmd && plan.cmd.recovery);
    const okInf = s => s.sector !== 'GRAVE' && !s.boss && !s.late && !FREE_TYPES.has(s.type) && s.type !== 'boneWhale';
    let inf = S.filter(s => (s.push || s.cg) && okInf(s));
    if (inf.length < ARMY.minPool) { // dog waves: part of the pack is replaced by the Marshal's infantry
      const hd = S.filter(s => s.push && s.type === 'hound' && !s.boss), n = Math.round(hd.length * ARMY.dogConv), mix = ['shambler', 'shambler', 'shambler', 'runner', 'runner', 'fatTank', 'spitter', 'spitter'];
      for (let i = 0; i < n; i++) hd[i].type = mix[i % mix.length]; plan.armyConv = n; inf = S.filter(s => (s.push || s.cg) && okInf(s)); }
    if (inf.length < ARMY.minPool) return plan;
    for (const s of S) { if (s.cg) delete s.cg; if (s.cmd) delete s.cmd; if (s.captain && !s.boss) delete s.captain; delete s.crole; }
    const fronts = plan.fronts && plan.fronts.length ? plan.fronts : (plan.sectors || ['N']), front = fronts[0], wingFront = fronts[1] || front;
    const four = !recov && (plan.wave >= ARMY.four || inf.length >= 120);
    const taken = new Set(), take = (pred, n) => { const out = []; for (const s of inf) { if (out.length >= n) break; if (!taken.has(s) && pred(s)) { taken.add(s); out.push(s); } } return out; };
    const bosses = S.filter(s => s.boss && !FREE_TYPES.has(s.type) && s.sector !== 'GRAVE').sort((a, b) => (PRI[b.type] || 0) - (PRI[a.type] || 0));
    // siege column: rams + Fat Tank shield wall + haulers + sappers
    const walls = readDefence().wallN, ramsN = (plan.wave >= ARMY.ramsLateFrom ? ARMY.ramsLate : ARMY.rams) + (walls >= ARMY.wallsMore ? 1 : 0) + (plan.cmd && plan.cmd.adapt && plan.cmd.adapt.includes('siege') ? 1 : 0), proto = inf[0];
    const rams = S.filter(s => s.type === 'boneWhale' && s.sector !== 'GRAVE').slice(0, ramsN);
    while (rams.length < ramsN) { const r = { t: proto.t, type: 'boneWhale', sector: front, x: 0, y: 0, hpMul: proto.hpMul, spdMul: 1, push: 1 }; S.push(r); rams.push(r); }
    const sappers = S.filter(s => s.type === 'sapper' && s.push && s.sector !== 'GRAVE').slice(0, ARMY.cap.sappers);
    const shield = take(s => s.type === 'fatTank', ARMY.shield);
    const haul = take(s => s.type === 'shambler', ARMY.haul); if (haul.length < ARMY.haul) haul.push(...take(s => s.type !== 'runner', ARMY.haul - haul.length));
    // skirmish screen: runners / exploders (topped up from shamblers)
    const screen = take(s => s.type === 'runner' || s.type === 'exploder', ARMY.cap.screen);
    if (screen.length < 12) { const ex = take(s => s.type === 'shambler', 12 - screen.length); ex.forEach(s => { s.type = 'runner'; }); screen.push(...ex); }
    const restN = inf.length - taken.size, wing = four ? take(() => true, Math.min(ARMY.cap.wing, Math.round(restN * .3))) : [];
    const line = take(() => true, ARMY.cap.line);
    if (line.length < 8) return plan;
    const id0 = A.nid++, used = {}, specs = [], lists = [];
    const lead = (list, s) => { if (s) { const i = list.indexOf(s); if (i >= 0) list.splice(i, 1); return s; } const c = list.find(x => x.type === 'fatTank') || list[0]; list.splice(list.indexOf(c), 1); c.type = 'fatTank'; c.captain = 1; return c; };
    const mk = (arole, list, leader, sector) => { const id = A.nid++; leader.cg = id; leader.cmd = 1; if (arole === 'line') leader.marshal = 1; else if (!leader.boss) leader.subcap = 1; leader.sector = sector;
      const title = arole === 'line' ? AROLE_TITLE.line : titleFor(arole, used) || AROLE_TITLE[arole];
      specs.push({ id, role: 'army', arole, army: id0, title, sector, members: list.length, rams: list.filter(s => s.type === 'boneWhale').length, boss: !!leader.boss, ltype: leader.type }); lists.push([leader, list]); };
    TITLES.siege = TITLES.siege || ['Siege Master', 'Ram Master']; TITLES.wing = TITLES.wing || ['Wing Captain', 'Flank Captain']; TITLES.screen = TITLES.screen || ['Skirmish Captain', 'Screen Captain'];
    const marshal = lead(line, bosses[0]), siegeL = lead(shield.length ? shield : haul);
    const siegeList = rams.concat(shield, haul, sappers);
    mk('siege', siegeList, siegeL, front); mk('line', line, marshal, front);
    if (screen.length >= 6) mk('screen', screen, lead(screen), front); else line.push(...screen);
    if (wing.length >= 10) mk('wing', wing, lead(wing, bosses[1]), wingFront); else line.push(...wing);
    // positions and timing: screen first, then the siege column, the Marshal's battle line, the wing
    const all = lists.flatMap(([c, l]) => [c, ...l]); let t0 = Math.min(...all.map(s => s.t)); const order = { screen: 0, siege: 1.2, line: 2.6, wing: 3.6 };
    lists.forEach(([c, list], k) => { const sp = specs[k]; Object.assign(c, randomEdgePoint(sp.sector, W, H, R)); c.sector = sp.sector; const st = +(t0 + order[sp.arole]).toFixed(2); c.t = st;
      list.forEach((s, i) => { s.cg = sp.id; s.sector = sp.sector; s.x = c.x + (R() - .5) * 3; s.y = c.y + (R() - .5) * 3; s.t = +(st + .3 + i / Math.max(1, list.length) * Math.min(8, 2 + list.length * .06)).toFixed(2);
        s.crole = sp.arole === 'siege' ? (s.type === 'boneWhale' ? 'ram' : s.type === 'sapper' ? 'sapper' : s.type === 'fatTank' ? 'shield' : 'line') : s.type === 'runner' && sp.arole !== 'screen' ? 'skirm' : s.type === 'fatTank' ? 'shield' : s.type === 'spitter' ? 'rear' : 'line'; });
      sp.members = list.length; });
    S.sort((a, b) => a.t - b.t); plan.total = S.length; plan.duration = Math.max(plan.duration || 0, ...S.map(s => s.t));
    const cnt = {}; S.forEach(s => { if (s.sector !== 'GRAVE') cnt[s.sector] = (cnt[s.sector] || 0) + 1; }); const en = S.filter(s => s.sector !== 'GRAVE').length;
    plan.warnings = Object.entries(cnt).map(([sector, n]) => ({ sector, count: n, intensity: n / Math.max(1, en), boss: S.some(s => s.boss && s.sector === sector) }));
    plan.cmd.groups = specs; plan.cmd.army = { id: id0, front, wingFront, n: specs.length, recov, sizes: Object.fromEntries(specs.map(s => [s.arole, s.members + 1])) };
    lg('army', null, { n: specs.length, sizes: plan.cmd.army.sizes });
    return plan;
  }
  API.shapeArmy = shapeArmy;
  // ---- runtime ----
  const liveG = g => !!(g && g.cmd && g.cmd.alive && g.state !== 'done' && g.state !== 'broken');
  function armyOf(g) { const D = armiesData(); let a = D[g.army]; if (!a) { const f = specFor(g.id); const ac = f && f.plan.cmd.army;
      a = D[g.army] = { id: g.army, wave: G.wave, phase: 'muster', t: 0, pt: 0, axis: -1, wingS: -1, flank: 0, breach: null, ids: {}, specs: f ? f.plan.cmd.groups.map(s => Object.assign({}, s)) : [], weak: f ? f.plan.cmd.weak : -1, front: ac ? ac.front : g.sector, n: ac ? ac.n : 0, peak: 0, chargeN: 0, reformed: 0, probed: 0, reserved: 0, lineN0: 0, siegePeak: 0, why: '', siegeT: 0 }; }
    a.ids[g.arole] = g.id; return a; }
  const armyGroups = a => { const o = {}; for (const k in a.ids) { const g = groups.get(a.ids[k]); if (g && g.army === a.id) o[k] = g; } return o; };
  const armyAlive = a => { let n = 0; for (const g of Object.values(armyGroups(a))) if (liveG(g)) n += 1 + g.members.length; return n; };
  const armyMarshal = a => { const g = groups.get(a.ids.line); return g && g.army === a.id ? g : null; };
  const W2 = s => DNAME[DIRS[s]];
  function centre(txt, show) { ensureUI(); const el = document.getElementById('cmdIntelC'); if (!el) return; el.innerHTML = txt; el._d = .05; el._t = show || 3.8; el.style.opacity = 0; API.lastIntelC = txt.replace(/<[^>]+>/g, ''); }
  // stage points on an arbitrary bearing, outside every tower's reach along that ray
  function stageAt(ang, def, extra) { const B = G.base, ux = Math.cos(ang), uy = Math.sin(ang); let rd = 360;
    for (let d = 120; d <= 1050; d += 50) { const px = B.x + ux * d, py = B.y + uy * d; for (const t of def.tw) { const dx = px - t.x, dy = py - t.y; if (dx * dx + dy * dy < t.R * t.R) { rd = Math.max(rd, d + 60); break; } } }
    const r = Math.max(380, rd + extra); return { x: clamp(B.x + ux * r, 3 * T, WPX - 3 * T), y: clamp(B.y + uy * r, 3 * T, HPX - 3 * T) }; }
  const secAng = s => -Math.PI / 2 + s * Math.PI / 4;
  function sendTo(g, s, def, pt) { planRoute(g, s, def, pt); g.state = 'march'; g.form = 'column'; g.slots = null; g.holdPt = pt; }
  function chooseAxis(a, M, def) { const B = G.base, c = M.cmd, S0 = angIdx(c.x - B.x, c.y - B.y); const smax = Math.max(1, ...def.str); let best = S0, bs = 1e18;
    for (const dS of [0, 1, -1, 2, -2]) { const s = (S0 + dS + 8) % 8; let sc = def.str[s] / smax + Math.abs(dS) * .16; if (a.weak === s) sc -= .25; if (sc < bs) { bs = sc; best = s; } } return best; }
  function deploy(a) { const F = armyGroups(a), M = F.line, B = G.base; if (!B) return; const def = readDefence(); a.phase = 'deploy'; a.pt = 0;
    a.axis = M && M.cmd ? chooseAxis(a, M, def) : secIdx(a.front); const ang = secAng(a.axis);
    if (F.siege && liveG(F.siege)) sendTo(F.siege, a.axis, def, stageAt(ang, def, ARMY.stage.siege));
    if (M && liveG(M)) sendTo(M, a.axis, def, stageAt(ang, def, ARMY.stage.line));
    if (F.screen && liveG(F.screen)) sendTo(F.screen, a.axis, def, stageAt(ang + ARMY.lat.screen, def, ARMY.stage.screen));
    if (F.wing && liveG(F.wing)) { const alt = [2, -2].map(d => (a.axis + d + 8) % 8).sort((x, y) => def.str[x] - def.str[y]);
      a.flank = (a.weak >= 0 && secDiff(a.weak, a.axis) >= 2) || Math.random() < ARMY.flankP ? 1 : 0; a.wingS = a.flank ? (a.weak >= 0 && secDiff(a.weak, a.axis) >= 2 ? a.weak : alt[0]) : a.axis;
      F.wing.arole2 = a.flank ? 'flank' : 'reserve'; sendTo(F.wing, a.wingS, def, a.flank ? stageAt(secAng(a.wingS), def, ARMY.stage.wing) : stageAt(ang + ARMY.lat.reserve, def, ARMY.stage.reserve)); }
    const n = Object.values(F).filter(liveG).length; a.n = n;
    lg('deploy', M, { axis: DIRS[a.axis], flank: a.flank, n });
    bark(M, `The Horde Marshal deploys ${n} formations against your <b>${W2(a.axis).toUpperCase()}</b>${F.wing && a.flank ? ` — a wing swings <b>${W2(a.wingS)}</b>` : ''}`); }
  function siegeTarget(g, a) { const st = g.holdPt || { x: g.ax, y: g.ay }; let bb = null, bd = 1e18;
    for (const b of buildings) { if (!b.alive || b.siegeEnemy || !(b.type === 'wall' || /gate/i.test(b.type))) continue; const d = dist(b.x, b.y, st.x, st.y) - (/gate/i.test(b.type) ? 120 : 0); if (d < bd && d < 760) { bd = d; bb = b; } }
    if (bb) return bb; bd = 1e18; for (const b of buildings) { if (!b.alive || b.siegeEnemy || b.type === 'wall' || b.type === 'ramp') continue; const d = dist(b.x, b.y, st.x, st.y); if (d < bd) { bd = d; bb = b; } } return bb || G.base; }
  function armyAdvance(g, tg, form, k) { g.state = 'advance'; g.advT = 0; g.form = form; g.slots = null; g.target = tg; g.charge = k === 'charge' ? 1 : 0; lg(k, g); }
  function startSiege(a) { const F = armyGroups(a), g = F.siege, M = F.line; a.phase = 'siege'; a.pt = 0; a.siegeT = G.time; a.lineN0 = M ? M.members.length : 0;
    if (!liveG(g)) { lg('siege', M, { none: 1 }); return; }
    const tg = siegeTarget(g, a); g.siege = true; g.wallT = tg; a.siegeB = { x: tg.x, y: tg.y, wall: tg.type === 'wall' || /gate/i.test(tg.type) }; a.siegePeak = g.members.length;
    for (const z of g.members.slice()) if (z.crole === 'sapper' && z.alive) { z.cg = 0; g.members.splice(g.members.indexOf(z), 1); } // sappers run ahead on their own
    armyAdvance(g, tg, 'shield', 'siege');
    const what = /gate/i.test(tg.type) ? 'gate' : tg.type === 'wall' ? 'wall' : 'towers';
    centre(`⚔ The Horde Marshal sends the rams against your <b>${W2(a.axis)}</b> ${what} — his army holds in ranks`); try { sfx('bossHorn'); } catch (e) {} }
  function charge(a, why) { const F = armyGroups(a), M = F.line; if (a.phase === 'charge') return; a.phase = 'charge'; a.pt = 0; a.why = why; a.chargeN = armyAlive(a); a.chargeAt = Math.round(G.time - (a.siegeT || G.time));
    const B = G.base; const tp = a.breach || (F.siege && F.siege.wallT && F.siege.wallT.alive ? { x: F.siege.wallT.x, y: F.siege.wallT.y } : a.siegeB) || { x: B.x, y: B.y };
    const pseudo = p => ({ x: p.x, y: p.y, tx: p.x / T - .5, ty: p.y / T - .5, size: 1, alive: true, pseudo: 1 });
    if (liveG(M)) { armyAdvance(M, pseudo(tp), 'line', 'charge'); M.raiseT = 2.2; fx.push({ k: 'horn', x: M.cmd.x, y: M.cmd.y, t: 0, dur: 1.8, r: M.cmd.r || 24 }); }
    if (F.wing && liveG(F.wing) && a.flank) armyAdvance(F.wing, nearestTarget(F.wing), 'wedge', 'charge');
    if (F.screen && liveG(F.screen) && (F.screen.state === 'hold' || F.screen.state === 'march')) armyAdvance(F.screen, nearestTarget(F.screen), 'wedge', 'charge');
    if ((why === 'breach' || why === 'opening') && F.siege && liveG(F.siege)) { F.siege.charge = 1; release(F.siege); }
    lg('charge', M, { why, at: a.chargeAt });
    const where = a.breach ? `through the breach in the <b>${W2(a.axis).toUpperCase()}</b>` : `on your <b>${W2(a.axis).toUpperCase()}</b>${a.flank && F.wing && liveG(F.wing) ? ` and <b>${W2(a.wingS).toUpperCase()}</b>` : ''}`;
    centre(`📯 The Marshal sounds the charge — the army surges ${where}!`, 4.2); try { sfx('bossHorn'); G.shake = Math.max(G.shake || 0, 2); } catch (e) {} }
  function armyBreak(id, c) { const a = armiesData()[id]; if (!a || a.phase === 'broken') return; const F = armyGroups(a); a.phase = 'broken'; lg('marshalDown', null, { at: Math.round(G.time - (a.siegeT || G.time)) });
    for (const g of Object.values(F)) { for (const z of g.members) if (z.alive) disorg(z); if (g.cmd && g.cmd.alive) disorg(g.cmd);
      if (!liveG(g)) continue; g.army = 0; g.role = 'main'; g.charge = 0; g.toS = g.arole === 'wing' ? (a.wingS >= 0 ? a.wingS : a.axis) : a.axis; if (g.toS < 0) g.toS = angIdx(g.ax - G.base.x, g.ay - G.base.y);
      if (g.state === 'hold') { g.state = 'mass'; g.massT = 0; g.form = g.siege ? 'shield' : 'line'; g.slots = null; } else if (g.state === 'march' && !g.stage) g.stage = g.holdPt; }
    bark(null, 'The Horde Marshal has fallen — his formations lose their coordination!', '#9fe36d'); }
  API.armyBreak = armyBreak;
  // group-level: formations only march to their post, hold neat ranks there, or (siege column) batter; army gives the orders
  function armyGroupTick(g) { const a0 = armiesData()[g.army]; if (!a0 || a0.ids[g.arole] !== g.id) armyOf(g);
    if (g.state === 'rejoin') return true;
    if (g.state === 'muster') { const A2 = armiesData()[g.army]; if (A2 && A2.phase !== 'muster' && A2.phase !== 'broken' && A2.phase !== 'done' && (g.members.length + (g.lost || 0) >= g.expect * .7 || g.t > 6)) rejoin(A2, g); return true; }
    if (g.state === 'march') { if (g.ri >= g.route.length) { g.state = 'hold'; g.holdT = 0; g.form = g.arole === 'siege' ? 'shield' : 'line'; g.slots = null; lg('hold', g); } return true; }
    if (g.state === 'hold') { g.holdT = (g.holdT || 0) + .2; return true; }
    if (g.state === 'advance' && g.siege) { g.advT = (g.advT || 0) + .2; if (g.advT > ARMY.siegeAdvMax) release(g); return true; }
    return false; }
  function dressed(g) { if (!g.slots || !g.members.length) return 1; let ok = 0; for (const z of g.members) { const p = slotPos(g, z); if (p && Math.abs(z.x - p[0]) + Math.abs(z.y - p[1]) < 50) ok++; } return ok / g.members.length; }
  API.dressed = dressed;
  function armyTickAll(dt) { const D = G.cmdArmies; if (!D) return; for (const k in D) { const a = D[k]; if (a.wave < G.wave - 2 && (a.phase === 'broken' || a.phase === 'done' || !armyAlive(a))) { delete D[k]; continue; } armyTick(a, dt); } }
  function armyTick(a, dt) { if (a.phase === 'broken' || a.phase === 'done') return; a.t += dt; a.pt += dt; a.dt = (a.dt || 0) - dt; if (a.dt > 0) return; a.dt = .2;
    const F = armyGroups(a), M = F.line; a.peak = Math.max(a.peak, armyAlive(a));
    if (!liveG(M) && a.phase !== 'muster') { a.phase = 'done'; return; }
    for (const g of Object.values(F)) if (g.state === 'rejoin') rejoin(a, g);
    if (a.phase === 'muster') { if (!M) { if (a.t > 24) a.phase = 'done'; return; } const ready = g => g && (g.members.length + (g.lost || 0) >= g.expect * .7 || g.t > 10 || g.expect === 0);
        if ((ready(M) && (!F.siege || ready(F.siege) || !a.specs.some(s => s.arole === 'siege'))) || M.t > 14) deploy(a); return; }
    if (a.phase === 'deploy') { const sg = F.siege, sOk = !liveG(sg) || sg.state === 'hold', mOk = M.state === 'hold' && (dressed(M) >= ARMY.holdCoh || M.holdT > ARMY.holdSettle); // ranks dressed first
      if ((sOk && mOk) || a.pt > ARMY.deployMax) { if (liveG(sg) && sg.state !== 'hold') { sg.state = 'hold'; } startSiege(a); } return; }
    if (a.phase === 'siege') { const sg = F.siege;
      if (F.screen && liveG(F.screen) && !a.probed && a.pt >= ARMY.probeAt && F.screen.state === 'hold') { a.probed = 1; const def = readDefence(), alt = [1, -1].map(d => (a.axis + d + 8) % 8).sort((x, y) => def.str[x] - def.str[y]); const s = alt[0];
        const B = G.base, p = { x: B.x + DVEC[s][0] * def.rdef[s] * .6, y: B.y + DVEC[s][1] * def.rdef[s] * .6 }; let bb = null, bd = 1e18; for (const b of buildings) { if (!b.alive || b.siegeEnemy || b.type === 'wall' || b.type === 'ramp') continue; const d = dist(b.x, b.y, p.x, p.y); if (d < bd) { bd = d; bb = b; } }
        a.probeS = s; armyAdvance(F.screen, bb || G.base, 'wedge', 'probe'); bark(F.screen, `Skirmishers probe your <b>${W2(s)}</b> side`); }
      let why = '';
      if (liveG(sg) && sg.wallT && !sg.wallT.alive) { if (a.siegeB && a.siegeB.wall) { why = 'breach'; a.breach = { x: sg.wallT.x, y: sg.wallT.y }; lg('breach', sg); } else why = 'opening'; }
      else if (!liveG(sg) || sg.state === 'engage' && !sg.charge || sg.members.filter(z => z.alive).length < Math.max(1, a.siegePeak * ARMY.siegeFall) || !sg.members.some(z => z.alive && z.crole === 'ram')) why = 'fall';
      else if (a.lineN0 >= 10 && M.members.length < a.lineN0 * (1 - ARMY.holdLoss)) why = 'harass';
      else if (a.pt >= ARMY.siegeMax) why = 'timer';
      if (why) charge(a, why); return; }
    if (a.phase === 'charge') { const W = F.wing;
      if (W && liveG(W) && !a.flank && !a.reserved && a.pt >= ARMY.reserveDelay) { a.reserved = 1; const def = readDefence(); let best = a.axis, bs = 1e18;
        for (const dS of [0, 1, -1, 2, -2]) { const s = (a.axis + dS + 8) % 8, sc = def.str[s] + Math.abs(dS) * 40 - (a.breach && dS === 0 ? 1e9 : 0); if (sc < bs) { bs = sc; best = s; } } a.reserveS = best;
        const B = G.base, p = { x: B.x + DVEC[best][0] * def.rdef[best] * .55, y: B.y + DVEC[best][1] * def.rdef[best] * .55 }; let bb = null, bd = 1e18; for (const b of buildings) { if (!b.alive || b.siegeEnemy || b.type === 'wall' || b.type === 'ramp') continue; const d = dist(b.x, b.y, p.x, p.y); if (d < bd) { bd = d; bb = b; } }
        armyAdvance(W, bb || G.base, 'wedge', 'charge'); lg('reserve', W, { s: DIRS[best] }); bark(W, `The Marshal commits his reserve to your ${best === a.axis && a.breach ? 'breach' : 'weakening <b>' + W2(best) + '</b> side'}`); }
      if (!a.reformed && a.pt >= ARMY.reformAfter && a.chargeN >= 30 && armyAlive(a) < a.chargeN * ARMY.reformAt && M.cmd.hp > M.cmd.maxHp * .3) { a.reformed = 1; let n = 0;
        for (const g of [M, W]) if (liveG(g) && g.members.length >= 4) { g.charge = 0; startRetreat(g); n++; } if (n) { lg('recall', M); bark(M, 'The Marshal sounds the recall — his army reforms its ranks'); } } }
  }
  // after load: send each surviving formation back to what its army phase expects
  function rejoin(a, g) { const def = readDefence(), ang = secAng(a.axis < 0 ? secIdx(a.front) : a.axis);
    if (a.phase === 'muster') { g.state = 'muster'; return; }
    if (a.phase === 'charge') { armyAdvance(g, g.arole === 'siege' && g.wallT && g.wallT.alive ? g.wallT : nearestTarget(g), g.arole === 'siege' ? 'shield' : 'wedge', 'charge'); return; }
    if (a.phase === 'siege' && g.arole === 'siege') { const tg = siegeTarget(g, a); g.siege = true; g.wallT = tg; armyAdvance(g, tg, 'shield', 'siege'); return; }
    if (a.phase === 'siege' && g.arole === 'screen' && a.probed) { armyAdvance(g, nearestTarget(g), 'wedge', 'probe'); return; }
    const pt = g.arole === 'siege' ? stageAt(ang, def, ARMY.stage.siege) : g.arole === 'line' ? stageAt(ang, def, ARMY.stage.line) : g.arole === 'screen' ? stageAt(ang + ARMY.lat.screen, def, ARMY.stage.screen)
      : a.flank ? stageAt(secAng(a.wingS), def, ARMY.stage.wing) : stageAt(ang + ARMY.lat.reserve, def, ARMY.stage.reserve);
    sendTo(g, angIdx(pt.x - G.base.x, pt.y - G.base.y), def, pt); }
  function armyRestore() { const keep = new Set(), D = G.cmdArmies; if (!D || !live()) return keep;
    for (const k in D) { const a = D[k]; if (a.phase === 'broken' || a.phase === 'done' || a.wave < G.wave - 1) { delete D[k]; continue; }
      const plan = { cmd: { spread: false, rush: false, scatter: false, warded: false, weak: a.weak, kz: -1, tough: 1, recovery: null, army: { front: a.front, n: a.n } } }; let n = 0;
      for (const sp of a.specs) { const c = zombies.find(z => z.alive && z.cmdG === sp.id); if (!c) continue; const g = makeGroup(sp.id, { s: sp, plan }); if (!g) continue;
        g.cmd = c; keep.add(c); g.ax = c.x; g.ay = c.y; g.state = 'rejoin'; g.t = 20; for (const z of zombies) if (z.alive && z.cg === sp.id && !z.cmdG) { g.members.push(z); keep.add(z); } g.peak = g.members.length; g.expect = g.members.length; n++; }
      if (!n) { delete D[k]; continue; } a.dt = 0; if (a.phase === 'siege') a.siegeT = G.time - Math.min(a.pt, ARMY.siegeMax - 2); }
    return keep; }
  API.armyRestore = armyRestore; API.armyTick = armyTick; API.armies = () => G.cmdArmies || {}; API.armyGroups = armyGroups; API.charge = charge; API.startSiege = startSiege;
  // ---------------- hooks ----------------
  const old = {};
  old.startWave = startWave;
  startWave = function () { if (live()) { finishWaveStats(); if (G.wave + 1 >= HSTART) G.plan = shapePlan(G.plan || buildWave(G.wave + 1, { graves: graveTiles, seed: G.seed })); }
    const r = old.startWave.apply(this, arguments); if (live()) { resetCur(); cur.w = G.wave; updateIntel(); } return r; };
  const lastI = new WeakMap();
  old.spawnZombie = spawnZombie;
  spawnZombie = function (type, x, y) { const z = old.spawnZombie.apply(this, arguments);
    try { if (live() && G.wave >= HSTART) { let hit = false;
        for (const e of G.emitters) { const i = e.i - 1; if (i < 0 || i <= (lastI.has(e) ? lastI.get(e) : -1)) continue; const s = e.plan.spawns[i]; if (s && s.type === type && s.sector !== 'GRAVE') { lastI.set(e, i); hit = true; if (s.cg) attach(z, s); break; } }
        if (!hit && !z.boss) for (const g of groups.values()) if (g.cmd && g.cmd.alive && g.state !== 'engage' && g.state !== 'done' && g.state !== 'broken' && dist(g.cmd.x, g.cmd.y, x, y) < 90) { recruit(g, z, type === 'runner' ? 'skirm' : type === 'fatTank' ? 'shield' : 'line'); break; } } } catch (e) { console.warn(e); }
    return z; };
  old.updateZombie = updateZombie;
  updateZombie = function (z, dt) { if (z.cg && z.alive) { let used = false; try { used = steer(z, dt); } catch (e) { console.warn(e); z.cg = 0; } if (used) return; } return old.updateZombie(z, dt); };
  old.killZ = killZ;
  killZ = function (z, src) { const r = old.killZ.apply(this, arguments); try { if (z.cmdG) { const g = groups.get(z.cmdG); if (g && !g.paid && !z.alive) { g.paid = 1; payBounty(g, z); } if (g && g.state !== 'done') breakGroup(g, z); if (z.marshal && g && g.army) armyBreak(g.army, z); } else if (z.cg) { const g = groups.get(z.cg); if (g) g.lost = (g.lost || 0) + 1; } } catch (e) { console.warn(e); } return r; };
  old.hurtZ = hurtZ;
  hurtZ = function (z, amt, src, pierce, by) {
    if (z && z.cward && by && by.utype === 'mage') amt *= .7;
    if (z && z.cbuff && z.cg) amt *= z.cdef || BUFF.def;
    if (z && z.disorgU > G.time) amt *= DISORG.taken;
    const h0 = z && z.alive ? z.hp + (z.shield || 0) : 0; const r = old.hurtZ.call(this, z, amt, src, pierce, by);
    try { if (z && G.wave >= 10 && G.base && !ACT2) { const d = Math.max(0, h0 - Math.max(0, z.hp) - (z.shield || 0)); if (d > 0) {
          if (src === 'tower') { cur.tower += d; cur.side[angIdx(z.x - G.base.x, z.y - G.base.y)] += d; const tt = curTT; if (tt && SINGLE.has(tt)) cur.single += d; else cur.splash += d; }
          else if (src === 'minion') { cur.minion += d; if (by && by.utype === 'mage') cur.mage += d; } else if (src === 'hero') cur.hero += d; } } } catch (e) {}
    return r; };
  old.updateBuilding = updateBuilding;
  updateBuilding = function (b, dt) { const n0 = projs.length; curTT = b.type; curB = b; try { return old.updateBuilding(b, dt); } finally { curTT = null; curB = null; for (let i = n0; i < projs.length; i++) if (!projs[i].hostile) projs[i].ctt = b.type; } };
  old.updateProj = updateProj;
  updateProj = function (p, dt) { curTT = p.ctt || null; try { return old.updateProj(p, dt); } finally { curTT = null; } };
  old.doCast = doCast;
  doCast = function (id, x, y) { const ok = old.doCast.apply(this, arguments);
    if (ok !== false && live()) { cur.spells[id] = (cur.spells[id] || 0) + 1; const area = AREA.has(id);
      if (area) { cur.area++; cur.areaSp[id] = (cur.areaSp[id] || 0) + 1; for (const g of groups.values()) if (g.scatter && g.state !== 'engage' && g.state !== 'done' && dist(g.ax, g.ay, x, y) < 320) { g.scatterT = 3; g.slots = null; if (!g.scattered) { g.scattered = 1; tactic(g, 'scatter', `${nm(g)}: "Spread out!"`); } } } }
    return ok; };
  old.update = update;
  update = function (dt) { old.update(dt); if (!live()) return; armyTickAll(dt); for (const g of groups.values()) groupTick(g, dt); disorgTick();
    for (let i = fx.length - 1; i >= 0; i--) { fx[i].t += dt; if (fx[i].t >= fx[i].dur) fx.splice(i, 1); }
    for (const [id, g] of groups) if (g.state === 'done' && (!g.cmd || !g.cmd.alive) && !g.members.length && g.wave < G.wave - 1) groups.delete(id);
    intelCTick(dt); const el = document.getElementById('cmdBark'); if (el && el._t > 0) { el._t -= dt / Math.max(1, G.speed || 1); if (el._t <= 0) el.style.opacity = 0; } };
  old.newGame = newGame;
  newGame = function () { groups.clear(); API.log.length = 0; disorgList.length = 0; fx.length = 0; G.cmdAdapt = null; G.cmdArmies = null; const r = old.newGame.apply(this, arguments); resetCur(); updateIntel(); return r; };
  old.loadGameData = loadGameData;
  loadGameData = function (d) { groups.clear(); const r = old.loadGameData.apply(this, arguments); let keep = new Set(); try { keep = armyRestore(); } catch (e) { console.warn(e); }
    for (const z of zombies) { if (keep.has(z)) continue; if (z.cmdG && z.marshal) z.marshal = 0; if (z.cg) z.cg = 0; if (z.cmdG) z.cmdG = 0; unbuff(z); if (z.disorgU) { undisorg(z); z.disorgU = 0; } } resetCur(); updateIntel(); return r; };
  // free tower upgrade tokens (commander bounty): the next tower upgrade costs nothing; walls excluded
  old.upgrade = upgrade;
  upgrade = function (b) { const A = G.cmdAdapt; if (!(A && A.tok > 0 && b && b.alive && b.type !== 'wall' && b.type !== 'base' && live())) return old.upgrade.apply(this, arguments);
    const c = upgradeCost(b); if (!c) return old.upgrade.apply(this, arguments); const l0 = b.lvl, g0 = G.gold; G.gold += c; const r = old.upgrade.apply(this, arguments);
    if (b.lvl > l0) { A.tok--; b.invested = Math.max(0, (b.invested || 0) - c); G.gold = g0; try { toast(`⚒ Free upgrade used (${c} gold saved)${A.tok ? ` — ${A.tok} left` : ''}`, '#d9c08a'); } catch (e) {} } else G.gold = g0;
    return r; };
  API.tokens = () => (G.cmdAdapt && G.cmdAdapt.tok) || 0;
  // tower priority: 'Target commanders' makes a tower shoot a commander in range first
  old.nearestZ = nearestZ;
  nearestZ = function (x, y, r, filt) { const b = curB; if (b && b.tgtCmd && groups.size) { const t = old.nearestZ(x, y, r, z => z.cmdG > 0 && (!filt || filt(z))); if (t) return t; } return old.nearestZ.apply(this, arguments); };
  const PRIO_SKIP = new Set(['wall', 'base', 'obelisk', 'bell', 'pylon', 'lantern', 'harvester', 'shrine', 'beacon', 'ramp', 'gate', 'dtower']);
  const prioOk = b => b && b.alive && !b.siegeEnemy && TOWERS[b.type] && TOWERS[b.type].dmg && !PRIO_SKIP.has(b.type);
  API.prioOk = prioOk;
  let panelT = 0;
  function panelTick() { const sp = document.getElementById('selP'); if (!sp) return; const b = G.selB;
    const ub = document.getElementById('upB'); const A = G.cmdAdapt; if (ub && A && A.tok > 0 && b && b.type !== 'wall' && !ub.dataset.tok) { ub.dataset.tok = 1; ub.insertAdjacentHTML('beforeend', ' <span style="color:#e8dcc0">· free ⚒</span>'); }
    let pb = document.getElementById('cmdPrioB'); const show = prioOk(b) && G.wave >= 13 && sp.style.display !== 'none';
    if (!show) { if (pb) pb.remove(); return; }
    if (!pb) { pb = document.createElement('button'); pb.id = 'cmdPrioB'; pb.className = 'btn'; pb.style.cssText = 'margin-top:4px;font-size:11px;display:block'; pb.onclick = () => { const s = G.selB; if (prioOk(s)) { s.tgtCmd = s.tgtCmd ? 0 : 1; pb._s = null; panelTick(); } }; sp.appendChild(pb); }
    const st = b.tgtCmd ? 1 : 0; if (pb._s !== st || pb._b !== b) { pb._s = st; pb._b = b; pb.innerHTML = st ? '⚑ Target: <b style="color:#ffd76a">commanders first</b>' : '⚑ Target: nearest (click: commanders first)'; pb.title = 'When on, this tower shoots an enemy commander in range before anything else'; } }
  API.panelTick = panelTick;
  old.updateHUD = updateHUD;
  updateHUD = function () { const r = old.updateHUD.apply(this, arguments); try { if (--panelT <= 0) { panelT = 6; panelTick(); } } catch (e) {} return r; };
  // recovery wave: a quiet note in the wave banner
  old.startWave2 = startWave;
  startWave = function () { const w0 = G.wave; const r = old.startWave2.apply(this, arguments);
    try { const p = G.curPlan; if (G.wave === w0 + 1 && p && p.recovery) { const el = document.getElementById('banner'); if (el) el.insertAdjacentHTML('beforeend', `<small style="color:#cbb994;opacity:.85">☠ Scavenger wave — the horde regroups${p.recovery.reason === 'boss' ? ' after the warlord' : ''}</small>`); } } catch (e) {}
    try { if (G.wave === w0 + 1) showWaveIntel(G.curPlan); } catch (e) {}
    return r; };
  // v5.8.7 centre intel line: at wave start the commanders' adaptations are announced mid-screen (like a bark), then fade
  const INTEL = API.INTEL = { delay: 1.6, show: 5.5 };
  function waveIntelText(p) { if (!p || !p.cmd) return '';
    if (p.cmd.herald) { const s = p.cmd.groups[0]; return `⚑ A ${s ? s.title : 'Bone Herald'} leads the push${s && s.sector ? ' from the <b>' + DNAME[s.sector] + '</b>' : ''} — it seeks your weakest approach`; }
    const A = G.cmdAdapt; const L = (A && A.active ? A.active : []).filter(a => a.k !== 'veterans').map(a => a.txt);
    if (p.cmd.army) { const a = p.cmd.army, sz = a.sizes || {}; const parts = [sz.siege ? 'rams' : '', 'battle line', sz.wing ? 'wing' : '', sz.screen ? 'skirmishers' : ''].filter(Boolean);
      return `⚔ A Horde Marshal leads ${a.n} formations from the <b>${DNAME[a.front] || a.front}</b> (${parts.join(', ')}) — rams first, then the charge${L.length && !a.recov ? ' · the horde ' + L[0] : ''}`; }
    if (p.recovery) return '☠ Scavengers regroup — the commanders lick their wounds';
    if (!L.length) return '⚔ The commanders are still reading your defence';
    return '⚔ The commanders adapt — the horde ' + L.join(' · ');
  }
  API.waveIntelText = waveIntelText;
  function showWaveIntel(p) { const txt = waveIntelText(p); if (!txt) return; ensureUI(); const el = document.getElementById('cmdIntelC'); if (!el) return;
    el.innerHTML = txt; el._d = INTEL.delay; el._t = INTEL.show; el.style.opacity = 0; API.lastIntelC = txt.replace(/<[^>]+>/g, ''); }
  API.showWaveIntel = showWaveIntel;
  function intelCTick(dt) { const el = document.getElementById('cmdIntelC'); if (!el || !(el._t > 0)) return; const s = dt / Math.max(1, G.speed || 1);
    if (el._d > 0) { el._d -= s; if (el._d <= 0) el.style.opacity = 1; return; } el._t -= s; if (el._t <= 0) el.style.opacity = 0; }
  // ---------------- drawing ----------------
  old.overlay = v5DrawWorldOverlay;
  v5DrawWorldOverlay = function (t) { old.overlay(t); try { drawGroups(t); drawFx(t); } catch (e) {} };
  // v5.8.7 readability: no outline box. Each group gets a faint ground tint (its own hue) and a translucent bone path arrow
  // showing its planned route (main push / flank swing / pincer / feint); the commander carries a large marching banner.
  const VIS = API.VIS = { bannerScale: 1.55, tintA: .075, pathA: .32 };
  const HUES = ['226,208,170', '176,156,214', '206,128,96', '156,186,132'];
  const PATHC = { main: '232,218,186', flank: '240,160,100', pincer: '228,96,84', feint: '244,196,110', herald: '214,206,186' };
  Object.assign(PATHC, { siege: '214,122,72', screen: '236,204,128', charge: '228,96,84' });
  API.pathKind = g => g.arole ? (g.charge ? 'charge' : g.arole === 'siege' ? 'siege' : g.arole === 'screen' ? 'screen' : g.arole === 'wing' && g.arole2 === 'flank' ? 'flank' : 'main') : g.role === 'feint' ? 'feint' : g.tactics.includes('pincer') ? 'pincer' : g.tactics.includes('flank') ? 'flank' : g.herald ? 'herald' : 'main';
  function pathPoints(g) { const c = g.cmd, B = G.base; if (!c || !B) return null; const pts = [[c.x, c.y]]; let lx = c.x, ly = c.y;
    if ((g.state === 'march' || g.state === 'retreat') && g.route) { for (let i = g.ri; i < g.route.length && pts.length < 60; i++) { const p = g.route[i]; if (Math.hypot(p.x - lx, p.y - ly) >= 48 || i === g.route.length - 1) { pts.push([p.x, p.y]); lx = p.x; ly = p.y; } } }
    if (g.state === 'retreat' || (g.army && g.state === 'march')) return pts.length > 1 ? pts : null; // army formations: the arrow ends at their post
    const tg = g.state === 'advance' && g.target ? g.target : null; let ex, ey;
    if (tg) { ex = tg.x; ey = tg.y; } else { const dx = B.x - lx, dy = B.y - ly, d = Math.hypot(dx, dy) || 1, k = Math.min(.55, 260 / d + .2); ex = lx + dx * k; ey = ly + dy * k; }
    if (Math.hypot(ex - lx, ey - ly) > 30) pts.push([ex, ey]); return pts.length > 1 ? pts : null; }
  API.pathPoints = pathPoints;
  function drawPath(g, pts, t) { const kind = API.pathKind(g), col = PATHC[kind], a = VIS.pathA; API.pathDraws = (API.pathDraws || 0) + 1;
    ctx.save(); ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    const line = () => { ctx.beginPath(); ctx.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]); };
    line(); ctx.strokeStyle = 'rgba(10,6,4,.3)'; ctx.lineWidth = 11; ctx.stroke();
    line(); ctx.strokeStyle = `rgba(${col},${a})`; ctx.lineWidth = 4; if (kind === 'feint' || kind === 'screen') ctx.setLineDash([14, 12]); ctx.lineDashOffset = -t * 30; ctx.stroke(); ctx.setLineDash([]);
    // marching chevrons along the path (bone notches), drifting forward
    let acc = (t * 40) % 80; ctx.strokeStyle = `rgba(${col},${a * 1.4})`; ctx.lineWidth = 2.5;
    for (let i = 1; i < pts.length; i++) { const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], L = Math.hypot(x1 - x0, y1 - y0); if (!L) continue; const ux = (x1 - x0) / L, uy = (y1 - y0) / L;
      while (acc < L) { const cx = x0 + ux * acc, cy = y0 + uy * acc; ctx.beginPath(); ctx.moveTo(cx - ux * 7 - uy * 7, cy - uy * 7 + ux * 7); ctx.lineTo(cx, cy); ctx.lineTo(cx - ux * 7 + uy * 7, cy - uy * 7 - ux * 7); ctx.stroke(); acc += 80; } acc -= L; }
    // arrowhead
    const [x1, y1] = pts[pts.length - 1], [x0, y0] = pts[pts.length - 2], L = Math.hypot(x1 - x0, y1 - y0) || 1, ux = (x1 - x0) / L, uy = (y1 - y0) / L, S = 20;
    ctx.beginPath(); ctx.moveTo(x1 + ux * 6, y1 + uy * 6); ctx.lineTo(x1 - ux * S - uy * S * .7, y1 - uy * S + ux * S * .7); ctx.lineTo(x1 - ux * S * .55, y1 - uy * S * .55); ctx.lineTo(x1 - ux * S + uy * S * .7, y1 - uy * S - ux * S * .7); ctx.closePath();
    ctx.fillStyle = `rgba(${col},${a * 1.5})`; ctx.fill(); ctx.strokeStyle = 'rgba(10,6,4,.45)'; ctx.lineWidth = 1.5; ctx.stroke();
    ctx.restore(); }
  function drawTint(g) { if (!g.members.length) return; let sx = 0, sy = 0, n = 0; for (const z of g.members) { if (!z.alive || z.cfight > G.time) continue; sx += z.x; sy += z.y; n++; } if (n < 3) return;
    const mx = sx / n, my = sy / n; let rr = 0; for (const z of g.members) { if (!z.alive || z.cfight > G.time) continue; const d = Math.hypot(z.x - mx, z.y - my); if (d < 420) rr = Math.max(rr, d); } rr = Math.max(50, rr + 24);
    const hue = g.role === 'feint' ? PATHC.feint : HUES[g.id % HUES.length]; const gr = ctx.createRadialGradient(mx, my, rr * .2, mx, my, rr);
    gr.addColorStop(0, `rgba(${hue},${VIS.tintA})`); gr.addColorStop(.75, `rgba(${hue},${VIS.tintA * .6})`); gr.addColorStop(1, `rgba(${hue},0)`);
    ctx.save(); ctx.fillStyle = gr; ctx.beginPath(); ctx.ellipse(mx, my, rr, rr * .8, 0, 0, 7); ctx.fill(); ctx.restore(); API.tintDraws = (API.tintDraws || 0) + 1; }
  // holding formations: a thin bone 'halt line' just ahead of the front rank (no arrow while they wait)
  function drawHalt(g) { if (!g.slots || !g.members.length) return; let fmax = 0, wmax = 0; for (const o of g.slots.values()) { fmax = Math.max(fmax, o[0]); wmax = Math.max(wmax, Math.abs(o[1])); }
    const f = fmax + 30, w = wmax + 22, nx = -g.hy, ny = g.hx, cx = g.ax + g.hx * f, cy = g.ay + g.hy * f; API.haltDraws = (API.haltDraws || 0) + 1;
    ctx.save(); ctx.lineCap = 'round'; const seg = (a) => { ctx.beginPath(); ctx.moveTo(cx - nx * w, cy - ny * w); ctx.lineTo(cx + nx * w, cy + ny * w); for (const s of [-1, 1]) { ctx.moveTo(cx + s * nx * w, cy + s * ny * w); ctx.lineTo(cx + s * nx * w - g.hx * 9, cy + s * ny * w - g.hy * 9); } ctx.strokeStyle = a; };
    seg('rgba(10,6,4,.3)'); ctx.lineWidth = 6; ctx.stroke(); seg(`rgba(${API.pathKind(g) === 'siege' ? PATHC.siege : PATHC.main},.34)`); ctx.lineWidth = 2.4; ctx.stroke(); ctx.restore(); }
  function drawGroups(t) {
    for (const g of groups.values()) { const c = g.cmd; if (!c || !c.alive || g.state === 'done' || g.state === 'broken') continue;
      if (!c.vis && !g.members.some(z => z.vis)) continue; // nothing through the fog
      if (g.state !== 'engage') { drawTint(g); if (g.state === 'hold') drawHalt(g); else if (g.state !== 'muster' && g.state !== 'rejoin') { const pts = pathPoints(g); if (pts) drawPath(g, pts, t); } }
      // marching banner (drawn standard, no text) + bark
      const lean = g.state === 'march' || g.state === 'advance' ? Math.max(-.14, Math.min(.14, g.hx * .14)) * (g.charge ? 1.8 : 1) : 0;
      const role = g.arole ? (g.arole === 'line' ? 'marshal' : g.arole) : g.herald ? 'herald' : g.role, sc = role === 'marshal' ? 1.3 : g.arole ? .86 : 1;
      ctx.save(); const bTop = drawStandard(c.x, c.y, c.r, t, role, lean, 1, g.recov, sc, g.raiseT > 0 ? g.raiseT : 0); const y0 = bTop - 6; ctx.font = 'bold 11px sans-serif'; ctx.textAlign = 'center';
      if (g.barkT > 0 && g.barkTxt) { ctx.globalAlpha = Math.min(1, g.barkT); ctx.font = 'bold 12px sans-serif'; const bw = ctx.measureText(g.barkTxt).width + 14; ctx.fillStyle = 'rgba(20,10,8,.8)'; ctx.fillRect(c.x - bw / 2, y0 - 34, bw, 18); ctx.fillStyle = '#ffd9a0'; ctx.fillText(g.barkTxt, c.x, y0 - 21); }
      ctx.restore(); }
  }
  // bone-and-stone war standard: femur pole, vertebra crossbar, tattered dark cloth with a pale skull sigil.
  // tilt (radians) and alpha are for the falling banner. Returns the top y.
  function bannerH(r) { return Math.max(34, Math.min(62, r * 1.7 + 14)); }
  function drawStandard(x, y, r, t, role, tilt, alpha, recov, scMul, raise) {
    API.bannerDraws = (API.bannerDraws || 0) + 1; const H = bannerH(r), px = x + r * .55; let py = y - r * .25; const SC = VIS.bannerScale * Math.max(1, Math.min(1.5, 1 / (cam.z || 1))) * (scMul || 1) * (raise ? 1 + .14 * Math.min(1, raise) : 1);
    if (raise) py -= 14 * Math.min(1, raise) * Math.abs(Math.sin(raise * 5)) + 6 * Math.min(1, raise); const top = py - H * SC;
    if (role) API.roleDraws = Object.assign(API.roleDraws || {}, { [role]: ((API.roleDraws || {})[role] || 0) + 1 });
    ctx.save(); ctx.translate(px, py); if (tilt) ctx.rotate(tilt); ctx.scale(SC, SC); ctx.globalAlpha *= alpha;
    ctx.fillStyle = 'rgba(0,0,0,.28)'; ctx.beginPath(); ctx.ellipse(0, 2, 5, 2, 0, 0, 7); ctx.fill();
    // pole (femur): bone shaft with knobs, dark outline
    ctx.lineCap = 'round'; ctx.strokeStyle = 'rgba(20,14,10,.85)'; ctx.lineWidth = 4.2; ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, -H); ctx.stroke();
    ctx.strokeStyle = '#cfc2a2'; ctx.lineWidth = 2.4; ctx.beginPath(); ctx.moveTo(0, 2); ctx.lineTo(0, -H); ctx.stroke();
    ctx.fillStyle = '#ddd0b0'; for (const yy of [-H, 1]) { ctx.beginPath(); ctx.arc(-1.4, yy, 1.9, 0, 7); ctx.arc(1.4, yy, 1.9, 0, 7); ctx.fill(); }
    // crossbar: three vertebrae
    const cw = Math.min(16, 9 + r * .2), cy = -H + 4; ctx.strokeStyle = 'rgba(20,14,10,.85)'; ctx.lineWidth = 3.4; ctx.beginPath(); ctx.moveTo(-1, cy); ctx.lineTo(cw + 1, cy); ctx.stroke();
    ctx.fillStyle = '#c4b694'; for (let i = 0; i < 3; i++) { ctx.beginPath(); ctx.ellipse(1.5 + i * (cw - 1) / 2, cy, 2.3, 1.7, 0, 0, 7); ctx.fill(); }
    // cloth: hangs from the crossbar, sways, tattered tail
    const ch = H * .52, sw = Math.sin(t * 2.2 + x * .01) * 1.8; const base = role === 'feint' ? [92, 72, 48] : role === 'herald' ? [98, 66, 34] : role === 'marshal' ? [128, 16, 20] : role === 'siege' ? [98, 58, 26] : role === 'wing' ? [68, 42, 96] : role === 'screen' ? [108, 88, 44] : recov ? [70, 62, 56] : [104, 22, 26];
    ctx.beginPath(); ctx.moveTo(1, cy + 1); ctx.lineTo(cw, cy + 1);
    ctx.lineTo(cw + sw * .6, cy + ch * .75); ctx.lineTo(cw * .78 + sw, cy + ch); ctx.lineTo(cw * .55 + sw * .8, cy + ch * .82); ctx.lineTo(cw * .32 + sw * .9, cy + ch * 1.05); ctx.lineTo(1 + sw * .5, cy + ch * .86); ctx.closePath();
    const gr = ctx.createLinearGradient(0, cy, 0, cy + ch); gr.addColorStop(0, `rgb(${base[0]},${base[1]},${base[2]})`); gr.addColorStop(1, `rgb(${base[0] * .45 | 0},${base[1] * .45 | 0},${base[2] * .45 | 0})`);
    ctx.fillStyle = gr; ctx.fill(); ctx.strokeStyle = role === 'marshal' ? '#d8b25a' : 'rgba(15,10,8,.9)'; ctx.lineWidth = role === 'marshal' ? 1.3 : 1; ctx.stroke();
    if (role === 'marshal') { // horned crossbar: two curved bone horns, and a gold fringe on the cloth
      ctx.strokeStyle = 'rgba(20,14,10,.85)'; ctx.lineWidth = 3; for (const sgn of [-1, 1]) { const hx = sgn < 0 ? -1 : cw + 1; ctx.beginPath(); ctx.moveTo(hx, cy); ctx.quadraticCurveTo(hx + sgn * 7, cy - 2, hx + sgn * 6, cy - 9); ctx.stroke(); }
      ctx.strokeStyle = '#e4d6b4'; ctx.lineWidth = 1.6; for (const sgn of [-1, 1]) { const hx = sgn < 0 ? -1 : cw + 1; ctx.beginPath(); ctx.moveTo(hx, cy); ctx.quadraticCurveTo(hx + sgn * 7, cy - 2, hx + sgn * 6, cy - 9); ctx.stroke(); }
      ctx.fillStyle = '#d8b25a'; for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(2 + i * (cw - 3) / 3, cy + 2.2, .9, 0, 7); ctx.fill(); } }
    else if (role === 'siege' || role === 'wing' || role === 'screen') { ctx.fillStyle = 'rgba(216,178,90,.75)'; ctx.beginPath(); ctx.arc(cw * .5, cy + 1.6, 1, 0, 7); ctx.fill(); } // sub-banner: the Marshal's gold stud
    // skull sigil
    const sx = cw * .52 + sw * .45, sy = cy + ch * .38, k = Math.min(1.25, .75 + r * .012);
    ctx.fillStyle = 'rgba(226,216,190,.9)'; ctx.beginPath(); ctx.arc(sx, sy, 2.9 * k, Math.PI, 0); ctx.lineTo(sx + 2.1 * k, sy + 2.4 * k); ctx.lineTo(sx - 2.1 * k, sy + 2.4 * k); ctx.closePath(); ctx.fill();
    ctx.fillStyle = `rgb(${base[0] * .35 | 0},${base[1] * .35 | 0},${base[2] * .35 | 0})`; ctx.beginPath(); ctx.arc(sx - 1.1 * k, sy, .85 * k, 0, 7); ctx.arc(sx + 1.1 * k, sy, .85 * k, 0, 7); ctx.fill();
    // finial: small skull ember
    ctx.fillStyle = 'rgba(255,150,90,.55)'; ctx.beginPath(); ctx.arc(0, -H - 2.5, 1.6 + .5 * Math.sin(t * 4), 0, 7); ctx.fill();
    ctx.restore(); return top;
  }
  API.drawStandard = drawStandard;
  function drawFx(t) { for (const f of fx) { if (!inView(f.x, f.y, 120)) continue; const k = f.t / f.dur;
      if (f.k === 'fall') { const tilt = f.dir * Math.min(1.45, Math.pow(Math.min(1, f.t / .7), 2) * 1.45); drawStandard(f.x, f.y, f.r, t, f.role, tilt, k < .6 ? 1 : 1 - (k - .6) / .4, f.recov); }
      else if (f.k === 'horn') { ctx.save(); for (let i = 0; i < 3; i++) { const q = k * 1.4 - i * .2; if (q <= 0 || q >= 1) continue; const rr = f.r + 14 + q * 150;
          ctx.strokeStyle = `rgba(${i ? '236,196,112' : '232,110,80'},${.55 * (1 - q)})`; ctx.lineWidth = 3 - i * .6; ctx.beginPath(); ctx.ellipse(f.x, f.y, rr, rr * .55, 0, 0, 7); ctx.stroke(); }
        ctx.restore(); }
      else if (f.k === 'bounty') { ctx.save(); const rr = f.r + 10 + k * 46; ctx.strokeStyle = `rgba(232,200,120,${.5 * (1 - k)})`; ctx.lineWidth = 2; ctx.beginPath(); ctx.ellipse(f.x, f.y, rr, rr * .5, 0, 0, 7); ctx.stroke();
        for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + f.x * .01, d = f.r * .5 + k * 22, h = k * (30 + (i % 3) * 12);
          ctx.fillStyle = i % 3 ? `rgba(255,214,110,${.8 * (1 - k)})` : `rgba(230,222,200,${.8 * (1 - k)})`; ctx.beginPath(); ctx.arc(f.x + Math.cos(a) * d, f.y + Math.sin(a) * d * .5 - h, 1.8, 0, 7); ctx.fill(); }
        ctx.restore(); } } }
  // ---------------- HUD: bark strip + intel line ----------------
  function ensureUI() {
    if (document.getElementById('cmdIntel') && document.getElementById('cmdIntelC')) return; if (document.getElementById('cmdIntel')) { const ic = document.createElement('div'); ic.id = 'cmdIntelC'; document.body.appendChild(ic); return; }
    const st = document.createElement('style');
    st.textContent = '#cmdIntelC{position:fixed;left:50%;top:35%;transform:translateX(-50%);font:bold 16px Georgia,serif;letter-spacing:.03em;color:#ffcf8a;text-shadow:0 2px 4px #000,0 0 12px rgba(0,0,0,.9);pointer-events:none;opacity:0;transition:opacity .6s;z-index:30;white-space:nowrap;padding:4px 14px;background:radial-gradient(ellipse at center,rgba(10,5,4,.5),rgba(10,5,4,0) 70%)}#cmdIntelC b{color:#ff9a6a}' +
      '#cmdBark{position:fixed;left:50%;top:132px;transform:translateX(-50%);font:bold 15px Georgia,serif;letter-spacing:.03em;text-shadow:0 2px 4px #000,0 0 10px rgba(0,0,0,.8);pointer-events:none;opacity:0;transition:opacity .35s;z-index:30;white-space:nowrap}' +
      '#cmdIntel{position:fixed;right:8px;top:64px;max-width:540px;text-align:right;font:11px/1.35 sans-serif;color:#e8c9a0;background:rgba(14,8,10,.62);border:1px solid rgba(255,120,80,.25);border-radius:4px;padding:3px 7px;pointer-events:none;z-index:20;display:none}' +
      '#cmdIntel b{color:#ff9a6a}';
    document.head.appendChild(st);
    const b = document.createElement('div'); b.id = 'cmdBark'; document.body.appendChild(b);
    const i = document.createElement('div'); i.id = 'cmdIntel'; document.body.appendChild(i); const ic = document.createElement('div'); ic.id = 'cmdIntelC'; document.body.appendChild(ic);
  }
  function intelLines() { const A = G.cmdAdapt; return A && A.active ? A.active.map(a => a.txt) : []; }
  API.intelLines = intelLines;
  function updateIntel() { ensureUI(); const el = document.getElementById('cmdIntel'); if (!el) return; const L = intelLines();
    if (!live() || G.wave < START || !L.length) { el.style.display = G.wave >= START && live() ? 'block' : 'none'; el.innerHTML = '<b>⚔ Enemy intel:</b> the commanders are still reading your defence'; if (L.length === 0 && !(G.wave >= START && live())) el.style.display = 'none'; return; }
    el.style.display = 'block'; el.innerHTML = '<b>⚔ Enemy intel — adapted to you:</b> ' + L.join(' · '); }
  API.updateIntel = updateIntel; API.shapePlan = shapePlan; API.profile = profile; API.chooseAdaptations = chooseAdaptations; API.readDefence = readDefence; API.finishWaveStats = finishWaveStats; API.cur = cur; API.buildSlots = buildSlots; API.slotPos = slotPos; API.decide = decide; API.capAdaptations = capAdaptations; API.recoveryFor = recoveryFor; API.disorgList = disorgList;
  API.active = true;
  try { ensureUI(); Object.assign(window.__game, { CMD_AI: API }); } catch (e) {}
})();
