// Spelar upp en skriven lösning för båda spelarna. Används av test-levels.mjs och test-adventure.mjs.
import { DIRS } from '../shared/sim.js';
import { Bot } from '../shared/bot.js';

const DT = 1 / 60;

function hazards(sim, p) {
  if (sim.ents.some((e) => e.type === 'shade' || e.type === 'boss')) return new Bot(sim, p.i).hazards();
  const bad = sim.floorHazards(p, new Set());
  if (!p.prism && !p.shield) for (const b of sim.beams) for (const [x, y] of b.cells) bad.add(x + ',' + y);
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
  if (sim.entering(p)) return [sx, sy];
  const bad = hazards(sim, p);
  const key = (x, y) => x + ',' + y;
  const prev = new Map([[key(sx, sy), null]]);
  const q = [[sx, sy]];
  while (q.length) {
    const [x, y] = q.shift();
    if (x === tx && y === ty) break;
    for (const [dx, dy] of Object.values(DIRS)) {
      const nx = x + dx, ny = y + dy, k = key(nx, ny);
      // Whoever carries a lit lantern lights up the shadow floor ahead while walking
      const ok = (sim.canEnter(nx, ny, p) && !sim.avoid(p, nx, ny, [tx, ty])) || (p.lantern && sim.tile(nx, ny) === ':' && !sim.solidAt(nx, ny));
      if (prev.has(k) || !ok || (bad.has(k) && !(nx === tx && ny === ty))) continue;
      prev.set(k, [x, y]);
      const to = sim.portalAt(nx, ny);
      if (!to) q.push([nx, ny]);
      else if (!prev.has(key(to.x, to.y))) { prev.set(key(to.x, to.y), [nx, ny]); q.push([to.x, to.y]); }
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

export function run(sim, cmds, log) {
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
          // Efter en bosstrid är salen fri att gå i: den som ramlar vaknar och går vidare, som i spelet
          if (!p.alive && sim.boss?.mode === 'dead') { done = false; continue; }
          if (!p.alive) throw new Error(`Player ${p.role} died on the way to ${tx},${ty} (${log()})`);
          const cx = tx + 0.5, cy = ty + 0.5;
          if (Math.floor(p.x) === tx && Math.floor(p.y) === ty && Math.hypot(cx - p.x, cy - p.y) < 0.08) continue;
          done = false;
          const n = nextStep(sim, p, tx, ty);
          if (!n) { inputs[i] = [0, 0]; continue; }
          const dx = n[0] + 0.5 - p.x, dy = n[1] + 0.5 - p.y, d = Math.hypot(dx, dy) || 1e-6;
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
    } else if (op === 'on') {
      if (sim.players[a[0]][a[1]] !== a[2]) sim.action(a[0], a[1]);
    } else if (op === 'lantern') {
      if (sim.players[0].lantern !== a[0]) sim.action(0, 'lantern');
    } else if (op === 'fight') {
      // Två botar som båda försöker få Tråden genom målet
      const bots = [new Bot(sim, 0), new Bot(sim, 1)];
      let t = 0;
      while (!a[0].every((n) => sim.signals[n])) {
        // Sover allt? Gå fram och väck det, den andra följer efter
        const awake = sim.ents.some((e) => sim.present(e) && (e.type === 'shade' ? e.awake : e.type === 'boss' && e.mode !== 'sleep'));
        const asleep = !awake && sim.ents.find((e) => (e.type === 'shade' || e.type === 'boss') && sim.present(e));
        let v = bots[0].update(DT);
        if (asleep && sim.players[0].alive) {
          v = bots[0].approach(Math.floor(asleep.px), Math.floor(asleep.py));
        }
        step(sim, { 0: v, 1: bots[1].update(DT) });
        if ((t += DT) > 300 * (sim.level.acts?.length || 1)) throw new Error('The fight never ended (' + log() + ')' + (sim.boss ? ' boss ' + sim.boss.mode + sim.boss.kind + ' layer ' + sim.boss.layer : ''));
      }
    } else throw new Error('Unknown command ' + op);
  }
}
