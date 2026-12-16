'use strict';
// v5.8.10 officer armour (v2 of v5.8.8): dark plate and deep red capes with gold only as trim; armoured mage robes with escalating baked staffs.
// Tier 1-6 = 2LT, LT, CPT, MAJ, LTC, COL for minions (rank 10-15); the Necromancer wears the same six tiers at hero levels 5/9/13/17/21/25.
// The art is baked offline (tools/baker/officers.py -> assets/officers/<unit>.webp): per unit, tier and heading a transparent armour layer
// that is composited with the body sprite (back layer under it: capes; front layer over it). Derived from u.rank / hero.level only,
// so save/load keeps it. Golems have no sprite, so they get a small canvas-drawn set. ?officerart=0 turns it off (old flat uniform returns).
(() => {
  const q = location.search, ON0 = !/officerart=0/.test(q);
  const HERO_LV = [5, 9, 13, 17, 21, 25];
  const SHEETS = {};            // unit -> {img, m, ready}
  const api = window.OFFICER_ART_API = { on: ON0, HERO_LV };
  const lowmem = () => typeof SPR_LOW !== 'undefined' && SPR_LOW;
  function tierOf(u) {
    if (!u) return 0;
    if (u === G.hero || u.isHero || u.utype === undefined && u.level !== undefined) { let t = 0; const L = u.level || 1; for (let i = 0; i < 6; i++) if (L >= HERO_LV[i]) t = i + 1; return t; }
    const r = u.rank; if (r === undefined || r < 10) return 0; return Math.min(6, r - 9);
  }
  api.tierOf = tierOf;
  function sheet(name) {
    if (!api.on || !window.OFFICER_ART || !OFFICER_ART[name]) return null;
    let s = SHEETS[name]; if (s) return s.ready ? s : null;
    s = SHEETS[name] = { m: OFFICER_ART[name], ready: false, img: new Image() };
    s.img.onload = () => { s.ready = true; }; s.img.src = 'assets/officers/' + name + '.webp?v=' + (window.V588_VERSION || '5.8.8') + 'g3';
    return null;
  }
  const covered = new Set(['warrior', 'mage', 'archer', 'runner', 'colossus']);
  const skipU = u => !u || u.dead || u.host || u.soulCart || u.engine || u.temp || u.revenant || u.unranked || u.utype === 'thrall' || u.utype === 'rboss' || u.rise > 0 || ((MINIONS[u.utype] || {}).merc);
  const faceOf = u => { const b = window.__game && __game.baked; return (b && b.on && u._bkF !== undefined && isFinite(u._bkF)) ? u._bkF : (u.face || 0); };
  function layer(u, name, sprName, part, tier) {
    const s = sheet(name); if (!s || !sprReady || !sprOn) return false;
    const d = SPR[sprName]; if (!d) return false; const m = s.m;
    const f = d.w / m.cell, sc = u.rise > 0 ? 1 - u.rise / .6 : 1, r = u.r, sp = (r / d.r) / d.P * sc;
    const lg = name !== 'hero' && u.atkAnim > 0 ? u.atkAnim * 25 : 0, fc = faceOf(u);
    const x = u.x + Math.cos(fc) * lg * .5, y = u.y + Math.sin(fc) * lg * .5;
    const dx = x - d.ax * sp, dy = y + r * .35 - d.ay * sp, di = ((Math.round(fc / (Math.PI / 4)) % 8) + 8) % 8;
    const row = (tier - 1) * 2 + (part === 'back' ? 1 : 0);
    ctx.drawImage(s.img, di * m.w, row * m.h, m.w, m.h, dx + m.ox * f * sp, dy + m.oy * f * sp, m.w * f * sp, m.h * f * sp);
    if (part === 'front' && m.tip && tier >= 3 && !lowmem() && typeof drawGlow === 'function') {   // soul-gem / crystal glow follows the baked staff tip
      const tp = m.tip[tier - 1][di], gx = dx + tp[0] * f * sp, gy = dy + tp[1] * f * sp, pl = 1 + Math.sin((G.time || 0) * 3 + u.x) * .12;
      ctx.globalCompositeOperation = 'lighter';
      drawGlow(gx, gy + (tier >= 6 ? 3 : 1.5), (tier >= 6 ? 13 : 8) * pl, tier >= 6 ? 'rgba(176,110,255,.30)' : 'rgba(110,255,200,.26)');
      ctx.globalCompositeOperation = 'source-over';
    }
    return true;
  }
  // golem (no body sprite): canvas set drawn in the unit's rotated frame, enough to read as gold epaulettes + plate
  function golem(u, tier, part) {
    const r = u.r, g = ctx; g.save(); g.translate(u.x, u.y); g.rotate(faceOf(u));
    const steel = '#2c2f3c', hi = '#4a4f62', gold = '#c8962e', red = '#8a1228';
    if (part === 'back') {
      // red cape: half-cape (one shoulder) at 2LT, then full, longer, wider, lined
      const len = r * (.9 + .22 * tier), wid = r * (tier === 1 ? .6 : 1.0 + .06 * tier), oy = tier === 1 ? -r * .5 : 0;
      g.fillStyle = red; g.beginPath(); g.moveTo(-r * .45, oy - wid * .6); g.lineTo(-r * .45 - len, oy - wid); g.lineTo(-r * .45 - len, oy + wid); g.lineTo(-r * .45, oy + wid * .6); g.closePath(); g.fill();
      if (tier >= 4) { g.fillStyle = '#2a0a14'; g.fillRect(-r * .45 - len, oy - wid, 3, wid * 2); }
      if (tier >= 5) { g.fillStyle = gold; g.fillRect(-r * .45 - len - 1, oy - wid, 1.5, wid * 2); }
    } else {
      g.fillStyle = steel; g.strokeStyle = '#0c0d12'; g.lineWidth = 1;
      g.beginPath(); g.ellipse(r * .2, 0, r * .5, r * .62, 0, 0, 7); g.fill(); g.stroke();      // breastplate
      if (tier >= 4) { g.fillStyle = red; g.fillRect(r * .5, -r * .2, r * .5, r * .4); }          // tabard
      for (const sd of [-1, 1]) {
        const cy = sd * r * .95;
        g.fillStyle = steel; g.beginPath(); g.ellipse(0, cy, r * (tier >= 2 ? .5 : .36), r * (tier >= 2 ? .5 : .36), 0, 0, 7); g.fill(); g.stroke();
        if (tier >= 2) { g.fillStyle = hi; g.beginPath(); g.ellipse(-r * .05, cy - sd * r * .05, r * .3, r * .3, 0, 0, 7); g.fill(); g.strokeStyle = gold; g.lineWidth = .8; g.beginPath(); g.ellipse(0, cy, r * .5, r * .5, 0, 0, 7); g.stroke(); g.strokeStyle = '#0c0d12'; g.lineWidth = 1; }
        g.fillStyle = gold; for (let j = -1; j <= 1; j++) g.fillRect(r * .15 * j - 1, cy + sd * r * (tier >= 2 ? .5 : .36), 2, 2);   // fringe
        if (tier >= 5) { g.fillStyle = steel; g.beginPath(); g.moveTo(r * .1, cy - 3); g.lineTo(r * .7, cy); g.lineTo(r * .1, cy + 3); g.fill(); }
      }
      if (tier >= 3) { g.fillStyle = steel; g.fillRect(r * .5, -r * .5, r * .22, r); }
      g.fillStyle = gold; g.fillRect(r * .66, -1.5, 3, 3);                                          // buckle
      if (tier >= 6) { g.strokeStyle = gold; g.lineWidth = 1; g.beginPath(); g.ellipse(0, 0, r * .85, r * 1.15, 0, 0, 7); g.stroke(); }
    }
    g.restore();
  }
  function glow(u, tier, t) {
    if (tier < 6 || lowmem() || typeof drawGlow !== 'function') return;
    const a = .07 + Math.sin(t * 2.2 + u.x) * .025;
    ctx.globalCompositeOperation = 'lighter'; drawGlow(u.x, u.y - u.r * .6, u.r * (tier >= 6 ? 2.6 : 2.1), 'rgba(255,170,90,' + a.toFixed(2) + ')'); ctx.globalCompositeOperation = 'source-over';
  }
  function motes(u) {
    const dt = G.time - (u._promoAt === undefined ? -9 : u._promoAt); if (!(dt >= 0 && dt < 1.5)) return;
    const n = lowmem() ? 6 : 12, r = u.r; ctx.save(); ctx.globalCompositeOperation = 'lighter';
    for (let i = 0; i < n; i++) {
      const t = dt - i * .05; if (t < 0 || t > 1.2) continue; const a = 1 - t / 1.2;
      const x = u.x + Math.sin(i * 2.4 + t * 3) * r * (.7 + (i % 3) * .25), y = u.y + r * .2 - t * (24 + (i % 4) * 7) - (u.hero ? 0 : 0), s = 1.2 + (i % 3) * .6;
      ctx.globalAlpha = a * .9; ctx.fillStyle = '#ffd76a'; ctx.beginPath(); ctx.arc(x, y, s, 0, 7); ctx.fill();
      ctx.globalAlpha = a * .5; ctx.fillRect(x - .4, y - s * 2.2, .8, s * 4.4); ctx.fillRect(x - s * 2.2, y - .4, s * 4.4, .8);
    }
    ctx.restore();
  }
  api.promote = u => { u._promoAt = G.time; };
  function around(fn, nameOf, sprOf, isHero) {
    return function (u, t) {
      if (!api.on || skipU(u) || (!isHero && u.utype === undefined)) return fn.apply(this, arguments);
      const tier = tierOf(u); if (!tier) return fn.apply(this, arguments);
      const name = isHero ? 'hero' : u.utype, sp = isHero ? 'hero' : (MSPR[u.utype] || ''), ok = SPR[sp] && sprReady && sprOn;
      const lift = typeof wallLift === 'function' ? wallLift(u) : 0, g = ctx;
      const remodel = isHero && window.__baked2 && __baked2.heroModel && __baked2.heroModel(u); // the baked Necromancer forms carry their own armour
      const drawPart = part => { if (remodel) return; g.save(); if (lift) g.translate(0, -lift); try { if (ok && covered.has(name) || name === 'hero' && ok) layer(u, name, sp, part, tier); else if (u.utype === 'golem') golem(u, tier, part); } finally { g.restore(); } };
      drawPart('back'); const res = fn.apply(this, arguments); drawPart('front');
      g.save(); if (lift) g.translate(0, -lift); glow(u, tier, t || 0); motes(u); g.restore();
      return res;
    };
  }
  function install() {
    if (typeof drawMinion === 'function') drawMinion = around(drawMinion, null, null, false);
    if (typeof drawHero === 'function') drawHero = around(drawHero, null, null, true);
    if (typeof giveXP === 'function') {
      const old = giveXP;
      giveXP = function () { const h = G.hero, b = h ? tierOf(h) : 0, r = old.apply(this, arguments); if (h && !h.dead && tierOf(h) > b) api.promote(h); return r; };
    }
  }
  api.covers = u => api.on && tierOf(u) > 0 && covered.has(u.utype);
  window.__game = window.__game || {}; try { Object.assign(window.__game, { officerArt: api }); } catch (e) {}
  install();
})();
