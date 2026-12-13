// Bevisar att våningarna i det oändliga Valvet går att klara: spelar upp varje rums lösning.
//   node tools/test-vault.mjs [antal frön] [första fröet] [högsta våningen]
import { Sim, validateLevel } from '../shared/sim.js';
import { makeFloor } from '../shared/vault.js';
import { run } from './run.mjs';
import { play, convert } from './botplay.mjs';

const seeds = +process.argv[2] || 12, first = +process.argv[3] || 1, top = +process.argv[4] || 15;
let dark = 0;
let botOk = 0, ok = 0, failed = 0, time = 0, deaths = 0;
for (let s = first; s < first + seeds; s++) for (let f = 1; f <= top; f++) {
  if (process.env.EVERY && f % process.env.EVERY) continue; // t.ex. EVERY=5 för bara bossar
  const L = makeFloor(s * 7919, f, 999);
  const sim = new Sim(L);
  sim.level.light = 999;
  const log = () => `t=${sim.time.toFixed(1)} nova=${sim.players[0].x.toFixed(1)},${sim.players[0].y.toFixed(1)} ask=${sim.players[1].x.toFixed(1)},${sim.players[1].y.toFixed(1)}`;
  try {
    const errs = validateLevel({ ...L, width: 0 }).filter((e) => !e.startsWith('The level can be'));
    if (errs.length) throw new Error(errs.join(' | '));
    if (new Set(L.tiles.map((r) => r.length)).size > 1 || Math.max(L.tiles.length, L.tiles[0].length) > 64) throw new Error('Bad size ' + L.tiles[0].length);
    run(sim, L.solution, log);
    if (!sim.complete) throw new Error('Not completed (' + log() + ')');
    ok++; time += sim.time; deaths += sim.deaths; if (sim.deaths >= 6) { dark++; console.log(`many falls: seed ${s * 7919} floor ${f}: ${sim.deaths}`); }
    if (s % 3 === 1) for (const me of [0, 1]) {
      try { play({ ...L, light: 0 }, me, convert(L.solution, me)); botOk++; } catch (e) { throw new Error(`with the bot, you=${me ? 'Ask' : 'Nova'}: ${e.message}`); }
    }
  } catch (e) {
    failed++;
    if (failed <= 12) console.log(`FAIL seed ${s * 7919} floor ${f}: ${e.message}\n${process.env.SHOW ? L.tiles.join('\n') + e.stack : ''}`);
  }
}
console.log(`Vault: ${ok} floors OK, ${botOk} with the bot, ${failed} failed, mean ${(time / ok).toFixed(0)} s, ${deaths} falls, ${dark} floors with six falls or more`);
process.exit(failed ? 1 : 0);
