/**
 * Audit, part four: input fuzzing. Random keys, clicks and wheel turns in every state (on foot, menus, build mode,
 * boat, dungeon, near the village and the pirate cove) — nothing may throw and the state must stay sane.
 * Usage: npm run dev (another terminal), then node tests/audit4.cjs [url] [seconds-per-state]
 */
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:5173';
const PER = Number(process.argv[3] || 25);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const logs = [];
  page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('GL Driver Message')) logs.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}\n${(e.stack || '').split('\n').slice(0, 4).join('\n')}`));
  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('text=새 게임', { timeout: 120000 });
  await page.evaluate(() => window.__eternum.setSetting('quality', 'low'));
  await page.click('text=새 게임');
  await page.click('text=여기서 시작');
  await sleep(1500);
  await page.evaluate(() => {
    const g = window.__eternum; g.input.lockFailures = 2; g.state.player.level = 20; g.refreshUnlocks(true);
    for (const id of ['wood', 'stone', 'fiber', 'iron_ingot', 'stone_brick', 'plank', 'health_potion', 'cooked_meat', 'cannonball', 'charcoal', 'map_fragment']) g.debug.give(id, 60);
    g.debug.give('iron_sword', 1); g.debug.give('shovel', 1); g.debug.give('treasure_map', 1); g.debug.give('ship_cannon', 1); g.consumeItem('ship_cannon');
    for (const s of ['c_fury', 'a_fireball', 's_runner']) { if (g.state.player.skills) g.state.player.skills[s] = 1; }
    window.__sane = () => {
      const p = g.state.player; const pos = g.player.body.pos; const P = [];
      if (![pos.x, pos.y, pos.z, p.hp, p.stamina].every(Number.isFinite)) P.push('NaN in player');
      if (p.hp > g.stats.maxHp + 0.01) P.push(`hp ${p.hp} > max`);
      if (g.boats.onBoard && !g.player.mounted) P.push('on board but not mounted');
      if (!g.boats.onBoard && g.player.mounted) P.push('mounted without a boat');
      for (const s of p.inventory) if (s && !(s.qty > 0)) P.push(`slot ${s.id} qty ${s.qty}`);
      return P;
    };
  });
  const states = [
    ['on foot at camp', () => { const g = window.__eternum; g.debug.teleport(0, 150); }],
    ['by the pirate cove', () => { const g = window.__eternum; g.player.iframes = 1e9; g.debug.teleport(645, 425); }],
    ['in build mode', () => { const g = window.__eternum; g.debug.teleport(20, 170); g.building.setActive(true); }],
    ['on the boat', () => { const g = window.__eternum; g.state.boat = { x: 420, z: 120, yaw: 0 }; g.boats.load(); g.boats.board(); }],
    ['in the lava cave', () => { const g = window.__eternum; if (g.boats.onBoard) g.boats.abandon(); g.debug.teleport(0, 150); g.enterDungeon('lava_cave'); }],
    ['in the menus', () => { const g = window.__eternum; if (g.inDungeon) g.exitDungeon(); g.openMenu('inventory'); }],
  ];
  const out = [];
  for (const [name, setup] of states) {
    await page.evaluate(setup);
    const r = await page.evaluate(([name, n]) => {
      const g = window.__eternum; const I = g.input;
      const keys = ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'Space', 'ShiftLeft', 'KeyQ', 'KeyF', 'KeyE', 'KeyR', 'KeyT', 'KeyG', 'KeyV', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Tab', 'Escape', 'KeyB', 'KeyK', 'KeyC', 'KeyJ', 'KeyM', 'KeyH', 'KeyL', 'KeyX', 'KeyZ', 'KeyP', 'PageUp', 'PageDown', 'ArrowLeft', 'ArrowRight', 'KeyI'];
      const rare = new Set(['Escape', 'Tab', 'KeyB', 'KeyK', 'KeyC', 'KeyJ', 'KeyM', 'KeyH', 'KeyL', 'KeyP', 'KeyI']);
      let seed = name.length * 7919;
      const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
      const held = new Set();
      const problems = [];
      const errors = [];
      let panels = 0;
      for (let i = 0; i < n; i++) {
        const r = rnd();
        try {
          if (r < 0.55) {
            const k = keys[Math.floor(rnd() * keys.length)];
            if (rare.has(k) && rnd() < 0.97) continue;
            if (g.ui.panel && rnd() < 0.3) { I.simulateKey('Escape', true); g.update(1 / 30); I.endFrame(); I.simulateKey('Escape', false); }
            if (held.has(k)) { I.simulateKey(k, false); held.delete(k); } else { I.simulateKey(k, true); held.add(k); }
          } else if (r < 0.75) {
            const b = rnd() < 0.75 ? 0 : 2;
            I.simulateMouse(b, true); g.update(1 / 30); I.endFrame(); I.simulateMouse(b, false);
          } else if (r < 0.8) {
            if (I.simulateWheel) I.simulateWheel(rnd() < 0.5 ? 1 : -1); else I.wheel = rnd() < 0.5 ? 1 : -1;
          } else if (r < 0.83) {
            for (const k of held) I.simulateKey(k, false);
            held.clear();
          }
          const frames = 1 + Math.floor(rnd() * 4);
          for (let f = 0; f < frames; f++) { g.update(1 / 30); I.endFrame(); }
          if (g.ui.panel) { panels++; window.__ph = window.__ph || {}; const k = g.ui.panel + (g.ui.panel === 'menu' ? ':' + g.ui.menuTab : ''); window.__ph[k] = (window.__ph[k] || 0) + 1; }
          if (i % 50 === 0) { const P = window.__sane(); if (P.length) problems.push(`${i}: ${P.join('; ')}`); }
          if (g.ui.panel === 'death') g.respawn(); // what the death screen's button does
        } catch (e) { errors.push(`${i}: ${e.message} ${String(e.stack).split('\n')[1] || ''}`); if (errors.length > 5) break; }
      }
      for (const k of held) I.simulateKey(k, false);
      const ph = window.__ph; window.__ph = {};
      return { name, ph, actions: n, panelsFrac: +(panels / n).toFixed(2), problems: problems.slice(0, 6), errors };
    }, [name, PER * 120]);
    out.push(r);
    await page.evaluate(() => { const g = window.__eternum; g.closePanel(true); if (g.building.active) g.building.setActive(false); g.player.iframes = 0; g.debug.heal(); });
  }
  console.log(JSON.stringify({ out, logs: logs.slice(0, 15) }, null, 1));
  await browser.close();
})();
