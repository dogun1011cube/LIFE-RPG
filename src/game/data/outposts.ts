/** Outposts: a second settlement on another island, linked to home by a cargo route. */
export type OutpostIsland = 'ember' | 'frost' | 'coral';

export const OUTPOST_ISLAND_NAME: Record<OutpostIsland, string> = { ember: '잿불 섬', frost: '서리 섬', coral: '산호 섬' };

/** What each settler produces per day, by island (qty, and a chance for the rare extra). */
export const OUTPOST_PRODUCTION: Record<OutpostIsland, { item: string; qty: number; chance?: number }[]> = {
  ember: [
    { item: 'iron_ore', qty: 3 },
    { item: 'charcoal', qty: 3 },
    { item: 'obsidian', qty: 1, chance: 0.25 },
  ],
  frost: [
    { item: 'silver_ore', qty: 2 },
    { item: 'wolf_pelt', qty: 1 },
    { item: 'trout', qty: 2 },
  ],
  coral: [
    { item: 'coconut', qty: 3 },
    { item: 'coral', qty: 2 },
    { item: 'pearl', qty: 1, chance: 0.35 },
  ],
};

export const OUTPOST = {
  maxWorkers: 3,
  stockCap: 240,
  /** the cargo boat leaves the outpost at this hour and sails home */
  cargoHour: 9,
  cargoSpeed: 9,
  /** pirates may raid the coral route while Red Beard lives (lower once the lighthouse burns) */
  pirateRisk: 0.4,
  pirateRiskLit: 0.15,
};
