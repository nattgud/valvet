// Botens taktik mot äventyrets bossar. Varje boss har sin egen plan, en del för Nova och en för Ask.
// Testerna låter två botar vinna varje strid, så planerna visar också att striderna går att klara.
import { DIRS, distToLine } from './sim.js';
import { BOSSES, HUB_R, HAND_R } from './bosses.js';
import { pushPlan } from './push.js';
import { FOES } from './foes.js';
import { D4, STILL, key, cell, ready, to, seek } from './tactics.js';


// Rutor som är farliga på grund av bossens egna regler. Svarar true om bossens kropp också ska undvikas.
export function bossDanger(sim, e, bad, p) {
  if (FOES[e.kind]) return FOES[e.kind].danger(sim, e, bad, p);
  if (e.kind === 'thorn') {
    if (e.mode === 'aim' || e.mode === 'dash') for (const [x, y] of e.zones) bad.add(key(x, y));
    for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) bad.add(key(e.x + dx, e.y + dy));
    return false;
  }
  if (e.kind === 'unlit' && e.phases[e.layer]?.form === 'altar') {
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.hypot(Math.floor(e.px) + dx + 0.5 - e.px, Math.floor(e.py) + dy + 0.5 - e.py) < 1.3) bad.add(key(Math.floor(e.px) + dx, Math.floor(e.py) + dy));
    return false;
  }
  if (e.kind === 'sundered') return e.mode !== 'stuck'; // hopfästa är de ofarliga
  if (e.kind !== 'clock') return true;
  if (e.mode !== 'chase') return false;
  const cx = e.x + 0.5, cy = e.y + 0.5, ph = e.phases[e.layer], w = Math.abs(ph.speed), ahead = w * 1.3;
  for (let y = Math.floor(cy - HAND_R); y <= cy + HAND_R; y++) for (let x = Math.floor(cx - HAND_R); x <= cx + HAND_R; x++) {
    const r = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
    if (r < HUB_R || r > HAND_R) continue;
    const g = BOSSES.clock.gap(e, x + 0.5, y + 0.5), pad = 0.95 / r;
    if (g < ahead + pad || g > 2 * Math.PI - pad) bad.add(key(x, y));
  }
  return false;
}
// Rutor där visaren är just nu: dem får man inte ens springa igenom
function handCells(sim, e) {
  const out = new Set(), cx = e.x + 0.5, cy = e.y + 0.5, ph = e.phases[e.layer];
  for (let i = 0; i < ph.hands; i++) for (let r = HUB_R; r < HAND_R; r += 0.4) for (const o of [-0.5, 0, 0.5]) {
    const a = e.ang + (i * 2 * Math.PI) / ph.hands;
    out.add(key(Math.floor(cx + Math.cos(a) * r - Math.sin(a) * o), Math.floor(cy + Math.sin(a) * r + Math.cos(a) * o)));
  }
  return out;
}

function aimAt(bot, want, find) {
  const p = bot.p, saved = p.dir;
  for (const d of D4) { p.dir = d; if (find() === want) return true; }
  p.dir = saved;
  return false;
}
function freeze(bot, e) {
  return ready(bot, 'freeze') && aimAt(bot, e, () => bot.sim.freezeTarget(bot.p)) && (bot.sim.action(bot.i, 'freeze'), true);
}

// Nova ställer sig så att både ljuset och Tråden når bossen
function shine(bot, e, bad) {
  const { sim, p, human: h } = bot, dist = (x, y) => Math.hypot(x + 0.5 - e.px, y + 0.5 - e.py);
  if (!p.lantern) sim.action(bot.i, 'lantern');
  const ok = (x, y) => dist(x, y) > 1.3 && dist(x, y) < 2.9 && distToLine([x + 0.5, y + 0.5, h.x, h.y], e.px, e.py) < 0.4 && sim.clearLine(x + 0.5, y + 0.5, h.x, h.y);
  if (ok(p.x - 0.5, p.y - 0.5) && !bad.has(key(...cell(p)))) return STILL;
  const path = bot.search(ok, bad, 400);
  return path && path.length > 1 ? bot.steer(path[1]) : to(bot, (x, y) => dist(x, y) > 2.1 && dist(x, y) < 3.4, bad);
}

// ---------- Mother Thorn ----------
function thorn(bot, e, bad) {
  const { sim, p, human: h } = bot;
  if (p.role === 'nova') {
    if (!p.lantern) sim.action(bot.i, 'lantern');
    const w = sim.ents.find((q) => q.well && !q.sealed && sim.entAt(q.x, q.y, (b) => b.type === 'block')); // en sten väntar på ljus
    return w && sim.tile(...cell(bot.human)) !== ':' ? to(bot, (x, y) => Math.hypot(x - w.x, y - w.y) < 2.6, bad) : null; // annars följer hon Ask och lyser
  }
  const wells = sim.ents.filter((w) => w.well && !w.sealed), solid = (x, y) => sim.solidAt(x, y);
  const block = (w) => sim.ents.filter((b) => b.type === 'block' && !b.fixed).sort((a, b) => Math.hypot(a.x - w.x, a.y - w.y) - Math.hypot(b.x - w.x, b.y - w.y))[0];
  for (const w of wells) {
    const b = block(w);
    if (!b) continue;
    const walk = (x, y) => '.:'.includes(sim.tile(x, y)) && Math.max(Math.abs(x - e.x), Math.abs(y - e.y)) > 1 && !(solid(x, y) && !(b.x === x && b.y === y));
    const id = [b.x, b.y, w.x, w.y, ...cell(p)].join();
    bot.plans = bot.plans || new Map(); // vägen räknas bara om när något har flyttat sig
    if (!bot.plans.has(id)) bot.plans.set(id, pushPlan(walk, [b.x, b.y], [w.x, w.y], (x, y) => sim.tile(x, y) === '.', cell(p)));
    const plan = bot.plans.get(id);
    if (!plan || !plan.length) continue;
    const { from, d } = plan[0], here = cell(p);
    if (here[0] === from[0] && here[1] === from[1]) {
      const off = d[0] ? from[1] + 0.5 - p.y : from[0] + 0.5 - p.x;
      return d[0] ? [d[0], off * 4] : [off * 4, d[1]];
    }
    const path = bot.searchDark((x, y) => x === from[0] && y === from[1], bad);
    if (!path || path.length < 2) continue;
    // Skuggolvet bär bara i Novas ljus: vänta in henne vid kanten
    const n = path[1], dark = path.findIndex(([x, y]) => sim.tile(x, y) === ':');
    if (sim.tile(...n) === ':' && sim.tile(...here) !== ':' && (Math.hypot(h.x - p.x, h.y - p.y) > 1.8 || !h.alive || !h.lantern)) return STILL;
    return dark === 1 && !sim.floorOK(...n) ? STILL : bot.steer(n);
  }
  return STILL;
}

// ---------- The Rime King (och The Unlits andra skepnad) ----------
// En låda, en riktning och den ruta där Ask ska stå för att dra lådan genom bossen
function shots(sim, e) {
  const out = [];
  for (const c of sim.ents) {
    if (c.type !== 'crate' || c.removed || c.pull) continue;
    for (const [dx, dy] of D4) {
      const along = (e.px - c.x - 0.5) * dx + (e.py - c.y - 0.5) * dy, off = Math.abs((e.px - c.x - 0.5) * dy) + Math.abs((e.py - c.y - 0.5) * dx);
      if (along < 1.2 || off > 0.85) continue;
      for (let k = 1; k <= 7; k++) {
        const x = c.x + dx * k, y = c.y + dy * k;
        if (!sim.floorOK(x, y) || sim.solidAt(x, y)) break;
        if (k > along + 0.6) out.push({ c, x, y, d: [-dx, -dy], k });
      }
    }
  }
  return out;
}
function rime(bot, e, bad) {
  const { sim, p } = bot;
  if (e.mode === 'stun') return STILL;
  if (p.role === 'nova') {
    if (!sim.frozen(e) && e.mode !== 'dash' && shots(sim, e).length && freeze(bot, e)) return STILL;
    return to(bot, (x, y) => { const d = Math.hypot(x + 0.5 - e.px, y + 0.5 - e.py); return d > 3 && d < 6.5 && sim.los(x + 0.5, y + 0.5, e.px, e.py); }, bad);
  }
  if (sim.frozen(e)) {
    const s = shots(sim, e), here = s.find((q) => q.x === Math.floor(p.x) && q.y === Math.floor(p.y));
    if (here) {
      if (!ready(bot, 'magnet')) return STILL;
      p.dir = here.d;
      if (sim.magnetTarget(p) === here.c) sim.action(bot.i, 'magnet');
      return STILL;
    }
    return to(bot, (x, y) => s.some((q) => q.x === x && q.y === y), bad);
  }
  // Locka ut honom på mosaikens linjer: stå på en linje, en bit bort
  const cx = e.x, cy = e.y;
  return to(bot, (x, y) => { const d = Math.hypot(x + 0.5 - e.px, y + 0.5 - e.py); return d > 2.8 && d < 7 && (x === cx || y === cy); }, bad);
}

// ---------- The Great Hand ----------
function clock(bot, e, bad) {
  const { sim, p, human: h } = bot, cx = e.x + 0.5, cy = e.y + 0.5, ph = e.phases[Math.min(e.layer, e.phases.length - 1)];
  const hand = handCells(sim, e), here = cell(p), r = Math.hypot(p.x - cx, p.y - cy);
  const t = sim.ents.find((q) => q.type === 'terminal' && ph.shield.includes(q.out));
  const gap = (x, y) => BOSSES.clock.gap(e, x + 0.5, y + 0.5);
  const run = (score) => {
    // Den bästa rutan i ringen som går att nå utan att passera visaren, räknat i tid
    let best = null, bs = -Infinity;
    const prev = new Map([[key(...here), null]]), q = [[...here, 0]];
    for (const [x, y, n] of q) {
      const R = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
      if (R > 4.6 || n === 0) { const s = score(x, y, n); if (s > bs) { bs = s; best = [x, y]; } }
      if (n > 26) continue;
      for (const [dx, dy] of D4) {
        const nx = x + dx, ny = y + dy, k = key(nx, ny), time = (n + 1) / 4.2 + 0.25;
        if (prev.has(k) || hand.has(k) || !sim.canEnter(nx, ny, p) || sim.tile(nx, ny) === '_') continue;
        const inRing = Math.hypot(nx + 0.5 - cx, ny + 0.5 - cy) < HAND_R, g = gap(nx, ny);
        if (inRing && e.mode === 'chase' && !sim.frozen(e) && (g < Math.abs(ph.speed) * time + 0.16 || g > 6.1)) continue;
        prev.set(k, [x, y]); q.push([nx, ny, n + 1]);
      }
    }
    let c = best, last = null;
    while (c && prev.get(key(...c))) { last = c; c = prev.get(key(...c)); }
    return last ? bot.steer(last) : bot.center(here);
  };
  const safe = (x, y) => Math.min(2.4, gap(x, y));
  if (p.role === 'nova') {
    // Visaren är på väg mot medspelaren: håll den stilla ett ögonblick
    if (h.alive && !sim.frozen(e) && Math.hypot(h.x - cx, h.y - cy) > HUB_R && Math.hypot(h.x - cx, h.y - cy) < 4.6 && gap(h.x - 0.5, h.y - 0.5) < 0.7) freeze(bot, e);
    if (e.shut && e.mode === 'chase' && ready(bot, 'link') && sim.linkTarget(p) === t && Math.hypot(h.x - cx, h.y - cy) < HAND_R && (h.cd.bridge || 0) <= sim.time + 0.5) { sim.action(bot.i, 'link'); return STILL; }
    return run((x, y, n) => {
      const d = Math.hypot(t.x - x, t.y - y), near = sim.ents.every((o) => o.type !== 'terminal' || o === t || Math.hypot(o.x - x, o.y - y) > d + 0.5);
      return safe(x, y) * 4 + (d < 5 && near ? 5 : -d) - n * 0.15;
    });
  }
  if (r < HUB_R) return STILL; // vrider om nyckeln
  if (sim.tile(...here) === '_') { const path = bot.search((x, y) => Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < HUB_R, new Set()); return path && path.length > 1 ? bot.steer(path[1]) : STILL; }
  const docks = D4.map(([dx, dy]) => [e.x + dx * 5, e.y + dy * 5, [-dx, -dy]]);
  const dock = docks.find(([x, y]) => x === here[0] && y === here[1]);
  if (!e.shut && e.mode === 'chase' && dock) {
    if (sim.bridged(here[0] + dock[2][0], here[1] + dock[2][1])) return bot.steer([here[0] + dock[2][0], here[1] + dock[2][1]]);
    if (ready(bot, 'bridge') && (gap(...here) > Math.abs(ph.speed) * 1.5 + 0.2 || sim.frozen(e))) { p.dir = dock[2]; sim.action(bot.i, 'bridge'); return STILL; }
  }
  return run((x, y, n) => safe(x, y) * 4 + (docks.some((d) => d[0] === x && d[1] === y) ? 4 : 0) - n * 0.15);
}

// ---------- The Sundered ----------
function sundered(bot, e, bad) {
  const { sim, p, human: h } = bot, o = sim.ents.find((q) => q.type === 'boss' && q.half), both = [e, o], nova = p.role === 'nova', here = cell(p);
  if (nova && !p.lantern) sim.action(bot.i, 'lantern'); // i ljuset kryper de
  if (e.mode === 'stun' || !h.alive) return STILL;
  if (e.mode === 'stuck') {
    // De sitter ihop: var sin sida om dem, så att Tråden går genom båda. Nova så nära att ljuset når.
    const cx = (e.px + o.px) / 2, cy = (e.py + o.py) / 2, near = nova ? 2.4 : 3.4;
    const off = (x, y) => both.reduce((s, q) => Math.max(s, distToLine([x + 0.5, y + 0.5, h.x, h.y], q.px, q.py)), 0);
    const ok = (x, y) => Math.hypot(x + 0.5 - cx, y + 0.5 - cy) < near && off(x, y) < 0.6 && both.every((q) => Math.hypot(x + 0.5 - q.px, y + 0.5 - q.py) > 0.3) && sim.clearLine(x + 0.5, y + 0.5, h.x, h.y);
    if (off(p.x - 0.5, p.y - 0.5) < 0.7 && sim.threadLine() && (!nova || both.every((q) => sim.lit(Math.floor(q.px), Math.floor(q.py))))) return STILL;
    const path = bot.search(ok, new Set(), 500);
    if (path) return path.length > 1 ? bot.steer(path[1]) : bot.center(here);
    // Ingen ruta duger än: gå ut i förlängningen av linjen genom dem, på andra sidan om medspelaren
    let ux = o.px - e.px, uy = o.py - e.py; const l = Math.hypot(ux, uy) || 1, s = (h.x - cx) * ux + (h.y - cy) * uy > 0 ? -1 : 1;
    ux *= s / l; uy *= s / l;
    const gx = cx + ux * 2, gy = cy + uy * 2;
    const v = to(bot, (x, y) => Math.hypot(x + 0.5 - gx, y + 0.5 - gy) < 0.8, new Set());
    if (v === STILL && Math.hypot(p.x - gx, p.y - gy) > 1.2) bot.skipT = sim.time + 5; // de sitter mot en vägg: släpp dem och försök någon annanstans
    return v;
  }
  const mine = both.find((q) => BOSSES.sundered.prey(q) === p.role), other = mine === e ? o : e;
  // Har ingenting hänt på länge: gå till var sin sida om bossens hem
  if (sim.time % 16 > 12.5) { const v = to(bot, (x) => (nova ? x < e.x - 3 : x > e.x + 3), bad); if (v !== STILL) return v; }
  if (!nova) {
    // Dra den ena halvan när den andra står i vägen, eller alldeles intill
    const hit = (q, z) => { const d = Math.hypot(q.px - p.x, q.py - p.y) || 1, k = Math.max(0, 1 - 2.2 / d); return distToLine([q.px, q.py, q.px + (p.x - q.px) * k, q.py + (p.y - q.py) * k], z.px, z.py) < 2.5; };
    if (ready(bot, 'magnet') && !(bot.skipT > sim.time)) {
      const saved = p.dir;
      for (const v of D4) { p.dir = v; const q = sim.halfTarget(p); if (q && hit(q, q === e ? o : e)) { sim.action(bot.i, 'magnet'); return STILL; } }
      p.dir = saved;
    }
    const dist = (q, x, y) => Math.hypot(q.px - x - 0.5, q.py - y - 0.5), far = sim.time % 16 < 10 ? 2 : 4; // byter plats ibland, så att ingen fastnar i att vänta
    return seek(bot, e, bad, (x, y) => dist(mine, x, y) > far && dist(mine, x, y) < 4.5 + far && dist(other, x, y) > 2.4 && dist(other, x, y) < 6.8 && Math.min(Math.abs(other.px - x - 0.5), Math.abs(other.py - y - 0.5)) < 0.8 && sim.clearLine(x + 0.5, y + 0.5, other.px, other.py));
  }
  // Nova lockar sin halva till andra sidan om Asks, i rät linje från Ask
  return seek(bot, e, bad, (x, y) => { const d = Math.hypot(x + 0.5 - h.x, y + 0.5 - h.y), q = Math.hypot(mine.px - x - 0.5, mine.py - y - 0.5); return d > 3 && d < 7.5 && q > 2 && Math.min(Math.abs(h.x - x - 0.5), Math.abs(h.y - y - 0.5)) < 1; });
}

// ---------- The Unlit ----------
function unlit(bot, e, bad) {
  const { sim, p, human: h } = bot, ph = e.phases[e.layer], nova = p.role === 'nova', here = cell(p);
  if (nova && p.lantern !== (ph.form === 'light' || ph.form === 'altar')) sim.action(bot.i, 'lantern');
  if (ph.form === 'ice') return rime(bot, e, bad);
  if (e.mode === 'stun' && ph.form !== 'altar') return STILL;
  if (ph.form === 'light') {
    return nova ? shine(bot, e, bad) : bot.engage([e.px, e.py], bad);
  }
  const [ax, ay] = e.altar || [0, 0], isle = (x, y) => Math.abs(x - ax) < 3 && Math.abs(y - ay) < 3;
  const crossing = sim.bridges.some((b) => b.until - sim.time > 1.5), over = isle(...cell(h)) || sim.tile(...cell(h)) === '_';
  // Ask bygger vägen till ön, från kajen mitt för altaret
  const ferry = () => {
    const dock = D4.map((d) => ({ d, n: [1, 2].every((k) => sim.tile(here[0] + d[0] * k, here[1] + d[1] * k) === '_') && isle(here[0] + d[0] * 3, here[1] + d[1] * 3) })).find((q) => q.n);
    if (!dock) return to(bot, (x, y) => D4.some(([dx, dy]) => sim.tile(x + dx, y + dy) === '_' && isle(x + dx * 3, y + dy * 3) && (dx ? y === ay : x === ax)), bad, false);
    if (!over && h.alive && Math.hypot(h.x - p.x, h.y - p.y) < 2.6 && ready(bot, 'bridge')) { p.dir = dock.d; sim.action(bot.i, 'bridge'); }
    return STILL;
  };
  const board = () => (crossing ? to(bot, (x, y) => isle(x, y), bad)
    : to(bot, (x, y) => D4.some(([dx, dy]) => sim.tile(x + dx, y + dy) === '_' && isle(x + dx * 3, y + dy * 3)) && Math.hypot(x + 0.5 - h.x, y + 0.5 - h.y) > 0.8 && Math.hypot(x + 0.5 - h.x, y + 0.5 - h.y) < 2.5, bad));
  if (ph.form === 'beam') {
    const rows = sim.ents.filter((q) => q.type === 'emitter').map((em) => { const v = DIRS[em.dir]; return { em, off: (x, y) => Math.abs((x - em.x - 0.5) * v[1]) + Math.abs((y - em.y - 0.5) * v[0]) }; });
    const clear = (x, y) => rows.every((r) => r.off(x + 0.5, y + 0.5) > 0.7), dist = (x, y) => Math.hypot(x + 0.5 - e.px, y + 0.5 - e.py);
    const inside = rows.find((r) => r.off(e.px, e.py) < 0.6);
    if (nova) {
      if (!isle(...here)) return sim.tile(...here) === '_' ? to(bot, (x, y) => isle(x, y), new Set()) : board();
      const lit = inside && inside.em.active;
      if (lit && !sim.frozen(e) && freeze(bot, e)) return STILL;
      const t = inside && sim.ents.find((q) => q.type === 'terminal' && inside.em.needs.includes(q.out));
      if (inside && !lit && ready(bot, 'link') && ready(bot, 'freeze') && sim.linkTarget(p) === t && Math.hypot(p.x - e.px, p.y - e.py) < 6.8 && rows.every((r) => r.off(h.x, h.y) > 0.6)) { sim.action(bot.i, 'link'); return STILL; }
      const T = sim.ents.filter((q) => q.type === 'terminal').sort((a, b) => Math.abs(a.y - e.py) + Math.abs(a.x - e.px) - Math.abs(b.y - e.py) - Math.abs(b.x - e.px))[0];
      return to(bot, (x, y) => isle(x, y) && Math.hypot(x - ax, y - ay) > 1.3 && Math.hypot(T.x - x, T.y - y) < 5.2 && [T].every((q) => sim.ents.every((z) => z.type !== 'terminal' || z === q || Math.hypot(z.x - x, z.y - y) > Math.hypot(q.x - x, q.y - y) + 0.5)), bad);
    }
    if (h.alive && !over) return ferry();
    // Ask är lockbetet: står på andra sidan strålens väg så att den måste gå igenom den
    const quay = (x, y) => Math.abs(x - ax) + Math.abs(y - ay) < 11; // nära ön, så att Nova når
    return to(bot, (x, y) => quay(x, y) && clear(x, y) && dist(x, y) > 2.6 && dist(x, y) < 7 && rows.some((r) => {
      const a = (x + 0.5 - r.em.x - 0.5) * DIRS[r.em.dir][1] + (y + 0.5 - r.em.y - 0.5) * DIRS[r.em.dir][0], b = (e.px - r.em.x - 0.5) * DIRS[r.em.dir][1] + (e.py - r.em.y - 0.5) * DIRS[r.em.dir][0];
      return Math.abs(a) < 3 && a * b <= 0.01;
    }), bad);
  }
  // Altaret: Ask bygger bron, Nova bär ljuset över, och Tråden går rakt genom hjärtat
  if (nova) {
    if (isle(...here) || sim.tile(...here) === '_') {
      const ok = (x, y) => isle(x, y) && Math.hypot(x - ax, y - ay) > 1.3 && distToLine([x + 0.5, y + 0.5, h.x, h.y], ax + 0.5, ay + 0.5) < 0.6 && Math.hypot(x + 0.5 - h.x, y + 0.5 - h.y) < 11.5;
      return to(bot, (x, y) => ok(x, y), bad);
    }
    return board();
  }
  if (isle(...here)) return to(bot, (x, y) => isle(x, y) && Math.hypot(x - ax, y - ay) > 1.3 && distToLine([x + 0.5, y + 0.5, h.x, h.y], ax + 0.5, ay + 0.5) < 0.6, bad);
  return ferry();
}

const PLANS = { thorn, rime, clock, sundered, unlit };
// null = ingen särskild plan just nu, boten följer spelaren som vanligt
export function duel(bot, e, bad) {
  const plan = PLANS[e.kind] || FOES[e.kind]?.plan;
  return plan ? plan(bot, e, bad) : null;
}
export { handCells };
