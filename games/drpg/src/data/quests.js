/**
 * DRPG — Quest Definitions & Story Text
 */

/** @const {string} */
export const FINAL_QUEST_VICTORY_MESSAGE =
  "The Master Craftsman collapses to the cold stone, his blackened fingers still clutching a faintly pulsing artifact. " +
  "Drawn by a quiet, unmistakable hum, you feel its temptation tugging at your chest and reach down toward it. " +
  "In that stillness, his mad, echoing laughter rings in your memory—and the twisted, corrupted shapes of his daughters flash behind your eyes. " +
  "Your hand hovers just above the relic. The Sanctum is silent, the town above is safe... yet such power lies waiting on the ground.";

/**
 * Diablo 1-style readable lore entries placed on dungeon pedestals.
 * @const {!Object<string, { title: string, subtitle: string, text: string }>}
 */
export const LORE_ENTRIES = {
  floor_1_apprentice: {
    title: 'Apprentice Ledger, Entry I',
    subtitle: 'Found near the upper stairs',
    text:
      'Master spent another evening trying to show his daughters how to temper steel and draft a vault arch. ' +
      'They rolled their eyes and slipped back to the courtyard before the forge even cooled. ' +
      'He laughed it off, but I saw his hands tighten around the tongs. Tonight he went down to the old cellar alone.'
  },
  floor_2_ember_sketch: {
    title: 'Scorched Blueprint',
    subtitle: 'Margin notes in hurried ink',
    text:
      'Something answered him beneath the foundation. He calls it Emini—a whisper in the bedrock that finishes his chiseling before he lifts a hammer. ' +
      'Yet the work comes out crooked. Instead of wardens, the stone spits out chittering goblins and brittle bones. ' +
      'He swears it is only a calibration flaw.'
  },
  floor_3_broken_chisel: {
    title: 'Apprentice Ledger, Entry IV',
    subtitle: 'Pages damp with tunnel condensation',
    text:
      'I begged him to seal the lower shaft. Every corridor he drafts overnight stretches twice as far by morning, as if the dark itself were hungry. ' +
      'He barely sleeps now. "One masterpiece," he muttered at dawn. "Just one vault grand enough to make the girls look twice."'
  },
  floor_4_torn_letter: {
    title: 'Unsent Letter',
    subtitle: 'Folded beneath a stone paperweight',
    text:
      'To my dearest girls—I know the soot on my apron embarrasses you in town. ' +
      'Wait until you see what sleeps under the plaza. No smith in the realm has ever shaped living stone like this. ' +
      'Soon you will not look away when I speak of the craft.'
  },
  floor_5_eerie_hum: {
    title: 'Mason’s Warning',
    subtitle: 'Carved hastily onto vellum',
    text:
      'Do not touch the black iron brackets on this floor. They hum when you hold a torch near them. ' +
      'The Master says Emini is finally learning to obey, though I heard him arguing with an empty forge for an hour last night.'
  },
  floor_6_taming_emini: {
    title: 'Craftsman’s Journal, Page XII',
    subtitle: 'Neat, triumphant handwriting',
    text:
      'At last! The spirit no longer fights the mold. No more wretched goblins—today the kiln birthed proper sentinels, ' +
      'plated in obsidian and bound to my cadence. Emini bends when I strike the anvil. Tomorrow I invite my daughters down to see.'
  },
  floor_7_daughters_gaze: {
    title: 'Craftsman’s Journal, Page XIX',
    subtitle: 'Ink smudged with ash and gold leaf',
    text:
      'They came down today! Neither of them yawned once. They traced the glowing runes along the vault doors and asked how I made the fire breathe. ' +
      'For the first time in years, my workshop felt warm. I promised to teach them both the deeper sigils.'
  },
  floor_8_twin_sigils: {
    title: 'Apprentice’s Final Note',
    subtitle: 'Left beside a cold brazier',
    text:
      'The daughters no longer go back up to town. The elder spends hours distilling green venom in the south wing; ' +
      'the younger feeds embers with bare hands and never blisters. Master smiles and calls it talent. I am leaving before the doors lock behind me.'
  },
  floor_9_hubris: {
    title: 'Craftsman’s Journal, Page XXXI',
    subtitle: 'The script grows jagged and cramped',
    text:
      'Fools in town whisper that I have lost myself to the deep. Let them. I hold Emini on a short chain—every pulse of the artifact answers my will! ' +
      'My daughters understand now. Flesh is clumsy, iron is dull, but what we three are shaping will outlast the sun.'
  },
  floor_10_void_echo: {
    title: 'Cracked Tablet',
    subtitle: 'Warm to the touch',
    text:
      'Three voices echo down the stairwell now—one heavy and booming like a bellows, two sharp and laughing in unison. ' +
      'Anyone who wanders past the tenth landing does not climb back up.'
  },
  floor_11_ember_and_bile: {
    title: 'Scout’s Last Report',
    subtitle: 'Stained with soot and green ichor',
    text:
      'The air down here burns the throat and curdles potions in the pack. ' +
      'I caught a glimpse of the daughters near the lower arch—cloaks billowing, eyes lit like furnace coals. They are not apprentices anymore.'
  },
  floor_12_madness: {
    title: 'Fragment of a Shattered Slate',
    subtitle: 'Scratched with a steel point',
    text:
      'No words left to reach them. The Master laughs at nothing and calls Emini his crown. ' +
      'Below this stair lies the Sanctum, sealed until the floor’s guardians fall. Strike hard—there is no one left inside to save.'
  },
  floor_13_sanctum_threshold: {
    title: 'Inscription Before the Sanctum',
    subtitle: 'Etched into indestructible stone',
    text:
      'Here ends the Craft. A father’s pride, two daughters’ curiosity, and a relic that never learned to sleep. ' +
      'Clear the halls to break the seal—and beware what still pulses in his hand when he falls.'
  }
};

/** @const {!Object<number, string>} */
export const FLOOR_LORE_IDS = {
  1: 'floor_1_apprentice',
  2: 'floor_2_ember_sketch',
  3: 'floor_3_broken_chisel',
  4: 'floor_4_torn_letter',
  5: 'floor_5_eerie_hum',
  6: 'floor_6_taming_emini',
  7: 'floor_7_daughters_gaze',
  8: 'floor_8_twin_sigils',
  9: 'floor_9_hubris',
  10: 'floor_10_void_echo',
  11: 'floor_11_ember_and_bile',
  12: 'floor_12_madness',
  13: 'floor_13_sanctum_threshold'
};

/**
 * Returns the lore ID for a given dungeon floor, or null if none.
 * @param {number} floorNumber
 * @return {?string}
 */
export function getLoreIdForFloor(floorNumber) {
  return FLOOR_LORE_IDS[floorNumber] || null;
}

/**
 * Looks up a lore entry by ID.
 * @param {?string} loreId
 * @return {?{ title: string, subtitle: string, text: string }}
 */
export function getLoreEntry(loreId) {
  if (!loreId) {
    return null;
  }
  return LORE_ENTRIES[loreId] || null;
}
