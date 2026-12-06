'use strict';
// v5.8.11 "Clear Field": a calmer combat HUD so the siege stays visible at 1440x900. Add ?hud=classic for the old HUD.
//  * ONE primary centre alert at a time (#clearAlert), chosen by priority: base under attack > Necromancer fallen/respawn >
//    Marshal/horn/charge/boss > wave intel/kills > everything else. Lower ones queue (one per kind, latest wins) and fade in ~3.5 s.
//  * Toasts move to a bottom-left corner above the hero panel, at most 2 at a time, 3 s each; unlock and income toasts merge,
//    and the "place your Necropolis" prompt is dropped the moment the Necropolis is placed.
//  * World labels (soul wells, boss/elite nameplates, "N x184" sector counts, "S ASSAULT" stickers) are hidden unless hovered;
//    direction of the push is a small edge chevron instead of text.
//  * One-row top bar (the duplicate Necropolis bar and version tag fold away; the big bar under the top row stays).
// The original banner()/toast() still run (so #banner / #toasts keep their text for tests and screen readers); this layer only
// decides what is shown.
(() => {
  const VER = '5.8.11';
  if (/[?&]hud=classic/.test(location.search)) { window.HUD_CLEAR = { on: false, version: VER }; return; }
  if (typeof banner !== 'function' || typeof toast !== 'function' || typeof update !== 'function' || typeof render !== 'function' || typeof ctx === 'undefined') { window.HUD_CLEAR = { on: false, version: VER, error: 'hooks missing' }; return; }

  const $$ = id => document.getElementById(id);
  const strip = h => String(h).replace(/<small>/gi, ' \u2014 ').replace(/<[^>]+>/g, '').replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
  let clock = 0; // game seconds at 1x (update() calls advance it; a paused game holds its alert)

  // ---------- style ----------
  const css = document.createElement('style'); css.id = 'hudClearCss';
  css.textContent = `
  body.hudc #banner:not(.show){visibility:hidden}
  body.hudc #cmdIntelC,body.hudc #cmdBark,body.hudc #siege53{display:none!important}
  #clearAlert{position:fixed;left:50%;top:84px;transform:translateX(-50%);max-width:min(640px,88vw);text-align:center;z-index:8;pointer-events:none;opacity:0;transition:opacity .3s;padding:6px 20px 7px;background:linear-gradient(rgba(22,17,24,.86),rgba(11,9,15,.86));border:1px solid rgba(205,190,150,.42);border-radius:3px;box-shadow:0 0 0 1px rgba(0,0,0,.65),0 5px 16px rgba(0,0,0,.55);font:700 19px Georgia,'Times New Roman',serif;letter-spacing:.05em;text-shadow:0 1px 3px #000}
  #clearAlert small{display:block;font:500 13px Georgia,serif;letter-spacing:.02em;color:#d3cab2;margin-top:2px;text-shadow:0 1px 2px #000}
  #clearAlert b{color:#f0e2b6}
  #clearAlert.p1{border-color:rgba(232,104,84,.8)}#clearAlert.p2{border-color:rgba(205,150,120,.75)}#clearAlert.p3{border-color:rgba(214,170,98,.65)}
  body.hudc #toasts{position:fixed!important;left:12px!important;top:auto!important;bottom:var(--hudToastB,224px)!important;flex-direction:column;gap:3px;z-index:7}
  body.hudc #toasts div{font-size:12px;max-width:340px;padding:2px 8px;animation:none!important;transition:opacity .35s;background:rgba(12,9,16,.74);border-left:2px solid #9fe36d;color:#d8cfb8;opacity:1}
  body.hudc #top{flex-wrap:wrap!important;gap:4px 2px!important;padding:4px 7px!important;max-width:calc(100% - 66px)!important}
  body.hudc #ley54 .tr{width:58px}body.hudc #ley54{padding:2px 6px 2px 5px;gap:4px}
  body.hudc #timer{min-width:0!important}
  body.hudc #docTag{font-size:0!important;padding:2px 6px!important}body.hudc #docTag::first-letter{font-size:13px}
  body.hudc #top .btn{padding:3px 5px!important}
  body.hudc #top>.bar,body.hudc #top>span[title="Necropolis HP"],body.hudc #ver53{display:none!important}
  body.hudc #top #buildingAlert{position:fixed;left:8px;top:50px;max-width:360px;white-space:normal;text-align:left;z-index:9}
  body.hudc #baseHud{top:46px;width:260px}
  `;
  document.head.appendChild(css);
  document.body.classList.add('hudc');
  const alertEl = document.createElement('div'); alertEl.id = 'clearAlert'; alertEl.setAttribute('role', 'status'); alertEl.setAttribute('aria-live', 'polite'); document.body.appendChild(alertEl);
  try { const hb = $$('helpBtn'), v = $$('ver53'); if (hb && v) hb.title = (hb.title ? hb.title + ' \u00b7 ' : '') + v.textContent.trim(); } catch (e) {}

  // ---------- classification ----------
  const R_BASE = /necropolis[^.]*(below|critical|heavy attack|under attack)|necropolis (critical|under)/i;
  const R_NECRO = /necromancer (has fallen|rises again)|respawning at/i;
  const R_ARMY = /marshal|\bhorn\b|sounds the charge|charges!|\brams?\b|siege|main assault|assault|pushes from|hold the line|formation/i;
  const R_BOSS = /approaches from|joins the horde|leaves its lair|leviathan|hellhound|alpha|stalker|rot king|bone dragon|awooo|defence tower has fallen/i;
  const R_KILL = /destroyed|has fallen|captured|discovered/i;
  const R_RESP = /^respite/i;
  const R_INTEL = /^wave \d|wave \d+|undead incoming|intel|adapt|next wave|hits your|flank|weak (north|south|east|west)|commander|herald/i;
  function cls(text, src) {
    if (R_BASE.test(text)) return { p: 1, cat: 'base' };
    if (R_NECRO.test(text)) return { p: 2, cat: 'necro' };
    if (R_ARMY.test(text)) return { p: 3, cat: 'army' };
    if (R_BOSS.test(text)) return { p: 3, cat: 'boss' };
    if (R_KILL.test(text)) return { p: 4, cat: 'kill' };
    if (R_RESP.test(text)) return { p: 5, cat: 'respite' };
    if (R_INTEL.test(text) || src === 'intel') return { p: 4, cat: 'intel' };
    return { p: src === 'bark' ? 3 : 5, cat: src === 'bark' ? 'army' : 'info' };
  }

  // ---------- the single alert slot ----------
  let cur = null; const pend = []; const lastShown = {};
  function paint() {
    if (!cur) { alertEl.style.opacity = '0'; return; }
    alertEl.className = 'p' + Math.min(cur.p, 3);
    alertEl.innerHTML = cur.html; alertEl.style.color = cur.col || '#e6dcc0'; alertEl.style.opacity = '1';
  }
  function show(a) { cur = a; a.t0 = clock; lastShown[a.cat] = clock; paint(); }
  function addPend(a) {
    a.q = clock; const i = pend.findIndex(x => x.cat === a.cat); if (i >= 0) pend.splice(i, 1); pend.push(a);
    while (pend.length > 4) { let w = 0; for (let k = 1; k < pend.length; k++) if (pend[k].p > pend[w].p || (pend[k].p === pend[w].p && pend[k].q < pend[w].q)) w = k; pend.splice(w, 1); }
  }
  function enqueue(a) {
    if ((a.cat === 'base' || a.cat === 'necro') && lastShown[a.cat] != null && clock - lastShown[a.cat] < 6) return; // no nagging
    if (cur && cur.cat === a.cat) { if (cur.key === a.key) return; cur.html = a.html; cur.col = a.col; cur.key = a.key; if (a.p <= 3) cur.t0 = clock; paint(); return; }
    if (!cur) { show(a); return; }
    if (a.p < cur.p) { if (cur.p <= 4 && cur.dur - (clock - cur.t0) > 1.5) { cur.dur = 2.2; addPend(cur); } show(a); return; }
    addPend(a);
  }
  function mk(html, col, dur, c, key) { return { html, col, dur: Math.max(2.4, Math.min(c.p <= 2 ? 3.8 : 3.4, dur || 3.4)), p: c.p, cat: c.cat, key: key || strip(html) }; }

  // ---------- toasts: corner, max 2 ----------
  const tl = []; const MAXT = 2; let unlockNames = [];
  function dropToast(t) { try { t.el.remove(); } catch (e) {} const i = tl.indexOf(t); if (i >= 0) tl.splice(i, 1); }
  function addToast(msg, col, cat, dur, kind) {
    const old = cat ? tl.find(t => t.cat === cat) : null;
    if (old) { old.el.innerHTML = msg; old.el.style.borderLeftColor = col; old.t0 = clock; old.el.style.opacity = '1'; return old; }
    const box = $$('toasts'); if (!box) return null;
    const el = document.createElement('div'); el.innerHTML = msg; el.style.borderLeftColor = col; box.appendChild(el);
    const t = { el, t0: clock, dur: dur || 3, cat, kind }; tl.push(t);
    while (tl.length > MAXT) { const v = tl.find(x => x.kind !== 'doc') || tl[0]; dropToast(v); }
    return t;
  }

  // ---------- hooks: banner / toast ----------
  const _banner = banner;
  banner = function (html, col, dur) {
    const r = _banner.apply(this, arguments); // keeps #banner text current
    try {
      if (dur >= 100) return r; // 'Paused' stays on the classic banner
      const text = strip(html), c = cls(text, 'banner');
      enqueue(mk(html, col, dur, c));
    } catch (e) { console.error(e); }
    return r;
  };
  const _toast = toast;
  toast = function (msg, col) {
    const r = _toast.apply(this, arguments); // keeps #toasts children text
    try {
      const box = $$('toasts');
      // _toast appended its own node; take it over so we control lifetime
      const last = box && box.lastElementChild; if (last) last.remove();
      const text = strip(msg);
      if (/now place your necropolis/i.test(text)) { if (G.mode !== 'placeBase') return r; addToast(msg, col, 'doc', 40, 'doc'); return r; }
      const c = cls(text, 'toast');
      if (c.p <= 2) { enqueue(mk('<span>' + msg + '</span>', col, 3.6, c)); return r; }
      let cat = 'misc:' + text.slice(0, 14), out = msg;
      if (/unlocked:/i.test(text)) {
        cat = 'unlock'; const m = /unlocked:\s*([^\[]+)/i.exec(text); const nm = m ? m[1].trim() : text;
        if (!tl.some(t => t.cat === 'unlock')) unlockNames = [];
        if (!unlockNames.includes(nm)) unlockNames.push(nm);
        out = '\ud83d\udd13 Unlocked: ' + unlockNames.slice(0, 3).join(', ') + (unlockNames.length > 3 ? ' +' + (unlockNames.length - 3) : '');
      } else if (/wave income|wave early|called the wave/i.test(text)) cat = 'gold';
      else if (/^(\W\s*)?under attack:/i.test(text)) cat = 'attack';
      else if (/restocked/i.test(text)) cat = 'shop';
      addToast(out, col, cat, /unlocked:/i.test(text) ? 3.4 : 3);
    } catch (e) { console.error(e); }
    return r;
  };

  // ---------- mirror the other centre messages (commander intel, Marshal bark, siege banner) into the same slot ----------
  const seen = new WeakMap(), lastKey = {};
  function watch(id, src) {
    const el = $$(id); if (!el || seen.has(el)) return; seen.set(el, 1);
    new MutationObserver(() => {
      try {
        const text = (el.textContent || '').replace(/\s+/g, ' ').trim(); if (!text) return;
        const key = text.replace(/\d+/g, '#'); if (lastKey[id] === key) return; lastKey[id] = key;
        let c = cls(text, src);
        if (id === 'siege53') c = /assault is hitting|siege is hitting|hitting from/i.test(text) ? { p: 3, cat: 'army' } : /leviathan/i.test(text) ? { p: 3, cat: 'boss' } : { p: 4, cat: 'intel' };
        enqueue(mk(el.innerHTML, id === 'cmdBark' ? (el.style.color || '#ffcf8a') : '#e6dcc0', 3.4, c, key));
      } catch (e) {}
    }).observe(el, { childList: true, characterData: true, subtree: true });
  }
  function attach() { watch('cmdIntelC', 'intel'); watch('cmdBark', 'bark'); watch('siege53', 'siege'); }
  attach(); setInterval(attach, 700);

  // ---------- tick ----------
  function tick() {
    if (cur) {
      const age = clock - cur.t0;
      if (age >= cur.dur) { cur = null; alertEl.style.opacity = '0'; }
      else if (age > cur.dur - .5) alertEl.style.opacity = String(Math.max(0, (cur.dur - age) / .5));
    }
    if (!cur && pend.length) {
      for (let i = pend.length - 1; i >= 0; i--) if (clock - pend[i].q > 9) pend.splice(i, 1);
      if (pend.length) { let b = 0; for (let k = 1; k < pend.length; k++) if (pend[k].p < pend[b].p || (pend[k].p === pend[b].p && pend[k].q < pend[b].q)) b = k; const a = pend.splice(b, 1)[0]; show(a); }
    }
    for (let i = tl.length - 1; i >= 0; i--) {
      const t = tl[i], age = clock - t.t0;
      if (t.kind === 'doc' ? (G.mode !== 'placeBase' || age > t.dur) : age >= t.dur) { dropToast(t); continue; }
      t.el.style.opacity = age > t.dur - .6 && t.kind !== 'doc' ? String(Math.max(0, (t.dur - age) / .6)) : '1';
    }
    const bn = $$('banner'); if (bn) bn.classList.toggle('show', !!G.paused && /^paused/i.test(bn.textContent || ''));
  }
  const _update = update;
  update = function (dt) { clock += dt / Math.max(1, G.speed || 1); const r = _update.apply(this, arguments); if (cur || pend.length || tl.length) tick(); return r; };
  setInterval(() => { tick(); try { const b = $$('bottom'); if (b) document.documentElement.style.setProperty('--hudToastB', Math.round(innerHeight - b.getBoundingClientRect().top + 8) + 'px'); } catch (e) {} }, 250);

  // ---------- world labels: hidden unless hovered ----------
  let skip = null;
  const P = CanvasRenderingContext2D.prototype, _ft = P.fillText, _st = P.strokeText;
  P.fillText = function (t) { if (skip && skip(String(t))) return; return _ft.apply(this, arguments); };
  P.strokeText = function (t) { if (skip && skip(String(t))) return; return _st.apply(this, arguments); };
  const withSkip = (f, fn) => { const prev = skip; skip = f; try { return fn(); } finally { skip = prev; } };
  const mouseWorld = () => { try { if (typeof input !== 'undefined' && input.mx != null) return screenToWorld(input.mx, input.my); } catch (e) {} return null; };

  if (typeof drawWells === 'function') {
    const _dw = drawWells;
    drawWells = function (t) {
      let allow = G.build === 'harvester';
      if (!allow && G.wells) { const w = mouseWorld(); if (w) allow = G.wells.some(q => Math.hypot(q.x - w.x, q.y - w.y) < 90); }
      return allow ? _dw.apply(this, arguments) : withSkip(s => /SOUL WELL|^DRY$/.test(s), () => _dw.apply(this, arguments));
    };
  }
  const _dew = drawEdgeWarnings;
  drawEdgeWarnings = function (t) {
    const rz = G.raidWarn && G.raidWarn.z && G.raidWarn.z.name;
    return withSkip(s => /^[A-Z]{1,2} \u00d7\d+$/.test(s) || (rz && s === rz), () => _dew.apply(this, arguments));
  };
  if (typeof drawFrontArrows53 === 'function' && typeof sectorWorld === 'function') {
    drawFrontArrows53 = function (t) { // chevron only: no text boxes
      if (G.mode !== 'play') return;
      const list = [], F = G.front;
      if (F && G.emitters.length) { const rem = F.push - (G.time - F.t0); for (const s of F.sectors) list.push({ p: sectorWorld(s), hot: G.pushOn || rem < 10 }); }
      else if (G.counting && G.plan && G.plan.fronts && G.wave > 0 && G.nextIn <= 25) for (const s of G.plan.fronts) list.push({ p: sectorWorld(s), hot: false });
      try { const L = levPending53(); if (L) list.push({ p: pullSpawn(clamp(L.s.x, .3, MW - .3) * T, clamp(L.s.y, .3, MH - .3) * T), hot: true }); } catch (e) {}
      const cx = VW / 2, cy = (VH - 160) / 2, pulse = .55 + .45 * Math.sin(t * 5);
      for (const w of list) {
        const sx = (w.p.x - cam.x) * cam.z, sy = (w.p.y - cam.y) * cam.z, dx = sx - cx, dy = sy - cy, a = Math.atan2(dy, dx), W2 = VW / 2 - 40, H2 = (VH - 160) / 2 - 30;
        if (Math.abs(dx) <= W2 && Math.abs(dy) <= H2) continue;
        const k = Math.min(W2 / Math.abs(dx || 1e-6), H2 / Math.abs(dy || 1e-6)), px = cx + dx * k, py = cy + dy * k, s = w.hot ? 13 : 10;
        ctx.save(); ctx.translate(px, py); ctx.rotate(a); ctx.globalAlpha = (w.hot ? .5 : .32) + .25 * pulse;
        ctx.fillStyle = w.hot ? '#c9442f' : '#cfa24a'; ctx.strokeStyle = 'rgba(0,0,0,.7)'; ctx.lineWidth = 1.5;
        ctx.beginPath(); ctx.moveTo(s, 0); ctx.lineTo(-s * .6, -s * .75); ctx.lineTo(-s * .2, 0); ctx.lineTo(-s * .6, s * .75); ctx.closePath(); ctx.fill(); ctx.stroke(); ctx.restore();
      }
    };
  }
  const _render = render;
  render = function () {
    const hide = new Set();
    try {
      const w = mouseWorld();
      for (const z of zombies) { if (!z.alive || !(z.boss || z.elite)) continue; if (w && Math.hypot(z.x - w.x, z.y - w.y) < (z.r || 20) + 34) continue; hide.add(z.elite ? z.name : (z.def && z.def.name)); }
    } catch (e) {}
    return hide.size ? withSkip(s => hide.has(s), () => _render.apply(this, arguments)) : _render.apply(this, arguments);
  };

  window.HUD_CLEAR = { on: true, version: VER, tick, get alert() { return cur && { p: cur.p, cat: cur.cat, text: strip(cur.html) }; }, get queued() { return pend.map(a => a.cat + ':' + a.p); }, get toasts() { return tl.map(t => strip(t.el.innerHTML)); }, get clock() { return clock; } };
})();
