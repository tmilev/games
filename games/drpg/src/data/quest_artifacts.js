/**
 * DRPG — Quest Artifact Definitions (pure data)
 * Non-equippable, indestructible quest items.
 */

/**
 * @typedef {{
 *   id: string,
 *   kind: string,
 *   name: string,
 *   icon: string,
 *   indestructible: boolean,
 *   description: string
 * }}
 */
export let QuestArtifact;

/**
 * @const {!Object<string, !QuestArtifact>}
 */
export const QUEST_ARTIFACTS = {
  emini_crystal: {
    id: 'emini_crystal',
    kind: 'emini_crystal',
    name: 'Emini Resonance Crystal',
    icon: 'emini_crystal.png',
    indestructible: true,
    description: 'A humming crystal infused with pure Emini—proof the Master Craftsman mastered its cadence.'
  },
  ember_core: {
    id: 'ember_core',
    kind: 'ember_core',
    name: 'Cinderheart Core',
    icon: 'ember_core.png',
    indestructible: true,
    description: 'A searing ember-glass crucible shaped by the Daughter of Ember—its heat never fades.'
  },
  venom_vial: {
    id: 'venom_vial',
    kind: 'venom_vial',
    name: 'Blighted Alembic',
    icon: 'venom_vial.png',
    indestructible: true,
    description: 'A sealed emerald alembic brewed by the Daughter of Blight—its vapors still coil inside.'
  },
  sanctum_key: {
    id: 'sanctum_key',
    kind: 'sanctum_key',
    name: 'Sanctum Vault Key',
    icon: 'sanctum_key.png',
    indestructible: true,
    description: 'A blackened-brass key etched with Emini wards, wrested from the Corrupt Apprentice.'
  }
};
