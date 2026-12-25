// Bossarna i de flesta världarna. Varje boss är byggd kring sin världs två krafter, och ingen går att vinna över
// på samma sätt som någon annan. För varje boss finns allt på ett ställe:
//   step    vad den gör, ett ögonblick i taget
//   hits    vad som är farligt just nu
//   takes   en kraft som träffar bossen i stället för ett vanligt mål (släggan, magneten)
//   after   något händer när en kraft just har använts
//   arena   salen den bor i
//   danger  rutor som boten håller sig borta från
//   plan    botens taktik, en del för Nova och en för Ask. Testerna låter två botar vinna varje strid.
// Lägen: sleep, chase, aim (varnar), dash (slår till), rest, stuck (öppen för ett anfall), stun, dead.
import { D4, STILL, key, cell, ready, to, seek } from './tactics.js';
import { parse, finish } from './arenas.js';

const TAU = Math.PI * 2;
const hyp = Math.hypot;
const hub = (e) => [e.x + 0.5, e.y + 0.5];
const dist = (e, p) => hyp(e.px - p.x, e.py - p.y);
const off = (e, x, y) => hyp(e.px - x - 0.5, e.py - y - 0.5); // från bossen till rutans mitt
const set = (e, m) => { e.mode = m; e.modeT = 0; };
const now = (e) => e.phases[Math.min(e.layer, e.phases.length - 1)];
const seg = ([x0, y0, x1, y1], x, y) => {
  const dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy, k = l ? Math.max(0, Math.min(1, ((x - x0) * dx + (y - y0) * dy) / l)) : 0;
  return hyp(x - x0 - dx * k, y - y0 - dy * k);
};
const turnTo = (a, b, max) => { const d = ((b - a + Math.PI * 3) % TAU) - Math.PI; return a + Math.max(-max, Math.min(max, d)); };
const wall = (sim, x, y) => sim.tile(Math.floor(x), Math.floor(y)) === '#';
const alive = (sim) => sim.players.filter((p) => p.alive && !(p.safe > sim.time));
// Flyger rakt mot en punkt, över allt. Svarar true när den är framme.
function fly(e, x, y, speed, dt) {
  const d = hyp(x - e.px, y - e.py), k = Math.min(1, (speed * dt) / (d || 1));
  e.px += (x - e.px) * k; e.py += (y - e.py) * k;
  return d < 0.12;
}
const opened = (sim, e) => { set(e, 'stuck'); sim.ev({ t: 'foeOpen', x: e.px, y: e.py }); };
const refused = (sim, e) => sim.ev({ t: 'foeNo', x: e.px, y: e.py });

// Ett lager är brutet: bossen vacklar, eller dör om det var det sista. Då blir salen fri att gå i.
export function strike(sim, e) {
  e.bind = 0; e.layer++; e.modeT = 0; e.frozenUntil = 0; e.shots = []; e.zones = []; e.gulp = 0;
  e.mode = e.layer >= e.phases.length ? 'dead' : 'stun';
  if (e.mode === 'dead') {
    for (let y = 0; y < sim.h; y++) for (let x = 0; x < sim.w; x++) if ('_G'.includes(sim.tile(x, y))) sim.setTile(x, y, '.');
    for (const o of sim.ents) { if (o.type === 'pillar') o.up = false; if (o.type === 'veil') o.removed = true; }
  }
  sim.ev({ t: e.mode === 'dead' ? 'bossDead' : 'sever', x: e.px, y: e.py, left: e.phases.length - e.layer });
}
const bind = (sim, e, on, dt, hold = e.hold, loss = 0.3) => {
  e.bind = on ? e.bind + dt / hold : Math.max(0, e.bind - dt * loss);
  if (e.bind < 1) return false;
  strike(sim, e);
  return true;
};
// Kastar ut en spelare till vilostenen
function throwOut(sim, p) {
  const c = sim.ents.find((o) => o.type === 'checkpoint');
  sim.ev({ t: 'portal', x: p.x, y: p.y, x2: c.x + 0.5, y2: c.y + 0.5 });
  sim.jump(p, c.x + 0.5, c.y + 0.5);
  p.safe = sim.time + 2;
}
// Stenar som ligger kvar någon annanstans söker sig hem, så att striden aldrig kan låsa sig
const carried = (sim, b) => sim.players.some((p) => p.carry === b.id);
function homing(sim, dt, wait, keep) {
  for (const b of sim.ents) {
    if (b.type !== 'block' || carried(sim, b) || (keep && keep(b))) { b.idle = 0; continue; }
    if (!b.removed && b.x === b.ox && b.y === b.oy) { b.idle = 0; continue; }
    const was = b.lx === b.x && b.ly === b.y;
    b.lx = b.x; b.ly = b.y;
    b.idle = was ? (b.idle || 0) + dt : 0;
    if (b.idle < (b.removed ? 2.5 : wait) || sim.playerOn(b.ox, b.oy) || sim.solidAt(b.ox, b.oy)) continue;
    b.x = b.ox; b.y = b.oy; b.removed = false; b.fixed = false; b.idle = 0;
    sim.ev({ t: 'home', x: b.x + 0.5, y: b.y + 0.5 });
  }
}
// Skott: [x, y, vx, vy, tid kvar]. Murar, stenar och Asks sköld stoppar dem.
function shoot(sim, e, x, y, tx, ty, speed, life = 4) {
  const d = hyp(tx - x, ty - y) || 1;
  e.shots = [...e.shots, [x, y, ((tx - x) / d) * speed, ((ty - y) / d) * speed, life]];
  sim.ev({ t: 'bolt', x, y });
}
function shots(sim, e, dt) {
  if (!e.shots.length) return;
  e.shots = e.shots.map(([x, y, vx, vy, t]) => [x + vx * dt, y + vy * dt, vx, vy, t - dt]).filter(([x, y, , , t]) => {
    const s = sim.solidAt(Math.floor(x), Math.floor(y)), guard = sim.players.some((p) => p.alive && p.shield && hyp(p.x - x, p.y - y) < 0.7);
    if (t > 0 && !wall(sim, x, y) && !(s && s.type !== 'emitter') && !guard) return true;
    if (t > 0) sim.ev({ t: 'chip', x, y, g: guard });
    return false;
  });
}
const shotHits = (e, p) => e.shots.some(([x, y]) => hyp(x - p.x, y - p.y) < 0.42);

// ---------- Farliga rutor för boten ----------
const round = (bad, x, y, r) => { for (let j = Math.floor(y - r); j <= y + r; j++) for (let i = Math.floor(x - r); i <= x + r; i++) if (hyp(i + 0.5 - x, j + 0.5 - y) < r) bad.add(key(i, j)); };
const along = (sim, bad, line, r) => { for (let y = 0; y < sim.h; y++) for (let x = 0; x < sim.w; x++) if (seg(line, x + 0.5, y + 0.5) < r) bad.add(key(x, y)); };
const flying = (sim, e, bad) => { for (const [x, y, vx, vy] of e.shots) for (let t = 0; t < 0.75; t += 0.15) round(bad, x + vx * t, y + vy * t, 0.75); };

// ---------- Salarna ----------
// En öppen sal med start till vänster och utgång till höger, W rutor bred inuti
function open(W, H) {
  const m = (H - 1) / 2;
  const a = parse(Array.from({ length: H }, (_, y) => Array.from({ length: W + 3 }, (_, x) => {
    if (y === 0 || y === H - 1 || x === 0 || x === W + 2) return '#';
    if (x === W) return y === m ? 'Z' : '#';
    if (x === W + 1) return y === m ? '.' : Math.abs(y - m) === 1 ? 'E' : '#';
    return x === 1 && y === m - 1 ? 'N' : x === 1 && y === m + 1 ? 'K' : x === 2 && y === m ? 'P' : '.';
  }).join('')));
  a.fill = (x0, y0, x1, y1, c) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) a.g[y][x] = c; return a; };
  a.dots = (list, c = '#') => { for (const [x, y] of list) a.g[y][x] = c; return a; };
  a.boss = (x, y) => { a.at.B = [[x, y]]; return a; };
  return a;
}
const stone = ([x, y]) => ({ type: 'block', x, y });
const until = { mode: 'all', needs: ['z'], invert: true }; // brinner tills bossen är borta

// Bossens grund: vakna, vackla, och däremellan det egna steget
const foe = (o) => ({
  freeze: 0, ...o,
  update(sim, e, dt) {
    if (e.mode === 'sleep') {
      if (o.idle) o.idle(sim, e, dt);
      const p = sim.nearest(e.px, e.py, e.range);
      if (!p || !(o.blind || sim.clearLine(e.px, e.py, p.x, p.y))) return;
      set(e, 'chase');
      sim.ev({ t: 'bossWake', x: e.px, y: e.py });
      return;
    }
    shots(sim, e, dt);
    if (o.always) o.always(sim, e, dt);
    if (e.mode === 'stun') {
      e.modeT += dt;
      if (!o.root) sim.hunt(e, ...hub(e), 4, dt);
      if (e.modeT > (o.stun || 2.2)) set(e, 'chase');
      return;
    }
    if (sim.frozen(e)) return;
    e.modeT += dt;
    o.step(sim, e, dt, now(e));
  },
});
const inFront = (e, p, r) => { const dx = e.px - p.x, dy = e.py - p.y, d = hyp(dx, dy); return d < r && (d < 0.2 || (dx * p.dir[0] + dy * p.dir[1]) / d > 0.45); };
// Bossen på en rak linje framåt: hur långt bort, eller 0
const ahead = (e, p, reach, side = 0.9) => { const dx = e.px - p.x, dy = e.py - p.y, a = dx * p.dir[0] + dy * p.dir[1]; return a > 0.3 && a < reach && Math.abs(dx * p.dir[1]) + Math.abs(dy * p.dir[0]) < side ? a : 0; };
const faceTo = (p, x, y) => { const dx = x - p.x, dy = y - p.y; p.dir = Math.abs(dx) > Math.abs(dy) ? [Math.sign(dx), 0] : [0, Math.sign(dy)]; };
// Gå fram och slå: gemensamt för allt som ska krossas eller nuddas på nära håll
function strikeAt(bot, e, a, bad, r = 1.75) {
  const { sim, p } = bot;
  faceTo(p, e.px, e.py);
  if (inFront(e, p, r - 0.1)) { if (ready(bot, a)) sim.action(bot.i, a); return STILL; }
  return to(bot, (x, y) => off(e, x, y) < r - 0.35 && off(e, x, y) > 0.5, bad);
}
export const MIMIC_T = 3.4; // så länge klarar hon sig i skrinet
const askew = (p) => hyp((p.x % 1) - 0.5, (p.y % 1) - 0.5) > 0.12; // står inte mitt i rutan än
const away = (bot, e, bad, lo, hi) => to(bot, (x, y) => off(e, x, y) > lo && off(e, x, y) < hi, bad);

export const FOES = {
  // Varje lager kräver båda krafterna, en från Nova och en från Ask. tools/test-both.mjs vaktar det.
  // ---------- 2. The Double Orchard: Echo + Bridge. Lura bort fågeln med ekot, gå över bron och ta äpplet. ----------
  magpie: foe({
    step(sim, e, dt, ph) {
      const [hx, hy] = hub(e), echo = sim.echoes[0], home = hyp(e.px - hx, e.py - hy) < 0.4;
      if (echo && e.mode !== 'dash' && e.mode !== 'peck') { set(e, 'peck'); sim.ev({ t: 'foeOpen', x: e.px, y: e.py }); }
      if (e.mode === 'peck') { if (echo) fly(e, echo.x + 0.5, echo.y + 0.5, 10, dt); else set(e, 'chase'); }
      else if (e.mode === 'chase') {
        fly(e, hx, hy, 8, dt);
        const who = alive(sim);
        if (home && e.modeT > ph.every && who.length) {
          e.n = (e.n || 0) + 1;
          const p = who[e.n % who.length];
          e.tx = p.x; e.ty = p.y; set(e, 'aim');
          sim.ev({ t: 'bossAim', x: e.px, y: e.py });
        }
      } else if (e.mode === 'aim') { if (e.modeT > 1.25) set(e, 'dash'); }
      else if (e.mode === 'dash') { if (fly(e, e.tx, e.ty, 13, dt)) set(e, 'rest'); }
      else if (e.mode === 'rest' && e.modeT > 0.6) set(e, 'chase');
      const thief = e.mode === 'peck' && hyp(e.px - hx, e.py - hy) > 2.2 && sim.players.find((p) => p.alive && hyp(p.x - hx, p.y - hy) < 0.95);
      if (bind(sim, e, !!thief, dt)) { sim.echoes = []; if (e.mode !== 'dead') throwOut(sim, thief); }
    },
    hits: (sim, e, p) => dist(e, p) < 1,
    arena({ rng }) {
      const a = open(18, 15).fill(6, 4, 12, 10, '_').fill(8, 6, 10, 8, '.').boss(9, 7);
      a.dots(rng.pick([[[3, 3], [15, 3], [3, 11], [15, 11]], [[4, 2], [14, 12], [15, 3]], [[3, 12], [6, 2], [12, 12], [15, 2]]]));
      return finish(a, [], { kind: 'magpie', range: 9, hold: 1.2, phases: [{ every: 2.6 }, { every: 2.1 }, { every: 1.6 }] });
    },
    danger(sim, e, bad) {
      const [hx, hy] = hub(e);
      if (e.mode === 'peck') { round(bad, e.px, e.py, 1.7); return false; }
      round(bad, hx, hy, 1.9); round(bad, e.px, e.py, 1.7);
      if (e.mode !== 'chase') round(bad, e.tx, e.ty, 1.9);
      return false;
    },
    plan(bot, e, bad) {
      const { sim, p, human: h } = bot, here = cell(p), D = D4.map(([x, y]) => [e.x + x * 4, e.y + y * 4, [-x, -y]]), echo = sim.echoes[0];
      if (p.role === 'nova') {
        const set2 = D.some(([x, y]) => hyp(x + 0.5 - h.x, y + 0.5 - h.y) < 1.2);
        if (set2 && !echo && ready(bot, 'echo') && !(h.cd.bridge > sim.time) && off(e, ...here) > 5 && hyp(p.x - h.x, p.y - h.y) > 4) { sim.action(bot.i, 'echo'); return STILL; }
        if (echo) return to(bot, (x, y) => hyp(x - echo.x, y - echo.y) > 3 && off({ px: e.x + 0.5, py: e.y + 0.5 }, x, y) > 4.5, bad);
        return to(bot, (x, y) => off({ px: e.x + 0.5, py: e.y + 0.5 }, x, y) > 5 && hyp(x + 0.5 - h.x, y + 0.5 - h.y) > 5, bad);
      }
      const inside = Math.max(Math.abs(here[0] - e.x), Math.abs(here[1] - e.y)) < 4 && (sim.tile(...here) === '_' || off({ px: e.x + 0.5, py: e.y + 0.5 }, ...here) < 1.8);
      if (inside) return to(bot, (x, y) => x === e.x && y === e.y, bad);
      const dock = D.find(([x, y]) => x === here[0] && y === here[1]);
      if (dock && e.mode === 'peck' && hyp(e.px - e.x - 0.5, e.py - e.y - 0.5) > 3) {
        if (sim.bridged(here[0] + dock[2][0], here[1] + dock[2][1])) return bot.steer([here[0] + dock[2][0], here[1] + dock[2][1]]);
        if (ready(bot, 'bridge')) { p.dir = dock[2]; sim.action(bot.i, 'bridge'); }
        return STILL;
      }
      return to(bot, (x, y) => D.some((d) => d[0] === x && d[1] === y), bad);
    },
  }),

  // ---------- 3. The Firefly Beds: Spark + Carry. Mata paddan med en sten, och tänd det som fastnat i gapet. ----------
  toad: foe({
    root: true,
    always(sim, e, dt) { homing(sim, dt, 8); },
    step(sim, e, dt, ph) {
      if (e.mode === 'chase' && e.modeT > ph.every) {
        const s = sim.ents.filter((b) => b.type === 'block' && !b.removed && hyp(b.x + 0.5 - e.px, b.y + 0.5 - e.py) < 5.6 && !(b.x === b.ox && b.y === b.oy))[0], p = s ? { x: s.x + 0.5, y: s.y + 0.5 } : sim.nearest(e.px, e.py, 9);
        if (!p) return;
        const d = dist(e, p) || 1, l = Math.min(7.5, d + (s ? 0 : 1.2));
        e.tx = e.px + ((p.x - e.px) / d) * l; e.ty = e.py + ((p.y - e.py) / d) * l;
        set(e, 'aim');
        sim.ev({ t: 'bossAim', x: e.px, y: e.py });
      } else if (e.mode === 'aim' && e.modeT > 0.95) {
        set(e, 'dash');
        sim.ev({ t: 'slam', x: e.tx, y: e.ty });
        const s = sim.ents.filter((b) => b.type === 'block' && !b.removed && seg([e.px, e.py, e.tx, e.ty], b.x + 0.5, b.y + 0.5) < 0.6)[0];
        if (s) { s.removed = true; s.idle = -4; s.lx = s.x; s.ly = s.y; opened(sim, e); }
      } else if (e.mode === 'dash' && e.modeT > 0.35) set(e, 'chase');
      else if (e.mode === 'stuck' && e.modeT > ph.open) set(e, 'chase');
    },
    after(sim, e, p, a, was, info) {
      if (a !== 'spark' || !info.pts.some((q, i) => i && seg([...info.pts[i - 1], ...q], e.px, e.py) < 0.95)) return;
      if (e.mode === 'stuck') strike(sim, e); else refused(sim, e);
    },
    hits: (sim, e, p) => dist(e, p) < 1.25 || (e.mode === 'dash' && seg([e.px, e.py, e.tx, e.ty], p.x, p.y) < 0.42),
    arena({ rng }) {
      const a = open(18, 13).boss(9, 6);
      a.dots(rng.pick([[[5, 3], [13, 9]], [[13, 3], [5, 9]], [[5, 3], [13, 3], [5, 9], [13, 9]]])).fill(8, 5, 10, 7, '%');
      return finish(a, [[2, 2], [16, 2], [2, 10], [16, 10]].map(stone), { kind: 'toad', range: 7, hold: 1, phases: [{ every: 2.6, open: 6 }, { every: 2.1, open: 5.2 }, { every: 1.7, open: 4.6 }] });
    },
    danger(sim, e, bad) {
      round(bad, e.px, e.py, 2);
      if (e.mode === 'aim' || e.mode === 'dash') along(sim, bad, [e.px, e.py, e.tx, e.ty], 1);
      return false;
    },
    plan(bot, e, bad) {
      const { sim, p } = bot, here = cell(p);
      if (p.role === 'nova') {
        const ok = (x, y) => (x === e.x || y === e.y) && off(e, x, y) > 3.5 && sim.clearLine(x + 0.5, y + 0.5, e.px, e.py);
        if (e.mode === 'stuck' && ok(...here) && ready(bot, 'spark')) { faceTo(p, e.px, e.py); sim.action(bot.i, 'spark'); return STILL; }
        return to(bot, ok, bad);
      }
      if (e.mode === 'stuck') return away(bot, e, bad, 3, 9);
      const drop = (x, y) => D4.find(([dx, dy]) => { const r = off(e, x + dx, y + dy); return r > 2.2 && r < 5 && r < off(e, x, y) && sim.canPut(x + dx, y + dy) && sim.clearLine(x + dx + 0.5, y + dy + 0.5, e.px, e.py); });
      if (p.carry) {
        const d = drop(...here);
        if (d && ready(bot, 'carry')) { p.dir = d; if (sim.carryTarget(p)) sim.action(bot.i, 'carry'); return STILL; }
        return to(bot, (x, y) => !!drop(x, y), bad);
      }
      const stones = sim.ents.filter((b) => b.type === 'block' && !b.removed);
      if (stones.some((b) => off(e, b.x, b.y) < 5.6 && !(b.x === b.ox && b.y === b.oy))) return away(bot, e, bad, 5, 10); // maten är serverad
      const by = (x, y) => stones.find((b) => Math.abs(b.x - x) + Math.abs(b.y - y) === 1), b = by(...here);
      if (b && ready(bot, 'carry')) { p.dir = [b.x - here[0], b.y - here[1]]; sim.action(bot.i, 'carry'); return STILL; }
      return to(bot, (x, y) => !!by(x, y), bad);
    },
  }),

  // ---------- 4. The Glasshouse: Phase + Smash. Tjuren ser Nova inne i glasskåpet, rusar och kör fast. ----------
  bull: foe({
    heavy: true,
    step(sim, e, dt, ph) {
      const nova = sim.players[0], t = nova.alive && !(nova.safe > sim.time) ? nova : sim.nearest(e.px, e.py, 99);
      const point = () => { const d = dist(e, t) || 1; e.tx = e.px + ((t.x - e.px) / d) * 16; e.ty = e.py + ((t.y - e.py) / d) * 16; };
      if (e.mode === 'chase') {
        if (!t) return sim.hunt(e, ...hub(e), 2, dt);
        // Han går dit varifrån vägen är fri fram till henne, och först då rusar han
        const [cx, cy] = cell(t), free = (x, y) => {
          for (let d = hyp(cx + 0.5 - x, cy + 0.5 - y), k = 0; k < d - 1.8; k += 0.3) for (const s of [-0.6, 0, 0.6]) {
            const u = (cx + 0.5 - x) / d, v = (cy + 0.5 - y) / d;
            if ('#G'.includes(sim.tile(Math.floor(x + u * k - v * s), Math.floor(y + v * k + u * s)))) return false;
          }
          return true;
        };
        const clear = free(e.px, e.py);
        if (!clear) {
          const spots = [];
          for (let y = 1; y < sim.h - 1; y++) for (let x = 1; x < sim.w - 1; x++) { const d = hyp(x - cx, y - cy); if (d > 2.8 && d < 5.5 && sim.tile(x, y) === '.' && free(x + 0.5, y + 0.5)) spots.push([off(e, x, y), x, y]); }
          const g = spots.sort((a, b) => a[0] - b[0])[0];
          if (g) sim.hunt(e, g[1] + 0.5, g[2] + 0.5, ph.speed + 1, dt);
        } else if (dist(e, t) > 3) sim.hunt(e, t.x, t.y, ph.speed, dt);
        if (e.modeT > ph.every && (clear || e.modeT > ph.every + 6)) { point(); set(e, 'aim'); sim.ev({ t: 'bossAim', x: e.px, y: e.py }); }
      } else if (e.mode === 'aim') {
        if (t && e.modeT < 0.35) point();
        if (e.modeT > 0.95) set(e, 'dash');
      } else if (e.mode === 'dash') {
        const d = hyp(e.tx - e.px, e.ty - e.py) || 1, vx = (e.tx - e.px) / d, vy = (e.ty - e.py) / d, nx = e.px + vx * 11 * dt, ny = e.py + vy * 11 * dt;
        const hit = [[0.8, 0], [0.7, 0.45], [0.7, -0.45]].map(([f, s]) => [Math.floor(nx + vx * f - vy * s), Math.floor(ny + vy * f + vx * s)]).find(([x, y]) => '#G'.includes(sim.tile(x, y)));
        if (hit) {
          sim.ev({ t: 'slam', x: e.px + vx, y: e.py + vy });
          const boxed = nova.alive && D4.every(([x, y]) => 'G#'.includes(sim.tile(Math.floor(nova.x) + x, Math.floor(nova.y) + y)) || sim.tile(...cell(nova)) === 'G');
          if (sim.tile(...hit) === 'G' && boxed && hyp(nova.x - hit[0] - 0.5, nova.y - hit[1] - 0.5) < 1.7) { e.cab = hit; opened(sim, e); } else set(e, 'rest');
        } else if (e.modeT > 1.6) set(e, 'rest');
        else { e.px = nx; e.py = ny; }
      } else if (e.mode === 'rest' && e.modeT > 1.2) set(e, 'chase');
      else if (e.mode === 'stuck' && e.modeT > ph.open) set(e, 'chase');
    },
    takes: (sim, e, p, a) => a === 'smash' && e.mode === 'stuck' && inFront(e, p, 1.75),
    power(sim, e) {
      // Skåpet han fastnade i går i tusen bitar
      const q = [e.cab], seen = new Set([key(...e.cab)]);
      for (const [x, y] of q) { sim.setTile(x, y, '.'); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (sim.tile(x + i, y + j) === 'G' && !seen.has(key(x + i, y + j))) { seen.add(key(x + i, y + j)); q.push([x + i, y + j]); } }
      sim.ev({ t: 'shatter', x: e.px, y: e.py });
      strike(sim, e);
    },
    hits: (sim, e, p) => e.mode !== 'stuck' && dist(e, p) < 0.95,
    arena({ rng }) {
      const a = open(18, 13).boss(15, 6);
      const spots = rng.pick([[[6, 3], [12, 3], [9, 9]], [[6, 9], [12, 9], [9, 3]], [[5, 3], [9, 6], [12, 10]], [[5, 9], [9, 6], [12, 2]]]);
      for (const [x, y] of spots) a.fill(x - 1, y - 1, x + 1, y + 1, 'G').dots([[x, y]], '.');
      return finish(a, [], { kind: 'bull', range: 13, hold: 1, phases: [{ speed: 1.5, every: 2.4, open: 5 }, { speed: 1.8, every: 2, open: 4.4 }, { speed: 2.1, every: 1.6, open: 3.8 }] });
    },
    danger(sim, e, bad, p) {
      if (e.mode === 'stuck') return false;
      if (p.role === 'nova' && D4.every(([x, y]) => sim.tile(Math.floor(p.x) + x, Math.floor(p.y) + y) === 'G')) return false; // trygg i skåpet
      if (e.mode === 'aim' || e.mode === 'dash') along(sim, bad, [e.px, e.py, e.tx, e.ty], 1.5);
      round(bad, e.px, e.py, 2);
      return false;
    },
    plan(bot, e, bad) {
      const { sim, p } = bot, here = cell(p), box = (x, y) => sim.tile(x, y) === '.' && D4.every(([i, j]) => sim.tile(x + i, y + j) === 'G');
      if (p.role === 'ask') return e.mode === 'stuck' ? strikeAt(bot, e, 'smash', bad) : away(bot, e, bad, 3, 8);
      if (box(...here)) return bot.center(here);
      if (sim.tile(...here) === 'G') return bot.search(box, new Set())?.[1] ? bot.steer(bot.search(box, new Set())[1]) : STILL;
      return bot.slip(box, bad) || STILL;
    },
  }),

  // ---------- 5. The Masked Hedge: Mask + Toss. Han tappar bort Nova när hon har Asks ansikte. Kasta henne över honom då. ----------
  duke: foe({
    step(sim, e, dt, ph) {
      const nova = sim.players[0];
      if (nova.alive && sim.colour(nova) === 'ask') { if (e.mode !== 'stuck') opened(sim, e); return; }
      if (e.mode === 'stuck') set(e, 'chase');
      e.modeT -= dt;
      sim.prowl(e, dt, ph, nova.alive && !(nova.safe > sim.time) ? nova : null);
    },
    after(sim, e, p, a, was) {
      if (a !== 'toss') return;
      const n = sim.players[0];
      if (seg([was[0].x, was[0].y, n.x, n.y], e.px, e.py) > 1.05) return;
      if (e.mode === 'stuck') { n.mask = 0; strike(sim, e); } else refused(sim, e);
    },
    hits: (sim, e, p) => e.mode !== 'stuck' && dist(e, p) < 0.95,
    arena({ rng }) {
      const a = open(18, 13).boss(14, 6);
      a.dots(rng.pick([[[5, 3], [5, 9], [9, 6], [13, 3], [13, 9]], [[7, 2], [7, 10], [4, 6], [12, 4], [12, 8]], [[6, 4], [10, 8], [6, 9], [11, 3], [15, 9]]]));
      return finish(a, [], { kind: 'duke', range: 12, hold: 1, phases: [{ speed: 1.6 }, { speed: 1.9, dash: 7 }, { speed: 2.2, dash: 6 }] });
    },
    danger(sim, e, bad) {
      if (e.mode === 'stuck') return false;
      round(bad, e.px, e.py, 1.7);
      if (e.mode === 'aim' || e.mode === 'dash') along(sim, bad, [e.px, e.py, e.tx, e.ty], 1.5);
      return false;
    },
    plan(bot, e, bad) {
      const { sim, p, human: h } = bot, ask = sim.players[1], nova = sim.players[0], pair = hyp(p.x - h.x, p.y - h.y);
      if (e.mode === 'stun') return p.role === 'nova' && pair > 1.3 ? to(bot, (x, y) => hyp(x + 0.5 - h.x, y + 0.5 - h.y) < 1.3, bad, false) : STILL;
      const line = Math.min(Math.abs(e.px - ask.x), Math.abs(e.py - ask.y)), r = dist(e, ask);
      if (p.role === 'nova') {
        if (e.mode === 'chase' && pair < 1.4 && line < 0.7 && r > 1.2 && r < 3.6 && ready(bot, 'mask') && !(ask.cd.toss > sim.time)) { sim.action(bot.i, 'mask'); return STILL; }
        return pair > 1.2 || !h.alive ? to(bot, (x, y) => { const q = hyp(x + 0.5 - h.x, y + 0.5 - h.y); return q < 1.45 && q > 0.7; }, bad, false) : STILL;
      }
      if (e.mode === 'stuck' && nova.alive) {
        faceTo(p, e.px, e.py);
        if (ahead(e, p, 4.4, 1) && pair < 1.55 && ready(bot, 'toss')) {
          const s = sim.tossSpot(p);
          if (s && seg([nova.x, nova.y, s.x + 0.5, s.y + 0.5], e.px, e.py) < 1) { sim.action(bot.i, 'toss'); return STILL; }
        }
        return to(bot, (x, y) => { const q = off(e, x, y); return q > 1.2 && q < 3 && Math.min(Math.abs(e.px - x - 0.5), Math.abs(e.py - y - 0.5)) < 0.6 && hyp(x + 0.5 - nova.x, y + 0.5 - nova.y) < 1.5; }, bad);
      }
      // Vänta in honom på öppet golv, med fri väg bakom honom
      return to(bot, (x, y) => off(e, x, y) > 2.5 && off(e, x, y) < 8 && Math.min(Math.abs(e.px - x - 0.5), Math.abs(e.py - y - 0.5)) < 0.7 && D4.every(([i, j]) => sim.tile(x + i, y + j) !== '#'), bad);
    },
  }),

  // ---------- 7. The Overdue Wing: Recall + Dash. Bokmasken tappar bort sidan när Nova försvinner. Rusa rakt igenom. ----------
  worm: foe({
    step(sim, e, dt, ph) {
      const nova = sim.players[0], t = nova.alive && !(nova.safe > sim.time) ? nova : sim.nearest(e.px, e.py, 99);
      if (e.mode === 'stuck') { if (e.modeT > ph.open) set(e, 'chase'); return; }
      const near = t && hyp(t.x - e.x - 0.5, t.y - e.y - 0.5) < e.range;
      sim.hunt(e, ...(near ? [t.x, t.y] : hub(e)), ph.speed, dt);
      const s = e.segs[0] || [e.x + 0.5, e.y + 0.5];
      if (hyp(s[0] - e.px, s[1] - e.py) > 0.55) e.segs = [[+e.px.toFixed(2), +e.py.toFixed(2)], ...e.segs].slice(0, ph.len);
      else if (e.segs.length > ph.len) e.segs = e.segs.slice(0, ph.len);
    },
    after(sim, e, p, a, was) {
      if (a === 'recall' && e.mode === 'chase' && dist(e, was[p.i]) < 3.4 && hyp(p.x - was[p.i].x, p.y - was[p.i].y) > 3.5) opened(sim, e);
      if (a === 'dash' && seg([was[p.i].x, was[p.i].y, p.x, p.y], e.px, e.py) < 0.95) { if (e.mode === 'stuck') strike(sim, e); else refused(sim, e); }
    },
    hits: (sim, e, p) => e.mode !== 'stuck' && (dist(e, p) < 0.85 || e.segs.some(([x, y], i) => i && hyp(x - p.x, y - p.y) < 0.55)),
    arena({ rng }) {
      const a = open(18, 13).boss(13, 6);
      a.dots(rng.pick([[[5, 3], [6, 3], [5, 9], [6, 9], [11, 3], [12, 3], [11, 9], [12, 9]], [[8, 2], [8, 3], [8, 9], [8, 10], [4, 6], [12, 6]], [[6, 4], [6, 8], [10, 6], [14, 4], [14, 8]]]));
      return finish(a, [], { kind: 'worm', range: 13, hold: 1, phases: [{ speed: 1.9, len: 9, open: 5 }, { speed: 2.3, len: 6, open: 4.4 }, { speed: 2.7, len: 3, open: 3.8 }] });
    },
    danger(sim, e, bad) {
      if (e.mode === 'stuck') return false;
      round(bad, e.px, e.py, 1.9);
      for (const [x, y] of e.segs) round(bad, x, y, 1);
      return false;
    },
    plan(bot, e, bad) {
      const { sim, p } = bot, here = cell(p);
      if (p.role === 'nova') {
        if (e.mode === 'stun' || e.mode === 'stuck') return away(bot, e, bad, 4, 12);
        if (!p.mark) {
          if (ready(bot, 'recall') && off(e, ...here) > 4.5) sim.action(bot.i, 'recall');
          return away(bot, e, bad, 5, 14);
        }
        const far = hyp(p.mark[0] + 0.5 - p.x, p.mark[1] + 0.5 - p.y), clear = hyp(p.mark[0] + 0.5 - e.px, p.mark[1] + 0.5 - e.py) > 2.5 && !bad.has(key(...p.mark));
        if (far > 4 && clear && dist(e, p) < 2.9 && ready(bot, 'recall')) { sim.action(bot.i, 'recall'); return STILL; }
        return to(bot, (x, y) => hyp(p.mark[0] - x, p.mark[1] - y) > 5.5 && off(e, x, y) > 2, bad);
      }
      if (e.mode !== 'stuck') return away(bot, e, bad, 3, 7);
      const line = (x, y) => D4.find((d) => { const q = { ...p, x: x + 0.5, y: y + 0.5, dir: d }, s = ahead(e, q, 3.6, 0.6) && sim.dashSpot(q); return s && seg([q.x, q.y, s.x + 0.5, s.y + 0.5], e.px, e.py) < 0.8; }), d = line(...here);
      if (d && ready(bot, 'dash')) { if (askew(p)) return bot.center(here); p.dir = d; sim.action(bot.i, 'dash'); return STILL; }
      return to(bot, (x, y) => !!line(x, y), bad);
    },
  }),

  // ---------- 8. The Prism Rooms: Prism + Stomp. Stampa ner bokhyllorna runt henne och vänd strålen in. ----------
  librarian: foe({
    root: true, blind: true, bulk: 0.8, stun: 2.4,
    always(sim, e) { e.shut = sim.ents.some((o) => o.type === 'pillar' && o.shelf && o.up); if (e.mode === 'stun' && !e.shut) FOES.librarian.shelve(sim, e); },
    shelve(sim, e) { for (const o of sim.ents) if (o.type === 'pillar') o.up = !!o.shelf; e.openT = 0; e.fire = 0; e.shut = true; sim.ev({ t: 'stomp', x: e.px, y: e.py }); },
    signals: (e) => { const l = now(e).lamps; return e.mode === 'dead' || e.mode === 'sleep' ? [] : [l[Math.min(FOES.librarian.lit(e), l.length - 1)]]; },
    // Hur många av lagrets lampor hon redan har fått nog av
    lit: (e) => (e.lampOf === e.layer ? e.lampN || 0 : 0),
    step(sim, e, dt, ph) {
      const L = ph.lamps, done = FOES.librarian.lit(e);
      e.fire = (e.fire || 0) + dt;
      if (e.shut) {
        // Bakom hyllorna kastar hon över kanten, mot en i taget
        e.openT = 0; e.bind = Math.max(done / L.length, e.bind - dt * 0.3);
        if (e.fire > ph.every * 1.25) FOES.librarian.toss(sim, e, alive(sim), 1, 1.9);
        return;
      }
      if (!e.openT) e.fire = Math.max(0, ph.every - 0.7); // hon svarar nästan genast när hyllorna sjunker
      e.openT = (e.openT || 0) + dt;
      if (e.openT > ph.open) return FOES.librarian.shelve(sim, e);
      if (e.fire > ph.every) FOES.librarian.toss(sim, e, e.layer ? alive(sim) : alive(sim).filter((p) => p.i), ph.books, 0);
      const burning = sim.beams.some((b) => b.pts.some((q, i) => i && seg([...b.pts[i - 1], ...q], e.px, e.py) < 0.85));
      if (burning) sim.ev({ t: 'sear', x: e.px, y: e.py });
      if (bind(sim, e, burning, dt, e.hold * L.length)) return;
      e.bind = Math.max(e.bind, done / L.length);
      // När det svider släcker hon lampan, och en annan tänds: ljuset måste böjas från ett nytt håll
      if (done < L.length - 1 && e.bind >= (done + 1) / L.length) { e.lampOf = e.layer; e.lampN = done + 1; sim.ev({ t: 'chip', x: e.px, y: e.py }); }
    },
    toss(sim, e, who, books, from) {
      e.fire = 0; e.n = (e.n || 0) + 1;
      const t = who[e.n % who.length]; if (!t) return;
      const a = Math.atan2(t.y - e.py, t.x - e.px);
      for (let i = 0; i < books; i++) { const b = a + (i - (books - 1) / 2) * 0.42, c = Math.cos(b), s = Math.sin(b); shoot(sim, e, e.px + c * from, e.py + s * from, e.px + c * 9, e.py + s * 9, 4.8); }
    },
    hits: (sim, e, p) => shotHits(e, p) || (!e.shut && dist(e, p) < 1.1),
    arena({ rng }) {
      const a = open(18, 15).boss(9, 7), ents = [];
      for (let y = 6; y <= 8; y++) for (let x = 8; x <= 10; x++) if (x !== 9 || y !== 7) ents.push({ type: 'pillar', x, y, up: true, shelf: true, grp: 's' });
      for (const [x, y] of rng.pick([[[5, 5], [13, 5], [5, 9], [13, 9], [7, 11], [11, 11]], [[6, 4], [12, 4], [6, 10], [12, 10], [4, 8], [14, 8]], [[5, 4], [13, 4], [4, 9], [14, 9], [7, 12], [11, 12]]])) ents.push({ type: 'pillar', x, y, grp: 's' });
      ents.push({ type: 'emitter', x: 0, y: 2, dir: 'r', needs: ['p'] }, { type: 'emitter', x: 3, y: 0, dir: 'd', needs: ['q'] }, { type: 'emitter', x: 15, y: 14, dir: 'u', needs: ['r'] });
      return finish(a, ents, { kind: 'librarian', range: 8, hold: 1.2, outs: ['p', 'q', 'r'], phases: rng.shuffle([0, 1, 2]).map((k, i) => ({ lamps: [0, 1, 2].slice(0, i + 1).map((j) => 'pqr'[(k + j) % 3]), books: i ? 2 * i - 1 : 1, every: 2.5 - i * 0.2, open: 7 + i * 2 })) });
    },
    danger(sim, e, bad, p) { flying(sim, e, bad); if (!e.shut) round(bad, e.px, e.py, 1.9); return false; },
    // Där strålen korsar hennes rad eller kolumn ska prismat stå
    bendAt(sim, e) {
      const em = sim.ents.find((o) => o.type === 'emitter' && o.active);
      return em && ('lr'.includes(em.dir) ? [e.x, em.y] : [em.x, e.y]);
    },
    plan(bot, e, bad) {
      const { sim, p, human: h } = bot, at = FOES.librarian.bendAt(sim, e), here = cell(p);
      if (!at || e.mode === 'stun') { if (p.role === 'nova' && !p.prism) sim.action(bot.i, 'prism'); return STILL; }
      if (p.role === 'nova') {
        if (!p.prism) sim.action(bot.i, 'prism');
        faceTo(p, e.px, e.py);
        const v = to(bot, (x, y) => x === at[0] && y === at[1], bad);
        if (here[0] === at[0] && here[1] === at[1]) faceTo(p, e.px, e.py);
        return v;
      }
      const hid = (x, y) => !sim.clearLine(x + 0.5, y + 0.5, e.px, e.py) && off(e, x, y) > 2.5;
      if (e.shut) {
        if (h.alive && h.prism && hyp(h.x - at[0] - 0.5, h.y - at[1] - 0.5) < 0.4 && ready(bot, 'stomp') && off(e, ...here) < 7) { sim.action(bot.i, 'stomp'); return STILL; }
        // Vänta där hyllorna snart reser sig till skydd
        const cover = sim.ents.filter((o) => o.type === 'pillar' && !o.shelf);
        return to(bot, (x, y) => off(e, x, y) > 3 && off(e, x, y) < 7 && cover.some((o) => { const k = seg([x + 0.5, y + 0.5, e.px, e.py], o.x + 0.5, o.y + 0.5); return k < 0.3 && hyp(o.x - x, o.y - y) > 0.9; }), bad);
      }
      return to(bot, hid, bad);
    },
  }),

  // ---------- 9. The Exchange Desk: Swap + Carry. Han hoppar på Nova. Byt plats, så landar han på Asks sten. ----------
  yeti: foe({
    blind: true,
    always(sim, e, dt) {
      homing(sim, dt, 6);
      // De två ska alltid börja om på var sin sida om glaset
      const [hx] = hub(e), T = !e.spots0; if (T) e.spots0 = sim.players.map((p) => [p.sx, p.sy]);
      const [a, b] = e.spots0, ax = b[0] - a[0], ay = b[1] - a[1], side = (x, y) => Math.sign((x - (a[0] + b[0]) / 2) * ax + (y - (a[1] + b[1]) / 2) * ay);
      for (const p of sim.players) if (!p.alive) { const m = sim.mate(p), s = m.alive ? -side(m.x, m.y) : p.i ? 1 : -1; [p.sx, p.sy] = s > 0 ? b : a; }
    },
    step(sim, e, dt, ph) {
      const nova = sim.players[0], up = nova.alive && !(nova.safe > sim.time);
      if (e.mode === 'chase') {
        fly(e, ...hub(e), 5, dt);
        if (e.modeT > ph.every && up) { set(e, 'aim'); e.shut = false; e.tx = nova.x; e.ty = nova.y; sim.ev({ t: 'bossAim', x: e.px, y: e.py }); }
      } else if (e.mode === 'aim') {
        // Skuggan följer Nova, och låser sig strax innan han landar
        const lock = ph.air - 0.65;
        if (e.modeT < lock && nova.alive) { e.tx = nova.x; e.ty = nova.y; }
        if (e.modeT >= lock && !e.shut) { e.shut = true; sim.ev({ t: 'lock', x: e.tx, y: e.ty }); }
        e.px += (e.tx - e.px) * Math.min(1, dt * 5); e.py += (e.ty - e.py) * Math.min(1, dt * 5);
        if (e.modeT < ph.air) return;
        e.px = e.tx; e.py = e.ty; e.shut = false;
        sim.ev({ t: 'slam', x: e.px, y: e.py });
        const ask = sim.players[1], b = ask.alive && dist(e, ask) < 1.3 && sim.held(ask);
        if (b) { ask.carry = 0; b.idle = 0; ask.safe = sim.time + 1; sim.ev({ t: 'shatter', x: ask.x, y: ask.y }); strike(sim, e); return; }
        set(e, 'dash');
      } else if (e.mode === 'dash') { if (e.modeT > 0.12) set(e, 'rest'); }
      else if (e.mode === 'rest' && e.modeT > 1.3) set(e, 'chase');
    },
    hits: (sim, e, p) => (e.mode === 'dash' && dist(e, p) < 1.3) || ((e.mode === 'rest' || e.mode === 'chase') && dist(e, p) < 0.9),
    arena({ rng }) {
      const a = open(18, 11).boss(9, 5).fill(9, 1, 9, 9, 'G');
      a.at.K = [[17, 6]];
      a.dots(rng.pick([[[5, 3], [13, 7]], [[5, 7], [13, 3]], [[4, 5], [14, 5]]]));
      return finish(a, [[2, 2], [2, 8], [16, 2], [16, 8]].map(stone), { kind: 'yeti', range: 11, hold: 1, phases: [{ every: 2.2, air: 2.2 }, { every: 1.7, air: 2 }, { every: 1.3, air: 1.8 }] });
    },
    danger(sim, e, bad, p) {
      if (e.mode === 'aim') { if (e.shut && !p.carry && !(p.role === 'nova' && sim.players[1].carry && !(p.cd.swap > sim.time))) round(bad, e.tx, e.ty, 2); return false; }
      round(bad, e.px, e.py, 1.8);
      return false;
    },
    plan(bot, e, bad) {
      const { sim, p, human: h } = bot, here = cell(p);
      if (p.role === 'nova') {
        if (e.mode === 'aim' && e.shut) {
          if (h.carry && h.alive && ready(bot, 'swap') && sim.threadLine()) { sim.action(bot.i, 'swap'); return STILL; }
          return to(bot, (x, y) => hyp(x + 0.5 - e.tx, y + 0.5 - e.ty) > 2, bad);
        }
        return to(bot, (x, y) => hyp(x + 0.5 - h.x, y + 0.5 - h.y) < 10.5 && sim.clearLine(x + 0.5, y + 0.5, h.x, h.y) && off({ px: e.x + 0.5, py: e.y + 0.5 }, x, y) > 2.5, bad);
      }
      if (p.carry && e.mode === 'aim' && hyp(e.tx - p.x, e.ty - p.y) < 1.2) return STILL; // bytt plats: låt honom landa
      if (p.carry) return to(bot, (x, y) => hyp(x + 0.5 - h.x, y + 0.5 - h.y) < 10.5 && sim.clearLine(x + 0.5, y + 0.5, h.x, h.y), bad);
      const stones = sim.ents.filter((b) => b.type === 'block' && !b.removed), by = (x, y) => stones.find((b) => Math.abs(b.x - x) + Math.abs(b.y - y) === 1), b = by(...here);
      if (b && ready(bot, 'carry')) { p.dir = [b.x - here[0], b.y - here[1]]; sim.action(bot.i, 'carry'); return STILL; }
      return to(bot, (x, y) => !!by(x, y), bad);
    },
  }),

  // ---------- 10. The Candle Index: Spark + Reel. Nova är betet. Dra in henne när fisken nappar, och tänd dess lykta. ----------
  angler: foe({
    step(sim, e, dt, ph) {
      const nova = sim.players[0], on = nova.alive && sim.tile(...cell(nova)) === '%';
      if (e.mode === 'chase') {
        const a = sim.time * 0.7, [hx, hy] = hub(e);
        fly(e, hx + Math.cos(a) * 1.2, hy + Math.sin(a) * 0.8, 4, dt);
        e.fire = (e.fire || 0) + dt;
        if (on && !(nova.safe > sim.time)) { set(e, 'aim'); e.jumps = nova.jumps; sim.ev({ t: 'bossAim', x: e.px, y: e.py }); }
        else if (e.fire > ph.every) { const who = alive(sim); e.fire = 0; e.n = (e.n || 0) + 1; if (who.length) { const p = who[e.n % who.length]; shoot(sim, e, e.px, e.py, p.x, p.y, 4); } }
      } else if (e.mode === 'aim') {
        if (!on) {
          // Gick hon därifrån själv dyker fisken ner igen. Rycktes hon bort hugger den i luften och strandar.
          if (nova.alive && nova.jumps !== e.jumps) { e.px = e.tx; e.py = e.ty; opened(sim, e); } else set(e, 'chase');
          return;
        }
        e.tx = Math.floor(nova.x) + 0.5; e.ty = Math.floor(nova.y) + 0.5;
        const [hx, hy] = hub(e), d = hyp(hx - e.tx, hy - e.ty) || 1;
        fly(e, e.tx + ((hx - e.tx) / d) * 1.4, e.ty + ((hy - e.ty) / d) * 1.4, 6, dt);
        if (e.modeT > ph.bite) { set(e, 'dash'); sim.ev({ t: 'slam', x: e.tx, y: e.ty }); }
      } else if (e.mode === 'dash') { fly(e, e.tx, e.ty, 14, dt); if (e.modeT > 0.4) set(e, 'chase'); }
      else if (e.mode === 'stuck' && e.modeT > ph.open) set(e, 'chase');
    },
    after(sim, e, p, a, was, info) {
      if (a !== 'spark' || !info.pts.some((q, i) => i && seg([...info.pts[i - 1], ...q], e.px, e.py) < 0.95)) return;
      if (e.mode === 'stuck') strike(sim, e); else refused(sim, e);
    },
    hits: (sim, e, p) => (e.mode === 'dash' && hyp(p.x - e.tx, p.y - e.ty) < 1.3) || shotHits(e, p),
    arena({ rng }) {
      const a = open(18, 15).fill(5, 3, 13, 11, '_').boss(9, 7);
      a.fill(5, 7, 6, 7, '%').fill(12, 7, 13, 7, '%').fill(9, 3, 9, 4, '%').fill(9, 10, 9, 11, '%');
      a.dots(rng.pick([[[3, 3], [15, 11]], [[3, 11], [15, 3]], [[2, 2], [16, 2], [2, 12], [16, 12]]]));
      return finish(a, [], { kind: 'angler', range: 9, hold: 1, phases: [{ every: 3, bite: 2.2, open: 6 }, { every: 2.4, bite: 1.9, open: 5.2 }, { every: 1.9, bite: 1.6, open: 4.5 }] });
    },
    danger(sim, e, bad, p) { flying(sim, e, bad); if (p.role === 'ask' && (e.mode === 'aim' || e.mode === 'dash')) round(bad, e.tx, e.ty, 1.9); return false; },
    plan(bot, e, bad) {
      const { sim, p, human: h } = bot, here = cell(p), at = { px: e.x + 0.5, py: e.y + 0.5 };
      if (p.role === 'nova') {
        if (e.mode === 'stuck') {
          const ok = (x, y) => sim.tile(x, y) !== '%' && (Math.floor(e.px) === x || Math.floor(e.py) === y) && off(e, x, y) > 1 && sim.clearLine(x + 0.5, y + 0.5, e.px, e.py);
          if (ok(...here) && ready(bot, 'spark')) { faceTo(p, e.px, e.py); sim.action(bot.i, 'spark'); return STILL; }
          return to(bot, ok, bad);
        }
        // Ut på bryggan först när Ask står redo i samma linje, inne på land
        const pier = (x, y) => sim.tile(x, y) === '%' && off(at, x, y) < 3.6, mine = (x, y) => pier(x, y) && ((x === e.x && Math.abs(h.x - x - 0.5) < 0.6) || (y === e.y && Math.abs(h.y - y - 0.5) < 0.6)) && hyp(h.x - x - 0.5, h.y - y - 0.5) < 5;
        if (e.mode === 'aim' && sim.tile(...here) === '%') return to(bot, pier, bad);
        if (e.mode === 'chase' && h.alive && !(h.cd.reel > sim.time)) { const path = bot.search(mine, bad); if (path) return path.length > 1 ? bot.steer(path[1]) : bot.center(here); }
        return to(bot, (x, y) => '.'.includes(sim.tile(x, y)) && off(at, x, y) > 4.5, bad);
      }
      if (e.mode === 'aim' && e.modeT > 0.5 && ready(bot, 'reel') && sim.reelSpot(p)) { sim.action(bot.i, 'reel'); return STILL; }
      return to(bot, (x, y) => sim.tile(x, y) === '.' && (x === e.x || y === e.y) && off(at, x, y) > 5.5 && off(at, x, y) < 7.6, bad);
    },
  }),

  // ---------- 12. The Brass Theatre: Echo + Shield. Tre platser och bara två av er: ekot, Nova, och Ask mitt i strålen. ----------
  maestro: foe({
    root: true,
    step(sim, e, dt, ph) {
      const nova = sim.players[0], ask = sim.players[1], t = nova.alive && !(nova.safe > sim.time) ? nova : sim.nearest(e.px, e.py, 99);
      if (t) e.ang = turnTo(e.ang, Math.atan2(t.y - e.py, t.x - e.px), ph.turn * dt);
      const vx = Math.cos(e.ang), vy = Math.sin(e.ang);
      let r = 0.8, held = false;
      for (; r < 30 && !wall(sim, e.px + vx * r, e.py + vy * r); r += 0.12) if (ask.alive && ask.shield && hyp(ask.x - e.px - vx * r, ask.y - e.py - vy * r) < 0.5) { held = true; break; }
      e.tx = e.px + vx * r; e.ty = e.py + vy * r; e.one = held;
      e.shut = !ph.shield.every((n) => sim.signals[n]);
      if (held) sim.ev({ t: 'sear', x: e.tx, y: e.ty });
      bind(sim, e, held && !e.shut && dist(e, ask) < 2.7, dt);
    },
    hits: (sim, e, p) => dist(e, p) < 0.95 || (!p.shield && seg([e.px, e.py, e.tx, e.ty], p.x, p.y) < 0.4),
    arena({ rng }) {
      const a = open(18, 15).boss(9, 7), out = rng.shuffle(['a', 'b', 'c', 'd']);
      a.dots(rng.pick([[[5, 4], [13, 10]], [[13, 4], [5, 10]], [[6, 11], [12, 3]], []]), 'G');
      const plates = [[3, 2], [15, 2], [3, 12], [15, 12]].map(([x, y], i) => ({ type: 'plate', x, y, out: 'abcd'[i] }));
      return finish(a, plates, { kind: 'maestro', range: 9, hold: 1.1, ang: Math.PI, phases: [{ turn: 0.6, shield: [out[0], out[1]] }, { turn: 0.75, shield: [out[2], out[3]] }, { turn: 0.9, shield: [out[1], out[2]] }] });
    },
    danger(sim, e, bad, p) {
      round(bad, e.px, e.py, p.role === 'ask' ? 1.2 : 1.8);
      if (p.role !== 'ask') along(sim, bad, [e.px, e.py, e.tx, e.ty], 0.95);
      return false;
    },
    plan(bot, e, bad) {
      const { sim, p, human: h } = bot, here = cell(p);
      if (p.role === 'ask') {
        // Gå tätt intill, mitt i strålen, och följ med när den vrider sig
        if (!p.shield) sim.action(bot.i, 'shield');
        const r = 1.75, x = e.px + Math.cos(e.ang) * r, y = e.py + Math.sin(e.ang) * r;
        if (dist(e, p) > 2.6) return to(bot, (i, j) => hyp(i + 0.5 - x, j + 0.5 - y) < 0.8, bad);
        // Runt bossen, aldrig igenom
        const a = turnTo(Math.atan2(p.y - e.py, p.x - e.px), e.ang, 0.35);
        return bot.toward(e.px + Math.cos(a) * r, e.py + Math.sin(a) * r, 0.05);
      }
      const plates = now(e).shield.map((o) => sim.ents.find((q) => q.type === 'plate' && q.out === o)), echo = sim.echoes[0], safe = e.one && h.alive;
      const held = echo && plates.find((q) => q.x === echo.x && q.y === echo.y), goal = held ? plates.find((q) => q !== held) : plates.map((q) => [q, hyp(q.x - p.x, q.y - p.y)]).sort((a, b) => a[1] - b[1])[0][0];
      const on = here[0] === goal.x && here[1] === goal.y;
      if (on && !held && safe && ready(bot, 'echo')) { sim.action(bot.i, 'echo'); return STILL; }
      return to(bot, (x, y) => x === goal.x && y === goal.y, bad);
    },
  }),

  // ---------- 13. The Loose Springs: Phase + Toss. Fyra glaslådor på var sin ö: Ask kastar Nova över, och hon går in genom glaset. ----------
  jack: foe({
    root: true, blind: true, stun: 1.6,
    always(sim, e, dt) {
      // Kvar på en ö där inget finns att hämta: en springfjäder skickar henne hem igen
      const nova = sim.players[0], at = e.spots.findIndex(([x, y]) => hyp(nova.x - x - 0.5, nova.y - y - 0.5) < 2.7);
      e.lone = nova.alive && at >= 0 && (at !== now(e).at || e.mode !== 'stuck') ? (e.lone || 0) + dt : 0;
      if (e.lone > 0.9) { e.lone = 0; throwOut(sim, nova); }
    },
    step(sim, e, dt, ph) {
      const [sx, sy] = e.spots[ph.at];
      e.px = sx + 0.5; e.py = sy + 0.5;
      if (e.mode === 'chase' && e.modeT > ph.wait) { set(e, 'aim'); sim.ev({ t: 'bossAim', x: e.px, y: e.py }); }
      else if (e.mode === 'aim' && e.modeT > 0.9) {
        set(e, 'dash');
        sim.ev({ t: 'slam', x: e.px, y: e.py });
        const a = sim.time * 1.7;
        for (let i = 0; i < ph.balls; i++) { const q = a + (i * TAU) / ph.balls; shoot(sim, e, e.px, e.py, e.px + Math.cos(q), e.py + Math.sin(q), 3.4, 3.2); }
      } else if (e.mode === 'dash' && e.modeT > 0.5) opened(sim, e);
      else if (e.mode === 'stuck') {
        const nova = sim.players[0];
        if (nova.alive && dist(e, nova) < 1.1) { strike(sim, e); if (e.mode !== 'dead') throwOut(sim, nova); return; }
        if (e.modeT > ph.open) set(e, 'chase');
      }
    },
    hits: (sim, e, p) => (e.mode === 'dash' && dist(e, p) < 1.7) || shotHits(e, p),
    arena({ rng }) {
      const a = open(16, 15);
      a.g = a.g.map((r) => [...r, '#', '#']);
      const spots = [];
      for (const y of [3, 11]) {
        // [lådans mitt, kanten Nova landar på, kajen, åt vilket håll kastet går]
        a.fill(1, y - 2, 7, y + 2, '_').fill(1, y - 1, 3, y + 1, 'G').fill(4, y - 1, 4, y + 1, '.').dots([[2, y]], '.');
        a.fill(13, y - 2, 15, y + 2, '_').fill(16, y - 1, 16, y + 1, '.').fill(17, y - 1, 19, y + 1, 'G').dots([[18, y]], '.');
        spots.push([2, y], [18, y]);
      }
      const order = rng.shuffle([0, 1, 2, 3]);
      a.boss(...spots[order[0]]);
      return finish(a, [], { kind: 'jack', range: 16, hold: 1, spots, phases: order.map((at, i) => ({ at, wait: 1.5 - i * 0.15, balls: 4 + i, open: 4.4 - i * 0.2 })) });
    },
    danger(sim, e, bad) { flying(sim, e, bad); if (e.mode !== 'stuck') round(bad, e.px, e.py, 2.1); return false; },
    plan(bot, e, bad) {
      const { sim, p, human: h } = bot, [sx, sy] = e.spots[now(e).at], here = cell(p), left = now(e).open - e.modeT;
      if (e.mode === 'stun') return STILL;
      // Kajen: rutan varifrån ett kast landar på öns kant, två steg från lådans mitt
      const dock = (x, y) => D4.find(([i, j]) => sim.tile(x, y) === '.' && x + i * 6 === sx && y + j * 6 === sy && sim.tile(x + i, y + j) === '_');
      if (p.role === 'nova') {
        if (dist(e, p) < 2.7) return bot.slip((x, y) => x === sx && y === sy, bad) || STILL;
        return h.alive && hyp(h.x - p.x, h.y - p.y) < 1.3 ? STILL : to(bot, (x, y) => hyp(x + 0.5 - h.x, y + 0.5 - h.y) < 1.3, bad, false);
      }
      const d = dock(...here);
      if (d && e.mode === 'stuck' && left > 1.2 && h.alive && !(h.cd.phase > sim.time + 0.4) && hyp(h.x - p.x, h.y - p.y) < 1.55 && ready(bot, 'toss')) { p.dir = d; sim.action(bot.i, 'toss'); return STILL; }
      return to(bot, (x, y) => !!dock(x, y), bad);
    },
  }),

  // ---------- 14. The False Faces: Mask + Smash. Domaren böjer sig bara när båda bär samma färg som hans ansikte. ----------
  judge: foe({
    step(sim, e, dt, ph) {
      e.faceT = (e.faceT || 0) + dt;
      if (e.faceT > (e.face ? ph.teal : ph.amber)) { e.faceT = 0; e.face = 1 - e.face; sim.ev({ t: 'face', x: e.px, y: e.py, f: e.face }); }
      const col = e.face ? 'ask' : 'nova', up = sim.players.filter((p) => p.alive), odd = up.filter((p) => sim.colour(p) !== col && !(p.safe > sim.time));
      if (up.length === 2 && up.every((p) => sim.colour(p) === col)) { if (e.mode !== 'stuck') opened(sim, e); return; }
      if (e.mode === 'stuck') set(e, 'chase');
      const t = odd.sort((a, b) => dist(e, a) - dist(e, b))[0];
      sim.hunt(e, ...(t ? [t.x, t.y] : hub(e)), ph.speed, dt);
    },
    takes: (sim, e, p, a) => a === 'smash' && e.mode === 'stuck' && inFront(e, p, 1.75),
    power(sim, e) { sim.ev({ t: 'shatter', x: e.px, y: e.py }); strike(sim, e); e.face = 0; e.faceT = 0; },
    hits: (sim, e, p) => e.mode !== 'stuck' && dist(e, p) < 0.95,
    arena({ rng }) {
      const a = open(18, 13).boss(14, 6);
      a.dots(rng.pick([[[6, 3], [6, 9], [11, 3], [11, 9]], [[5, 6], [9, 3], [9, 9], [13, 3], [13, 9]], [[7, 4], [7, 8], [12, 6]]]));
      return finish(a, [], { kind: 'judge', range: 13, hold: 1, phases: [{ speed: 1.7, amber: 4, teal: 7 }, { speed: 2, amber: 4, teal: 6.5 }, { speed: 2.3, amber: 4.5, teal: 6 }] });
    },
    danger(sim, e, bad, p) {
      if (e.mode === 'stuck') return false;
      const mine = sim.colour(p) === (e.face ? 'ask' : 'nova') && (e.face ? 7 : 4) - (e.faceT || 0) > 1;
      round(bad, e.px, e.py, mine ? 1.4 : 2.1);
      return false;
    },
    plan(bot, e, bad) {
      const { sim, p, human: h } = bot, ph = now(e), left = (e.face ? ph.teal : ph.amber) - (e.faceT || 0);
      if (p.role === 'nova') {
        if (e.face && left > 1.6 && e.mode === 'chase' && dist(e, h) < 2.6 && h.alive && ready(bot, 'mask')) sim.action(bot.i, 'mask');
        return away(bot, e, bad, 3, 9);
      }
      if (e.mode === 'stuck') return strikeAt(bot, e, 'smash', bad);
      return e.face && left > 1.2 ? away(bot, e, bad, 1.45, 2.4) : away(bot, e, bad, 3.5, 9);
    },
  }),

  // ---------- 15. The Quick Hands: Swap + Dash. Fäktaren vänder alltid klingan mot Ask. Byt plats, och rusa bakifrån. ----------
  fencer: foe({
    step(sim, e, dt, ph) {
      const ask = sim.players[1], t = ask.alive && !(ask.safe > sim.time) ? ask : sim.nearest(e.px, e.py, 99);
      if (e.yank > sim.time) { e.modeT = Math.min(e.modeT, 2); return; } // förvirrad: den han vaktade är borta
      if (t && e.mode !== 'dash') e.ang = turnTo(e.ang, Math.atan2(t.y - e.py, t.x - e.px), 3.4 * dt);
      e.modeT -= dt;
      sim.prowl(e, dt, { ...ph, speed: t && dist(e, t) < 2 ? 0.6 : ph.speed }, t);
    },
    after(sim, e, p, a, was) {
      if (a === 'swap') { e.yank = sim.time + 1.7; if (e.mode === 'aim') set(e, 'chase'); sim.ev({ t: 'foeOpen', x: e.px, y: e.py }); return; }
      const q = was[p.i];
      if (a !== 'dash' || seg([q.x, q.y, p.x, p.y], e.px, e.py) > 0.95) return;
      const d = dist(e, q) || 1, front = ((q.x - e.px) * Math.cos(e.ang) + (q.y - e.py) * Math.sin(e.ang)) / d;
      if (front < -0.35 && e.yank > sim.time) { e.yank = 0; strike(sim, e); } else refused(sim, e);
    },
    hits: (sim, e, p) => dist(e, p) < (e.yank > sim.time ? 0.6 : 0.95),
    arena({ rng }) {
      const a = open(18, 13).boss(13, 6);
      a.dots(rng.pick([[[5, 3], [5, 9], [14, 3], [14, 9]], [[9, 2], [9, 10], [4, 6]], [[6, 3], [12, 9], [6, 9], [12, 3]]]));
      return finish(a, [], { kind: 'fencer', range: 12, hold: 1, ang: Math.PI, phases: [{ speed: 1.4, dash: 6 }, { speed: 1.7, dash: 5 }, { speed: 2, dash: 4.2 }] });
    },
    danger(sim, e, bad) {
      const calm = e.yank > sim.time;
      round(bad, e.px, e.py, calm ? 1 : 1.8);
      if (!calm && (e.mode === 'aim' || e.mode === 'dash')) along(sim, bad, [e.px, e.py, e.tx, e.ty], 1.5);
      return false;
    },
    plan(bot, e, bad) {
      const { sim, p, human: h } = bot, here = cell(p), fx = Math.cos(e.ang), fy = Math.sin(e.ang);
      const behind = (x, y) => ((x - e.px) * fx + (y - e.py) * fy) / (hyp(x - e.px, y - e.py) || 1);
      // En ruta som en rusning kan börja från, rakt igenom honom
      const lane = (x, y) => D4.find((d) => { const q = { ...sim.players[1], x: x + 0.5, y: y + 0.5, dir: d }, s = ahead(e, q, 3.4, 0.7) && sim.dashSpot(q); return s && seg([q.x, q.y, s.x + 0.5, s.y + 0.5], e.px, e.py) < 0.8; });
      if (e.mode === 'stun') return STILL;
      if (p.role === 'nova') {
        const ok = (x, y) => off(e, x, y) > 1.8 && behind(x + 0.5, y + 0.5) < -0.55 && !!lane(x, y);
        if (ok(...here) && e.mode === 'chase' && !(e.yank > sim.time) && h.alive && ready(bot, 'swap') && !(h.cd.dash > sim.time + 0.3) && sim.threadLine()) { sim.action(bot.i, 'swap'); return STILL; }
        return to(bot, e.yank > sim.time ? (x, y) => off(e, x, y) > 3 : ok, bad);
      }
      if (e.yank > sim.time) {
        const d = behind(p.x, p.y) < -0.4 && lane(...here);
        if (d && ready(bot, 'dash')) { if (askew(p)) return bot.center(here); p.dir = d; sim.action(bot.i, 'dash'); return STILL; }
        return to(bot, (x, y) => behind(x + 0.5, y + 0.5) < -0.45 && !!lane(x, y), bad);
      }
      return to(bot, (x, y) => off(e, x, y) > 2.6 && off(e, x, y) < 5.5 && sim.clearLine(x + 0.5, y + 0.5, h.x, h.y), bad);
    },
  }),

  // ---------- 17. The Rose Window: Prism + Shield. Vänd rosens eget ljus mot den färgade rutan. Ask skyddar Novas rygg. ----------
  rose: foe({
    root: true, blind: true, stun: 2,
    rays: (sim, e) => (e.mode === 'chase' ? [{ x: Math.floor(e.px), y: Math.floor(e.py), dir: e.dir }] : []),
    step(sim, e, dt, ph) {
      const nova = sim.players[0], held = nova.alive && nova.prism && sim.beams.some((b) => b.cells.some(([x, y]) => x === Math.floor(nova.x) && y === Math.floor(nova.y)));
      e.s = e.s === undefined ? 0.5 : e.s; e.sd = e.sd || 1;
      // Rosen vandrar längs muren, men står still så länge någon håller i ljuset
      if (!held) {
        const l = hyp(e.to[0] - e.x, e.to[1] - e.y);
        e.s += (e.sd * ph.speed * dt) / l;
        if (e.s >= 1) { e.s = 1; e.sd = -1; } else if (e.s <= 0) { e.s = 0; e.sd = 1; }
      }
      e.px = e.x + (e.to[0] - e.x) * e.s + 0.5; e.py = e.y + (e.to[1] - e.y) * e.s + 0.5;
      const pane = sim.ents.find((o) => o.type === 'receiver' && o.hitT > 0);
      e.bind = pane && ph.shield.includes(pane.out) ? Math.min(0.99, pane.hitT / pane.charge) : 0;
      if (pane && pane.active && ph.shield.includes(pane.out)) { for (const o of sim.ents) if (o.type === 'receiver') { o.active = false; o.hitT = 0; } strike(sim, e); return; }
      // En skärva som når fram släcker rutan, så någon måste ta emot dem
      if (held && e.shots.some(([x, y]) => hyp(x - nova.x, y - nova.y) < 0.8)) { for (const o of sim.ents) if (o.type === 'receiver') o.hitT = 0; }
      // Glasskärvor i ryggen på Nova, så länge hon står och siktar
      e.fire = held && pane ? (e.fire || 0) + dt : Math.max(Math.min(0, e.fire || 0), (e.fire || 0) - dt);
      if (e.fire > ph.every) {
        const [i, j] = FOES.rose.flank(sim, e, nova);
        e.n = (e.n || 0) + 1;
        e.fire = e.layer && e.n % 3 === 0 ? -0.6 : 0; // en paus när hon byter sida, så att Ask hinner flytta sig
        const shutAt = (x, y) => wall(sim, x, y) || !!sim.solidAt(Math.floor(x), Math.floor(y)); // aldrig inne i en ruta på väggen
        let r = 1;
        while (r < 4 && !shutAt(nova.x + i * (r + 1), nova.y + j * (r + 1))) r++;
        shoot(sim, e, nova.x + i * r, nova.y + j * r, nova.x, nova.y, Math.min(5, r * 1.8));
      }
    },
    // Varifrån nästa skärva kommer: första lagret alltid i ryggen, sedan byter hon sida efter tre skärvor
    flank(sim, e, nova) {
      const [i, j] = nova.dir, D = { l: [-1, 0], r: [1, 0], u: [0, -1], d: [0, 1] }[e.dir]; // aldrig från ljusets håll: där skulle skölden skugga strålen
      const S = [[-i, -j], [j, -i], [-i, -j], [-j, i]].filter(([x, y]) => !(x === -D[0] && y === -D[1]) && [1, 2].every((r) => !wall(sim, nova.x + x * r, nova.y + y * r)));
      return e.layer && S.length ? S[Math.floor((e.n || 0) / 3) % S.length] : [-i, -j];
    },
    hits: (sim, e, p) => shotHits(e, p) || dist(e, p) < 0.95,
    arena({ rng }) {
      const a = open(16, 13).boss(4, 1), rows = rng.pick([[3, 9], [4, 9], [3, 8], [4, 8]]), out = rng.shuffle(['a', 'b', 'c', 'd']), ents = [];
      rows.forEach((y, i) => ents.push({ type: 'receiver', x: 1, y, out: 'ac'[i], charge: 2.8 }, { type: 'receiver', x: 15, y, out: 'bd'[i], charge: 2.8 }));
      return finish(a, ents, { kind: 'rose', range: 13, hold: 1, dir: 'd', to: [13, 1], phases: out.map((o, i) => ({ shield: [o], speed: 0.8 + i * 0.25, every: 1 - i * 0.08 })) });
    },
    danger(sim, e, bad, p) {
      // Skölden tar emot skärvorna, så Ask och den som står i lä bakom Ask behöver inte väja
      const m = sim.mate(p);
      if (!p.shield && !(m.alive && m.shield && hyp(m.x - p.x, m.y - p.y) < 1.5)) flying(sim, e, bad);
      round(bad, e.px, e.py, 1.6);
      return false;
    },
    plan(bot, e, bad) {
      const { sim, p, human: h } = bot, here = cell(p), pane = sim.ents.find((o) => o.type === 'receiver' && now(e).shield.includes(o.out)), nova = p.role === 'nova';
      if (nova ? !p.prism : !p.shield) sim.action(bot.i, nova ? 'prism' : 'shield');
      const down = e.dir === 'd' || e.dir === 'u', at = down ? [Math.floor(e.px), pane.y] : [pane.x, Math.floor(e.py)];
      const v = down ? [Math.sign(pane.x - at[0]), 0] : [0, Math.sign(pane.y - at[1])];
      if (nova) {
        // Ask först på plats, annars träffar skärvorna
        const ok = h.alive && hyp(h.x - at[0] - 0.5 + v[0], h.y - at[1] - 0.5 + v[1]) < 2.4;
        if (here[0] === at[0] && here[1] === at[1]) { p.dir = ok || !p.dir ? v : [-v[0], -v[1]]; if (hyp(at[0] + 0.5 - p.x, at[1] + 0.5 - p.y) < 0.35) return STILL; }
        return to(bot, (x, y) => x === at[0] && y === at[1], new Set([...bad].filter((k) => k !== key(...at))));
      }
      const f = h.alive && here && Math.floor(h.x) === at[0] && Math.floor(h.y) === at[1] ? FOES.rose.flank(sim, e, h) : [-v[0], -v[1]], back = [at[0] + f[0], at[1] + f[1]];
      if (h.alive && Math.floor(h.x) === at[0] && Math.floor(h.y) === at[1]) return to(bot, (x, y) => x === back[0] && y === back[1], new Set());
      return to(bot, (x, y) => hyp(x - at[0], y - at[1]) < 1.6 && !(x === at[0] && y === at[1]), bad);
    },
  }),

  // ---------- 18. The Long Way Back: Recall + Reel. Relikskrinet sväljer Nova. Låset har två hakar: en för Recall och en för Reel, i den ordning skylten visar. ----------
  mimic: foe({
    way: (e) => (e.one ? now(e).then : now(e).way),
    step(sim, e, dt, ph) {
      const nova = sim.players[0], t = sim.nearest(e.px, e.py, 99);
      if (e.mode === 'chase') {
        if (t) sim.hunt(e, t.x, t.y, ph.speed, dt); else sim.hunt(e, ...hub(e), 2, dt);
        if (e.modeT > ph.every) { set(e, 'aim'); e.fire = 0; sim.ev({ t: 'bossAim', x: e.px, y: e.py }); }
      } else if (e.mode === 'aim') {
        FOES.mimic.spit(sim, e, dt, ph);
        if (nova.alive && dist(e, nova) < 1.05) {
          e.gulp = 1; e.one = false; set(e, 'gulp');
          sim.jump(nova, e.px, e.py);
          sim.ev({ t: 'gulp', x: e.px, y: e.py });
        } else if (e.modeT > ph.open) set(e, 'chase');
      } else if (e.mode === 'gulp') {
        FOES.mimic.spit(sim, e, dt, ph);
        if (!nova.alive) { e.gulp = 0; e.one = false; set(e, 'chase'); } else if (e.modeT > ph.chew) { e.gulp = 0; e.one = false; set(e, 'chase'); sim.kill(nova, 'boss'); }
      }
    },
    // Med öppen lucka spottar skrinet mynt efter Ask
    spit(sim, e, dt, ph) {
      const ask = sim.players[1];
      e.fire = (e.fire || 0) + dt;
      if (e.fire > ph.coins && ask.alive) { e.fire = 0; shoot(sim, e, e.px, e.py, ask.x, ask.y, 5); }
    },
    after(sim, e, p, a) {
      const nova = sim.players[0];
      if (!e.gulp || (a !== 'recall' && a !== 'reel') || dist(e, nova) < 1.2) return;
      const right = FOES.mimic.way(e) === a;
      if (right && !e.one) { // första haken släpper, men tungan drar henne tillbaka in
        e.one = true; e.modeT = 0;
        sim.jump(nova, e.px, e.py);
        sim.ev({ t: 'chime', n: 1, x: e.px, y: e.py });
        return;
      }
      e.gulp = 0; e.one = false; nova.safe = sim.time + 1;
      if (right) strike(sim, e); else { refused(sim, e); set(e, 'chase'); }
    },
    hits: (sim, e, p) => (p.role === 'ask' && shotHits(e, p)) || ((e.mode === 'chase' || (p.role === 'ask' && e.mode === 'aim')) && dist(e, p) < 0.95),
    arena({ rng }) {
      const a = open(18, 13).boss(12, 6), first = rng.pick(['recall', 'reel']), other = first === 'reel' ? 'recall' : 'reel';
      a.dots(rng.pick([[[5, 4], [5, 8], [13, 4], [13, 8]], [[8, 3], [8, 9], [15, 6]], [[6, 3], [10, 10], [14, 3], [4, 9]]]));
      return finish(a, [], { kind: 'mimic', range: 12, hold: 1, phases: [first, other, first, other, first].map((way, i) => ({ way, then: way === 'reel' ? 'recall' : 'reel', speed: 1.5 + i * 0.25, every: 3 - i * 0.15, open: 4.5 - i * 0.2, chew: MIMIC_T - i * 0.25, coins: 1.5 - i * 0.15 })) });
    },
    danger(sim, e, bad, p) {
      if (p.role === 'ask') flying(sim, e, bad);
      if (e.mode === 'gulp') return false;
      if (e.mode === 'aim' && p.role === 'nova') return false;
      round(bad, e.px, e.py, 1.9);
      return false;
    },
    plan(bot, e, bad) {
      const { sim, p, human: h } = bot, here = cell(p), way = FOES.mimic.way(e);
      if (e.mode === 'stun') return STILL;
      if (p.role === 'nova') {
        if (e.mode === 'gulp') { if (way === 'recall' && e.modeT > 0.4 && p.mark && ready(bot, 'recall')) sim.action(bot.i, 'recall'); return STILL; }
        const far = p.mark && hyp(p.mark[0] + 0.5 - e.px, p.mark[1] + 0.5 - e.py) > 2;
        if (!p.mark && ready(bot, 'recall') && off(e, ...here) > 3) { sim.action(bot.i, 'recall'); return STILL; }
        if (e.mode === 'aim' && e.modeT < now(e).open - 0.8 && far && h.alive && !(h.cd.reel > sim.time) && sim.clearLine(e.px, e.py, h.x, h.y) && hyp(e.px - h.x, e.py - h.y) < 10) return bot.toward(e.px, e.py, 0);
        return away(bot, e, bad, 2.6, 6);
      }
      if (e.mode === 'gulp' && way === 'reel' && e.modeT > 0.4 && ready(bot, 'reel') && sim.reelSpot(p)) { sim.action(bot.i, 'reel'); return STILL; }
      return to(bot, (x, y) => off(e, x, y) > 3 && off(e, x, y) < 8 && sim.clearLine(x + 0.5, y + 0.5, e.px, e.py), bad);
    },
  }),

  // ---------- 19. The Hidden Choir: Link + Magnet. Blind och lyssnande: ring en klocka, och slit av järnplåten när hen sjunger. ----------
  cantor: foe({
    step(sim, e, dt, ph) {
      for (const t of sim.ents) {
        if (t.type !== 'terminal') continue;
        if (!t.on) { t.onT = 0; continue; }
        if (!t.onT) { if (t.id !== e.last && e.mode !== 'stuck') { e.last = t.id; e.heard = [t.x + 0.5, t.y + 0.5]; set(e, 'lured'); sim.ev({ t: 'chime', n: 2, x: e.heard[0], y: e.heard[1] }); } else refused(sim, e); }
        t.onT += dt;
        if (t.onT > 0.9) t.on = false;
      }
      e.face = e.last || 0;
      if (e.mode === 'lured') {
        sim.hunt(e, ...e.heard, 4.4, dt);
        if (hyp(e.px - e.heard[0], e.py - e.heard[1]) < 1.35) {
          // I de senare lagren räcker det inte med en klocka: en annan måste ringa också
          e.rung = e.rungOf === e.layer ? e.rung + 1 : 1; e.rungOf = e.layer;
          if (e.rung >= (e.layer < 2 ? 1 : 2)) { e.rung = 0; opened(sim, e); } else { refused(sim, e); set(e, 'chase'); }
        } else if (e.modeT > 5) set(e, 'chase');
      } else if (e.mode === 'stuck') { if (e.modeT > ph.open) set(e, 'chase'); }
      else {
        // Står ni alldeles stilla hör hen er inte
        const loud = alive(sim).filter((p) => hyp(p.mx, p.my) > 0.25).sort((a, b) => dist(e, a) - dist(e, b))[0];
        if (e.mode === 'aim') { if (e.modeT > 0.85) set(e, 'dash'); }
        else if (e.mode === 'dash') {
          // Kastet går dit ljudet var, inte dit ni är nu
          const d = hyp(e.tx - e.px, e.ty - e.py), k = Math.min(1, (9.5 * dt) / (d || 1)), x = e.px + (e.tx - e.px) * k, y = e.py + (e.ty - e.py) * k;
          if (d < 0.15 || e.modeT > 0.9 || wall(sim, x, y)) { e.known = false; set(e, 'rest'); } else { e.px = x; e.py = y; }
        } else if (e.mode === 'rest') { if (e.modeT > 1) set(e, 'chase'); }
        else {
          if (loud) { e.tx = loud.x; e.ty = loud.y; e.known = true; }
          sim.hunt(e, ...(e.known ? [e.tx, e.ty] : hub(e)), ph.speed, dt);
          if (loud && e.layer && e.modeT > ph.dash && dist(e, loud) < 7) {
            const d = dist(e, loud) || 1; e.tx += ((loud.x - e.px) / d) * 1.2; e.ty += ((loud.y - e.py) / d) * 1.2;
            set(e, 'aim'); sim.ev({ t: 'bossAim', x: e.px, y: e.py });
          }
        }
      }
    },
    takes: (sim, e, p, a) => a === 'magnet' && e.mode === 'stuck' && ahead(e, p, 7.5, 0.95) > 1.2 && sim.clearLine(p.x, p.y, e.px, e.py),
    power(sim, e) { sim.ev({ t: 'magnet', x: e.px, y: e.py }); strike(sim, e); },
    hits: (sim, e, p) => e.mode !== 'stuck' && dist(e, p) < 0.95,
    arena({ rng }) {
      const a = open(18, 13).boss(12, 6);
      a.dots(rng.pick([[[6, 4], [6, 8], [12, 3], [12, 9]], [[8, 6], [5, 3], [5, 9], [13, 4]], [[7, 3], [7, 9], [13, 8]]]));
      const bells = rng.pick([[[4, 0], [14, 0], [4, 12], [14, 12]], [[8, 0], [3, 12], [15, 12], [15, 0]], [[3, 0], [10, 12], [15, 0], [3, 12]]]);
      return finish(a, bells.map(([x, y], i) => ({ type: 'terminal', x, y, out: 'abcd'[i], chime: true })), { kind: 'cantor', range: 12, hold: 1, phases: [{ speed: 1.9, open: 5, dash: 2 }, { speed: 2.2, open: 4.4, dash: 1.7 }, { speed: 2.5, open: 3.8, dash: 1.4 }] });
    },
    danger(sim, e, bad) { if (e.mode === 'stuck') return false; round(bad, e.px, e.py, 2); if (e.mode === 'aim' || e.mode === 'dash') along(sim, bad, [e.px, e.py, e.tx, e.ty], 1.5); if (e.mode === 'lured') along(sim, bad, [e.px, e.py, ...e.heard], 1.4); return false; },
    plan(bot, e, bad) {
      const { sim, p, human: h } = bot, here = cell(p);
      if (e.mode === 'stun') return STILL;
      if (p.role === 'nova') {
        const bells = sim.ents.filter((t) => t.type === 'terminal' && t.id !== e.last), near = (x, y) => { const t = sim.linkTarget({ x: x + 0.5, y: y + 0.5 }); return t && t.id !== e.last && hyp(x - t.x, y - t.y) < 5.6 && t; }; // en bit innanför räckvidden, så att det räcker även om hon står snett
        if (e.mode === 'lured' || e.mode === 'stuck') return away(bot, e, bad, 3, 12);
        const t = near(...here);
        if (t && sim.linkTarget(p) === t && ready(bot, 'link') && !(h.cd.magnet > sim.time + 1) && hyp(p.x - t.x - 0.5, p.y - t.y - 0.5) > 2.6) { sim.action(bot.i, 'link'); return STILL; }
        return to(bot, (x, y) => { const q = near(x, y); return !!q && bells.includes(q) && hyp(x - q.x, y - q.y) > 2.8; }, bad);
      }
      if (e.mode === 'stuck') {
        const lane = (x, y) => D4.find((d) => { const q = { x: x + 0.5, y: y + 0.5, dir: d }; return ahead(e, q, 7, 0.7) > 1.6 && sim.clearLine(q.x, q.y, e.px, e.py); }), d = lane(...here);
        if (d && ready(bot, 'magnet')) { if (askew(p)) return bot.center(here); p.dir = d; sim.action(bot.i, 'magnet'); return STILL; }
        return to(bot, (x, y) => !!lane(x, y), bad);
      }
      return away(bot, e, bad, 3.5, 8);
    },
  }),

  // ---------- 20. The Kneeling Pillars: Echo + Stomp. Hen går runt pelarna, utom när ett eko ber där. Stampa då. ----------
  candle: foe({
    shuns: (sim, e, x, y) => !e.shut && !!sim.entAt(x, y, (o) => o.type === 'pillar'),
    step(sim, e, dt, ph) {
      const echo = sim.echoes[0];
      e.shut = !!echo; // följer ekot
      if (echo) {
        if (e.mode === 'stuck') return;
        sim.hunt(e, echo.x + 0.5, echo.y + 0.5, 3.2, dt);
        if (hyp(e.px - echo.x - 0.5, e.py - echo.y - 0.5) < 0.2) opened(sim, e);
        return;
      }
      if (e.mode === 'stuck') set(e, 'chase');
      const t = sim.nearest(e.px, e.py, 99);
      sim.hunt(e, ...(t ? [t.x, t.y] : hub(e)), ph.speed, dt);
    },
    after(sim, e, p, a) {
      if (a !== 'stomp' || !sim.echoes[0] || !sim.ents.some((o) => o.type === 'pillar' && o.up && !o.removed)) return;
      const hit = sim.ents.find((o) => o.type === 'pillar' && !o.removed && o.up && hyp(o.x + 0.5 - e.px, o.y + 0.5 - e.py) < 0.8);
      if (!hit) return;
      // Den kretsen brister, och de andra sjunker ner igen
      for (const o of sim.ents) if (o.type === 'pillar') { o.up = false; if (o.ring === hit.ring) o.removed = true; }
      sim.echoes = [];
      sim.ev({ t: 'shatter', x: e.px, y: e.py });
      strike(sim, e);
    },
    hits: (sim, e, p) => e.mode !== 'stuck' && dist(e, p) < 0.95,
    arena({ rng }) {
      const a = open(18, 13).boss(15, 6), ents = [];
      rng.pick([[[5, 3], [5, 9], [11, 6]], [[8, 3], [8, 9], [13, 6]], [[4, 3], [9, 9], [13, 3]], [[4, 9], [9, 3], [13, 9]]]).forEach(([x, y], ring) => { for (const [i, j] of [[0, 0], ...D4]) ents.push({ type: 'pillar', x: x + i, y: y + j, grp: 'k', ring }); });
      return finish(a, ents, { kind: 'candle', range: 13, hold: 1, phases: [{ speed: 1.5 }, { speed: 1.8 }, { speed: 2.1 }] });
    },
    danger(sim, e, bad) { if (e.mode === 'stuck') return false; round(bad, e.px, e.py, 2); return false; },
    plan(bot, e, bad) {
      const { sim, p, human: h } = bot, here = cell(p), echo = sim.echoes[0], P = sim.ents.filter((o) => o.type === 'pillar' && !o.removed), up = P.some((o) => o.up);
      const mid = (x, y) => P.some((o) => o.x === x && o.y === y) && D4.every(([i, j]) => P.some((o) => o.x === x + i && o.y === y + j));
      if (e.mode === 'stun') return STILL;
      if (p.role === 'nova') {
        if (echo) return to(bot, (x, y) => off(e, x, y) > 2.5 && hyp(x - echo.x, y - echo.y) > 2.5, bad);
        if (mid(...here) && !up && ready(bot, 'echo') && h.alive && dist(e, p) < 9) { sim.action(bot.i, 'echo'); return STILL; }
        return ready(bot, 'echo') && !up ? to(bot, mid, bad) : away(bot, e, bad, 3, 9);
      }
      const trap = P.some((o) => !o.up && hyp(o.x + 0.5 - e.px, o.y + 0.5 - e.py) < 0.7), free = (x, y) => !P.some((o) => o.x === x && o.y === y);
      if (ready(bot, 'stomp') && sim.stompTarget(p) && ((up && !trap) || (trap && e.mode === 'stuck'))) { sim.action(bot.i, 'stomp'); return STILL; }
      return to(bot, (x, y) => off(e, x, y) > 2.6 && off(e, x, y) < 7 && free(x, y), bad);
    },
  }),

  // ---------- 21. The Furnace Road: Freeze + Force. Loket ser stenar på spåret, utom när det står fruset. ----------
  train: foe({
    root: true, freeze: 5, blind: true,
    track(sim, e) {
      if (e.loop) return e.loop;
      const out = [[e.x, e.y]], seen = new Set([key(e.x, e.y)]);
      for (let c = out[0]; c;) { const n = D4.map(([i, j]) => [c[0] + i, c[1] + j]).find((q) => sim.tile(...q) === '%' && !seen.has(key(...q))); if (n) { out.push(n); seen.add(key(...n)); } c = n; }
      return (e.loop = out);
    },
    always(sim, e, dt) { homing(sim, dt, 22); }, // ett helt varv måste hinna gå
    // Vagnarna bakom loket: [x, y, vinkel]. En till för varje lager. Räknas ut från lokets plats, så att klienten kan rita dem.
    cars(sim, e) {
      const L = FOES.train.track(sim, e), n = L.length, i = L.findIndex(([x, y]) => x === Math.floor(e.px) && y === Math.floor(e.py));
      if (i < 0 || e.mode === 'dead') return [];
      const at = (s) => { const q = ((s % n) + n) % n, a = L[Math.floor(q)], b = L[(Math.floor(q) + 1) % n], k = q % 1; return [a[0] + (b[0] - a[0]) * k + 0.5, a[1] + (b[1] - a[1]) * k + 0.5, Math.atan2(b[1] - a[1], b[0] - a[0])]; };
      const [ax, ay] = L[i], [bx, by] = L[(i + 1) % n], [cx, cy] = L[(i + n - 1) % n], f = (e.px - ax - 0.5) * (bx - ax) + (e.py - ay - 0.5) * (by - ay), g = (e.px - ax - 0.5) * (cx - ax) + (e.py - ay - 0.5) * (cy - ay), s = i + (f > 0.001 ? f : -Math.max(0, g));
      return Array.from({ length: Math.min(3, e.layer) }, (_, k) => at(s - 1.7 - k * 1.45));
    },
    step(sim, e, dt, ph) {
      const L = FOES.train.track(sim, e), n = L.length;
      e.s = ((e.s || 0) + ph.speed * dt) % n;
      const i = Math.floor(e.s), k = e.s - i, [ax, ay] = L[i], [bx, by] = L[(i + 1) % n];
      e.px = ax + (bx - ax) * k + 0.5; e.py = ay + (by - ay) * k + 0.5; e.ang = Math.atan2(by - ay, bx - ax);
      for (const b of sim.ents) {
        if (b.type !== 'block' || b.removed || sim.tile(b.x, b.y) !== '%' || hyp(b.x + 0.5 - e.px, b.y + 0.5 - e.py) > 1.15) continue;
        b.removed = true; b.idle = 0; b.lx = b.x; b.ly = b.y;
        sim.ev({ t: 'slam', x: b.x + 0.5, y: b.y + 0.5 });
        if (b.mt >= e.iceAt && b.mt <= e.iceTo) { e.iceTo = 0; // bara en sten som knuffats dit medan det var fruset
          strike(sim, e); return; }
        refused(sim, e);
      }
    },
    after(sim, e, p, a) { if (a === 'freeze' && sim.frozen(e)) { e.iceAt = sim.time; e.iceTo = e.frozenUntil; } },
    hits: (sim, e, p) => dist(e, p) < 0.95 || FOES.train.cars(sim, e).some(([x, y]) => hyp(x - p.x, y - p.y) < 0.85),
    arena({ rng }) {
      const a = open(18, 15), x0 = 5, y0 = 3, x1 = 13, y1 = 11;
      a.fill(x0, y0, x1, y0, '%').fill(x0, y1, x1, y1, '%').fill(x0, y0, x0, y1, '%').fill(x1, y0, x1, y1, '%').boss(rng.int(7, 11), rng.pick([y0, y1]));
      if (rng() < 0.5) a.dots([[9, 7]]); else a.dots([[8, 7], [10, 7]]);
      const spots = rng.pick([[[7, 5], [11, 9], [3, 5], [15, 9]], [[11, 5], [7, 9], [3, 9], [15, 5]], [[7, 9], [11, 5], [15, 5], [15, 9]]]);
      return finish(a, spots.map(stone), { kind: 'train', range: 10, hold: 1, phases: [{ speed: 2.4 }, { speed: 3 }, { speed: 3.6 }] });
    },
    danger(sim, e, bad) {
      for (const [x, y] of FOES.train.cars(sim, e)) round(bad, x, y, 1.25);
      if (sim.frozen(e)) return false;
      const L = FOES.train.track(sim, e), v = now(e).speed;
      for (let t = 0; t < 1.5; t += 0.15) { const [x, y] = L[Math.floor((e.s || 0) + v * t) % L.length]; round(bad, x + 0.5, y + 0.5, 1.25); }
      return false;
    },
    plan(bot, e, bad) {
      const { sim, p, human: h } = bot, here = cell(p), rail = (x, y) => sim.tile(x, y) === '%';
      if (e.mode === 'stun') return STILL;
      // Stenar som kan knuffas rakt ut på spåret: var Ask ska stå och åt vilket håll
      const jobs = [];
      for (const b of sim.ents) if (b.type === 'block' && !b.removed) for (const [dx, dy] of D4) for (let k = 0; k <= 3; k++) {
        const x = b.x + dx * k, y = b.y + dy * k;
        if (k && rail(x, y)) { if (sim.floorOK(b.x - dx, b.y - dy)) jobs.push({ b, k, d: [dx, dy], x: b.x - dx, y: b.y - dy }); break; }
        if (k && (!sim.floorOK(x, y) || sim.solidAt(x, y))) break;
      }
      const on = (q) => jobs.find((j) => j.x === Math.floor(q.x) && j.y === Math.floor(q.y));
      if (p.role === 'nova') {
        const loaded = sim.ents.some((b) => b.type === 'block' && !b.removed && rail(b.x, b.y) && b.mt >= e.iceAt && b.mt <= e.iceTo);
        if (!sim.frozen(e) && !loaded && on(h) && ready(bot, 'freeze') && !rail(...here)) {
          const dir = p.dir;
          for (const d of D4) { p.dir = d; if (sim.freezeTarget(p) === e) { sim.action(bot.i, 'freeze'); return STILL; } }
          p.dir = dir;
        }
        return to(bot, (x, y) => !rail(x, y) && off({ px: 9.5, py: 7.5 }, x, y) < 3 && !sim.solidAt(x, y), bad);
      }
      const j = on(p);
      if (j && sim.frozen(e)) { const side = j.d[0] ? j.y + 0.5 - p.y : j.x + 0.5 - p.x; return j.d[0] ? [j.d[0], side * 4] : [side * 4, j.d[1]]; }
      if (sim.frozen(e) && sim.ents.some((b) => b.type === 'block' && rail(b.x, b.y) && !b.removed)) return to(bot, (x, y) => !rail(x, y) && !D4.some(([i, k]) => rail(x + i, y + k)), bad);
      return to(bot, (x, y) => jobs.some((q) => q.x === x && q.y === y), bad);
    },
  }),

  // ---------- 22. The Ash Halls: Phase + Carry. Täpp till eldgapen med stenar, och gå in genom glaset när ugnen tappar andan. ----------
  kiln: foe({
    root: true, blind: true, stun: 2.4,
    always(sim, e, dt) {
      const on = (b) => sim.ents.some((v) => v.type === 'plate' && v.x === b.x && v.y === b.y && now(e).shield.includes(v.out));
      homing(sim, dt, 7, (b) => !b.removed && on(b));
    },
    step(sim, e, dt, ph) {
      const t = (sim.time % 3.6), z = [];
      let left = 0;
      for (const v of sim.ents) if (v.type === 'plate' && ph.shield.includes(v.out)) { if (v.pressed) continue; left++; z.push([v.x, v.y, t > 2.5 ? 2 : t > 1.7 ? 1 : 0]); }
      if (t > 2.5 && !e.roar && left) { e.roar = true; sim.ev({ t: 'lash', x: e.px, y: e.py, z }); } else if (t < 1) e.roar = false;
      e.zones = z;
      const was = e.shut;
      e.shut = left > 0;
      if (was && !e.shut) sim.ev({ t: 'foeOpen', x: e.px, y: e.py });
      e.fire = (e.fire || 0) + dt;
      if (ph.every && e.fire > ph.every) { e.fire = 0; const p = alive(sim).filter((q) => dist(e, q) > 2.6); e.n = (e.n || 0) + 1; if (p.length) shoot(sim, e, e.px, e.py, p[e.n % p.length].x, p[e.n % p.length].y, 3.8); }
      const nova = sim.players[0];
      if (!bind(sim, e, !e.shut && nova.alive && dist(e, nova) < 1.7, dt)) return;
      for (const b of sim.ents) if (b.type === 'block' && !carried(sim, b) && (b.x !== b.ox || b.y !== b.oy)) { b.removed = true; b.idle = 0; b.lx = b.x; b.ly = b.y; }
      if (e.mode !== 'dead') throwOut(sim, nova);
    },
    hits: (sim, e, p) => shotHits(e, p) || (e.shut && dist(e, p) < 1.8) || e.zones.some(([x, y, s]) => s === 2 && hyp(x + 0.5 - p.x, y + 0.5 - p.y) < 1.35),
    arena({ rng }) {
      const a = open(18, 15).fill(7, 5, 11, 9, 'G').fill(8, 6, 10, 8, '.').boss(9, 7), v = rng.shuffle(['a', 'b', 'c']);
      const vents = rng.pick([[[9, 2], [4, 10], [14, 10]], [[9, 12], [4, 4], [14, 4]], [[4, 3], [14, 7], [6, 12]], [[14, 3], [12, 12], [4, 11]]]);
      const home = [[2, 2], [16, 2], [2, 12], [16, 12]];
      return finish(a, [...vents.map(([x, y], i) => ({ type: 'plate', x, y, out: 'abc'[i], heavy: true, vent: true })), ...home.map(stone)],
        { kind: 'kiln', range: 9, hold: 0.9, phases: [{ shield: [v[0]] }, { shield: [v[1], v[2]], every: 3.4 }, { shield: ['a', 'b', 'c'], every: 2.6 }] });
    },
    danger(sim, e, bad) {
      flying(sim, e, bad);
      if (e.shut) round(bad, e.px, e.py, 2.2);
      for (const [x, y, s] of e.zones) if (s) round(bad, x + 0.5, y + 0.5, 1.9);
      return false;
    },
    plan(bot, e, bad) {
      const { sim, p, human: h } = bot, here = cell(p), mid = (x, y) => off(e, x, y) < 1.2 && !(x === e.x && y === e.y);
      if (e.mode === 'stun') return STILL;
      if (p.role === 'nova') {
        if (!e.shut) { if (sim.tile(...here) === 'G' || off(e, ...here) < 1.8) return to(bot, mid, new Set()); return bot.slip(mid, bad) || STILL; }
        return to(bot, (x, y) => off(e, x, y) > 2.9 && off(e, x, y) < 5 && sim.tile(x, y) === '.', bad);
      }
      const open2 = sim.ents.filter((v) => v.type === 'plate' && now(e).shield.includes(v.out) && !v.pressed), beside = (list) => (x, y) => list.find((v) => Math.abs(v.x - x) + Math.abs(v.y - y) === 1);
      if (!open2.length) return away(bot, e, bad, 3, 10);
      if (p.carry) {
        const v = beside(open2)(...here);
        if (v && ready(bot, 'carry')) { p.dir = [v.x - here[0], v.y - here[1]]; if (sim.carryTarget(p)) sim.action(bot.i, 'carry'); return STILL; }
        return to(bot, (x, y) => !!beside(open2)(x, y), bad);
      }
      const stones = sim.ents.filter((b) => b.type === 'block' && !b.removed && !sim.ents.some((v) => v.type === 'plate' && v.x === b.x && v.y === b.y && now(e).shield.includes(v.out))), b = beside(stones)(...here);
      if (b && ready(bot, 'carry')) { p.dir = [b.x - here[0], b.y - here[1]]; sim.action(bot.i, 'carry'); return STILL; }
      return to(bot, (x, y) => !!beside(stones)(x, y), bad);
    },
  }),

  // ---------- 23. The Slag River: Mask + Dash. Draken har två hjärtan. Håll båda på en gång. ----------
  drake: foe({
    step(sim, e, dt, ph) {
      e.modeT -= dt;
      sim.prowl(e, dt, { ...ph, speed: ph.speed * (e.one ? 0.4 : 1) });
      e.one = ph.shield.some((n) => sim.signals[n]);
      e.shut = !ph.shield.every((n) => sim.signals[n]);
      bind(sim, e, !e.shut, dt);
    },
    hits: (sim, e, p) => dist(e, p) < 0.95,
    arena({ rng }) {
      const a = open(18, 13).boss(11, 6), ents = [], nk = rng.shuffle([['a', 'c'], ['b', 'd']]);
      [[1, 1, 'a', 'c'], [11, -1, 'b', 'd']].forEach(([y, s, n, k]) => {
        a.fill(1, y + s, 4, y + s, '#');
        ents.push({ type: 'plate', x: 1, y, out: n, heart: 'nova' }, { type: 'veil', x: 4, y, role: 'ask' });
        const r = [y, y + s, y + 2 * s, y + 3 * s];
        for (const q of r) a.fill(12, q, 17, q, '_');
        a.fill(14, y, 17, y, '.').fill(14, y + s, 17, y + s, '.');
        ents.push({ type: 'plate', x: 16, y, out: k, heart: 'ask' });
      });
      a.dots(rng.pick([[[7, 4], [7, 8]], [[8, 3], [8, 9]], [[6, 6]]]));
      return finish(a, ents, { kind: 'drake', range: 12, hold: 0.7, phases: [{ shield: nk[0], speed: 1.4 }, { shield: nk[1], speed: 1.7, dash: 6 }, { shield: [nk[0][0], nk[1][1]], speed: 1.9, dash: 5 }] });
    },
    danger(sim, e, bad) { round(bad, e.px, e.py, 1.8); if (e.mode === 'aim' || e.mode === 'dash') along(sim, bad, [e.px, e.py, e.tx, e.ty], 1.5); return false; },
    plan(bot, e, bad) {
      const { sim, p } = bot, here = cell(p), v = sim.ents.find((o) => o.type === 'plate' && now(e).shield.includes(o.out) && o.heart === p.role), goal = (x, y) => x === v.x && y === v.y;
      if (e.mode === 'stun') return STILL;
      if (goal(...here)) return bot.center(here);
      const path = bot.search(goal, bad);
      if (path && path.length > 1) return bot.steer(path[1]);
      bot.goal = [v.x, v.y];
      const w = p.role === 'nova' ? bot.slip(goal, bad) : bot.leap(goal, bad);
      bot.mode = 'follow'; bot.goal = null;
      return w || away(bot, e, bad, 3, 9);
    },
  }),

  // ---------- 24. The White Heat: Prism + Smash. Vänd strålen mot smeden tills han vitglöder, och slå till. ----------
  smith: foe({
    bulk: 0.75,
    step(sim, e, dt, ph) {
      if (e.mode === 'stuck') { if (e.modeT > ph.open) { set(e, 'chase'); e.bind = 0; } return; }
      // Bara ljus som Nova har vänt är tillräckligt hett
      const hot = sim.beams.some((b) => b.pts.length > 2 && b.pts.some((q, i) => i && seg([...b.pts[i - 1], ...q], e.px, e.py) < 0.9));
      if (hot) sim.ev({ t: 'sear', x: e.px, y: e.py });
      e.bind = hot ? e.bind + dt / e.hold : Math.max(0, e.bind - dt * 0.15);
      if (e.bind >= 1) { e.bind = 0; opened(sim, e); return; }
      e.modeT -= dt;
      sim.prowl(e, dt, { ...ph, speed: ph.speed * (hot ? 0.45 : 1) });
    },
    takes: (sim, e, p, a) => a === 'smash' && e.mode === 'stuck' && inFront(e, p, 1.75),
    power(sim, e) { sim.ev({ t: 'shatter', x: e.px, y: e.py }); strike(sim, e); },
    hits: (sim, e, p) => e.mode !== 'stuck' && dist(e, p) < 0.95,
    arena({ rng }) {
      const a = open(18, 15).boss(13, 7);
      a.dots(rng.pick([[[6, 5], [6, 9], [12, 5], [12, 9]], [[8, 7], [4, 4], [4, 10], [14, 4]], [[7, 4], [11, 10], [15, 6]]]));
      return finish(a, [{ type: 'emitter', x: 0, y: 2, dir: 'r', ...until }, { type: 'emitter', x: 18, y: 12, dir: 'l', ...until }], { kind: 'smith', range: 12, hold: 0.9, phases: [{ speed: 1.5, open: 5.5 }, { speed: 1.8, open: 5, dash: 7 }, { speed: 2.1, open: 4.4, dash: 6 }] });
    },
    danger(sim, e, bad) { if (e.mode === 'stuck') return false; round(bad, e.px, e.py, 2); if (e.mode === 'aim' || e.mode === 'dash') along(sim, bad, [e.px, e.py, e.tx, e.ty], 1.5); return false; },
    plan(bot, e, bad) {
      const { sim, p } = bot, here = cell(p);
      if (e.mode === 'stun') { if (p.role === 'nova' && !p.prism) sim.action(bot.i, 'prism'); return STILL; }
      if (p.role === 'ask') return e.mode === 'stuck' ? strikeAt(bot, e, 'smash', bad) : away(bot, e, bad, sim.time % 14 < 9 ? 3 : 5.5, 10); // flyttar sig ibland, så att ingen fastnar i att vänta
      if (!p.prism) sim.action(bot.i, 'prism');
      if (e.mode === 'stuck') { p.dir = D4.map((d) => [d, d[0] * (e.px - p.x) + d[1] * (e.py - p.y)]).sort((a, b) => a[1] - b[1])[0][0]; return STILL; } // vänd bort strålen, Ask är på väg fram
      const lane = (x, y) => sim.ents.some((o) => o.type === 'emitter' && ('lr'.includes(o.dir) ? o.y === y : o.x === x)) && sim.tile(x, y) === '.';
      const flat = 'lr'.includes(sim.ents.find((o) => o.type === 'emitter').dir), d = flat ? Math.abs(e.px - p.x) : Math.abs(e.py - p.y);
      if (lane(...here) && d < 0.75 && dist(e, p) > 1.9 && sim.clearLine(p.x, p.y, e.px, e.py)) { p.dir = flat ? [0, Math.sign(e.py - p.y)] : [Math.sign(e.px - p.x), 0]; return STILL; }
      return seek(bot, e, bad, (x, y) => lane(x, y) && (flat ? Math.abs(e.px - x - 0.5) : Math.abs(e.py - y - 0.5)) < 0.6 && off(e, x, y) > 2.4 && sim.clearLine(x + 0.5, y + 0.5, e.px, e.py), false);
    },
  }),
};
