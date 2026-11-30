import { MAP_REGION } from '../game/config';
import { LOCATIONS } from '../game/data/locations';
import { EXPLORE_RES } from '../game/systems/Discovery';
import type { Game } from '../game/Game';
import { ISLAND_NAME, type WeatherIsland } from '../game/world/Weather';

let fogCanvas: HTMLCanvasElement | null = null;
let fogData: ImageData | null = null;

function updateFog(game: Game): HTMLCanvasElement {
  if (!fogCanvas) {
    fogCanvas = document.createElement('canvas');
    fogCanvas.width = fogCanvas.height = EXPLORE_RES;
    fogData = fogCanvas.getContext('2d')!.createImageData(EXPLORE_RES, EXPLORE_RES);
  }
  const ex = game.discovery.explored;
  const d = fogData!.data;
  for (let i = 0; i < ex.length; i++) {
    d[i * 4] = 18;
    d[i * 4 + 1] = 17;
    d[i * 4 + 2] = 14;
    d[i * 4 + 3] = ex[i] ? 0 : 235;
  }
  fogCanvas.getContext('2d')!.putImageData(fogData!, 0, 0);
  return fogCanvas;
}

export interface MapDrawOpts {
  fog: boolean;
  labels: boolean;
  enemies: boolean;
  scale: number; // UI scale for markers
}

/** Draws the world map centred on (cx, cz) showing `span` metres across the canvas width. */
export function drawWorldMap(ctx: CanvasRenderingContext2D, game: Game, cx: number, cz: number, span: number, W: number, H: number, opts: MapDrawOpts) {
  if (game.inDungeon) {
    drawDungeonMap(ctx, game, cx, cz, span, W, H, opts.scale);
    return;
  }
  const img = game.mapImage;
  ctx.fillStyle = '#16150f';
  ctx.fillRect(0, 0, W, H);
  if (!img) return;
  const M = MAP_REGION;
  const x0 = M.cx - M.size / 2;
  const z0 = M.cz - M.size / 2;
  const pxPerM = img.width / M.size;
  const spanZ = span * (H / W);
  const sx = (cx - x0) * pxPerM - (span * pxPerM) / 2;
  const sy = (cz - z0) * pxPerM - (spanZ * pxPerM) / 2;
  ctx.imageSmoothingEnabled = true;
  ctx.drawImage(img, sx, sy, span * pxPerM, spanZ * pxPerM, 0, 0, W, H);
  if (opts.fog) {
    const fog = updateFog(game);
    const f = EXPLORE_RES / M.size;
    ctx.drawImage(fog, (cx - x0) * f - (span * f) / 2, (cz - z0) * f - (spanZ * f) / 2, span * f, spanZ * f, 0, 0, W, H);
  }
  const toX = (x: number) => ((x - cx) / span) * W + W / 2;
  const toY = (z: number) => ((z - cz) / spanZ) * H + H / 2;
  const s = opts.scale;
  const st = game.state;
  const t = performance.now() / 1000;

  // Buildings
  ctx.fillStyle = 'rgba(255,240,210,0.85)';
  for (const p of game.building.pieces.values()) {
    if (p.def.snap !== 'cell' && p.def.snap !== 'free') continue;
    const x = toX(p.state.x);
    const y = toY(p.state.z);
    if (x < -5 || y < -5 || x > W + 5 || y > H + 5) continue;
    const r = Math.max(1.5, (2 / span) * W * 0.5);
    ctx.fillRect(x - r, y - r, r * 2, r * 2);
  }

  // Locations
  ctx.font = `${Math.round(11 * s)}px "Noto Sans KR", sans-serif`;
  ctx.textAlign = 'center';
  // labels that would overlap one already drawn are skipped (crowded small islands on the sea chart)
  const placed: [number, number, number, number][] = [];
  const free = (x0: number, y0: number, x1: number, y1: number) => {
    for (const b of placed) if (x0 < b[2] && x1 > b[0] && y0 < b[3] && y1 > b[1]) return false;
    placed.push([x0, y0, x1, y1]);
    return true;
  };
  for (const loc of LOCATIONS) {
    const discovered = st.discovered.includes(loc.id);
    const revealed = st.revealed.includes(loc.id);
    if (!discovered && !revealed) continue;
    const x = toX(loc.x);
    const y = toY(loc.z);
    if (x < -20 || y < -20 || x > W + 20 || y > H + 20) continue;
    const r = 5 * s;
    ctx.save();
    ctx.translate(x, y);
    if (discovered) {
      ctx.rotate(Math.PI / 4);
      ctx.fillStyle = loc.kind === 'shrine' ? '#5fe0d8' : '#e9c46a';
      ctx.strokeStyle = '#1a140a';
      ctx.lineWidth = 1.5;
      ctx.fillRect(-r, -r, r * 2, r * 2);
      ctx.strokeRect(-r, -r, r * 2, r * 2);
    } else {
      ctx.fillStyle = `rgba(233,196,106,${0.5 + Math.sin(t * 4) * 0.3})`;
      ctx.beginPath();
      ctx.arc(0, 0, r * 1.3, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = '#1a140a';
      ctx.fillText('?', 0, 4 * s);
    }
    ctx.restore();
    const text = discovered ? loc.name : '???';
    const tw = ctx.measureText(text).width / 2 + 2;
    const ty = y - r - 5;
    if (opts.labels && free(x - tw, ty - 12 * s, x + tw, ty + 2)) {
      ctx.fillStyle = 'rgba(0,0,0,0.6)';
      ctx.fillText(text, x + 1, ty + 1);
      ctx.fillStyle = '#f1e6c8';
      ctx.fillText(text, x, ty);
    }
  }

  // Spawn point
  const sp = st.player.spawn;
  if (sp) {
    const x = toX(sp.x);
    const y = toY(sp.z);
    ctx.fillStyle = '#7fd4ff';
    ctx.beginPath();
    ctx.moveTo(x, y - 6 * s);
    ctx.lineTo(x + 5 * s, y);
    ctx.lineTo(x + 3.5 * s, y);
    ctx.lineTo(x + 3.5 * s, y + 4 * s);
    ctx.lineTo(x - 3.5 * s, y + 4 * s);
    ctx.lineTo(x - 3.5 * s, y);
    ctx.lineTo(x - 5 * s, y);
    ctx.closePath();
    ctx.fill();
  }

  // Settlement: town hall marker and villagers
  const hall = game.settlement?.hall();
  if (hall) {
    const x = toX(hall.state.x);
    const y = toY(hall.state.z);
    ctx.strokeStyle = 'rgba(127, 211, 106, 0.35)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(x, y, (game.settlement.radius() / span) * W, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = '#7fd36a';
    ctx.strokeStyle = '#1a140a';
    ctx.beginPath();
    ctx.moveTo(x, y - 7 * s);
    ctx.lineTo(x + 6 * s, y);
    ctx.lineTo(x + 6 * s, y + 6 * s);
    ctx.lineTo(x - 6 * s, y + 6 * s);
    ctx.lineTo(x - 6 * s, y);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (opts.labels) {
      ctx.fillStyle = '#d8f5c8';
      ctx.fillText(game.state.settlement.name, x, y - 10 * s);
    }
  }
  ctx.fillStyle = '#9fef8a';
  for (const v of game.state.settlement?.villagers ?? []) {
    const x = toX(v.x);
    const y = toY(v.z);
    if (x < 0 || y < 0 || x > W || y > H) continue;
    ctx.beginPath();
    ctx.arc(x, y, 2.2 * s, 0, Math.PI * 2);
    ctx.fill();
  }

  // your boat and the merchant ship
  const boat = st.boat;
  if (boat) {
    const x = toX(boat.x);
    const y = toY(boat.z);
    if (x > -10 && y > -10 && x < W + 10 && y < H + 10) {
      ctx.fillStyle = '#e8dcc0';
      ctx.strokeStyle = '#1a140a';
      ctx.beginPath();
      ctx.moveTo(x - 5 * s, y + 1 * s);
      ctx.lineTo(x + 5 * s, y + 1 * s);
      ctx.lineTo(x + 3 * s, y + 4 * s);
      ctx.lineTo(x - 3 * s, y + 4 * s);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, y + 1 * s);
      ctx.lineTo(x, y - 6 * s);
      ctx.lineTo(x + 4 * s, y);
      ctx.closePath();
      ctx.fill();
      if (opts.labels) ctx.fillText('내 배', x, y - 9 * s);
    }
  }
  if (game.ship && game.ship.phase !== 'away') {
    const sp = game.ship.group.position;
    const x = toX(sp.x);
    const y = toY(sp.z);
    ctx.fillStyle = '#7fc4ff';
    ctx.beginPath();
    ctx.arc(x, y, 4.5 * s, 0, Math.PI * 2);
    ctx.fill();
    if (opts.labels) ctx.fillText('해풍 상단', x, y - 8 * s);
  }
  // the sea chart (zoomed out): island names and the weather on each island you have seen
  if (opts.labels && span >= 700) {
    ctx.save();
    for (const isl of game.terrain.islands) {
      const id = isl.style as WeatherIsland;
      if (!game.discovery.isExplored(isl.cx, isl.cz) && !LOCATIONS.some((l) => game.terrain.islandId(l.x, l.z) === id && st.discovered.includes(l.id))) continue;
      // one line just above the island, clear of the place names on its shore
      const w = game.weather.infoAt(id);
      const text = `${ISLAND_NAME[id]} · ${w.icon} ${w.name}`;
      ctx.font = `bold ${Math.round(12 * s)}px "Noto Sans KR", sans-serif`;
      const tw = ctx.measureText(text).width;
      // kept inside the canvas
      const x = Math.max(tw / 2 + 6, Math.min(W - tw / 2 - 6, toX(isl.cx)));
      const y = Math.max(16 * s, toY(isl.cz - isl.half) + 2 * s);
      ctx.fillStyle = 'rgba(10, 18, 28, 0.62)';
      ctx.fillRect(x - tw / 2 - 5, y - 12 * s, tw + 10, 16 * s);
      ctx.fillStyle = '#ffe9b8';
      ctx.fillText(text, x, y);
    }
    ctx.restore();
    ctx.font = `${Math.round(11 * s)}px "Noto Sans KR", sans-serif`;
  }
  // outposts and their cargo boats
  for (const isl of game.outposts.active()) {
    const h = game.outposts.hall(isl)!;
    const x = toX(h.state.x);
    const y = toY(h.state.z);
    ctx.fillStyle = '#e9c46a';
    ctx.strokeStyle = '#1a140a';
    ctx.lineWidth = 1.2;
    ctx.fillRect(x - 1, y - 8 * s, 2, 8 * s);
    ctx.beginPath();
    ctx.moveTo(x + 1, y - 8 * s);
    ctx.lineTo(x + 7 * s, y - 6 * s);
    ctx.lineTo(x + 1, y - 4 * s);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    if (opts.labels) ctx.fillText('개척지', x, y - 11 * s);
  }
  for (const cb of game.outposts.cargoBoats()) {
    const x = toX(cb.pos.x);
    const y = toY(cb.pos.z);
    ctx.fillStyle = '#d8c8a0';
    ctx.beginPath();
    ctx.arc(x, y, 3.5 * s, 0, Math.PI * 2);
    ctx.fill();
    if (opts.labels) ctx.fillText('화물선', x, y - 7 * s);
  }
  // the X of the treasure map being followed
  const tr = game.treasure.active;
  if (tr) {
    const x = toX(tr.x);
    const y = toY(tr.z);
    ctx.strokeStyle = '#1a0a08';
    ctx.lineWidth = 5 * s;
    ctx.beginPath();
    ctx.moveTo(x - 5 * s, y - 5 * s);
    ctx.lineTo(x + 5 * s, y + 5 * s);
    ctx.moveTo(x + 5 * s, y - 5 * s);
    ctx.lineTo(x - 5 * s, y + 5 * s);
    ctx.stroke();
    ctx.strokeStyle = '#e8281e';
    ctx.lineWidth = 2.6 * s;
    ctx.stroke();
    if (opts.labels) {
      ctx.fillStyle = '#ffb0a0';
      ctx.fillText('보물', x, y - 9 * s);
    }
  }
  // pirate ships: always within 90 m, everywhere near the coral isle once the lighthouse burns
  const lit = (st.counters['lighthouse:lit'] ?? 0) > 0;
  const me = game.player.body.pos;
  for (const ps of game.pirateShips.ships) {
    if (ps.sinking > 0) continue;
    if (!lit && Math.hypot(ps.x - me.x, ps.z - me.z) > 90) continue;
    const x = toX(ps.x);
    const y = toY(ps.z);
    ctx.fillStyle = '#1a1416';
    ctx.strokeStyle = '#ff5a3a';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.arc(x, y, 5 * s, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    if (opts.labels) {
      ctx.fillStyle = '#ff8a6a';
      ctx.fillText('해적선', x, y - 9 * s);
    }
  }

  // Enemies
  if (opts.enemies) {
    for (const e of game.enemies.list) {
      if (e.state === 'dead') continue;
      const x = toX(e.body.pos.x);
      const y = toY(e.body.pos.z);
      if (x < 0 || y < 0 || x > W || y > H) continue;
      ctx.fillStyle = e.def.boss ? '#ff3a3a' : e.aggro ? '#ff6a4a' : '#d8a040';
      ctx.beginPath();
      ctx.arc(x, y, (e.def.boss ? 5 : 2.6) * s, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillStyle = '#ffe27a';
    for (const p of game.pickups.list) {
      const x = toX(p.pos.x);
      const y = toY(p.pos.z);
      if (x < 0 || y < 0 || x > W || y > H) continue;
      ctx.fillRect(x - 1.5, y - 1.5, 3, 3);
    }
  }

  // Player arrow + view cone
  const pp = game.player.body.pos;
  const px = toX(pp.x);
  const py = toY(pp.z);
  const camYaw = game.cameraRig.yaw;
  ctx.save();
  ctx.translate(px, py);
  const grd = ctx.createRadialGradient(0, 0, 0, 0, 0, 34 * s);
  grd.addColorStop(0, 'rgba(255,240,200,0.35)');
  grd.addColorStop(1, 'rgba(255,240,200,0)');
  ctx.fillStyle = grd;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  const ca = Math.atan2(Math.cos(camYaw), Math.sin(camYaw));
  ctx.arc(0, 0, 34 * s, ca - 0.6, ca + 0.6);
  ctx.closePath();
  ctx.fill();
  ctx.rotate(-game.player.yaw + Math.PI);
  ctx.fillStyle = '#fff6e0';
  ctx.strokeStyle = '#2a1e0a';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(0, -8 * s);
  ctx.lineTo(5.5 * s, 6 * s);
  ctx.lineTo(0, 3 * s);
  ctx.lineTo(-5.5 * s, 6 * s);
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.restore();
}

/** Interior map: the crypt's floor cells, enemies and the player. */
function drawDungeonMap(ctx: CanvasRenderingContext2D, game: Game, cx: number, cz: number, span: number, W: number, H: number, s: number) {
  ctx.fillStyle = '#0b0a0d';
  ctx.fillRect(0, 0, W, H);
  const spanZ = span * (H / W);
  const toX = (x: number) => ((x - cx) / span) * W + W / 2;
  const toY = (z: number) => ((z - cz) / spanZ) * H + H / 2;
  const cell = (2 / span) * W;
  ctx.fillStyle = '#4a4438';
  for (const c of game.dungeon.cells) ctx.fillRect(toX(c.x) - cell / 2 - 0.5, toY(c.z) - cell / 2 - 0.5, cell + 1, cell + 1);
  // gate
  // lava (dimmed once cooled) and the closed gate
  const D = game.dungeon;
  for (const lv of D.def.lava ?? []) {
    const [x0, x1, z0, z1] = lv.rect;
    ctx.fillStyle = lv.kind === 'ice' ? '#5ab8e8' : lv.cooled && D.gateOpen ? '#3a302c' : '#ff5a1a';
    ctx.fillRect(toX(D.origin.x + x0), toY(D.origin.z + z0), ((x1 - x0) / span) * W, ((z1 - z0) / spanZ) * H);
  }
  if (!D.gateOpen) {
    const g = D.def.gate;
    ctx.fillStyle = '#c94a3a';
    ctx.fillRect(toX(D.origin.x + g.at[0] - g.width / 2), toY(D.origin.z + g.at[1]) - 1.5, (g.width / span) * W, 3);
  }
  for (const it of game.dungeon.interactables) {
    if (it.kind === 'chest' && game.state.openedChests.includes(it.id)) continue;
    ctx.fillStyle = it.kind === 'portal' ? '#5fe0f0' : it.kind === 'chest' ? '#ffd27a' : it.kind === 'lever' || it.kind === 'valve' || it.kind === 'brazier' ? (D.pulled.includes(it.symbol ?? it.id) ? '#7fd36a' : '#e9c46a') : '#bfb6a0';
    ctx.beginPath();
    ctx.arc(toX(it.pos.x), toY(it.pos.z), 3 * s, 0, Math.PI * 2);
    ctx.fill();
  }
  for (const e of game.enemies.list) {
    if (e.state === 'dead') continue;
    ctx.fillStyle = e.def.boss ? '#ff3a3a' : '#ff6a4a';
    ctx.beginPath();
    ctx.arc(toX(e.body.pos.x), toY(e.body.pos.z), (e.def.boss ? 5 : 2.6) * s, 0, Math.PI * 2);
    ctx.fill();
  }
  const pp = game.player.body.pos;
  ctx.save();
  ctx.translate(toX(pp.x), toY(pp.z));
  ctx.rotate(-game.player.yaw + Math.PI);
  ctx.fillStyle = '#fff6e0';
  ctx.beginPath();
  ctx.moveTo(0, -7 * s);
  ctx.lineTo(5 * s, 5 * s);
  ctx.lineTo(0, 2.5 * s);
  ctx.lineTo(-5 * s, 5 * s);
  ctx.closePath();
  ctx.fill();
  ctx.restore();
  ctx.fillStyle = 'rgba(241,230,200,0.7)';
  ctx.font = `${Math.round(11 * s)}px "Noto Sans KR", sans-serif`;
  ctx.textAlign = 'left';
  ctx.fillText(`지하 · ${game.dungeon.def.name}`, 8, H - 10);
}
