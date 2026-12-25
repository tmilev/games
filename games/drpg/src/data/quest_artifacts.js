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
  }
};
