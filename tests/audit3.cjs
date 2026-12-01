/**
 * Audit, part three: real keyboard input. Menus open and close with their keys and Esc, Esc pauses and resumes,
 * build mode toggles, keys pressed inside a menu do not move the player or steer the boat.
 * Prints every problem it finds. Usage: npm run dev (another terminal), then node tests/audit3.cjs [url]
 */
const { chromium } = require('playwright');
const URL = process.argv[2] || 'http://localhost:5173';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
  const logs = [];
  page.on('console', (m) => { if ((m.type() === 'error' || m.type() === 'warning') && !m.text().includes('GL Driver Message')) logs.push(`[${m.type()}] ${m.text()}`); });
  page.on('pageerror', (e) => logs.push(`[pageerror] ${e.message}`));
  await page.goto(URL);
  await page.evaluate(() => localStorage.clear());
  await page.reload();
  await page.waitForSelector('text=새 게임', { timeout: 120000 });
  await page.evaluate(() => window.__eternum.setSetting('quality', 'low'));
  await page.click('text=새 게임');
  await page.click('text=여기서 시작');
  await sleep(1500);
  const problems = [];
  const state = () => page.evaluate(() => { const g = window.__eternum; return { panel: g.ui.panel, tab: g.ui.menuTab, build: g.building.active, x: +g.player.body.pos.x.toFixed(2), z: +g.player.body.pos.z.toFixed(2), boatX: +g.boats.group.position.x.toFixed(2), boatZ: +g.boats.group.position.z.toFixed(2), onBoard: g.boats.onBoard }; });
  const press = async (key, wait = 250) => { await page.keyboard.press(key); await sleep(wait); };
  await page.evaluate(() => { const g = window.__eternum; g.input.lockFailures = 2; g.player.iframes = 1e9; g.weather.set('clear', 1e9); g.state.player.level = 10; g.refreshUnlocks(true); });
  // menus by key
  for (const [key, tab] of [['Tab', 'inventory'], ['KeyK', 'skills'], ['KeyC', 'crafting'], ['KeyJ', 'quests'], ['KeyM', 'map']]) {
    await press(key);
    const s = await state();
    if (s.panel !== 'menu' || s.tab !== tab) problems.push(`${key}: expected menu tab ${tab}, got panel=${s.panel} tab=${s.tab}`);
    await press('Escape');
    const s2 = await state();
    if (s2.panel !== null) problems.push(`Esc after ${key}: panel still ${s2.panel}`);
  }
  // same key again closes
  await press('Tab'); await press('Tab');
  if ((await state()).panel !== null) problems.push('Tab twice: inventory did not close');
  // Esc pauses and resumes
  await press('Escape');
  if ((await state()).panel !== 'pause') problems.push(`Esc in play: expected pause, got ${(await state()).panel}`);
  await press('Escape');
  if ((await state()).panel !== null) problems.push('Esc in pause: did not resume');
  // movement keys inside a menu do nothing
  await press('Tab');
  const a = await state();
  await page.keyboard.down('KeyW'); await sleep(700); await page.keyboard.up('KeyW'); await sleep(200);
  const b = await state();
  if (Math.hypot(b.x - a.x, b.z - a.z) > 0.05) problems.push(`W inside the inventory moved the player ${Math.hypot(b.x - a.x, b.z - a.z).toFixed(2)} m`);
  await press('Escape');
  // movement works in play
  // (the software renderer runs only a few frames a second here, and each frame advances at most 0.05 s)
  const c = await state();
  await page.keyboard.down('KeyW'); await sleep(2500); await page.keyboard.up('KeyW'); await sleep(200);
  const d = await state();
  if (Math.hypot(d.x - c.x, d.z - c.z) < 0.3) problems.push('W in play did not move the player');
  // build mode: B toggles, Esc leaves it without pausing
  await press('KeyB');
  if (!(await state()).build) problems.push('B did not enter build mode');
  await press('Escape');
  const e = await state();
  if (e.build) problems.push('Esc did not leave build mode');
  if (e.panel === 'pause') problems.push('Esc in build mode opened the pause menu instead of just leaving build mode');
  if (e.panel) await press('Escape');
  // the boat: menu open → no steering
  await page.evaluate(() => { const g = window.__eternum; g.state.boat = { x: 420, z: 120, yaw: 0 }; g.boats.load(); g.boats.board(); });
  await sleep(300);
  await press('Tab');
  const f = await state();
  await page.keyboard.down('KeyW'); await sleep(900); await page.keyboard.up('KeyW'); await sleep(200);
  const h = await state();
  if (Math.hypot(h.boatX - f.boatX, h.boatZ - f.boatZ) > 0.3) problems.push(`W inside a menu steered the boat ${Math.hypot(h.boatX - f.boatX, h.boatZ - f.boatZ).toFixed(2)} m`);
  await press('Escape');
  const i0 = await state();
  await page.keyboard.down('KeyW'); await sleep(4000); await page.keyboard.up('KeyW'); await sleep(200);
  const i1 = await state();
  if (Math.hypot(i1.boatX - i0.boatX, i1.boatZ - i0.boatZ) < 0.3) problems.push('W on the boat did not sail');
  // E while sailing at open sea: no crash, stays aboard
  await press('KeyE');
  if (!(await state()).onBoard) problems.push('E at open sea left the boat');
  // hotbar keys while sailing
  await page.evaluate(() => { const g = window.__eternum; g.state.player.hp = 50; });
  await press('Digit1', 900);
  // Esc while sailing pauses (and the boat does not keep going while paused)
  await press('Escape');
  const p0 = await state();
  await sleep(1200);
  const p1 = await state();
  if (p0.panel !== 'pause') problems.push(`Esc while sailing: expected pause, got ${p0.panel}`);
  if (Math.hypot(p1.boatX - p0.boatX, p1.boatZ - p0.boatZ) > 0.05) problems.push('the boat kept sailing while paused');
  await press('Escape');
  console.log(JSON.stringify({ problems, logs }, null, 1));
  await browser.close();
})();
