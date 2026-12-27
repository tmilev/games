/**
 * DRPG — TileObject definitions
 * Static/destructible objects placed on dungeon tiles (tables, chairs, bookshelves).
 */

export const TILE_OBJECT_DEFS = {
  table: {
    w: 36,
    h: 28,
    solid: true,
    blocksLight: false,
    destructible: true,
    hp: 20,
    extrudeFactor: 0.15
  },
  bed: {
    w: 32,
    h: 40,
    solid: true,
    blocksLight: false,
    destructible: true,
    hp: 25,
    extrudeFactor: 0.14
  },
  chair: {
    w: 20,
    h: 20,
    solid: true,
    blocksLight: false,
    destructible: true,
    hp: 10,
    extrudeFactor: 0.1
  },
  bookshelf: {
    w: 42,
    h: 22,
    solid: true,
    blocksLight: true,
    destructible: false,
    hp: 0,
    extrudeFactor: 1.0,
    fullHeightBlock: true,
    stone: false,
    floorRange: [1, 6]
  },
  bookshelf_empty: {
    w: 42,
    h: 22,
    solid: true,
    blocksLight: true,
    destructible: false,
    hp: 0,
    extrudeFactor: 1.0,
    fullHeightBlock: true,
    stone: false,
    floorRange: [1, 13]
  },
  wardrobe: {
    w: 42,
    h: 22,
    solid: true,
    blocksLight: true,
    destructible: false,
    hp: 0,
    extrudeFactor: 1.0,
    fullHeightBlock: true,
    stone: false,
    floorRange: [1, 6]
  },
  wardrobe_empty: {
    w: 42,
    h: 22,
    solid: true,
    blocksLight: true,
    destructible: false,
    hp: 0,
    extrudeFactor: 1.0,
    fullHeightBlock: true,
    stone: false,
    floorRange: [1, 13]
  },
  cupboard: {
    w: 42,
    h: 22,
    solid: true,
    blocksLight: true,
    destructible: false,
    hp: 0,
    extrudeFactor: 1.0,
    fullHeightBlock: true,
    stone: false,
    floorRange: [1, 6]
  },
  cupboard_empty: {
    w: 42,
    h: 22,
    solid: true,
    blocksLight: true,
    destructible: false,
    hp: 0,
    extrudeFactor: 1.0,
    fullHeightBlock: true,
    stone: false,
    floorRange: [1, 13]
  },
  apothecary_cabinet: {
    w: 42,
    h: 22,
    solid: true,
    blocksLight: true,
    destructible: false,
    hp: 0,
    extrudeFactor: 1.0,
    fullHeightBlock: true,
    stone: false,
    floorRange: [2, 6]
  },
  apothecary_cabinet_empty: {
    w: 42,
    h: 22,
    solid: true,
    blocksLight: true,
    destructible: false,
    hp: 0,
    extrudeFactor: 1.0,
    fullHeightBlock: true,
    stone: false,
    floorRange: [2, 11]
  },
  tool_cabinet: {
    w: 42,
    h: 22,
    solid: true,
    blocksLight: true,
    destructible: false,
    hp: 0,
    extrudeFactor: 1.0,
    fullHeightBlock: true,
    stone: false,
    floorRange: [1, 6]
  },
  tool_cabinet_empty: {
    w: 42,
    h: 22,
    solid: true,
    blocksLight: true,
    destructible: false,
    hp: 0,
    extrudeFactor: 1.0,
    fullHeightBlock: true,
    stone: false,
    floorRange: [1, 13]
  },
  pillar: {
    w: 42,
    h: 22,
    solid: true,
    blocksLight: true,
    destructible: false,
    hp: 0,
    extrudeFactor: 1.0,
    fullHeightBlock: true,
    stone: true
  },
  pillar_dark: {
    w: 42,
    h: 22,
    solid: true,
    blocksLight: true,
    destructible: false,
    hp: 0,
    extrudeFactor: 1.0,
    fullHeightBlock: true,
    stone: true,
    floorRange: [7, 13]
  },
  furnace: {
    w: 42,
    h: 22,
    solid: true,
    blocksLight: true,
    destructible: false,
    hp: 0,
    extrudeFactor: 1.0,
    fullHeightBlock: true,
    stone: true,
    floorRange: [2, 6]
  },
  furnace_empty: {
    w: 42,
    h: 22,
    solid: true,
    blocksLight: true,
    destructible: false,
    hp: 0,
    extrudeFactor: 1.0,
    fullHeightBlock: true,
    stone: true,
    floorRange: [3, 13]
  },
  door: {
    w: 48,
    h: 12,
    solid: true,
    blocksLight: true,
    destructible: false,
    hp: 0,
    extrudeFactor: 1.0
  },
  lectern: {
    w: 10,
    h: 10,
    solid: true,
    blocksLight: false,
    destructible: false,
    hp: 0,
    extrudeFactor: 0.5
  },
  lever: {
    w: 10,
    h: 6,
    solid: true,
    blocksLight: false,
    destructible: false,
    hp: 0,
    extrudeFactor: 0.75
  },
  anvil: {
    w: 28,
    h: 22,
    solid: true,
    blocksLight: false,
    destructible: false,
    hp: 0,
    extrudeFactor: 0.18
  },
  brazier: {
    w: 24,
    h: 24,
    solid: true,
    blocksLight: false,
    destructible: false,
    hp: 0,
    extrudeFactor: 0.32
  },
  alchemy_table: {
    w: 38,
    h: 28,
    solid: true,
    blocksLight: false,
    destructible: true,
    hp: 20,
    extrudeFactor: 0.16,
    floorRange: [4, 13]
  },
  barrel: {
    w: 24,
    h: 24,
    solid: true,
    blocksLight: false,
    destructible: true,
    hp: 15,
    extrudeFactor: 0.24
  },
  coal_bin: {
    w: 30,
    h: 26,
    solid: true,
    blocksLight: false,
    destructible: true,
    hp: 20,
    extrudeFactor: 0.22
  },
  weapon_rack: {
    w: 34,
    h: 28,
    solid: true,
    blocksLight: false,
    destructible: true,
    hp: 18,
    extrudeFactor: 0.22
  },
  dropcloth: {
    w: 36,
    h: 36,
    solid: false,
    blocksLight: false,
    destructible: false,
    hp: 0,
    extrudeFactor: 0
  },
  chalk_diagram: {
    w: 36,
    h: 36,
    solid: false,
    blocksLight: false,
    destructible: false,
    hp: 0,
    extrudeFactor: 0
  },
  scorch_mark: {
    w: 34,
    h: 34,
    solid: false,
    blocksLight: false,
    destructible: false,
    hp: 0,
    extrudeFactor: 0
  },
  acid_stain: {
    w: 34,
    h: 34,
    solid: false,
    blocksLight: false,
    destructible: false,
    hp: 0,
    extrudeFactor: 0,
    floorRange: [4, 13]
  }
};

/**
 * Returns true if `kind` is a full-height (1.0x extruded) tile-sized block.
 * @param {string} kind
 * @return {boolean}
 */
export function isFullHeightBlockKind(kind) {
  const def = TILE_OBJECT_DEFS[kind];
  return Boolean(def && def.fullHeightBlock);
}

/**
 * Returns true if `kind` is rendered with stone side/roof colors.
 * @param {string} kind
 * @return {boolean}
 */
export function isStoneBlockKind(kind) {
  const def = TILE_OBJECT_DEFS[kind];
  return Boolean(def && def.stone);
}

/**
 * Returns true if `kind` is eligible to spawn on `floorNumber`.
 * @param {string} kind
 * @param {number} floorNumber
 * @return {boolean}
 */
export function isTileObjectOnFloor(kind, floorNumber) {
  const def = TILE_OBJECT_DEFS[kind];
  const range = def && def.floorRange;
  if (!range) {
    return true;
  }
  return floorNumber >= range[0] && floorNumber <= range[1];
}

/**
 * Filters `kinds` to those eligible on `floorNumber`.
 * @param {!Array<string>} kinds
 * @param {number} floorNumber
 * @return {!Array<string>}
 */
export function filterTileObjectKindsForFloor(kinds, floorNumber) {
  return kinds.filter((kind) => isTileObjectOnFloor(kind, floorNumber));
}

export class TileObject {
  constructor(kind, x, y, tileIndices = [], angle = 0) {
    const def = TILE_OBJECT_DEFS[kind] || TILE_OBJECT_DEFS.table;
    this.kind = kind;
    this.x = x;
    this.y = y;
    this.tileIndices = tileIndices; // Array of [row, col] index pairs occupied by this object
    this.angle = angle;
    this.w = def.w;
    this.h = def.h;
    this.solid = def.solid;
    this.blocksLight = def.blocksLight;
    this.destructible = def.destructible;
    this.hp = def.hp;
    this.maxHp = def.hp;
    this.extrudeFactor = def.extrudeFactor;
    this.isOpen = false;
    /** @type {boolean} */
    this.locked = false;
    /** @type {boolean} */
    this.questDoor = false;
    /** @type {?string} */
    this.loreId = null;
    /** @type {?string} */
    this.questRoomId = null;
  }

  /**
   * Returns true if this object casts a shadow.
   * @return {boolean}
   */
  castsShadow() {
    return this.solid;
  }
}
