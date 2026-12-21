# DRPG — XP Progression & Enemy XP Reference

## Hero Level Progression (Floors 1–13)

Extracted from [`testHeroXpProgressionFloors1To13`](../tests/game_engine_tests.js) (`FloorProgressionRecord`, `new PseudoRandomGenerator(12345, 0x6D2B79F5)`, rolling **118 non-boss mobs (`29.4 × 4`) + 1 boss** per floor, starting at Level 1 with 0 XP and 0 Gold; equipped metrics use starter `rusty_dagger` on Floor 1 and the base `floor - 1` gear on Floors 2–13):

| Floor | Enter Lvl | Floor XP | Cum XP | Floor Gold | Cum Gold | Exit Lvl | Hero HP | Hero Base Dmg | Avg Mob HP | Avg Mob Dmg | Unequipped (Die / Kill) | Equipped (Die / Kill) | Boss (`HP / Dmg`) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 1 | 382 | 382 | 619 | 619 | **5** | 140 | 6 | 47 | 7.9 | 12.7 / 23.4 | 12.7 / 9.0 | `dungeon_warlord` (`130 / 18`) |
| 2 | 5 | 523 | 905 | 538 | 1,157 | **8** | 170 | 9 | 85 | 14.5 | 9.7 / 14.2 | 12.2 / 8.2 | `dungeon_warlord` (`130 / 18`) |
| 3 | 8 | 681 | 1,586 | 677 | 1,834 | **10** | 190 | 11 | 121 | 20.5 | 8.3 / 13.4 | 12.0 / 8.0 | `dungeon_warlord` (`130 / 18`) |
| 4 | 10 | 982 | 2,568 | 768 | 2,602 | **12** | 210 | 13 | 196 | 25.0 | 7.6 / 17.8 | 12.3 / 7.6 | `crypt_overlord` (`580 / 48`) |
| 5 | 12 | 1,411 | 3,979 | 1,073 | 3,675 | **14** | 230 | 15 | 310 | 37.1 | 5.7 / 23.9 | 11.8 / 8.3 | `crypt_overlord` (`580 / 48`) |
| 6 | 14 | 1,887 | 5,866 | 1,148 | 4,823 | **16** | 250 | 17 | 401 | 37.0 | 6.2 / 26.8 | 11.5 / 9.6 | `crypt_overlord` (`580 / 48`) |
| 7 | 16 | 3,575 | 9,441 | 1,210 | 6,033 | **18** | 270 | 19 | 403 | 39.7 | 6.3 / 23.7 | 12.4 / 9.4 | `hollow_monarch` (`1,050 / 75`) |
| 8 | 18 | 5,737 | 15,178 | 1,341 | 7,374 | **20** | 290 | 21 | 595 | 49.2 | 5.5 / 31.3 | 10.9 / 10.6 | `hollow_monarch` (`1,050 / 75`) |
| 9 | 20 | 8,086 | 23,264 | 1,397 | 8,771 | **22** | 310 | 23 | 611 | 55.9 | 5.2 / 29.1 | 11.7 / 9.7 | `hollow_monarch` (`1,050 / 75`) |
| 10 | 22 | 9,604 | 32,868 | 2,023 | 10,794 | **24** | 330 | 25 | 725 | 56.9 | 5.5 / 31.5 | 11.3 / 9.5 | `void_seraph` (`1,850 / 105`) |
| 11 | 24 | 10,673 | 43,541 | 1,828 | 12,622 | **25** | 340 | 26 | 794 | 70.3 | 4.7 / 31.8 | 11.7 / 9.3 | `void_seraph` (`1,850 / 105`) |
| 12 | 25 | 12,141 | 55,682 | 2,447 | 15,069 | **26** | 350 | 27 | 1,004 | 81.3 | 4.2 / 38.6 | 12.0 / 9.4 | `void_seraph` (`1,850 / 105`) |
| 13 | 26 | 14,602 | 70,284 | 2,535 | 17,604 | **27** | 360 | 28 | 1,341 | 115.2 | 3.0 / 49.7 | 7.5 / 12.4 | `abyssal_overlord` (`3,300 / 170`) |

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
