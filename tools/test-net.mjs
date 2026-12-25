// Nätspelet på riktigt: en server, två spelare och en TV över socket.io. Vaktar hjärtan, omstarter och hårt läge.
//   node tools/test-net.mjs
import http from 'http';
import fs from 'fs';
import { Server } from 'socket.io';
import { io } from 'socket.io-client';
import { Lobby } from '../server/lobby.js';

const dir = new URL('../shared/levels/', import.meta.url), levels = {};
for (const f of fs.readdirSync(dir)) if (f.endsWith('.json') && f !== 'campaign.json') { const L = JSON.parse(fs.readFileSync(new URL(f, dir), 'utf8')); levels[f.slice(0, -5)] = L; }
const srv = http.createServer(), hub = new Server(srv), lobby = new Lobby(hub, { levels, store: { get: () => null, list: () => [], save: () => null } });
await new Promise((r) => srv.listen(0, '127.0.0.1', r));

let bad = 0;
const check = (name, ok, got) => { if (!ok) bad++; console.log(`${ok ? 'OK  ' : 'FAIL'} ${name}${ok ? '' : ' ' + JSON.stringify(got)}`); };
const until = async (fn, ms = 6000) => { for (const end = Date.now() + ms; Date.now() < end;) { const v = fn(); if (v) return v; await new Promise((r) => setTimeout(r, 15)); } return null; };
const player = async (name, run) => {
  const s = io(`http://127.0.0.1:${srv.address().port}`, { transports: ['websocket'], forceNew: true }), p = { s, tries: [], levels: [], snaps: [], outro: null };
  p.call = (ev, d = {}) => new Promise((r) => s.emit(ev, d, r));
  s.on('try', (d) => p.tries.push(d)); s.on('level', (d) => p.levels.push(d)); s.on('snap', (d) => p.snaps.push(d)); s.on('outro', (d) => { p.outro = d; }); s.on('room', (d) => { p.room = d; });
  await p.call('hello', { cid: name + 'cid', name, run });
  return p;
};
const run = (o) => ({ type: 'quest', seed: 7919, stage: 1, front: 1, hard: false, hurt: 0, out: 0, lost: 0, ...o });
const room = (p) => lobby.rooms.get(p.room.code);
async function match(ref) {
  const a = await player('A', ref), b = await player('B', run({ seed: 5 })), tv = await player('T', run({}));
  const { code } = await a.call('room:create');
  await b.call('room:join', { code }); await tv.call('tv:watch', { code });
  await a.call('room:start');
  await until(() => b.levels.length && tv.levels.length);
  a.s.emit('ready'); b.s.emit('ready');
  await until(() => room(a).phase === 'play');
  return { a, b, tv, r: room(a), end: () => [a, b, tv].forEach((p) => p.s.close()) };
}
const fall = async (r, i) => { await until(() => r.sim.players[i].alive && !r.sim.outAt); r.sim.kill(r.sim.players[i], 'fall'); };

{ // Vanligt läge: båda delar på tre hjärtan, sedan börjar salen om
  const { a, b, tv, r, end } = await match(run({}));
  check('Three hearts in a hall', r.sim.hearts === 3 && r.sim.maxHearts === 3, r.sim.hearts);
  await fall(r, 0); await until(() => b.tries.length);
  check('A fall costs one of the shared hearts, and both players hear about it', a.tries[0]?.ref.hurt === 1 && b.tries[0]?.ref.hurt === 1, [a.tries, b.tries]);
  a.s.emit('restart'); b.s.emit('restart'); await until(() => r.sim.events.length || r.votes.every((v) => !v), 500); await new Promise((q) => setTimeout(q, 150));
  check('Restarting together does not bring hearts back', r.sim.hearts === 2, r.sim.hearts);
  await fall(r, 1); await until(() => r.ref.hurt === 2); await fall(r, 0);
  await until(() => a.tries.some((t) => t.ref.out === 1));
  check('Out of hearts: same hall again, with three new ones', r.ref.stage === 1 && r.ref.out === 1 && r.sim.hearts === 3 && r.phase === 'play', r.ref);
  check('The TV sees the hearts too', tv.tries.length === a.tries.length && tv.snaps.length > 0, tv.tries.length);
  r.sim.complete = true; await until(() => a.outro && b.outro);
  check('A hall that started over is not clean', a.outro?.stats.clean === false, a.outro?.stats);
  a.s.emit('ready'); b.s.emit('ready'); await until(() => r.ref.stage === 2);
  check('The next hall starts with full hearts', r.ref.stage === 2 && r.ref.hurt === 0 && r.sim.hearts === 3, r.ref);
  end();
}
{ // Hårt läge: tredje gången börjar världen om, med samma salar
  const { a, b, r, end } = await match(run({ stage: 9, front: 9, hard: true, hurt: 2, lost: 2 }));
  check('Lost hearts follow along into the room', r.sim.hearts === 1, r.sim.hearts);
  const levelsBefore = b.levels.length;
  await fall(r, 1); await until(() => a.tries.some((t) => t.back) && b.levels.length > levelsBefore);
  const L = b.levels[b.levels.length - 1];
  check('Hard: the third time, both are back at the first hall of the world', r.ref.stage === 6 && r.ref.lost === 0 && r.phase === 'intro' && L.ref.stage === 6 && r.ref.seed === 7919, r.ref);
  check('Hard: the Vault says why', /Three times/.test(L.lines[0]?.text), L.lines[0]);
  end();
}
{ // En klarad boss utan omstart räknas, och fem hjärtan gäller
  const { a, r, end } = await match(run({ stage: 5, front: 5 }));
  check('Five hearts against a boss', r.sim.hearts === 5, r.sim.hearts);
  await fall(r, 0); await until(() => r.ref.hurt === 1); r.sim.complete = true; await until(() => a.outro);
  check('Cleared with hearts left is clean', a.outro?.stats.clean === true, a.outro?.stats);
  end();
}
{ // Snabbmatchning: hårt läge bara om båda har valt det
  const go = async (x, y) => { const a = await player('Q1', run({ hard: x })), b = await player('Q2', run({ hard: y })); await a.call('queue:join'); await b.call('queue:join'); await until(() => a.room && b.room); const h = room(a).ref.hard; a.s.close(); b.s.close(); return h; };
  const one = await go(true, false), both = await go(true, true);
  check('Quick match is hard only when both chose it', one === false && both === true, [one, both]);
}
console.log(bad ? `${bad} failed` : 'Everything works over the network');
process.exit(bad ? 1 : 0);
