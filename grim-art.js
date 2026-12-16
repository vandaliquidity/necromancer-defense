'use strict';
// v5.9 grim pass: (1) ray-traced skeleton bodies for the player's undead (tools/baker/skeletons.py -> assets/skeletons/*.webp),
// swapped into the sprite table once both are decoded (same cell layout, so frames, tints, corpses and officer armour keep working);
// (2) moonlit colour grade: the world is pulled to a cool, desaturated night (one multiply + one saturation pass per frame, drawn
// before health bars / labels so the UI keeps its colours), then warm firelight is added back only around the Necropolis,
// braziers and torches (cached radial sprites, 'lighter'); (3) a feathered fog-of-war edge (blurred per-tile alpha, computed only
// when the fog changes); the old drifting mist veil is switched off. ?grim=0 turns the grade/fog changes off, ?skel=0 keeps the old skeleton sprites.
(() => {
  const q = location.search;
  const G9 = window.__grim = { grade: !/grim=0/.test(q), skel: !/skel=0/.test(q), skelReady: false, stats: {} };
  // ------------------------------------------------------------------ 1. skeletons
  const SA = window.SKEL_ART;
  function swapSkeletons() {
    if (!SA || !G9.skel) { G9.skelReady = true; return; }
    const names = Object.keys(SA.units); let left = names.length;
    const V = '?v=' + (SA.version || 1);
    for (const k of names) {
      const m = SA.units[k], im = new Image(); im.decoding = 'async';
      const done = () => { if (--left === 0) { G9.skelReady = true; } };
      im.onload = () => {
        try {
          // sheets are baked at up x the classic resolution and drawn up x larger (same anchor, radius, hitbox and spacing);
          // on low-memory devices (SPR_LOW scaled the classic sheet by f0) the resolution boost is dropped, the larger draw is kept
          const old = SPR[k], up = m.up || 1, f0 = old && m.w0 ? old.w / m.w0 : 1, q = f0 < .999 ? f0 / up : 1;
          const d = Object.assign(old || { kind: 'unit' }, { w: Math.round(m.w * q), h: Math.round(m.h * q), ax: m.ax * q, ay: m.ay * q, P: m.P * q / up,
            r: m.r, cols: m.cols, rows: m.rows, nf: m.nf, walk: m.walk, lay: m.lay });
          const W = d.w * d.cols, H = d.h * d.rows, c = mkCanvas(W, H), g = c.getContext('2d');
          if (W !== im.width) { g.imageSmoothingEnabled = true; g.imageSmoothingQuality = 'high'; }
          g.drawImage(im, 0, 0, W, H);
          // round 4: the moonlight grade (desaturate + cool soft-light + cool multiply) turned the bone grey-blue; pre-warm the
          // sheets once at load (multiply by a warm ivory, alpha restored) so the bone still reads warm ivory after the grade
          // (composited over black first so the soft baked shadows stay dark instead of taking the fill colour)
          if (G9.grade) { g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#000'; g.fillRect(0, 0, W, H);
            g.globalCompositeOperation = 'multiply'; g.fillStyle = (G9.tone && G9.tone.boneWarm) || 'rgb(255,238,208)'; g.fillRect(0, 0, W, H);
            g.globalCompositeOperation = 'destination-in'; g.drawImage(im, 0, 0, W, H); g.globalCompositeOperation = 'source-over'; }
          const fx = d.w / m.w, fy = d.h / m.h, n = d.cols * d.rows, o = new Array(n), B = m.bb;
          for (let i = 0; i < n; i++) { const j = 2 + i * 4; if (B[j] < 0) { o[i] = null; continue; }
            const x0 = Math.floor(B[j] * fx), y0 = Math.floor(B[j + 1] * fy); o[i] = [x0, y0, Math.min(d.w, Math.ceil((B[j] + B[j + 2]) * fx)) - x0, Math.min(d.h, Math.ceil((B[j + 1] + B[j + 3]) * fy)) - y0]; }
          d.img = c; d.bb56 = o; d.skel9 = 1; SPR[k] = d;
          try { for (const key in SPRT) if (key.startsWith(k + '|')) delete SPRT[key]; } catch (e) {}
          G9.stats[k] = W * H * 4;
        } catch (e) { console.warn('skeleton art', k, e); }
        try { im.src = ''; } catch (e) {}
        done();
      };
      im.onerror = () => { console.warn('skeleton art missing', k); done(); };
      im.src = 'assets/skeletons/' + k + '.webp' + V;
    }
  }
  (function waitSprites() { if (typeof sprReady !== 'undefined' && sprReady) swapSkeletons(); else setTimeout(waitSprites, 120); })();

  // ------------------------------------------------------------------ 2. fog: feathered edge, cool night tone
  if (typeof redrawFog === 'function' && typeof fogImg !== 'undefined') {
    const _rf = redrawFog; let A = null, Bf = null;
    redrawFog = function () {
      if (!G9.grade) return _rf.apply(this, arguments);
      const d = fogImg.data, W = MW, H = MH, n = W * H;
      if (!A || A.length !== n) { A = new Float32Array(n); Bf = new Float32Array(n); }
      const EX = (typeof ACT2 !== 'undefined' && ACT2) ? 70 : 100;
      for (let i = 0; i < n; i++) A[i] = VIS[i] ? 0 : (explored[i] ? EX : 255);
      // two separable [1 2 3 2 1] passes = soft ~3-tile feather (cheap: runs only when the fog changes)
      for (let p = 0; p < 2; p++) {
        for (let y = 0; y < H; y++) { const r = y * W; for (let x = 0; x < W; x++) { const a = x > 1 ? x - 2 : 0, b = x > 0 ? x - 1 : 0, c = x < W - 1 ? x + 1 : W - 1, e = x < W - 2 ? x + 2 : W - 1;
          Bf[r + x] = (A[r + a] + 2 * A[r + b] + 3 * A[r + x] + 2 * A[r + c] + A[r + e]) / 9; } }
        for (let y = 0; y < H; y++) { const ya = (y > 1 ? y - 2 : 0) * W, yb = (y > 0 ? y - 1 : 0) * W, yc = (y < H - 1 ? y + 1 : H - 1) * W, ye = (y < H - 2 ? y + 2 : H - 1) * W, r = y * W;
          for (let x = 0; x < W; x++) A[r + x] = (Bf[ya + x] + 2 * Bf[yb + x] + 3 * Bf[r + x] + 2 * Bf[yc + x] + Bf[ye + x]) / 9; }
      }
      for (let i = 0; i < n; i++) { const k = i * 4, a = A[i]; const u = a > 200 ? (a - 200) / 55 : 0;
        d[k] = 4 * (1 - u); d[k + 1] = 5 * (1 - u); d[k + 2] = 9 * (1 - u); d[k + 3] = a < 4 && VIS[i] ? 0 : a; }
      fogG.putImageData(fogImg, 0, 0); G.fogDirty = false;
    };
  }

  // ------------------------------------------------------------------ 4. Act II ground: snow, churned mud and ash instead of flat grey
  const GM2 = window.BAKED && BAKED.ground, A2T = {}; let a2want = 0, a2got = 0, a2start = false;
  function a2load() { if (a2start || !GM2) return; a2start = true;
    for (const n of ['snow', 'slush', 'ash', 'rime']) { if (!GM2.tiles[n]) continue; a2want++; const im = new Image(); im.decoding = 'async';
      im.onload = () => { A2T[n] = im; if (++a2got === a2want) a2redo(); }; im.onerror = () => console.warn('act2 ground missing', n); im.src = 'assets/baked/ground_' + n + '.webp?v=g3'; } }
  const a2on = () => G9.grade && !/[?&]ground=0/.test(q) && typeof ACT2 !== 'undefined' && ACT2 && typeof G !== 'undefined' && G.campaignTerrain;
  function a2redo() { try { if (a2on() && (G.mode === 'play' || G.mode === 'paused')) withSeed((G.mseed || 0), () => renderTerrain()); } catch (e) { console.warn('act2 ground', e); } }
  function a2paint() {
    if (!(A2T.snow && A2T.slush && A2T.ash)) return false;
    const t0 = performance.now(), mw = Math.ceil(WPX / 8), mh = Math.ceil(HPX / 8), sd = (G.mseed || 0) ^ 0x2a2;
    const mk = () => { const c = mkCanvas(mw, mh); return [c, c.getContext('2d'), null]; };
    const L = { snow: mk(), slush: mk(), ash: mk(), rime: mk() };
    for (const k in L) L[k][2] = L[k][1].createImageData(mw, mh);
    const sm = (a, b, x) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
    for (let y = 0; y < mh; y++) for (let x = 0; x < mw; x++) { const wx = x * 8, wy = y * 8, i = (y * mw + x) * 4;
      const sv = fbm(wx / 520, wy / 520, sd + 1) + (fbm(wx / 70, wy / 70, sd + 2) - .5) * .22 + (fbm(wx / 26, wy / 26, sd + 7) - .5) * .1;
      const sn = sm(.35, .53, sv), ri = sm(.26, .44, sv);   // round 3: wider, feathered snow edge + thin rime reaching past it
      const mu = sm(.52, .68, fbm(wx / 300, wy / 300, sd + 3) + (fbm(wx / 50, wy / 50, sd + 4) - .5) * .25) * (1 - sn * .5);
      const as = sm(.56, .73, fbm(wx / 380, wy / 380, sd + 5) + (fbm(wx / 60, wy / 60, sd + 6) - .5) * .2) * (1 - sn * .8);
      L.snow[2].data[i + 3] = sn * 235; L.rime[2].data[i + 3] = ri * 230; L.slush[2].data[i + 3] = mu * 225; L.ash[2].data[i + 3] = as * 215;
      for (const k in L) { L[k][2].data[i] = L[k][2].data[i + 1] = L[k][2].data[i + 2] = 255; } }
    for (const k in L) L[k][1].putImageData(L[k][2], 0, 0);
    const CH = 1024, cc = mkCanvas(CH, CH), c = cc.getContext('2d');
    const layer = (img, mask, sc) => { const pat = c.createPattern(img, 'repeat');
      for (let cy = 0; cy < HPX; cy += CH) for (let cx = 0; cx < WPX; cx += CH) { const w = Math.min(CH, WPX - cx), h = Math.min(CH, HPX - cy);
        c.setTransform(1, 0, 0, 1, 0, 0); c.globalCompositeOperation = 'source-over'; c.clearRect(0, 0, CH, CH);
        c.save(); c.translate(-cx, -cy); c.scale(sc, sc); c.fillStyle = pat; c.fillRect(cx / sc, cy / sc, w / sc + 2, h / sc + 2); c.restore();
        c.globalCompositeOperation = 'destination-in'; c.imageSmoothingEnabled = true; c.drawImage(mask, cx / 8, cy / 8, w / 8 + 1, h / 8 + 1, 0, 0, w + 8, h + 8);
        tg.drawImage(cc, 0, 0, w, h, cx, cy, w, h); } };
    tg.save(); tg.setTransform(1, 0, 0, 1, 0, 0); tg.globalAlpha = 1; tg.globalCompositeOperation = 'source-over';
    layer(A2T.ash, L.ash[0], 1); layer(A2T.slush, L.slush[0], 1.1); if (A2T.rime) layer(A2T.rime, L.rime[0], 1); layer(A2T.snow, L.snow[0], 1);
    tg.restore();
    try { miniTerr.getContext('2d').drawImage(terr, 0, 0, 240, 182); } catch (e) {}
    G9.stats.a2ground = performance.now() - t0; return true;
  }
  if (typeof renderTerrain === 'function') {
    const _rt = renderTerrain;
    renderTerrain = function () { const out = _rt.apply(this, arguments); try { if (a2on()) { a2load(); a2paint(); } } catch (e) { console.warn('act2 ground', e); } return out; };
  }

  // ------------------------------------------------------------------ 3. moonlight grade + firelight
  const LIGHT = { base: [300, 1.0], pyre: [150, .85], catapult: [95, .55], mortar: [95, .55], cauldron: [120, .65], merc: [120, .6], lantern: [120, .75],
    spike: [80, .45], obelisk: [80, .4], lich: [85, .4], soulLance: [80, .4], sniper: [80, .4], bell: [80, .4], beacon: [90, .5], outpost: [100, .55],
    harvester: [90, .45], barracks: [120, .6], workshop: [120, .6], dtower: [130, .6] };
  const ZLIGHT = { tower: [130, .7], gate: [150, .8], heart: [170, .8], crypt: [110, .55], battery: [120, .6], outpost: [120, .6], general: [120, .6] };
  let warm = null;
  function warmSpr() {
    if (warm) return warm; const c = mkCanvas(256, 256), g = c.getContext('2d'), gr = g.createRadialGradient(128, 128, 0, 128, 128, 128);
    gr.addColorStop(0, 'rgba(255,150,70,.42)'); gr.addColorStop(.35, 'rgba(240,110,45,.20)'); gr.addColorStop(.7, 'rgba(200,80,30,.06)'); gr.addColorStop(1, 'rgba(160,60,20,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 256, 256); return (warm = c);
  }
  G9.tone = { soft: 'rgb(84,94,122)', mul: 'rgb(200,208,230)', sat: .2, fire: 1.0 };
  window.__grimWorld = function (t, vx, vy, vw, vh) {
    if (!G9.grade) return;
    const low = typeof GFX563 !== 'undefined' && GFX563.glowSkip;
    ctx.save();
    // moonlight: desaturate, then a cool multiply (screen space, one quad each)
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (!low) { ctx.globalCompositeOperation = 'saturation'; ctx.globalAlpha = G9.tone.sat; ctx.fillStyle = '#808080'; ctx.fillRect(0, 0, VW, VH); }
    // soft-light with a cool dark tone: pulls the mid-tones down and cools them while blacks stay black and highlights stay bright (contrast, not haze)
    ctx.globalCompositeOperation = 'soft-light'; ctx.globalAlpha = 1; ctx.fillStyle = G9.tone.soft; ctx.fillRect(0, 0, VW, VH);
    ctx.globalCompositeOperation = 'multiply'; ctx.fillStyle = G9.tone.mul; ctx.fillRect(0, 0, VW, VH);
    ctx.restore();
    // firelight back in world space, only where there is fire
    ctx.save(); ctx.globalCompositeOperation = 'lighter'; const S = warmSpr(), fl = .9 + .1 * Math.sin(t * 7.3) * Math.sin(t * 3.1), k0 = G9.tone.fire;
    for (const b of buildings) { const L = LIGHT[b.type]; if (!L || !b.alive && b.alive !== undefined) continue; if (!inView(b.x, b.y, L[0])) continue;
      if (typeof explored !== 'undefined' && !explored[tileAt(b.x, b.y)]) continue;
      const r = L[0] * (b.type === 'base' ? 1 : 1 + .12 * (b.lvl || 0)); ctx.globalAlpha = Math.min(1, L[1] * fl * k0); ctx.drawImage(S, b.x - r, b.y - r * .8 - 10, r * 2, r * 1.6); }
    if (typeof zombies !== 'undefined') for (const z of zombies) { if (!z.alive || !z.siegeStructure) continue; const L = ZLIGHT[z.siegeStructure]; if (!L || !inView(z.x, z.y, L[0])) continue;
      if (!explored[tileAt(z.x, z.y)]) continue; const r = L[0]; ctx.globalAlpha = Math.min(1, L[1] * fl * k0); ctx.drawImage(S, z.x - r, z.y - r * .8 - 12, r * 2, r * 1.6); }
    ctx.restore();
  };
  // round 2: no milky veil. The v5.6 drifting mist sprites (light grey-violet, on the #ov56 overlay canvas) washed the whole
  // battlefield out; with the grade on they are switched off. The existing dark vignette on that overlay stays, so no second
  // vignette is drawn on the game canvas any more (one full-screen draw less per frame).
  try { if (G9.grade && typeof fog56On !== 'undefined') fog56On = false; } catch (e) {}
  G9.setGrade = v => { G9.grade = !!v; try { fog56On = !G9.grade; } catch (e) {} try { G.fogDirty = true; } catch (e) {} };
})();
