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

/** @enum {number} */
export const WallDecor = {
  NONE: 0,
  CRACK: 1,
  CHAINS: 2,
  BANNER_CRIMSON: 3,
  SHIELD_PLAQUE: 4,
  MOSS_VINES: 5,
  SKULL_NICHE: 6,
  CRYSTAL_VEIN: 7,
  ARCANE_RUNE: 8,
  VOID_BANNER: 9,
  LAVA_FISSURE: 10,
  DEMON_SKULL: 11
};

/** @const {!Array<?string>} */
export const WALL_DECOR_KEYS = [
  null,
  'wall_decor_crack',
  'wall_decor_chains',
  'wall_decor_banner_crimson',
  'wall_decor_shield_plaque',
  'wall_decor_moss_vines',
  'wall_decor_skull_niche',
  'wall_decor_crystal_vein',
  'wall_decor_arcane_rune',
  'wall_decor_void_banner',
  'wall_decor_lava_fissure',
  'wall_decor_demon_skull'
];

/** @const {!Array<{ id: number, minFloor: number, maxFloor: number, corridorAllowed: boolean }>} */
export const WALL_DECOR_RULES = [
  { id: WallDecor.CRACK, minFloor: 1, maxFloor: 13, corridorAllowed: true },
  { id: WallDecor.CHAINS, minFloor: 1, maxFloor: 13, corridorAllowed: false },
  { id: WallDecor.BANNER_CRIMSON, minFloor: 1, maxFloor: 3, corridorAllowed: false },
  { id: WallDecor.SHIELD_PLAQUE, minFloor: 1, maxFloor: 6, corridorAllowed: false },
  { id: WallDecor.MOSS_VINES, minFloor: 4, maxFloor: 9, corridorAllowed: true },
  { id: WallDecor.SKULL_NICHE, minFloor: 4, maxFloor: 9, corridorAllowed: false },
  { id: WallDecor.CRYSTAL_VEIN, minFloor: 7, maxFloor: 12, corridorAllowed: true },
  { id: WallDecor.ARCANE_RUNE, minFloor: 10, maxFloor: 13, corridorAllowed: true },
  { id: WallDecor.VOID_BANNER, minFloor: 10, maxFloor: 13, corridorAllowed: false },
  { id: WallDecor.LAVA_FISSURE, minFloor: 12, maxFloor: 13, corridorAllowed: true },
  { id: WallDecor.DEMON_SKULL, minFloor: 13, maxFloor: 13, corridorAllowed: false }
];

/**
 * Returns eligible `WallDecor` IDs for `floorNumber` and whether the wall borders a corridor.
 * @param {number} floorNumber
 * @param {boolean} isCorridor
 * @return {!Array<number>}
 */
export function getWallDecorPoolForFloor(floorNumber, isCorridor) {
  const pool = [];
  for (let i = 0; i < WALL_DECOR_RULES.length; i++) {
    const rule = WALL_DECOR_RULES[i];
    if (floorNumber >= rule.minFloor && floorNumber <= rule.maxFloor && (!isCorridor || rule.corridorAllowed)) {
      pool.push(rule.id);
    }
  }
  return pool;
}

/** @enum {number} */
export const GraphicsQuality = {
  LOWEST: 0,
  MEDIUM: 1,
  BEST: 2
};

/** @const {!Array<string>} */
export const GRAPHICS_QUALITY_LABELS = ['Lowest', 'Medium', 'Best'];

/** @enum {string} */
export const ScreenType = {
  STANDING_PHONE: 'standing_phone',
  LANDSCAPE_PHONE: 'landscape_phone',
  SMALL_WINDOW_PORTRAIT: 'small_window_portrait',
  SMALL_WINDOW: 'small_window',
  WIDE_SCREEN: 'wide_screen'
};

/**
 * Classifies the viewport dimensions into a ScreenType layout tier.
 * @param {number} width
 * @param {number} height
 * @return {string}
 */
export function computeScreenType(width, height) {
  if (height <= 720 && width > height) {
    return ScreenType.LANDSCAPE_PHONE;
  }
  if (width <= 760) {
    return ScreenType.STANDING_PHONE;
  }
  if ((width < 1100 || height < 720) && height > width) {
    return ScreenType.SMALL_WINDOW_PORTRAIT;
  }
  if (width < 1100 || height < 720) {
    return ScreenType.SMALL_WINDOW;
  }
  return ScreenType.WIDE_SCREEN;
}

/**
 * Classifies the current `window` viewport dimensions into a `ScreenType` layout tier.
 * @return {string}
 */
export function computeWindowScreenType() {
  const width = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const height = typeof window !== 'undefined' ? window.innerHeight : 800;
  return computeScreenType(width, height);
}

/**
 * Returns minimap scale, dimensions, and canvas coordinates for the active ScreenType.
 * @param {string} screenType
 * @param {number} cols
 * @param {number} rows
 * @param {number} viewHeight
 * @return {{ scale: number, w: number, h: number, x: number, y: number }}
 */
export function getMinimapLayout(screenType, cols, rows, viewHeight) {
  const isStandingPhone = screenType === ScreenType.STANDING_PHONE;
  const isLandscapePhone = screenType === ScreenType.LANDSCAPE_PHONE;
  const isSmallWindowPortrait = screenType === ScreenType.SMALL_WINDOW_PORTRAIT;
  const isCompactPhone = isStandingPhone || isLandscapePhone;
  let scale = 1.5;
  if (isCompactPhone) {
    scale = 0.75;
  } else if (isSmallWindowPortrait) {
    scale = 1.0;
  }
  const w = cols * scale;
  const h = rows * scale;
  const x = (isCompactPhone || isSmallWindowPortrait) ? 8 : 16;
  let y = viewHeight - h - 16;
  if (isStandingPhone) {
    y = viewHeight - h - 140;
  } else if (isLandscapePhone) {
    y = viewHeight - h - 112;
  } else if (isSmallWindowPortrait) {
    y = viewHeight - h - 134;
  }
  return { scale, w, h, x, y };
}

/**
 * Returns the HUD potion button label for the active ScreenType.
 * @param {string} screenType
 * @param {string} labelPrefix
 * @param {number} count
 * @return {string}
 */
export function formatPotionHudLabel(screenType, labelPrefix, count) {
  if (screenType === ScreenType.STANDING_PHONE) {
    return `🧪 ${count}`;
  }
  return `🧪 ${labelPrefix}: ${count}`;
}

/**
 * Formats the label text for a top-bar multiplayer button (`Host` or `Join`).
 * @param {boolean} isActive
 * @param {string} activeVerb
 * @param {string} inactiveVerb
 * @param {string} sessionCode
 * @return {string}
 */
export function formatMultiplayerHudLabel(isActive, activeVerb, inactiveVerb, sessionCode) {
  return isActive ? ` ${activeVerb} (${sessionCode})` : ` ${inactiveVerb}`;
}
