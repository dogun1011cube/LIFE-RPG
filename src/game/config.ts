// Global tuning constants. Gameplay data (items, enemies, recipes...) lives in ./data.

export const WORLD = {
  size: 800, // world spans [-400, 400] on X and Z
  res: 320, // terrain grid resolution (cells per side)
  waterLevel: 0,
  defaultSeed: 20251125,
};

export const SPAWN = { x: 0, z: 150 };

/** The second island (PHASE 6): a volcanic isle across the southern sea. */
export const EMBER_ISLE = { cx: 60, cz: 980, size: 480, res: 192 };

/** The third island: a frozen isle across the western sea. */
export const FROST_ISLE = { cx: -650, cz: 750, size: 400, res: 160 };

/** The fourth island: a tropical coral isle across the eastern sea, home of the pirates. */
export const CORAL_ISLE = { cx: 640, cz: 370, size: 380, res: 152 };

/**
 * Square area covered by the world map, fog of war and water depth: every island and the sea between.
 * Chosen so the old 128x128 fog-of-war cells (6.25 m) line up exactly with the new grid.
 */
export const MAP_REGION = { cx: 0, cz: 425, size: 1700 };

export const BUILD = {
  grid: 2, // building grid cell size (m)
  level: 2.5, // wall height (m)
  floorT: 0.2,
  wallT: 0.2,
  reach: 14, // max placement distance from camera
};

export const PLAYER = {
  radius: 0.35,
  height: 1.8,
  walkSpeed: 4.8,
  runSpeed: 8.0,
  swimSpeed: 2.6,
  jumpVel: 7.4,
  gravity: 22,
  stepHeight: 0.5,
};

export const DAY = {
  lengthSec: 720, // real seconds for a full 24h cycle (night runs faster, see Environment)
  startTime: 0.3, // 07:12
};

export const SAVE_VERSION = 2;
export const SAVE_SLOTS = 3;
