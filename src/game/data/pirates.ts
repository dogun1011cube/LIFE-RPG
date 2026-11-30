/** The pirate sea: the hideout on the coral isle, its garrison, the lighthouse and pirate ships. */

/** Red Beard's palisade camp on the lagoon's south-west shore. */
export const COVE = { x: 645, z: 450, r: 15 };
/** Guard posts (offsets from the cove centre) and who stands there. */
export const COVE_GARRISON: { enemy: string; dx: number; dz: number }[] = [
  { enemy: 'pirate_cutlass', dx: -3, dz: -13 },
  { enemy: 'pirate_cutlass', dx: 3, dz: -13 },
  { enemy: 'pirate_gunner', dx: -10, dz: -6 },
  { enemy: 'pirate_gunner', dx: 10, dz: -4 },
  { enemy: 'pirate_cutlass', dx: -6, dz: 2 },
  { enemy: 'pirate_cutlass', dx: 7, dz: 4 },
];
/** The captain waits in front of his tent and steps out when you come inside the palisade. */
export const COVE_CAPTAIN = { dx: 0, dz: 6, triggerR: 12 };
/** Garrison respawn (in-game hours) once cleared. */
export const COVE_RESPAWN_HOURS = 24;
/** Red Beard's ship, moored in the lagoon. */
export const MOORED_SHIP = { x: 684, z: 402, yaw: 1.25 };

/** The broken lighthouse on the north cape. */
export const LIGHTHOUSE = { x: 706, z: 268, cost: 3 };

/** Pirate ships at sea. */
export const PIRATE_SHIP = {
  hp: 320,
  speed: 7.5,
  /** they appear within this range of the coral isle centre... */
  range: 520,
  /** ...when the player sails at least this far from home (open sea) */
  minFromHome: 330,
  /** cannon volley: shots per volley, seconds between volleys, telegraph time */
  volley: 3,
  reload: 5.5,
  warn: 1.6,
  shotDamage: 22,
  splash: 3.2,
  /** respawn after one is sunk (seconds of play) */
  respawn: 150,
};

/** The boat cannon (player). */
export const BOAT_CANNON = { damage: 60, speed: 34, reload: 1.6, splash: 3.5 };
