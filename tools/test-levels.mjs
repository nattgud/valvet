// Plays through the campaign levels with scripted solutions to prove that they can be completed.
//   node tools/test-levels.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Sim, DIRS, validateLevel } from '../shared/sim.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (id) => JSON.parse(fs.readFileSync(path.join(ROOT, 'shared/levels', id + '.json'), 'utf8'));
const DT = 1 / 60;

function hazards(sim) {
  const bad = new Set();
  for (const b of sim.beams) for (const [x, y] of b.cells) bad.add(x + ',' + y);
  for (const e of sim.ents) {
    if (e.type !== 'sentry' || sim.frozen(e)) continue;
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
      const x = Math.floor(e.px) + dx, y = Math.floor(e.py) + dy;
      if (Math.hypot(x + 0.5 - e.px, y + 0.5 - e.py) < 0.95) bad.add(x + ',' + y);
    }
  }
  return bad;
}

function nextStep(sim, p, tx, ty) {
  const sx = Math.floor(p.x), sy = Math.floor(p.y);
  if (sx === tx && sy === ty) return [tx, ty];
  const bad = hazards(sim);
  const key = (x, y) => x + ',' + y;
  const prev = new Map([[key(sx, sy), null]]);
  const q = [[sx, sy]];
  while (q.length) {
    const [x, y] = q.shift();
    if (x === tx && y === ty) break;
    for (const [dx, dy] of Object.values(DIRS)) {
      const nx = x + dx, ny = y + dy, k = key(nx, ny);
      // Whoever carries a lit lantern lights up the shadow floor ahead while walking
      const ok = sim.canEnter(nx, ny) || (p.lantern && sim.tile(nx, ny) === ':' && !sim.solidAt(nx, ny));
      if (prev.has(k) || !ok || (bad.has(k) && !(nx === tx && ny === ty))) continue;
      prev.set(k, [x, y]);
      q.push([nx, ny]);
    }
  }
  let cur = key(tx, ty);
  if (!prev.has(cur)) return null;
  let node = [tx, ty];
  while (prev.get(key(...node)) && key(...prev.get(key(...node))) !== key(sx, sy)) node = prev.get(key(...node));
  return node;
}

function step(sim, inputs) {
  for (const p of sim.players) {
    const [mx, my] = inputs[p.i] || [0, 0];
    sim.movePlayer(p, mx, my, DT);
  }
  sim.update(DT);
}

function run(sim, cmds, log) {
  for (const c of cmds) {
    const [op, ...a] = c;
    if (op === 'go') {
      const goals = a[0];
      let t = 0;
      for (;;) {
        const inputs = {};
        let done = true;
        for (const [i, [tx, ty]] of Object.entries(goals)) {
          const p = sim.players[i];
          if (!p.alive) throw new Error(`Player ${p.role} died on the way to ${tx},${ty} (${log()})`);
          const cx = tx + 0.5, cy = ty + 0.5;
          if (Math.floor(p.x) === tx && Math.floor(p.y) === ty && Math.hypot(cx - p.x, cy - p.y) < 0.08) continue;
          done = false;
          const n = nextStep(sim, p, tx, ty);
          if (!n) { inputs[i] = [0, 0]; continue; }
          const dx = n[0] + 0.5 - p.x, dy = n[1] + 0.5 - p.y, d = Math.hypot(dx, dy);
          const k = Math.min(1, d / (4.2 * DT));
          inputs[i] = [(dx / d) * k, (dy / d) * k];
        }
        if (done) break;
        step(sim, inputs);
        if ((t += DT) > 40) throw new Error(`Did not arrive: ${JSON.stringify(goals)} (${log()})`);
      }
    } else if (op === 'act') {
      sim.action(a[0], a[1]);
      step(sim, {});
    } else if (op === 'face') {
      sim.players[a[0]].dir = DIRS[a[1]];
    } else if (op === 'push') {
      const [i, dir, n] = a;
      const [dx, dy] = DIRS[dir];
      let pushes = 0, t = 0;
      while (pushes < n) {
        const before = sim.events.length;
        step(sim, { [i]: [dx, dy] });
        if (sim.events.slice(before).some((e) => e.t === 'push')) pushes++;
        if ((t += DT) > 10) throw new Error(`Could not push ${dir} (${log()})`);
      }
      for (let k = 0; k < 20; k++) step(sim, {});
    } else if (op === 'wait') {
      for (let t = 0; t < a[0]; t += DT) step(sim, {});
    } else if (op === 'until') {
      let t = 0;
      while (!a[0](sim)) { step(sim, {}); if ((t += DT) > 30) throw new Error('Waited in vain: ' + a[1]); }
    } else throw new Error('Unknown command ' + op);
  }
}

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
