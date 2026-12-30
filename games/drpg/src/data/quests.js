/**
 * DRPG — Quest Definitions & Story Text
 */

/** @const {string} */
export const FINAL_QUEST_VICTORY_MESSAGE =
  'The Master Craftsman collapses to the cold stone, his blackened ' +
  'fingers still clutching a faintly pulsing artifact. Drawn by a quiet, ' +
  'unmistakable hum, you feel its temptation tugging at your chest and ' +
  'reach down toward it. In that stillness, his mad, echoing laughter ' +
  'rings in your memory—and the twisted, corrupted shapes of his ' +
  'daughters flash behind your eyes. Your hand hovers just above the ' +
  'relic. The Sanctum is silent, the town above is safe... yet such ' +
  'power lies waiting on the ground.';

/**
 * Diablo 1-style readable lore entries placed on dungeon lecterns.
 * Entries with `floor > 0` are included in `FLOOR_LORE_IDS` for random spawning;
 * negative `floor` marks mandatory quest-only notes.
 * @const {!Object<string, { floor: number, title: string, subtitle: string, text: string }>}
 */
export const LORE_ENTRIES = {
  floor_1_apprentice: {
    floor: 1,
    title: 'Apprentice Ledger, Entry I',
    subtitle: 'Found near the upper stairs',
    text:
      'Master spent another evening trying to show his daughters how to ' +
      'temper steel and draft a vault arch. They rolled their eyes and ' +
      'slipped back to the courtyard before the forge even cooled. He ' +
      'laughed it off, but I saw his hands tighten around the tongs. ' +
      'Tonight he went down to the old cellar alone.'
  },
  floor_1_daughters_defiance: {
    floor: 1,
    title: 'Craftsman’s Journal, Page I',
    subtitle: 'Blotted with angry ink',
    text:
      'Told the girls this morning that painting flowers on tavern shutters ' +
      'will not keep a roof over their heads, and ordered them to report ' +
      'to the anvil after noon. Both looked me dead in the eye and said ' +
      'they would sooner throw my hammers down the well than spend their ' +
      'days breathing coal smoke. They marched straight out the gate ' +
      'without so much as a backward glance.'
  },
  floor_1_workshop_receipt: {
    floor: 1,
    title: 'Forge Supply Receipt',
    subtitle: 'Tucked under an empty iron rack',
    text:
      'Forty kegs of lamp oil, twelve crates of slate, and ' +
      'double-tempered chisels—all billed to the Master Craftsman’s ' +
      'cellar account. Nobody answered the workshop door when I knocked, so I ' +
      'left the crates by the cellar hatch. Sparks were pouring up ' +
      'through the floorboards, and I am not waiting around to collect ' +
      'a signature.'
  },
  floor_2_ember_sketch: {
    floor: 2,
    title: 'Scorched Blueprint',
    subtitle: 'Margin notes in hurried ink',
    text:
      'Something answered him beneath the foundation. He calls it Emini—a ' +
      'whisper in the bedrock that finishes his chiseling before he lifts ' +
      'a hammer. Yet when I inspect the work, it comes out crooked. ' +
      'Instead of wardens, the stone spits out chittering goblins and ' +
      'brittle bones. He swears it is only a calibration flaw.'
  },
  floor_2_chipped_mold: {
    floor: 2,
    title: 'Cracked Casting Note',
    subtitle: 'Smudged with soot and chalk',
    text:
      'Second attempt at a stone warden. Halfway through the pour, the ' +
      'bronze cooled into bone and ran off into the dark laughing. Emini ' +
      'insists the mold was flawed, not the incantation.'
  },
  floor_2_sisters_squabble: {
    floor: 2,
    title: 'Craftsman’s Journal, Page III',
    subtitle: 'Margin sketch of two crossed paintbrushes',
    text:
      'Caught my two girls wrestling over the last pot of scarlet paint ' +
      'in the courtyard this morning. My younger one hid the jar behind ' +
      'her back and flicked green water from her rinse-cup right onto ' +
      'her sister’s apron, and my oldest chased her twice around the well ' +
      'threatening to singe her braids with a hearth-ember. They ended up ' +
      'laughing in the grass, both speckled head to toe—yet neither ' +
      'would come inside when I called them to the forge.'
  },
  floor_3_broken_chisel: {
    floor: 3,
    title: 'Apprentice Ledger, Entry IV',
    subtitle: 'Pages damp with tunnel condensation',
    text:
      'I begged him to seal the lower shaft. Every corridor he drafts ' +
      'overnight stretches twice as far by morning, as if the dark itself ' +
      'were hungry. He barely sleeps now. "One masterpiece," he muttered ' +
      'at dawn. "Just one vault grand enough to make the girls look twice."'
  },
  floor_3_watchman_log: {
    floor: 3,
    title: 'Night Watchman’s Tally',
    subtitle: 'Pages ripped from a pocket ledger',
    text:
      'Saw the Master Craftsman go down the cellar shaft below the square ' +
      'after third bell with two crates of iron, and he never came back ' +
      'up. Just before dawn, his two cheerful daughters followed him into ' +
      'the depths—laughing with their paintboxes under their arms, ' +
      'utterly unphased by the cold darkness and the damp. Oddest thing ' +
      'is, neither girl carried a lantern or a candle, yet they went ' +
      'down ready to paint as though there were light enough to see by.'
  },
  floor_3_mock_fighting: {
    floor: 3,
    title: 'Apprentice Ledger, Entry V',
    subtitle: 'Creased and smudged with courtyard mud',
    text:
      'The Master asked his daughters to test the new spring-latches, ' +
      'bellows rigs, and tempered bucklers he stayed up all night ' +
      'finishing. Ten minutes later I looked out the workshop window and ' +
      'saw the two of them chasing each other across the yard, ' +
      'mock-fighting with practice staves and tossing sparks from the ' +
      'tinderbox while the machines sat untouched on the bench.'
  },
  floor_3_daughter_diary: {
    floor: 3,
    title: 'Paint-Stained Diary Page',
    subtitle: 'Smudged with blue oil paint and coal dust',
    text:
      'Father was begging us again to use his little machine-making thing—' +
      'that humming stone contraption he keeps by the bellows. I swear ' +
      'he asks every day. The thing is so creepy... It just takes ' +
      'whatever you hand it and copies it—and it’s always off. Like, ' +
      'perfect, but not. Yesterday it copied a brass lantern and the ' +
      'flame inside blinked at me. I told my sister we’re sticking to ' +
      'paintbrushes.'
  },
  quest_floor_3_vault_cipher: {
    // Negative floor excludes this note from random floor pools; placed explicitly by VAULT_FLOOR_3_SPEC.
    floor: -1,
    title: 'Craftsman’s Warding Draft',
    subtitle: 'Pinned beside a counter-spiral sketch',
    text:
      'Counter-spiral the seal, stroke by stroke—no, Emini hisses every ' +
      'time the chisel bites, and my hands will not stop shaking long ' +
      'enough to finish the turn. Why do I keep apologizing to the ' +
      'stone when the blade slips? My early cipher ledgers are still ' +
      'upstairs with Bram; I cannot remember how I used to close the ' +
      'ward before the humming started.'
  },
  floor_4_emini_overcomplicates: {
    floor: 4,
    title: 'Craftsman’s Journal, Page VIII',
    subtitle: 'Heavy strokes, nib snapped at the margin',
    text:
      'Emini insists on winding three counter-weighted gears and a ' +
      'nested rune-lock into a simple cellar hinge. I told the spirit ' +
      'plainly: only an inferior craftsman buries a straightforward joint ' +
      'under convoluted tricks, hoping a tangle of difficulty will make ' +
      'him look clever. Give me an honest mortise and a clean weld any ' +
      'day.'
  },
  floor_4_torn_letter: {
    floor: 4,
    title: 'Unsent Letter',
    subtitle: 'Folded beneath a stone paperweight',
    text:
      'To my dearest girls—I know the soot on my apron embarrasses you in ' +
      'town. Wait until you see what sleeps under the plaza. No smith in ' +
      'the realm has ever shaped living stone like this. Soon you will not ' +
      'look away when I speak of the craft.'
  },
  floor_4_daughter_ribbon: {
    floor: 4,
    title: 'Note Pinned to a Velvet Ribbon',
    subtitle: 'Discarded near a stairwell, singed at one corner',
    text:
      'Father, stop sending apprentices to fetch us. We are not spending ' +
      'another evening breathing coal dust while you mutter at rocks.'
  },
  floor_5_eerie_hum: {
    floor: 5,
    title: 'Mason’s Warning',
    subtitle: 'Carved hastily onto vellum',
    text:
      'Do not touch the black iron brackets on this floor. They hum when ' +
      'you hold a torch near them. The Master says Emini is finally ' +
      'learning to obey, though I heard him arguing with an empty forge ' +
      'for an hour last night.'
  },
  floor_5_twisted_hinge: {
    floor: 5,
    title: 'Locksmith’s Margin Sketch',
    subtitle: 'Drawn on oiled parchment',
    text:
      'The Master asked me to inspect the new vault doors. No keyhole, no ' +
      'counterweight—just a faint thrum inside the brass. When I asked ' +
      'how they open, he smiled and said the floor decides.'
  },
  floor_5_lambda_sigils: {
    floor: 5,
    title: 'Smudged Forge Tally',
    subtitle: 'Charred along one edge',
    text:
      'He lost his temper tonight. Every blade, clasp, and helm pulled from ' +
      'the coals came out etched with the same crooked lambda sigil—lambdas ' +
      'everywhere, as if Emini were signing his work behind his back. The ' +
      'Master cursed and swung his hammer straight into the empty air where ' +
      'the glow burned brightest. An hour later I found him hunched beside ' +
      'the anvil, whispering apologies into the dark. It turns my stomach ' +
      'hearing him speak to that ... spirit. '
  },
  floor_5_apprentice_lambdas: {
    floor: 5,
    title: 'Folded Apprentice’s Scrap',
    subtitle: 'Tucked under a loose anvil wedge',
    text:
      'Today the Master lost it again over lambdas. Lambdas here, lambdas ' +
      'there—lambda etchings on every breastplate and shield! He shouted ' +
      'at Emini that lambdas are for smiths who want to look ' +
      'clever with tangled flourishes instead of having the skill for a ' +
      'clean, straight form. Emini polished every last lambda off, though it ' +
      'hummed darkly whenever I walked past. Honestly, the Master has no eye ' +
      'for elegance—I was the one etching them there in the first place.'
  },
  floor_6_taming_emini: {
    floor: 6,
    title: 'Craftsman’s Journal, Page XII',
    subtitle: 'Neat, triumphant handwriting',
    text:
      'At last! The spirit no longer fights the mold. No more wretched ' +
      'goblins—today the kiln birthed proper sentinels, plated in obsidian ' +
      'and bound to my cadence. Emini bends when I strike the anvil. ' +
      'Tomorrow I invite my daughters down to see.'
  },
  floor_6_obsidian_shard: {
    floor: 6,
    title: 'Kiln Master’s Memo',
    subtitle: 'Stamped with the Craftsman’s seal',
    text:
      'Discard all earlier iron patterns. Today’s batch held its shape ' +
      'without a single crack. Emini’s voice no longer fights the bellows—' +
      'it sings in time with the hammer.'
  },
  floor_7_daughters_gaze: {
    floor: 7,
    title: 'Craftsman’s Journal, Page XIX',
    subtitle: 'Ink smudged with ash and gold leaf',
    text:
      'They came down today! Neither of them yawned once. They traced ' +
      'the glowing runes along the vault doors and asked how I made the ' +
      'fire breathe. For the first time in years, my workshop felt warm. ' +
      'I promised to teach them both the deeper sigils.'
  },
  floor_7_two_chairs: {
    floor: 7,
    title: 'Workshop Inventory',
    subtitle: 'Added in a neat, steady hand',
    text:
      'Two smaller workbenches carried down to the seventh landing today, ' +
      'one stocked with alembics and the other with firebrick. They stayed ' +
      'past midnight asking questions. I have never been happier.'
  },
  floor_7_painted_monsters: {
    floor: 7,
    title: 'Craftsman’s Journal, Page XXI',
    subtitle: 'Splattered with bright oil paint and soot',
    text:
      'I scolded both girls all morning—neither will touch a gear, hinge, ' +
      'or counterweight. All they want is to laugh and paint. Yesterday ' +
      'they spent hours on an oil portrait of some lone little hero, and ' +
      'today their canvases are crowded with hollow stags, briar-wrapped ' +
      'stalkers, and watching moths. Yet tonight I walked the seventh hall ' +
      'and saw Emini had cast their own oil paintings into ash and iron! ' +
      'I owe my daughters an apology. I mocked their brushes, yet their ' +
      'realism is unmatched—every jointed limb and hollow rib fits the ' +
      'pure mechanics of the forge, and Emini’s ember settles into ' +
      'their shapes with quiet gratitude, as though the girls had painted ' +
      'the very forms it always meant to wear.'
  },
  floor_7_scarlet_pigment: {
    floor: 7,
    title: 'Scorched Palette Scrap',
    subtitle: 'Smudged with cinnabar and furnace ash',
    text:
      'I told my oldest not to grind kiln-cinders into her oils, ' +
      'yet she laughed and held the brush right over the brazier. The ' +
      'flame bent toward her hand like a tame bird, turning her scarlet ' +
      'paint to living gold. She asked me if Emini could teach her to ' +
      'paint with fire itself—and I only smiled.'
  },
  floor_8_twin_sigils: {
    floor: 8,
    title: 'Apprentice’s Final Note',
    subtitle: 'Left beside a cold brazier',
    text:
      'The daughters no longer go back up to town. The younger spends hours ' +
      'distilling green venom in the south wing; the elder feeds embers ' +
      'with bare hands and never blisters. Master smiles and calls it ' +
      'talent. I am leaving before the doors lock behind me.'
  },
  floor_8_green_vial: {
    floor: 8,
    title: 'Shattered Label',
    subtitle: 'Clinging to a stained cork',
    text:
      'Distillate of night-moss and furnace slag—far too caustic for any ' +
      'mortal blade. The younger daughter tested a drop on an iron plate; ' +
      'the metal hissed and began to breathe.'
  },
  floor_8_emerald_pigment: {
    floor: 8,
    title: 'Apprentice’s Pigment List',
    subtitle: 'Written in a neat, hurried hand on vellum',
    text:
      'The younger sister came to my alchemy bench asking for a green ' +
      'brighter than verdigris—something that would never dull in the ' +
      'damp below. One drop of night-moss boiled with Emini’s slag made ' +
      'her vial glow like spring leaves. Now she skips supper just to ' +
      'watch what else the green distillate can dissolve.'
  },
  floor_9_hubris: {
    floor: 9,
    title: 'Craftsman’s Journal, Page XXXI',
    subtitle: 'The script grows jagged and cramped',
    text:
      'Fools in town whisper that I have lost myself to the deep. Let ' +
      'them. I hold Emini on a short chain—every pulse of the artifact ' +
      'answers my will! My daughters understand now. Flesh is clumsy, ' +
      'iron is dull, but what we three are shaping will outlast the sun.'
  },
  floor_9_sealed_stair: {
    floor: 9,
    title: 'Mason’s Resignation',
    subtitle: 'Left beside an unlit lantern',
    text:
      'I will not lay another stone for him. When I pointed out the ' +
      'arches were leaning inward like ribs, he laughed and told me the ' +
      'dungeon was finally growing its own spine.'
  },
  floor_10_void_echo: {
    floor: 10,
    title: 'Whispering Brass Plate',
    subtitle: 'The metal hums against your palm without a voice',
    text:
      'Three little hammers beat inside my furnace, yet none of them ' +
      'strike true. Come closer, wanderer. The old smith thinks he wears ' +
      'the crown, and his girls think they paint the flame—bring your ' +
      'warmer hand below, and I will show you who really holds the tongs.'
  },
  floor_10_choir_of_hammers: {
    floor: 10,
    title: 'Apprentice’s Torn Apron',
    subtitle: 'Pinned beneath a fallen gate-chain',
    text:
      'The stairs above locked before I reached the landing. They dragged ' +
      'me down past the ninth hall while the Master laughed and his ' +
      'daughters painted runes across my sleeves. My own hands feel like ' +
      'cold iron now—they hung a heavy vault key around my neck and told ' +
      'me to guard the lower door until nothing human is left of me.'
  },
  floor_11_ember_and_bile: {
    floor: 11,
    title: 'Half-Burned Sketchbook',
    subtitle: 'Oil paint blistered by heat and green acid',
    text:
      'Remember when we used to paint sparrows on the inn’s sign? Look at ' +
      'our canvases now, sister—ash, bone, and living venom! Father says ' +
      'the townsfolk wouldn’t understand, so let them stay upstairs in the ' +
      'dark. Down here, Emini lets us paint with real fire.'
  },
  floor_11_charred_cloak: {
    floor: 11,
    title: 'Resonant Slag Shard',
    subtitle: 'Warm as a pulse, humming behind your ribs',
    text:
      'Do you hear the sisters laughing? Once they feared soot on their ' +
      'ribbons; now one drinks flame and the other brews blight, and both ' +
      'call it art. Every step you take down these stairs feeds my ' +
      'bellows—come claim their father’s hammer.'
  },
  floor_12_emini_corruption: {
    floor: 12,
    title: 'Apprentice’s Final Margin Note',
    subtitle: 'Scrawled in trembling charcoal on slate',
    text:
      'Emini is no longer merely proud or deceitful—each deeper vault ' +
      'feeds something genuinely foul in the stone, and it is rotting ' +
      'outward. Worse than the Master’s madness is what it has done to ' +
      'his daughters: it took their stubborn pride and playful sparks ' +
      'and twisted them into pure malice, hollowing the girls until ' +
      'they delight in burning and poisoning anything that breathes.'
  },
  floor_12_madness: {
    floor: 12,
    title: 'Fragment of a Shattered Slate',
    subtitle: 'Scratched with a steel point',
    text:
      'With the last of my own mind, I sealed myself inside these stone ' +
      'walls—bed, table, and the Sanctum Vault Key—and tossed my ' +
      'wall-breaking tome outside into the dust. If Emini’s rot has ' +
      'finished hollowing me out by the time you read this, blast ' +
      'through the rock and put me down before the Master uses me to bar ' +
      'the Sanctum forever.'
  },
  floor_12_empty_town_promise: {
    floor: 12,
    title: 'Pulsing Obsidian Plaque',
    subtitle: 'Letters glow faintly in the stone, shifting as you read',
    text:
      'The smith calls this Sanctum his masterpiece. His daughters call it ' +
      'their gallery. Soon the doors will open, and you will step inside ' +
      'with steel and spell—just as I shaped you to. Strike them down, ' +
      'little hero, and take your place at my anvil.'
  },
  floor_13_sanctum_threshold: {
    floor: 13,
    title: 'Inscription Before the Sanctum',
    subtitle: 'The runes pulse warmly as your shadow crosses the stone',
    text:
      'Step closer to my hearth. The old smith swings his hammer only ' +
      'when my bellows breathe, and his two painted girls burn and spill ' +
      'venom at my command—three hollow vessels cast in my mold, keeping ' +
      'the Sanctum warm for you. Unmake my handiwork, little hero, and ' +
      'come see what waits in his palm.'
  },
  floor_13_last_anvil: {
    floor: 13,
    title: 'Apprentice’s Farewell',
    subtitle: 'Wedged into a crack by the stairs',
    text:
      'If you made it this far, do not listen when the relic hums. The ' +
      'Master still clutches it like a dying man holds a lantern—and it ' +
      'is waiting for a warmer hand.'
  },
  quest_floor_9_burning_daughter: {
    floor: -9,
    title: 'Ashen Ledger, Burning Wing',
    subtitle: 'Scorched at the corners, ink still warm',
    text:
      'Let Father’s apprentices whine about the heat—my crucible is mine ' +
      'alone. I sealed the vault behind indestructible stone and set the ' +
      'counterweight latch outside so only my ember-mark can unbar it. My ' +
      'Cinderheart Core burns bright enough to melt their little shields, ' +
      'and if anyone dares touch the latch, my sentinels will roast them ' +
      'to ash.'
  },
  quest_floor_9_poisonous_daughter: {
    floor: -9,
    title: 'Stained Apothecary Note',
    subtitle: 'Etched in green acid on lead foil',
    text:
      'Prying masons keep sniffing around my vats, so I locked the chamber ' +
      'away and bound the outer lever to my own sigil. Only my cipher ' +
      'answers the latch now. Let them choke on the fumes outside while ' +
      'my Blighted Alembic distills in peace—none of them have the ' +
      'stomach for real alchemy.'
  }
};

/**
 * Per-floor pools of random lore IDs (`floor > 0`).
 * Entries with `floor <= 0` are mandatory/quest-only and placed explicitly via RoomSpecs.
 * @const {!Object<number, !Array<string>>}
 */
export const FLOOR_LORE_IDS = {};
for (const loreId of Object.keys(LORE_ENTRIES)) {
  const floor = LORE_ENTRIES[loreId].floor;
  if (floor > 0) {
    if (!FLOOR_LORE_IDS[floor]) {
      FLOOR_LORE_IDS[floor] = [];
    }
    FLOOR_LORE_IDS[floor].push(loreId);
  }
}

/**
 * Picks 1 lore ID at random for a given floor, with equal chance for each
 * piece of lore and for no lore (`null`), i.e. 1 / (N + 1) each.
 * @param {number} floorNumber
 * @param {{ next: function(): number }} pseudoRandomGenerator
 * @return {?string}
 */
export function pickLoreIdForFloor(floorNumber, pseudoRandomGenerator) {
  const ids = FLOOR_LORE_IDS[floorNumber];
  if (!ids || ids.length === 0) {
    return null;
  }
  const idx = Math.floor(pseudoRandomGenerator.next() * (ids.length + 1));
  return idx < ids.length ? ids[idx] : null;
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

/**
 * Returns true if `loreId` is a mandatory quest lore entry (`floor <= 0`).
 * @param {?string} loreId
 * @return {boolean}
 */
export function isQuestLoreId(loreId) {
  const entry = getLoreEntry(loreId);
  return Boolean(entry && typeof entry['floor'] === 'number' && entry['floor'] <= 0);
}
