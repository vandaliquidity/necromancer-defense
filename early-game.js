'use strict';
// v5.8.7 early game for humans: smooth the wave 8-14 HP spikes (fat-tank wave 10, spitter swarm 12, mixed 13) against a steady
// budget curve. (Repair is the owner's 'Repair All' button in battle-feedback.js; the sim bots use it too.)
(() => {
  if (typeof ACT2 !== 'undefined' && ACT2) return;
  const EASE = { from: 8, to: 14, b9: 10500, growth: 1.3, floor: .3 };
  const API = window.EARLY = { EASE, budget: w => EASE.b9 * Math.pow(EASE.growth, w - 9) };
  const hpOf = (s, p) => { const d = (typeof ZOMBIES !== 'undefined' && ZOMBIES[s.type]) || {}; return (d.hp || 0) * (s.hpMul || p.hpMul || 1); };
  function ease(p) { if (!p || p.eased || p.wave < EASE.from || p.wave > EASE.to) return p;
    let tot = 0; for (const s of p.spawns) if (!s.boss && s.sector !== 'GRAVE') tot += hpOf(s, p);
    const k = Math.max(EASE.floor, Math.min(1, API.budget(p.wave) / Math.max(1, tot)));
    if (k < 1) for (const s of p.spawns) if (!s.boss) s.hpMul = (s.hpMul || p.hpMul || 1) * k;
    p.eased = +k.toFixed(3); p.easeHP = Math.round(tot); return p; }
  API.ease = ease;
  const _bw = buildWave; buildWave = function () { return ease(_bw.apply(this, arguments)); };
  try { window.__game.early = API; } catch (e) {}
})();
