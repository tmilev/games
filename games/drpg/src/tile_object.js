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
    extrudeFactor: 1.0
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
  }
};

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
