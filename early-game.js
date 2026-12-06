'use strict';
// v5.8.7 early game for humans: (1) smooth the wave 8-14 HP spikes (fat-tank wave 10, spitter swarm 12, mixed 13) against a
// steady budget curve; (2) Repair Necropolis: a visible top-bar button, gold cost by wave, restores 25% HP, 40 s cooldown.
(() => {
  if (typeof ACT2 !== 'undefined' && ACT2) return;
  const EASE = { from: 8, to: 14, b9: 10500, growth: 1.3, floor: .5 };
  const REPAIR = { frac: .25, gold0: 40, goldW: 8, cd: 40 };
  const API = window.EARLY = { EASE, REPAIR, budget: w => EASE.b9 * Math.pow(EASE.growth, w - 9) };
  const hpOf = (s, p) => { const d = (typeof ZOMBIES !== 'undefined' && ZOMBIES[s.type]) || {}; return (d.hp || 0) * (s.hpMul || p.hpMul || 1); };
  function ease(p) { if (!p || p.eased || p.wave < EASE.from || p.wave > EASE.to) return p;
    let tot = 0; for (const s of p.spawns) if (!s.boss && s.sector !== 'GRAVE') tot += hpOf(s, p);
    const k = Math.max(EASE.floor, Math.min(1, API.budget(p.wave) / Math.max(1, tot)));
    if (k < 1) for (const s of p.spawns) if (!s.boss) s.hpMul = (s.hpMul || p.hpMul || 1) * k;
    p.eased = +k.toFixed(3); p.easeHP = Math.round(tot); return p; }
  API.ease = ease;
  const _bw = buildWave; buildWave = function () { return ease(_bw.apply(this, arguments)); };
  // ---- repair
  const cost = () => Math.round((REPAIR.gold0 + REPAIR.goldW * Math.max(1, G.wave)) / 5) * 5;
  function canRepair() { const b = G.base; return !!(b && b.alive && G.mode === 'play' && b.hp < b.maxHp - 1 && !(G.repairCd > 0) && G.gold >= cost()); }
  function repair() { if (!canRepair()) return false; const b = G.base, c = cost(); G.gold -= c; b.hp = Math.min(b.maxHp, b.hp + b.maxHp * REPAIR.frac); G.repairCd = REPAIR.cd; G.repairs = (G.repairs || 0) + 1;
    try { ring(b.x, b.y, 90, 'rgba(159,227,109,.9)', .7, 4); burst(b.x, b.y - 20, 22, 'rgba(220,205,170,1)', 90, .8, 3, true); sfx('build', b.x, b.y); } catch (e) {}
    try { toast(`🛠 Necropolis repaired +${Math.round(REPAIR.frac * 100)}% (−${c} gold)`, '#9fe36d'); } catch (e) {} refresh(); return true; }
  Object.assign(API, { cost, canRepair, repair });
  let btn = null;
  function ensure() { if (btn || !document.getElementById('top')) return; btn = document.createElement('button'); btn.id = 'repairBtn'; btn.className = 'btn';
    btn.title = `Repair the Necropolis: restores ${REPAIR.frac * 100}% of its health for gold (${REPAIR.gold0} + ${REPAIR.goldW} per wave), ${REPAIR.cd} s cooldown.`;
    btn.onclick = () => { if (!repair()) { try { toast(G.repairCd > 0 ? `Repair ready in ${Math.ceil(G.repairCd)} s` : G.base && G.base.hp >= G.base.maxHp - 1 ? 'The Necropolis is at full health' : `Repair needs ${cost()} gold`, '#f66'); } catch (e) {} } };
    const st = document.createElement('style'); st.textContent = '#repairBtn.low{animation:rep587 1.1s infinite}@keyframes rep587{50%{box-shadow:0 0 12px #ff7a4a;border-color:#ff7a4a}}#repairBtn[disabled]{opacity:.55}';
    document.head.appendChild(st); document.getElementById('top').appendChild(btn); }
  function refresh() { ensure(); if (!btn) return; const b = G.base, show = !!(b && G.mode !== 'intro' && !(typeof ACT2 !== 'undefined' && ACT2)); btn.style.display = show ? '' : 'none'; if (!show) return;
    const pct = b.hp / b.maxHp; btn.disabled = !canRepair(); btn.classList.toggle('low', pct < .6 && canRepair());
    const lbl = G.repairCd > 0 ? `🛠 ${Math.ceil(G.repairCd)}s` : `🛠 Repair ${cost()}g`; if (btn.textContent !== lbl) btn.textContent = lbl; }
  API.refresh = refresh;
  const _up = update; update = function (dt) { _up(dt); if (G.repairCd > 0) G.repairCd = Math.max(0, G.repairCd - dt); };
  const _hud = updateHUD; let hT = 0; updateHUD = function () { const r = _hud.apply(this, arguments); if (--hT <= 0) { hT = 8; try { refresh(); } catch (e) {} } return r; };
  try { window.__game.early = API; } catch (e) {}
})();
