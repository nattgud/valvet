// En spelomgång: antingen över nätet (servern bestämmer) eller lokalt (övning och test från editorn).
import { Sim } from '../shared/sim.js';
import { Bot } from '../shared/bot.js';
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

export class NetSession {
  constructor(sock, level, me, snap) {
    this.sock = sock;
    this.local = false;
    this.sim = new Sim(level);
    this.me = me;
    this.sendT = 0;
    this.lastSent = '';
    this.idleT = 0;
    if (snap) this.sim.applySnapshot(snap, -1);
  }
  get player() { return this.sim.players[this.me]; }

  update(dt, [mx, my], playing) {
    this.sim.time += dt;
    const p = this.player;
    if (!playing) { mx = 0; my = 0; }
    this.sim.movePlayer(p, mx, my, dt);
    this.sendT += dt;
    this.idleT += dt;
    if (this.sendT >= 0.05) {
      this.sendT = 0;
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
    this.sim.applySnapshot(s, this.me);
    return s.ev || [];
  }

  action(a) { this.sock.emit('act', { a }); }
}

// TV-skärmen: styr ingen figur, visar bara det servern skickar
export class WatchSession {
  constructor(level, snap) {
    this.local = false;
    this.watch = true;
    this.sim = new Sim(level);
    this.me = -1;
    if (snap) this.sim.applySnapshot(snap, -1);
  }
  get player() { return null; }
  update(dt) { this.sim.time += dt; return []; }
  applySnap(s) { this.sim.applySnapshot(s, -1); return s.ev || []; }
  action() {}
}

export class LocalSession {
  // me = den figur spelaren styr. Med bot: true styr en bot den andra figuren.
  constructor(level, { me = 0, bot = true } = {}) {
    this.local = true;
    this.sim = new Sim(level);
    this.me = me;
    this.acc = 0;
    this.bot = bot ? new Bot(this.sim, 1 - me) : null;
  }
  get player() { return this.sim.players[this.me]; }

  update(dt, vec, playing) {
    if (!playing) return [];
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
    }
    return this.sim.takeEvents();
  }

  action(a) { this.sim.action(this.me, a); }
  switchPlayer() {
    this.me = 1 - this.me;
    if (this.bot) { const mode = this.bot.mode; this.bot = new Bot(this.sim, 1 - this.me); if (mode !== 'follow') this.bot.wait(); this.bot.take(); }
  }
  restart() {
    this.sim.reset();
    if (this.bot) { this.bot = new Bot(this.sim, this.bot.i); }
  }
}
