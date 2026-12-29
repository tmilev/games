/**
 * DRPG — Town NPC Dialogue Trees
 */

export const NPC_DIALOGUES = {
  shopkeeper_buy: {
    start: 'root',
    nodes: {
      'root': {
        text: 'Welcome! Fresh potions brewed this morning. What brings you by?',
        choices: [
          { label: 'Any survival tips?', next: 'tips' },
          { label: 'Where do you get these potions?', next: 'alchemy' },
          { label: 'Seen anyone interesting?', next: 'rumors' }
        ]
      },
      'tips': {
        text: 'Bind Q for Health and R for Mana—1 and 2 also work! If a ' +
          'ranged monster ducks around a corner, try Dig or Frost Nova.',
        choices: [
          { label: 'Good to know! What about potions?', next: 'alchemy' },
          { label: 'Back', next: 'root' }
        ]
      },
      'alchemy': {
        text: 'Moonpetal moss for mana, crimson berries for health—Barnaby ' +
          'keeps buying my potions just to pour them into his stew!',
        choices: [
          { label: 'Wait, Barnaby cooks with potions?', next: 'stew' },
          { label: 'Back', next: 'root' }
        ]
      },
      'stew': {
        text: 'He swears it cures dungeon fatigue. Honestly, it glows a ' +
          'little, and the smell... well, I stick to bread. The ale is ' +
          'great, though!',
        choices: [
          { label: 'Haha, back', next: 'root' }
        ]
      },
      'rumors': {
        text: 'Mostly bruised adventurers limping back up—all muttering that ' +
          'the deeper halls hit like runaway carts! And I still keep ' +
          'hoping those two painting sisters will bring back my botanical ' +
          'books. Pack plenty of potions and a sturdy shield before you go ' +
          'too deep.',
        choices: [
          { label: 'Thanks, Pippa.', next: 'root' }
        ]
      }
    }
  },
  shopkeeper_sell: {
    start: 'root',
    nodes: {
      'root': {
        text: 'Got spare loot? I pay fair gold for anything you haul back from the dark.',
        choices: [
          { label: 'How do you price gear?', next: 'pricing' },
          { label: 'What is the rarest thing you bought?', next: 'relic' },
          { label: 'Any advice on weapons?', next: 'weapons' }
        ]
      },
      'pricing': {
        text: 'Stats first, then rarity, grade, and the depth it was forged for! ' +
          'Higher-floor gear and Masterwork or Legendary pieces fetch way more ' +
          'than shallow-floor iron.',
        choices: [
          { label: 'Should I keep Exquisite items?', next: 'keep' },
          { label: 'Back', next: 'root' }
        ]
      },
      'keep': {
        text: 'Always compare stats before selling—sometimes a fine piece with ' +
          'HP regen beats raw defense.',
        choices: [
          { label: 'Fair enough.', next: 'root' }
        ]
      },
      'relic': {
        text: 'An Eternity Aegis with a crack down the middle. Still hummed ' +
          'in the dark—gave me chills for a week.',
        choices: [
          { label: 'Whoa.', next: 'root' }
        ]
      },
      'weapons': {
        text: 'Heavy axes and polearms cleave multiple monsters at once when ' +
          'you get swarmed. Lighter blades are steadier for dueling—and ' +
          'every weapon lists how many targets it hits.',
        choices: [
          { label: 'I will keep that in mind.', next: 'root' }
        ]
      }
    }
  },
  villager_chill: {
    start: 'root',
    nodes: {
      'root': {
        text: 'Pull up a chair! The hearth is warm, and there is always room for another hero.',
        choices: [
          { label: 'What is in the dungeon?', next: 'dungeon' },
          { label: 'Pippa mentioned your stew...', next: 'stew' },
          { label: 'Why does resetting cost 1,000g?', next: 'reset_lore' }
        ]
      },
      'dungeon': {
        text: 'Old stone vaults that have sat beneath the square longer than ' +
          'anyone in town can remember—used to be just quiet, forgotten ' +
          'cellars. Things only started changing down there once the Master ' +
          'Craftsman began hauling iron into the dark.',
        choices: [
          { label: 'How deep does it go?', next: 'abyss' },
          { label: 'Back', next: 'root' }
        ]
      },
      'abyss': {
        text: 'Nobody truly knows. My grandfather swore those tunnels ' +
          'ended after two landings, yet travelers who make it back up ' +
          'claim the stairwells just keep going.',
        choices: [
          { label: 'I will be back with a story.', next: 'root' }
        ]
      },
      'stew': {
        text: 'Potatoes, carrots, onions, turnips, a handful of barley, and ' +
          'yesterday\'s soup bones—simmered all morning with a pinch of ' +
          'moonpetal and a splash of red potion! Keeps your belly full and ' +
          'your wounds closed for 2 gold a bowl, with a mug of the town\'s ' +
          'best ale on the side—brewed it myself last Sunday!',
        choices: [
          { label: 'Sounds... magical.', next: 'root' }
        ]
      },
      'reset_lore': {
        requiresQuest: 'bram_floor_6_reward',
        text: 'Now that Emini\'s tether is broken, it still takes a small ' +
          'fortune in wards, salt, and hired muscle to collapse and ' +
          're-seal every passage down there—folks don\'t take that kind ' +
          'of work cheap!',
        choices: [
          { label: 'Makes sense!', next: 'root' }
        ]
      }
    }
  },
  storyteller: {
    start: 'root',
    nodes: {
      'root': {
        text: 'Sit by the lantern, traveler. Would you like to learn how this ' +
          'town and the dungeon beneath it came to be?',
        choices: [
          { label: 'Tell me about the Master Craftsman.', next: 'craftsman' },
          { label: 'The notes down there mention "Emini"...', next: 'early_emini' },
          { label: 'The monsters down there look... crafted.', next: 'tamed_emini' },
          { label: 'His daughters really stayed down there with him...', next: 'daughters_notice' },
          { label: 'The Craftsman thinks he controls Emini completely.', next: 'hubris' },
          { label: 'The twelfth floor is sealed tight...', next: 'madness' },
          { label: 'How do I stop them?', next: 'ending' },
          { divider: true },
          { label: 'Tell me about Pippa.', next: 'about_pip' },
          { label: 'Tell me about Garrick.', next: 'about_garrick' },
          { label: 'Tell me about Barnaby.', next: 'about_barnaby' }
        ]
      },
      'craftsman': {
        minFloor: 0,
        text: 'Everyone in town remembers the Master Craftsman. He could ' +
          'forge walls, traps, and blades faster than ten guilds combined. ' +
          'For months he went up and down the shaft beneath the square, ' +
          'building something below, until one day he never came back up. ' +
          'Worst of all, his two daughters went down after him and never ' +
          'came out either. Folks fear the worst after all this time, ' +
          'though no one truly knows what became of them.',
        choices: [
          { label: 'Back', next: 'root' }
        ]
      },
      'about_pip': {
        text: 'Pippa keeps the town library stocked and brews potions between ' +
          'chapters. Those two cheerful sisters used to borrow her ' +
          'botanical books—not for the herbs, mind you, just to copy the ' +
          'brightest colors.',
        choices: [
          { label: 'Back', next: 'root' }
        ]
      },
      'about_garrick': {
        text: 'Garrick used to appraise ore for the mining guilds before ' +
          'the dungeon opened. Now he buys whatever steel adventurers drag ' +
          'back up—no questions asked, as long as it isn\'t cursed.',
        choices: [
          { label: 'Back', next: 'root' }
        ]
      },
      'about_barnaby': {
        text: 'Barnaby runs the inn with an iron ladle and a bottomless pot ' +
          'of stew. He insists a hot meal cures anything short of a ' +
          'direct hit from an overlord.',
        choices: [
          { label: 'Back', next: 'root' }
        ]
      },
      'early_emini': {
        minFloor: 2,
        text: 'Emini... where did you hear that name? The Master ' +
          'Craftsman\'s apprentice let it slip once, right here over a ' +
          'pint of ale—muttering about stone that wouldn\'t stay put. ' +
          'I thought it was just drink talking, until I saw the same ' +
          'word scratched out in an old mason\'s ledger. Keep your eyes ' +
          'open and tell me what else you uncover.',
        choices: [
          { label: 'Back', next: 'root' }
        ]
      },
      'tamed_emini': {
        minFloor: 7,
        text: 'Crafted, you say? Not just more obsidian-plated wardens, ' +
          'then... After that resonance crystal you brought up, I feared ' +
          'the Master Craftsman had bent Emini to his hammer at last. ' +
          'Tell me—do these creatures look like his ironwork, or ' +
          'something stranger?',
        choices: [
          { label: 'Back', next: 'root' }
        ]
      },
      'daughters_notice': {
        minFloor: 7,
        text: 'So the girls really did stay down there with him... All those ' +
          'years in town they never cared a whit for blueprints or ' +
          'bellows—just their paintboxes. What could he possibly have ' +
          'shown them in the dark to keep two cheerful painters down ' +
          'there this long?',
        choices: [
          { label: 'Back', next: 'root' }
        ]
      },
      'hubris': {
        minFloor: 9,
        text: 'That frightens me more than anything you\'ve told me yet. ' +
          'Remember that warding draft you found—where he admitted his hands ' +
          'wouldn\'t stop shaking, and the ink barely held together? A ' +
          'man who truly holds the reins doesn\'t scrawl like that. And ' +
          'worse, his daughters aren\'t trapped down there—they\'ve ' +
          'turned to fire and venom of their own free will, letting Emini ' +
          'twist them right alongside him.',
        choices: [
          { label: 'Back', next: 'root' }
        ]
      },
      'madness': {
        minFloor: 12,
        text: 'If the Master Craftsman sealed the stair down from Floor 12 ' +
          'that tightly, then whatever is left of him and his daughters ' +
          'is waiting just beyond it. Look for who holds the key on that ' +
          'floor—I fear there is no reasoning with them anymore.',
        choices: [
          { label: 'How do I stop them?', next: 'ending' },
          { label: 'Back', next: 'root' }
        ]
      },
      'ending': {
        minFloor: 12,
        text: 'Unseal the Floor 12 gate, descend into the Sanctum below, ' +
          'and break Emini\'s hold on the Master Craftsman and his two ' +
          'daughters!',
        choices: [
          { label: 'I will free them.', next: 'root' }
        ]
      }
    }
  }
};
