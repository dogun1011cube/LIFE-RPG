/**
 * Whole-game audit: tours every region (islands, dungeons, open sea) checking invariants and frame cost, opens every
 * menu and panel, simulates several in-game days with a busy village (raids, weather, outposts, cargo), checks that
 * a save → load round trip restores the state exactly, dies in awkward places, and fills the bag before loot.
 * Prints every problem it finds. Usage: npm run dev (another terminal), then node tests/audit.cjs [url]
 */
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:5173';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const logs = [];
  page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('GL Driver Message')) logs.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}\n${e.stack}`));
  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('text=새 게임', { timeout: 120000 });
  await page.evaluate(() => window.__eternum.setSetting('quality', 'low'));
  await page.click('text=새 게임');
  await page.click('text=여기서 시작');
  await sleep(1500);
  const inject = () => page.evaluate(() => {
    window.__problems = [];
    window.__step = (sec, dt = 1 / 30) => { const g = window.__eternum; const n = Math.round(sec / dt); for (let i = 0; i < n; i++) { g.update(dt); g.input.endFrame(); } };
    window.__timed = (sec, dt = 1 / 30) => { const g = window.__eternum; const n = Math.round(sec / dt); const ts = []; for (let i = 0; i < n; i++) { const t0 = performance.now(); g.update(dt); g.input.endFrame(); ts.push(performance.now() - t0); } ts.sort((a, b) => a - b); return { med: +ts[Math.floor(n / 2)].toFixed(2), p95: +ts[Math.floor(n * 0.95)].toFixed(2), max: +ts[n - 1].toFixed(2) }; };
    window.__def = (id) => { const g = window.__eternum; if (!g.state.knownBuildables.includes(id)) g.state.knownBuildables.push(id); return g.building.available().find((b) => b.id === id); };
    window.__inv = (id) => window.__eternum.state.player.inventory.filter(Boolean).filter((s) => s.id === id).reduce((a, s) => a + s.qty, 0);
    window.__check = (where) => {
      const g = window.__eternum; const P = window.__problems; const p = g.state.player; const pos = g.player.body.pos;
      const bad = (m) => P.push(`${where}: ${m}`);
      if (![pos.x, pos.y, pos.z].every(Number.isFinite)) bad(`player position ${pos.x},${pos.y},${pos.z}`);
      if (!Number.isFinite(p.hp) || p.hp > g.stats.maxHp + 0.01) bad(`player hp ${p.hp} / ${g.stats.maxHp}`);
      if (!Number.isFinite(p.stamina) || !Number.isFinite(p.mana ?? 0) || !Number.isFinite(p.warmth ?? 100)) bad(`player stamina/mana/warmth ${p.stamina}/${p.mana}/${p.warmth}`);
      if (!g.inDungeon && !g.boats.onBoard && !g.player.dead) {
        const gy = g.terrain.heightAt(pos.x, pos.z);
        if (pos.y < Math.min(gy, -1.4) - 1.5) bad(`player under the ground y=${pos.y.toFixed(2)} ground=${gy.toFixed(2)}`);
      }
      for (const e of g.enemies.list) {
        const q = e.body.pos;
        if (![q.x, q.y, q.z, e.hp].every(Number.isFinite)) bad(`enemy ${e.def.id} NaN pos/hp`);
        if (!g.inDungeon && e.state !== 'dead') {
          const gy = g.terrain.heightAt(q.x, q.z);
          if (q.y < gy - 2.5 && gy > -1) bad(`enemy ${e.def.id} under the ground y=${q.y.toFixed(1)} ground=${gy.toFixed(1)}`);
          if (q.y > gy + 40) bad(`enemy ${e.def.id} floating y=${q.y.toFixed(1)} ground=${gy.toFixed(1)}`);
        }
      }
      for (const s of p.inventory) if (s && (!(s.qty > 0) || !Number.isFinite(s.qty))) bad(`inventory slot ${s.id} qty ${s.qty}`);
      for (const v of g.state.settlement.villagers) if (![v.x, v.y, v.z, v.happiness].every(Number.isFinite)) bad(`villager ${v.name} NaN`);
      for (const [k, n] of Object.entries(g.state.settlement.warehouse)) if (!(n > 0) || !Number.isFinite(n)) bad(`warehouse ${k}=${n}`);
      for (const [k, n] of Object.entries(g.state.counters)) if (!Number.isFinite(n)) bad(`counter ${k}=${n}`);
    };
  });
  await inject();
  const G = (fn, arg) => page.evaluate(fn, arg);
  const out = {};

  // ── A. tour every region: invariants + frame cost
  await G(() => {
    const g = window.__eternum; g.input.lockFailures = 2;
    g.state.player.level = 20; g.state.player.attrs.vit = 20; g.state.player.attrs.str = 16; g.refreshUnlocks(true); g.debug.heal();
    g.player.iframes = 1e9;
  });
  const regions = [
    ['home camp', 0, 150], ['home forest', 120, 40], ['home highlands', -60, -120], ['crystal hollow', 165, -140],
    ['ember landing', 52, 848], ['ember crater', 75, 955], ['frost landing', -585, 640], ['frost glacier', -700, 700],
    ['coral landing', 526, 392], ['pirate cove', 645, 430], ['open sea (boat)', 420, 120],
  ];
  out.tour = [];
  for (const [name, x, z] of regions) {
    const r = await G(([name, x, z]) => {
      const g = window.__eternum;
      if (g.boats.onBoard) { g.boats.onBoard = false; g.player.mounted = false; }
      if (name.includes('boat')) { g.state.boat = { x, z, yaw: 0 }; g.boats.load(); g.boats.board(); }
      else g.debug.teleport(x, z);
      for (const t of [0.4, 0.95]) { g.debug.setTime(t); __step(2); }
      g.debug.setTime(0.95);
      const night = __timed(6);
      g.debug.setTime(0.4);
      const day = __timed(6);
      __check(name);
      return { name, day, night, enemies: g.enemies.list.length, region: g.discovery.regionName() };
    }, [name, x, z]);
    await sleep(400);
    r.render = await G(() => { const i = window.__eternum.renderer.info.render; return { calls: i.calls, tris: i.triangles }; });
    out.tour.push(r);
  }
  // dungeons
  for (const id of ['crypt', 'lava_cave', 'frozen_keep']) {
    const r = await G((id) => {
      const g = window.__eternum;
      if (g.boats.onBoard) { g.boats.onBoard = false; g.player.mounted = false; }
      g.debug.teleport(0, 150); __step(0.3);
      g.enterDungeon(id); __step(1);
      const t = __timed(6);
      __check(`dungeon ${id}`);
      const res = { name: id, t, enemies: g.enemies.list.length, inDungeon: g.inDungeon };
      g.exitDungeon(); __step(0.5);
      __check(`after ${id}`);
      return res;
    }, id);
    out.tour.push(r);
  }

  // ── B. every menu and panel
  out.ui = [];
  for (const tab of ['inventory', 'skills', 'crafting', 'quests', 'map', 'village', 'civ']) {
    const r = await G((tab) => { const g = window.__eternum; try { g.openMenu(tab); __step(0.1); return { tab, ok: true }; } catch (e) { return { tab, ok: false, err: String(e) }; } }, tab);
    await sleep(350);
    r.text = await page.evaluate(() => (document.querySelector('.menu-shell, .panel, .modal-backdrop') || document.body).innerText.length);
    out.ui.push(r);
  }
  await G(() => window.__eternum.closePanel(true));
  for (const panel of ['pause', 'settings', 'controls', 'saveload']) {
    const r = await G((panel) => { const g = window.__eternum; try { g.openPanel(panel); __step(0.1); return { panel, ok: true }; } catch (e) { return { panel, ok: false, err: String(e) }; } }, panel);
    await sleep(300);
    out.ui.push(r);
    await G(() => window.__eternum.closePanel(true));
  }

  // ── C. a busy village over several days: raids, weather, outposts, cargo
  out.sim = await G(() => {
    const g = window.__eternum; const T = g.terrain;
    if (g.boats.onBoard) { g.boats.onBoard = false; g.player.mounted = false; }
    let c = null;
    for (let x = -60; x <= 60 && !c; x += 4) for (let z = 220; z < 400; z += 0.5) { const h = T.heightAt(x, z); if (h > 0.3 && h < 1.6 && T.heightAt(x, z - 3.5) > 0 && T.heightAt(x, z + 5.5) < -0.8 && T.heightAt(x, z + 9) < -1.2) { c = { x, z }; break; } }
    g.debug.teleport(c.x - 3, c.z - 6); __step(0.3);
    const give = () => { for (const id of ['wood', 'stone', 'fiber', 'iron_ingot', 'plank', 'copper_ingot', 'stone_brick', 'bread', 'wheat', 'cooked_meat']) g.debug.give(id, 99); };
    give();
    g.building.placeAt(__def('dock'), c.x, T.heightAt(c.x, c.z), c.z, 0);
    const hx = c.x, hz = c.z - 34;
    g.building.placeAt(__def('town_hall'), hx, T.heightAt(hx, hz), hz, 0, true); __step(3.5);
    give();
    let beds = 0;
    for (let k = 0; k < 10; k++) for (const dz of [10, 14]) if (g.building.placeAt(__def('bed'), hx - 14 + k * 3, T.heightAt(hx - 14 + k * 3, hz + dz), hz + dz, 0, true)) beds++;
    give();
    for (const [ox, oz] of [[10, 0], [-10, 0], [0, -11], [10, -10], [-10, -10]]) if (g.building.placeAt(__def('warehouse'), hx + ox, T.heightAt(hx + ox, hz + oz), hz + oz, 0, true)) break;
    for (let k = 0; k < 4; k++) g.building.placeAt(__def('farm_plot'), hx + 14 + (k % 2) * 2, T.heightAt(hx + 14, hz - 4 + Math.floor(k / 2) * 2), hz - 4 + Math.floor(k / 2) * 2, 0, true);
    g.building.placeAt(__def('lumber_camp'), hx - 16, T.heightAt(hx - 16, hz - 6), hz - 6, 0, true);
    g.state.settlement.tier = 2; g.refreshUnlocks(true);
    g.settlement.depositFood();
    __step(1); for (let k = 0; k < 8; k++) g.settlement.forceArrival(); __step(1);
    g.settlement.autoAssign();
    // an outpost on the ember isle with two settlers
    give();
    g.debug.teleport(75, 765); __step(0.5);
    const L = g.landmarks.interactables.find((i) => i.id === 'lore_ember_landing');
    let op = null; for (const [ox, oz] of [[8, 6], [12, 0], [0, 12], [-10, 8]]) { op = g.building.placeAt(__def('outpost_hall'), L.pos.x + ox, T.heightAt(L.pos.x + ox, L.pos.z + oz), L.pos.z + oz, 0, true); if (op) break; }
    __step(0.3);
    // free two villagers for the outpost
    let freed = 0; for (const v of g.state.settlement.villagers) { if (freed >= 2) break; g.settlement.assignJob(v.id, null); freed++; }
    g.outposts.dispatch('ember'); g.outposts.dispatch('ember');
    g.debug.teleport(hx + 4, hz + 4); __step(0.5);
    g.player.iframes = 0;
    const pop0 = g.state.settlement.villagers.length;
    const day0 = g.env.day;
    const kids0 = g.scene.children.length;
    const weatherSeen = new Set();
    let raids = 0, maxMs = 0, steps = 0;
    const deaths0 = g.state.counters['death'] || 0;
    // three days and nights, the player standing by the town hall (invulnerable, so the village has to cope)
    g.player.iframes = 1e9;
    g.debug.raid();
    for (let h = 0; h < 72; h++) {
      const t0 = performance.now();
      __step(10, 1 / 20); // ~ one in-game hour per 30 s of day; 10 s here, checked often
      maxMs = Math.max(maxMs, (performance.now() - t0) / 200);
      steps++;
      if (g.defense.active) raids++;
      weatherSeen.add(['home', 'ember', 'frost', 'coral'].map((k) => g.weather.islands[k].kind).join(','));
      __check(`sim hour ${h}`);
      if (g.env.day - day0 >= 3) break;
    }
    g.player.iframes = 0;
    const o = g.outposts.state('ember');
    return {
      beds, pop0, pop: g.state.settlement.villagers.length, days: g.env.day - day0, raidsActiveSamples: raids,
      raidCounters: Object.fromEntries(Object.entries(g.state.counters).filter(([k]) => k.startsWith('raid'))), happiness: Math.round(g.settlement.averageHappiness()),
      food: Math.round(g.settlement.foodStock()), outpost: { workers: o.workers.length, produced: o.produced, delivered: o.delivered, deliveries: g.state.counters['cargo:deliveries'] || 0 },
      weatherCombos: weatherSeen.size, kidsDelta: g.scene.children.length - kids0, avgStepMs: +maxMs.toFixed(2), downed: g.state.settlement.villagers.filter((v) => v.down).length,
      log: g.state.settlement.log.slice(-6).map((l) => l.text),
    };
  });

  // ── D. save → load restores the state exactly
  const before = await G(() => { const g = window.__eternum; g.saveGame(true); return JSON.stringify(g.state); });
  await page.reload();
  await page.waitForSelector('text=이어하기', { timeout: 120000 });
  await page.click('text=이어하기');
  await sleep(1200);
  await inject();
  const after = await G(() => JSON.stringify(window.__eternum.state));
  const diff = (a, b, path = '', acc = []) => {
    if (acc.length > 30) return acc;
    if (typeof a !== typeof b) { acc.push(`${path}: ${JSON.stringify(a)?.slice(0, 60)} → ${JSON.stringify(b)?.slice(0, 60)}`); return acc; }
    if (a && typeof a === 'object') { for (const k of new Set([...Object.keys(a), ...Object.keys(b ?? {})])) diff(a[k], b?.[k], `${path}.${k}`, acc); return acc; }
    if (a !== b && !(typeof a === 'number' && Math.abs(a - b) < 1e-6)) acc.push(`${path}: ${JSON.stringify(a)} → ${JSON.stringify(b)}`);
    return acc;
  };
  out.saveDiff = diff(JSON.parse(before), JSON.parse(after)).filter((d) => !d.startsWith('.playTime') && !d.startsWith('.world.time'));

  // ── E. dying in awkward places
  out.deaths = await G(() => {
    const g = window.__eternum; const res = [];
    const die = (label) => { g.player.iframes = 0; g.damagePlayer(99999, g.player.body.pos.clone(), { unblockable: true }); __step(2); const dead = g.player.dead; g.respawn ? g.respawn() : null; __step(1.5); __check(`after death: ${label}`); res.push({ label, dead, onBoard: g.boats.onBoard, mounted: g.player.mounted, inDungeon: g.inDungeon, hp: Math.round(g.state.player.hp), boss: g.enemies.boss && g.enemies.boss.def.id, pos: [Math.round(g.player.body.pos.x), Math.round(g.player.body.pos.z)] }); };
    // at sea on the boat
    g.state.boat = { x: 420, z: 120, yaw: 0 }; g.boats.load(); g.boats.board(); __step(0.5); die('on the boat');
    // in the frozen keep
    g.enterDungeon('frozen_keep'); __step(1); die('in the frozen keep');
    // fighting Red Beard
    g.debug.teleport(645, 446); __step(1); die('fighting Red Beard');
    // fishing / digging when dying
    return res;
  });
  out.bossAfter = await G(() => { const g = window.__eternum; g.debug.teleport(0, 150); __step(3); return { boss: g.enemies.boss && g.enemies.boss.def.id }; });

  // ── E2. an overworld boss left behind goes back to sleep; another can then be called
  out.bossLeave = await G(() => {
    const g = window.__eternum;
    g.debug.teleport(645, 446); __step(1);
    const captain = g.enemies.boss && g.enemies.boss.def.id;
    g.debug.teleport(75, 960); __step(1);
    const after = g.enemies.boss && g.enemies.boss.def.id;
    g.debug.give('charcoal', 6);
    for (let i = 0; i < 3; i++) g.state.counters[`brazier:${i}`] = 1;
    const seal = g.landmarks.interactables.find((x) => x.id === 'crater_seal');
    g.debug.teleport(seal.pos.x + 2, seal.pos.z); __step(0.5);
    g.landmarks.setBrazierLit(0, true); g.landmarks.setBrazierLit(1, true); g.landmarks.setBrazierLit(2, true);
    g.ui.prompt = null; const before = g.enemies.boss; g.enemies.summonTitan(); const titan = g.enemies.boss && g.enemies.boss.def.id;
    g.debug.teleport(0, 150); __step(1);
    return { captain, after, titan, titanGone: !g.enemies.boss, noteSeen: true };
  });
  // ── E3. saved while sailing: back aboard after loading
  await G(() => { const g = window.__eternum; g.state.boat = { x: 420, z: 120, yaw: 0.5 }; g.boats.load(); g.boats.board(); g.input.simulateKey('KeyW', true); __step(3); g.input.simulateKey('KeyW', false); __step(0.5); window.__boatAt = [g.boats.group.position.x, g.boats.group.position.z]; g.saveGame(true); });
  const sailedTo = await G(() => window.__boatAt);
  await page.reload();
  await page.waitForSelector('text=이어하기', { timeout: 120000 });
  await page.click('text=이어하기');
  await sleep(1200);
  await inject();
  out.sailSave = await G((at) => { const g = window.__eternum; return { aboard: g.boats.onBoard, mounted: g.player.mounted, dist: Math.round(Math.hypot(g.boats.group.position.x - at[0], g.boats.group.position.z - at[1])), swimming: g.player.swimming }; }, sailedTo);
  await G(() => { const g = window.__eternum; const B = g.boats; B.abandon(); g.debug.teleport(0, 150); __step(0.5); });

  // ── F. a full bag when loot arrives
  out.fullBag = await G(() => {
    const g = window.__eternum; const inv = g.state.player.inventory;
    for (let i = 0; i < inv.length; i++) inv[i] = { id: 'stone', qty: 99 };
    const p0 = g.pickups.list.length;
    g.giveItem('pearl', 3, 'loot');
    const dropped = g.pickups.list.length - p0;
    // a treasure dug with a full bag
    g.state.treasure = { active: 'tr_home', dug: [] }; g.treasure.refresh();
    inv[0] = { id: 'shovel', qty: 1 };
    g.debug.teleport(-150, 260); __step(0.5);
    const pr = g.treasure.promptAt(g.player.body.pos); if (pr) pr.run(); __step(3);
    const after = g.pickups.list.length - p0;
    for (let i = 0; i < inv.length; i++) inv[i] = null;
    return { dropped, afterTreasure: after, dug: g.state.treasure.dug.length };
  });

  out.problems = await G(() => window.__problems);
  out.logs = logs.slice(0, 20);
  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})();
