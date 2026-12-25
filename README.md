# Valvet

A top-down real-time puzzle adventure for two players online. Nova and Ask have different abilities and must work together to win back twenty-five stolen embers and climb to the Beacon. The journey is 25 worlds of five halls and a boss, plus an epilogue. Every world has its own look, lends the players its own pair of powers, and ends with a boss that only those two powers can beat. The last world walks through one room from each of the other 24, and the powers change at every door. The last boss wears five of the earlier bosses, each with its own hall and powers, before it shows its own form. Every journey is built from its own seed, so a replay has other halls. You can also play the whole adventure with a bot partner.

The two players share three hearts in every hall and five against a boss. When they are gone, the hall or the fight starts over. A world cleared without running out of hearts gets a gold flame on the map. A new journey can be started in hard mode, where the third time the hearts run out in a world sends you back to its first hall.

- **Roadmap:** [ROADMAP.md](ROADMAP.md)

## Getting started locally

```powershell
npm install
npm start
```

Open http://localhost:3000 in two tabs (or on two devices on the same network) and create a room in one of them.

| Command | What it does |
|---------|--------------|
| `npm start` | Starts the server (game, rooms and editor) on port 3000 |
| `npm test` | Checks the rules, plays every handmade hall with scripted solutions and with the bot partner (both roles), fights every boss in random arenas, checks that no room and no boss can be beaten without both players’ powers, tests hearts and hard mode over the network, and plays whole adventures from the first hall to the Beacon |
| `npm run build` | Builds `dist/client` and `dist/server` |
| `npm run icons` | Redraws the PNG icons |
| `.\deploy.ps1` | Tests, builds and publishes to the VPS (see `deploy.json`) |

## Playing on a TV

The game can be shown on a TV while the phones act as controllers:

- **Chromecast / Google TV:** in the room, press *Show on TV* (Chrome on Android or desktop). It uses the free public receiver DashCast, which opens `?tv=<code>` on the TV. The TV then connects to the game server by itself, so no video is streamed.
- **TV browser:** open `<game address>?tv` on the TV. It creates a room and shows the code that the players join with. `?tv=<code>` watches an existing room.

When a TV is connected, each player chooses *Play on the TV* (the phone becomes a controller) or *Play on the phone* (the game is shown on the phone as usual). This can also be changed in the pause menu.

## Structure

```
shared/sim.js        The game simulation (runs on the server, in the client and in the editor)
shared/adventure.js  The journey: which hall, boss and powers belong to each stage of a seed
shared/story.js      Worlds, bosses, dialogue, boss hints and the ending
shared/rooms.js      The puzzle rooms that halls are built from, each with its own solution
shared/trials.js     Rooms that need a certain power
shared/duets.js      The signature room of each world, where both powers are needed together
shared/tries.js      Hearts, starting over, gold flames and hard mode
shared/arenas.js     The first boss halls
shared/foes.js       The other twenty bosses: behaviour, hall and the bot's tactics
shared/bosses.js     How each boss moves, attacks and is beaten
shared/duel.js       How the bot fights each boss
shared/bot.js        The bot partner
shared/levels/       The handmade halls (the landmarks of the journey) and campaign.json
server/              Express + Socket.IO: rooms, matchmaking, saved levels
public/              The client: game, editor, styles and icons
public/js/update.js  Reloads open and installed games when version.json shows a newer build
tools/               Level and bot tests (solutions.mjs), build and icons
```

## Adding a level

The puzzle halls (ice, statues, veils, rings and so on) are generated: edit `HALLS` in `tools/halls.mjs` and run `node tools/halls.mjs`. Every other level is written by hand:

1. Add `shared/levels/<nn>-<name>.json` (equal-length rows, `N`/`K` spawns, legend for objects).
2. List it in an act in `shared/levels/campaign.json`.
3. Add a two-player solution to `tools/solutions.mjs`. `npm test` then also checks that a human can solve it with the bot, in both roles.

## Publishing

Copy `deploy.example.json` to `deploy.json` and fill in your own server, SSH key and paths. `deploy.json` is git-ignored. `deploy.ps1` reads it and does the following:

1. Runs the tests and builds. JS and CSS links get `?v=<timestamp>`.
2. Unpacks the client into `<webroot>/<path>/`. Only that folder is touched.
3. Starts the server as a Docker stack in `<stack>`, listening on `127.0.0.1:<port>`. Player-made levels are kept in `data/`.
4. Writes the nginx rule for `<socketPrefix>/` to `<nginxConf>` and reloads nginx.

The `-ClientOnly` and `-ServerOnly` flags publish only one of the parts.
