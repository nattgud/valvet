// Mäter hur svåra bossarna är, värld för värld: två botar som reagerar sent och ibland tvekar, ungefär som människor.
// Först vana spelare, som väjer för det mesta. Sedan ovana, som bara ser faran ibland: där syns om bossen är ett hot alls.
// En boss som ovana spelare klarar utan att falla är för lätt, hur krånglig den än ser ut.
//   node tools/curve.mjs [fighter per boss] [bara den här bossen]
import { Sim } from '../shared/sim.js';
import { Bot } from '../shared/bot.js';
import { bossHall, BOSS_KINDS } from '../shared/adventure.js';
import { rngOf } from '../shared/rooms.js';
import { split, mine } from './split.mjs';
await split(import.meta.url);
const n = +process.argv[2] || 8, only = process.argv[3], DT = 1 / 60, CAP = 240;
const fights = (kind, k, LATE, blind) => {
  let falls = 0, time = 0, won = 0, lost = 0, shut = 0;
  for (let s = 1; s <= n; s++) {
    let L = bossHall(kind, s * 7919); if (L.acts) L = L.acts[L.acts.length - 1];
    const sim = new Sim(L), rng = rngOf(s * 31 + k), bots = [new Bot(sim, 0), new Bot(sim, 1)], q = [[], []], idle = [0, 0], turn = [0, 0];
    let dead = false, at5 = 0;
    while (sim.time < CAP && !dead) {
      const mv = bots.map((b, i) => {
        if (blind && sim.time >= turn[i]) { turn[i] = sim.time + 1 + rng() * 2; b.heedless = rng() < blind; }
        let v = b.update(DT);
        if (i === 0 && sim.boss.mode === 'sleep' && sim.players[0].alive) v = b.approach(Math.floor(sim.boss.px), Math.floor(sim.boss.py));
        q[i].push(v);
        if (rng() < 0.004) idle[i] = sim.time + 0.3 + rng() * 0.6;
        let d = q[i].length > LATE / DT ? q[i].shift() : [0, 0];
        if (Math.hypot(...v) < 0.9) d = v; // att ställa sig rätt på en ruta klarar alla
        return idle[i] > sim.time ? [0, 0] : d;
      });
      sim.players.forEach((p, i) => sim.movePlayer(p, ...mv[i], DT));
      sim.update(DT);
      if (!at5 && sim.deaths >= 5) at5 = sim.time;
      dead = sim.boss.mode === 'dead';
    }
    falls += Math.min(sim.deaths, 20); time += sim.time; if (dead) won++; if (dead && !at5) shut++;
  }
  return { t: time / n, f: falls / n, won: won / n, ok: shut / n };
};
const num = (v, d = 1) => v.toFixed(d).padStart(5), pct = (v) => `${Math.round(v * 100)}%`.padStart(4);
BOSS_KINDS.forEach((kind, k) => {
  if (!mine(k) || (only && only !== kind)) return;
  const a = fights(kind, k, 0.12, 0), b = fights(kind, k, 0.2, 0.6);
  console.log(`${String(k + 1).padStart(2)} ${kind.padEnd(10)} used to it: ${num(a.t, 0)} s ${num(a.f)} falls, five hearts enough ${pct(a.ok)}   new to it: ${num(b.t, 0)} s ${num(b.f)} falls, five hearts enough ${pct(b.ok)}`);
});
process.exit(0);
