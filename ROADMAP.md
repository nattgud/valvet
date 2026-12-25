# Valvet – roadmap

This plan describes how Valvet grows from today's 40 halls into a full-size co-op game with 60–80 levels, a connected story and a living community. The most important goal is that the game stays **interesting and challenging all the way through**. No level should feel like a repeat, and the difficulty should rise at an even pace without big jumps.

---

## 1. Design principles

1. **Nobody makes it alone.** Every level requires both players to do something only they can do. If one player can solve a level while the other stands still, the level is wrong.
2. **One new idea per level.** Every level teaches, varies or combines *one* idea. The acts follow the rhythm *introduce → deepen → twist → combine → exam*.
3. **Asymmetry in both abilities and information.** The players have different abilities, and later they also see different things. That forces them to talk to each other.
4. **Learn by playing, not by reading.** New mechanics are first shown in a safe setting where you cannot fail. Then comes an easy test, and last a hard one.
5. **Failure is cheap.** Checkpoints, quick respawns and short halls. The challenge lies in the thinking and the teamwork, not in redoing the same thing.
6. **Optional depth.** The main path should be beatable for ordinary players. Memory shards, time goals and challenge halls are there for those who want more.

---

## 1b. The rules that hold everywhere (built)

- **The Thread** is the straight line of light between the players, at most 12 tiles long. Walls, closed doors, blocks and lasers break it, glass does not. It is the signature of the game and is visible in every hall.
- **Crystals** light up when the Thread touches them. **Shades** hunt the nearest player and are cut by the Thread. **Bosses** are bound by holding the Thread through them; a coloured shell breaks when the crystal with the same colour is lit.
- **Gold frame** = stays lit or open for good. No gold = goes back after a while.
- **The journey (built):** 25 worlds of five halls and a boss, then the Beacon. Every world has its own look, its own pair of powers, its own signature room that needs both powers together, and its own boss. The last world walks through one room from each of the other 24, and the powers change at every door. The last boss wears five of the earlier bosses, each with its own hall and powers, before it shows its own form.
- **Hearts (built):** three shared hearts per hall, five per boss. Out of hearts = the hall or the fight starts over. Gold flame = a whole world without that happening. Hard mode = three times in a world and the world starts over.
- **Both players, always:** no room and no layer of a boss can be beaten without both players’ powers. `tools/test-alone.mjs` and `tools/test-both.mjs` guard this; a new room or boss must pass them.
- **Harder and harder:** `lair` in `shared/adventure.js` sets the speed and the number of layers of a boss from how far into the journey it stands, and halls get more and longer puzzles. `tools/curve.mjs` measures the bosses with players who are used to them and players who are new. A boss that new players beat without falling is too easy for the later worlds.
- **Powers are found on the way.** Every built hall needs at least one power from each player, and never one that has not been found yet.
- The act tables below are the original plan and are kept as a source of ideas.

---

## 2. The story

**Premise:** Beneath Beacon Peak lies the Vault, built by a people who believed no one should walk alone. The heart of the beacon has gone dark and the land above is starting to forget. The apprentices Nova (light and thought) and Ask (force and matter) must reach the core of the Vault.

**Storytelling:**
- Short lines before and after every hall. No long cutscenes.
- *The Vault* speaks for itself, in capitals. It is an old machine mind testing whether the two really work together.
- **Memory shards** (◆) tell the history of the Vault, namely why the builders disappeared. Collecting all of them unlocks an extra ending.
- Every act ends with a "heart hall" that lights a part of the beacon. This shows in the menu as a growing light.

| Act | Name | Theme | Levels |
|-----|------|-------|--------|
| I   | The Beacon's Heart (done) | Awakening, trust | 4 (+4) |
| II  | The Echo Archive (6 built) | Memory, sound, information only one sees | 10 |
| III | The Clockwork (6 built) | Time, rhythm, synchronisation | 10 |
| IV  | The Bound Halls (6 built) | Both players needed in every room, split paths | 6 |
| V   | The Twin Engines (6 built) | Simultaneous action, escorts, shared timers | 6 |
| VI  | The Sunken Halls | Water, flow, weight | 10 |
| VII | The Mirror World | Two worlds, swapping places | 10 |
| VIII | The Builders' Sleep | Everything combined, hard halls | 10 |
| IX  | The Core | Finale, the last exam | 6 |

About **76 main levels** in total (40 built today), plus challenge halls and player-made levels.

---

## 3. Mechanics per act

Every act adds **1–2 new abilities or environment objects**. The abilities are stored as a kind of "toolbox" per level (`abilities` in the level JSON). Later levels therefore choose *which* tools are available. This creates variety without having to add new abilities all the time.

### Act I – The Beacon's Heart (built)
- Plates, levers, timed doors, blocks and pits.
- Nova: **Lantern**, **Freeze**, **Link**. Ask: **Force**, **Bridge**, **Magnet**.
- Lasers, mirrors, receivers, sentries, shadow floor and glass.
- *Extension:* four gentler in-between levels (1b–4b) that teach Freeze, Bridge and Magnet one at a time before The Heart combines them.

### Act II – The Echo Archive (6 levels built with existing mechanics)
Built: Leapfrog, Borrowed Weight, Lantern Bearer, Crossfire, Stopwatch, The Archivist. Still to come, asymmetric information:
- **Runes only Nova can see** (in the lantern light). Ask instead sees **pressure patterns** in the floor. The code to a door requires both to say what they see.
- **Echo plates:** replay the other player's latest movement a few seconds later, a "ghost" that can press plates.
- **The ping system becomes part of the puzzle:** some doors open when a player pings the right tile.
- New ability for Ask: **Listen**. Shows where hidden mechanisms are through walls, but only for Ask.

### Act III – The Clockwork (6 levels built with existing mechanics)
Built: Clockwork Mirrors, Patrol, Two Clocks, Magnet Causeway, Lights Out, The Mainspring. Still to come, time and rhythm:
- **Gear floors** that rotate in time, **pendulums**, and doors that open on the beat.
- New ability for Nova: **Pause**, which freezes *all* moving parts in an area for a short time (Freeze only handles one object).
- **Sync plates:** must be pressed within 0.3 seconds of each other. That forces a countdown ("three, two, one, now!").
- Chains of timed doors where the players have to take turns holding them open.

### Act IV – The Bound Halls (6 levels built with existing mechanics)
Built: Two Wings, Weight and Light, Shield Wall, Cross Bridges, Tethered, The Bound Heart. The players are split into separate wings behind glass and keep opening the way for each other: Nova lights Ask's shadow floor and freezes Ask's sentries, Ask builds bridges and holds plates for Nova. Neither player can take more than a few steps alone.

### Act V – The Twin Engines (6 levels built with existing mechanics)
Built: Countdown, Escort, Shadow Clock, Bridge Clock, Ignition, The Twin Engines. The hardest co-op so far: plates that must be held *at the same time* behind timed doors, escorts where Nova freezes sentries while Ask pushes a block through their path, and beams that only go dark while both players stand still. The players need a spoken countdown to get through.

### Act VI – The Sunken Halls: flow and weight
- **Water** that rises and falls through locks. Blocks float and can become rafts.
- **Currents** that carry players and crates with them.
- New ability for Ask: **Anchor**, which makes Ask heavy: Ask sinks to the bottom and resists currents.
- New ability for Nova: **Bubble**, which lets Nova carry Ask over water for a short while (both move together).

### Act VII – The Mirror World: two worlds
- The level exists in two layers. Nova and Ask stand in **separate worlds**, and the walls of one layer are the floor of the other.
- **Swapping places:** a shared button that lets the players swap positions with each other.
- Mirrors and lasers cross between the worlds.
- Lots of communication, since the players do not see the same level.

### Act VIII – The Builders' Sleep: combinations
- No new abilities. Instead **unusual combinations** of everything before: freeze a sentry *while* it stands on a plate, build a bridge that a laser passes over, pull a metal crate through a mirror world.
- The players sometimes **trade abilities** with each other through a "transfer stone", so that Ask gets the Lantern for a while.

### Act IX – The Core: finale
- Long, multi-part halls with checkpoints.
- A final sequence where the Vault tests the players with their own history (levels that recall earlier halls).
- Two endings depending on whether all memory shards were found.

---

## 4. Difficulty curve

Every level gets a **difficulty value 1–10** in its JSON (`difficulty`) used for planning and quick match.

```
Difficulty
10 |                                                    ▄▄█
 8 |                                   ▄▄  ▄▄▄  ▄▄▄▄▄▄██
 6 |                     ▄▄  ▄▄▄  ▄▄▄██ ███ ███
 4 |         ▄▄  ▄▄▄  ▄▄██ ███
 2 |  ▄▄▄▄▄██ ███
   +------------------------------------------------------
     Act I   II   III   IV   V    VI   VII   VIII  IX
```

- **Sawtooth curve:** every act starts *easier* than the end of the previous act, because a new mechanic has to be learned, and ends harder.
- **Rest levels:** after every hard level comes a shorter, calmer level with story.
- **Measurement:** the server anonymously logs time, number of deaths and how many give up per level. A level where more than 25 % give up should be adjusted.
- **Hints in steps:** hint 1 is shown right away, hint 2 after three minutes and hint 3 after six minutes (or after a vote).

---

## 5. What keeps the game interesting

- **Memory shards** in every level, often placed so that they require an *extra* co-op idea.
- **Time goals and stars:** ⭐ clear the level, ⭐⭐ under the time goal (`par`), ⭐⭐⭐ without deaths and with the shard.
- **Challenge halls** unlocked after every act, with hard variants of the act's idea.
- **Role swap:** when an act is done you can replay its levels with the roles reversed, where some levels have mirrored solutions.
- **Cosmetics:** lantern colours, cloaks and emotes as rewards for stars. Nothing that affects gameplay.
- **Hall of the week:** a featured player level every week, with a leaderboard for time.

---

## 6. The level editor and the community

**Step 1 (done):** editor in the browser, instant testing with the bot, publishing with a code, playing with a friend via a link, JSON import and export.

**Step 2:**
- The creator must have cleared the level (as a pair) before it can be published, so-called "verified".
- Likes, number of plays and completion rate per level.
- Search and filters by difficulty and which abilities are used.
- Copy a published level into your own editor (remix), with credit to the original.

**Step 3:**
- Real-time co-op editing, where two people build the same level.
- Level packs: several levels in a row with their own story, like a small campaign of their own.
- Moderation: report levels, hide inappropriate names and automatic review of texts.

---

## 7. Technical plan

| Area | Now | Next step |
|------|-----|-----------|
| Networking | Server-authoritative, the client predicts its own movement, 20 Hz | Delta compression of snapshots, interpolation of objects |
| Levels | JSON with a legend, solution tests and bot tests for every level (`npm test`) | Difficulty value and time goal in the JSON |
| Storage | Player levels as JSON files | SQLite once the number of levels passes ~5,000; accounts (optional) to keep progress across devices |
| Matchmaking | Room code and quick match | Matching by progress and language; "play again with the same person" |
| Client | Canvas 2D, no dependencies, synthesised music | Music per act, more lighting effects; PWA with offline practice |
| Operations | Docker stack + nginx | Health checks, log rotation, nightly backup of `data/` |

**How to add levels (already applies):**
1. Create `shared/levels/NN-name.json` (feel free to draw it in the editor and export).
2. Add the id to `shared/levels/campaign.json` under the right act.
3. Write a two-player solution in `tools/solutions.mjs` and run `npm test`. The bot test is generated from it automatically.
4. Run `.\deploy.ps1`.

**Adding a new mechanic:**
1. `shared/sim.js`: add defaults in `ENTITY_DEFAULTS`, dynamic fields in `DYN`, logic in `update()` and `initEnt()`.
2. `public/js/render.js`: draw the object in `drawEnt()`.
3. `public/js/editor.js`: add the type to `ENT_TOOLS` and its properties in `renderProps()`.
4. `server/store.js`: allow the new fields in `sanitize()`.
5. `shared/bot.js`: teach the bot to handle it, if it needs to.

---

## 8. Milestones

| Version | Content |
|---------|---------|
| **0.1** | Act I with 4 levels, rooms and quick match, editor, practice mode, mobile controls |
| **0.2** | Bot partner in practice mode, English text, Acts II and III with 6 levels each using existing mechanics |
| **0.2.1** (now) | Acts IV and V (The Bound Halls, The Twin Engines): 12 levels that demand ever tighter co-op, 28 levels in total |
| **0.3** | Act I extended to 8 levels, stars and time goals, hints in steps, statistics per level |
| **0.4** | The rest of Act II (asymmetric information), echo plates, the Listen ability |
| **0.5** | Community step 2: likes, verified levels, remix |
| **0.6** | The rest of Act III (gears, sync plates, Pause), music per act |
| **0.7** | Act VI (water), PWA and offline practice |
| **0.8** | Act VII (The Mirror World) |
| **0.9** | Act VIII, challenge halls, cosmetics |
| **1.0** | Act IX, both endings, balancing based on statistics, launch |

---

## 9. Checklist for every new level

- [ ] Does the level require *both* players to do something unique?
- [ ] Does the level teach, deepen or combine exactly one idea?
- [ ] Is it clear from the coloured dots what belongs together?
- [ ] Can you get permanently stuck? (Then add a reset lever or a checkpoint.)
- [ ] Is there a hint that helps without giving the solution away?
- [ ] Does the level have a memory shard that requires an extra idea?
- [ ] Do the solution test and the bot test pass, and does it take a new pair 1–5 minutes?
- [ ] Does the level have a few lines of story before and after?
