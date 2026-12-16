/**
 * DRPG — FloorState (pure per-floor state)
 */
export class FloorState {
  constructor(map = null, enemies = [], corpses = [], loot = []) {
    this.map = map;
    this.enemies = enemies;
    this.corpses = corpses;
    this.loot = loot;
    this.floatingTexts = [];
    this.novaEffects = [];
  }
}
