// Plays through the campaign levels with scripted solutions to prove that they can be completed.
//   node tools/test-levels.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Sim, validateLevel } from '../shared/sim.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (id) => JSON.parse(fs.readFileSync(path.join(ROOT, 'shared/levels', id + '.json'), 'utf8'));
import { run } from './run.mjs';
import { SOLUTIONS } from './solutions.mjs';

const campaign = JSON.parse(fs.readFileSync(path.join(ROOT, 'shared/levels/campaign.json'), 'utf8'));
let failed = 0;
for (const id of campaign.acts.flatMap((a) => a.levels)) {
  const raw = load(id);
  const errs = validateLevel(raw);
  const rows = raw.tiles.map((r) => r.length);
  if (new Set(rows).size > 1) errs.push('Rows have different lengths: ' + rows.join(','));
  const sim = new Sim(raw);
  const log = () => `t=${sim.time.toFixed(1)} nova=${sim.players[0].x.toFixed(1)},${sim.players[0].y.toFixed(1)} ask=${sim.players[1].x.toFixed(1)},${sim.players[1].y.toFixed(1)}`;
  try {
    if (errs.length) throw new Error(errs.join(' | '));
    run(sim, SOLUTIONS[id] || [], log);
    if (!sim.complete) throw new Error('The level was not completed (' + log() + ')');
    console.log(`OK   ${id}  ${sim.time.toFixed(1)} s, ${sim.deaths} deaths, ${sim.shards}/${sim.totalShards} shards`);
  } catch (e) {
    failed++;
    console.log(`FAIL ${id}: ${e.message}`);
  }
}
process.exit(failed ? 1 : 0);
