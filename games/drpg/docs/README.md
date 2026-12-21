# DRPG — XP Progression & Enemy XP Reference

## Hero Level Progression (Floors 1–13)

Extracted from the deterministic unit test [`testHeroXpProgressionFloors1To13`](../tests/game_engine_tests.js) (`new PseudoRandomGenerator(12345, 0x6D2B79F5)`, rolling **150 non-boss mobs + 1 boss** per floor, starting at Level 1 with 0 XP):

| Floor Cleared | Floor XP | Cumulative XP | Hero Level |
| --- | --- | --- | --- |
| Floor 1 | 475 | 475 | **6** |
| Floor 2 | 663 | 1,138 | **9** |
| Floor 3 | 826 | 1,964 | **11** |
| Floor 4 | 1,252 | 3,216 | **13** |
| Floor 5 | 1,747 | 4,963 | **15** |
| Floor 6 | 2,398 | 7,361 | **17** |
| Floor 7 | 4,213 | 11,574 | **19** |
| Floor 8 | 7,222 | 18,796 | **21** |
| Floor 9 | 10,451 | 29,247 | **23** |
| Floor 10 | 11,683 | 40,930 | **25** |
| Floor 11 | 13,524 | 54,454 | **26** |
| Floor 12 | 15,746 | 70,200 | **27** |
| Floor 13 | 18,459 | 88,659 | **28** |

---

## Enemy XP per Tier (All 40 Mob Types)

Source: [`src/data/enemies.js`](../src/data/enemies.js). Each base mob has a 3-floor range (`Base`), followed by `+1` floor range (`azure_*`) and `+2` floor range (`crimson_*`).

| Mob | Base Floors | Base | `azure_*` | `crimson_*` |
| --- | --- | --- | --- | --- |
| `rat` | 1–3 | 1 | 3 | 4 |
| `bat` | 1–3 | 2 | 3 | 5 |
| `goblin` | 1–3 | 2 | 4 | 6 |
| `wolf` | 1–3 | 4 | 7 | 10 |
| `bandit` | 1–3 | 3 | 6 | 8 |
| `archer` | 1–3 | 2 | 5 | 6 |
| `skeleton` | 1–3 | 3 | 5 | 7 |
| `imp` | 1–3 | 3 | 5 | 7 |
| `poison_slime` | 1–3 | 3 | 6 | 8 |
| `charging_beast` | 1–3 | 4 | 8 | 11 |
| `orc` | 4–6 | 10 | 14 | 19 |
| `lizardman` | 4–6 | 9 | 13 | 18 |
| `ghost` | 4–6 | 9 | 12 | 17 |
| `wraith` | 4–6 | 11 | 16 | 22 |
| `cultist` | 4–6 | 9 | 12 | 17 |
| `witch` | 4–6 | 10 | 14 | 19 |
| `mimic` | 4–6 | 12 | 17 | 23 |
| `tentacle` | 4–6 | 9 | 13 | 18 |
| `knight` | 4–6 | 12 | 17 | 23 |
| `golem` | 4–6 | 14 | 20 | 28 |
| `wendigo` | 7–9 | 48 | 67 | 91 |
| `canopy_watcher` | 7–9 | 44 | 62 | 84 |
| `land_angler` | 7–9 | 54 | 76 | 103 |
| `husk_oak` | 7–9 | 58 | 81 | 110 |
| `spore_fiend` | 7–9 | 46 | 64 | 87 |
| `briar_stalker` | 7–9 | 48 | 67 | 91 |
| `gloom_moth` | 7–9 | 45 | 63 | 86 |
| `mire_toad` | 7–9 | 50 | 70 | 95 |
| `hollow_stag` | 7–9 | 52 | 73 | 99 |
| `root_crawler` | 7–9 | 46 | 64 | 87 |
| `astral_seraph` | 10–12 | 72 | 101 | 137 |
| `nebula_jelly` | 10–12 | 68 | 95 | 129 |
| `eclipse_hound` | 10–12 | 74 | 104 | 141 |
| `void_moth` | 10–12 | 66 | 92 | 125 |
| `star_weaver` | 10–12 | 70 | 98 | 133 |
| `crater_mimic` | 10–12 | 78 | 109 | 148 |
| `comet_larva` | 10–12 | 72 | 101 | 137 |
| `choir_pillar` | 10–12 | 80 | 112 | 152 |
| `gravity_angel` | 10–12 | 74 | 104 | 141 |
| `orbit_watcher` | 10–12 | 72 | 101 | 137 |

### Bosses

| Boss | Floors | XP |
| --- | --- | --- |
| `boss` | 1–3 | 60 |
| `crypt_overlord` | 4–6 | 90 |
| `cavern_warlord` | 7–9 | 125 |
| `obsidian_archon` | 10–12 | 165 |
| `hell_overlord` | 13–13 | 220 |
