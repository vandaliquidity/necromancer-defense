const assert = require('node:assert/strict');
const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');

(async () => {
  const server = http.createServer((request, response) => {
    const name = new URL(request.url, 'http://localhost').pathname;
    const file = path.resolve(root, '.' + (name === '/' ? '/index.html' : name));
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file)) { response.writeHead(404).end(); return; }
    response.setHeader('Content-Type', file.endsWith('.js') ? 'text/javascript' : 'text/html');
    fs.createReadStream(file).pipe(response);
  });
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  let browser;
  try {
    browser = await chromium.launch({ headless: true, ...(process.env.PLAYTEST_CHROMIUM ? { executablePath: process.env.PLAYTEST_CHROMIUM } : {}) });
    const page = await browser.newPage({ viewport: { width: 1440, height: 1000 } });
    const errors = [];
    page.on('pageerror', e => errors.push(String(e)));
    page.on('console', m => { if (m.type() === 'error' && !m.text().includes('404')) errors.push(m.text()); });
    await page.goto(`http://127.0.0.1:${server.address().port}/?lowmem=1`, { waitUntil: 'load' });
    await page.waitForFunction(() => window.__game?.wallRamps && sprReady, null, { timeout: 180000 });
    const results = await page.evaluate(() => {
      const passed = [];
      function check(ok, label) { if (!ok) throw Error(label); passed.push(label); }
      newGame(false, 24680); chooseDoctrine('commander'); startGame(65, 50);
      $('ov').style.display = 'none'; tutStop(false); G.paused = true; G.counting = false;
      explored.fill(1); GRV.fill(0); RAMP.fill(0); G.gold = 10000;
      zombies = []; units = [G.hero]; G.hero.x = 2200; G.hero.y = 1700;
      const walls = [58, 59, 60, 61, 62, 63, 64].map(x => placeBuilding('wall', x, 43, true));
      const warrior = spawnMinion('warrior', walls[0].x, walls[0].y + 3 * T);
      warrior.rise = 0;
      function tick(u, seconds) { for (let i = 0; i < seconds / .05; i++) { G.time += .05; updateUnit(u, .05); } }
      check(findRampPath(warrior, walls[6].x, walls[6].y).length === 0, 'Walls cannot be climbed without a ramp');
      check(!canPlace('ramp', 50, 40), 'Ramp placement requires an adjacent wall');
      check(canPlace('ramp', 58, 44), 'Ramp can be built beside a wall with a clear approach');
      const ramp = placeBuilding('ramp', 58, 44, true);
      check(rampEnds(ramp).top === I(58, 43) && rampEnds(ramp).bottom === I(58, 45), 'Ramp points from open ground toward the wall');
      const route = findRampPath(warrior, walls[6].x, walls[6].y);
      check(route.some(p => tileAt(p.x, p.y) === I(58, 44)) && route.some(p => p.level === 1), 'Path to a distant wall segment goes through the ramp');
      issueOrder([warrior], 'move', walls[6].x, walls[6].y);
      const startY = warrior.y; tick(warrior, .1);
      check(warrior.y !== startY && !warrior.wallLevel, 'Units walk toward the ramp without teleporting');
      tick(warrior, 12);
      check(warrior.wallLevel === 1 && dist(warrior.x, warrior.y, walls[6].x, walls[6].y) < 8, 'Normal move orders ascend the ramp and walk along connected walls');
      check(warrior.order.type === 'guard' && !warrior.wallMount, 'There are no wall-post orders or garrison assignments');
      check(wallLift(warrior) === WALL_HEIGHT, 'Units render at wall height');
      const onWall = { x: warrior.x, y: warrior.y };
      tryMove(warrior, 0, T);
      check(warrior.x === onWall.x && warrior.y === onWall.y, 'Units cannot step off the wall away from a ramp');
      issueOrder([warrior], 'hold'); tick(warrior, .2);
      check(warrior.wallLevel && warrior.order.type === 'hold', 'Normal hold command defends the walkway');
      issueOrder([warrior], 'move', walls[6].x, walls[6].y + T * 4);
      const down = findRampPath(warrior, walls[6].x, walls[6].y + T * 4);
      check(down.some(p => tileAt(p.x, p.y) === I(58, 44)), 'Ground destinations route back through the ramp');
      tick(warrior, 15);
      check(!warrior.wallLevel && dist(warrior.x, warrior.y, walls[6].x, walls[6].y + T * 4) < 8, 'Units walk back down to the ground');
      const golem = spawnMinion('golem', ramp.x, ramp.y + T * 2); golem.rise = 0;
      issueOrder([golem], 'move', walls[3].x, walls[3].y); tick(golem, 15);
      check(golem.wallLevel === 1, 'Large army units can also use the ramp');
      const mage = spawnMinion('mage', ramp.x, ramp.y + T * 2); mage.rise = 0;
      issueOrder([mage], 'move', walls[2].x, walls[2].y); tick(mage, 12); issueOrder([mage], 'hold');
      const range = effRange(mage), hp = mage.hp;
      check(range === mage.range && !('cover' in window.__game.wallRamps), 'Ramp access adds no range or cover bonuses');
      const z = spawnZombie('spitter', mage.x, mage.y - 80); z.rise = 0; z.vis = true;
      hashClear(zh); hashAdd(zh, z); mage.cd = 0; projs = []; tick(mage, .1);
      check(projs.some(p => p.by === mage), 'Ranged units attack normally from the wall');
      const melee = spawnZombie('shambler', mage.x, mage.y - T); melee.cd = 0;
      const wall = wallAtTile(tileAt(mage.x, mage.y)), wallHP = wall.hp;
      zAttack(melee, mage, .05);
      check(mage.hp === hp && wall.hp < wallHP, 'Ground melee must break the wall to reach elevated troops');
      zombies = [];
      const save = JSON.parse(JSON.stringify(serializeGame()));
      check(save.L.u.every(u => !u.rampPath), 'Cached movement paths are omitted from saves');
      loadGameData(save); G.paused = true; tutStop(false);
      const savedRamp = buildings.find(b => b.type === 'ramp');
      check(savedRamp && rampEnds(savedRamp).top === I(58, 43) && units.some(u => u.wallLevel), 'Save/load preserves ramp orientation and wall elevation');
      const stranded = units.find(u => u.wallLevel && u.utype === 'mage');
      destroyBuilding(savedRamp);
      check(findRampPath(stranded, stranded.x, stranded.y + T * 4).length === 0, 'A destroyed ramp removes the exit without teleporting troops');
      placeBuilding('ramp', 58, 44, true);
      check(findRampPath(stranded, stranded.x, stranded.y + T * 4).length > 0, 'Rebuilding the ramp restores wall access');
      const standingWall = wallAtTile(tileAt(stranded.x, stranded.y)); destroyBuilding(standingWall); tick(stranded, .1);
      check(!stranded.wallLevel && !wallLift(stranded), 'Destroyed wall segments cannot leave floating units');
      const eastWall = placeBuilding('wall', 54, 40, true), eastRamp = placeBuilding('ramp', 53, 40, true);
      const eastUnit = spawnMinion('warrior', eastRamp.x - T * 2, eastRamp.y); eastUnit.rise = 0;
      check(rampEnds(eastRamp).dx === 1, 'Ramps orient horizontally as well as vertically');
      issueOrder([eastUnit], 'move', eastWall.x, eastWall.y); tick(eastUnit, 8);
      check(eastUnit.wallLevel, 'Horizontal ramp traversal works');
      const heroWall = walls[0]; G.hero.x = ramp.x; G.hero.y = ramp.y + T * 2;
      issueOrder([G.hero], 'move', heroWall.x, heroWall.y); tick(G.hero, 12);
      const follower = spawnMinion('warrior', ramp.x, ramp.y + T * 2); follower.rise = 0; tick(follower, 16);
      check(follower.wallLevel, 'Follow orders take the ramp to a hero on the wall');
      // Leave a clean scene for the pointer test and visual preview.
      zombies = []; hashClear(zh); units = [G.hero]; G.hero.x = 2200; G.hero.y = 1600; G.hero.wallLevel = 0; G.hero.order = { type: 'hold' };
      const display = [58, 59, 60, 61, 62, 63, 64].map(x => wallAtTile(I(x, 43)) || placeBuilding('wall', x, 43, true));
      const army = display.map((b, i) => {
        const u = spawnMinion(i % 2 ? 'mage' : 'warrior', ramp.x, ramp.y + T * 2); u.rise = 0;
        issueOrder([u], 'move', b.x, b.y); tick(u, 18); issueOrder([u], 'hold'); return u;
      });
      check(army.every(u => u.wallLevel), 'A mixed army can use one ramp to reach the wall');
      centerOn(display[3].x, display[3].y + T); setSel(army); updateVision(); updateHUD();
      tipShown55 = new Proxy({}, { get: () => true }); tipEl55.style.display = 'none'; G.bannerT = 0; $('banner').style.opacity = 0; $('toasts').innerHTML = '';
      window.rampPointerTest = { unit: army[0], wall: display[4] };
      return passed;
    });
    const point = await page.evaluate(() => {
      const { unit, wall } = rampPointerTest; setSel([unit]);
      return { x: (wall.x - cam.x) * cam.z, y: (wall.y - WALL_HEIGHT - cam.y) * cam.z };
    });
    await page.mouse.click(point.x, point.y, { button: 'right' });
    assert(await page.evaluate(() => rampPointerTest.unit.order.type === 'move'), 'Right-click issues a normal movement order');
    await page.evaluate(() => {
      const u = rampPointerTest.unit;
      for (let i = 0; i < 160; i++) updateUnit(u, .05);
      issueOrder([u], 'hold'); setSel(units.filter(u => u.wallLevel)); updateHUD();
    });
    const buildPoint = await page.evaluate(() => ({ x: ((64.5 * T) - cam.x) * cam.z, y: ((44.5 * T) - cam.y) * cam.z }));
    await page.keyboard.press(',');
    await page.mouse.click(buildPoint.x, buildPoint.y);
    assert(await page.evaluate(() => !!rampAtTile(I(64, 44))), 'Ramp hotkey and pointer placement work');
    await page.evaluate(() => {
      G.counting = true; G.nextIn = 1e6;
      for (let i = 0; i < 60; i++) update(1 / 60);
    });
    await page.screenshot({ path: path.join(root, 'wall-ramps-preview.png') });
    assert.deepEqual(errors, [], 'No runtime errors');
    console.log(JSON.stringify({ passed: [...results, 'Wall right-click uses ordinary movement', 'Ramp hotkey and pointer placement', 'Full game simulation with ramps', 'No browser runtime errors'] }, null, 2));
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
