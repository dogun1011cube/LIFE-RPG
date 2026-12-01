/**
 * Pirate sea checks: the fourth island (coral isle: terrain, reef, palms, places), weather per island, sailing east,
 * the lighthouse, crabs and pirates, Red Beard's hideout (garrison, captain, sealed chest), pirate ships and the
 * boat cannon, treasure maps and digging, outposts with the cargo route, persistence.
 * Usage: npm run dev (another terminal), then node tests/phase6d.cjs [url] [screenshotDir]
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
  const inject = () => page.evaluate(() => {
    window.__step = (sec, dt = 1 / 30) => { const g = window.__eternum; const n = Math.round(sec / dt); for (let i = 0; i < n; i++) { g.update(dt); g.input.endFrame(); } };
    window.__inv = (id) => window.__eternum.state.player.inventory.filter(Boolean).filter((s) => s.id === id).reduce((a, s) => a + s.qty, 0);
    window.__lm = (id) => window.__eternum.landmarks.interactables.find((i) => i.id === id);
    window.__def = (id) => window.__eternum.building.available().find((b) => b.id === id);
    window.__face = (x, z) => { const g = window.__eternum; const p = g.player.body.pos; g.player.yaw = Math.atan2(x - p.x, z - p.z); g.cameraRig.yaw = g.player.yaw; };
    window.__equip = (id) => { const g = window.__eternum; if (!__inv(id)) g.debug.give(id, 1); g.equipFromSlot(g.state.player.inventory.findIndex((s) => s && s.id === id)); };
    window.__notes = []; window.__eternum.events.on('notify', (n) => window.__notes.push(n.text));
    window.__banners = []; window.__eternum.events.on('banner', (b) => window.__banners.push(b.title));
  });
  await inject();
  const res = {};
  const G = (fn, arg) => page.evaluate(fn, arg).catch((e) => { console.log(JSON.stringify(res, null, 1)); console.log(logs.slice(0, 10).join('\n')); throw e; });

  // ── 1. the coral isle
  res.world = await G(() => {
    const g = window.__eternum; g.input.lockFailures = 2;
    g.state.quests.completed.push('q_survive', 'q_tools', 'q_hunt', 'q_workbench', 'q_shelter', 'q_copper', 'w_sea', 'w_dock');
    g.quests.refreshAvailable(true);
    g.state.player.level = 18; g.state.player.attrs.str = 14; g.state.player.attrs.vit = 14; g.refreshUnlocks(true); g.debug.heal();
    const T = g.terrain;
    const types = {}; for (const n of g.resources.nodes) types[n.type] = (types[n.type] || 0) + 1;
    return {
      coral: T.islandId(640, 370), seaBetween: T.islandId(420, 250),
      biomes: [T.biomeAt(522, 392), T.biomeAt(560, 300), T.biomeAt(504, 392)],
      lagoon: +T.heightAt(684, 402).toFixed(1),
      palm: types.palm || 0, banana: types.banana || 0, coralNodes: types.coral || 0,
      places: ['coral_landing', 'old_lighthouse', 'pirate_cove'].every((id) => g.landmarks.interactables.some((i) => i.locationId === id)),
    };
  });

  // ── 2. weather per island
  res.weather = await G(() => {
    const g = window.__eternum; const W = g.weather;
    W.set('clear', 1e9); W.set('rain', 1e9, 'coral'); W.set('storm', 1e9, 'frost');
    g.debug.teleport(0, 150); __step(1);
    const home = { kind: W.kind, local: W.local, wet: W.wetNow };
    g.debug.teleport(560, 300); __step(1);
    const coral = { kind: W.kind, local: W.local, name: W.info().name, wet: W.wetNow };
    const arrival = __notes.some((t) => t.includes('산호 섬의 날씨'));
    const cold = W.coldMult; // the frost isle's own blizzard
    const growth = W.growthMult; // home is clear
    const saved = JSON.parse(JSON.stringify(W.serialize()));
    W.load({ kind: 'storm', timer: 100 }); // an old save
    const migrated = ['home', 'ember', 'frost', 'coral'].map((k) => [W.islands[k].kind, W.islands[k].timer]);
    W.load(saved);
    const restored = [W.islands.home.kind, W.islands.coral.kind, W.islands.frost.kind];
    // left alone, the islands drift apart
    for (const k of ['home', 'ember', 'frost', 'coral']) W.islands[k].timer = 1;
    const seen = new Set();
    for (let i = 0; i < 20; i++) { for (const k of ['home', 'ember', 'frost', 'coral']) W.islands[k].timer = Math.min(W.islands[k].timer, 1); __step(2); seen.add(['home', 'ember', 'frost', 'coral'].map((k) => W.islands[k].kind).join(',')); }
    const differ = [...seen].some((s) => new Set(s.split(',')).size > 1);
    W.set('clear', 1e9); g.player.iframes = 0;
    return { home, coral, arrival, cold, growth, migrated, restored, differ };
  });

  // ── 3. sail east and land
  res.sail = await G(() => {
    const g = window.__eternum; const T = g.terrain; const B = g.boats;
    g.debug.setTime(0.35);
    const goal = { x: 522, z: 392 };
    let launch = null;
    for (let t = 0; t < 1; t += 0.002) {
      const x = goal.x * t, z = 150 + (goal.z - 150) * t;
      if (T.islandId(x, z) === 'home' && T.heightAt(x, z) < -1.2) { launch = { x, z }; break; }
    }
    g.debug.teleport(launch.x, launch.z); __step(0.5);
    g.debug.give('boat', 1); g.consumeItem('boat'); __step(0.5);
    const launched = B.onBoard;
    g.input.simulateKey('KeyW', true);
    let t = 0;
    while (t < 120) { const p = B.group.position; B.yaw = Math.atan2(goal.x - p.x, goal.z - p.z); __step(1); t++; if (B.landingSpot() && T.islandId(p.x, p.z) === 'coral') break; }
    g.input.simulateKey('KeyW', false); __step(0.5);
    const off = B.disembark(); __step(0.5);
    const ashore = T.islandId(g.player.body.pos.x, g.player.body.pos.z);
    g.debug.teleport(526, 392); __step(2.5);
    return { launched, seconds: t, off, ashore, discovered: g.state.discovered.includes('coral_landing'), quest: g.state.quests.completed.includes('p_landing'), region: g.discovery.regionName() };
  });
  if (SHOTS) {
    await G(() => { const g = window.__eternum; g.debug.teleport(528, 396); __face(500, 392); g.cameraRig.yaw += 0.5; g.cameraRig.pitch = 0.18; g.cameraRig.targetDistance = 12; __step(1.5); });
    await shot('p6d_landing');
  }

  // ── 4. palms, bananas, the reef
  res.gather = await G(() => {
    const g = window.__eternum; const pp = g.player.body.pos;
    g.landmarkInteract(__lm('lore_coral_landing')); g.closePanel();
    const recipes = ['r_gunpowder', 'r_cannonball', 'r_ship_cannon'].every((r) => g.state.knownRecipes.includes(r));
    const near = (type) => g.resources.nodes.filter((n) => n.alive && n.type === type).sort((a, b) => Math.hypot(a.x - pp.x, a.z - pp.z) - Math.hypot(b.x - pp.x, b.z - pp.z))[0];
    __equip('iron_axe');
    const palm = near('palm'); g.debug.teleport(palm.x - 1.4, palm.z); __step(0.3);
    const c0 = __inv('coconut'); for (let i = 0; i < 12 && palm.alive; i++) g.onGatherHit(palm);
    const coconut = __inv('coconut') - c0;
    const ban = near('banana'); g.debug.teleport(ban.x - 1.2, ban.z); __step(0.3);
    const b0 = __inv('banana'); g.onGatherHit(ban); const banana = __inv('banana') - b0;
    __equip('iron_pickaxe');
    let coralGot = 0, pearls = 0, tries = 0;
    const p0 = __inv('pearl'), k0 = __inv('coral');
    while (tries < 8 && (__inv('pearl') - p0) < 2) {
      const n = near('coral'); if (!n) break; g.debug.teleport(n.x, n.z); __step(0.2); // coral grows in wading depth; stand right on it
      for (let i = 0; i < 10 && n.alive; i++) g.onGatherHit(n);
      tries++;
    }
    coralGot = __inv('coral') - k0; pearls = __inv('pearl') - p0;
    const wading = !g.player.swimming;
    if (pearls < 2) g.debug.give('pearl', 2 - pearls);
    return { recipes, coconut, banana, coralGot, pearls, tries, wading, quest: g.state.quests.completed.includes('p_reef') };
  });

  // ── 5. the lighthouse
  res.light = await G(() => {
    const g = window.__eternum;
    g.debug.teleport(706, 274); __step(1.5);
    g.landmarkInteract(__lm('lore_old_lighthouse')); g.closePanel();
    const revealed = g.state.revealed.includes('pirate_cove') || g.state.discovered.includes('pirate_cove');
    const lamp = __lm('lighthouse_lamp');
    const ch = __inv('charcoal'); if (ch) g.state.player.inventory = g.state.player.inventory.map((s) => (s && s.id === 'charcoal' ? null : s));
    g.landmarkInteract(lamp); const refused = !g.landmarks.lampLit;
    g.debug.give('charcoal', 3); g.landmarkInteract(lamp);
    return { revealed, refused, lit: g.landmarks.lampLit, counter: g.state.counters['lighthouse:lit'], charcoalLeft: __inv('charcoal'), quest: g.state.quests.completed.includes('p_light'), serpentFree: !g.serpents.openSea(560, 150) };
  });
  if (SHOTS) {
    await G(() => { const g = window.__eternum; g.debug.setTime(0.9); g.debug.teleport(700, 300); __face(706, 268); g.cameraRig.pitch = 0.0; g.cameraRig.targetDistance = 12; __step(2); });
    await shot('p6d_lighthouse');
    await G(() => { const g = window.__eternum; g.debug.setTime(0.4); __step(0.5); });
  }

  // ── 6. crabs and pirates roam the isle
  res.spawns = await G(() => {
    const g = window.__eternum; g.enemies.clear(); g.player.iframes = 1e9;
    g.debug.teleport(560, 330); __step(0.5);
    const ids = new Set();
    for (const t of [0.4, 0.95]) { g.debug.setTime(t); for (let i = 0; i < 25; i++) { __step(1); for (const e of g.enemies.list) ids.add(e.def.id); } g.enemies.clear(); }
    g.player.iframes = 0; g.debug.setTime(0.4); g.debug.heal();
    return { ids: [...ids] };
  });

  // ── 7. naval combat: craft the cannon, sink a pirate ship, haul in the crate
  res.naval = await G(() => {
    const g = window.__eternum; const B = g.boats; const P = g.pirateShips;
    const pp = g.player.body.pos;
    g.debug.teleport(526, 392); __step(0.3);
    g.debug.give('wood', 60); g.debug.give('stone', 20);
    g.building.placeAt(__def('workbench'), pp.x + 2, g.terrain.heightAt(pp.x + 2, pp.z), pp.z, 0, true);
    g.debug.give('copper_ore', 1); g.refreshUnlocks(true);
    g.building.placeAt(__def('furnace'), pp.x, g.terrain.heightAt(pp.x, pp.z + 3), pp.z + 3, 0, true); __step(0.3);
    g.debug.give('charcoal', 10); g.debug.give('ember_fruit', 5); g.debug.give('iron_ingot', 14);
    const powder = g.craft('r_gunpowder', 4);
    const balls = g.craft('r_cannonball', 2);
    const cannon = g.craft('r_ship_cannon', 1);
    g.consumeItem('ship_cannon');
    const mounted = { state: g.state.boatCannon, visible: B.cannon.visible, quest: g.state.quests.completed.includes('p_cannon') };
    // out at sea
    const T = g.terrain; let spot = null;
    for (let x = 420; x < 520 && !spot; x += 5) for (let z = 120; z < 260 && !spot; z += 5) if (T.heightAt(x, z) < -12 && P.inPirateWaters(x, z)) spot = { x, z };
    g.state.boat = { x: spot.x, z: spot.z, yaw: 0 }; B.load(); B.board(); __step(0.5);
    const spawned = P.spawnNear(spot.x, spot.z, 60);
    g.player.iframes = 1e9; __step(9); g.player.iframes = 0;
    const c = g.state.counters;
    const volleys = { volleys: c['pirate:volleys'] || 0, landed: (c['pirate:hits'] || 0) + (c['pirate:dodged'] || 0) };
    // fire with the camera roughly towards the ship (range assist does the rest)
    let shots = 0, t = 0;
    const b0 = __inv('cannonball');
    while (P.ships.length && P.ships[0].sinking === 0 && t < 80) {
      const s = P.ships[0]; const bp = B.group.position; const d = Math.hypot(s.x - bp.x, s.z - bp.z);
      g.cameraRig.yaw = Math.atan2(s.x - bp.x, s.z - bp.z) + 0.12;
      if (d < 85 && P.cannonReady === 0) { g.input.simulateMouse(0, true); __step(1 / 30); g.input.simulateMouse(0, false); shots++; }
      if (d > 70) { B.group.position.x += ((s.x - bp.x) / d) * 3; B.group.position.z += ((s.z - bp.z) / d) * 3; }
      g.player.iframes = 1e9; __step(0.5); t += 0.5;
    }
    g.player.iframes = 0;
    const sunk = c['pirate:ships_sunk'] || 0;
    const usedBalls = b0 - __inv('cannonball');
    const crate = P.crates[0];
    const coin0 = __inv('coin'), frag0 = __inv('map_fragment');
    if (crate) { B.group.position.set(crate.x + 2, 0, crate.z); __step(0.5); }
    return { powder, balls, cannon, mounted, spawned, volleys, shots, usedBalls, hits: c['cannon:hits'] || 0, sunk, crateGot: (c['pirate:crates'] || 0) === 1, coins: __inv('coin') - coin0, frags: __inv('map_fragment') - frag0, quest: g.state.quests.completed.includes('p_ships') };
  });
  if (SHOTS) {
    await G(() => { const g = window.__eternum; const P = g.pirateShips; const bp = g.boats.group.position; P.spawnNear(bp.x, bp.z, 45); const s = P.ships[P.ships.length - 1]; g.cameraRig.pitch = 0.12; g.cameraRig.targetDistance = 13; g.player.iframes = 1e9; for (let i = 0; i < 13; i++) { const c = g.pirateShips.ships[g.pirateShips.ships.length - 1]; g.cameraRig.yaw = Math.atan2(c.x - bp.x, c.z - bp.z) - 0.25; __step(0.5); } });
    await shot('p6d_naval');
    await G(() => { const g = window.__eternum; g.player.iframes = 0; g.pirateShips.clear(); __step(0.3); });
  }

  // ── 8. Red Beard's hideout
  res.cove = await G(() => {
    const g = window.__eternum; const C = g.cove;
    // leave the boat out at sea (it stays there) and go ashore
    g.boats.onBoard = false; g.player.mounted = false;
    g.enemies.clear(); g.pirateShips.clear();
    g.debug.teleport(645, 400); __step(0.6);
    // only the hideout's own guards (a pirate roaming the jungle nearby is not one of them)
    const garrison = C.guardsAlive;
    g.debug.teleport(645, 430); __step(1);
    g.landmarkInteract(__lm('lore_pirate_cove')); g.closePanel();
    // the captain's chest is locked
    const chest = __lm('chest_pirate_cove');
    g.landmarkInteract(chest); const locked = !g.state.openedChests.includes(chest.id);
    // clear the garrison
    g.player.iframes = 1e9;
    for (const e of g.enemies.list) if (e.def.id !== 'pirate_captain') { e.hp = 1; g.damageEnemyBy(e, 999, new e.body.pos.constructor(0, 0, 1)); }
    __step(2);
    const cleared = g.state.counters['cove:cleared'] || 0;
    // step inside: the captain steps out
    g.debug.teleport(645, 446); __step(0.5);
    const boss = g.enemies.boss; const bossId = boss && boss.def.id;
    __step(4);
    const rep0 = g.state.faction.rep;
    if (boss) { boss.hp = 5; g.damageEnemyBy(boss, 400, new boss.body.pos.constructor(0, 0, 1)); }
    __step(2.5);
    g.player.iframes = 0;
    const cutlass = __inv('captain_cutlass') + g.pickups.list.filter((p) => p.id === 'captain_cutlass').length;
    for (const p of g.pickups.list) g.player.body.pos.set(p.pos.x, p.pos.y, p.pos.z), __step(0.2);
    g.debug.teleport(chest.pos.x - 1.2, chest.pos.z); __step(0.3);
    const coin0 = __inv('coin');
    g.landmarkInteract(chest);
    // the garrison does not come back the same day
    g.debug.teleport(645, 300); __step(1); g.enemies.clear(); g.debug.teleport(645, 420); __step(1);
    const backSameDay = C.guardsAlive;
    return { garrison, locked, cleared, bossId, defeated: C.captainDefeated, repGain: g.state.faction.rep - rep0, cutlass, opened: g.state.openedChests.includes(chest.id), chestCoins: __inv('coin') - coin0, backSameDay, banner: __banners.includes('붉은 수염이 쓰러졌다'), quest: g.state.quests.completed.includes('p_captain') };
  });
  if (SHOTS) {
    await G(() => { const g = window.__eternum; g.state.counters['cove:clearedAt'] = -1e9; g.enemies.clear(); g.debug.teleport(645, 424); __face(645, 450); g.cameraRig.pitch = 0.2; g.cameraRig.targetDistance = 10; g.player.iframes = 1e9; __step(1.2); });
    await shot('p6d_cove');
    await G(() => { const g = window.__eternum; g.enemies.clear(); g.player.iframes = 0; g.state.counters['cove:clearedAt'] = g.state.playTime; __step(0.2); });
  }

  // ── 9. treasure maps
  res.treasure = await G(() => {
    const g = window.__eternum; const Tr = g.treasure;
    const f = __inv('map_fragment'); if (f < 6) g.debug.give('map_fragment', 6 - f);
    g.refreshUnlocks(true);
    const crafted = g.craft('r_treasure_map', 2);
    g.consumeItem('treasure_map');
    const first = Tr.active && Tr.active.id;
    g.consumeItem('treasure_map'); const keptSecond = __inv('treasure_map') === 1; // one map at a time
    const t = Tr.active;
    g.debug.teleport(t.x, t.z); __step(0.5);
    // no shovel
    g.state.player.inventory = g.state.player.inventory.map((s) => (s && s.id === 'shovel' ? null : s));
    const p1 = Tr.promptAt(g.player.body.pos); p1.run(); const noShovel = Tr.digging === 0;
    g.debug.give('shovel', 1);
    // moving cancels
    Tr.promptAt(g.player.body.pos).run(); g.player.body.pos.x += 3; __step(0.4); const cancelled = Tr.digging === 0;
    g.debug.teleport(t.x, t.z); __step(0.3);
    const coin0 = __inv('coin');
    Tr.promptAt(g.player.body.pos).run(); __step(3);
    const dug1 = { coins: __inv('coin') - coin0, dug: g.state.treasure.dug.slice(), active: Tr.active };
    // the second map leads to the next spot
    g.consumeItem('treasure_map'); const second = Tr.active && Tr.active.id;
    g.debug.teleport(Tr.active.x, Tr.active.z); __step(0.4); Tr.promptAt(g.player.body.pos).run(); __step(3);
    return { crafted, first, keptSecond, noShovel, cancelled, dug1, second, dugCount: g.state.counters['treasure:dug'], quest: g.state.quests.completed.includes('p_treasure') };
  });

  // ── 10. outposts and the cargo route
  res.outpost = await G(() => {
    const g = window.__eternum; const T = g.terrain; const O = g.outposts;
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
    const known = g.state.knownBuildables.includes('outpost_hall');
    const def = __def('outpost_hall');
    for (const id of ['wood', 'stone', 'iron_ingot']) g.debug.give(id, 99);
    const homeRule = g.building.validate(def, hx + 20, T.heightAt(hx + 20, hz - 20), hz - 20, 0).reason;
    // on the coral isle, by the landing
    g.debug.teleport(540, 400); __step(0.5);
    let placed = null;
    for (const [ox, oz] of [[0, 0], [6, 8], [-4, 10], [10, -6], [12, 12]]) { placed = g.building.placeAt(def, 540 + ox, T.heightAt(540 + ox, 400 + oz), 400 + oz, 0, true); if (placed) break; }
    __step(0.5);
    const second = g.building.validate(def, 600, T.heightAt(600, 300), 300, 0).reason;
    const home0 = g.state.settlement.villagers.length;
    const d1 = O.dispatch('coral'), d2 = O.dispatch('coral');
    const o = O.state('coral');
    const sent0 = { workers: o.workers.length, home: g.state.settlement.villagers.length };
    // a new day of work
    g.env.day += 1; __step(0.2);
    const stock = { ...o.stock };
    const route = O.route('coral');
    const sent = O.sendCargo('coral');
    let t = 0; while (o.transit && t < 200) { __step(2); t += 2; }
    const wh = { ...g.state.settlement.warehouse };
    const recalled = O.recall('coral', o.workers[0].id);
    return { known, homeRule, placed: !!placed, second, home0, d1, d2, workers: sent0.workers, homeAfter: sent0.home, afterRecall: [o.workers.length, g.state.settlement.villagers.length], stock, route: route && Math.round(route.length), sent, t, wh, raided: g.state.counters['cargo:raided'] || 0, recalled, quest: g.state.quests.completed.includes('p_outpost') };
  });
  if (SHOTS) {
    await G(() => { const g = window.__eternum; const h = g.outposts.hall('coral'); g.debug.teleport(h.state.x + 6, h.state.z + 9); __face(h.state.x, h.state.z); g.cameraRig.pitch = 0.25; g.cameraRig.targetDistance = 11; __step(1.5); });
    await shot('p6d_outpost');
    await G(() => { const g = window.__eternum; g.debug.give('map_fragment', 3); g.refreshUnlocks(true); g.craft('r_treasure_map', 1); g.consumeItem('treasure_map'); g.discovery.explored.fill(1); g.openMenu('map'); __step(0.3); });
    const chart = await page.$('text=🗺'); if (chart) { await chart.click(); await sleep(600); }
    await shot('p6d_chart');
    await G(() => { window.__eternum.closePanel(true); __step(0.2); });
  }

  // ── 11. persistence
  const snap = () => G(() => { const g = window.__eternum; const st = g.state; const o = st.outposts && st.outposts.coral; return { cannon: st.boatCannon, dug: st.treasure.dug.length, active: st.treasure.active, workers: o ? o.workers.length : -1, lamp: g.landmarks.lampLit, captain: st.counters['kill:pirate_captain'] || 0, chest: st.openedChests.includes('chest_pirate_cove'), weather: ['home', 'coral'].map((k) => g.weather.islands[k].kind).join(','), outposts: g.outposts.active().join(',') }; });
  await G(() => { const g = window.__eternum; g.weather.set('fog', 5000, 'coral'); g.weather.set('clear', 5000, 'home'); g.saveGame(true); });
  const before = await snap();
  await page.reload();
  await page.waitForSelector('text=이어하기', { timeout: 120000 });
  await page.click('text=이어하기');
  await sleep(1500);
  await inject();
  const after = await snap();
  res.persist = { before, after };

  console.log(JSON.stringify(res, null, 1));
  console.log('LOGS (' + logs.length + '):\n' + logs.slice(0, 10).join('\n'));
  const r = res;
  const coralIds = ['giant_crab', 'pirate_cutlass', 'pirate_gunner'];
  const checks = {
    'coral isle across the eastern sea (beach, jungle, reef, lagoon, places)': r.world.coral === 'coral' && r.world.seaBetween === null && r.world.biomes[0] === 12 && r.world.biomes[1] === 13 && r.world.biomes[2] === 14 && r.world.lagoon < -1 && r.world.places,
    'coral resources: palms, bananas, coral on the reef': r.world.palm > 60 && r.world.banana > 15 && r.world.coralNodes > 20,
    'weather is separate on every island (and old saves migrate)': r.weather.home.kind === 'clear' && !r.weather.home.wet && r.weather.coral.local === 'coral' && r.weather.coral.name === '열대 소나기' && r.weather.coral.wet && r.weather.arrival && r.weather.cold > 2 && r.weather.growth === 1 && r.weather.migrated.every((m) => m[0] === 'storm') && new Set(r.weather.migrated.map((m) => m[1])).size === 4 && r.weather.restored.join() === 'clear,rain,storm' && r.weather.differ,
    'sail east from home and land on the coral isle': r.sail.launched && r.sail.off && r.sail.ashore === 'coral' && r.sail.discovered && r.sail.quest,
    'palms drop coconuts, bananas, coral and pearls from the reef (wading)': r.gather.recipes && r.gather.coconut >= 1 && r.gather.banana >= 2 && r.gather.coralGot > 0 && r.gather.wading && r.gather.quest,
    'the lighthouse: costs charcoal, burns, keeps serpents away': r.light.revealed && r.light.refused && r.light.lit && r.light.counter === 1 && r.light.charcoalLeft === 0 && r.light.quest && r.light.serpentFree,
    'crabs and pirates roam the coral isle': r.spawns.ids.length >= 2 && r.spawns.ids.every((id) => coralIds.includes(id)) && r.spawns.ids.includes('giant_crab'),
    'boat cannon: gunpowder, cannonballs, mounted on the bow': r.naval.powder === 4 && r.naval.balls === 2 && r.naval.cannon === 1 && r.naval.mounted.state === 1 && r.naval.mounted.visible && r.naval.mounted.quest,
    'pirate ships fire telegraphed volleys': r.naval.spawned && r.naval.volleys.volleys >= 1 && r.naval.volleys.landed >= 3,
    'cannon fire (aim assist) sinks a ship; its crate is hauled in': r.naval.hits >= 6 && r.naval.sunk === 1 && r.naval.usedBalls === r.naval.shots && r.naval.crateGot && r.naval.coins >= 20 && r.naval.quest,
    "Red Beard's hideout: garrison, locked chest, cleared for the day": r.cove.garrison === 6 && r.cove.locked && r.cove.cleared === 1 && r.cove.backSameDay === 0,
    'Red Beard falls: cutlass, chest, merchants rejoice': r.cove.bossId === 'pirate_captain' && r.cove.defeated && r.cove.repGain === 150 && r.cove.cutlass >= 1 && r.cove.opened && r.cove.chestCoins >= 120 && r.cove.banner && r.cove.quest,
    'treasure maps: fragments → map → X, one at a time': r.treasure.crafted === 2 && r.treasure.first === 'tr_coral_beach' && r.treasure.keptSecond,
    'digging needs a shovel, stops if you move, yields the treasure': r.treasure.noShovel && r.treasure.cancelled && r.treasure.dug1.coins === 80 && r.treasure.dug1.dug.join() === 'tr_coral_beach' && r.treasure.dug1.active === null && r.treasure.second === 'tr_coral_grove' && r.treasure.dugCount === 2 && r.treasure.quest,
    'outpost rules: another island only, one per island': r.outpost.known && r.outpost.homeRule === '개척 본부는 다른 섬에만 지을 수 있습니다' && r.outpost.placed && r.outpost.second === '섬마다 개척 본부는 하나만 지을 수 있습니다',
    'settlers move to the outpost and produce island goods': r.outpost.d1 && r.outpost.d2 && r.outpost.workers === 2 && r.outpost.homeAfter === r.outpost.home0 - 2 && (r.outpost.stock.coconut || 0) === 6 && (r.outpost.stock.coral || 0) === 4,
    'the cargo boat sails the goods into the village warehouse': r.outpost.route > 100 && r.outpost.sent && r.outpost.raided === 0 && (r.outpost.wh.coconut || 0) === 6 && r.outpost.recalled && r.outpost.afterRecall[0] === 1 && r.outpost.afterRecall[1] === r.outpost.home0 - 1 && r.outpost.quest,
    'pirate-sea progress persists': JSON.stringify(r.persist.before) === JSON.stringify(r.persist.after) && r.persist.after.weather === 'clear,fog',
    'no runtime errors': logs.length === 0,
  };
  let failed = 0;
  for (const [name, ok] of Object.entries(checks)) { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) failed++; }
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
