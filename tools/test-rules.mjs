// Lägen som har gått fel förut och aldrig får göra det igen.
import fs from 'fs';
import { Sim } from '../shared/sim.js';
import { run } from './run.mjs';
import { foldSolution } from '../shared/shape.js';
import { shapeOf } from './shapes.mjs';
import { LAST } from '../shared/adventure.js';
import { begin, watch, advance, isClean, isGold, heartsFor } from '../shared/tries.js';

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

// ---------- Hjärtan och hårt läge ----------
const step = (s, t) => { for (let i = 0; i < t * 60; i++) s.update(1 / 60); };
const hall = (ref) => { const s = load('the-warden'); begin(s, ref); return s; };
const Q = (o) => ({ type: 'quest', seed: 5, stage: 14, front: 14, hard: false, hurt: 0, out: 0, lost: 0, ...o });
// Spelar tills hjärtana är slut och ger läget efteråt
const loseAll = (s, ref) => {
  let w = null;
  for (let i = 0; i < 60 * 60; i++) {
    if (!s.outAt) for (const p of s.players) if (p.alive) { s.kill(p, 'fall'); break; }
    s.update(1 / 60);
    const n = watch(s, ref);
    if (n) { ref = n.ref; w = n; }
    if (w?.again || w?.back) return w;
  }
  throw new Error('never ran out');
};

check('Three hearts in a hall, five against a boss, none in the epilogue or in custom levels', () => heartsFor(Q()) === 3 && heartsFor(Q({ stage: 17 })) === 5
  && heartsFor(Q({ stage: LAST })) === 0 && heartsFor({ type: 'custom', code: 'X' }) === 0);
check('Without hearts one can fall forever', () => { const s = load('the-warden'); for (let i = 0; i < 9; i++) { s.kill(s.players[0], 'fall'); step(s, 1.4); } return !s.outAt && s.deaths >= 9; });
check('Falls cost shared hearts, the bot’s falls cost nothing', () => {
  const s = hall(Q()); s.free = 1;
  s.kill(s.players[0], 'fall'); s.kill(s.players[1], 'fall');
  return s.hearts === 2 && s.deaths === 2;
});
check('Out of hearts: everything stands still, then the hall starts over with all hearts', () => {
  const s = hall(Q()), w = loseAll(s, Q());
  if (!w.again || w.back || w.ref.out !== 1 || w.ref.hurt !== 0 || w.ref.lost !== 0) return false;
  s.retry();
  return s.hearts === 3 && !s.outAt && s.time === 0 && s.stats().deaths === 3 && s.stats().time > 0 && !isClean(s, w.ref) && advance(w.ref).out === 0;
});
check('Restarting from the menu does not bring hearts back, and neither does leaving', () => {
  const s = hall(Q()); s.kill(s.players[0], 'fall');
  const w = watch(s, Q()); s.restart();
  return s.hearts === 2 && w.ref.hurt === 1 && hall(w.ref).hearts === 2;
});
check('Hard: the third time the whole world starts over', () => {
  let ref = Q({ hard: true });
  for (let i = 1; i <= 2; i++) { const w = loseAll(hall(ref), ref); if (!w.again || w.ref.lost !== i) return false; ref = w.ref; }
  const w = loseAll(hall(ref), ref);
  return w.back && !w.again && w.ref.stage === 12 && w.ref.front === 12 && w.ref.lost === 0;
});
check('Hard: the count follows from hall to hall, and a new world starts from zero', () => advance(Q({ hard: true, lost: 2 })).lost === 2 && advance(Q({ hard: true, lost: 2, stage: 17, front: 17 })).lost === 0);
check('Playing an old hall again never costs the journey anything', () => {
  const ref = Q({ hard: true, lost: 2, stage: 3, front: 14, hurt: 1 }), s = hall(ref);
  if (s.hearts !== 3) return false;
  const w = loseAll(s, ref);
  s.retry();
  return w.again && !w.back && w.ref.lost === 2 && w.ref.hurt === 1 && !isClean(s, w.ref) && isClean(hall(ref), ref);
});
check('Nobody clears a hall while it is about to start over', () => {
  const s = hall(Q({ hurt: 2 })), e = [];
  s.level.tiles.forEach((r, y) => [...r].forEach((c, x) => { if (c === 'E') e.push([x + 0.5, y + 0.5]); }));
  s.kill(s.players[0], 'fall');
  s.players.forEach((p) => { p.alive = true; [p.x, p.y] = e[0]; });
  step(s, 3);
  return !s.complete && s.over;
});
check('A gold flame takes all five halls and the boss', () => !isGold([12, 13, 14, 15, 16], 2) && isGold([12, 13, 14, 15, 16, 17], 2) && !isGold(undefined, 2));

process.exit(failed ? 1 : 0);
