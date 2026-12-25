// Rum, rumskoder, snabbmatchning och själva spelloopen på servern.
import { Sim, TICK, SPEED, DIRS } from '../shared/sim.js';
import { randomCode } from './store.js';
import { makeStage, markFor, stageInfo, LAST, STAGES, WORLDS } from '../shared/adventure.js';
import { begin, watch, advance, isClean, BOSS_HEARTS, CHANCES, BACK_LINE } from '../shared/tries.js';

const RECONNECT_MS = 120000;
const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, '').trim().slice(0, n);
const num = (v, lo, hi) => (Number.isFinite(+v) ? Math.max(lo, Math.min(hi, +v)) : 0);
const newSeed = () => 1 + Math.floor(Math.random() * 1e9);
// En resa som en klient skickat: fröet bestämmer salarna, etappen var man är
// (front, hard, hurt, out och lost förklaras i shared/tries.js)
const quest = (d) => {
  const stage = num(d?.stage, 0, STAGES) | 0;
  return {
    type: 'quest', seed: num(d?.seed, 0, 2e9) | 0 || newSeed(), stage, front: Math.max(stage, num(d?.front, 0, STAGES) | 0),
    hard: !!d?.hard, hurt: num(d?.hurt, 0, BOSS_HEARTS - 1) | 0, out: num(d?.out, 0, 999) | 0, lost: num(d?.lost, 0, CHANCES - 1) | 0,
  };
};
const EMOTES = ['ok', 'wait', 'help', 'here', 'go', 'love'];

class Room {
  constructor(lobby, code) {
    this.lobby = lobby;
    this.code = code;
    this.slots = [null, null];
    this.phase = 'lobby';
    this.ref = quest();
    this.sim = null;
    this.ready = [false, false];
    this.votes = [false, false];
    this.loop = null;
    this.sentRev = -1;
    this.quick = false;
    this.created = Date.now();
    this.tvs = new Set(); // TV-skärmar som bara tittar (Cast eller en webbläsare på TV:n)
  }
  get io() { return this.lobby.io; }
  emit(ev, data) { this.io.to(this.code).emit(ev, data); }
  count() { return this.slots.filter(Boolean).length; }
  bothHere() { return this.slots.every((s) => s && s.connected); }
  host() { return this.slots.findIndex((s) => s && s.connected); }

  add(socket) {
    const idx = this.slots.findIndex((s) => !s);
    if (idx < 0) return -1;
    this.slots[idx] = { cid: socket.data.cid, name: socket.data.name, socket, connected: true, left: 0, lastIn: 0 };
    this.attach(socket, idx);
    return idx;
  }

  attach(socket, idx) {
    const s = this.slots[idx];
    s.socket = socket; s.connected = true; s.left = 0; s.name = socket.data.name;
    socket.data.room = this;
    socket.data.slot = idx;
    socket.join(this.code);
    this.sendRoom();
    if (this.sim && this.phase !== 'lobby') this.sendLevel(socket);
  }

  detach(socket) {
    const idx = this.slots.findIndex((s) => s && s.socket === socket);
    if (idx < 0) return;
    this.slots[idx].connected = false;
    this.slots[idx].left = Date.now();
    this.slots[idx].socket = null;
    this.sendRoom();
  }

  addTv(socket) {
    this.tvs.add(socket);
    socket.data.tvRoom = this;
    socket.join(this.code);
    this.sendRoom();
    if (this.sim && this.phase !== 'lobby') this.sendLevel(socket);
  }

  removeTv(socket) {
    if (!this.tvs.delete(socket)) return;
    socket.leave(this.code);
    socket.data.tvRoom = null;
    this.sendRoom();
  }

  remove(idx) {
    const s = this.slots[idx];
    if (!s) return;
    if (s.socket) { s.socket.leave(this.code); s.socket.data.room = null; }
    this.slots[idx] = null;
    if (this.phase !== 'lobby') this.toLobby();
    this.sendRoom();
  }

  info(you) {
    return {
      code: this.code, you, host: this.host() === you, phase: this.phase, quick: this.quick,
      ref: this.ref, refName: this.levelName(this.ref),
      players: this.slots.map((s) => s && { name: s.name, connected: s.connected, ready: false }),
      ready: this.ready, votes: this.votes, tv: this.tvs.size,
    };
  }
  sendRoom() {
    this.slots.forEach((s, i) => s?.socket?.emit('room', this.info(i)));
    for (const t of this.tvs) t.emit('room', this.info(-1));
  }

  levelName(ref) {
    if (ref.type === 'quest') { const i = stageInfo(ref.stage); return i.end ? i.label : i.boss ? `${WORLDS[i.world].name}, ${WORLDS[i.world].bossName}` : `${WORLDS[i.world].name}, hall ${i.h}`; }
    return this.lobby.resolve(ref)?.name || '';
  }

  sendLevel(target) {
    const lines = this.phase === 'intro' ? this.sim.level.intro : this.phase === 'outro' ? this.sim.level.outro : [];
    (target || this.io.to(this.code)).emit('level', {
      level: this.sim.level, ref: this.ref, phase: this.phase, lines, ready: this.ready,
      hasNext: this.hasNext(), stats: this.stats || null,
      snap: this.sim.snapshot(true),
    });
  }

  hasNext() { return this.ref.type === 'quest' && this.ref.stage < LAST; }

  // back = världen börjar om i hårt läge, och det berättas innan den första salen öppnas
  start(ref, back = false) {
    let raw = this.lobby.resolve(ref);
    if (!raw) return false;
    if (back) raw = { ...raw, intro: [BACK_LINE, ...(raw.intro || [])] };
    this.stopLoop();
    this.ref = ref.type === 'custom' ? { type: 'custom', code: ref.code } : quest(ref);
    this.sim = new Sim(raw);
    begin(this.sim, this.ref);
    this.phase = 'intro';
    this.ready = [false, false];
    this.votes = [false, false];
    this.stats = null;
    this.sentRev = -1;
    if (!this.sim.level.intro.length) { this.phase = 'play'; this.startLoop(); }
    this.sendLevel();
    this.sendRoom();
    return true;
  }

  toLobby() {
    this.stopLoop();
    this.phase = 'lobby';
    this.sim = null;
    this.ready = [false, false];
    this.emit('lobby', {});
  }

  setReady(idx) {
    if (this.phase !== 'intro' && this.phase !== 'outro') return;
    this.ready[idx] = true;
    this.emit('ready', this.ready);
    if (!this.ready.every(Boolean)) return;
    if (this.phase === 'intro') {
      this.phase = 'play';
      this.ready = [false, false];
      this.emit('play', {});
      this.sendRoom();
      this.startLoop();
    } else if (this.hasNext()) {
      this.start(advance(this.ref));
    } else {
      // Efter Fyren väntar en ny resa med andra salar
      if (this.ref.type === 'quest') this.ref = quest();
      this.toLobby();
      this.sendRoom();
    }
  }

  startLoop() {
    this.stopLoop();
    this.loop = setInterval(() => {
      try { this.tick(); } catch (e) { console.error('tick', e); }
    }, TICK * 1000);
  }
  stopLoop() { if (this.loop) clearInterval(this.loop); this.loop = null; }

  tick() {
    if (this.phase !== 'play' || !this.sim) return;
    if (!this.bothHere()) return; // pausat tills medspelaren är tillbaka
    const sim = this.sim;
    sim.update(TICK);
    const w = watch(sim, this.ref);
    if (w) {
      this.ref = w.ref;
      this.emit('try', { ref: w.ref, back: !!w.back });
      if (w.back) { this.start(w.ref, true); return; }
      if (w.again) { sim.retry(); this.votes = [false, false]; this.emit('votes', this.votes); }
    }
    const withTiles = sim.rev !== this.sentRev;
    this.sentRev = sim.rev;
    this.emit('snap', sim.snapshot(withTiles, sim.takeEvents()));
    if (sim.complete) {
      this.stopLoop();
      this.phase = 'outro';
      this.ready = [false, false];
      this.stats = { ...sim.stats(), clean: isClean(sim, this.ref) };
      this.emit('outro', { lines: sim.level.outro, stats: this.stats, ref: this.ref, hasNext: this.hasNext() });
      this.sendRoom();
    }
  }

  input(idx, d) {
    if (this.phase !== 'play' || !this.sim || !d) return;
    const p = this.sim.players[idx];
    const slot = this.slots[idx];
    p.mx = num(d.mx, -1, 1);
    p.my = num(d.my, -1, 1);
    if (Array.isArray(d.d) && Object.values(DIRS).some((v) => v[0] === d.d[0] && v[1] === d.d[1])) p.dir = [d.d[0], d.d[1]];
    if (d.w !== p.warp || d.ep !== this.sim.epoch) return; // gammal position från före en återuppståndelse
    const now = Date.now();
    const elapsed = Math.min(0.5, (now - (slot.lastIn || now - 50)) / 1000);
    slot.lastIn = now;
    if (this.sim.acceptPosition(p, +d.x, +d.y, SPEED * elapsed * 1.5 + 0.15)) p.warp++;
    // Skickas vidare direkt (till TV:n och medspelaren) i stället för att vänta på nästa tick
    const r3 = (v) => Math.round(v * 1000) / 1000;
    slot.socket?.to(this.code).volatile.emit('pp', [idx, r3(p.x), r3(p.y), r3(p.mx), r3(p.my), p.dir[0], p.dir[1], p.warp, this.sim.epoch, Date.now()]);
  }

  act(idx, a) { if (this.phase === 'play' && this.sim) this.sim.action(idx, clean(a, 12)); }

  restartVote(idx) {
    if (this.phase !== 'play' || !this.sim || this.sim.outAt) return;
    this.votes[idx] = !this.votes[idx];
    if (this.votes.every(Boolean)) {
      this.votes = [false, false];
      this.sim.restart();
      this.sentRev = -1;
    }
    this.emit('votes', this.votes);
  }
}

// Nytt för varje start av servern, så att klienten förstår att gamla rum är borta
const BOOT = Date.now().toString(36);

export class Lobby {
  constructor(io, { levels, store }) {
    this.io = io;
    this.levels = levels;
    this.store = store;
    this.rooms = new Map();
    this.queue = [];
    this.queueSent = -1;
    io.on('connection', (s) => this.onConnect(s));
    setInterval(() => { this.cleanup(); this.syncQueue(); }, 10000);
  }

  // Antal som står i kö till snabbmatchning, skickas till alla när det ändras så att startmenyn
  // visar om någon annan väntar på en partner
  queueCount() { return this.queue.filter((s) => s.connected).length; }
  syncQueue() {
    const n = this.queueCount();
    if (n === this.queueSent) return;
    this.queueSent = n;
    this.io.emit('queue:count', n);
  }

  resolve(ref) {
    if (!ref) return null;
    if (ref.type === 'custom') return this.store.get(ref.code);
    return makeStage(ref.seed, ref.stage, this.levels[markFor(ref.seed, ref.stage)]);
  }

  newRoom() {
    let code;
    do code = randomCode(4); while (this.rooms.has(code));
    const room = new Room(this, code);
    this.rooms.set(code, room);
    return room;
  }

  leaveAll(socket) {
    this.queue = this.queue.filter((s) => s !== socket);
    this.syncQueue();
    const room = socket.data.room;
    if (room) {
      const idx = room.slots.findIndex((s) => s && s.socket === socket);
      if (idx >= 0) room.remove(idx);
      if (!room.count() && !room.tvs.size) this.closeRoom(room);
    }
    socket.data.room = null;
    const tv = socket.data.tvRoom;
    if (tv) { tv.removeTv(socket); if (!tv.count() && !tv.tvs.size) this.closeRoom(tv); }
  }

  closeRoom(room) {
    room.stopLoop();
    this.rooms.delete(room.code);
    for (const t of room.tvs) { t.data.tvRoom = null; t.leave(room.code); t.emit('tv:closed', {}); }
    room.tvs.clear();
  }

  cleanup() {
    const now = Date.now();
    for (const room of this.rooms.values()) {
      room.slots.forEach((s, i) => { if (s && !s.connected && now - s.left > RECONNECT_MS) room.remove(i); });
      // Ett rum med bara en TV får vänta på spelare, men inte för evigt
      if (!room.count() && (!room.tvs.size || now - room.created > 6 * 3600000)) this.closeRoom(room);
    }
  }

  onConnect(socket) {
    socket.data = { cid: null, name: 'Player', run: quest(), room: null, tvRoom: null, saveT: 0 };
    socket.emit('queue:count', this.queueCount());
    const on = (ev, fn) => socket.on(ev, (d, cb) => {
      const reply = typeof cb === 'function' ? cb : () => {};
      try { fn(d || {}, reply); } catch (e) { console.error(ev, e); reply({ ok: false, error: 'Server error' }); }
    });
    const room = () => socket.data.room;
    const slot = () => socket.data.slot;

    on('hello', (d, reply) => {
      socket.data.cid = clean(d.cid, 40) || randomCode(12);
      socket.data.name = clean(d.name, 16) || 'Player';
      this.setRun(socket, d.run);
      // Återanslut till ett rum där samma spelare tappade anslutningen
      let rejoined = null;
      for (const r of this.rooms.values()) {
        const idx = r.slots.findIndex((s) => s && s.cid === socket.data.cid && !s.connected);
        if (idx >= 0) { r.attach(socket, idx); rejoined = r.code; break; }
      }
      reply({ ok: true, rejoined, boot: BOOT });
    });
    on('run', (d) => this.setRun(socket, d));

    on('name', (d) => {
      socket.data.name = clean(d.name, 16) || 'Player';
      const r = room();
      if (r && r.slots[slot()]) { r.slots[slot()].name = socket.data.name; r.sendRoom(); }
    });

    on('room:create', (d, reply) => {
      this.leaveAll(socket);
      const r = this.newRoom();
      r.add(socket);
      r.ref = socket.data.run;
      if (d.ref) this.select(r, d.ref);
      r.sendRoom();
      reply({ ok: true, code: r.code });
    });

    on('room:join', (d, reply) => {
      const code = clean(d.code, 4).toUpperCase();
      const r = this.rooms.get(code);
      if (!r) return reply({ ok: false, error: 'There is no room with the code ' + code + '.' });
      if (r === room()) return reply({ ok: true, code });
      const back = r.slots.findIndex((s) => s && s.cid === socket.data.cid);
      this.leaveAll(socket);
      if (back >= 0) { r.attach(socket, back); return reply({ ok: true, code }); }
      if (r.add(socket) < 0) return reply({ ok: false, error: 'The room is full.' });
      reply({ ok: true, code });
    });

    // TV-skärmen: tittar på ett befintligt rum, eller skapar ett tomt rum som spelarna går med i
    on('tv:watch', (d, reply) => {
      const code = clean(d.code, 4).toUpperCase();
      const r = this.rooms.get(code);
      if (!r) return reply({ ok: false, error: 'There is no room with the code ' + code + '.' });
      this.leaveAll(socket);
      r.addTv(socket);
      reply({ ok: true, code });
    });
    on('tv:create', (d, reply) => {
      this.leaveAll(socket);
      const r = this.newRoom();
      r.addTv(socket);
      reply({ ok: true, code: r.code });
    });

    // Fel från klienterna, främst TV:n, så att de syns i serverloggen
    on('client:error', (d) => {
      socket.data.errs = (socket.data.errs || 0) + 1;
      if (socket.data.errs <= 10) console.log(`[client error]${d.tv ? ' [tv]' : ''} ${clean(d.msg, 400)} | ${clean(d.ua, 160)}`);
    });

    on('lat', (d, reply) => reply(Date.now()));
    on('client:stat', (d) => {
      console.log(`[stat]${d.tv ? ' [tv]' : d.pad ? ' [pad]' : ' [phone]'} ${clean(d.line, 200)} | ${num(d.w, 0, 9999)}x${num(d.h, 0, 9999)}@${num(d.dpr, 0, 9)} | ${clean(d.ua, 120)}`);
    });

    on('room:leave', (d, reply) => { this.leaveAll(socket); reply({ ok: true }); });

    on('queue:join', (d, reply) => {
      this.leaveAll(socket);
      this.queue = this.queue.filter((s) => s.connected && s.data.cid !== socket.data.cid);
      const other = this.queue.shift();
      if (!other) { this.queue.push(socket); this.syncQueue(); return reply({ ok: true, waiting: true }); }
      this.syncQueue();
      const r = this.newRoom();
      r.quick = true;
      r.add(other);
      r.add(socket);
      // Den som kommit kortast får följa sin egen resa vidare
      // Hårt läge gäller bara om båda har valt det
      const [a, b] = [other.data.run, socket.data.run];
      r.start({ ...(a.stage < b.stage ? a : b), hard: a.hard && b.hard });
      other.emit('matched', { code: r.code });
      reply({ ok: true, waiting: false, code: r.code });
    });
    on('queue:leave', (d, reply) => { this.queue = this.queue.filter((s) => s !== socket); this.syncQueue(); reply({ ok: true }); });

    on('room:swap', () => {
      const r = room();
      if (!r || r.phase !== 'lobby') return;
      r.slots.reverse();
      r.slots.forEach((s) => { if (s?.socket) s.socket.data.slot = r.slots.indexOf(s); });
      r.sendRoom();
    });

    on('room:select', (d, reply) => {
      const r = room();
      if (!r || r.phase !== 'lobby' || r.host() !== slot()) return reply({ ok: false });
      reply(this.select(r, d.ref));
    });

    on('room:start', (d, reply) => {
      const r = room();
      if (!r || r.host() !== slot()) return reply({ ok: false, error: 'Only the player who created the room can start.' });
      if (!r.bothHere()) return reply({ ok: false, error: 'You need to be two players.' });
      reply({ ok: r.start(r.ref) });
    });

    on('ready', () => room()?.setReady(slot()));
    on('in', (d) => room()?.input(slot(), d));
    on('act', (d) => room()?.act(slot(), d.a));
    on('restart', () => room()?.restartVote(slot()));
    on('quit', () => { const r = room(); if (r && r.phase !== 'lobby') { r.toLobby(); r.sendRoom(); } });
    on('ping', (d) => {
      const r = room();
      if (r) r.emit('ping', { p: slot(), x: num(d.x, -5, 80), y: num(d.y, -5, 80), k: d.k === 'look' ? 'look' : 'here' });
    });
    on('emote', (d) => {
      const r = room();
      if (r && EMOTES.includes(d.k)) r.emit('emote', { p: slot(), k: d.k });
    });

    on('level:save', (d, reply) => {
      const now = Date.now();
      if (now - socket.data.saveT < 4000) return reply({ ok: false, errors: ['Wait a few seconds between saves.'] });
      socket.data.saveT = now;
      reply(this.store.save({ ...d.level, author: socket.data.name }));
    });
    on('level:get', (d, reply) => {
      const level = this.store.get(d.code);
      reply(level ? { ok: true, level } : { ok: false, error: 'No level found with that code.' });
    });
    on('level:list', (d, reply) => reply({ ok: true, levels: this.store.list(60) }));

    socket.on('disconnect', () => {
      this.queue = this.queue.filter((s) => s !== socket);
      this.syncQueue();
      const r = socket.data.room;
      if (r) r.detach(socket);
      const tv = socket.data.tvRoom;
      if (tv) { tv.removeTv(socket); if (!tv.count() && !tv.tvs.size) this.closeRoom(tv); }
    });
  }

  select(r, ref) {
    if (!ref) return { ok: false };
    if (ref.type === 'custom') {
      const code = clean(ref.code, 8).toUpperCase();
      if (!this.store.get(code)) return { ok: false, error: 'No level found with the code ' + code + '.' };
      r.ref = { type: 'custom', code };
    } else {
      r.ref = quest(ref);
      if (r.ref.stage > LAST) return { ok: false };
    }
    r.sendRoom();
    return { ok: true };
  }

  // Spelarens egen resa, sparad i webbläsaren. Den som nått slutet börjar på en ny.
  setRun(socket, d) {
    const run = quest(d);
    socket.data.run = run.stage > LAST ? quest() : run;
  }
}
