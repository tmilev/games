import { TILE_SIZE } from './room.js';
import { Tile } from './map.js';
import { ENEMY_TYPES } from './data/enemies.js';
import { HERO_RADIUS, HERO_BASE_MAX_HP, HERO_BASE_MAX_MP, HERO_BASE_DAMAGE, HERO_SPEED, HERO_XP_LEVELS, HERO_MAX_LEVEL, HERO_HP_PER_LEVEL, HERO_MP_PER_LEVEL, HERO_STARTING_POTIONS, HERO_STARTING_MANA_POTIONS } from './data/hero.js';
import { InventoryData } from './inventory_data.js';
import { PlayerSpells } from './player_spells.js';
import { WEAPONS } from './data/weapons.js';
import { Weapon } from './weapon.js';

const PATROL_INITIAL_WAIT_MIN_SECONDS = 1.0;
const PATROL_INITIAL_WAIT_RANGE_SECONDS = 4.0;

export class Effect {
  /**
   * @param {string} kind - e.g. 'poison' or 'burning'
   * @param {number} duration - Seconds remaining
   * @param {number} dps - Damage per second
   */
  constructor(kind, duration, dps) {
    this.kind = kind;
    this.remaining = duration;
    this.dps = dps;
    this.tickTimer = 0;
  }

  get color() {
    return this.kind === 'poison' ? '#22c55e' : '#f97316';
  }
}

export class Entity {
  constructor(x, y, radius, footOffsetY = 0) {
    this.x = x;
    this.y = y;
    this.radius = radius;
    this.footOffsetY = footOffsetY;
    this.vx = 0;
    this.vy = 0;
    this.facing = 1;
    this.moveAngle = 0;
    this.isPlayer = false;
    this.damage = 0;
    this.defense = 0;
    this.critChance = 0;
    /** @type {!Array<!Tile>} Runtime-only list of adjacent map tiles (not serialized). */
    this.adjacentTiles = [];
    this.hitFlash = 0;
    this.hp = 0;
    this.maxMp = 0;
    this.effects = [];
  }

  /**
   * @return {?Object}
   */
  getEquipped() {
    return null;
  }

  /**
   * @param {string} kind - e.g. 'poison' or 'burning'
   * @param {number} duration - Seconds remaining
   * @param {number} dps - Damage per second
   */
  applyEffect(kind, duration, dps) {
    for (let i = 0; i < this.effects.length; i++) {
      if (this.effects[i].kind === kind) {
        this.effects[i].remaining = Math.max(this.effects[i].remaining, duration);
        this.effects[i].dps = Math.max(this.effects[i].dps, dps);
        return;
      }
    }
    this.effects.push(new Effect(kind, duration, dps));
  }

  /**
   * Resolves circle-vs-AABB collision between the entity's foot circle and a single tile.
   * Updates `state.cx`, `state.cy` to push out of any overlap and projects `(state.dx, state.dy)`
   * onto the wall tangent by removing the inward normal component.
   *
   * @param {number} nx
   * @param {number} ny
   * @return {boolean}
   */
  isMovingInto(nx, ny) {
    return Math.cos(this.moveAngle) * nx + Math.sin(this.moveAngle) * ny < 0;
  }

  resolveTileCollision(state, row, col, map) {
    if (!map.isSolidTile(row, col)) {
      return;
    }

    const tile = map.tiles[row] && map.tiles[row][col];
    const door = tile && tile.object && tile.object.kind === 'door' && !tile.object.isOpen ? tile.object : null;

    let boxX = col * TILE_SIZE;
    let boxY = row * TILE_SIZE;
    let boxW = TILE_SIZE;
    let boxH = TILE_SIZE;
    if (door) {
      const rotated = Math.abs(Math.sin(door.angle || 0)) > 0.5;
      if (rotated) {
        boxX = boxX + TILE_SIZE - 12;
        boxW = 12;
      } else {
        boxH = 12;
      }
    }

    const closestX = Math.max(boxX, Math.min(state.cx, boxX + boxW));
    const closestY = Math.max(boxY, Math.min(state.cy, boxY + boxH));

    const nx = state.cx - closestX;
    const ny = state.cy - closestY;
    const dist = Math.hypot(nx, ny);
    if (dist >= this.radius) {
      return;
    }
    if (this.isPlayer && door && !door.locked && this.isMovingInto(nx, ny)) {
      door.isOpen = true;
      door.solid = false;
      door.blocksLight = false;
      if (map.onDoorToggle) {
        map.onDoorToggle(door);
      }
      return;
    }

    let ux = 0;
    let uy = 0;
    let overlap = 0;
    if (dist > 0.0001) {
      ux = nx / dist;
      uy = ny / dist;
      overlap = this.radius - dist;
    } else {
      // Center is inside the box: push out along the shallowest axis
      const dLeft = state.cx - boxX;
      const dRight = (boxX + boxW) - state.cx;
      const dTop = state.cy - boxY;
      const dBottom = (boxY + boxH) - state.cy;
      const minD = Math.min(dLeft, dRight, dTop, dBottom);
      if (minD === dLeft) {
        ux = -1;
        overlap = dLeft + this.radius;
      } else if (minD === dRight) {
        ux = 1;
        overlap = dRight + this.radius;
      } else if (minD === dTop) {
        uy = -1;
        overlap = dTop + this.radius;
      } else {
        uy = 1;
        overlap = dBottom + this.radius;
      }
    }

    state.cx += ux * overlap;
    state.cy += uy * overlap;

    // Project movement onto wall tangent (remove inward normal component)
    const dot = state.dx * ux + state.dy * uy;
    if (dot < 0) {
      state.dx -= dot * ux;
      state.dy -= dot * uy;
    }
  }

  moveWithCollision(dx, dy, map) {
    const state = {
      cx: this.x + dx,
      cy: this.y + this.footOffsetY + dy,
      dx: dx,
      dy: dy
    };

    const minCol = Math.floor((state.cx - this.radius) / TILE_SIZE);
    const maxCol = Math.floor((state.cx + this.radius) / TILE_SIZE);
    const minRow = Math.floor((state.cy - this.radius) / TILE_SIZE);
    const maxRow = Math.floor((state.cy + this.radius) / TILE_SIZE);

    // Check only the nearby tiles overlapping the entity's 
    // bounding box (O(1), not the whole map).
    for (let r = minRow; r <= maxRow; r++) {
      for (let c = minCol; c <= maxCol; c++) {
        this.resolveTileCollision(state, r, c, map);
      }
    }

    this.x = state.cx;
    this.y = state.cy - this.footOffsetY;
  }
}

export class Player extends Entity {
  /**
   * @param {number} x
   * @param {number} y
   * @param {string} id
   */
  constructor(x, y, id) {
    if (!id) {
      throw new Error('Player id is required');
    }
    super(x, y, HERO_RADIUS, 0);
    /** @type {string} */
    this.id = id;
    this.isPlayer = true;
    this.floor = 0;
    this.maxFloorReached = 0;
    /** @type {!Array<string>} */
    this.readDialogues = [];
    /** @type {!Array<string>} */
    this.unlockedQuests = [];
    /** @type {!InventoryData} */
    this.inventoryData = new InventoryData();
    this.equipStarterWeapon();
    this.maxHp = HERO_BASE_MAX_HP;
    this.hp = HERO_BASE_MAX_HP;
    this.maxMp = HERO_BASE_MAX_MP;
    this.mp = HERO_BASE_MAX_MP;
    this.level = 1;
    this.xpToNext = HERO_XP_LEVELS[1];
    this.damage = HERO_BASE_DAMAGE + 1;
    this.applyLevelStats(1);
    this.xp = 0;
    this.gold = 0;
    this.kills = 0;
    this.potions = HERO_STARTING_POTIONS;
    this.manaPotions = HERO_STARTING_MANA_POTIONS;
    this.speed = HERO_SPEED;
    this.attackCooldown = 0;
    this.moveTarget = null;
    this.moveX = 0;
    this.moveY = 0;
    this.isMaintainingDesignatedMoveTarget = false;
    this.framesSinceMoveInput = 0;
    this.slashTimer = 0;
    this.stairCooldown = 0;
    this.slashAngle = 0;
    this.moveAngle = 0;
    this.walkTimer = 0;
    this.isMoving = false;
    this.onStaircaseUp = false;
    this.onStaircaseDown = false;
    /** @type {?{ row: number, col: number }} */
    this.pendingTownPortal = null;
    this.isDead = false;
    /** @type {!PlayerSpells} */
    this.spells = new PlayerSpells();
  }

  /**
   * Resets hero progression, items, and gold while respawning in Town.
   * @param {number} townX
   * @param {number} townY
   */
  /**
   * @override
   * @return {!Object}
   */
  getEquipped() {
    return this.inventoryData.equipped;
  }

  equipStarterWeapon() {
    this.inventoryData.equipped['weapon'] = new Weapon(WEAPONS[0]);
  }

  /**
   * Returns the sum of `statKey` across all equipped items.
   * @param {string} statKey
   * @return {number}
   */
  getEquippedStatSum(statKey) {
    let sum = 0;
    const slots = Object.values(this.getEquipped());
    for (let i = 0; i < slots.length; i++) {
      const item = slots[i];
      if (item && item.stats && item.stats[statKey]) {
        sum += item.stats[statKey];
      }
    }
    return sum;
  }

  /**
   * Sets level, xpToNext, maxHp, maxMp, base damage, and refills hp/mp for the given level.
   * @param {number} level
   */
  applyLevelStats(level) {
    this.level = level;
    this.xpToNext = HERO_XP_LEVELS[level] || 0;
    this.maxHp = HERO_BASE_MAX_HP + (level - 1) * HERO_HP_PER_LEVEL;
    this.hp = this.maxHp + this.getEquippedStatSum('maxHp');
    this.maxMp = HERO_BASE_MAX_MP + (level - 1) * HERO_MP_PER_LEVEL;
    this.mp = this.maxMp + this.getEquippedStatSum('maxMp');
    this.damage = HERO_BASE_DAMAGE + level;
  }

  /**
   * Drops 1 level (minimum 1), zeroes XP, and respawns in Town with starter gear.
   * @param {number} townX
   * @param {number} townY
   */
  resetForRespawn(townX, townY) {
    this.floor = 0;
    this.x = townX;
    this.y = townY;
    this.xp = 0;
    this.gold = 0;
    this.potions = HERO_STARTING_POTIONS;
    this.manaPotions = HERO_STARTING_MANA_POTIONS;
    this.inventoryData.resetInventoryForDeath();
    this.spells.applyDeathPenalty();
    this.equipStarterWeapon();
    this.applyLevelStats(Math.max(1, this.level - 1));
    this.effects = [];
    this.moveX = 0;
    this.moveY = 0;
    this.moveTarget = null;
    this.isMaintainingDesignatedMoveTarget = false;
    this.framesSinceMoveInput = 0;
    this.attackCooldown = 0;
    this.slashTimer = 0;
    this.hitFlash = 0;
    this.stairCooldown = 0;
    this.onStaircaseUp = false;
    this.onStaircaseDown = false;
    /** @type {?{ row: number, col: number }} */
    this.pendingTownPortal = null;
    this.isMoving = false;
    this.isDead = false;
  }

  gainXp(amount) {
    if (this.level >= HERO_MAX_LEVEL) {
      return false;
    }
    this.xp += amount;
    let leveledUp = false;
    while (this.level < HERO_MAX_LEVEL && this.xp >= this.xpToNext) {
      this.xp -= this.xpToNext;
      this.applyLevelStats(this.level + 1);
      leveledUp = true;
    }
    if (this.level >= HERO_MAX_LEVEL) {
      this.xp = 0;
    }
    return leveledUp;
  }

  /**
   * @return {!Object}
   */
  serialize() {
    const serialized = {
      id: this.id,
      floor: this.floor ?? 0,
      x: this.x,
      y: this.y,
      hp: this.hp,
      maxHp: this.maxHp,
      mp: this.mp,
      maxMp: this.maxMp,
      level: this.level,
      xp: this.xp,
      xpToNext: this.xpToNext,
      gold: this.gold,
      kills: this.kills,
      potions: this.potions,
      manaPotions: this.manaPotions,
      knownSpells: this.spells.knownSpells,
      activeSpell: this.spells.activeSpell,
      inventory: this.inventoryData.serializeItems(),
      equipped: this.inventoryData.serializeEquipped()
    };
    if (this.maxFloorReached > 0) {
      serialized['maxFloorReached'] = this.maxFloorReached;
    }
    if (this.readDialogues.length > 0) {
      serialized['readDialogues'] = this.readDialogues.slice();
    }
    if (this.unlockedQuests.length > 0) {
      serialized['unlockedQuests'] = this.unlockedQuests.slice();
    }
    if (Object.keys(this.spells.spellLevels).length > 0) {
      serialized['spellLevels'] = this.spells.spellLevels;
    }
    return serialized;
  }

  /**
   * Serializes live player state and visual timers for multiplayer network sync.
   * @return {!Object}
   */
  serializeForNetwork() {
    return {
      'id': this.id,
      'x': this.x,
      'y': this.y,
      'floor': this.floor ?? 0,
      'maxFloorReached': this.maxFloorReached ?? 0,
      'readDialogues': this.readDialogues.slice(),
      'unlockedQuests': this.unlockedQuests.slice(),
      'facing': this.facing,
      'moveAngle': this.moveAngle,
      'isMoving': this.isMoving,
      'walkTimer': this.walkTimer,
      'slashTimer': this.slashTimer,
      'slashAngle': this.slashAngle,
      'hp': this.hp,
      'maxHp': this.maxHp,
      'mp': this.mp,
      'maxMp': this.maxMp,
      'level': this.level,
      'xp': this.xp,
      'xpToNext': this.xpToNext,
      'gold': this.gold,
      'kills': this.kills,
      'potions': this.potions,
      'manaPotions': this.manaPotions,
      'activeSpell': this.spells.activeSpell,
      'knownSpells': this.spells.knownSpells.slice(),
      'spellLevels': Object.assign({}, this.spells.spellLevels),
      'inventory': this.inventoryData.items.slice(),
      'equipped': Object.assign({}, this.inventoryData.equipped),
      'isDead': this.isDead
    };
  }

  /**
   * Applies live multiplayer state received from the host.
   * @param {!Object} entry
   */
  applyNetworkState(entry) {
    if (entry['x'] !== undefined) {
      this.x = entry['x'];
    }
    if (entry['y'] !== undefined) {
      this.y = entry['y'];
    }
    if (entry['facing'] !== undefined) {
      this.facing = entry['facing'];
    }
    if (entry['moveAngle'] !== undefined) {
      this.moveAngle = entry['moveAngle'];
    }
    if (entry['floor'] !== undefined) {
      this.floor = entry['floor'];
      this.maxFloorReached = Math.max(this.maxFloorReached || 0, this.floor);
    }
    if (entry['maxFloorReached'] !== undefined) {
      this.maxFloorReached = Math.max(this.maxFloorReached || 0, entry['maxFloorReached']);
    }
    if (Array.isArray(entry['readDialogues'])) {
      this.readDialogues = entry['readDialogues'].slice();
    }
    if (Array.isArray(entry['unlockedQuests'])) {
      this.unlockedQuests = entry['unlockedQuests'].slice();
    }
    if (entry['isMoving'] !== undefined) {
      this.isMoving = entry['isMoving'];
    }
    if (entry['walkTimer'] !== undefined) {
      this.walkTimer = entry['walkTimer'];
    }
    if (entry['slashTimer'] !== undefined) {
      this.slashTimer = entry['slashTimer'];
    }
    if (entry['slashAngle'] !== undefined) {
      this.slashAngle = entry['slashAngle'];
    }
    if (entry['hp'] !== undefined) {
      this.hp = entry['hp'];
    }
    if (entry['maxHp'] !== undefined) {
      this.maxHp = entry['maxHp'];
    }
    if (entry['mp'] !== undefined) {
      this.mp = entry['mp'];
    }
    if (entry['maxMp'] !== undefined) {
      this.maxMp = entry['maxMp'];
    }
    if (entry['level'] !== undefined) {
      this.level = entry['level'];
      this.damage = HERO_BASE_DAMAGE + this.level;
    }
    if (entry['xp'] !== undefined) {
      this.xp = entry['xp'];
    }
    if (entry['xpToNext'] !== undefined) {
      this.xpToNext = entry['xpToNext'];
    }
    if (entry['gold'] !== undefined) {
      this.gold = entry['gold'];
    }
    if (entry['kills'] !== undefined) {
      this.kills = entry['kills'];
    }
    if (entry['potions'] !== undefined) {
      this.potions = entry['potions'];
    }
    if (entry['manaPotions'] !== undefined) {
      this.manaPotions = entry['manaPotions'];
    }
    if (entry['activeSpell'] !== undefined) {
      this.spells.activeSpell = entry['activeSpell'];
    }
    if (Array.isArray(entry['knownSpells'])) {
      this.spells.knownSpells = entry['knownSpells'];
    }
    if (entry['spellLevels'] && typeof entry['spellLevels'] === 'object') {
      this.spells.spellLevels = Object.assign({}, entry['spellLevels']);
    }
    this.inventoryData.applySerialized(
      Array.isArray(entry['inventory']) ? entry['inventory'] : null,
      entry['equipped'] || null
    );
    if (entry['isDead'] !== undefined) {
      this.isDead = entry['isDead'];
    }
  }

  /**
   * Restores a Player from serialized save/snapshot data.
   * @param {!Object} data
   * @return {!Player}
   */
  static deserialize(data) {
    const p = new Player(data['x'], data['y'], data['id']);
    const copy = Object.assign({}, data);
    delete copy['inventory'];
    delete copy['knownSpells'];
    delete copy['spellLevels'];
    delete copy['activeSpell'];
    delete copy['equipped'];
    Object.assign(p, copy);
    p.inventoryData = InventoryData.deserialize(data['inventory'], data['equipped']);
    p.spells = new PlayerSpells(
      Array.isArray(data['knownSpells']) ? data['knownSpells'] : [],
      data['activeSpell'] !== undefined ? data['activeSpell'] : null,
      data['spellLevels'] || null
    );
    return p;
  }
}

export const AggravationState = {
  CALM: 'calm',
  AGGRAVATED: 'aggravated',
  HIGHLY_AGGRAVATED: 'highly_aggravated'
};

export class Enemy extends Entity {
  constructor(x, y, kind, floor) {
    const config = ENEMY_TYPES[kind] || ENEMY_TYPES['skeleton'];
    super(x, y, config.radius);
    this.kind = kind;
    /** @type {number} */
    this.id = Enemy.nextId++;
    this.attackType = config.attackType;
    this.attackRange = 0;
    this.projectileSpeed = 0;
    this.projectileColor = '#f97316';
    this.projectileType = 'arrow';
    /** @type {number} */
    this.effectDuration = config.effectDuration || 0;
    /** @type {number} */
    this.effectDamagePerSecond = config.effectDamagePerSecond || 0;
    const cfgBehavior = config.behavior || {};
    /** @type {{ type: string, canOpenDoors: boolean, spawnX: number, spawnY: number, patrolRadius: number, patrolWaitTimer: number }} */
    this.behavior = {
      type: cfgBehavior.type || 'still',
      canOpenDoors: Boolean(cfgBehavior.canOpenDoors ?? config.canOpenDoors),
      spawnX: x,
      spawnY: y,
      patrolRadius: cfgBehavior.patrolRadius || 120,
      patrolWaitTimer: PATROL_INITIAL_WAIT_MIN_SECONDS + Math.random() * PATROL_INITIAL_WAIT_RANGE_SECONDS
    };
    /** @type {number} Tick counter incremented each update until reaching maxActionCounter. */
    this.actionCounter = 0;
    /** @type {number} Number of updates between periodic enemy actions (e.g., door checks). */
    this.maxActionCounter = config.maxActionCounter || 15;
    this.maxHp = config.baseHp;
    this.damage = config.baseDamage;
    this.aggravationState = AggravationState.CALM;
    this.highAggroTimer = 0;
    this.facing = Math.random() < 0.5 ? 1 : -1;
    this.facingAngle = Math.random() * Math.PI * 2;
    this.path = [];
    this.pathTimer = Math.random() * 0.45;
    this.pathExpiryTimer = 0;
    this.speed = config.speed;
    this.xpValue = config.xpValue;
    this.hp = this.maxHp;
    this.attackCooldownDuration = config.attackCooldown;
    this.attackCooldown = 0;
    this.attackAnimTimer = 0;
    this.chillTimer = 0;
    this.walkTimer = 0;
    this.isMoving = false;
  }
  /** @return {boolean} */
  get canOpenDoors() {
    return this.behavior.canOpenDoors;
  }

  /** @param {boolean} value */
  set canOpenDoors(value) {
    this.behavior.canOpenDoors = Boolean(value);
  }

  /**
   * @return {!Object}
   */
  serialize() {
    return {
      id: this.id,
      x: this.x,
      y: this.y,
      kind: this.kind,
      hp: this.hp,
      maxHp: this.maxHp,
      damage: this.damage,
      speed: this.speed,
      xpValue: this.xpValue,
      behavior: {
        type: this.behavior.type,
        canOpenDoors: this.behavior.canOpenDoors,
        spawnX: this.behavior.spawnX,
        spawnY: this.behavior.spawnY,
        patrolRadius: this.behavior.patrolRadius
      }
    };
  }

  /**
   * Serializes live enemy position and animation timers for multiplayer network sync.
   * @return {!Object}
   */
  serializeForNetwork() {
    return {
      'id': this.id,
      'x': Math.round(this.x * 10) / 10,
      'y': Math.round(this.y * 10) / 10,
      'kind': this.kind,
      'hp': this.hp,
      'maxHp': this.maxHp,
      'facingAngle': this.facingAngle,
      'walkTimer': this.walkTimer,
      'attackAnimTimer': this.attackAnimTimer,
      'hitFlash': this.hitFlash,
      'chillTimer': this.chillTimer
    };
  }

  /**
   * Applies partial or full live multiplayer state to an existing Enemy.
   * @param {!Object} enemyData
   */
  applyNetworkState(enemyData) {
    if (enemyData['id'] !== undefined) {
      this.id = enemyData['id'];
    }
    if (enemyData['x'] !== undefined) {
      this.x = enemyData['x'];
    }
    if (enemyData['y'] !== undefined) {
      this.y = enemyData['y'];
    }
    if (enemyData['hp'] !== undefined) {
      this.hp = enemyData['hp'];
    }
    if (enemyData['maxHp'] !== undefined) {
      this.maxHp = enemyData['maxHp'];
    }
    if (enemyData['facingAngle'] !== undefined) {
      this.facingAngle = enemyData['facingAngle'];
    }
    if (enemyData['walkTimer'] !== undefined) {
      this.walkTimer = enemyData['walkTimer'];
    }
    if (enemyData['attackAnimTimer'] !== undefined) {
      this.attackAnimTimer = enemyData['attackAnimTimer'];
    }
    if (enemyData['hitFlash'] !== undefined) {
      this.hitFlash = enemyData['hitFlash'];
    }
    if (enemyData['chillTimer'] !== undefined) {
      this.chillTimer = enemyData['chillTimer'];
    }
  }

  /**
   * Reconstructs an Enemy from live multiplayer state.
   * @param {number} floorNumber
   * @param {!Object} enemyData
   * @return {!Enemy}
   */
  static deserializeForNetwork(floorNumber, enemyData) {
    const enemy = createEnemy(enemyData['x'] || 0, enemyData['y'] || 0, enemyData['kind'], floorNumber);
    enemy.applyNetworkState(enemyData);
    return enemy;
  }
}

/** @type {number} */
Enemy.nextId = 1;

export class MeleeEnemy extends Enemy {
  constructor(x, y, kind, floor) {
    super(x, y, kind, floor);
    this.attackType = 'melee';
    this.attackRange = 0;
    this.projectileSpeed = 0;
    this.projectileColor = '#f97316';
    this.projectileType = 'arrow';
  }
}

export class RangedAttackEnemy extends Enemy {
  constructor(x, y, kind, floor) {
    super(x, y, kind, floor);
    const config = ENEMY_TYPES[kind] || ENEMY_TYPES['archer'];
    this.attackType = 'ranged';
    this.attackRange = config.attackRange || 220;
    this.projectileSpeed = config.projectileSpeed || 280;
    this.projectileColor = config.projectileColor || '#f97316';
    this.projectileType = config.projectileType || 'arrow';
  }
}

/**
 * @param {number} x
 * @param {number} y
 * @param {string} kind
 * @param {number} floor
 * @return {!Enemy}
 */
export function createEnemy(x, y, kind, floor) {
  const config = ENEMY_TYPES[kind] || ENEMY_TYPES['skeleton'];
  if (config.attackType === 'ranged') {
    return new RangedAttackEnemy(x, y, kind, floor);
  }
  return new MeleeEnemy(x, y, kind, floor);
}

export class Projectile {
  constructor(x, y, vx, vy, damage, color) {
    this.x = x;
    this.y = y;
    this.vx = vx;
    this.vy = vy;
    this.damage = damage;
    this.color = color;
    this.radius = 7;
    this.fromEnemy = false;
    this.projectileType = 'arrow';
    /** @type {number} */
    this.effectDuration = 0;
    /** @type {number} */
    this.effectDamagePerSecond = 0;
    this.life = 1.6;
    /** @type {?string} */
    this.ownerPlayerId = null;
  }

  /**
   * Serializes live projectile state for multiplayer network sync.
   * @return {!Object}
   */
  serializeForNetwork() {
    return {
      'x': Math.round(this.x * 10) / 10,
      'y': Math.round(this.y * 10) / 10,
      'vx': this.vx,
      'vy': this.vy,
      'color': this.color,
      'radius': this.radius,
      'fromEnemy': this.fromEnemy,
      'projectileType': this.projectileType
    };
  }

  /**
   * Reconstructs a Projectile from live multiplayer state.
   * @param {!Object} projectileData
   * @return {!Projectile}
   */
  static deserializeForNetwork(projectileData) {
    const projectile = new Projectile(
      projectileData['x'],
      projectileData['y'],
      projectileData['vx'] ?? 0,
      projectileData['vy'] ?? 0,
      0,
      projectileData['color'] || '#f97316'
    );
    projectile.radius = projectileData['radius'] ?? 7;
    projectile.fromEnemy = Boolean(projectileData['fromEnemy']);
    projectile.projectileType = projectileData['projectileType'] || 'arrow';
    return projectile;
  }
}

export class FloatingText {
  constructor(x, y, text, color, life = 0.9) {
    this.x = x;
    this.y = y;
    this.text = text;
    this.color = color;
    this.life = life;
  }
}
