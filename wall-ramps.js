'use strict';

// Ordinary movement orders can cross between ground and wall walkways at ramps.
const WALL_HEIGHT = 22;
function wallAtTile(t) { const b = t >= 0 && bAt[t]; return b && b.alive && b.type === 'wall' && !b.siegeEnemy ? b : null; }
function rampAtTile(t) { const b = t >= 0 && bAt[t]; return b && b.alive && b.type === 'ramp' ? b : null; }
function rampEnds(b) {
  const preview = b.rampDY == null && rampDirection(b.tx, b.ty);
  const dx = b.rampDX ?? (preview ? preview.dx : 0), dy = b.rampDY ?? (preview ? preview.dy : -1);
  return { top: tileAt(b.x + dx * T, b.y + dy * T), bottom: tileAt(b.x - dx * T, b.y - dy * T), dx, dy };
}
function rampDirection(tx, ty) {
  for (const [dx, dy] of [[0, -1], [0, 1], [-1, 0], [1, 0]]) {
    const top = tileAt((tx + .5 + dx) * T, (ty + .5 + dy) * T);
    const bottom = tileAt((tx + .5 - dx) * T, (ty + .5 - dy) * T);
    if (wallAtTile(top) && bottom >= 0 && !bAt[bottom]) return { dx, dy };
  }
  return null;
}
function wallLift(u) {
  const t = tileAt(u.x, u.y);
  if (u.wallLevel && wallAtTile(t)) return WALL_HEIGHT;
  const ramp = rampAtTile(t);
  if (!ramp || !wallAtTile(rampEnds(ramp).top)) return 0;
  const { dx, dy } = rampEnds(ramp);
  return WALL_HEIGHT * clamp(.5 + ((u.x - ramp.x) * dx + (u.y - ramp.y) * dy) / T, 0, 1);
}
function wallAtPoint(w) {
  return buildings.find(b => b.alive && b.type === 'wall' && Math.abs(w.x - b.x) < T / 2 &&
    Math.abs(w.y - (b.y - WALL_HEIGHT)) < 10) || wallAtTile(tileAt(w.x, w.y));
}
TOWERS.ramp = { name: 'Wall Ramp', key: ',', cost: 25, size: 1, hp: [350], armor: [2], up: [],
  desc: 'Place beside a wall with open ground behind it. Your army walks up and down the ramp using normal movement orders.' };
BUILD_ORDER.push('ramp');
const rampCanPlace = canPlace, rampPlaceReason = placeReason, rampPlaceBuilding = placeBuilding;
canPlace = function(type, tx, ty) { return rampCanPlace(type, tx, ty) && (type !== 'ramp' || !!rampDirection(tx, ty)); };
placeReason = function(type, tx, ty) {
  if (type === 'ramp' && !rampDirection(tx, ty)) return 'Place beside a wall with open ground at the ramp foot';
  return rampPlaceReason(type, tx, ty);
};
placeBuilding = function(type, tx, ty, free) {
  const dir = type === 'ramp' && rampDirection(tx, ty), b = rampPlaceBuilding(type, tx, ty, free);
  if (type === 'ramp') { b.rampDX = dir ? dir.dx : 0; b.rampDY = dir ? dir.dy : -1; }
  return b;
};

// Two-layer A*: wall/ground transitions exist only at a ramp's top end.
const rampPathStamp = new Int32Array(N * 2), rampPathCost = new Float64Array(N * 2), rampPathFrom = new Int32Array(N * 2);
let rampPathGeneration = 0;
function rampGroundOpen(t) { return t >= 0 && (!bAt[t] || !!rampAtTile(t)); }
function rampEdge(a, b, level) {
  if (a < 0 || b < 0) return -1;
  const ax = a % MW, ay = (a / MW) | 0, bx = b % MW, by = (b / MW) | 0, dx = bx - ax, dy = by - ay;
  if (Math.abs(dx) > 1 || Math.abs(dy) > 1) return -1;
  if (a === b) return level;
  const ra = rampAtTile(a), rb = rampAtTile(b), diagonal = !!(dx && dy);
  if (level) {
    if (!diagonal && wallAtTile(b)) return 1;
    return !diagonal && rb && rampEnds(rb).top === a ? 0 : -1;
  }
  if (ra && wallAtTile(b) && rampEnds(ra).top === b && !diagonal) return 1;
  if (!rampGroundOpen(b) || (ra && rampEnds(ra).bottom !== b) || (rb && rampEnds(rb).bottom !== a)) return -1;
  if (diagonal && (!rampGroundOpen(I(bx, ay)) || !rampGroundOpen(I(ax, by)) || rampAtTile(I(bx, ay)) || rampAtTile(I(ax, by)))) return -1;
  return canStep(a, b) ? 0 : -1;
}
function findRampPath(u, gx, gy) {
  const st = tileAt(u.x, u.y), gt = tileAt(gx, gy);
  if (st < 0 || gt < 0) return [];
  const start = st + (u.wallLevel ? N : 0), goal = gt + (wallAtTile(gt) ? N : 0);
  if (start === goal) return [{ x: gx, y: gy, level: u.wallLevel || 0 }];
  if (++rampPathGeneration >= 2e9) { rampPathStamp.fill(0); rampPathGeneration = 1; }
  const gen = rampPathGeneration, stamp = rampPathStamp, cost = rampPathCost, from = rampPathFrom;
  const goalX = gt % MW, goalY = (gt / MW) | 0;
  heapK.length = heapV.length = 0; stamp[start] = gen; cost[start] = 0; from[start] = -1; hpush(0, start);
  let found = false, steps = 0;
  while (heapK.length && steps++ < N * 3) {
    const node = hpop(), t = node % N, level = node >= N ? 1 : 0;
    if (node === goal) { found = true; break; }
    const x = t % MW, y = (t / MW) | 0;
    for (const [dx, dy, weight] of D8) {
      const nx = x + dx, ny = y + dy;
      if (nx < 0 || ny < 0 || nx >= MW || ny >= MH) continue;
      const nt = I(nx, ny), nl = rampEdge(t, nt, level);
      if (nl < 0) continue;
      const next = nt + nl * N, nc = cost[node] + weight;
      if (stamp[next] === gen && nc >= cost[next]) continue;
      stamp[next] = gen; cost[next] = nc; from[next] = node;
      hpush(nc + Math.hypot(nx - goalX, ny - goalY), next);
    }
  }
  if (!found) return [];
  const path = [];
  for (let node = goal; node !== start && node >= 0; node = from[node]) {
    const t = node % N;
    path.push({ x: (t % MW + .5) * T, y: (((t / MW) | 0) + .5) * T, level: node >= N ? 1 : 0 });
  }
  path.reverse();
  if (path.length) { path[path.length - 1].x = gx; path[path.length - 1].y = gy; }
  return path;
}
const rampTryMove = tryMove;
tryMove = function(e, mx, my) {
  if (e.kind !== 'u') return rampTryMove(e, mx, my);
  for (const [dx, dy] of [[mx, 0], [0, my]]) {
    if (!dx && !dy) continue;
    const a = tileAt(e.x, e.y), nx = e.x + dx, ny = e.y + dy, b = tileAt(nx, ny), nextLevel = rampEdge(a, b, e.wallLevel || 0);
    if (nextLevel < 0) continue;
    const probe = tileAt(nx + Math.sign(dx) * e.r * .6, ny + Math.sign(dy) * e.r * .6);
    if (!nextLevel && probe >= 0 && bAt[probe] && !rampAtTile(probe) && !wallAtTile(probe)) continue;
    e.x = nx; e.y = ny; e.wallLevel = nextLevel;
  }
};
const rampUMove = uMove;
uMove = function(u, tx, ty, dt) {
  if (u.order.type === 'follow' && G.hero && G.hero.wallLevel && !wallAtTile(tileAt(tx, ty))) {
    let nearest = null, distance = Infinity;
    for (const b of buildings) if (b.alive && b.type === 'wall') {
      const d = dist2(tx, ty, b.x, b.y);
      if (d < distance) { nearest = b; distance = d; }
    }
    if (nearest) { tx = nearest.x; ty = nearest.y; }
  }
  if (!u.wallLevel && !rampAtTile(tileAt(u.x, u.y)) && !bAt[tileAt(tx, ty)] && walkLOS(u.x, u.y, tx, ty)) {
    return rampUMove(u, tx, ty, dt);
  }
  const goalLevel = wallAtTile(tileAt(tx, ty)) ? 1 : 0;
  if (dist(u.x, u.y, tx, ty) < 3 && (u.wallLevel || 0) === goalLevel) { u.vx = u.vy = 0; return true; }
  u.pathT = (u.pathT || 0) - dt;
  if (!u.rampPath || u.pathT <= 0 || !u.pathGoal || dist(u.pathGoal.x, u.pathGoal.y, tx, ty) > 8) {
    u.rampPath = findRampPath(u, tx, ty); u.pathGoal = { x: tx, y: ty }; u.pathT = 1;
  }
  while (u.rampPath.length && dist(u.x, u.y, u.rampPath[0].x, u.rampPath[0].y) < 3 && (u.wallLevel || 0) === u.rampPath[0].level) u.rampPath.shift();
  const p = u.rampPath[0];
  if (!p) { u.vx = u.vy = 0; return false; }
  const d = dist(u.x, u.y, p.x, p.y) || 1, step = Math.min(d, u.speed * (u.spdT > 0 ? 1.25 : 1) * dt), ox = u.x, oy = u.y;
  u.face = Math.atan2(p.y - u.y, p.x - u.x); tryMove(u, (p.x - u.x) / d * step, (p.y - u.y) / d * step);
  u.vx = (u.x - ox) / dt; u.vy = (u.y - oy) / dt; u.anim += dt * u.speed * .07;
  return false;
};
const rampIssueOrder = issueOrder;
issueOrder = function(list, type, x, y, target) {
  rampIssueOrder(list, type, x, y, target);
  const wall = (type === 'move' || type === 'amove') && wallAtTile(tileAt(x, y));
  for (const u of list) {
    u.rampPath = null;
    if (wall && u.order.type === type && !wallAtTile(tileAt(u.order.x, u.order.y))) { u.order.x = x; u.order.y = y; }
  }
};
const rampUpdateUnit = updateUnit;
updateUnit = function(u, dt) {
  if (u.wallMount) { u.wallLevel = u.wallMount.alive ? 1 : 0; delete u.wallMount; }
  if (u.order.type === 'wall') u.order = { type: 'guard', x: u.x, y: u.y };
  if (u.dead || (u.wallLevel && !wallAtTile(tileAt(u.x, u.y)))) u.wallLevel = 0;
  return rampUpdateUnit(u, dt);
};
const rampKillU = killU;
killU = function(u) { u.wallLevel = 0; u.rampPath = null; return rampKillU(u); };
const rampZAttack = zAttack;
zAttack = function(z, target, dt) {
  const wall = target.kind === 'u' && target.wallLevel && wallAtTile(tileAt(target.x, target.y));
  return rampZAttack(z, wall || target, dt);
};
const rampUpdateBuilding = updateBuilding;
updateBuilding = function(b, dt) {
  if (b.type !== 'ramp') return rampUpdateBuilding(b, dt);
  b.built = Math.min(1, b.built + dt * 3); b.flash = Math.max(0, b.flash - dt);
};
const rampUAttack = uAttack, rampUpdateProj = updateProj;
uAttack = function(u, target, dt) {
  const first = projs.length, height = wallLift(u), result = rampUAttack(u, target, dt);
  if (height) for (let i = first; i < projs.length; i++) projs[i].wallLift = height;
  return result;
};
updateProj = function(p, dt) {
  if (p.wallLift) p.wallLift = Math.max(0, p.wallLift - dt * 65);
  return rampUpdateProj(p, dt);
};
const rampRightClick = rightClick;
rightClick = function(sx, sy) {
  if (G.mode === 'play' && !G.build && !G.aim && !G.amove && !G.fortPlace && G.sel.length) {
    const wall = wallAtPoint(screenToWorld(sx, sy));
    if (wall) { issueOrder(G.sel, 'move', wall.x, wall.y); marks.push({ x: wall.x, y: wall.y - WALL_HEIGHT, t: .6, col: '#9fe36d' }); return; }
  }
  return rampRightClick(sx, sy);
};

function drawRamp(b) {
  const { dx, dy } = rampEnds(b), sx = -dy * (T / 2 - 2), sy = dx * (T / 2 - 2);
  const low = { x: b.x - dx * T / 2, y: b.y - dy * T / 2 }, high = { x: b.x + dx * T / 2, y: b.y + dy * T / 2 - WALL_HEIGHT };
  ctx.save(); ctx.fillStyle = '#534437'; ctx.strokeStyle = '#c5b493'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(low.x + sx, low.y + sy); ctx.lineTo(high.x + sx, high.y + sy);
  ctx.lineTo(high.x - sx, high.y - sy); ctx.lineTo(low.x - sx, low.y - sy); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.strokeStyle = '#927b5e'; ctx.lineWidth = 1;
  for (let i = 1; i < 7; i++) {
    const k = i / 7, x = lerp(low.x, high.x, k), y = lerp(low.y, high.y, k);
    ctx.beginPath(); ctx.moveTo(x + sx, y + sy); ctx.lineTo(x - sx, y - sy); ctx.stroke();
  }
  ctx.restore();
}
const rampDrawBuilding = drawBuilding;
drawBuilding = function(b, t) {
  if (b.type === 'ramp') { drawRamp(b); return; }
  rampDrawBuilding(b, t);
  if (b.type !== 'wall' || b.alive === false) return;
  const x = b.tx * T, y = b.y - WALL_HEIGHT;
  ctx.save(); ctx.fillStyle = '#615444'; ctx.fillRect(x, y - 7, T, 16); ctx.strokeStyle = '#a39276'; ctx.lineWidth = 1;
  for (let k = 6; k < T; k += 7) { ctx.beginPath(); ctx.moveTo(x + k, y - 6); ctx.lineTo(x + k, y + 7); ctx.stroke(); }
  ctx.fillStyle = '#d1c4a8'; for (let k = 2; k < T; k += 10) ctx.fillRect(x + k, y + 7, 6, 4); ctx.restore();
};
function drawOnWall(draw, u, t) { ctx.save(); ctx.translate(0, -wallLift(u)); try { draw(u, t); } finally { ctx.restore(); } }
const rampDrawMinion = drawMinion, rampDrawHero = drawHero;
drawMinion = function(u, t) { drawOnWall(rampDrawMinion, u, t); };
drawHero = function(u, t) { drawOnWall(rampDrawHero, u, t); };
const rampUnitAt = unitAt;
unitAt = function(w) {
  for (const u of units) if (!u.dead && wallLift(u) && dist(w.x, w.y, u.x, u.y - wallLift(u)) < u.r + 10) return u;
  return rampUnitAt(w);
};
const rampBInfo = v5BInfo;
v5BInfo = function(b) {
  return rampBInfo(b) + (b.type === 'wall' || b.type === 'ramp' ?
    '<div class="p54"><h4>Wall walkway</h4><div>Build a Wall Ramp [,] beside the wall. Order your army onto the wall: they walk up the ramp and along connected walls. Ground orders use the ramp to come back down. H holds position.</div></div>' : '');
};
TOWERS.wall.desc += ' Build a Wall Ramp [,] beside it so your army can walk onto connected walls.';
SKIPK.add('rampPath');
const rampButton = document.createElement('div'); rampButton.className = 'bb'; rampButton.dataset.t = 'ramp';
rampButton.innerHTML = '<span class="hk">,</span><canvas width="56" height="46"></canvas><div class="cost">25g</div><div class="nm53">Ramp</div>';
rampButton.onclick = () => selectBuild('ramp'); bindTip(rampButton, () => `<h4>Wall Ramp · ${tCost('ramp')}g [,]</h4><div>${TOWERS.ramp.desc}</div>`);
buildEl.appendChild(rampButton); drawBuildIcon(rampButton.querySelector('canvas'), 'ramp');
window.__game.wallRamps = { findRampPath, rampEdge, wallLift, rampEnds };
Object.assign(window.__game, { issueOrder, updateUnit, placeBuilding, canPlace, zAttack });
