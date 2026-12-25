# DRPG TODO

## Story & Dialogue
- [ ] Tone down NPC dialogues so they are less revealing / less spoilery early on
- [ ] Flesh out the full dialogue details along the story spine in [`STORY.md`](./STORY.md)
- [ ] Have the Master Craftsman complain about Emini overcomplicating simple tasks with convoluted techniques—the sort used by inferior craftsmen who think difficult techniques make them look smart

## Final Level & Endgame
- [ ] Add an indestructible boss room on Floor 13 that unlocks only after clearing the level
- [ ] Implement the triple-boss showdown:
  - [ ] Possessed Master Craftsman (extra-tanky melee boss)
  - [ ] Possessed Daughter 1 (extra-tanky ranged fire boss)
  - [ ] Possessed Daughter 2 (extra-tanky ranged poison boss)

## Quests & Polish
- [ ] Add quests
- [ ] **Corrupt Apprentice (Optional Side Quest / Mini-Vault):** Follow the Apprentice Ledger entries to a hidden optional mini-vault guarded by a corrupted apprentice
- [ ] **[Unaudited Proposal] Main Questline — Chronicler Bram's Archive:**
  - Milestone-driven progression tied to `player.maxFloor` and boss kills, unlocking deeper chapters with Bram every few floors up to Floor 13 (Craftsman's fall, Emini's vessels, and his two daughters)
  - Post-victory epilogue when choosing "Keep Exploring": town NPCs react to the Sanctum falling silent and notice the faint hum/temptation lingering on the hero
- [ ] **[Unaudited Proposal] Town NPC Side Quests (1 optional quest per NPC):**
  - **Pip (Town Librarian):** Recover lost alchemy notes / rare mid-floor boss drop for a permanent passive or unique potion recipe
  - **Garrick (Salvage Trader):** Find the cracked/cursed Eternity Aegis relic on Floors 6–9 to unlock a special shop tier or upgrade
  - **Barnaby (Innkeeper):** Bring back an exotic reagent from deeper floors for his stew to upgrade his hearth buff or healing rate

## Map Generation & Playtesting
- [ ] Playtest the generated maps and decide if `ensureAllRoomsConnected()` is overdoing the number of corridors (and whether to skip rooms already reached via earlier corridors in the loop)
