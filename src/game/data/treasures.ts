import type { Cost } from './recipes';

/** Red Beard's buried treasures. Each treasure map leads to the next one not yet dug up, in this order. */
export interface TreasureDef {
  id: string;
  x: number;
  z: number;
  /** shown when the map is read (the map marks the exact spot with an X) */
  hint: string;
  loot: Cost[];
}

export const TREASURES: TreasureDef[] = [
  { id: 'tr_coral_beach', x: 740, z: 310, hint: '산호 섬 동쪽 해변, 석호 물길의 북쪽', loot: [{ item: 'coin', qty: 80 }, { item: 'pearl', qty: 2 }, { item: 'rum', qty: 2 }] },
  { id: 'tr_coral_grove', x: 720, z: 470, hint: '산호 섬 남동쪽 야자수 숲', loot: [{ item: 'coin', qty: 100 }, { item: 'gunpowder', qty: 6 }, { item: 'cannonball', qty: 10 }] },
  { id: 'tr_ember', x: 20, z: 1150, hint: '잿불 섬 남쪽, 잿빛 평원의 끝자락', loot: [{ item: 'coin', qty: 120 }, { item: 'iron_ingot', qty: 6 }, { item: 'obsidian', qty: 3 }] },
  { id: 'tr_frost', x: -700, z: 840, hint: '서리 섬 남서쪽 툰드라, 얼어붙은 호수의 서쪽', loot: [{ item: 'coin', qty: 120 }, { item: 'silver_ingot', qty: 5 }, { item: 'frost_crystal', qty: 4 }] },
  { id: 'tr_home', x: -150, z: 260, hint: '고향 섬 남서쪽, 바다가 내려다보이는 풀밭', loot: [{ item: 'coin', qty: 150 }, { item: 'pearl', qty: 3 }, { item: 'crystal', qty: 3 }] },
  { id: 'tr_coral_hill', x: 560, z: 460, hint: '산호 섬 남서쪽 해안 밀림 — 붉은 수염의 마지막 보물', loot: [{ item: 'coin', qty: 250 }, { item: 'tide_compass', qty: 1 }, { item: 'pearl', qty: 4 }] },
];

export const TREASURE_BY_ID: Record<string, TreasureDef> = Object.fromEntries(TREASURES.map((t) => [t.id, t]));

/** How long digging takes (seconds), and how close you must stand to the X. */
export const DIG = { time: 2.4, radius: 3 };
