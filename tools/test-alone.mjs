// Vaktar att alla rum kräver samarbete: tas en av krafterna bort ska rummet inte gå att klara.
// Två outtröttliga slumpvandrare går runt, trycker, knuffar och använder krafterna som är kvar. Hittar de ut finns en genväg.
//   node tools/test-alone.mjs [försök per kraft] [sekunder per försök] [bara de här rummen...]
//   PATH_LOG=40 visar de sista stegen i lösningen, FULL=1 kollar också hur ofta de klarar rummet med alla krafter
import fs from 'fs';
import { Sim } from '../shared/sim.js';
import { roomFloor, rngOf, usesOf } from '../shared/rooms.js';
import { Bot } from '../shared/bot.js';
import { ALL_ROOMS, powersFor } from './pick-all.mjs';
import { powersAt, planFor } from '../shared/adventure.js';
import { split, mine } from './split.mjs';

await split(import.meta.url);
const N = +process.argv[2] || 16, SECS = +process.argv[3] || 50, only = process.argv.slice(4), LOG = +process.env.PATH_LOG || 0, DT = 1 / 60;
const SIDES = [[1, 0], [-1, 0], [0, 1], [0, -1]];
const cell = (p) => [Math.floor(p.x), Math.floor(p.y)];

function wander(sim, rng) {
  const bots = [new Bot(sim, 0), new Bot(sim, 1)], jobs = [null, null], log = [];
  const plan = (p, i) => {
    const seen = [];
    bots[i].search((x, y) => { seen.push([x, y]); return false; }, new Set());
    const out = seen.filter(([x, y]) => sim.tile(x, y) === 'E'), near = seen.filter(([x, y]) => sim.ents.some((e) => !e.removed && e.type !== 'checkpoint' && Math.abs(e.x - x) + Math.abs(e.y - y) < 2));
    const far = seen.sort((a, b) => b[0] - a[0])[0];
    const to = out.length ? rng.pick(out) : near.length && rng() < 0.5 ? rng.pick(near) : far && rng() < 0.3 ? far : seen.length ? rng.pick(seen) : cell(p);
    return { to, end: sim.time + 6, acts: 1 + Math.floor(rng() * 3), wait: 0 };
  };
  const move = (p, i) => {
    if (!p.alive) { jobs[i] = null; return; }
    const j = jobs[i] || (jobs[i] = plan(p, i));
    let v = [0, 0];
    if (j.wait > sim.time) v = j.push || v;
    else {
      const path = j.there ? null : bots[i].search((x, y) => x === j.to[0] && y === j.to[1], new Set());
      if (path && path.length > 1 && sim.time < j.end) v = bots[i].steer(path[1]);
      else {
        j.there = true;
        if (j.acts-- > 0 && sim.tile(...cell(p)) !== 'E') {
          p.dir = rng.pick(SIDES);
          j.push = rng() < 0.35 ? p.dir : null;
          sim.action(i, rng() < 0.45 ? 'interact' : rng.pick([...sim.powers(p), 'interact']));
          j.wait = sim.time + rng() * (rng() < 0.3 ? 2.5 : 0.5);
        } else jobs[i] = null;
      }
    }
    sim.movePlayer(p, v[0], v[1], DT);
  };
  for (let n = 0; sim.time < SECS && !sim.complete; n++) {
    sim.players.forEach(move);
    sim.update(DT);
    if (LOG && n % 15 === 0) log.push(sim.players.map((p) => `${p.x.toFixed(1)},${p.y.toFixed(1)}${p.alive ? '' : ' dead'}`).join(' / '));
  }
  return { won: sim.complete, log };
}

const jobs = ALL_ROOMS.filter((r) => usesOf(r).length).map((name) => ({
  name, gone: usesOf(name).map((a) => [a, [a]]),
  make: (s) => {
    let c = 0;
    const ch = () => 'abcdefghijklmnopqrstuvwxy'[c++ % 25];
    ch.back = (q) => { c -= q; };
    const r = roomFloor(1 + s * 2, rngOf(s * 977 + 5), ch, [name]), spawn = (role, [x, y]) => ({ type: 'spawn', role, x, y });
    return { tiles: r.g.map((x) => x.join('')), entities: [spawn('nova', r.spawn[0]), spawn('ask', r.spawn[1]), ...r.ents], abilities: powersFor(name) };
  },
}));
// De handbyggda salarna, med krafterna man har i den världen. Där tas en hel spelares krafter bort.
const marks = new Map();
for (let s = 1; s < 30; s++) planFor(s).forEach((p, stage) => p.mark && marks.set(p.mark, stage));
for (const [id, stage] of marks) {
  const L = JSON.parse(fs.readFileSync(new URL(`../shared/levels/${id}.json`, import.meta.url), 'utf8')), own = powersAt(stage);
  const abilities = Object.fromEntries(['nova', 'ask'].map((r) => [r, L.abilities[r].filter((a) => own[r].includes(a))]));
  jobs.push({ name: id, gone: ['nova', 'ask'].map((r) => [`${r} (${abilities[r].join(', ') || 'no powers'})`, abilities[r]]).filter((g) => g[1].length), make: () => ({ ...L, abilities }) });
}
let bad = 0;
jobs.forEach(({ name, gone, make }, k) => {
  if (!mine(k) || (only.length && !only.includes(name))) return;
  for (const [label, lost] of [...gone, ...(process.env.FULL ? [['nothing', []]] : [])]) {
    let won = 0;
    for (let s = 0; s < N && (!lost.length || !won); s++) {
      const L = make(s), was = L.abilities, sim = new Sim({ ...L, abilities: { nova: was.nova.filter((a) => !lost.includes(a)), ask: was.ask.filter((a) => !lost.includes(a)) } });
      const r = wander(sim, rngOf(s * 13 + k));
      if (!r.won) continue;
      won++;
      if (lost.length) { bad++; console.log(`ALONE ${name}: solved without ${label} after ${sim.time.toFixed(0)} s${LOG ? `\n${L.tiles.join('\n')}\n${r.log.slice(-LOG).join(' | ')}` : ''}`); }
    }
    if (!lost.length) console.log(`${name}: ${won}/${N} with all powers`);
  }
});
if (bad || mine(0)) console.log(bad ? `${bad} shortcuts found` : 'No room can be solved without both powers');
process.exit(bad ? 1 : 0);
