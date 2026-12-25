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
        text: 'Bind Q for Health and R for Mana! If a ranged monster ducks ' +
          'around a corner, try Dig or Frost Nova.',
        choices: [
          { label: 'Good to know! What about potions?', next: 'alchemy' },
          { label: 'Back', next: 'root' }
        ]
      },
      'alchemy': {
        text: 'Moonpetal moss for mana, crimson berries for health—Barnaby ' +
          'tries to sneak them into his stew!',
        choices: [
          { label: 'Wait, Barnaby eats potions?', next: 'stew' },
          { label: 'Back', next: 'root' }
        ]
      },
      'stew': {
        text: 'He swears it cures dungeon fatigue. Honestly, it glows a little, so I stick to bread.',
        choices: [
          { label: 'Haha, back', next: 'root' }
        ]
      },
      'rumors': {
        text: 'Word is the deeper bosses hit like runaway carts. Upgrade your ' +
          'shield and helm before Floor 7!',
        choices: [
          { label: 'Thanks, Pip.', next: 'root' }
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
        text: 'Axes cleave up to 5 monsters at once when you get swarmed. ' +
          'Swords are steadier for dueling.',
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
          { label: 'Pip mentioned your stew...', next: 'stew' },
          { label: 'Why does resetting cost 10,000g?', next: 'reset_lore' }
        ]
      },
      'dungeon': {
        text: 'Thirteen floors of trouble, each guarded by a tougher warlord. ' +
          'Keep your torches lit and watch for ambushes!',
        choices: [
          { label: 'Who is at the bottom?', next: 'abyss' },
          { label: 'Back', next: 'root' }
        ]
      },
      'abyss': {
        text: 'The Abyssal Overlord. Only the bravest adventurers ever make it ' +
          'to Floor 13 and live to brag at my bar.',
        choices: [
          { label: 'I will be back with a story.', next: 'root' }
        ]
      },
      'stew': {
        text: 'A pinch of moonpetal, a splash of red potion, and potatoes! ' +
          'Keeps your HP full for 2 gold a bowl.',
        choices: [
          { label: 'Sounds... magical.', next: 'root' }
        ]
      },
      'reset_lore': {
        text: 'Sealing and re-carving thirteen dungeon floors takes a whole ' +
          'guild of mages—and they do not work cheap!',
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
          { label: 'Tell me about Pip.', next: 'about_pip' },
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
        text: 'Pip keeps the town library stocked and brews potions between ' +
          'chapters. He still swears half the dust on his shelves came from ' +
          'the Master Craftsman\'s old blueprints.',
        choices: [
          { label: 'Back', next: 'root' }
        ]
      },
      'about_garrick': {
        text: 'Garrick used to appraise ore for the Craftsman before the ' +
          'dungeon opened. Now he buys whatever steel adventurers drag ' +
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
        minFloor: 6,
        text: 'So you saw them! Around Floor 6 he finally learned how to ' +
          'control Emini, bending it to forge his own wild, custom-crafted ' +
          'creations. Look for his sealed vault there—you know the trick to ' +
          'his wards now.',
        unlockQuest: 'bram_vault_floor_6',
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
