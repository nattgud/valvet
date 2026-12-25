// En spelomgång: antingen över nätet (servern bestämmer) eller lokalt (övning och test från editorn).
import { Sim } from '../shared/sim.js';
import { Bot } from '../shared/bot.js';
import { begin, watch } from '../shared/tries.js';
import { io } from '../vendor/socket.io.esm.min.js';
import { SOCKET_URL, SOCKET_PATH } from './config.js';

export function connect() {
  return io(SOCKET_URL || undefined, { path: SOCKET_PATH, transports: ['websocket', 'polling'], reconnectionDelayMax: 4000 });
}
export function call(sock, ev, data = {}) {
  return new Promise((res) => {
    sock.timeout(8000).emit(ev, data, (err, r) => res(err ? { ok: false, error: 'The server is not responding. Try again.' } : r || { ok: false }));
  });
}

// Andra spelares figurer: senaste position från servern plus förutsägelse med deras styrspak,
// så att de rör sig mjukt och utan väntan mellan uppdateringarna.
class Remotes {
  constructor(sim) { this.sim = sim; this.last = []; }
  // [i, x, y, mx, my, dx, dy, warp, epoch] direkt från servern
  pp(a) {
    const [i, x, y, mx, my, dx, dy, w, ep, st] = a;
    const vs = typeof window !== 'undefined' && window.valvetStat;
    if (vs && st && vs.rtt) { vs.ppAge.push(Date.now() + vs.offset - st); if (vs.ppAge.length > 300) vs.ppAge.shift(); }
    const p = this.sim.players[i];
    if (!p || ep !== this.sim.epoch) return;
    const err = Math.hypot(x - p.x, y - p.y);
    if (w !== p.warp || err > 1.2 || !p.alive) { p.x = x; p.y = y; }
    else { p.x += (x - p.x) * 0.6; p.y += (y - p.y) * 0.6; }
    p.warp = w;
    p.mx = mx; p.my = my; p.dir = [dx, dy];
    // Positionen är lite gammal när den kommer fram: kör ikapp ett par hundradelar
    if (p.alive && (mx || my)) this.step(p, mx, my, 0.03);
    this.last[i] = performance.now();
  }
  step(p, mx, my, dt) { const d = p.dir; this.sim.movePlayer(p, mx, my, dt); if (!(Math.abs(mx) > 0.25 || Math.abs(my) > 0.25)) p.dir = d; }
  // Varje bildruta: flytta figurerna enligt deras senaste styrning
  update(dt, skip) {
    const now = performance.now();
    this.sim.players.forEach((p, i) => {
      if (i === skip || !p.alive || this.last[i] === undefined) return;
      if (now - this.last[i] > 250) { p.mx = 0; p.my = 0; return; } // inget nytt på länge: gissa inte vidare
      if (p.mx || p.my) this.step(p, p.mx, p.my, dt);
    });
  }
  // Snapshots från servern är äldre än de direkta positionerna, så de får inte dra figurerna bakåt
  applySnap(s, me) {
    const keep = this.sim.players.map((p, i) => i !== me && this.last[i] !== undefined && performance.now() - this.last[i] < 250
      ? { x: p.x, y: p.y, w: p.warp, a: p.alive, mx: p.mx, my: p.my, d: p.dir } : null);
    const ep = this.sim.epoch;
    this.sim.applySnapshot(s, me);
    this.sim.players.forEach((p, i) => {
      const k = keep[i];
      if (!k || s.ep !== ep || k.w !== p.warp || !p.alive || !k.a || Math.hypot(k.x - p.x, k.y - p.y) > 1.5) return;
      p.x = k.x; p.y = k.y; p.mx = k.mx; p.my = k.my; p.dir = k.d;
    });
  }
}

export class NetSession {
  constructor(sock, level, me, snap) {
    this.sock = sock;
    this.local = false;
    this.sim = new Sim(level);
    this.me = me;
    this.sendT = 0;
    this.lastSent = '';
    this.idleT = 0;
    this.lastMove = '';
    this.remotes = new Remotes(this.sim);
    sock.off('pp');
    sock.on('pp', (a) => this.remotes.pp(a));
    if (snap) this.sim.applySnapshot(snap, -1);
  }
  get player() { return this.sim.players[this.me]; }

  update(dt, [mx, my], playing) {
    this.sim.time += dt;
    const p = this.player;
    if (!playing) { mx = 0; my = 0; }
    this.sim.movePlayer(p, mx, my, dt);
    this.remotes.update(dt, this.me);
    this.sendT += dt;
    this.idleT += dt;
    // 30 gånger per sekund, och direkt när man börjar, slutar eller byter riktning
    const move = `${Math.round(mx * 4)},${Math.round(my * 4)}`;
    const changed = move !== this.lastMove;
    if (this.sendT >= 1 / 30 || (changed && this.sendT >= 0.012)) {
      this.sendT = 0;
      this.lastMove = move;
      const msg = { x: Math.round(p.x * 1000) / 1000, y: Math.round(p.y * 1000) / 1000, mx: Math.round(mx * 100) / 100, my: Math.round(my * 100) / 100, d: p.dir, w: p.warp, ep: this.sim.epoch };
      const key = JSON.stringify(msg);
      if (key !== this.lastSent || this.idleT > 0.5) {
        this.lastSent = key;
        this.idleT = 0;
        this.sock.volatile.emit('in', msg);
      }
    }
    return [];
  }

  applySnap(s) {
    this.remotes.applySnap(s, this.me);
    return s.ev || [];
  }

  action(a) { this.sock.emit('act', { a }); }
}

// TV-skärmen: styr ingen figur, visar bara det servern skickar
export class WatchSession {
  constructor(level, snap, sock) {
    this.local = false;
    this.watch = true;
    this.sim = new Sim(level);
    this.me = -1;
    this.remotes = new Remotes(this.sim);
    if (sock) { sock.off('pp'); sock.on('pp', (a) => this.remotes.pp(a)); }
    if (snap) this.sim.applySnapshot(snap, -1);
  }
  get player() { return null; }
  update(dt) { this.sim.time += dt; this.remotes.update(dt, -1); return []; }
  applySnap(s) { this.remotes.applySnap(s, -1); return s.ev || []; }
  action() {}
}

export class LocalSession {
  // me = den figur spelaren styr. Med bot: true styr en bot den andra figuren.
  // ref = platsen i resan (ger hjärtan), onTry(w) får veta när ett hjärta går eller salen börjar om
  constructor(level, { me = 0, bot = true, ref = null, onTry = null } = {}) {
    this.local = true;
    this.sim = new Sim(level);
    this.me = me;
    this.acc = 0;
    this.bot = bot ? new Bot(this.sim, 1 - me) : null;
    this.ref = ref;
    this.onTry = onTry;
    this.ended = false;
    if (ref) begin(this.sim, ref);
    this.sim.free = bot ? 1 - me : -1; // botens misstag ska inte kosta spelaren något
  }
  get player() { return this.sim.players[this.me]; }

  update(dt, vec, playing) {
    if (!playing || this.ended) return [];
    this.acc += Math.min(dt, 0.1);
    const step = 1 / 60;
    while (this.acc >= step) {
      this.acc -= step;
      const bv = this.bot ? this.bot.update(step) : [0, 0];
      this.sim.players.forEach((p, i) => {
        const v = i === this.me ? vec : this.bot && i === this.bot.i ? bv : [0, 0];
        this.sim.movePlayer(p, v[0], v[1], step);
      });
      this.sim.update(step);
      const w = this.ref && watch(this.sim, this.ref);
      if (!w) continue;
      this.ref = w.ref;
      if (w.again) { this.sim.retry(); this.newBot(); }
      this.ended = !!w.back;
      this.onTry?.(w);
      if (w.back) return [];
    }
    return this.sim.takeEvents();
  }

  action(a) { this.sim.action(this.me, a); }
  switchPlayer() {
    this.me = 1 - this.me;
    if (this.bot) { const mode = this.bot.mode; this.bot = new Bot(this.sim, 1 - this.me); if (mode !== 'follow') this.bot.wait(); this.bot.take(); this.sim.free = this.bot.i; }
  }
  newBot() { if (this.bot) this.bot = new Bot(this.sim, this.bot.i); }
  restart() {
    if (this.sim.outAt) return;
    this.sim.restart();
    this.newBot();
  }
}
