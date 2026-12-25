// En skriven "människa" spelar med övningsboten. Används av test-bot.mjs och test-adventure.mjs.
import { Sim, DIRS } from '../shared/sim.js';
import { Bot } from '../shared/bot.js';

const DT = 1 / 60;

function humanStep(sim, p, tx, ty, bot) {
  // Människan går med samma vägval som boten men utan att undvika något annat än faror
  const fake = Object.create(bot);
  fake.i = p.i;
  fake.goal = [tx, ty];
  Object.defineProperty(fake, 'p', { get: () => p });
  const bad = fake.hazards();
  const path = fake.search((x, y) => x === tx && y === ty, bad);
  if (!path) return [0, 0];
  if (path.length === 1) return fake.center([tx, ty]);
  return fake.steer(path[1]);
}

export function play(level, me, script) {
  const sim = new Sim(level);
  const bot = new Bot(sim, 1 - me);
  const H = sim.players[me], B = sim.players[1 - me];
  const said = [];
  let pushes = 0, fighting = false;
  const tick = (hv = [0, 0]) => {
    const bv = bot.update(DT);
    sim.movePlayer(H, hv[0], hv[1], DT);
    sim.movePlayer(B, bv[0], bv[1], DT);
    sim.update(DT);
    for (const o of bot.take()) if (o.k === 'say') said.push(o.text);
    const ev = sim.takeEvents();
    pushes += ev.filter((e) => e.t === 'push').length;
    const die = ev.find((e) => e.t === 'die');
    if (die && !fighting) throw new Error(`${sim.players[die.p].role} died (${die.why}) at ${die.x.toFixed(1)},${die.y.toFixed(1)}`);
  };
  const at = (p, x, y) => Math.floor(p.x) === x && Math.floor(p.y) === y && Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) < 0.12;
  for (const [op, ...a] of script.flatMap((c) => (c[0] === 'push' ? Array.from({ length: c[2] }, () => ['pushme', c[1]]) : [c]))) {
    let t = 0;
    const limit = (s) => { if ((t += DT) > s) throw new Error(`Stuck on ${op} ${JSON.stringify(a)} · you at ${H.x.toFixed(1)},${H.y.toFixed(1)} · bot ${bot.mode} at ${B.x.toFixed(1)},${B.y.toFixed(1)} · said: ${said.slice(-5).join(' | ')} · t=${sim.time.toFixed(1)}`); };
    if (op === 'go') { const [x, y] = a; while (!at(H, x, y)) { tick(humanStep(sim, H, x, y, bot)); limit(40); } }
    else if (op === 'ping') bot.pingAt(a[0] + 0.5, a[1] + 0.5);
    else if (op === 'block') { const e = sim.ents.find((e) => !e.removed && (e.type === 'block' || e.type === 'crate') && e.x === a[0] && e.y === a[1]); if (!e) throw new Error('No block at ' + a); bot.pingAt(a[0] + 0.5, a[1] + 0.5); const [x0, y0] = [e.x, e.y]; while (e.x === x0 && e.y === y0 && !e.removed) { tick(); limit(20); } for (let i = 0; i < 20; i++) tick(); }
    else if (op === 'bot') { if (a[0] === 'span') {
      // Ska boten själv över bygger den bron när den blir skickad dit. Annars är bron till för människan.
      const real = sim.lit;
      sim.lit = () => true;
      const walk = bot.search((x, y) => x === a[1] && y === a[2], new Set());
      sim.lit = real;
      if (walk) bot.ability('bridge');
    } else if (a[0] === 'at') { while (!at(B, a[1], a[2])) { tick(); limit(40); } } else bot.ability(a[0]); tick(); }
    else if (op === 'lantern') { if (sim.players[0].lantern !== a[0]) { if (me === 0) sim.action(0, 'lantern'); else bot.ability('lantern'); } tick(); }
    else if (op === 'on') { if (sim.players[a[0]][a[1]] !== a[2]) { if (a[0] === me) sim.action(me, a[1]); else bot.ability(a[1]); } tick(); }
    else if (op === 'fight') {
      // Människan spelar vettigt: håller Tråden genom målet, eller går fram och väcker det. Boten följer bara.
      const brain = new Bot(sim, me);
      fighting = true;
      bot.follow();
      while (!a[0].every((n) => sim.signals[n])) {
        const awake = sim.ents.some((e) => sim.present(e) && (e.type === 'shade' ? e.awake : e.type === 'boss' && e.mode !== 'sleep'));
        const asleep = !awake && sim.ents.find((e) => (e.type === 'shade' || e.type === 'boss') && sim.present(e));
        tick(asleep && H.alive ? brain.approach(Math.floor(asleep.px), Math.floor(asleep.py)) : brain.update(DT));
        limit(400);
      }
      while (!H.alive || !B.alive) tick();
      bot.wait();
      fighting = false;
    }
    else if (op === 'both') {
      const [hx, hy, bx, by] = a;
      const hDone = () => hx === null || at(H, hx, hy), bDone = () => bx === null || at(B, bx, by);
      if (bx !== null) bot.goto(bx, by);
      while (!sim.complete && (!hDone() || !bDone())) { tick(hDone() ? [0, 0] : humanStep(sim, H, hx, hy, bot)); limit(40); }
    }
    else if (op === 'hold') bot.wait();
    else if (op === 'botpush') {
      // Ping the block in front of the bot, then keep pinging it where it ends up after each push
      const [dx, dy] = DIRS[a[0]];
      // The block is in front of the bot, possibly a tile or two away if the bot stepped back after the last push
      let bx = Math.floor(B.x), by = Math.floor(B.y), e = null;
      for (let k = 0; k < 3 && !e; k++) {
        bx += dx; by += dy;
        e = sim.ents.find((o) => !o.removed && (o.type === 'block' || o.type === 'crate') && o.x === bx && o.y === by);
      }
      if (!e) throw new Error(`No block in front of the bot at ${bx},${by}`);
      for (let k = 0; k < a[1] && !e.removed; k++) {
        const [x0, y0] = [e.x, e.y];
        bot.pingAt(x0 + 0.5, y0 + 0.5);
        t = 0;
        while (e.x === x0 && e.y === y0 && !e.removed) { tick(); limit(20); }
        if (e.x - x0 !== dx || e.y - y0 !== dy) throw new Error(`The bot pushed the block the wrong way at ${x0},${y0}`);
        for (let i = 0; i < 20; i++) tick();
      }
    }
    else if (op === 'act') { sim.action(me, a[0]); tick(); }
    else if (op === 'pushme') { const n0 = pushes; while (pushes === n0) { tick(DIRS[a[0]]); limit(10); } for (let i = 0; i < 20; i++) tick(); }
    else if (op === 'face') { H.dir = DIRS[a[0]]; }
    else if (op === 'wait') { for (let s = 0; s < a[0]; s += DT) tick(); }
    else if (op === 'until') { while (!a[0](sim)) { tick(); limit(30); } }
    else if (op === 'exit') { const [x, y] = a; while (!sim.complete) { tick(at(H, x, y) ? [0, 0] : humanStep(sim, H, x, y, bot)); limit(40); } }
    else throw new Error('Unknown command ' + op);
  }
  if (!sim.complete) throw new Error('The level was not completed');
  return { time: sim.time, said };
}

// Turns a two-player solution into orders for one human and the bot.
// The bot goes where its player should go, uses abilities when asked (it picks the direction itself)
// and pushes a block when the human pings it. It is told to wait at the start instead of following.
export function convert(solution, me) {
  const out = [['hold']];
  for (const [i, [op, ...a]] of solution.entries()) {
    const next = solution[i + 1]?.[0] === 'go' && solution[i + 1][1][1 - me];
    if (op === 'act' && a[0] !== me && a[1] === 'bridge' && next) { out.push(['bot', 'span', ...next]); continue; }
    if (op === 'go') {
      const h = a[0][me], b = a[0][1 - me];
      out.push(['both', h ? h[0] : null, h ? h[1] : null, b ? b[0] : null, b ? b[1] : null]);
    } else if (op === 'act') out.push(a[0] === me ? ['act', a[1]] : ['bot', a[1]]);
    else if (op === 'face') { if (a[0] === me) out.push(['face', a[1]]); }
    else if (op === 'push') out.push(a[0] === me ? ['push', a[1], a[2]] : ['botpush', a[1], a[2]]);
    else out.push([op, ...a]);
  }
  return out;
}
