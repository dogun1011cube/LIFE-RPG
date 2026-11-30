/**
 * Frost isle checks: the third island (terrain, resources, places), sailing there, cold & warmth (fur coat, soup,
 * fire, frostbite), snow / blizzard, frost monsters, silver & the frost blade, ice fishing, the frozen keep
 * (timed brazier puzzle, freezing water, hidden room, the frost witch), sea serpents, persistence.
 * Usage: npm run dev (another terminal), then node tests/phase6c.cjs [url] [screenshotDir]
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
    window.__dit = (id) => window.__eternum.dungeon.interactables.find((i) => i.id === id);
    window.__def = (id) => window.__eternum.building.available().find((b) => b.id === id);
    window.__face = (x, z) => { const g = window.__eternum; const p = g.player.body.pos; g.player.yaw = Math.atan2(x - p.x, z - p.z); g.cameraRig.yaw = g.player.yaw; };
    window.__notes = window.__notes || []; window.__eternum.events.on('notify', (n) => window.__notes.push(n.text));
    window.__equip = (id) => { const g = window.__eternum; if (!__inv(id)) g.debug.give(id, 1); g.equipFromSlot(g.state.player.inventory.findIndex((s) => s && s.id === id)); };
  });
  await inject();
  const res = {};
  const G = (fn, arg) => page.evaluate(fn, arg).catch((e) => { console.log(JSON.stringify(res, null, 1)); console.log(logs.slice(0, 10).join('\n')); throw e; });

  // ── 1. the third island
  res.world = await G(() => {
    const g = window.__eternum; g.input.lockFailures = 2; g.weather.set('clear', 1e9);
    g.state.quests.completed.push('q_survive', 'q_tools', 'q_hunt', 'q_workbench', 'q_shelter', 'q_copper', 'w_sea');
    g.quests.refreshAvailable(true);
    g.state.player.level = 14; g.state.player.attrs.str = 12; g.state.player.attrs.vit = 12; g.refreshUnlocks(true); g.debug.heal();
    const T = g.terrain;
    const types = {}; for (const n of g.resources.nodes) types[n.type] = (types[n.type] || 0) + 1;
    return {
      frost: T.islandId(-650, 750), seaBetween: T.islandId(-450, 500),
      lakeIce: [+T.heightAt(-605, 790).toFixed(1), !!__lm('fish_-6_-4')],
      biomes: [T.biomeAt(-578, 718), T.biomeAt(-700, 680)],
      snowpine: types.snowpine || 0, silver: types.silver || 0, frostcrystal: types.frostcrystal || 0, snowberry: types.snowberry || 0,
      places: ['frost_landing', 'hunter_hut', 'frozen_lake', 'frost_keep'].every((id) => g.landmarks.interactables.some((i) => i.locationId === id)),
    };
  });

  // ── 2. sail west to the frost isle
  res.sail = await G(() => {
    const g = window.__eternum; const T = g.terrain; const B = g.boats;
    g.debug.setTime(0.35);
    // the last bit of land on the way from the camp towards the frost landing
    const target = { x: -585, z: 600 };
    let launch = null;
    for (let t = 0; t < 1; t += 0.002) {
      const x = 0 + (target.x - 0) * t, z = 150 + (target.z - 150) * t;
      if (T.islandId(x, z) === 'home' && T.heightAt(x, z) < -1.2) { launch = { x, z }; break; }
    }
    g.debug.teleport(launch.x, launch.z); __step(0.5);
    g.debug.give('boat', 1); g.consumeItem('boat'); __step(0.5);
    const launched = B.onBoard;
    g.input.simulateKey('KeyW', true);
    const goal = { x: -585, z: 628 };
    let t = 0;
    while (t < 120) {
      const p = B.group.position; B.yaw = Math.atan2(goal.x - p.x, goal.z - p.z);
      __step(1); t++;
      if (B.landingSpot()) break;
    }
    g.input.simulateKey('KeyW', false); __step(0.5);
    const off = B.disembark(); __step(0.5);
    const ashore = g.terrain.islandId(g.player.body.pos.x, g.player.body.pos.z);
    g.debug.teleport(-585, 632); __step(2.5);
    const p = g.player.body.pos;
    return { launched, seconds: t, off, ashore, island: T.islandId(p.x, p.z), discovered: g.state.discovered.includes('frost_landing'), quest: g.state.quests.completed.includes('f_landing'), region: g.discovery.regionName() };
  });
  if (SHOTS) {
    await G(() => { const g = window.__eternum; g.debug.teleport(-585, 640); g.player.yaw = Math.PI; g.cameraRig.yaw = Math.PI + 0.5; g.cameraRig.pitch = 0.22; g.cameraRig.targetDistance = 12; __step(1.5); });
    await shot('p6c_landing');
  }

  // ── 3. cold and warmth
  res.cold = await G(() => {
    const g = window.__eternum; const p = g.state.player;
    g.landmarkInteract(__lm('lore_frost_landing')); g.closePanel();
    const coatRecipe = g.state.knownRecipes.includes('r_fur_coat');
    // measure the cold alone: no night monsters (a frost wolf's bite also chills you)
    g.enemies.clear(); g.enemies.spawnTimer = 1e9;
    g.debug.setTime(0.95); // night
    g.debug.teleport(-640, 690); __step(0.5); p.warmth = 100;
    __step(15); const bare = Math.round(100 - p.warmth);
    // fur coat: craft it at a workbench
    g.debug.give('wolf_pelt', 4); g.debug.give('leather', 3); g.debug.give('fiber', 6); g.debug.give('wood', 20); g.debug.give('stone', 10);
    const pp = g.player.body.pos;
    g.building.placeAt(__def('workbench'), pp.x + 2, g.terrain.heightAt(pp.x + 2, pp.z), pp.z, 0, true); __step(0.3);
    const crafted = g.craft('r_fur_coat', 1);
    __equip('fur_coat'); __step(0.3);
    p.warmth = 100; __step(15); const coat = Math.round(100 - p.warmth);
    const resist = +g.coldResist().toFixed(2);
    // soup keeps you warm
    __equip('leather_armor'); p.buffs.push({ id: 'warm', time: 60 }); p.warmth = 80; __step(10); const soup = Math.round(80 - p.warmth);
    p.buffs = p.buffs.filter((b) => b.id !== 'warm');
    // the hut's fire warms you up
    p.warmth = 30; g.debug.teleport(-576, 718); __step(5); const fire = Math.round(p.warmth - 30);
    // frostbite
    g.debug.teleport(-640, 690); __step(0.5); p.warmth = 0; g.debug.heal(); const h0 = p.hp; __step(3);
    const frostbite = { hpLost: Math.round(h0 - p.hp), slowed: p.buffs.some((b) => b.id === 'slow') };
    g.debug.heal(); p.warmth = 100; __equip('fur_coat');
    g.enemies.spawnTimer = 2;
    return { coatRecipe, bare, crafted, coat, resist, soup, fire, frostbite, active: g.coldActive, quest: g.state.quests.completed.includes('f_warm') };
  });
  res.snow = await G(() => {
    const g = window.__eternum; const W = g.weather; const p = g.state.player;
    g.player.iframes = 1e9;
    W.set('rain', 1e9); __step(6); const snow = { name: W.info().name, wet: p.buffs.some((b) => b.id === 'wet'), tint: g.env.frostTint };
    let thunder = 0; const play = g.audio.play.bind(g.audio); g.audio.play = (n, v) => { if (n === 'thunder') thunder++; return play(n, v); };
    W.set('storm', 1e9); __step(4); p.warmth = 100; __step(10); const drop = Math.round(100 - p.warmth);
    g.audio.play = play;
    const blizzard = { name: W.info().name, mult: W.coldMult, drop, thunder, far: Math.round(g.env.fog.far) };
    W.set('clear', 1e9); __step(8); p.warmth = 100; g.player.iframes = 0;
    return { snow, blizzard, clearFar: Math.round(g.env.fog.far) };
  });
  if (SHOTS) {
    await G(() => { const g = window.__eternum; g.player.iframes = 1e9; g.weather.set('storm', 1e9); g.debug.setTime(0.5); g.debug.teleport(-620, 700); g.player.yaw = 0.3; g.cameraRig.yaw = 0.7; g.cameraRig.pitch = 0.15; g.cameraRig.targetDistance = 9; g.state.player.warmth = 30; __step(10); g.state.player.warmth = 25; __step(0.5); });
    await shot('p6c_blizzard');
    await G(() => { const g = window.__eternum; g.weather.set('clear', 1e9); __step(8); g.state.player.warmth = 100; g.player.iframes = 0; });
  }
  res.spawns = await G(() => {
    const g = window.__eternum; g.enemies.clear(); g.player.iframes = 1e9;
    g.debug.teleport(-650, 760); g.debug.setTime(0.95); __step(0.5);
    for (let i = 0; i < 30; i++) { __step(1); g.state.player.warmth = 100; }
    const ids = [...new Set(g.enemies.list.map((e) => e.def.id))];
    const wolf = g.enemies.spawn('frost_wolf', g.player.body.pos.x + 3, g.player.body.pos.z);
    g.player.iframes = 0; g.state.player.warmth = 100;
    g.damagePlayer(10, wolf.body.pos, { source: wolf });
    const chilled = Math.round(100 - g.state.player.warmth);
    g.enemies.clear(); g.debug.heal(); g.debug.setTime(0.4); __step(0.5);
    return { ids, chilled };
  });

  // ── 4. silver, frost blade
  res.silver = await G(() => {
    const g = window.__eternum; const pp = g.player.body.pos;
    __equip('iron_pickaxe');
    const near = (type) => g.resources.nodes.filter((n) => n.alive && n.type === type).sort((a, b) => Math.hypot(a.x - pp.x, a.z - pp.z) - Math.hypot(b.x - pp.x, b.z - pp.z))[0];
    const node = near('silver');
    g.debug.teleport(node.x - 1.6, node.z); __step(0.3);
    const o0 = __inv('silver_ore');
    for (let i = 0; i < 14 && node.alive; i++) g.onGatherHit(node);
    const ore = __inv('silver_ore') - o0;
    g.debug.give('copper_ore', 1); g.debug.give('stone', 40); g.debug.give('wood', 40); g.refreshUnlocks(true);
    g.debug.teleport(-585, 645); __step(0.3);
    g.building.placeAt(__def('furnace'), pp.x + 3, g.terrain.heightAt(pp.x + 3, pp.z), pp.z, 0, true);
    g.building.placeAt(__def('workbench'), pp.x, g.terrain.heightAt(pp.x, pp.z + 3), pp.z + 3, 0, true);
    __step(0.3);
    g.debug.give('silver_ore', 10); g.debug.give('charcoal', 8);
    const stations = { furnace: !!__def('furnace'), near: [...g.stationsNear()], known: g.state.knownRecipes.includes('r_silver_ingot') };
    const made = g.craft('r_silver_ingot', 5);
    g.debug.give('frost_crystal', 4); g.debug.give('leather', 1);
    const blade = g.craft('r_frost_blade', 1);
    __equip('frost_blade'); __step(0.3);
    const e = g.enemies.spawn('frost_slime', pp.x + Math.sin(g.player.yaw) * 1.8, pp.z + Math.cos(g.player.yaw) * 1.8);
    const hp0 = e.hp;
    for (let k = 0; k < 4 && e.hp >= hp0; k++) {
      e.body.pos.set(pp.x + Math.sin(g.player.yaw) * 1.6, e.body.pos.y, pp.z + Math.cos(g.player.yaw) * 1.6); e.body.vel.set(0, 0, 0);
      __face(e.body.pos.x, e.body.pos.z); __step(0.05);
      g.input.simulateMouse(0, true); __step(1 / 30); g.input.simulateMouse(0, false); __step(0.5);
    }
    const slowed = e.hp < hp0 && e.slowTime > 0;
    g.enemies.clear();
    return { ore, stations, notes: window.__notes ? window.__notes.slice(-3) : null, made, blade, slowed, attack: Math.round(g.player.stats.attack), quest: g.state.quests.completed.includes('f_silver') };
  });

  // ── 5. the hunter's hut and ice fishing
  res.fishing = await G(() => {
    const g = window.__eternum;
    g.debug.teleport(-584, 720); __step(1.2);
    g.landmarkInteract(__lm('lore_hunter_hut')); g.closePanel();
    const chest = __lm('chest_hunter_hut'); g.landmarkInteract(chest);
    const rod = __inv('fishing_rod');
    const revealed = g.state.revealed.includes('frost_keep') || g.state.discovered.includes('frost_keep');
    const hole = __lm('fish_-6_-4');
    g.debug.teleport(hole.pos.x + 1, hole.pos.z); __step(0.5);
    const onIce = { y: +g.player.body.pos.y.toFixed(2), swimming: g.player.swimming };
    // moving cancels
    g.landmarkInteract(hole); g.player.body.pos.x += 3; __step(0.5); const cancelled = !g.fishing;
    g.debug.teleport(hole.pos.x + 1, hole.pos.z); __step(0.3);
    let casts = 0;
    while ((g.state.counters['fish:caught'] || 0) < 3 && casts < 12) { g.landmarkInteract(hole); __step(5); casts++; }
    return { rod, revealed, onIce, cancelled, caught: g.state.counters['fish:caught'] || 0, trout: __inv('trout'), casts, quest: g.state.quests.completed.includes('f_fish') };
  });
  if (SHOTS) {
    await G(() => { const g = window.__eternum; const hole = __lm('fish_5_3'); g.debug.teleport(hole.pos.x + 1.2, hole.pos.z + 0.5); __face(hole.pos.x, hole.pos.z); g.cameraRig.yaw += 0.6; g.cameraRig.pitch = 0.3; g.cameraRig.targetDistance = 10; g.landmarkInteract(hole); __step(1); });
    await shot('p6c_lake');
  }

  // ── 6. the frozen keep
  res.keep = await G(() => {
    const g = window.__eternum; const p = g.state.player;
    g.fishing = null;
    g.debug.teleport(-690, 722); __step(1);
    g.landmarkInteract(__lm('keep_door')); __step(1);
    const D = g.dungeon;
    const entered = { inDungeon: g.inDungeon, id: D.def.id, region: g.discovery.regionName() };
    for (const e of g.enemies.list) { e.hp = 0; g.enemies.onDamaged(e, 999, e.body.pos.clone(), true); } __step(1.5);
    __equip('leather_armor'); p.warmth = 100; g.debug.setTime(0.5); __step(10); const coldInside = Math.round(100 - p.warmth);
    __equip('fur_coat'); p.warmth = 100;
    const light = (id) => { const it = __dit(id); g.player.body.pos.set(it.pos.x + 1.2, it.pos.y - 1 + 0.05, it.pos.z); g.player.body.vel.set(0, 0, 0); __step(0.3); g.ui.prompt && g.ui.prompt.run(); __step(0.2); };
    light('kbrazier_sw'); light('kbrazier_se'); light('kbrazier_nw');
    const three = { lit: D.pulled.length, gate: D.gateOpen };
    let burnedOut = 0; const prev = D.onBurnOut; D.onBurnOut = (id) => { burnedOut++; prev && prev(id); };
    __step(31);
    D.onBurnOut = prev;
    const after = { lit: D.pulled.length, burnedOut };
    light('kbrazier_sw'); light('kbrazier_se'); light('kbrazier_nw'); light('kbrazier_ne');
    __step(3);
    const solved = { gate: D.gateOpen, counter: g.state.counters['keep:gate'] || 0 };
    // freezing water
    const pool = D.w(0, 32); g.player.body.pos.set(pool.x, pool.y + 0.05, pool.z); g.player.body.vel.set(0, 0, 0);
    p.warmth = 100; g.debug.heal(); const h0 = p.hp; __step(1.5);
    const water = { hpLost: Math.round(h0 - p.hp), warmthLost: Math.round(100 - p.warmth), hazard: D.hazardAt(g.player.body.pos) };
    g.debug.heal(); p.warmth = 100;
    // hidden storeroom
    const w = D.crackWallPos(); g.player.body.pos.set(w.x - 1.6, D.entryPos.y + 0.05, w.z); g.player.body.vel.set(0, 0, 0); __face(w.x, w.z); __step(0.3);
    for (let i = 0; i < 6 && !D.wallBroken; i++) { g.input.simulateMouse(0, true); __step(1 / 30); g.input.simulateMouse(0, false); __step(0.7); }
    const ch = __dit('kchest_hidden'); g.player.body.pos.set(ch.pos.x - 1.4, D.entryPos.y + 0.05, ch.pos.z); __step(0.4);
    const s0 = __inv('silver_ingot'); g.ui.prompt && g.ui.prompt.run(); __step(0.3);
    const hidden = { broken: D.wallBroken, silver: __inv('silver_ingot') - s0 };
    // the witch
    const O = D.entryPos; g.player.body.pos.set(O.x, O.y + 0.05, O.z + 50); g.player.body.vel.set(0, 0, 0); __step(0.6);
    const boss = g.enemies.boss; const bossId = boss && boss.def.id;
    g.player.iframes = 1e9; __step(3);
    if (boss) { boss.hp = 5; g.damageEnemyBy(boss, 300, new boss.body.pos.constructor(0, 0, 1)); }
    __step(2); g.player.iframes = 0;
    const bc = __dit('kchest_boss'); g.player.body.pos.set(bc.pos.x, O.y + 0.05, bc.pos.z - 1.4); __step(0.3); g.ui.prompt && g.ui.prompt.run(); __step(0.3);
    const hearts = __inv('frost_heart') + g.pickups.list.filter((x) => x.id === 'frost_heart').length;
    return { entered, coldInside, three, after, solved, water, hidden, bossId, defeated: D.bossDefeated, hearts, bossChest: g.state.openedChests.includes('kchest_boss'), quest: g.state.quests.completed.includes('f_witch') };
  });
  if (SHOTS) {
    await G(() => { const g = window.__eternum; const D = g.dungeon; const O = D.entryPos; D.reset(); for (const id of ['kbrazier_sw', 'kbrazier_se', 'kbrazier_nw']) D.usePuzzle(id); g.player.body.pos.set(O.x - 5, O.y + 0.05, O.z + 24); __face(O.x - 12, O.z + 22); g.cameraRig.yaw += 0.5; g.cameraRig.pitch = 0.3; g.cameraRig.targetDistance = 8; __step(1); });
    await shot('p6c_keep_hall');
    await G(() => { const g = window.__eternum; const D = g.dungeon; const O = D.entryPos; D.bossSpawned = false; D.bossDefeated = false; g.player.iframes = 1e9; g.player.body.pos.set(O.x - 2, O.y + 0.05, O.z + 47); g.player.yaw = 0; g.cameraRig.yaw = 0.3; g.cameraRig.pitch = 0.25; g.cameraRig.targetDistance = 9; __step(0.3); g.player.body.pos.set(O.x - 2, O.y + 0.05, O.z + 52); __step(4.5); });
    await shot('p6c_witch');
    await G(() => { const g = window.__eternum; for (const e of [...g.enemies.list]) g.enemies.despawn(e); g.player.iframes = 0; g.dungeon.bossDefeated = true; g.exitDungeon(); __step(0.5); });
  }
  res.amulet = await G(() => {
    const g = window.__eternum; if (g.inDungeon) g.exitDungeon(); __step(0.3);
    const pp = g.player.body.pos;
    g.debug.give('wood', 20); g.debug.give('stone', 10);
    g.building.placeAt(__def('workbench'), pp.x + 2, g.terrain.heightAt(pp.x + 2, pp.z), pp.z, 0, true); __step(0.3);
    g.debug.give('silver_ingot', 3); g.debug.give('frost_crystal', 3); if (!__inv('frost_heart')) g.debug.give('frost_heart', 1); g.refreshUnlocks(true);
    const made = g.craft('r_glacier_amulet', 1);
    __equip('glacier_amulet'); __equip('leather_armor'); __step(0.3);
    g.debug.setTime(0.95); g.state.player.warmth = 100; __step(10);
    return { made, resist: +g.coldResist().toFixed(2), drop: Math.round(100 - g.state.player.warmth) };
  });

  // ── 7. sea serpents
  res.serpent = await G(() => {
    const g = window.__eternum; const B = g.boats; const S = g.serpents;
    g.debug.setTime(0.95);
    // out in the open sea between the islands
    g.state.boat = { x: -420, z: 470, yaw: 0 }; B.load(); B.board(); __step(0.5);
    const openSea = g.terrain.heightAt(-420, 470);
    const hits0 = g.state.counters['serpent:hits'] || 0;
    g.player.iframes = 0; g.debug.heal();
    let t = 0; while ((g.state.counters['serpent:hits'] || 0) === hits0 && t < 30) { __step(1); t++; g.debug.heal(); }
    const hit = (g.state.counters['serpent:hits'] || 0) - hits0;
    const d0 = g.state.counters['serpent:dodged'] || 0;
    S.timer = 999; // no natural strikes while counting dodges
    for (let k = 0; k < 3; k++) { S.strikeAhead(); B.group.position.x += 12; __step(3.6); }
    const dodged = (g.state.counters['serpent:dodged'] || 0) - d0;
    return { openSea, hit, seconds: t, dodged, quest: g.state.quests.completed.includes('f_serpent') };
  });
  if (SHOTS) {
    await G(() => { const g = window.__eternum; const B = g.boats; g.cameraRig.yaw = 0.8; g.cameraRig.pitch = 0.2; g.cameraRig.targetDistance = 12; g.player.iframes = 1e9; g.serpents.strikeAhead(); __step(2.2); });
    await shot('p6c_serpent');
    await G(() => { const g = window.__eternum; g.player.iframes = 0; __step(2); });
  }

  // ── 8. persistence
  const snap = () => G(() => { const g = window.__eternum; const st = g.state; return { warmth: Math.round(st.player.warmth ?? -1), frostPlaces: ['frost_landing', 'hunter_hut', 'frozen_lake'].filter((id) => st.discovered.includes(id)).length, fish: st.counters['fish:caught'] || 0, witch: st.counters['kill:frost_witch'] || 0, trinket: st.player.equipment.trinket }; });
  await G(() => { const g = window.__eternum; g.state.player.warmth = 64; g.saveGame(true); });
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
  const frostIds = ['frost_wolf', 'frost_slime', 'yeti', 'ice_wisp'];
  const checks = {
    'frost isle across the western sea (biomes, ice lake, places)': r.world.frost === 'frost' && r.world.seaBetween === null && r.world.lakeIce[1] && r.world.biomes[0] === 9 && r.world.biomes[1] === 10 && r.world.places,
    'frost resources: snowy pines, silver, frost crystals, snowberries': r.world.snowpine > 50 && r.world.silver > 5 && r.world.frostcrystal > 3 && r.world.snowberry > 20,
    'sail from home and step ashore on the frost isle': r.sail.launched && r.sail.off && r.sail.ashore === 'frost' && r.sail.island === 'frost' && r.sail.discovered && r.sail.quest,
    'cold: warmth drains, fur coat resists 70%, soup keeps you warm, fire warms': r.cold.coatRecipe && r.cold.bare >= 25 && r.cold.crafted === 1 && r.cold.resist === 0.7 && r.cold.coat < r.cold.bare * 0.45 && r.cold.soup <= 0 && r.cold.fire > 20 && r.cold.quest,
    'frostbite hurts and slows': r.cold.frostbite.hpLost > 5 && r.cold.frostbite.slowed,
    'snow and blizzards on the frost isle': r.snow.snow.name === '눈' && !r.snow.snow.wet && r.snow.snow.tint === 1 && r.snow.blizzard.name === '눈보라' && r.snow.blizzard.mult > 2 && r.snow.blizzard.thunder === 0 && r.snow.blizzard.far < r.snow.clearFar * 0.4,
    'frost monsters spawn; their hits chill': r.spawns.ids.length >= 2 && r.spawns.ids.every((id) => frostIds.includes(id)) && r.spawns.chilled > 0,
    'silver: mine with an iron pickaxe, smelt, forge the frost blade (slows)': r.silver.ore > 0 && r.silver.made === 5 && r.silver.blade === 1 && r.silver.slowed && r.silver.quest,
    "hunter's hut: rod in the chest, the keep revealed": r.fishing.rod === 1 && r.fishing.revealed,
    'ice fishing on the frozen lake (walkable ice)': r.fishing.onIce.y > 0 && !r.fishing.onIce.swimming && r.fishing.cancelled && r.fishing.caught >= 3 && r.fishing.quest,
    'frozen keep: cold inside': r.keep.entered.inDungeon && r.keep.entered.id === 'frozen_keep' && r.keep.entered.region === '얼어붙은 성채' && r.keep.coldInside > 8,
    'brazier puzzle: lit braziers burn out, all four together melt the gate': r.keep.three.lit === 3 && !r.keep.three.gate && r.keep.after.lit === 0 && r.keep.after.burnedOut === 3 && r.keep.solved.gate && r.keep.solved.counter === 1,
    'freezing water hurts and chills': r.keep.water.hazard === 'ice' && r.keep.water.hpLost > 8 && r.keep.water.warmthLost > 8,
    'cracked ice hides a storeroom': r.keep.hidden.broken && r.keep.hidden.silver === 6,
    'the frost witch falls: heart, chest, quest': r.keep.bossId === 'frost_witch' && r.keep.defeated && r.keep.hearts >= 1 && r.keep.bossChest && r.keep.quest,
    'glacier amulet: full cold immunity': r.amulet.made === 1 && r.amulet.resist >= 0.95 && r.amulet.drop <= 2,
    'sea serpents strike at night; they can be dodged': r.serpent.openSea <= -12 && r.serpent.hit >= 1 && r.serpent.dodged === 3 && r.serpent.quest,
    'warmth and frost progress persist': Math.abs(r.persist.after.warmth - r.persist.before.warmth) <= 15 && JSON.stringify({ ...r.persist.before, warmth: 0 }) === JSON.stringify({ ...r.persist.after, warmth: 0 }),
    'no runtime errors': logs.length === 0,
  };
  let failed = 0;
  for (const [name, ok] of Object.entries(checks)) { console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}`); if (!ok) failed++; }
  await browser.close();
  process.exit(failed ? 1 : 0);
})();
