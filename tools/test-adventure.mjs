// Bevisar att hela äventyret går att klara: spelar upp varje etapps lösning från första salen till Fyren.
//   node tools/test-adventure.mjs [antal resor] [första fröet] [bara den här etappen]
// Var tredje resa spelas också av en människa tillsammans med boten, i båda rollerna.
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Sim, validateLevel, ROLE_ABILITIES } from '../shared/sim.js';
import { makeStage, markFor, planFor, powersAt, stageInfo, STAGES, WORLDS } from '../shared/adventure.js';
import { usesOf } from '../shared/rooms.js';
import { split, mine } from './split.mjs';
import { foldSolution } from '../shared/shape.js';
import { SOLUTIONS } from './solutions.mjs';
import { run } from './run.mjs';
import { play, convert } from './botplay.mjs';

await split(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const raw = (id) => JSON.parse(fs.readFileSync(path.join(ROOT, 'shared/levels', id + '.json'), 'utf8'));
const seeds = +process.argv[2] || 12, first = +process.argv[3] || 1, one = process.argv[4];
let ok = 0, botOk = 0, failed = 0, time = 0, deaths = 0, skipped = 0;
const used = {};
for (let s = first; s < first + seeds; s++) {
  const seed = s * 7919;
  for (let f = 0; f < STAGES; f++) {
    if ((one !== undefined && +one !== f) || !mine(f)) continue;
    const mark = markFor(seed, f), L = makeStage(seed, f, mark && raw(mark)), plan = planFor(seed)[f];
    const sim = new Sim(L), log = () => `t=${sim.time.toFixed(1)} nova=${sim.players[0].x.toFixed(1)},${sim.players[0].y.toFixed(1)} ask=${sim.players[1].x.toFixed(1)},${sim.players[1].y.toFixed(1)}`;
    try {
      const errs = validateLevel({ ...L, width: 0 }).filter((e) => !e.startsWith('The level can be'));
      if (errs.length) throw new Error(errs.join(' | '));
      if (new Set(L.tiles.map((r) => r.length)).size > 1 || Math.max(L.tiles.length, L.tiles[0].length) > 64) throw new Error('Bad size ' + L.tiles[0].length);
      const own = powersAt(f);
      if (plan.picks) {
        // Varje byggd sal ska kräva minst en kraft från var och en, och aldrig en kraft som inte är hittad
        const uses = plan.picks.flatMap((p) => usesOf(p));
        for (const a of uses) used[a] = (used[a] || 0) + 1;
        // I den sista världen gäller varje rum de krafter som man har just där
        if (plan.walk) plan.picks.forEach((p, i) => { const W = WORLDS[plan.walk[i]].powers; for (const a of usesOf(p)) if (!W.nova.includes(a) && !W.ask.includes(a)) throw new Error(`${p} needs ${a}, which world ${plan.walk[i] + 1} does not give`); });
        const both = plan.walk ? { nova: uses.filter((a) => ROLE_ABILITIES.nova.includes(a)), ask: uses.filter((a) => ROLE_ABILITIES.ask.includes(a)) } : own;
        for (const role of ['nova', 'ask']) if (!uses.some((a) => both[role].includes(a))) throw new Error(`${role} has nothing to do in ${plan.picks}`);
        if (!plan.walk && uses.some((a) => !own.nova.includes(a) && !own.ask.includes(a))) throw new Error(`Needs a power that is not found yet: ${plan.picks}`);
      } else if (mark) for (const [op, i, a] of SOLUTIONS[mark] || []) if ((op === 'lantern' && !own.nova.includes('lantern')) || (op === 'push' && !own.ask.includes('push')) || (op === 'act' && a !== 'interact' && !own[['nova', 'ask'][i]].includes(a))) throw new Error('Needs a power that is not found yet: ' + mark);
      let sol = L.solution;
      if (mark) {
        // Villkor som är skrivna för banans ursprungliga läge går inte att spegla. De salarna provas av test-levels.mjs.
        if (!SOLUTIONS[mark] || SOLUTIONS[mark].some(([op]) => op === 'until' || op === 'fight')) { skipped++; continue; }
        const at = (role) => { const e = new Sim(raw(mark)).level.entities.find((q) => q.type === 'spawn' && q.role === role); return [e.x, e.y]; };
        sol = foldSolution(SOLUTIONS[mark], L.shape, [at('nova'), at('ask')]);
      }
      run(sim, sol, log);
      if (!sim.complete) throw new Error('Not completed (' + log() + ')');
      ok++; time += sim.time; deaths += sim.deaths;
      if (s % 3 === 1 && !mark && !process.env.NOBOT) for (const me of [0, 1]) {
        try { play(L, me, convert(sol, me)); botOk++; } catch (e) { throw new Error(`with the bot, you=${me ? 'Ask' : 'Nova'}: ${e.message}`); }
      }
    } catch (e) {
      failed++;
      if (failed <= 12) console.log(`FAIL seed ${seed} stage ${f} (${stageInfo(f).label}) ${plan.picks || mark || ''}: ${e.message}\n${process.env.SHOW ? L.tiles.join('\n') + e.stack : ''}`);
    }
  }
}
console.log(`Adventure: ${ok} stages OK, ${botOk} with the bot, ${skipped} covered by test-levels, ${failed} failed, mean ${(time / ok).toFixed(0)} s, ${deaths} falls`);
console.log('Powers needed per journey: ' + Object.entries(used).map(([a, n]) => `${a} ${(n / seeds).toFixed(0)}`).join(', '));
process.exit(failed ? 1 : 0);
