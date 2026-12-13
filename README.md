# Valvet

A top-down real-time puzzle adventure for two players online. Nova and Ask have different abilities and must work together to make their way through the halls of the Vault. You can also practise alone with a bot partner.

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
| `npm test` | Plays every campaign level with scripted solutions, then again with one scripted player and the bot partner (both roles), and then random floors of the Endless Vault |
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
shared/vault.js      Builds the floors of the Endless Vault from a seed, each with its own solution
shared/bot.js        The bot partner used in practice mode
shared/levels/       The campaign levels and campaign.json
server/              Express + Socket.IO: rooms, matchmaking, saved levels
public/              The client: game, editor, styles and icons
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
