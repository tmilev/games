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
        text: 'Stats first, then rarity and grade! A Masterwork or Legendary ' +
          'piece fetches way more than ordinary iron.',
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
          { label: 'Why does resetting cost 10,000g?', next: 'reset_lore' }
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
          { label: 'Did his daughters ever care?', next: 'daughters_notice' },
          { label: 'Is he really in control of Emini?', next: 'hubris' },
          { label: 'What became of them on Floor 12?', next: 'madness' },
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
        text: 'Once he mastered Emini, everything changed—his two daughters ' +
          'finally stopped rolling their eyes and began paying attention to ' +
          'his work!',
        choices: [
          { label: 'Back', next: 'root' }
        ]
      },
      'hubris': {
        minFloor: 9,
        text: 'He boasts he is in complete control of Emini now, yet his eyes ' +
          'burn and his hands shake. I fear he is losing his mind—and ' +
          'pulling his daughters into the dark with him.',
        choices: [
          { label: 'Back', next: 'root' }
        ]
      },
      'madness': {
        minFloor: 12,
        text: 'It is too late for words. Emini has twisted the Master ' +
          'Craftsman and both his daughters into madness—they wait behind ' +
          'an unbreakable seal on Floor 13. Still, his Floor 12 armory vault ' +
          'can now be unsealed if you thin his guards first.',
        unlockQuest: 'bram_vault_floor_12',
        choices: [
          { label: 'How do I reach them?', next: 'ending' },
          { label: 'Back', next: 'root' }
        ]
      },
      'ending': {
        minFloor: 12,
        text: 'Clear Floor 13 to unseal their Sanctum, face the Master ' +
          'Craftsman and his two daughters, and break Emini\'s hold!',
        choices: [
          { label: 'I will free them.', next: 'root' }
        ]
      }
    }
  }
};
