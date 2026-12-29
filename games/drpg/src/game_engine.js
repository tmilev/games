/**
 * DRPG — GameEngine (coordinates multi-floor simulation via FloorEngine)
 */
import { FloorEngine, STAIRCASE_TRIGGER_RADIUS } from './floor_engine.js';
import { FloorState } from './floor_state.js';
import { DungeonMap, CustomRoomPlacement, MAP_COLS, MAP_ROWS } from './map.js';
import { TILE_SIZE } from './room.js';
import { createEnemy, Player, Enemy } from './entities.js';
import { GameState } from './game_state.js';
import { PseudoRandomGenerator } from './pseudo_random_generator.js';
import { isInFloorRange } from './equipment.js';
import { PlayerAction } from './player_action.js';
import { EngineContext } from './multiplayer_interfaces.js';
import { ENEMY_TYPES } from './data/enemies.js';
import { getLevelSpec } from './data/levels.js';
import { isFeatureUnlockedByQuest } from './data/room_specs.js';
import { QUEST_ARTIFACTS } from './data/quest_artifacts.js';
import { RESET_DUNGEON_COST_GOLD, INN_HEAL_COST_GOLD } from './data/npcs.js';
import { SPELL_TOWN_PORTAL, getSpellStats, countTotalSpellLevels } from './data/spells.js';
import { HERO_QUOTES } from './data/hero_quotes.js';
import { buildTestDungeon, USE_TEST_DUNGEON, TEST_START_LVL } from './test_dungeon.js';
import { buildTutorialDungeon } from './tutorial_dungeon.js';
import { LootItem, rollVaultLoot } from './loot_item.js';
import { getEffectiveStats } from './combat.js';

const MAX_FLOOR_NUMBER = 13;
const PORTAL_TRIGGER_RADIUS = 10;

/**
 * Returns a random walkable tile-center world-space point inside `room` (avoiding solid tiles,
 * blocking objects, and stairs), or null if no eligible tile exists.
 * @param {!DungeonMap} map
 * @param {{ x: number, y: number, w: number, h: number }} room
 * @param {!PseudoRandomGenerator} randomGenerator
 * @return {?{ x: number, y: number }}
 */
function randomWalkablePointInRoom(map, room, randomGenerator) {
  const maxRow = Math.max(room.y + 1, room.y + room.h - 2);
  const maxCol = Math.max(room.x + 1, room.x + room.w - 2);
  for (let attempt = 0; attempt < 20; attempt++) {
    const row = randomGenerator.int(room.y + 1, maxRow);
    const col = randomGenerator.int(room.x + 1, maxCol);
    const tile = map.tiles[row] && map.tiles[row][col];
    if (!tile || tile.isSolid()) {
      continue;
    }
    const x = (col + 0.5) * TILE_SIZE;
    const y = (row + 0.5) * TILE_SIZE;
    if (!isNearStairs(map, x, y)) {
      return { x, y };
    }
  }
  return null;
}

/**
 * Returns true if `(x, y)` is within one tile of either staircase on `map`.
 * @param {!DungeonMap} map
 * @param {number} x
 * @param {number} y
 * @return {boolean}
 */
function isNearStairs(map, x, y) {
  const downStairs = map.stairsPosition;
  const upStairs = map.upStairsPosition;
  const nearDown = downStairs && Math.hypot(x - downStairs.x, y - downStairs.y) < TILE_SIZE;
  const nearUp = upStairs && Math.hypot(x - upStairs.x, y - upStairs.y) < TILE_SIZE;
  return Boolean(nearDown || nearUp);
}

export class GameEngine {
  /**
   * @param {!GameState} state
   * @param {!EngineContext=} context
   */
  constructor(state, context = /** @type {!EngineContext} */ ({})) {
    /** @type {!GameState} */
    this.state = state;
    /** @type {!EngineContext} */
    this.context = context;
    /** @type {!Map<number, !FloorEngine>} */
    this.floorEngines = new Map();
  }

  clear() {
    this.floorEngines.clear();
  }

  /**
   * @param {number} floorNumber
   * @return {!FloorEngine}
   */
  getExistingFloorEngine(floorNumber) {
    if (
      !this.floorEngines.has(floorNumber) ||
      floorNumber < 0 ||
      floorNumber === null ||
      floorNumber === undefined
    ) {
      throw new Error(`Invalid floor number: ${floorNumber}`);
    }
    return this.floorEngines.get(floorNumber);
  }


  /**
   * @return {!Map<number, !Array<!Player>>}
   */
  floorsWithPlayers() {
    const result = new Map();
    for (const p of this.state.players.values()) {
      if (!result.has(p.floor)) {
        result.set(p.floor, []);
      }
      result.get(p.floor).push(p);
    }
    return result;
  }

  /**
   * @return {boolean}
   */
  areAllPlayersInTown() {
    for (const p of this.state.players.values()) {
      if (p.floor !== 0) {
        return false;
      }
    }
    return true;
  }

  /**
   * Resets all dungeon floors (floor > 0) for RESET_DUNGEON_COST_GOLD if all players are in town.
   * @param {!Player} player
   * @return {boolean}
   */
  resetDungeon(player) {
    if (this.state.localPlayerId && player.id !== this.state.localPlayerId) {
      return false;
    }
    if (!isFeatureUnlockedByQuest('leave_town', this.state.unlockedQuests)) {
      if (player.id === this.state.localPlayerId && this.context.addLogMessage) {
        this.context.addLogMessage('Complete the Floor 6 quest with Chronicler Bram to unlock Leave town.', '#f87171');
      }
      return false;
    }
    if (!this.areAllPlayersInTown()) {
      if (player.id === this.state.localPlayerId && this.context.addLogMessage) {
        this.context.addLogMessage('All players must be in town to leave town.', '#f87171');
      }
      return false;
    }
    if (player.gold < RESET_DUNGEON_COST_GOLD) {
      if (player.id === this.state.localPlayerId && this.context.addLogMessage) {
        this.context.addLogMessage(`You need ${RESET_DUNGEON_COST_GOLD} gold to leave town.`, '#f87171');
      }
      return false;
    }
    player.gold -= RESET_DUNGEON_COST_GOLD;
    for (const floorNumber of Array.from(this.state.floorStates.keys())) {
      if (floorNumber > 0) {
        this.state.floorStates.delete(floorNumber);
      }
    }
    for (const floorNumber of Array.from(this.floorEngines.keys())) {
      if (floorNumber > 0) {
        this.floorEngines.delete(floorNumber);
      }
    }
    this.state.townPortals = [];
    if (this.context.onDungeonReset) {
      this.context.onDungeonReset();
    }
    if (this.context.addLogMessage) {
      this.context.addLogMessage(
        `Left town (${RESET_DUNGEON_COST_GOLD}g). All dungeon floors have been reset!`,
        '#a78bfa'
      );
    }
    if (this.context.renderNpcTradeList) {
      this.context.renderNpcTradeList();
    }
    const townEngine = this.floorEngines.get(0);
    if (townEngine) {
      const leaveQuote = HERO_QUOTES['LEAVE_TOWN'];
      townEngine.maybeAddFloatingTextAbovePlayer(player, leaveQuote.format(), leaveQuote.color, 2.5);
      townEngine.maybeUpdateHeadsUpDisplay();
    }
    return true;
  }

  /**
   * Restores a living player in town (floor 0) to full HP for INN_HEAL_COST_GOLD.
   * @param {!Player} player
   * @return {boolean}
   */
  healPlayerInTown(player) {
    if (player.floor !== 0 || player.isDead || player.hp <= 0) {
      return false;
    }
    if (player.gold < INN_HEAL_COST_GOLD) {
      if (player.id === this.state.localPlayerId && this.context.addLogMessage) {
        this.context.addLogMessage(`You need ${INN_HEAL_COST_GOLD} gold to rest at the inn.`, '#f87171');
      }
      return false;
    }
    player.gold -= INN_HEAL_COST_GOLD;
    player.hp = getEffectiveStats(player).maxHp;
    const townEngine = this.floorEngines.get(0);
    if (townEngine) {
      const healQuote = HERO_QUOTES['INN_HEAL'];
      townEngine.maybeAddFloatingTextAbovePlayer(player, healQuote.format(), healQuote.color, 2.5);
      townEngine.maybeUpdateHeadsUpDisplay();
    }
    if (player.id === this.state.localPlayerId && this.context.addLogMessage) {
      this.context.addLogMessage(`Barnaby healed you to full HP (${INN_HEAL_COST_GOLD}g).`, '#22c55e');
    }
    if (this.context.renderNpcTradeList) {
      this.context.renderNpcTradeList();
    }
    return true;
  }

  /**
   * @param {!Player} player
   * @param {!PlayerAction} action
   */
  handlePlayerAction(player, action) {
    if (action.type === 'respawn' && (player.hp <= 0 || player.isDead)) {
      this.respawnPlayerInTown(player);
    } else if (action.type === 'resetDungeon') {
      this.resetDungeon(player);
    } else if (action.type === 'healAtInn') {
      this.healPlayerInTown(player);
    }
  }

  /**
   * @param {!Player} player
   * @param {!Array<!PlayerAction>} actions
   */
  handlePlayerActions(player, actions) {
    for (let i = 0; i < actions.length; i++) {
      this.handlePlayerAction(player, actions[i]);
    }
  }

  /**
   * @param {number} dt
   * @param {!Object<string, !Array<!PlayerAction>>} actionsByPlayerId
   */
  update(dt, actionsByPlayerId) {
    for (const p of this.state.players.values()) {
      this.handlePlayerActions(p, actionsByPlayerId[p.id] || []);
    }

    /** @type {!Map<number, !Array<!Player>>} */
    const floorsToUpdate = this.floorsWithPlayers();
    for (const entry of floorsToUpdate.entries()) {
      const floor = /** @type {number} */ (entry[0]);
      const playersOnFloor = /** @type {!Array<!Player>} */ (entry[1]);
      const floorEngine = this.getExistingFloorEngine(floor);
      floorEngine.updateFloor(dt, actionsByPlayerId, playersOnFloor);
    }

    this.updateTownPortals(dt);

    for (const p of this.state.players.values()) {
      if (p.hp <= 0 || p.isDead) {
        if (!p.isDead) {
          this.handlePlayerDeath(p);
        }
        continue;
      }
      if (p.pendingTownPortal) {
        const portalPosition = p.pendingTownPortal;
        p.pendingTownPortal = null;
        this.openTownPortal(p, portalPosition);
      }
      if (p.stairCooldown > 0) {
        continue;
      }
      if (p.onStaircaseUp) {
        this.ascendStairs(p);
        continue;
      }
      if (p.onStaircaseDown) {
        this.descendStairs(p);
      }
      if (p.stairCooldown <= 0) {
        this.updatePlayerTownPortalTransition(p);
      }
    }

    const localPlayer = this.state.getPlayer();
    const localFloorEngine = this.getExistingFloorEngine(localPlayer.floor);
    localFloorEngine.maybeSetCamera(localPlayer.x, localPlayer.y);
    localFloorEngine.maybeUpdateHeadsUpDisplay();
  }

  /**
   * @param {number} floorNumber
   * @return {!FloorEngine}
   */
  maybeBuildFloorEngine(floorNumber) {
    if (this.floorEngines.has(floorNumber)) {
      return /** @type {!FloorEngine} */ (this.floorEngines.get(floorNumber));
    }
    return this.buildFloorEngine(floorNumber);
  }

  /**
   * Returns how many enemies to spawn in a dungeon room.
   * @param {(!CustomRoomPlacement|null|undefined)} placement
   * @return {number}
   */
  getRoomEnemyCount(placement) {
    if (placement && typeof placement.spec.enemyCount === 'number') {
      return placement.spec.enemyCount;
    }
    return this.state.randomGenerator.int(2, 6);
  }

  /**
   * @param {number} floorNumber
   * @return {!FloorState}
   */
  buildFloorState(floorNumber) {
    if (floorNumber === 1 && this.state.tutorial.active) {
      return buildTutorialDungeon();
    }
    if (floorNumber === MAX_FLOOR_NUMBER && USE_TEST_DUNGEON && TEST_START_LVL === null) {
      return buildTestDungeon();
    }
    const map = new DungeonMap(
      MAP_COLS,
      MAP_ROWS,
      this.state.randomGenerator.int(1, 0x7FFFFFFF),
      this.state.randomGenerator.int(1, 0x7FFFFFFF)
    );
    const levelSpec = getLevelSpec(floorNumber);
    map.generate(floorNumber === 0, Boolean(levelSpec && levelSpec.isFinalFloor), levelSpec, floorNumber);
    const enemies = [];
    const pool = this.getEnemyPoolForFloor(floorNumber);
    const bossConfig = Object.values(ENEMY_TYPES)
      .find((c) => c.isBoss && isInFloorRange(c.floorRange, floorNumber));
    for (let i = 1; i < map.rooms.length; i++) {
      const room = map.rooms[i];
      const placement = map.customRooms.has(room)
        ? map.customRoomPlacements.find((p) => p.room === room)
        : null;
      if (placement && placement.spec.skipRandomEnemies !== false) {
        continue;
      }
      const count = this.getRoomEnemyCount(placement);
      for (let j = 0; j < count; j++) {
        const position = randomWalkablePointInRoom(map, room, this.state.randomGenerator);
        if (!position) {
          continue;
        }
        const kind = pool[Math.floor(Math.random() * pool.length)];
        enemies.push(createEnemy(position.x, position.y, kind, floorNumber));
      }
    }
    if (map.rooms.length > 1 && bossConfig) {
      const lastRoom = map.rooms[map.rooms.length - 1];
      let position = randomWalkablePointInRoom(map, lastRoom, this.state.randomGenerator);
      if (!position) {
        position = {
          x: (lastRoom.x + 1.5) * TILE_SIZE,
          y: (lastRoom.y + 1.5) * TILE_SIZE
        };
      }
      enemies.push(createEnemy(position.x, position.y, bossConfig.kind, floorNumber));
    }
    const loot = [];
    this.populateCustomRooms(map, floorNumber, pool, enemies, loot);
    return new FloorState(map, enemies, [], loot);
  }

  /**
   * Populates all custom room placements on `map` with their guardians, named bosses, and loot.
   * @param {!DungeonMap} map
   * @param {number} floorNumber
   * @param {!Array<string>} pool
   * @param {!Array<!Enemy>} enemies
   * @param {!Array<!LootItem>} loot
   */
  populateCustomRooms(map, floorNumber, pool, enemies, loot) {
    for (let i = 0; i < map.customRoomPlacements.length; i++) {
      this.populateCustomRoom(map.customRoomPlacements[i], floorNumber, pool, enemies, loot);
    }
  }

  /**
   * Returns all non-boss enemy kinds eligible to spawn on `floorNumber`.
   * @param {number} floorNumber
   * @return {!Array<string>}
   */
  getEnemyPoolForFloor(floorNumber) {
    return Object.values(ENEMY_TYPES)
      .filter((c) => !c.isBoss && isInFloorRange(c.floorRange, floorNumber))
      .map((c) => c.kind);
  }

  /**
   * Spawns enemies and loot drops for a single custom room placement's markers.
   * @param {!Object} placement
   * @param {number} floorNumber
   * @param {!Array<string>} pool
   * @param {!Array<!Enemy>} enemies
   * @param {!Array<!LootItem>} loot
   */
  populateCustomRoom(placement, floorNumber, pool, enemies, loot) {
    const markers = placement['markers'] || {};
    const guardianFloor = placement['spec'] && placement['spec']['guardianFloor']
      ? placement['spec']['guardianFloor']
      : floorNumber;
    const guardianPool = guardianFloor === floorNumber
      ? pool
      : this.getEnemyPoolForFloor(guardianFloor);
    for (const markerKey of Object.keys(markers)) {
      this.spawnCustomRoomMarkerGroup(markerKey, markers[markerKey], floorNumber, guardianPool, enemies, loot);
    }
  }

  /**
   * Spawns all entities or drops for one marker key in a custom room.
   * @param {string} markerKey
   * @param {!Array<!Object>} entries
   * @param {number} floorNumber
   * @param {!Array<string>} pool
   * @param {!Array<!Enemy>} enemies
   * @param {!Array<!LootItem>} loot
   */
  spawnCustomRoomMarkerGroup(markerKey, entries, floorNumber, pool, enemies, loot) {
    for (let m = 0; m < entries.length; m++) {
      this.spawnCustomRoomMarker(markerKey, entries[m], floorNumber, pool, enemies, loot);
    }
  }

  /**
   * Spawns the enemy or loot drops for a single custom room marker entry.
   * @param {string} markerKey
   * @param {!Object} marker
   * @param {number} floorNumber
   * @param {!Array<string>} pool
   * @param {!Array<!Enemy>} enemies
   * @param {!Array<!LootItem>} loot
   */
  spawnCustomRoomMarker(markerKey, marker, floorNumber, pool, enemies, loot) {
    const mx = marker['col'] * TILE_SIZE + TILE_SIZE / 2;
    const my = marker['row'] * TILE_SIZE + TILE_SIZE / 2;
    if (markerKey === 'vault_loot') {
      loot.push(...rollVaultLoot(mx, my, this.state.randomGenerator, floorNumber));
    } else if (markerKey.startsWith('spellbook_') || QUEST_ARTIFACTS[markerKey]) {
      loot.push(new LootItem(mx, my, markerKey, 1));
    } else if (markerKey === 'vault_guardian' && pool.length > 0) {
      const kind = pool[Math.floor(Math.random() * pool.length)];
      enemies.push(createEnemy(mx, my, kind, floorNumber));
    } else if (ENEMY_TYPES[markerKey]) {
      enemies.push(createEnemy(mx, my, markerKey, floorNumber));
    }
  }

  /**
   * @param {number} floorNumber
   * @return {!FloorState}
   */
  maybeBuildFloorState(floorNumber) {
    if (this.state.floorStates.has(floorNumber)) {
      return this.state.floorStates.get(floorNumber);
    }
    const floorState = this.buildFloorState(floorNumber);
    this.state.floorStates.set(floorNumber, floorState);
    return floorState;
  }

  /**
   * @param {number} floorNumber
   * @return {!FloorEngine}
   */
  buildFloorEngine(floorNumber) {
    const floorState = this.maybeBuildFloorState(floorNumber);

    let result = new FloorEngine(floorState, this.context);
    this.floorEngines.set(floorNumber, result);
    return result;
  }

  /**
   * Drops all carried inventory and equipped items onto the floor where the hero died.
   * @param {!Player} player
   * @param {!FloorState} deathFloorState
   */
  dropPlayerItemsOnFloor(player, deathFloorState) {
    const deathFloorEngine = this.getExistingFloorEngine(player.floor);
    const getDropPos = () => {
      if (deathFloorEngine) {
        return deathFloorEngine.findWalkableDropPosition(player.x, player.y, 44);
      }
      return { x: player.x, y: player.y };
    };
    const pushItem = (item) => {
      const dropPos = getDropPos();
      const kind = item.slot ? 'equipment' : item.kind;
      const lootDrop = new LootItem(dropPos.x, dropPos.y, kind, 1);
      if (item.slot) {
        lootDrop.equipment = item;
      }
      deathFloorState.loot.push(lootDrop);
    };

    for (const item of player.inventoryData.items) {
      if (item) {
        pushItem(item);
      }
    }
    for (const slot of Object.keys(player.inventoryData.equipped)) {
      const equippedItem = player.inventoryData.equipped[slot];
      if (equippedItem) {
        pushItem(equippedItem);
        player.inventoryData.equipped[slot] = null;
      }
    }
    player.inventoryData.items = [];

    if (deathFloorEngine) {
      deathFloorEngine.maybeRenderInventory();
      deathFloorEngine.maybeUpdateHeadsUpDisplay();
    }
  }

  /**
   * Drops a hero corpse and items on death, then notifies the UI to show the respawn modal.
   * @param {!Player} player
   */
  handlePlayerDeath(player) {
    player.isDead = true;
    player.moveX = 0;
    player.moveY = 0;
    player.moveTarget = null;
    player.isMaintainingDesignatedMoveTarget = false;
    player.framesSinceMoveInput = 0;
    player.isMoving = false;
    const deathFloorState = this.state.getFloorState(player.floor);
    deathFloorState.corpses.push({
      kind: 'hero',
      x: player.x,
      y: player.y,
      facingAngle: player.moveAngle || 0
    });
    this.dropPlayerItemsOnFloor(player, deathFloorState);
    if (player.id === this.state.localPlayerId && this.context.onHeroDied) {
      this.context.onHeroDied(player);
    }
  }

  /**
   * Respawns a dead player in Town (floor 0), resetting level, items, and gold without wiping floors.
   * @param {!Player} player
   */
  respawnPlayerInTown(player) {
    this.maybeBuildFloorEngine(0);
    const townMap = this.state.getFloorState(0).map;
    const startRoom = townMap.rooms[0];
    const townX = startRoom.cx * TILE_SIZE + TILE_SIZE / 2;
    const townY = startRoom.cy * TILE_SIZE + TILE_SIZE / 2;
    const prevLevel = player.level;
    const lostXp = player.xp;
    const lostGold = player.gold;
    const deathFloor = player.floor;
    const prevSpellLevels = countTotalSpellLevels(player.spells.knownSpells, player.spells.spellLevels);
    player.resetForRespawn(townX, townY);
    const nextSpellLevels = countTotalSpellLevels(player.spells.knownSpells, player.spells.spellLevels);
    const lostSpellLevels = Math.max(0, prevSpellLevels - nextSpellLevels);

    if (player.id === this.state.localPlayerId) {
      const townEngine = this.getExistingFloorEngine(0);
      townEngine.maybeSetCamera(player.x, player.y);
      townEngine.maybeUpdateHeadsUpDisplay();
      if (this.context.markMinimapDirty) {
        this.context.markMinimapDirty();
      }
      if (this.context.clearFloatingTexts) {
        this.context.clearFloatingTexts();
      }
      if (this.context.heroQuoteToFloatingText) {
        this.context.heroQuoteToFloatingText(HERO_QUOTES['RESPAWN_IN_TOWN']);
      }
      if (this.context.addLogMessage) {
        const xpText = player.level < prevLevel
          ? `Lost ${lostXp} XP and dropped from level ${prevLevel} to ${player.level}.`
          : `Lost ${lostXp} XP.`;
        const itemsText = `Your items were dropped on floor ${deathFloor}.`;
        const goldText = lostGold > 0
          ? `All ${lostGold} gold was looted by the mobs and is forever lost.`
          : `All gold was looted by the mobs and is forever lost.`;
        const spellText = lostSpellLevels > 0
          ? `Lost ${lostSpellLevels} spell level${lostSpellLevels === 1 ? '' : 's'}.`
          : 'No spell levels were lost.';
        this.context.addLogMessage(`${xpText} ${itemsText} ${goldText} ${spellText}`, '#f87171');
      }
    } else if (this.context.onRemotePlayerFloorChange) {
      this.context.onRemotePlayerFloorChange(player);
    }
  }

  /**
   * Places a player outside the staircase trigger radius (5px past it) on an open adjacent tile.
   * @param {!Player} player
   * @param {!DungeonMap} targetMap
   * @param {{x: number, y: number}} stairsPos
   * @param {number} preferYDir
   */
  placePlayerNearStairs(player, targetMap, stairsPos, preferYDir) {
    const offset = STAIRCASE_TRIGGER_RADIUS + 5;
    const candidates = [
      { x: stairsPos.x, y: stairsPos.y + preferYDir * offset },
      { x: stairsPos.x, y: stairsPos.y - preferYDir * offset },
      { x: stairsPos.x + offset, y: stairsPos.y },
      { x: stairsPos.x - offset, y: stairsPos.y }
    ];
    for (let i = 0; i < candidates.length; i++) {
      const c = candidates[i];
      if (!targetMap.isSolidAtPixel(c.x, c.y)) {
        player.x = c.x;
        player.y = c.y;
        return;
      }
    }
    player.x = stairsPos.x;
    player.y = stairsPos.y;
  }

  /**
   * @param {!Player} player
   */
  ascendStairs(player) {
    if (!player || player.floor === undefined) {
      throw new Error('[GameEngine] ascendStairs: player.floor is undefined', player);
    }
    const targetFloor = player.floor - 1;
    if (targetFloor < 0) {
      console.log("Unexpected ascendStairs at town level.");
      return;
    }
    if (this.state.tutorial.active && targetFloor === 0 && this.context.startNewRun) {
      this.context.startNewRun(false);
      return;
    }
    const targetEngine = this.maybeBuildFloorEngine(targetFloor);
    const targetMap = targetEngine.floorState.map;
    const stairsPosition = targetMap ? targetMap.stairsPosition : null;
    if (!stairsPosition) {
      console.log("Map is missing stairs position.");
      return;
    }

    player.floor = targetFloor;
    player.maxFloorReached = Math.max(player.maxFloorReached || 0, targetFloor);
    player.stairCooldown = 1.0;
    this.placePlayerNearStairs(player, targetMap, stairsPosition, -1);
    player.moveTarget = null;
    const isLocalPlayer = player.id === this.state.localPlayerId;
    if (isLocalPlayer) {
      targetEngine.maybeSetCamera(player.x, player.y);
      targetEngine.maybeUpdateHeadsUpDisplay();
      targetEngine.maybeSaveGame();
      if (this.context.heroQuoteToFloatingText) {
        this.context.heroQuoteToFloatingText(HERO_QUOTES['STAIRS_ASCEND']);
      }
    } else {
      this.context.onRemotePlayerFloorChange(player);
    }
  }

  /**
   * @param {!Player} player
   */
  descendStairs(player) {
    const targetFloor = player.floor + 1;
    if (targetFloor > MAX_FLOOR_NUMBER) {
      console.log('Unexpected descendStairs at bottom floor.');
      return;
    }
    this.maybeBuildFloorEngine(targetFloor);
    const targetEngine = this.getExistingFloorEngine(targetFloor);
    const targetMap = targetEngine.floorState.map;
    const upStairsPosition = targetMap.upStairsPosition;
    if (!upStairsPosition) {
      console.log('Map is missing upStairsPosition.');
      return;
    }

    player.floor = targetFloor;
    player.maxFloorReached = Math.max(player.maxFloorReached || 0, targetFloor);
    player.stairCooldown = 1.0;
    this.placePlayerNearStairs(player, targetMap, upStairsPosition, 1);
    player.moveTarget = null;
    const isLocalPlayer = player.id === this.state.localPlayerId;
    if (isLocalPlayer) {
      targetEngine.maybeSetCamera(player.x, player.y);
      targetEngine.maybeUpdateHeadsUpDisplay();
      if (this.context.heroQuoteToFloatingText) {
        this.context.heroQuoteToFloatingText(HERO_QUOTES['STAIRS_DESCEND']);
      }
    } else {
      this.context.onRemotePlayerFloorChange(player);
    }
  }

  /**
   * Ticks down opening timers on any pending Town Portals.
   * @param {number} dt
   */
  updateTownPortals(dt) {
    if (!this.state.townPortals || this.state.townPortals.length === 0) {
      return;
    }
    for (let i = 0; i < this.state.townPortals.length; i++) {
      const portal = this.state.townPortals[i];
      if ((portal['openTimer'] || 0) > 0) {
        portal['openTimer'] = Math.max(0, portal['openTimer'] - dt);
      }
    }
  }

  /**
   * Opens a Town Portal for `player` at `portalTile` on their current dungeon floor
   * to the fixed Town square spot. Replaces any existing portal owned by `player`.
   * @param {!Player} player
   * @param {{ row: number, col: number }} portalTile
   */
  openTownPortal(player, portalTile) {
    this.maybeBuildFloorEngine(0);
    const townMap = this.state.getFloorState(0).map;
    this.state.townPortals = this.state.townPortals.filter((portal) => portal['ownerId'] !== player.id);

    const squareCenter = townMap.spawnPos || {
      x: townMap.rooms[0].cx * TILE_SIZE + TILE_SIZE / 2,
      y: townMap.rooms[0].cy * TILE_SIZE + TILE_SIZE / 2
    };
    const townX = squareCenter.x;
    const townY = squareCenter.y - TILE_SIZE * 2;
    const dungeonX = portalTile.col * TILE_SIZE + TILE_SIZE / 2;
    const dungeonY = portalTile.row * TILE_SIZE + TILE_SIZE / 2;

    const stats = getSpellStats(SPELL_TOWN_PORTAL, player.spells.getSpellLevel(SPELL_TOWN_PORTAL));
    this.state.townPortals.push({
      'ownerId': player.id,
      'dungeonFloor': player.floor,
      'dungeonX': dungeonX,
      'dungeonY': dungeonY,
      'townX': townX,
      'townY': townY,
      'openTimer': stats.openDuration
    });
    player.stairCooldown = 0.5;
    if (this.context.onTownPortalOpened) {
      this.context.onTownPortalOpened(player.id);
    }
    const floorEngine = this.floorEngines.get(player.floor);
    if (floorEngine) {
      const portalQuote = HERO_QUOTES['TOWN_PORTAL'];
      floorEngine.maybeAddFloatingTextAbovePlayer(player, portalQuote.format(), portalQuote.color, 2.5);
    }
  }

  /**
   * Moves `player` to `(targetX, targetY)` on `targetFloor` and updates camera/HUD or remote listeners.
   * @param {!Player} player
   * @param {number} targetFloor
   * @param {number} targetX
   * @param {number} targetY
   */
  teleportPlayerThroughPortal(player, targetFloor, targetX, targetY) {
    this.maybeBuildFloorEngine(targetFloor);
    const targetEngine = this.getExistingFloorEngine(targetFloor);
    player.floor = targetFloor;
    player.maxFloorReached = Math.max(player.maxFloorReached || 0, targetFloor);
    this.placePlayerNearStairs(player, targetEngine.floorState.map, { x: targetX, y: targetY }, 1);
    player.stairCooldown = 1.0;
    player.moveTarget = null;
    if (player.id === this.state.localPlayerId) {
      targetEngine.maybeSetCamera(player.x, player.y);
      targetEngine.maybeUpdateHeadsUpDisplay();
      if (targetFloor === 0) {
        targetEngine.maybeSaveGame();
      }
    } else if (this.context.onRemotePlayerFloorChange) {
      this.context.onRemotePlayerFloorChange(player);
    }
  }

  /**
   * Returns the index of the Town-side portal `player` is standing on (preferring `player`'s own),
   * or `-1` if none matches.
   * @param {!Player} player
   * @return {number}
   */
  findTownPortalIndexAtTownSpot(player) {
    let matchedIndex = -1;
    for (let i = 0; i < this.state.townPortals.length; i++) {
      const portal = this.state.townPortals[i];
      if ((portal['openTimer'] || 0) > 0) {
        continue;
      }
      if (Math.hypot(player.x - portal['townX'], player.y - portal['townY']) < PORTAL_TRIGGER_RADIUS) {
        matchedIndex = i;
        if (portal['ownerId'] === player.id) {
          break;
        }
      }
    }
    return matchedIndex;
  }

  /**
   * Returns the index of the dungeon-side portal `player` is standing on (preferring `player`'s own),
   * or `-1` if none matches.
   * @param {!Player} player
   * @return {number}
   */
  findTownPortalIndexAtDungeonSpot(player) {
    let matchedIndex = -1;
    for (let i = 0; i < this.state.townPortals.length; i++) {
      const portal = this.state.townPortals[i];
      if ((portal['openTimer'] || 0) > 0) {
        continue;
      }
      if (portal['dungeonFloor'] === player.floor &&
        Math.hypot(player.x - portal['dungeonX'], player.y - portal['dungeonY']) < PORTAL_TRIGGER_RADIUS) {
        matchedIndex = i;
        if (portal['ownerId'] === player.id) {
          break;
        }
      }
    }
    return matchedIndex;
  }

  /**
   * Returns `player` from Town (`floor === 0`) to the dungeon via a matching portal, closing it if owned by `player`.
   * @param {!Player} player
   */
  tryReturnFromTownThroughPortal(player) {
    const matchedIndex = this.findTownPortalIndexAtTownSpot(player);
    if (matchedIndex < 0) {
      return;
    }
    const portal = this.state.townPortals[matchedIndex];
    if (player.id === portal['ownerId']) {
      this.state.townPortals.splice(matchedIndex, 1);
    }
    this.teleportPlayerThroughPortal(player, portal['dungeonFloor'], portal['dungeonX'], portal['dungeonY']);
  }

  /**
   * Sends `player` from a dungeon floor to Town (`floor === 0`) via an open portal on their floor.
   * @param {!Player} player
   */
  tryEnterTownThroughPortal(player) {
    const matchedIndex = this.findTownPortalIndexAtDungeonSpot(player);
    if (matchedIndex < 0) {
      return;
    }
    const portal = this.state.townPortals[matchedIndex];
    this.teleportPlayerThroughPortal(player, 0, portal['townX'], portal['townY']);
  }

  /**
   * Teleports `player` through an active Town Portal if standing on it.
   * Closes the portal when its owner returns through it from Town to the dungeon.
   * @param {!Player} player
   */
  updatePlayerTownPortalTransition(player) {
    if (!this.state.townPortals || this.state.townPortals.length === 0) {
      return;
    }
    if (player.floor === 0) {
      this.tryReturnFromTownThroughPortal(player);
    } else {
      this.tryEnterTownThroughPortal(player);
    }
  }

  /**
   * @param {!Player} player
   * @param {number} [targetX]
   * @param {number} [targetY]
   */
  performCleave(player, targetX, targetY) {
    this.getExistingFloorEngine(player.floor).performCleave(player, targetX, targetY);
  }

  /**
   * @param {!Player} player
   */
  closeNearbyDoors(player) {
    this.getExistingFloorEngine(player.floor).closeNearbyDoors(player);
  }

  /**
   * @param {number} wx
   * @param {number} wy
   * @param {number} maxDist
   * @return {!Enemy|null}
   */
  findEnemyNear(wx, wy, maxDist) {
    return this.getExistingFloorEngine(this.state.getPlayer().floor).findEnemyNear(wx, wy, maxDist);
  }

  /**
   * @param {!Object} state
   * @param {string} localPlayerId
   */
  loadSaveState(state, localPlayerId) {
    this.clear();
    this.state.loadSaveState(state, localPlayerId);
    for (const floor of this.state.floorStates.keys()) {
      this.maybeBuildFloorEngine(floor);
    }
  }

  /**
   * @param {?string} spellId
   * @param {?number=} targetX
   * @param {?number=} targetY
   */
  castSpell(spellId, targetX = null, targetY = null) {
    const player = this.state.getPlayer();
    this.getExistingFloorEngine(player.floor).castSpell(player, spellId, targetX, targetY);
  }

  /**
   * @param {!Player} player
   * @param {string} slot
   */
  unequipSlot(player, slot) {
    this.getExistingFloorEngine(player.floor).unequipSlot(player, slot);
  }

  /**
   * @param {!Player} player
   * @param {number} index
   */
  dropInventoryItem(player, index) {
    this.getExistingFloorEngine(player.floor).dropInventoryItem(player, index);
  }

  /**
   * @param {!Player} player
   * @param {number} amount
   * @return {boolean}
   */
  dropGold(player, amount) {
    return this.getExistingFloorEngine(player.floor).dropGold(player, amount);
  }

  /**
   * @param {!Player} player
   * @param {number} index
   */
  destroyInventoryItem(player, index) {
    this.getExistingFloorEngine(player.floor).destroyInventoryItem(player, index);
  }

  /**
   * @param {!Player} player
   * @param {number} catalogIndex
   * @return {boolean}
   */
  buyShopItem(player, catalogIndex) {
    return this.getExistingFloorEngine(player.floor).buyShopItem(player, catalogIndex);
  }

  /**
   * @param {!Player} player
   * @param {number} index
   * @return {boolean}
   */
  sellInventoryItem(player, index) {
    return this.getExistingFloorEngine(player.floor).sellInventoryItem(player, index);
  }

  /**
   * @param {!Player} player
   * @param {number} index
   */
  consumeInventoryItem(player, index) {
    this.getExistingFloorEngine(player.floor).consumeInventoryItem(player, index);
  }

  /**
   * @param {!Player} player
   */
  drinkPotion(player) {
    this.getExistingFloorEngine(player.floor).drinkPotion(player);
  }
}
