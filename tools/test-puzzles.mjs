// Spelar varje sorts pusselrum för sig, många gånger, och räknar hur många olika uppställningar det blir.
//   node tools/test-puzzles.mjs [antal] [bara den här sorten]
import { Sim } from '../shared/sim.js';
import { roomFloor, rngOf } from '../shared/rooms.js';
import { ALL_ROOMS, powersFor } from './pick-all.mjs';
import { run } from './run.mjs';
import { play, convert } from './botplay.mjs';
import { split, mine } from './split.mjs';

await split(import.meta.url);

const count = +process.argv[2] || 40, only = process.argv[3];
let bad = 0;
for (const [k, name] of ALL_ROOMS.entries()) {
  if (!mine(k)) continue;
  if (only && !name.startsWith(only)) continue;
  const looks = new Set(), answers = new Set();
  let failed = 0, ms = 0, worst = 0, time = 0;
  for (let i = 0; i < count; i++) for (const lvl of [1, 8, 25]) {
    let n = 0;
    const ch = () => 'abcdefghijklmnopqrstuvwxy'[n++ % 25];
    ch.back = (k) => { n -= k; };
    const t0 = performance.now(), r = roomFloor(lvl, rngOf(i * 977 + lvl), ch, [name]), dt = performance.now() - t0;
    ms += dt; worst = Math.max(worst, dt);
    const L = { tiles: r.g.map((x) => x.join('')), entities: [{ type: 'spawn', role: 'nova', x: r.spawn[0][0], y: r.spawn[0][1] }, { type: 'spawn', role: 'ask', x: r.spawn[1][0], y: r.spawn[1][1] }, ...r.ents], abilities: powersFor(name) };
    looks.add(JSON.stringify([L.tiles, r.ents])); answers.add(JSON.stringify(r.solution));
    const sol = r.solution.map(([op, ...a]) => (op === 'until' ? [op, (s) => a[0](s, { pt: (x, y) => [x, y], or: (x, o) => o }), a[1]] : [op, ...a]));
    const sim = new Sim(L), log = () => `t=${sim.time.toFixed(1)} nova=${sim.players[0].x.toFixed(1)},${sim.players[0].y.toFixed(1)} ask=${sim.players[1].x.toFixed(1)},${sim.players[1].y.toFixed(1)}`;
    let who = 'two players';
    try {
      // Dörren ska vara stängd tills pusslet är löst
      run(sim, sol, log);
      if (!sim.complete) throw new Error('not completed');
      if (sim.deaths && name !== 'nest') throw new Error('deaths');
      time += sim.time;
      if (i % 4 === 0 && !process.env.NOBOT) for (const me of [0, 1]) { who = 'bot, you=' + (me ? 'Ask' : 'Nova'); play(L, me, convert(sol, me)); }
    } catch (e) { if (failed++ < 2) console.log(`FAIL ${name} #${i} lvl ${lvl} ${who}: ${e.message}${process.env.SHOW ? '\n' + L.tiles.join('\n') : ''}`); }
  }
  bad += failed;
  console.log(`${name.padEnd(8)} ${count * 3 - failed}/${count * 3} OK, ${looks.size} layouts, ${answers.size} answers, ${(time / (count * 3)).toFixed(0)} s, ${(ms / count / 3).toFixed(1)} ms (max ${worst.toFixed(0)})`);
}
process.exit(bad ? 1 : 0);
