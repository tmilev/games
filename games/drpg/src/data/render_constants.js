/**
 * DRPG — Render Constants
 */
export const WALL_EXTRUDE = 0.09;

export const MAP_COLORS = {
  floorEven: '#1c2230',
  floorOdd: '#181e2b',
  floorGrid: 'rgba(255,255,255,0.03)',
  wallTop: '#0d111a',
  wallTopBorder: '#161e2e',
  wallSideNS: '#1a2434',
  wallSideEW: '#141c29',
  indestructibleWallTop: '#05070b',
  indestructibleWallTopBorder: '#0d111a',
  indestructibleWallSideNS: '#0e131d',
  indestructibleWallSideEW: '#090d14',
  stairsBg: '#f59e0b',
  stairsStep: '#0f172a'
};

/** @const {number} */
export const FLOORS_PER_PHASE = 3;

/** @const {!Array<{ floorEven: string, floorOdd: string }>} */
export const PHASE_FLOOR_COLORS = [
  { floorEven: '#1c2230', floorOdd: '#181e2b' }, // Phase 1 (Floors 1-3): Cathedral Slate
  { floorEven: '#1a2722', floorOdd: '#15201c' }, // Phase 2 (Floors 4-6): Mossy Catacombs
  { floorEven: '#2b221a', floorOdd: '#231c15' }, // Phase 3 (Floors 7-9): Cavern Earth
  { floorEven: '#241b2e', floorOdd: '#1d1526' }, // Phase 4 (Floors 10-12): Obsidian Chasm
  { floorEven: '#2e1818', floorOdd: '#251313' }  // Phase 5 (Floor 13): Hell Basalt
];

/** @enum {number} */
export const FloorSprite = {
  NONE: 0,
  GRASS: 1,
  DIRT: 2,
  CORRIDOR: 3,
  BROKEN: 4,
  DUNGEON_DIRT: 5
};

/** @const {!Array<?string>} */
export const FLOOR_SPRITE_KEYS = [
  null,
  'grass_tile',
  'dirt_floor',
  'corridor_floor',
  'broken_floor',
  'dungeon_dirt_floor'
];
