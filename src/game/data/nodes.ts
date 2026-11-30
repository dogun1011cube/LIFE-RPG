/** Harvestable resource node definitions. */
export type NodeTypeId = 'oak' | 'pine' | 'birch' | 'rock' | 'copper' | 'crystal' | 'bush' | 'fiber' | 'charred' | 'iron' | 'obsidian' | 'emberbush' | 'snowpine' | 'silver' | 'frostcrystal' | 'snowberry' | 'palm' | 'banana' | 'coral';

/** Trees fall over when depleted and leave a stump. */
export const TREE_TYPES: NodeTypeId[] = ['oak', 'pine', 'birch', 'charred', 'snowpine', 'palm'];

export interface NodeDrop {
  item: string;
  perHit: [number, number]; // min/max per successful hit
  final?: [number, number]; // bonus on depletion
  chance?: number;
}

export interface NodeDef {
  id: NodeTypeId;
  name: string;
  verb: string; // interaction prompt verb
  tool: 'axe' | 'pickaxe' | 'hand';
  minTier: number; // 0 = bare hands allowed
  hp: number;
  drops: NodeDrop[];
  respawn: number; // seconds of play time
  collider: number; // collision radius (scaled)
  xp: number;
}

export const NODES: Record<NodeTypeId, NodeDef> = {
  oak: { id: 'oak', name: '참나무', verb: '베기', tool: 'axe', minTier: 0, hp: 6, drops: [{ item: 'wood', perHit: [1, 1], final: [2, 3] }], respawn: 300, collider: 0.45, xp: 3 },
  pine: { id: 'pine', name: '소나무', verb: '베기', tool: 'axe', minTier: 0, hp: 7, drops: [{ item: 'wood', perHit: [1, 1], final: [2, 4] }], respawn: 300, collider: 0.4, xp: 3 },
  birch: { id: 'birch', name: '자작나무', verb: '베기', tool: 'axe', minTier: 0, hp: 5, drops: [{ item: 'wood', perHit: [1, 1], final: [1, 2] }, { item: 'fiber', perHit: [0, 0], final: [1, 2] }], respawn: 300, collider: 0.35, xp: 3 },
  rock: { id: 'rock', name: '바위', verb: '캐기', tool: 'pickaxe', minTier: 0, hp: 6, drops: [{ item: 'stone', perHit: [1, 1], final: [2, 3] }], respawn: 360, collider: 0.95, xp: 3 },
  copper: { id: 'copper', name: '구리 광맥', verb: '채광', tool: 'pickaxe', minTier: 1, hp: 8, drops: [{ item: 'copper_ore', perHit: [1, 1], final: [1, 2] }, { item: 'stone', perHit: [0, 1] }], respawn: 480, collider: 0.95, xp: 6 },
  crystal: { id: 'crystal', name: '공명 수정 광맥', verb: '채광', tool: 'pickaxe', minTier: 2, hp: 10, drops: [{ item: 'crystal', perHit: [0, 1], final: [1, 1] }], respawn: 900, collider: 0.7, xp: 12 },
  bush: { id: 'bush', name: '산딸기 덤불', verb: '따기', tool: 'hand', minTier: 0, hp: 1, drops: [{ item: 'berry', perHit: [2, 4] }], respawn: 180, collider: 0, xp: 1 },
  fiber: { id: 'fiber', name: '억센 풀', verb: '뜯기', tool: 'hand', minTier: 0, hp: 1, drops: [{ item: 'fiber', perHit: [2, 3] }], respawn: 150, collider: 0, xp: 1 },
  // ── 잿불 섬
  charred: { id: 'charred', name: '그을린 나무', verb: '베기', tool: 'axe', minTier: 0, hp: 5, drops: [{ item: 'wood', perHit: [1, 1], final: [1, 2] }, { item: 'charcoal', perHit: [0, 1], final: [1, 2] }], respawn: 360, collider: 0.35, xp: 4 },
  iron: { id: 'iron', name: '철광맥', verb: '채광', tool: 'pickaxe', minTier: 2, hp: 11, drops: [{ item: 'iron_ore', perHit: [1, 1], final: [1, 2] }, { item: 'stone', perHit: [0, 1] }], respawn: 600, collider: 0.95, xp: 10 },
  obsidian: { id: 'obsidian', name: '흑요석', verb: '채광', tool: 'pickaxe', minTier: 3, hp: 13, drops: [{ item: 'obsidian', perHit: [0, 1], final: [1, 2] }], respawn: 900, collider: 0.8, xp: 16 },
  // ── 서리 섬
  snowpine: { id: 'snowpine', name: '눈 덮인 소나무', verb: '베기', tool: 'axe', minTier: 0, hp: 8, drops: [{ item: 'wood', perHit: [1, 1], final: [2, 4] }], respawn: 360, collider: 0.4, xp: 4 },
  silver: { id: 'silver', name: '은광맥', verb: '채광', tool: 'pickaxe', minTier: 3, hp: 13, drops: [{ item: 'silver_ore', perHit: [1, 1], final: [1, 2] }, { item: 'stone', perHit: [0, 1] }], respawn: 720, collider: 0.95, xp: 14 },
  frostcrystal: { id: 'frostcrystal', name: '서리 수정', verb: '채광', tool: 'pickaxe', minTier: 2, hp: 10, drops: [{ item: 'frost_crystal', perHit: [0, 1], final: [1, 2] }], respawn: 900, collider: 0.7, xp: 14 },
  snowberry: { id: 'snowberry', name: '눈딸기 덤불', verb: '따기', tool: 'hand', minTier: 0, hp: 1, drops: [{ item: 'snowberry', perHit: [2, 3] }], respawn: 240, collider: 0, xp: 2 },
  // ── 산호 섬
  palm: { id: 'palm', name: '야자수', verb: '베기', tool: 'axe', minTier: 0, hp: 6, drops: [{ item: 'wood', perHit: [1, 1], final: [1, 3] }, { item: 'coconut', perHit: [0, 0], final: [1, 2] }], respawn: 360, collider: 0.32, xp: 4 },
  banana: { id: 'banana', name: '바나나 나무', verb: '따기', tool: 'hand', minTier: 0, hp: 1, drops: [{ item: 'banana', perHit: [2, 3] }], respawn: 240, collider: 0, xp: 2 },
  coral: { id: 'coral', name: '산호초', verb: '떼어 내기', tool: 'pickaxe', minTier: 1, hp: 6, drops: [{ item: 'coral', perHit: [0, 1], final: [1, 2] }, { item: 'pearl', perHit: [0, 0], final: [1, 1], chance: 0.3 }], respawn: 600, collider: 0, xp: 8 },
  emberbush: { id: 'emberbush', name: '불씨 덤불', verb: '따기', tool: 'hand', minTier: 0, hp: 1, drops: [{ item: 'ember_fruit', perHit: [1, 2] }], respawn: 240, collider: 0, xp: 2 },
};
