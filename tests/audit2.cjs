/**
 * Audit, part two: nothing carries over between games or save slots, graphics quality switches at runtime,
 * the save stays small, the weather underground is the island's, opened dungeon chests stay opened.
 * Prints every problem it finds. Usage: npm run dev (another terminal), then node tests/audit2.cjs [url]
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
  await page.evaluate(() => {
    window.__step = (sec, dt = 1 / 30) => { const g = window.__eternum; const n = Math.round(sec / dt); for (let i = 0; i < n; i++) { g.update(dt); g.input.endFrame(); } };
    window.__def = (id) => { const g = window.__eternum; if (!g.state.knownBuildables.includes(id)) g.state.knownBuildables.push(id); return g.building.available().find((b) => b.id === id); };
    window.__lm = (id) => window.__eternum.landmarks.interactables.find((i) => i.id === id);
    // what the world looks like: things a previous game could leave behind
    window.__world = () => {
      const g = window.__eternum;
      const chestGlow = g.landmarks.interactables.filter((i) => i.kind === 'chest' && i.object).map((i) => { let v = false; i.object.traverse((o) => { if (o.isSprite && o.visible) v = true; }); return v; });
      return {
        kids: g.scene.children.length, lamp: g.landmarks.lampLit, treasureMarker: g.treasure.marker.visible, outpostVisuals: g.outposts.visuals.size,
        boat: g.boats.group.visible, cannon: g.boats.cannon.visible, ships: g.pirateShips.ships.length, crates: g.pirateShips.crates.length,
        pieces: g.building.pieces.size, enemies: g.enemies.list.length, villagers: g.villagers.agents ? g.villagers.agents.size : -1,
        closedChests: chestGlow.filter(Boolean).length, chests: chestGlow.length, boss: !!g.enemies.boss,
      };
    };
  });
  const G = (fn, arg) => page.evaluate(fn, arg);
  const out = { problems: [] };
  const fresh = await G(() => __world());
  out.fresh = fresh;

  // ── 1. a rich game in slot 1
  out.rich = await G(() => {
    const g = window.__eternum; const T = g.terrain; g.input.lockFailures = 2;
    g.state.player.level = 20; g.refreshUnlocks(true);
    for (const id of ['wood', 'stone', 'fiber', 'iron_ingot']) g.debug.give(id, 99);
    // open some chests, light the lighthouse, follow a treasure map, mount a cannon, launch the boat
    for (const id of ['chest_old_watchtower', 'chest_hunter_hut', 'chest_pirate_cove']) { const c = __lm(id); if (c) { g.state.counters['kill:pirate_captain'] = 1; g.debug.teleport(c.pos.x + 1, c.pos.z); __step(0.2); g.landmarkInteract(c); } }
    g.debug.give('charcoal', 3); g.debug.teleport(706, 274); __step(0.3); g.landmarkInteract(__lm('lighthouse_lamp'));
    g.state.treasure = { active: 'tr_home', dug: [] }; g.treasure.refresh();
    g.debug.give('ship_cannon', 1); g.consumeItem('ship_cannon');
    g.state.boat = { x: 420, z: 120, yaw: 0 }; g.boats.load();
    // a town hall and an outpost with a settler
    let c = null;
    for (let x = -60; x <= 60 && !c; x += 4) for (let z = 220; z < 400; z += 0.5) { const h = T.heightAt(x, z); if (h > 0.3 && h < 1.6 && T.heightAt(x, z - 3.5) > 0 && T.heightAt(x, z + 5.5) < -0.8 && T.heightAt(x, z + 9) < -1.2) { c = { x, z }; break; } }
    const hx = c.x, hz = c.z - 34;
    g.debug.teleport(hx, hz + 6); __step(0.3);
    g.building.placeAt(__def('town_hall'), hx, T.heightAt(hx, hz), hz, 0, true); __step(3.5);
    for (const id of ['wood', 'stone', 'fiber']) g.debug.give(id, 99);
    for (let k = 0; k < 3; k++) g.building.placeAt(__def('bed'), hx - 6 + k * 3, T.heightAt(hx - 6 + k * 3, hz + 10), hz + 10, 0, true);
    g.state.settlement.tier = 2; g.refreshUnlocks(true); __step(1); g.settlement.forceArrival(); g.settlement.forceArrival(); __step(1);
    for (const id of ['wood', 'stone', 'iron_ingot']) g.debug.give(id, 99);
    g.debug.teleport(540, 400); __step(0.3);
    for (const [ox, oz] of [[0, 0], [6, 8], [-4, 10], [10, -6]]) if (g.building.placeAt(__def('outpost_hall'), 540 + ox, T.heightAt(540 + ox, 400 + oz), 400 + oz, 0, true)) break;
    __step(0.3); g.outposts.dispatch('coral');
    // a dungeon chest opened
    g.enterDungeon('crypt'); __step(0.5);
    const D = g.dungeon; const ch = D.interactables.find((i) => i.id === 'dchest_hidden');
    g.state.openedChests.push(ch.id); D.setChestOpen(ch.id, true);
    g.exitDungeon(); __step(0.5);
    // a pirate ship at sea
    g.pirateShips.spawnNear(420, 120, 60);
    g.debug.teleport(0, 150); __step(0.5);
    g.saveGame(true);
    return __world();
  });

  // ── 2. a new game in slot 2: nothing may carry over
  out.newGame = await G(() => { const g = window.__eternum; g.newGame(1); __step(1); return __world(); });
  const expect = (label, w, keys) => { for (const k of keys) if (JSON.stringify(w[k]) !== JSON.stringify(fresh[k])) out.problems.push(`${label}: ${k} = ${JSON.stringify(w[k])} (fresh game: ${JSON.stringify(fresh[k])})`); };
  expect('new game after a rich one', out.newGame, ['lamp', 'treasureMarker', 'outpostVisuals', 'boat', 'cannon', 'ships', 'crates', 'pieces', 'villagers', 'closedChests', 'boss']);
  // ── 3. back to slot 1: everything comes back
  out.reload1 = await G(() => { const g = window.__eternum; g.loadGame(0); __step(1); return __world(); });
  for (const [k, v] of Object.entries({ lamp: true, treasureMarker: true, outpostVisuals: 1, boat: true, cannon: true, closedChests: out.fresh.closedChests - 3 })) if (JSON.stringify(out.reload1[k]) !== JSON.stringify(v)) out.problems.push(`load slot 1 again: ${k} = ${JSON.stringify(out.reload1[k])}, expected ${JSON.stringify(v)}`);
  // ── 4. the opened dungeon chest stays opened; the weather underground is the island's
  out.dungeon = await G(() => {
    const g = window.__eternum; const W = g.weather;
    W.set('clear', 1e9); W.set('storm', 1e9, 'frost'); W.set('rain', 1e9, 'coral');
    g.enterDungeon('crypt'); __step(0.5);
    const D = g.dungeon; const lid = D.chestObjects.get('dchest_hidden').children[3].rotation.x;
    const other = [...D.chestObjects.entries()].filter(([id]) => id !== 'dchest_hidden').map(([, c]) => c.children[3].rotation.x);
    const crypt = W.info().name;
    g.exitDungeon(); __step(0.3);
    g.enterDungeon('frozen_keep'); __step(0.5);
    const keep = W.info().name;
    g.exitDungeon(); __step(0.3);
    return { lid, other, crypt, keep };
  });
  if (!(out.dungeon.lid < -0.5)) out.problems.push(`opened dungeon chest looks closed (lid ${out.dungeon.lid})`);
  if (out.dungeon.other.some((r) => r !== 0)) out.problems.push('an unopened dungeon chest looks opened');
  if (out.dungeon.crypt !== '맑음') out.problems.push(`weather in the crypt (home isle, clear): ${out.dungeon.crypt}`);
  if (out.dungeon.keep !== '눈보라') out.problems.push(`weather in the frozen keep (frost isle, blizzard): ${out.dungeon.keep}`);
  // ── 5. the save stays small
  out.saveSize = await G(() => { const g = window.__eternum; g.saveGame(true); let max = 0; for (let i = 0; i < localStorage.length; i++) max = Math.max(max, (localStorage.getItem(localStorage.key(i)) || '').length); return { bytes: max, total: JSON.stringify(localStorage).length }; });
  if (out.saveSize.bytes > 400000) out.problems.push(`save is large: ${out.saveSize.bytes} bytes`);
  // ── 6. graphics quality at runtime
  out.quality = [];
  for (const q of ['medium', 'high', 'low']) {
    await G((q) => { const g = window.__eternum; g.setSetting('quality', q); __step(0.5); }, q);
    await sleep(900);
    out.quality.push(await G((q) => { const g = window.__eternum; const i = g.renderer.info; return { q, calls: i.render.calls, tris: i.render.triangles, geo: i.memory.geometries, tex: i.memory.textures, shadow: g.renderer.shadowMap.enabled }; }, q));
  }
  out.logs = logs.slice(0, 20);
  console.log(JSON.stringify(out, null, 1));
  await browser.close();
})();
