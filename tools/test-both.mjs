// Vaktar att varje boss kräver båda spelarnas krafter, i varje lager.
// För varje boss och lager tas en spelares krafter bort. Två spelare som inte stannar död, som hoppar fritt mellan
// alla rutor som går att nå och trycker på allt, ska ändå aldrig kunna bryta lagret.
//   node tools/test-both.mjs [slumpade försök per lager] [bara den här bossen]
import { Sim, ROLES, ABILITIES } from '../shared/sim.js';
import { bossHall, faceHall, FACES, BOSS_KINDS } from '../shared/adventure.js';
import { Bot } from '../shared/bot.js';
import { rngOf } from '../shared/rooms.js';
import { split, mine } from './split.mjs';

await split(import.meta.url);
const n = +process.argv[2] || 3, only = process.argv[3], DT = 1 / 60, SECS = 45;
// Krafterna som gör att en spelare kommer över ett hinder. Räknat snällt: finns kraften når den överallt.
const OVER = { _: ['bridge', 'dash', 'toss', 'carry'], ':': ['lantern', 'bridge'], G: ['phase'] };
function reach(sim, p) {
  const own = sim.powers(p), all = [...own, ...sim.powers(sim.mate(p))], key = (x, y) => x + ',' + y, q = [[Math.floor(p.x), Math.floor(p.y)]], seen = new Set([key(...q[0])]);
  const can = (t) => !OVER[t] || (t === 'G' ? own : all).some((a) => OVER[t].includes(a) && !(a === 'toss' && p.i) && !(a === 'dash' && !p.i));
  for (const [x, y] of q) for (const [a, b] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
    const v = sim.ents.find((e) => e.x === a && e.y === b && (e.type === 'veil' || e.type === 'door'));
    if (seen.has(key(a, b)) || sim.tile(a, b) === '#' || !can(sim.tile(a, b)) || (v && (v.type === 'door' || (v.role !== p.role && !own.includes('mask'))))) continue;
    seen.add(key(a, b)); q.push([a, b]);
  }
  return q.filter(([x, y]) => sim.tile(x, y) !== '_');
}
// Går lagret att bryta utan den här spelarens krafter?
function broken(L, layer, role, seed) {
  const rng = rngOf(seed), was = { ...L.abilities, [role]: [] };
  const sim = new Sim({ ...L, acts: undefined, abilities: was }), e = sim.boss, cells = sim.players.map((p) => reach(sim, p)), bots = sim.players.map((p) => new Bot(sim, p.i));
  e.layer = layer;
  const other = sim.ents.find((o) => o.half); if (other) other.layer = layer;
  const go = [[0, 0], [0, 0]], put = (p) => { const [x, y] = rng.pick(cells[p.i]); if (sim.canEnter(x, y, p)) { p.x = x + 0.5; p.y = y + 0.5; p.cell = [x, y]; p.gate = y * sim.w + x; } };
  const style = seed % 3; // fritt fram, botarnas egen taktik, eller stå kvar länge på samma plats
  if (e.mode === 'sleep') e.mode = 'chase';
  while (sim.time < SECS) {
    for (const p of sim.players) {
      if (!p.alive) { p.alive = true; put(p); }
      p.safe = 0; p.dead = false;
      if (style === 1 && rng() > 0.01) { const v = bots[p.i].update(DT); sim.movePlayer(p, v[0], v[1], DT); continue; }
      if (rng() < (style === 2 ? 0.003 : 0.02)) put(p);
      if (rng() < 0.06) go[p.i] = rng() < (style === 2 ? 0.8 : 0.3) ? [0, 0] : rng.pick([[1, 0], [-1, 0], [0, 1], [0, -1]]);
      if (rng() < 0.1) p.dir = rng.pick([[1, 0], [-1, 0], [0, 1], [0, -1]]);
      if (rng() < 0.08) sim.action(p.i, rng.pick([...sim.powers(p), 'interact']));
      sim.movePlayer(p, ...go[p.i], DT);
    }
    sim.update(DT);
    if (e.layer > layer) return sim.time;
  }
  return 0;
}
// Tråden räknas som bådas: den behöver ingen kraft, men lyktan eller vägen dit gör det.
const LAIRS = [...BOSS_KINDS.filter((k) => k !== 'unlit').map((k) => [k, (s) => bossHall(k, s)]), ...FACES.flat().map((k) => ['face ' + k, (s) => faceHall(k, s)]), ['unlit', (s) => bossHall('unlit', s).acts[5]]];
let bad = 0;
LAIRS.forEach(([name, make], k) => {
  if (!mine(k) || (only && name !== only)) return;
  const weak = new Set(), N = make(7919).entities.find((q) => q.type === 'boss').phases.length;
  for (let layer = 0; layer < N; layer++) for (const role of ROLES) for (let i = 0; i < n; i++) {
    const t = broken(make(7919 * (i + 1)), layer, role, i * 31 + layer * 7 + i);
    if (t) { weak.add(`layer ${layer + 1} breaks without ${role} (${make(7919).abilities[role].map((a) => ABILITIES[a].name).join(', ')}) after ${t.toFixed(0)} s`); break; }
  }
  if (weak.size) { bad++; console.log(`ALONE ${name}: ${[...weak].join(' · ')}`); }
});
if (bad || mine(0)) console.log(bad ? `${bad} bosses can be beaten without one of the players` : 'Every boss needs both players’ powers, in every layer');
process.exit(bad ? 1 : 0);
