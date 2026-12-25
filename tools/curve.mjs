// Mäter hur svåra bossarna är, värld för värld: två botar som reagerar sent och ibland tvekar, ungefär som människor.
//   node tools/curve.mjs [fighter per boss] [fördröjning i sekunder]
import { Sim } from '../shared/sim.js';
import { Bot } from '../shared/bot.js';
import { bossHall, BOSS_KINDS } from '../shared/adventure.js';
import { rngOf } from '../shared/rooms.js';
import { split, mine } from './split.mjs';
await split(import.meta.url);
const n = +process.argv[2] || 8, LATE = +(process.argv[3] ?? 0.12), DT = 1 / 60, CAP = 240, only = process.argv[4];
BOSS_KINDS.forEach((kind, k) => {
  if (!mine(k) || (only && only !== kind)) return;
  let falls = 0, time = 0, won = 0, lost = 0, shut = 0;
  for (let s = 1; s <= n; s++) {
    let L = bossHall(kind, s * 7919); if (L.acts) L = L.acts[L.acts.length - 1];
    const sim = new Sim(L), rng = rngOf(s * 31 + k), bots = [new Bot(sim, 0), new Bot(sim, 1)], q = [[], []], idle = [0, 0];
    let dead = false, at5 = 0;
    while (sim.time < CAP && !dead) {
      const mv = bots.map((b, i) => {
        let v = b.update(DT);
        if (i === 0 && sim.boss.mode === 'sleep' && sim.players[0].alive) v = b.approach(Math.floor(sim.boss.px), Math.floor(sim.boss.py));
        q[i].push(v);
        if (rng() < 0.004) idle[i] = sim.time + 0.3 + rng() * 0.6;
        const d = q[i].length > LATE / DT ? q[i].shift() : [0, 0];
        return idle[i] > sim.time ? [0, 0] : d;
      });
      sim.players.forEach((p, i) => sim.movePlayer(p, ...mv[i], DT));
      sim.update(DT);
      if (!at5 && sim.deaths >= 5) at5 = sim.time;
      dead = sim.boss.mode === 'dead';
    }
    falls += Math.min(sim.deaths, 20); time += sim.time; if (dead) won++; if (dead && !at5) shut++;
  }
  console.log(`${String(k + 1).padStart(2)} ${kind.padEnd(10)} ${(time / n).toFixed(0).padStart(4)} s  ${(falls / n).toFixed(1).padStart(5)} falls  ${(falls / time * 60).toFixed(1).padStart(5)}/min  won ${won}/${n}, within five hearts ${shut}/${n}`);
});
process.exit(0);
