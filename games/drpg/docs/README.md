# DRPG — XP Progression & Enemy XP Reference

## Hero Level Progression (Floors 1–13)

Extracted from [`testHeroXpProgressionFloors1To13`](../tests/game_engine_tests.js) (`FloorProgressionRecord`, `new PseudoRandomGenerator(12345, 0x6D2B79F5)`, rolling **150 non-boss mobs + 1 boss** per floor, starting at Level 1 with 0 XP; equipped metrics use starter `rusty_dagger` on Floor 1 and the base `floor - 1` gear on Floors 2–13):

| Floor | Enter Lvl | Floor XP | Cum XP | Exit Lvl | Hero HP | Hero Base Dmg | Avg Mob HP | Avg Mob Dmg | Unequipped (Die / Kill) | Equipped (Die / Kill) | Boss (`HP / Dmg`) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 1 | 475 | 475 | **6** | 150 | 7 | 47 | 7.9 | 12.6 / 23.7 | 12.6 / 9.1 | `dungeon_warlord` (`130 / 18`) |
| 2 | 6 | 663 | 1,138 | **9** | 180 | 10 | 87 | 14.7 | 10.2 / 12.4 | 12.8 / 7.6 | `dungeon_warlord` (`130 / 18`) |
| 3 | 9 | 826 | 1,964 | **11** | 200 | 12 | 119 | 19.9 | 9.1 / 11.9 | 13.0 / 7.4 | `dungeon_warlord` (`130 / 18`) |
| 4 | 11 | 1,252 | 3,216 | **13** | 220 | 14 | 202 | 24.7 | 8.1 / 16.8 | 12.9 / 7.5 | `crypt_overlord` (`580 / 48`) |
| 5 | 13 | 1,747 | 4,963 | **15** | 240 | 16 | 323 | 35.6 | 6.2 / 23.0 | 12.9 / 8.4 | `crypt_overlord` (`580 / 48`) |
| 6 | 15 | 2,398 | 7,361 | **17** | 260 | 18 | 385 | 34.9 | 6.9 / 24.1 | 12.7 / 9.0 | `crypt_overlord` (`580 / 48`) |
| 7 | 17 | 4,213 | 11,574 | **19** | 280 | 20 | 406 | 41.2 | 6.3 / 22.5 | 12.2 / 9.2 | `hollow_monarch` (`1,050 / 75`) |
| 8 | 19 | 7,222 | 18,796 | **21** | 300 | 22 | 528 | 45.9 | 6.1 / 26.4 | 12.2 / 9.2 | `hollow_monarch` (`1,050 / 75`) |
| 9 | 21 | 10,451 | 29,247 | **23** | 320 | 24 | 601 | 55.8 | 5.4 / 27.3 | 12.0 / 9.3 | `hollow_monarch` (`1,050 / 75`) |
| 10 | 23 | 11,683 | 40,930 | **25** | 340 | 26 | 728 | 56.5 | 5.7 / 30.3 | 11.6 / 9.4 | `void_seraph` (`1,850 / 105`) |
| 11 | 25 | 13,524 | 54,454 | **26** | 350 | 27 | 824 | 71.3 | 4.8 / 31.7 | 11.7 / 9.5 | `void_seraph` (`1,850 / 105`) |
| 12 | 26 | 15,746 | 70,200 | **27** | 360 | 28 | 1,036 | 84.4 | 4.1 / 38.4 | 11.5 / 9.6 | `void_seraph` (`1,850 / 105`) |
| 13 | 27 | 18,459 | 88,659 | **28** | 370 | 29 | 1,334 | 114.5 | 3.1 / 47.6 | 7.6 / 12.1 | `abyssal_overlord` (`3,300 / 170`) |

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
| `dungeon_warlord` | 1–3 | 60 |
| `crypt_overlord` | 4–6 | 90 |
| `hollow_monarch` | 7–9 | 125 |
| `void_seraph` | 10–12 | 165 |
| `abyssal_overlord` | 13–13 | 220 |
