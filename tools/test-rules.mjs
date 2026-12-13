// Lägen som har gått fel förut och aldrig får göra det igen.
import fs from 'fs';
import { Sim } from '../shared/sim.js';
import { run } from './run.mjs';
import { foldSolution } from '../shared/shape.js';
import { shapeOf } from './shapes.mjs';

const load = (id) => new Sim(JSON.parse(fs.readFileSync(new URL(`../shared/levels/${id}.json`, import.meta.url), 'utf8')));
let failed = 0;
const check = (name, fn) => {
  let ok = false, why = '';
  try { ok = fn(); } catch (e) { why = ': ' + e.message; }
  if (!ok) failed++;
  console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${why}`);
};

check('Passing Light: the one left behind can always be let through', () => {
  const s = load('passing-light');
  run(s, foldSolution([
    ['go', { 0: [7, 3], 1: [3, 3] }], ['wait', 0.1], ['go', { 0: [11, 3] }], ['wait', 6],
    ['go', { 0: [11, 1] }], ['wait', 0.2], ['go', { 1: [10, 3] }],
    ['go', { 0: [12, 3], 1: [10, 3] }], ['go', { 0: [15, 3] }], ['go', { 0: [18, 3] }], ['wait', 6],
    ['go', { 0: [19, 1] }], ['wait', 0.2], ['go', { 1: [18, 3] }], ['go', { 0: [19, 2], 1: [19, 4] }],
  ], shapeOf('passing-light'), [[1, 2], [1, 4]]), () => 't=' + s.time.toFixed(1));
  return s.complete;
});

check('Both players on exactly the same spot do not crash the Thread', () => {
  const s = load('the-warden');
  for (const p of s.players) { p.x = 5.5; p.y = 6.5; }
  for (let i = 0; i < 60; i++) s.update(1 / 60);
  return !!s.threadLine() && s.players.every((p) => Number.isFinite(p.x));
});

check('A boss waiting at the checkpoint cannot strike right after a respawn', () => {
  const s = load('the-warden'), b = s.boss;
  b.mode = 'chase'; b.px = s.players[0].sx; b.py = s.players[0].sy;
  const back = [0, 0];
  let ok = true;
  for (let i = 0; i < 60 * 8; i++) {
    s.update(1 / 60);
    for (const e of s.takeEvents()) {
      if (e.t === 'respawn') back[e.p] = s.time;
      if (e.t === 'die' && back[e.p] && s.time - back[e.p] < 2.5) ok = false;
    }
  }
  return ok && back.some(Boolean);
});

check('A shade always gets out of a doorway, wherever the players stand', () => {
  const tiles = ['#############', '#.....#.....#', '#.....#.....#', '#.....#.....#', '#...........#', '#.....#.....#', '#.....#.....#', '#....E#E....#', '#############'];
  let stuck = 0;
  for (let y = 1.5; y <= 7.5; y += 0.25) for (let x = 1.5; x <= 4.5; x += 0.25) for (const [ex, ey] of [[6.15, 4.37], [6.5, 4.5], [6.8, 4.65], [9.5, 2.5]]) {
    const s = new Sim({ id: 't', name: 't', tiles, entities: [{ type: 'spawn', role: 'nova', x: 1, y: 1 }, { type: 'spawn', role: 'ask', x: 1, y: 1 }, { type: 'shade', x: 9, y: 2, speed: 2.3 }], abilities: { nova: [], ask: [] } });
    const e = s.ents.find((q) => q.type === 'shade');
    for (const p of s.players) { p.x = x; p.y = y; }
    e.px = ex; e.py = ey; e.awake = true;
    let hit = false;
    for (let i = 0; i < 60 * 10 && !hit; i++) { s.update(1 / 60); hit = s.players.some((p) => !p.alive); }
    if (!hit) stuck++;
  }
  if (stuck) throw new Error(stuck + ' positions where the shade got stuck');
  return true;
});

process.exit(failed ? 1 : 0);
