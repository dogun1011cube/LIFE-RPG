/**
 * Pirate-sea polish checks: the cannon's landing marker and range lock, pirate crews and ship damage, water spouts,
 * effects that clean up after themselves (no growing scene / GPU memory), escorting the cargo boat through a raid,
 * settlers walking at the outpost, the village tab's outpost overview, the treasure beam / dig pose / rising chest.
 * Usage: npm run dev (another terminal), then node tests/phase6e.cjs [url] [screenshotDir]
 */
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:5173';
const SHOTS = process.argv[3] || null;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const logs = [];
  page.on('console', (m) => { if (m.type() === 'error') logs.push(`[error] ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}\n${e.stack}`));
  const shot = async (name) => { if (SHOTS) { await sleep(800); await page.screenshot({ path: `${SHOTS}/${name}.png` }); } };
  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('text=새 게임', { timeout: 120000 });
  await page.evaluate(() => window.__eternum.setSetting('quality', 'low'));
  await page.click('text=새 게임');
  await page.click('text=여기서 시작');
  await sleep(1500);
  await page.evaluate(() => {
    window.__step = (sec, dt = 1 / 30) => { const g = window.__eternum; const n = Math.round(sec / dt); for (let i = 0; i < n; i++) { g.update(dt); g.input.endFrame(); } };
    window.__inv = (id) => window.__eternum.state.player.inventory.filter(Boolean).filter((s) => s.id === id).reduce((a, s) => a + s.qty, 0);
    window.__def = (id) => window.__eternum.building.available().find((b) => b.id === id);
    window.__face = (x, z) => { const g = window.__eternum; const p = g.player.body.pos; g.player.yaw = Math.atan2(x - p.x, z - p.z); g.cameraRig.yaw = g.player.yaw; };
    window.__notes = []; window.__eternum.events.on('notify', (n) => window.__notes.push(n.text));
    window.__banners = []; window.__eternum.events.on('banner', (b) => window.__banners.push(b.title));
    window.__mem = () => { const i = window.__eternum.renderer.info.memory; return { geo: i.geometries, tex: i.textures, kids: window.__eternum.scene.children.length }; };
  });
  const res = {};
  const G = (fn, arg) => page.evaluate(fn, arg).catch((e) => { console.log(JSON.stringify(res, null, 1)); console.log(logs.slice(0, 10).join('\n')); throw e; });

  // ── 1. at sea with a cannon
  res.setup = await G(() => {
    const g = window.__eternum; g.input.lockFailures = 2; g.weather.set('clear', 1e9);
    g.state.quests.completed.push('q_survive', 'q_tools', 'q_hunt', 'q_workbench', 'q_shelter', 'q_copper', 'w_sea', 'w_dock');
    g.state.player.level = 18; g.refreshUnlocks(true); g.debug.heal(); g.debug.setTime(0.4);
    const T = g.terrain; let spot = null;
    for (let x = 420; x < 520 && !spot; x += 5) for (let z = 120; z < 260 && !spot; z += 5) if (T.heightAt(x, z) < -12 && g.pirateShips.inPirateWaters(x, z)) spot = { x, z };
    window.__spot = spot;
    g.state.boat = { x: spot.x, z: spot.z, yaw: 0 }; g.boats.load(); g.boats.board(); __step(0.5);
    g.debug.give('ship_cannon', 1); g.consumeItem('ship_cannon'); g.debug.give('cannonball', 60);
    return { spot, cannon: g.state.boatCannon };
  });
  // baseline memory once the scene has been drawn a few times
  await sleep(1500);
  res.mem0 = await G(() => __mem());

  // ── 2. the landing marker and range lock; the crew; damage
  res.aim = await G(() => {
    const g = window.__eternum; const P = g.pirateShips; const bp = g.boats.group.position;
    g.cameraRig.yaw = 0; __step(0.1);
    const free = P.aim();
    const freeDist = Math.hypot(free.target.x - bp.x, free.target.z - bp.z);
    const marker = { visible: P.aimMarker.visible, at: [Math.round(P.aimMarker.position.x - free.target.x), Math.round(P.aimMarker.position.z - free.target.z)] };
    P.spawnNear(bp.x, bp.z, 50);
    const s = P.ships[0];
    g.cameraRig.yaw = Math.atan2(s.x - bp.x, s.z - bp.z) + 0.2; __step(0.05);
    const lock = P.aim();
    const lockErr = Math.hypot(lock.target.x - s.x, lock.target.z - s.z);
    g.cameraRig.yaw = Math.atan2(s.x - bp.x, s.z - bp.z) + 1.2; __step(0.05);
    const away = P.aim().locked;
    return { freeLocked: free.locked, freeDist: Math.round(freeDist), marker, locked: lock.locked, lockErr: Math.round(lockErr), away, crew: s.crew.length };
  });
  res.damage = await G(() => {
    const g = window.__eternum; const P = g.pirateShips; const s = P.ships[0];
    P.hitShip(s, s.model.group.position.clone()); const flash = s.flash > 0 && s.mats[0].emissiveIntensity >= 0;
    __step(0.05); const glow = s.mats.some((m) => m.emissiveIntensity > 0);
    P.hitShip(s, s.model.group.position.clone()); P.hitShip(s, s.model.group.position.clone());
    const smoke0 = s.smoke; __step(1); const smoking = s.hp / 320 < 0.6 && s.smoke !== smoke0;
    return { flash, glow, hp: s.hp, smoking };
  });
  if (SHOTS) {
    await G(() => { const g = window.__eternum; const P = g.pirateShips; const s = P.ships[0]; const bp = g.boats.group.position; P.hitShip(s, s.model.group.position.clone()); g.player.iframes = 1e9; for (let i = 0; i < 6; i++) { g.cameraRig.yaw = Math.atan2(s.x - bp.x, s.z - bp.z) + 0.15; g.cameraRig.pitch = 0.15; g.cameraRig.targetDistance = 12; __step(0.5); } });
    await shot('p6e_naval');
  }
  // ── 3. effects clean up after themselves (a warm-up fight, then the same fight again: nothing may grow)
  await G(() => {
    window.__fight = () => {
      const g = window.__eternum; const P = g.pirateShips; const S = g.serpents;
      const bp = g.boats.group.position;
      g.player.iframes = 1e9;
      if (!P.ships.length) P.spawnNear(bp.x, bp.z, 50);
      // let the ship fire a few volleys, then sink it
      const v0 = g.state.counters['pirate:volleys'] || 0;
      __step(14);
      const volleys = (g.state.counters['pirate:volleys'] || 0) - v0;
      while (P.ships.length && P.ships[0].sinking === 0) P.hitShip(P.ships[0], P.ships[0].model.group.position.clone());
      __step(8);
      // misses into the open sea, and a few sea serpents
      g.cameraRig.yaw = 2.5;
      let fired = 0; for (let i = 0; i < 8; i++) { if (P.fireCannon()) fired++; __step(1.7); }
      __step(3);
      for (let k = 0; k < 4; k++) { S.strikeAhead(); __step(3.8); }
      // haul in the crate without moving away
      const c = P.crates[0]; if (c) { const keep = bp.clone(); bp.set(c.x + 1, 0, c.z); __step(0.3); bp.copy(keep); __step(0.2); }
      g.player.iframes = 0;
      return { volleys, fired, ships: P.ships.length, crates: P.crates.length, kids: g.scene.children.length };
    };
  });
  res.warm = await G(() => __fight());
  await sleep(1500);
  res.mem1 = await G(() => __mem());
  res.leak = await G(() => __fight());
  await sleep(1500);
  res.mem2 = await G(() => __mem());

  // ── 4. escorting the cargo boat
  res.escort = await G(() => {
    const g = window.__eternum; const T = g.terrain; const O = g.outposts; const P = g.pirateShips;
    g.boats.onBoard = false; g.player.mounted = false;
    for (const id of ['dock', 'town_hall', 'bed', 'warehouse']) if (!g.state.knownBuildables.includes(id)) g.state.knownBuildables.push(id);
    let c = null;
    for (let x = -60; x <= 60 && !c; x += 4) for (let z = 220; z < 400; z += 0.5) { const h = T.heightAt(x, z); if (h > 0.3 && h < 1.6 && T.heightAt(x, z - 3.5) > 0 && T.heightAt(x, z + 5.5) < -0.8 && T.heightAt(x, z + 9) < -1.2) { c = { x, z }; break; } }
    g.debug.teleport(c.x - 3, c.z - 6); __step(0.3);
    for (const id of ['wood', 'stone', 'fiber', 'iron_ingot', 'plank']) g.debug.give(id, 99);
    g.building.placeAt(__def('dock'), c.x, T.heightAt(c.x, c.z), c.z, 0);
    const hx = c.x, hz = c.z - 30;
    g.building.placeAt(__def('town_hall'), hx, T.heightAt(hx, hz), hz, 0, true); __step(3.5);
    for (const id of ['wood', 'stone', 'fiber']) g.debug.give(id, 99);
    for (let k = 0; k < 4; k++) g.building.placeAt(__def('bed'), hx - 8 + k * 3, T.heightAt(hx - 8 + k * 3, hz + 8), hz + 8, 0, true);
    for (const [ox, oz] of [[9, 0], [-9, 0], [0, -10], [9, -9], [-9, -9]]) if (g.building.placeAt(__def('warehouse'), hx + ox, T.heightAt(hx + ox, hz + oz), hz + oz, 0, true)) break;
    g.state.settlement.tier = 2; g.refreshUnlocks(true);
    __step(1); for (let k = 0; k < 3; k++) g.settlement.forceArrival(); __step(1);
    for (const id of ['wood', 'stone', 'iron_ingot']) g.debug.give(id, 99);
    g.debug.teleport(540, 400); __step(0.5);
    let placed = null;
    for (const [ox, oz] of [[0, 0], [6, 8], [-4, 10], [10, -6], [12, 12]]) { placed = g.building.placeAt(__def('outpost_hall'), 540 + ox, T.heightAt(540 + ox, 400 + oz), 400 + oz, 0, true); if (placed) break; }
    __step(0.5);
    O.dispatch('coral'); O.dispatch('coral');
    const o = O.state('coral');
    const sail = (escort) => {
      o.stock = { coconut: 10, coral: 6 };
      O.sendCargo('coral'); o.transit.raided = true; o.transit.stage = 'pending';
      let t = 0, spawned = false, half = null;
      while (o.transit && t < 200) {
        const pos = O.cargoPosition('coral');
        if (escort && pos) { g.state.boat = { x: pos.x + 18, z: pos.z + 6, yaw: 0 }; if (!g.boats.onBoard) { g.boats.load(); g.boats.board(); } g.boats.group.position.set(pos.x + 18, 0, pos.z + 6); }
        if (o.transit.stage === 'fight' && !spawned) { spawned = true; const r = P.ships.find((s) => s.raidOf === 'coral'); while (r && r.sinking === 0) P.hitShip(r, r.model.group.position.clone()); }
        if (o.transit && o.transit.lost && half === null) half = { ...o.transit.items };
        __step(1); t++;
      }
      if (g.boats.onBoard) { g.boats.onBoard = false; g.player.mounted = false; }
      return { spawned, half, t };
    };
    const wh0 = g.state.settlement.warehouse.coconut || 0;
    const a = sail(true);
    const whA = (g.state.settlement.warehouse.coconut || 0) - wh0;
    const b = sail(false);
    const whB = (g.state.settlement.warehouse.coconut || 0) - wh0 - whA;
    return { placed: !!placed, escorted: { spawned: a.spawned, delivered: whA, defended: g.state.counters['cargo:defended'] || 0, banner: __banners.includes('화물선을 지켜냈다') }, alone: { half: b.half, delivered: whB, raided: g.state.counters['cargo:raided'] || 0, warned: __notes.some((n) => n.includes('화물선을 습격해')) } };
  });

  // ── 5. settlers walk between their work and the hall; the village tab lists the outpost
  res.workers = await G(() => {
    const g = window.__eternum; const O = g.outposts;
    const v = O.visuals.get('coral');
    const at = () => v.workers.map((w) => [w.model.root.position.x, w.model.root.position.z]);
    const seen = [];
    for (let i = 0; i < 14; i++) { seen.push(at()); __step(1); }
    const moved = v.workers.map((_, k) => { const xs = seen.map((s) => s[k]); return Math.max(...xs.map((p) => Math.hypot(p[0] - xs[0][0], p[1] - xs[0][1]))); });
    const label = g.ui.prompt ? g.ui.prompt.label : null;
    return { count: v.workers.length, moved: moved.map((m) => Math.round(m)) };
  });
  if (SHOTS) {
    await G(() => { const g = window.__eternum; const h = g.outposts.hall('coral'); g.debug.teleport(h.state.x + 7, h.state.z + 10); __face(h.state.x, h.state.z); g.cameraRig.pitch = 0.25; g.cameraRig.targetDistance = 13; __step(8.4); });
    await shot('p6e_outpost');
  }
  await G(() => { const g = window.__eternum; g.openMenu('village'); __step(0.2); });
  await sleep(600);
  res.villageTab = await page.evaluate(() => { const t = document.body.innerText; return { head: t.includes('개척지'), row: t.includes('산호 섬') && t.includes('개척민 2/3') }; });
  if (SHOTS) await shot('p6e_village');
  await G(() => { window.__eternum.closePanel(true); __step(0.2); });

  // ── 6. treasure: beam, dig pose, rising chest
  res.treasure = await G(() => {
    const g = window.__eternum; const Tr = g.treasure;
    g.debug.give('map_fragment', 3); g.refreshUnlocks(true); g.craft('r_treasure_map', 1); g.consumeItem('treasure_map');
    const t = Tr.active;
    g.debug.teleport(t.x + 40, t.z); __step(0.3);
    const beamFar = Tr.beam.material.opacity;
    g.debug.teleport(t.x, t.z + 0.5); __step(0.3);
    const beamNear = Tr.beam.material.opacity;
    g.debug.give('shovel', 1);
    Tr.promptAt(g.player.body.pos).run(); __step(0.5);
    const pose = g.player.pose;
    __step(2.2);
    const chest = Tr.revealed; const y0 = chest && chest.position.y; __step(0.6);
    const rose = chest && chest.position.y > y0;
    __step(1.2);
    const lid = chest && chest.children[3].rotation.x < -0.5;
    const poseAfter = g.player.pose;
    __step(7);
    return { beamFar: +beamFar.toFixed(3), beamNear: +beamNear.toFixed(3), pose, rose, lid, poseAfter, gone: Tr.revealed === null, dug: g.state.treasure.dug.length };
  });
  if (SHOTS) {
    await G(() => { const g = window.__eternum; const Tr = g.treasure; g.debug.give('map_fragment', 3); g.craft('r_treasure_map', 1); g.consumeItem('treasure_map'); const t = Tr.active; g.debug.setTime(0.8); g.debug.teleport(t.x + 22, t.z + 14); __face(t.x, t.z); g.cameraRig.pitch = 0.05; g.cameraRig.targetDistance = 9; __step(1); });
    await shot('p6e_beam');
    await G(() => { const g = window.__eternum; const Tr = g.treasure; const t = Tr.active; g.debug.setTime(0.4); g.debug.teleport(t.x - 0.4, t.z + 2.2); __face(t.x, t.z); g.cameraRig.yaw += 0.6; g.cameraRig.pitch = 0.3; g.cameraRig.targetDistance = 5; __step(0.3); g.debug.teleport(t.x, t.z + 0.5); __face(t.x, t.z); Tr.promptAt(g.player.body.pos).run(); g.cameraRig.yaw += 0.9; g.cameraRig.pitch = 0.35; g.cameraRig.targetDistance = 6; __step(4.2); });
    await shot('p6e_chest');
    await G(() => { const g = window.__eternum; g.discovery.explored.fill(1); for (const l of ['coral_landing', 'ember_landing', 'frost_landing']) if (!g.state.discovered.includes(l)) g.state.discovered.push(l); g.weather.set('rain', 1e9, 'coral'); g.weather.set('storm', 1e9, 'frost'); g.weather.set('fog', 1e9, 'ember'); g.openMenu('map'); __step(0.3); });
    const chart = await page.$('text=🗺'); if (chart) { await chart.click(); await sleep(600); }
    await shot('p6e_chart');
    await G(() => { window.__eternum.closePanel(true); __step(0.2); });
  }

  console.log(JSON.stringify(res, null, 1));
  console.log('LOGS (' + logs.length + '):\n' + logs.slice(0, 10).join('\n'));
  const r = res;
  const checks = {
    'cannon landing marker: ~44 m ahead, follows the aim': !r.aim.freeLocked && Math.abs(r.aim.freeDist - 44) <= 2 && r.aim.marker.visible && r.aim.marker.at.every((d) => d === 0),
    'range assist locks onto a ship near the line of fire (and not when aiming away)': r.aim.locked && r.aim.lockErr < 14 && !r.aim.away,
    'pirate ships have a crew on deck': r.aim.crew === 3,
    'hits flash the hull; a battered ship smokes': r.damage.flash && r.damage.glow && r.damage.hp < 192 && r.damage.smoking,
    'volleys, misses, sinking and serpents leave nothing behind': r.leak.volleys >= 1 && r.leak.fired === 8 && r.leak.ships === 0 && r.leak.crates === 0 && r.leak.kids === r.warm.kids && r.warm.kids <= r.mem0.kids + 1,
    'a second fight does not grow GPU memory': r.mem2.geo <= r.mem1.geo + 1 && r.mem2.tex <= r.mem1.tex,
    'escort: the raider appears and sinking it saves the whole cargo': r.escort.placed && r.escort.escorted.spawned && r.escort.escorted.delivered === 10 && r.escort.escorted.defended === 1 && r.escort.escorted.banner,
    'no escort: halfway home the pirates take half': r.escort.alone.half && r.escort.alone.half.coconut === 5 && r.escort.alone.delivered === 5 && r.escort.alone.raided === 1 && r.escort.alone.warned,
    'outpost settlers walk between their work and the hall': r.workers.count === 2 && r.workers.moved.every((m) => m >= 4),
    'the village tab lists the outpost': r.villageTab.head && r.villageTab.row,
    'treasure beam: seen from afar, fades on the spot': r.treasure.beamFar > 0.05 && r.treasure.beamNear < r.treasure.beamFar,
    'digging: shovel pose, the chest rises and opens, then goes': r.treasure.pose === 'dig' && r.treasure.rose && r.treasure.lid && r.treasure.poseAfter === null && r.treasure.gone && r.treasure.dug === 1,
    'no runtime errors': logs.length === 0,
  };
  let failed = 0;
  for (const [name, ok] of Object.entries(checks)) { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) failed++; }
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
