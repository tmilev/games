# DRPG — XP Progression & Enemy XP Reference

## Hero Level Progression (Floors 1–13)

Extracted from [`testHeroXpProgressionFloors1To13`](../tests/game_balance_tests.js) (`FloorProgressionRecord`, `new PseudoRandomGenerator(12345, 0x6D2B79F5)`, rolling **118 non-boss mobs (`29.4 × 4`) + 1 boss** per floor, starting at Level 1 with 0 XP and 0 Gold; equipped metrics use starter `rusty_dagger` on Floor 1 and the base `floor - 1` gear on Floors 2–13):

| Floor | Enter Lvl | Floor XP | Cum XP | Floor Gold | Cum Gold | Exit Lvl | Hero HP | Hero Base Dmg | Avg Mob HP | Avg Mob Dmg | Top Mob Dmg | Unequipped (Die / 100Dmg / Kill) | Equipped TopDie | Equipped (Die / 100Dmg / Top100Dmg / Kill) | Boss (`HP / Dmg`) |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 1 | 382 | 382 | 508 | 508 | **5** | 140 | 6 | 47 | 7.9 | 7.7 | 12.7 / 12.7 / 23.4 | **13.0** | 12.7 / 12.7 / 13.0 / 9.0 | `dungeon_warlord` (`130 / 18`) |
| 2 | 5 | 533 | 915 | 568 | 1,076 | **8** | 170 | 9 | 85 | 9.7 | 12.0 | 14.4 / 10.3 / 14.2 | **19.4** | 26.1 / 14.9 / 11.1 / 8.2 | `dungeon_warlord_2` (`280 / 28`) |
| 3 | 8 | 701 | 1,616 | 719 | 1,795 | **10** | 190 | 11 | 121 | 12.7 | 17.1 | 13.4 / 7.9 / 13.4 | **19.2** | 30.2 / 13.0 / 8.3 / 8.0 | `dungeon_warlord_3` (`430 / 38`) |
| 4 | 10 | 982 | 2,598 | 805 | 2,600 | **12** | 210 | 13 | 196 | 17.9 | 25.6 | 10.6 / 5.6 / 17.8 | **19.0** | 40.0 / 14.4 / 6.8 / 7.5 | `crypt_overlord` (`580 / 48`) |
| 5 | 12 | 1,423 | 4,021 | 859 | 3,459 | **14** | 230 | 15 | 310 | 28.0 | 37.5 | 7.5 / 3.6 / 23.9 | **19.0** | 37.0 / 10.0 / 5.1 / 8.1 | `crypt_overlord_2` (`735 / 57`) |
| 6 | 14 | 1,910 | 5,931 | 1,167 | 4,626 | **16** | 250 | 17 | 401 | 32.9 | 34.9 | 7.0 / 3.0 / 26.8 | **19.0** | 21.0 / 5.0 / 4.6 / 9.6 | `obsidian_kiln_warden` (`890 / 66`) |
| 7 | 16 | 3,575 | 9,506 | 1,264 | 5,890 | **18** | 270 | 19 | 403 | 38.3 | 41.4 | 6.5 / 2.6 / 23.7 | **18.2** | 21.0 / 4.9 / 4.3 / 9.4 | `hollow_monarch` (`1,050 / 75`) |
| 8 | 18 | 5,750 | 15,256 | 1,361 | 7,251 | **20** | 290 | 21 | 595 | 42.2 | 49.6 | 6.4 / 2.4 / 31.3 | **17.2** | 23.3 / 4.7 / 3.5 / 10.3 | `hollow_monarch_2` (`1,315 / 85`) |
| 9 | 20 | 8,113 | 23,369 | 1,571 | 8,822 | **22** | 310 | 23 | 611 | 50.6 | 64.8 | 5.7 / 2.0 / 29.1 | **16.0** | 26.5 / 4.6 / 2.8 / 9.7 | `hollow_monarch_3` (`1,580 / 95`) |
| 10 | 22 | 9,604 | 32,973 | 1,543 | 10,365 | **24** | 330 | 25 | 725 | 63.1 | 73.8 | 4.9 / 1.6 / 31.5 | **11.1** | 14.2 / 2.6 / 2.0 / 9.2 | `void_seraph` (`1,850 / 105`) |
| 11 | 24 | 10,691 | 43,664 | 1,846 | 12,211 | **25** | 340 | 26 | 794 | 74.1 | 86.1 | 4.5 / 1.4 / 31.8 | **14.9** | 19.8 / 2.8 / 2.1 / 9.3 | `void_seraph_2` (`2,330 / 127`) |
| 12 | 25 | 12,178 | 55,842 | 1,965 | 14,176 | **26** | 350 | 27 | 1,004 | 85.5 | 102.7 | 4.0 / 1.2 / 38.6 | **15.0** | 21.9 / 2.7 / 1.8 / 9.0 | `void_seraph_3` (`2,815 / 148`) |
| 13 | 26 | 16,609 | 72,451 | 1,981 | 16,157 | **27** | 360 | 28 | 1,506 | 104.0 | 102.7 | 3.4 / 1.0 / 55.8 | **15.2** | 14.8 / 1.8 / 1.8 / 13.4 | `abyssal_overlord` (`3,300 / 170`) |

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

---

## Loot Drop Distribution (10,000 Kills / Floor)

Generated by [`utils/simulate_loot_table.mjs`](../utils/simulate_loot_table.mjs) (`make -C games/drpg utils`) using a single fixed `new PseudoRandomGenerator(314159, 0x6D2B79F5)` across all 13 floors:

- **Each row** corresponds to **10,000 non-boss (ordinary) mob kills** on that dungeon floor (`Floor` 1–13), cycling evenly through every non-boss enemy eligible on that floor and calling `rollEnemyLoot(..., rng, floor)`.
- **`Equip`** is the total number of equipment items dropped (`LOOT_TABLES.default.itemDropChance = 0.15`, so `~1,500` items per 10,000 kills).
- **The 16 combination columns** break down those equipment drops across all **`grade × rarity`** pairs (`GRADE_WEIGHTS.default`: `80%` ordinary, `13%` fine, `6%` exquisite, `1%` masterwork; `RARITY_TIER_WEIGHTS.default`: `70%` common, `22%` uncommon, `7%` rare, `1%` legendary).

Legend: `Ord=ordinary`, `Fine=fine`, `Exq=exquisite`, `MW=masterwork` | `C=common`, `U=uncommon`, `R=rare`, `L=legendary`

| Floor | Equip | Ord-C | Ord-U | Ord-R | Ord-L | Fine-C | Fine-U | Fine-R | Fine-L | Exq-C | Exq-U | Exq-R | Exq-L | MW-C | MW-U | MW-R | MW-L |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | 1501 | 838 | 260 | 77 | 13 | 159 | 35 | 13 | 1 | 65 | 15 | 10 | 2 | 8 | 4 | 1 | 0 |
| 2 | 1465 | 809 | 259 | 76 | 16 | 143 | 44 | 19 | 3 | 50 | 19 | 9 | 2 | 12 | 3 | 1 | 0 |
| 3 | 1504 | 836 | 258 | 105 | 11 | 133 | 41 | 9 | 5 | 71 | 17 | 7 | 0 | 7 | 4 | 0 | 0 |
| 4 | 1487 | 825 | 291 | 82 | 12 | 129 | 45 | 8 | 2 | 63 | 16 | 3 | 2 | 6 | 3 | 0 | 0 |
| 5 | 1520 | 831 | 289 | 92 | 13 | 136 | 44 | 13 | 4 | 58 | 22 | 7 | 0 | 9 | 1 | 1 | 0 |
| 6 | 1483 | 860 | 234 | 92 | 26 | 134 | 43 | 9 | 2 | 56 | 10 | 8 | 1 | 5 | 3 | 0 | 0 |
| 7 | 1501 | 834 | 274 | 79 | 9 | 132 | 53 | 16 | 0 | 62 | 13 | 10 | 2 | 12 | 5 | 0 | 0 |
| 8 | 1468 | 796 | 272 | 87 | 15 | 133 | 39 | 18 | 0 | 67 | 18 | 6 | 2 | 12 | 3 | 0 | 0 |
| 9 | 1506 | 856 | 267 | 84 | 12 | 134 | 34 | 13 | 2 | 56 | 15 | 10 | 1 | 12 | 7 | 3 | 0 |
| 10 | 1477 | 799 | 270 | 95 | 10 | 135 | 44 | 23 | 2 | 60 | 17 | 5 | 0 | 14 | 3 | 0 | 0 |
| 11 | 1450 | 803 | 233 | 83 | 15 | 149 | 45 | 9 | 1 | 62 | 15 | 5 | 1 | 25 | 3 | 1 | 0 |
| 12 | 1499 | 862 | 243 | 85 | 9 | 147 | 34 | 13 | 3 | 72 | 13 | 4 | 0 | 8 | 4 | 2 | 0 |
| 13 | 1544 | 863 | 289 | 83 | 12 | 129 | 41 | 16 | 6 | 62 | 19 | 5 | 0 | 11 | 5 | 3 | 0 |
