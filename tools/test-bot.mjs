// Tests the bot partner: a scripted "human" plays every campaign level and gives the bot orders
// the way a real player would (ping tiles and blocks, ask for abilities). Levels without a
// hand-written script are converted automatically from the two-player solutions in solutions.mjs.
//   node tools/test-bot.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Sim, DIRS } from '../shared/sim.js';
import { Bot } from '../shared/bot.js';
import { SOLUTIONS } from './solutions.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (id) => JSON.parse(fs.readFileSync(path.join(ROOT, 'shared/levels', id + '.json'), 'utf8'));
const DT = 1 / 60;
const ent = (sim, type, x, y) => sim.ents.find((e) => e.type === type && (x === undefined || (e.x === x && e.y === y)));

function humanStep(sim, p, tx, ty, bot) {
  // Människan går med samma vägval som boten men utan att undvika något annat än faror
  const fake = Object.create(bot);
  fake.i = p.i;
  Object.defineProperty(fake, 'p', { get: () => p });
  const bad = bot.hazards();
  const path = fake.search((x, y) => x === tx && y === ty, bad);
  if (!path) return [0, 0];
  if (path.length === 1) return fake.center([tx, ty]);
  return fake.steer(path[1]);
}

function play(id, me, script) {
  const sim = new Sim(load(id));
  const bot = new Bot(sim, 1 - me);
  const H = sim.players[me], B = sim.players[1 - me];
  const said = [];
  let pushes = 0;
  const tick = (hv = [0, 0]) => {
    const bv = bot.update(DT);
    sim.movePlayer(H, hv[0], hv[1], DT);
    sim.movePlayer(B, bv[0], bv[1], DT);
    sim.update(DT);
    for (const o of bot.take()) if (o.k === 'say') said.push(o.text);
    const ev = sim.takeEvents();
    pushes += ev.filter((e) => e.t === 'push').length;
    const die = ev.find((e) => e.t === 'die');
    if (die) throw new Error(`${sim.players[die.p].role} died (${die.why}) at ${die.x.toFixed(1)},${die.y.toFixed(1)}`);
  };
  const at = (p, x, y) => Math.floor(p.x) === x && Math.floor(p.y) === y && Math.hypot(x + 0.5 - p.x, y + 0.5 - p.y) < 0.12;
  for (const [op, ...a] of script) {
    let t = 0;
    const limit = (s) => { if ((t += DT) > s) throw new Error(`Stuck on ${op} ${JSON.stringify(a)} · you at ${H.x.toFixed(1)},${H.y.toFixed(1)} · bot ${bot.mode} at ${B.x.toFixed(1)},${B.y.toFixed(1)} · said: ${said.slice(-5).join(' | ')} · t=${sim.time.toFixed(1)}`); };
    if (op === 'go') { const [x, y] = a; while (!at(H, x, y)) { tick(humanStep(sim, H, x, y, bot)); limit(40); } }
    else if (op === 'ping') bot.pingAt(a[0] + 0.5, a[1] + 0.5);
    else if (op === 'block') { const e = sim.ents.find((e) => !e.removed && (e.type === 'block' || e.type === 'crate') && e.x === a[0] && e.y === a[1]); if (!e) throw new Error('No block at ' + a); bot.pingAt(a[0] + 0.5, a[1] + 0.5); const [x0, y0] = [e.x, e.y]; while (e.x === x0 && e.y === y0 && !e.removed) { tick(); limit(20); } for (let i = 0; i < 20; i++) tick(); }
    else if (op === 'bot') { if (a[0] === 'at') { while (!at(B, a[1], a[2])) { tick(); limit(40); } } else bot.ability(a[0]); tick(); }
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

// [the human's role, script]. 0 = Nova, 1 = Ask.
const SCRIPTS = {
  '01-awakening': [
    [0, [['go', 3, 3], ['ping', 11, 1], ['bot', 'at', 11, 1], ['ping', 9, 3], ['bot', 'at', 9, 3], ['bot', 'interact'], ['both', 3, 7, 15, 7], ['wait', 0.2], ['exit', 8, 10]]],
    [1, [['ping', 3, 3], ['bot', 'at', 3, 3], ['go', 11, 1], ['go', 9, 3], ['act', 'interact'], ['both', 15, 7, 3, 7], ['wait', 0.2], ['exit', 10, 10]]],
  ],
  '02-corridor-of-darkness': [
    [0, [['act', 'lantern'], ['ping', 3, 5], ['bot', 'at', 3, 5], ['block', 3, 4], ['block', 3, 3], ['ping', 8, 3], ['bot', 'at', 8, 3], ['block', 9, 3], ['block', 10, 3],
      ['both', 14, 3, 13, 3], ['both', 17, 3, 15, 3], ['both', 17, 5, 17, 3], ['both', 20, 5, 17, 5], ['both', 20, 7, 19, 5], ['ping', 18, 7], ['bot', 'at', 18, 7],
      ['go', 13, 9], ['act', 'interact'], ['go', 20, 8], ['ping', 19, 7], ['bot', 'at', 19, 7], ['both', 17, 9, 20, 9], ['both', 14, 9, 16, 9], ['ping', 13, 10], ['bot', 'at', 13, 10], ['exit', 3, 9]]],
    [1, [['go', 3, 5], ['go', 3, 5], ['push', 'u', 2], ['go', 8, 3], ['push', 'r', 2],
      ['both', 13, 3, 14, 3], ['both', 15, 3, 17, 3], ['both', 17, 3, 17, 5], ['both', 17, 5, 20, 5], ['both', 19, 5, 20, 7], ['go', 18, 7],
      ['ping', 13, 9], ['bot', 'at', 13, 9], ['bot', 'interact'], ['ping', 20, 8], ['bot', 'at', 20, 8], ['go', 19, 7], ['both', 20, 9, 17, 9], ['both', 16, 9, 14, 9], ['go', 13, 10], ['exit', 4, 10]]],
  ],
  '03-hall-of-mirrors': [
    [0, [['ping', 8, 1], ['bot', 'at', 8, 1], ['block', 8, 2], ['block', 8, 3], ['both', 15, 5, 16, 5], ['both', 2, 11, 16, 11], ['act', 'interact'], ['go', 6, 11],
      ['until', (s) => ent(s, 'mirror', 10, 10).orient === '/' && ent(s, 'mirror', 10, 10).rotT < 0.3], ['act', 'freeze'], ['go', 14, 11],
      ['until', (s) => ent(s, 'door', 15, 12).open], ['both', 14, 14, 13, 14], ['bot', 'bridge'], ['both', 3, 14, 2, 14]]],
    [1, [['go', 8, 1], ['push', 'd', 2], ['both', 16, 5, 15, 5], ['both', 16, 11, 2, 11], ['bot', 'interact'], ['ping', 6, 11], ['bot', 'at', 6, 11],
      ['until', (s) => ent(s, 'mirror', 10, 10).orient === '/' && ent(s, 'mirror', 10, 10).rotT < 0.3], ['bot', 'freeze'], ['ping', 14, 11],
      ['until', (s) => ent(s, 'door', 15, 12).open], ['both', 13, 14, 14, 14], ['face', 'l'], ['act', 'bridge'], ['both', 2, 14, 3, 14]]],
  ],
  '04-the-heart': [
    [0, [['face', 'r'], ['until', (s) => { const e = ent(s, 'sentry'); return e.px < 8.5 && e.sd > 0; }], ['act', 'freeze'], ['both', 19, 2, 20, 2],
      ['ping', 21, 5], ['bot', 'at', 21, 5], ['bot', 'magnet'], ['wait', 1], ['ping', 19, 8], ['bot', 'at', 19, 8], ['wait', 1], ['bot', 'magnet'], ['wait', 1.2],
      ['until', (s) => ent(s, 'door', 18, 8).open], ['both', 12, 10, 11, 10], ['act', 'lantern'], ['bot', 'bridge'], ['go', 8, 10], ['act', 'link'], ['go', 9, 11], ['go', 9, 10],
      ['until', (s) => (s.players[1].cd.bridge || 0) < s.time], ['bot', 'bridge'], ['go', 12, 10], ['until', (s) => ent(s, 'door', 14, 12).open],
      ['both', 14, 13, 15, 13], ['go', 9, 13], ['face', 'l'], ['until', (s) => ent(s, 'mirror', 8, 13).orient === '\\' && ent(s, 'mirror', 8, 13).rotT < 0.3], ['act', 'freeze'],
      ['until', (s) => ent(s, 'door', 20, 14).open], ['both', 19, 13, 18, 13], ['both', 22, 14, 23, 14]]],
    [1, [['until', (s) => { const e = ent(s, 'sentry'); return e.px < 8.5 && e.sd > 0; }], ['bot', 'freeze'], ['both', 20, 2, 19, 2],
      ['go', 21, 5], ['face', 'd'], ['act', 'magnet'], ['wait', 1], ['go', 19, 8], ['wait', 1], ['face', 'r'], ['act', 'magnet'], ['wait', 1.2],
      ['until', (s) => ent(s, 'door', 18, 8).open], ['both', 11, 10, 12, 10], ['face', 'l'], ['act', 'bridge'], ['ping', 8, 10], ['bot', 'at', 8, 10], ['bot', 'link'],
      ['ping', 9, 11], ['bot', 'at', 9, 11], ['ping', 9, 10], ['bot', 'at', 9, 10],
      ['until', (s) => (s.players[1].cd.bridge || 0) < s.time], ['face', 'l'], ['act', 'bridge'], ['ping', 12, 10], ['bot', 'at', 12, 10], ['until', (s) => ent(s, 'door', 14, 12).open],
      ['both', 15, 13, 14, 13], ['ping', 9, 13], ['bot', 'at', 9, 13], ['until', (s) => ent(s, 'mirror', 8, 13).orient === '\\' && ent(s, 'mirror', 8, 13).rotT < 0.3], ['bot', 'freeze'],
      ['until', (s) => ent(s, 'door', 20, 14).open], ['both', 18, 13, 19, 13], ['both', 23, 14, 22, 14]]],
  ],
};

// Turns a two-player solution into orders for one human and the bot.
// The bot goes where its player should go, uses abilities when asked (it picks the direction itself)
// and pushes a block when the human pings it. It is told to wait at the start instead of following.
function convert(solution, me) {
  const out = [['hold']];
  for (const [op, ...a] of solution) {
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

const campaign = JSON.parse(fs.readFileSync(path.join(ROOT, 'shared/levels/campaign.json'), 'utf8'));
for (const id of campaign.acts.flatMap((a) => a.levels)) {
  if (!SCRIPTS[id] && SOLUTIONS[id]) SCRIPTS[id] = [[0, convert(SOLUTIONS[id], 0)], [1, convert(SOLUTIONS[id], 1)]];
}

let failed = 0;
for (const [id, runs] of Object.entries(SCRIPTS)) {
  for (const [me, script] of runs) {
    const role = me === 0 ? 'Nova' : 'Ask ';
    try {
      const r = play(id, me, script.flatMap((c) => (c[0] === 'push' ? Array.from({ length: c[2] }, () => ['pushme', c[1]]) : [c])).map((c) => c));
      console.log(`OK   ${id}  you=${role}  ${r.time.toFixed(1)} s${r.said.length ? '  bot: ' + r.said.join(' | ') : ''}`);
    } catch (e) {
      failed++;
      console.log(`FAIL ${id}  you=${role}  ${e.message}`);
    }
  }
}
process.exit(failed ? 1 : 0);
