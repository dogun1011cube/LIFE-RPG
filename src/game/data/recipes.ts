export type StationId = 'workbench' | 'campfire' | 'furnace';

export interface Cost {
  item: string;
  qty: number;
}

/** All conditions must be satisfied for a recipe / buildable to be known. */
export type UnlockRule =
  | { type: 'start' }
  | { type: 'item'; item: string } // having ever obtained this item
  | { type: 'level'; level: number }
  | { type: 'quest'; quest: string } // quest completed
  | { type: 'lore'; id: string } // lore tablet read
  | { type: 'settlement'; level: number } // settlement tier reached
  | { type: 'tech'; tech: string }; // technology researched

export interface RecipeDef {
  id: string;
  output: string;
  qty: number;
  inputs: Cost[];
  station: StationId | null;
  category: 'tools' | 'weapons' | 'armor' | 'consumables' | 'materials' | 'special';
  unlock: UnlockRule[];
  xp: number;
}

export const STATION_NAME: Record<StationId, string> = {
  workbench: '작업대',
  campfire: '모닥불',
  furnace: '화로',
};

export const RECIPE_CATEGORY_NAME: Record<RecipeDef['category'], string> = {
  tools: '도구',
  weapons: '무기',
  armor: '방어구',
  consumables: '소모품',
  materials: '재료',
  special: '특수',
};

export const RECIPES: RecipeDef[] = [
  { id: 'r_stone_axe', output: 'stone_axe', qty: 1, inputs: [{ item: 'wood', qty: 3 }, { item: 'stone', qty: 2 }, { item: 'fiber', qty: 2 }], station: null, category: 'tools', unlock: [{ type: 'start' }], xp: 10 },
  { id: 'r_stone_pickaxe', output: 'stone_pickaxe', qty: 1, inputs: [{ item: 'wood', qty: 3 }, { item: 'stone', qty: 3 }, { item: 'fiber', qty: 2 }], station: null, category: 'tools', unlock: [{ type: 'start' }], xp: 10 },
  { id: 'r_healing_salve', output: 'healing_salve', qty: 1, inputs: [{ item: 'berry', qty: 3 }, { item: 'fiber', qty: 2 }], station: null, category: 'consumables', unlock: [{ type: 'item', item: 'berry' }], xp: 4 },
  { id: 'r_stone_sword', output: 'stone_sword', qty: 1, inputs: [{ item: 'wood', qty: 2 }, { item: 'stone', qty: 6 }, { item: 'fiber', qty: 3 }], station: 'workbench', category: 'weapons', unlock: [{ type: 'start' }], xp: 15 },
  { id: 'r_cooked_meat', output: 'cooked_meat', qty: 1, inputs: [{ item: 'raw_meat', qty: 1 }], station: 'campfire', category: 'consumables', unlock: [{ type: 'item', item: 'raw_meat' }], xp: 3 },
  { id: 'r_leather', output: 'leather', qty: 1, inputs: [{ item: 'wolf_pelt', qty: 1 }, { item: 'fiber', qty: 1 }], station: 'workbench', category: 'materials', unlock: [{ type: 'item', item: 'wolf_pelt' }], xp: 4 },
  { id: 'r_leather_armor', output: 'leather_armor', qty: 1, inputs: [{ item: 'leather', qty: 4 }, { item: 'fiber', qty: 6 }], station: 'workbench', category: 'armor', unlock: [{ type: 'item', item: 'leather' }], xp: 25 },
  { id: 'r_copper_ingot', output: 'copper_ingot', qty: 1, inputs: [{ item: 'copper_ore', qty: 2 }, { item: 'wood', qty: 1 }], station: 'furnace', category: 'materials', unlock: [{ type: 'item', item: 'copper_ore' }], xp: 5 },
  { id: 'r_copper_axe', output: 'copper_axe', qty: 1, inputs: [{ item: 'copper_ingot', qty: 3 }, { item: 'wood', qty: 3 }], station: 'workbench', category: 'tools', unlock: [{ type: 'item', item: 'copper_ingot' }], xp: 25 },
  { id: 'r_copper_pickaxe', output: 'copper_pickaxe', qty: 1, inputs: [{ item: 'copper_ingot', qty: 3 }, { item: 'wood', qty: 3 }], station: 'workbench', category: 'tools', unlock: [{ type: 'item', item: 'copper_ingot' }], xp: 25 },
  { id: 'r_copper_sword', output: 'copper_sword', qty: 1, inputs: [{ item: 'copper_ingot', qty: 5 }, { item: 'wood', qty: 2 }, { item: 'leather', qty: 1 }], station: 'workbench', category: 'weapons', unlock: [{ type: 'item', item: 'copper_ingot' }], xp: 35 },
  { id: 'r_copper_armor', output: 'copper_armor', qty: 1, inputs: [{ item: 'copper_ingot', qty: 8 }, { item: 'leather', qty: 3 }], station: 'workbench', category: 'armor', unlock: [{ type: 'item', item: 'copper_ingot' }, { type: 'level', level: 5 }], xp: 50 },
  { id: 'r_health_potion', output: 'health_potion', qty: 1, inputs: [{ item: 'slime_gel', qty: 2 }, { item: 'berry', qty: 3 }], station: 'workbench', category: 'consumables', unlock: [{ type: 'item', item: 'slime_gel' }], xp: 8 },
  { id: 'r_crystal_blade', output: 'crystal_blade', qty: 1, inputs: [{ item: 'crystal', qty: 4 }, { item: 'copper_ingot', qty: 4 }, { item: 'leather', qty: 2 }], station: 'workbench', category: 'weapons', unlock: [{ type: 'item', item: 'crystal' }, { type: 'level', level: 6 }], xp: 80 },
  { id: 'r_bread', output: 'bread', qty: 1, inputs: [{ item: 'wheat', qty: 3 }], station: 'campfire', category: 'consumables', unlock: [{ type: 'item', item: 'wheat' }], xp: 3 },
  { id: 'r_stone_brick', output: 'stone_brick', qty: 2, inputs: [{ item: 'stone', qty: 3 }], station: 'workbench', category: 'materials', unlock: [{ type: 'level', level: 4 }], xp: 2 },
  { id: 'r_plank', output: 'plank', qty: 1, inputs: [{ item: 'wood', qty: 2 }], station: 'workbench', category: 'materials', unlock: [{ type: 'tech', tech: 't_carpentry' }], xp: 2 },
  { id: 'r_tool_kit', output: 'tool_kit', qty: 1, inputs: [{ item: 'copper_ingot', qty: 1 }, { item: 'plank', qty: 2 }], station: 'workbench', category: 'materials', unlock: [{ type: 'tech', tech: 't_toolmaking' }], xp: 8 },
  { id: 'r_boat', output: 'boat', qty: 1, inputs: [{ item: 'plank', qty: 16 }, { item: 'fiber', qty: 20 }, { item: 'leather', qty: 2 }, { item: 'copper_ingot', qty: 2 }], station: 'workbench', category: 'special', unlock: [{ type: 'item', item: 'plank' }], xp: 40 },
  { id: 'r_boat_basic', output: 'boat', qty: 1, inputs: [{ item: 'wood', qty: 40 }, { item: 'fiber', qty: 24 }, { item: 'leather', qty: 2 }, { item: 'copper_ingot', qty: 2 }], station: 'workbench', category: 'special', unlock: [{ type: 'level', level: 6 }, { type: 'item', item: 'copper_ingot' }], xp: 40 },
  { id: 'r_iron_ingot', output: 'iron_ingot', qty: 1, inputs: [{ item: 'iron_ore', qty: 2 }, { item: 'charcoal', qty: 1 }], station: 'furnace', category: 'materials', unlock: [{ type: 'item', item: 'iron_ore' }], xp: 6 },
  { id: 'r_iron_sword', output: 'iron_sword', qty: 1, inputs: [{ item: 'iron_ingot', qty: 5 }, { item: 'leather', qty: 1 }, { item: 'wood', qty: 2 }], station: 'workbench', category: 'weapons', unlock: [{ type: 'item', item: 'iron_ingot' }], xp: 40 },
  { id: 'r_iron_axe', output: 'iron_axe', qty: 1, inputs: [{ item: 'iron_ingot', qty: 3 }, { item: 'wood', qty: 3 }], station: 'workbench', category: 'tools', unlock: [{ type: 'item', item: 'iron_ingot' }], xp: 25 },
  { id: 'r_iron_pickaxe', output: 'iron_pickaxe', qty: 1, inputs: [{ item: 'iron_ingot', qty: 3 }, { item: 'wood', qty: 3 }], station: 'workbench', category: 'tools', unlock: [{ type: 'item', item: 'iron_ingot' }], xp: 25 },
  { id: 'r_iron_armor', output: 'iron_armor', qty: 1, inputs: [{ item: 'iron_ingot', qty: 9 }, { item: 'leather', qty: 3 }], station: 'workbench', category: 'armor', unlock: [{ type: 'item', item: 'iron_ingot' }], xp: 60 },
  { id: 'r_obsidian_blade', output: 'obsidian_blade', qty: 1, inputs: [{ item: 'obsidian', qty: 8 }, { item: 'iron_ingot', qty: 4 }, { item: 'ember_core', qty: 1 }], station: 'workbench', category: 'weapons', unlock: [{ type: 'item', item: 'ember_core' }], xp: 150 },
  { id: 'r_magma_amulet', output: 'magma_amulet', qty: 1, inputs: [{ item: 'ember_core', qty: 1 }, { item: 'obsidian', qty: 4 }, { item: 'iron_ingot', qty: 2 }], station: 'workbench', category: 'armor', unlock: [{ type: 'item', item: 'ember_core' }], xp: 120 },
  { id: 'r_silver_ingot', output: 'silver_ingot', qty: 1, inputs: [{ item: 'silver_ore', qty: 2 }, { item: 'charcoal', qty: 1 }], station: 'furnace', category: 'materials', unlock: [{ type: 'item', item: 'silver_ore' }], xp: 8 },
  { id: 'r_fur_coat', output: 'fur_coat', qty: 1, inputs: [{ item: 'wolf_pelt', qty: 4 }, { item: 'leather', qty: 3 }, { item: 'fiber', qty: 6 }], station: 'workbench', category: 'armor', unlock: [{ type: 'lore', id: 'frost_landing' }], xp: 40 },
  { id: 'r_hot_soup', output: 'hot_soup', qty: 1, inputs: [{ item: 'raw_meat', qty: 1 }, { item: 'snowberry', qty: 2 }, { item: 'berry', qty: 1 }], station: 'campfire', category: 'consumables', unlock: [{ type: 'item', item: 'snowberry' }], xp: 6 },
  { id: 'r_cooked_trout', output: 'cooked_trout', qty: 1, inputs: [{ item: 'trout', qty: 1 }], station: 'campfire', category: 'consumables', unlock: [{ type: 'item', item: 'trout' }], xp: 3 },
  { id: 'r_fishing_rod', output: 'fishing_rod', qty: 1, inputs: [{ item: 'wood', qty: 3 }, { item: 'fiber', qty: 6 }, { item: 'copper_ingot', qty: 1 }], station: 'workbench', category: 'tools', unlock: [{ type: 'lore', id: 'hunter_hut' }], xp: 10 },
  { id: 'r_frost_blade', output: 'frost_blade', qty: 1, inputs: [{ item: 'silver_ingot', qty: 5 }, { item: 'frost_crystal', qty: 4 }, { item: 'leather', qty: 1 }], station: 'workbench', category: 'weapons', unlock: [{ type: 'item', item: 'silver_ingot' }], xp: 120 },
  { id: 'r_glacier_amulet', output: 'glacier_amulet', qty: 1, inputs: [{ item: 'frost_heart', qty: 1 }, { item: 'silver_ingot', qty: 3 }, { item: 'frost_crystal', qty: 3 }], station: 'workbench', category: 'armor', unlock: [{ type: 'item', item: 'frost_heart' }], xp: 120 },
  { id: 'r_bone_charm', output: 'bone_charm', qty: 1, inputs: [{ item: 'bone', qty: 6 }, { item: 'fiber', qty: 4 }, { item: 'slime_gel', qty: 2 }], station: 'workbench', category: 'armor', unlock: [{ type: 'item', item: 'bone' }], xp: 30 },
  { id: 'r_mana_potion', output: 'mana_potion', qty: 1, inputs: [{ item: 'gloom_essence', qty: 1 }, { item: 'slime_gel', qty: 2 }, { item: 'berry', qty: 2 }], station: 'workbench', category: 'consumables', unlock: [{ type: 'item', item: 'gloom_essence' }], xp: 10 },
  { id: 'r_warden_amulet', output: 'warden_amulet', qty: 1, inputs: [{ item: 'warden_core', qty: 1 }, { item: 'copper_ingot', qty: 4 }, { item: 'crystal', qty: 2 }], station: 'workbench', category: 'armor', unlock: [{ type: 'item', item: 'warden_core' }], xp: 120 },
  { id: 'r_skill_tome', output: 'skill_tome', qty: 1, inputs: [{ item: 'ancient_fragment', qty: 1 }, { item: 'gloom_essence', qty: 2 }, { item: 'bone', qty: 4 }], station: 'workbench', category: 'special', unlock: [{ type: 'lore', id: 'crypt_entrance' }], xp: 40 },
  { id: 'r_ancient_sigil', output: 'ancient_sigil', qty: 1, inputs: [{ item: 'crystal', qty: 2 }, { item: 'gloom_essence', qty: 3 }, { item: 'ancient_fragment', qty: 1 }, { item: 'stone', qty: 10 }], station: 'workbench', category: 'special', unlock: [{ type: 'lore', id: 'sunken_shrine' }], xp: 60 },
  // ── 산호 섬 · 해적의 바다
  { id: 'r_treasure_map', output: 'treasure_map', qty: 1, inputs: [{ item: 'map_fragment', qty: 3 }], station: null, category: 'special', unlock: [{ type: 'item', item: 'map_fragment' }], xp: 20 },
  { id: 'r_shovel', output: 'shovel', qty: 1, inputs: [{ item: 'iron_ingot', qty: 2 }, { item: 'wood', qty: 3 }], station: 'workbench', category: 'tools', unlock: [{ type: 'item', item: 'map_fragment' }], xp: 15 },
  { id: 'r_gunpowder', output: 'gunpowder', qty: 2, inputs: [{ item: 'charcoal', qty: 2 }, { item: 'ember_fruit', qty: 1 }], station: 'workbench', category: 'materials', unlock: [{ type: 'lore', id: 'coral_landing' }], xp: 4 },
  { id: 'r_cannonball', output: 'cannonball', qty: 4, inputs: [{ item: 'iron_ingot', qty: 1 }, { item: 'gunpowder', qty: 1 }], station: 'furnace', category: 'materials', unlock: [{ type: 'lore', id: 'coral_landing' }], xp: 4 },
  { id: 'r_ship_cannon', output: 'ship_cannon', qty: 1, inputs: [{ item: 'iron_ingot', qty: 8 }, { item: 'wood', qty: 10 }, { item: 'gunpowder', qty: 4 }], station: 'workbench', category: 'special', unlock: [{ type: 'lore', id: 'coral_landing' }], xp: 80 },
  { id: 'r_pearl_necklace', output: 'pearl_necklace', qty: 1, inputs: [{ item: 'pearl', qty: 4 }, { item: 'coral', qty: 4 }, { item: 'silver_ingot', qty: 2 }], station: 'workbench', category: 'armor', unlock: [{ type: 'item', item: 'pearl' }], xp: 90 },
];

export const RECIPE_BY_ID: Record<string, RecipeDef> = Object.fromEntries(RECIPES.map((r) => [r.id, r]));
