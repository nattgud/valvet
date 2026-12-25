// Kampanjens pusselsalar. De byggs av samma pusselgeneratorer som äventyrets salar men med fasta frön, så att
// varje sal alltid ser likadan ut. `node tools/halls.mjs` skriver om banfilerna i shared/levels.
// rooms: [sort, inställningar], bends: åt vilket håll vägen svänger efter varje rum (null = rakt fram)
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { roomFloor, rngOf } from '../shared/rooms.js';
import { flood } from '../shared/puzzles.js';
import { fold, foldSolution } from '../shared/shape.js';

const N = (text) => ({ who: 'nova', text }), A = (text) => ({ who: 'ask', text }), S = (text) => ({ who: 'story', text }), V = (text) => ({ who: 'vault', text });
export const HALLS = {
  '06-thin-ice': {
    name: 'Thin Ice', chapter: 2, theme: 'frost', seed: 11, h: 9, rooms: [['ice', { lvl: 1 }], ['ice', { lvl: 12, w: 14 }]], bends: ['cw'], push: true,
    hint: 'On ice a block slides until something stops it. If there is no wall in the right spot, Nova can stand there instead. The bell puts the block back.',
    intro: [S('The floor of the cold store has frozen over.'), A('I only gave it a nudge, and it went all the way across the room.'), N('Then nudge it at me. I am very good at standing still.')],
    outro: [A('You just stood there while a ton of stone came at you.'), N('It stopped, did it not? You have good aim.')],
  },
  '08-duet': {
    name: 'Duet', chapter: 2, theme: 'archive', seed: 4, h: 13, rooms: [['melody', { lvl: 21, cut: 'round' }]], bends: [], flipX: true,
    hint: 'The signs on the wall show which stones to step on. One dot first, then two dots, and so on. Amber stones sing for Nova, teal stones for Ask.',
    intro: [S('A song is carved into the wall, and the stones in the floor know how it goes.'), N('Half of it is written in my colour.'), A('And the other half in mine. We sing it together.')],
    outro: [N('You came in late on the third note.'), A('That is called style.')],
  },
  '12-in-step': {
    name: 'In Step', chapter: 3, theme: 'clockwork', seed: 9, h: 7, rooms: [['spikes', { lvl: 1 }], ['spikes', { lvl: 16 }]], bends: [], flipX: true,
    hint: 'The spikes follow a beat. Wait on the safe floor, then go right after they sink. The last field only sinks while someone stands on the plate.',
    intro: [S('Steel teeth rise and fall in the floor, as even as a heartbeat.'), A('Up, down, up, down. It is almost a dance.'), N('Then count us in, and do not step on my toes.')],
    outro: [A('We never missed a beat.'), N('My knees would like a word with you.')],
  },
  '13-twin-statues': {
    name: 'The Mirror Guards', chapter: 3, theme: 'clockwork', seed: 21, h: 11, rooms: [['twins', { lvl: 13 }]], bends: [], transpose: true,
    hint: 'Your statue moves when you walk from one mosaic tile to another, but in the opposite direction. If a wall stops only one of you, the distance between you changes. Use that.',
    intro: [S('Two stone guards stand on the mosaic. When Nova steps left, one of them steps right.'), N('It is copying me. Backwards.'), A('Mine too. Let us walk them onto their plates.')],
    outro: [N('I waved goodbye. It waved back with the wrong hand.'), A('I think yours liked you.')],
  },
  '17-two-colours': {
    name: 'Two Colours', chapter: 4, theme: 'bound', seed: 6, h: 11, rooms: [['veils', { lvl: 14, k: 5 }]], bends: ['ccw'],
    hint: 'You can always walk through your own colour. Pulling a lever makes every veil change colour, so check where your partner is standing first.',
    intro: [S('The corridors are hung with veils of light, some amber and some teal.'), A('My hand goes straight through this one. The other one feels like a wall.'), N('And for me it is the other way around.')],
    outro: [A('Amber, teal, amber, teal. I will see them when I close my eyes.'), V('BOTH COLOURS HAVE PASSED.')],
  },
  '18-the-cipher': {
    name: 'The Cipher', chapter: 4, theme: 'archive', seed: 15, h: 9, rooms: [['cipher', { lvl: 1, cut: 'octagon' }], ['cipher', { lvl: 12, cut: 'funnel' }]], bends: ['ccw', 'ccw'], transpose: true,
    hint: 'One of you stands on the plate so that the signs on the wall light up. The other turns the dials. Match the number of dots, not the order on the wall.',
    intro: [S('Brass dials wait in the floor. The wall behind them is blank.'), N('Stand here a moment. Look, there is writing, but only while I stay.'), A('Then you read, and I turn.')],
    outro: [A('You could have said "the round one with the spikes" a little earlier.'), N('It is called a sun.')],
  },
  '19-the-rings': {
    name: 'The Rings', chapter: 4, theme: 'vault', seed: 8, h: 9, rooms: [['portals', {}], ['portals', { letters: 'GHJKLM' }]], bends: [], flipX: true,
    hint: 'Rings with the same letter are connected. Each of you has a plate to find behind the walls. When both are held, the way on opens.',
    intro: [S('Rooms without doors. Only rings of light in the floor.'), A('I stepped into this one and came out over there.'), N('Do not do that again without warning me.')],
    outro: [N('I left my stomach somewhere between the second ring and the third.'), A('We can go back for it.'), N('We can not.')],
  },
  '20-one-breath': {
    name: 'One Breath', chapter: 4, theme: 'garden', seed: 3, h: 7, rooms: [['breath', { lvl: 1, w: 11 }], ['breath', { lvl: 9, w: 11 }], ['breath', { lvl: 1, w: 13 }]], bends: ['ccw', 'cw'],
    hint: 'Each stone breaks when you leave it. Plan a route that crosses every stone exactly once and ends on the other side. If you get stuck, step off and the floor mends.',
    intro: [S('Pale stones hang over the dark. They crack under the lightest step.'), N('They will hold once. Not twice.'), A('Then we do not turn around.')],
    outro: [A('I held my breath the whole way.'), N('So did the floor.')],
  },
  '23-nine-lamps': {
    name: 'Nine Lamps', chapter: 5, theme: 'engine', seed: 13, h: 11, rooms: [['lamps', { lvl: 19, cut: 'octagon' }]], bends: [null],
    hint: 'Touching a lamp also switches the lamps directly beside it. Touching the same lamp twice changes nothing, so every lamp needs at most one touch.',
    intro: [S('Nine lamps guard the engine hall. They do not burn one by one.'), A('I lit that one, and its neighbour went out.'), N('They are tied together. Like us, then.')],
    outro: [N('All nine. I was sure the last one hated me.'), V('THERE IS LIGHT IN THE ENGINE AGAIN.')],
  },
  '24-white-mist': {
    name: 'White Mist', chapter: 5, theme: 'frost', seed: 18, h: 7, rooms: [['mist', { lvl: 14, w: 26 }]], bends: ['ccw'],
    hint: 'While someone stands on the plate you can both see which stones are real. Let one of you stand and the other one walk, and pull the lever on the far side.',
    intro: [S('Steam from the engines fills the hall. There is a floor beneath it, in places.'), A('In places?'), N('Stand on that plate and do not move. I think I can see it.')],
    outro: [N('You can let go of the plate now.'), A('I would rather not move at all for a while.')],
  },
  '25-frozen-song': {
    name: 'The Frozen Song', chapter: 5, theme: 'bound', seed: 25, h: 9, rooms: [['ice', { lvl: 13 }], ['melody', { lvl: 21 }]], bends: ['cw'], flipX: true, push: true,
    hint: 'Everything here is something you have already learned: first the sliding block, then the singing stones.',
    intro: [S('Ice from above has reached the choir hall.'), N('The song is still there under the frost.'), A('One block, one song. We know this.')],
    outro: [A('We are getting good at this.'), V('YES.'), A('Did it just agree with me?')],
  },
  '26-the-last-gate': {
    name: 'The Last Gate', chapter: 5, theme: 'engine', seed: 32, h: 9, rooms: [['portals', {}], ['twins', { lvl: 24 }], ['spikes', { lvl: 22 }]], bends: ['cw', 'cw', 'cw'],
    hint: 'Three old locks in a row: rings, statues and spikes. Each of them opens the same way as it did before.',
    intro: [S('The road to the engines is barred by three of the oldest locks in the Vault.'), N('Rings, statues and steel.'), A('It has been saving up.')],
    outro: [N('I can hear the engines through the floor.'), A('Then we are nearly there.')],
  },
};

export function buildHall(id) {
  const q = HALLS[id], H = q.h, mid = (H - 1) / 2, rng = rngOf(q.seed * 7919);
  let n = 0;
  const ch = () => 'abcdefghijklmnopqrstuvwxyz'[n++];
  const r = roomFloor(1, rng, ch, q.rooms, H);
  const profile = r.g.map((_, y) => (y === mid ? '.' : '#'));
  const bends = q.bends.map((turn, i) => turn && { at: r.doors[i], turn, profile }).filter(Boolean);
  const sh = fold(r.g, bends, { flipX: q.flipX, flipY: q.flipY, transpose: q.transpose, max: 48 });
  if (!sh || sh.g.length > 32) throw new Error(`${id}: the hall does not fit (${sh ? sh.g[0].length + 'x' + sh.g.length : 'folds into itself'})`);
  const ents = r.ents.map(sh.ent), spawn = r.spawn.map((p) => sh.pt(...p));
  // Minnesfragmentet ligger på vanligt golv som går att nå, så långt från den raka vägen som möjligt
  const road = r.g[0].map((_, x) => sh.pt(x, mid)), taken = new Set([...ents.map((e) => e.x + ',' + e.y), ...spawn.map(String), ...road.map(String)]);
  const far = ([x, y]) => Math.min(...road.map(([a, b]) => Math.abs(a - x) + Math.abs(b - y)));
  const solid = new Set(ents.filter((e) => !['plate', 'door', 'checkpoint', 'veil', 'spike'].includes(e.type)).map((e) => e.x + ',' + e.y));
  const spots = [...flood(sh.g, ...spawn[0], solid)].map((k) => k.split(',').map(Number)).filter(([x, y]) => sh.g[y][x] === '.' && !taken.has(x + ',' + y));
  const best = Math.max(...spots.map(far)), [x, y] = rng.pick(spots.filter((p) => far(p) === best));
  return {
    level: {
      id, name: q.name, chapter: q.chapter, theme: q.theme, abilities: { nova: [], ask: q.push ? ['push'] : [] }, hint: q.hint,
      tiles: sh.g.map((row) => row.join('')), intro: q.intro, outro: q.outro,
      entities: [{ type: 'spawn', role: 'nova', x: spawn[0][0], y: spawn[0][1] }, { type: 'spawn', role: 'ask', x: spawn[1][0], y: spawn[1][1] }, { type: 'shard', x, y }, ...ents],
    },
    solution: foldSolution(r.solution, sh, r.spawn),
  };
}

const here = fileURLToPath(import.meta.url);
if (process.argv[1] && path.resolve(process.argv[1]) === here) {
  const dir = path.resolve(path.dirname(here), '../shared/levels');
  const list = (a) => `[\n${a.map((v) => '    ' + JSON.stringify(v)).join(',\n')}\n  ]`;
  for (const id of Object.keys(HALLS)) {
    const { level } = buildHall(id);
    const body = Object.entries(level).map(([k, v]) => `  "${k}": ${Array.isArray(v) ? list(v) : JSON.stringify(v)}`).join(',\n');
    fs.writeFileSync(path.join(dir, id + '.json'), `{\n${body}\n}\n`);
    console.log(`${id}  ${level.tiles[0].length}x${level.tiles.length}`);
  }
}
