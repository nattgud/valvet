// Låter två botar möta varje boss i många slumpade salar, vända åt alla håll. De följer bossens egen taktik.
//   node tools/test-bosses.mjs [antal per boss] [bara den här bossen] [första fröet]
import { Sim, validateLevel } from '../shared/sim.js';
import { bossHall, BOSS_KINDS } from '../shared/adventure.js';
import { run } from './run.mjs';

const n = +process.argv[2] || 10, only = process.argv[3], first = +process.argv[4] || 1;
let failed = 0;
for (const kind of BOSS_KINDS) {
  if (only && only !== 'all' && kind !== only) continue;
  let ok = 0, time = 0, deaths = 0, worst = 0;
  for (let s = first; s < first + n; s++) {
    const L = bossHall(kind, s * 7919), sim = new Sim(L);
    const log = () => `t=${sim.time.toFixed(0)} deaths=${sim.deaths} ` + sim.players.map((p) => `${p.role}=${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
    try {
      const errs = validateLevel(L);
      if (errs.length) throw new Error(errs.join(' | '));
      if (new Set(L.tiles.map((r) => r.length)).size > 1) throw new Error('uneven rows');
      run(sim, L.solution, log);
      if (!sim.complete) throw new Error('not completed ' + log());
      ok++; time += sim.time; deaths += sim.deaths; worst = Math.max(worst, sim.deaths);
    } catch (e) { failed++; console.log(`FAIL ${kind} seed ${s}: ${e.message}\n${process.env.SHOW ? L.tiles.join('\n') + e.stack : ''}`); }
  }
  console.log(`${kind}: ${ok}/${n} won, mean ${(time / ok).toFixed(0)} s, ${(deaths / ok).toFixed(1)} falls per fight, at most ${worst}`);
}
process.exit(failed ? 1 : 0);
