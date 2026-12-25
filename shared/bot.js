// Bot-medspelare för övningsläget. Boten styr den figur som spelaren inte styr.
// Den följer efter spelaren, går dit spelaren pingar och använder sina förmågor på begäran.
// Den tar också några egna beslut: undviker strålar och väktare, tänder lyktan vid skuggolv,
// fryser väktare som kommer för nära och går till en utgång när spelaren står på en.
import { DIRS, SPEED, ABILITIES, distToLine } from './sim.js';
import { BOSSES } from './bosses.js';
import { duel, bossDanger, handCells } from './duel.js';

const DIR_LIST = Object.values(DIRS);
const key = (x, y) => x + ',' + y;
const AIMED = new Set(['bridge', 'magnet', 'freeze', 'toss', 'dash', 'spark', 'smash', 'carry']);
const PUSHABLE = new Set(['block', 'crate']);
const USABLE = new Set(['lever', 'mirror', 'terminal', 'dial', 'lamp', 'bell']);

export class Bot {
  constructor(sim, i) {
    this.sim = sim;
    this.i = i;
    this.mode = 'follow'; // follow | goto | hold | push | use | exit
    this.goal = null; // [x, y]
    this.task = null; // { ent, dir } för knuff och användning
    this.autoLantern = true;
    this.thinkT = 0;
    this.out = []; // meddelanden till gränssnittet: { k: 'emote' | 'say', ... }
  }

  get p() { return this.sim.players[this.i]; }
  get human() { return this.sim.players[1 - this.i]; }

  say(text) { this.out.push({ k: 'say', text }); }
  emote(e) { this.out.push({ k: 'emote', e }); }
  take() { const o = this.out; this.out = []; return o; }

  // ---------- Order från spelaren ----------
  follow() { this.mode = 'follow'; this.goal = null; this.task = null; this.emote('ok'); }
  wait() {
    const p = this.p;
    this.mode = 'hold'; this.goal = [Math.floor(p.x), Math.floor(p.y)]; this.task = null;
    this.emote('wait');
  }
  goto(x, y) { this.mode = 'goto'; this.goal = [x, y]; this.task = null; }
  toggleFollow() { if (this.mode === 'follow') this.wait(); else this.follow(); }

  // En ping på en ruta: gå dit, knuffa blocket, dra i spaken osv. beroende på vad som finns där.
  pingAt(wx, wy) {
    const sim = this.sim, p = this.p, h = this.human;
    const x = Math.floor(wx), y = Math.floor(wy);
    if (x < 0 || y < 0 || x >= sim.w || y >= sim.h) return;
    if (p.alive && Math.floor(p.x) === x && Math.floor(p.y) === y) return this.wait();
    if (h.alive && Math.floor(h.x) === x && Math.floor(h.y) === y) return this.follow();
    const e = sim.entAt(x, y);
    if (e && PUSHABLE.has(e.type)) {
      if (sim.has(p, 'carry')) {
        if (p.carry) return this.say('My arms are full. Tell me where to put this one down first.');
        this.mode = 'use'; this.task = { ent: e }; this.goal = null;
        return this.emote('go');
      }
      if (!sim.has(p, 'push')) return this.say(p.role === 'nova' ? 'I can’t move blocks. Only Ask can do that.' : 'It is too heavy to move without the right tool.');
      this.mode = 'push'; this.task = { ent: e }; this.goal = null;
      return this.emote('go');
    }
    if (e && USABLE.has(e.type)) {
      if (e.type === 'terminal' && !sim.has(p, 'link')) return this.say('Terminals can only be woken with Nova’s Link.');
      if (e.type === 'lamp' && e.role && e.role !== sim.colour(p) && !sim.has(p, 'mask')) return this.say('That lamp only answers to you.');
      if (e.type === 'mirror' && (e.fixed || e.rotating > 0)) return this.say('That mirror can’t be turned.');
      this.mode = 'use'; this.task = { ent: e, done: false }; this.goal = null;
      return this.emote('go');
    }
    const t = sim.tile(x, y);
    if (e && ((e.type === 'brittle' && sim.has(p, 'smash')) || (e.type === 'brazier' && sim.has(p, 'spark')))) {
      this.mode = 'use'; this.task = { ent: e }; this.goal = null;
      return this.emote('go');
    }
    if (e && e.type === 'pillar' && sim.has(p, 'stomp')) return this.ability('stomp');
    if (e && e.type === 'brittle') return this.say(p.role === 'nova' ? 'That wall is cracked. You could smash it.' : 'That wall is cracked, but I need the hammer for it.');
    if (t === '_' && p.carry && sim.canPut(x, y)) {
      this.mode = 'use'; this.task = { put: [x, y] }; this.goal = null;
      return this.emote('go');
    }
    if (t === '#' || t === 'G') return this.say('I can’t go there.');
    this.mode = 'goto'; this.goal = [x, y]; this.task = null;
    this.emote('go');
  }

  // Förmågor på begäran. Riktade förmågor väljer själva den riktning där de gör nytta.
  ability(a) {
    const sim = this.sim, p = this.p;
    if (!p.alive) return;
    if (a === 'interact') {
      if (sim.interactTarget(p)) sim.action(this.i, 'interact');
      else this.say('I can’t reach anything from here. Ping a lever or mirror and I’ll go there.');
      return;
    }
    if (!sim.has(p, a)) return;
    if (ABILITIES[a].toggle) {
      sim.action(this.i, a);
      if (a === 'lantern') this.autoLantern = p.lantern; // släcker spelaren lyktan tänder boten den inte själv igen
      return;
    }
    if ((p.cd[a] || 0) > sim.time) return this.say(`${ABILITIES[a].name} is still recharging.`);
    if (AIMED.has(a)) {
      const d = this.bestDir(a);
      if (!d) return this.say(FAIL[a]);
      p.dir = d;
    }
    const before = p.cd[a] || 0;
    if (a === 'dash') this.came = key(Math.floor(p.x), Math.floor(p.y));
    sim.action(this.i, a);
    if ((p.cd[a] || 0) === before) this.say(FAIL[a]);
  }

  bestDir(a) {
    const sim = this.sim, p = this.p, h = this.human;
    const saved = p.dir;
    let best = null, bs = -Infinity;
    for (const d of DIR_LIST) {
      p.dir = d;
      let s = -Infinity;
      if (a === 'bridge') {
        const t = sim.bridgeTiles(p);
        if (t.length) {
          // Föredra riktningen mot spelaren eller dit spelaren tittar
          const [lx, ly] = t[t.length - 1];
          s = t.length * 2 - Math.hypot(lx + 0.5 - h.x, ly + 0.5 - h.y) * 0.5;
          // En bro som leder till golv är bättre än en som slutar i avgrunden
          const nx = lx + d[0], ny = ly + d[1];
          if (sim.tile(nx, ny) !== '_' && sim.tile(nx, ny) !== '#') s += 6;
        }
      } else if (a === 'magnet') {
        const e = sim.magnetTarget(p);
        if (e) s = 10 - Math.hypot(e.x + 0.5 - p.x, e.y + 0.5 - p.y);
      } else if (a === 'freeze') {
        const e = sim.freezeTarget(p);
        if (e) { const [ex, ey] = sim.entPos(e); s = 10 - Math.hypot(ex - p.x, ey - p.y);
          // Väktare bara om de är nära spelaren, annars är speglar och tidsdörrar troligare det man vill frysa
          if (e.type === 'sentry') s += Math.hypot(ex - h.x, ey - h.y) < 3 ? 3 : -4; }
      } else if (a === 'toss' || a === 'dash') {
        // Helst dit den som flyger inte kan gå själv
        const to = a === 'toss' ? sim.tossSpot(p) : sim.dashSpot(p), who = a === 'toss' ? h : p;
        if (to) s = Math.hypot(to.x + 0.5 - who.x, to.y + 0.5 - who.y) + (this.walkable(who, to.x, to.y) ? 0 : 10) + (d === saved ? 0.5 : 0) - (this.came === key(to.x, to.y) ? 5 : 0);
      } else if (a === 'spark') {
        const r = sim.sparkPath(p);
        if (r.hit) s = 10 - (r.hit.active ? 5 : 0) - r.pts.length * 0.1;
      } else if (a === 'smash') { if (sim.smashTarget(p)) s = 1; }
      else if (a === 'carry') {
        const to = sim.carryTarget(p);
        if (to) {
          s = d === saved ? 0.5 : 0;
          const plate = sim.ents.some((e) => e.type === 'plate' && e.x === to.x && e.y === to.y);
          if (!p.carry) s -= plate ? 3 : 0;
          else s += sim.tile(to.x, to.y) === '_' ? 9 : plate ? 8 : sim.beams.some((b) => b.cells.some(([x, y]) => x === to.x && y === to.y)) ? 7 : 0;
        }
      }
      if (s > bs) { bs = s; best = d; }
    }
    p.dir = saved;
    return bs > -Infinity ? best : null;
  }

  // Kan spelaren gå dit på egen hand just nu?
  walkable(who, tx, ty) {
    const seen = new Set([key(Math.floor(who.x), Math.floor(who.y))]), q = [[Math.floor(who.x), Math.floor(who.y)]];
    for (const [x, y] of q) {
      if (x === tx && y === ty) return true;
      for (const [dx, dy] of DIR_LIST) { const k = key(x + dx, y + dy); if (!seen.has(k) && this.sim.canEnter(x + dx, y + dy, who)) { seen.add(k); q.push([x + dx, y + dy]); } }
    }
    return false;
  }

  // Med prismat i en stråle: vänd den mot en mottagare som är släckt, annars dit den gör minst skada
  bend() {
    const sim = this.sim, p = this.p, x = Math.floor(p.x), y = Math.floor(p.y);
    const em = sim.ents.find((e) => e.type === 'emitter' && e.active && sim.traceBeam(e, new Set()).cells.some((c) => c[0] === x && c[1] === y));
    if (!em) return;
    const h = this.human, saved = p.dir;
    let best = saved, bs = -Infinity;
    for (const d of DIR_LIST) {
      p.dir = d;
      const b = sim.traceBeam(em, new Set()), end = b.pts[b.pts.length - 1];
      let s = -b.cells.length * 0.1 + (d === saved ? 0.05 : 0);
      if (sim.ents.some((e) => e.type === 'receiver' && !e.active && Math.hypot(e.x + 0.5 - end[0], e.y + 0.5 - end[1]) < 0.7)) s += 20;
      if (b.cells.some((c) => c[0] === Math.floor(h.x) && c[1] === Math.floor(h.y))) s -= 40;
      if (s > bs) { bs = s; best = d; }
    }
    p.dir = best;
  }

  // Ingen väg dit, men kanske med ett par rusningar? Går till rutan där nästa rusning börjar.
  leap(goal, bad) {
    const sim = this.sim, p = this.p, here = [Math.floor(p.x), Math.floor(p.y)];
    if (!sim.has(p, 'dash')) return null;
    const seen = new Set([key(...here)]), q = [[...here, null]]; // [x, y, den första rusningen]
    for (const [x, y, first] of q) {
      if (goal(x, y)) {
        if (!first) return null;
        if (first.x === here[0] && first.y === here[1]) {
          if ((p.cd.dash || 0) > sim.time || Math.hypot(here[0] + 0.5 - p.x, here[1] + 0.5 - p.y) > 0.2) return this.center(here);
          p.dir = first.d;
          const want = this.goal;
          sim.action(this.i, 'dash');
          this.jumps = p.jumps; this.mode = 'goto'; this.goal = want; // rusningen är en del av vägen
          return [0, 0];
        }
        const path = this.search((a, b) => a === first.x && b === first.y, bad);
        return path && path.length > 1 ? this.steer(path[1]) : null;
      }
      for (const d of DIR_LIST) {
        const a = x + d[0], b = y + d[1];
        if (!seen.has(key(a, b)) && this.passable(a, b, bad)) { seen.add(key(a, b)); q.push([a, b, first]); }
      }
      for (const d of DIR_LIST) {
        const to = sim.dashSpot({ ...p, x: x + 0.5, y: y + 0.5, dir: d });
        if (to && !seen.has(key(to.x, to.y)) && !bad.has(key(to.x, to.y))) { seen.add(key(to.x, to.y)); q.push([to.x, to.y, first || { x, y, d }]); }
      }
    }
    return null;
  }

  // Ingen väg dit, men med slöjan eller masken på? Går fram till hindret och använder kraften där.
  slip(goal, bad) {
    const sim = this.sim, p = this.p;
    for (const [a, field] of [['phase', 'ghost'], ['mask', 'mask']]) {
      if (!sim.has(p, a)) continue;
      const was = p[field];
      p[field] = sim.time + 1;
      const path = this.search(goal, bad);
      p[field] = was;
      if (!path || path.length < 2) continue;
      const k = path.findIndex(([x, y], i) => i > 0 && !this.passable(x, y, bad));
      if (k !== 1) return this.steer(path[1]);
      if ((p.cd[a] || 0) <= sim.time) sim.action(this.i, a);
      return this.center(path[0]);
    }
    return null;
  }

  // ---------- Vägval ----------
  hazards() {
    const sim = this.sim, bad = sim.floorHazards(this.p, new Set());
    if (!this.p.prism && !this.p.shield) for (const b of sim.beams) for (const [x, y] of b.cells) bad.add(key(x, y));
    for (const e of sim.ents) {
      if (e.type !== 'sentry' || e.removed || sim.frozen(e)) continue;
      // Snabba väktare: räkna även med var de är om en liten stund
      const len = Math.hypot(e.bx - e.ax, e.by - e.ay);
      let es = e.s, sd = e.sd;
      for (let t = 0; t <= (e.speed > 2.3 ? 0.3 : 0); t += 0.15) {
        const ex = e.ax + (e.bx - e.ax) * es + 0.5, ey = e.ay + (e.by - e.ay) * es + 0.5;
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
          const x = Math.floor(ex) + dx, y = Math.floor(ey) + dy;
          if (Math.hypot(x + 0.5 - ex, y + 0.5 - ey) < 1.0) bad.add(key(x, y));
        }
        if (len > 0) { es += (sd * e.speed * 0.15) / len; if (es >= 1) { es = 1; sd = -1; } else if (es <= 0) { es = 0; sd = 1; } }
      }
    }
    for (const e of sim.ents) {
      if ((e.type !== 'shade' && e.type !== 'boss') || !sim.present(e) || sim.frozen(e)) continue;
      if (e.type === 'shade' ? !e.awake : e.mode === 'stun' || e.mode === 'sleep') continue;
      if (this.heedless && e.type === 'boss') { // bara i tools/curve.mjs: en spelare som inte ser attackerna, men inte går rakt in i bossen
        for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) if (Math.hypot(Math.floor(e.px) + dx + 0.5 - e.px, Math.floor(e.py) + dy + 0.5 - e.py) < 1.5) bad.add(key(Math.floor(e.px) + dx, Math.floor(e.py) + dy));
        continue;
      }
      if (BOSSES[e.kind] && !bossDanger(sim, e, bad, this.p)) continue;
      const R = e.type === 'boss' ? 2.1 : 1.35, n = Math.ceil(R);
      for (let dy = -n; dy <= n; dy++) for (let dx = -n; dx <= n; dx++) {
        const x = Math.floor(e.px) + dx, y = Math.floor(e.py) + dy;
        if (Math.hypot(x + 0.5 - e.px, y + 0.5 - e.py) < R) bad.add(key(x, y));
      }
      if (e.mode === 'aim' || e.mode === 'dash') {
        // Kliv ur banan när bossen siktar
        for (let y = 0; y < sim.h; y++) for (let x = 0; x < sim.w; x++) if (distToLine([e.px, e.py, e.tx, e.ty], x + 0.5, y + 0.5) < 1.5) bad.add(key(x, y));
      }
    }
    return bad;
  }

  // Det Tråden borde träffa just nu: en vaken skugga, bossens skal (via en kristall) eller bossen
  quarry() {
    const sim = this.sim, p = this.p, h = this.human;
    const b = sim.boss;
    let best = null, bd = 8;
    for (const e of sim.ents) {
      if (e.type !== 'shade' || !sim.present(e) || !e.awake || sim.frozen(e)) continue;
      const d = Math.min(Math.hypot(e.px - p.x, e.py - p.y), Math.hypot(e.px - h.x, e.py - h.y));
      if (d < bd) { bd = d; best = [e.px, e.py]; }
    }
    if (best && (bd < 5 || !b)) return best;
    if (b && b.mode !== 'dead' && b.mode !== 'sleep') {
      if (b.shut) {
        const need = b.phases[b.layer].shield;
        const c = sim.ents.find((e) => e.type === 'crystal' && !e.active && need.includes(e.out));
        if (c) return [c.x + 0.5, c.y + 0.5];
      }
      return [b.px, b.py];
    }
    return best;
  }

  // Gå dit där Tråden till medspelaren korsar målet
  engage([qx, qy], bad) {
    const sim = this.sim, p = this.p;
    let h = this.human;
    // Står båda på samma ställe går de åt var sitt håll
    if (Math.hypot(h.x - p.x, h.y - p.y) < 0.8) h = { x: h.x + (this.i ? -1.5 : 1.5), y: h.y };
    const hit = (x, y) => Math.hypot(x - qx, y - qy) > 1.2 && Math.hypot(x - h.x, y - h.y) < 11 && distToLine([x, y, h.x, h.y], qx, qy) < 0.4 && sim.clearLine(x, y, h.x, h.y);
    if (hit(p.x, p.y) && !bad.has(key(Math.floor(p.x), Math.floor(p.y)))) return [0, 0];
    let path = this.search((x, y) => hit(x + 0.5, y + 0.5), bad, 400);
    if (!path) {
      const d = Math.hypot(qx - h.x, qy - h.y) || 1;
      const wx = qx + ((qx - h.x) / d) * 3, wy = qy + ((qy - h.y) / d) * 3;
      path = this.search((x, y) => Math.hypot(x + 0.5 - wx, y + 0.5 - wy) < 1.6, bad, 400);
    }
    return path && path.length > 1 ? this.steer(path[1]) : [0, 0];
  }

  passable(x, y, bad) {
    const sim = this.sim;
    if (bad.has(key(x, y)) || sim.avoid(this.p, x, y, this.goal)) return false;
    if (sim.canEnter(x, y, this.p)) {
      // Undvik broar som snart försvinner
      if (sim.tile(x, y) === '_') {
        for (const b of sim.bridges) if (b.tiles.some((t) => t[0] === x && t[1] === y) && b.until - sim.time < 1.2) return false;
      }
      return true;
    }
    // Med tänd lykta lyser boten själv upp skuggolvet framför sig
    return this.p.lantern && this.sim.tile(x, y) === ':' && !sim.solidAt(x, y);
  }

  // Bredden-först från botens ruta. Returnerar vägen till den första ruta som uppfyller goal().
  search(goal, bad, limit = 4000) {
    const p = this.p, sim = this.sim;
    const sx = Math.floor(p.x), sy = Math.floor(p.y);
    if (sim.entering(p)) return [[sx, sy], [sx, sy]]; // halvvägs in i en portal: gå klart
    const prev = new Map([[key(sx, sy), null]]);
    const q = [[sx, sy]];
    let n = 0;
    while (q.length && n++ < limit) {
      const [x, y] = q.shift();
      if (goal(x, y)) {
        const path = [];
        let c = [x, y];
        while (c) { path.push(c); c = prev.get(key(c[0], c[1])); }
        return path.reverse();
      }
      for (const [dx, dy] of DIR_LIST) {
        const nx = x + dx, ny = y + dy, k = key(nx, ny);
        if (prev.has(k) || !this.passable(nx, ny, bad)) continue;
        prev.set(k, [x, y]);
        // En öppen portal för vidare till sin tvilling
        const to = sim.portalAt(nx, ny);
        if (!to) q.push([nx, ny]);
        else if (!prev.has(key(to.x, to.y))) { prev.set(key(to.x, to.y), [nx, ny]); q.push([to.x, to.y]); }
      }
    }
    return null;
  }

  // Ingen väg dit, men kanske med en bro? Går till kanten, bygger bron och svarar med styrningen (null = går inte).
  crossing(goal, bad) {
    const real = this.sim.lit;
    this.sim.lit = () => true; // skuggolvet på andra sidan kan medspelaren lysa upp
    try { return this.cross(goal, bad); } finally { this.sim.lit = real; }
  }
  cross(goal, bad) {
    const sim = this.sim, p = this.p, here = [Math.floor(p.x), Math.floor(p.y)];
    if (!sim.has(p, 'bridge') || sim.tile(...here) === '_') return null;
    const prev = new Map([[key(...here), null]]), q = [[...here, 0, null]]; // [x, y, antal broar, den första bron]
    for (const [x, y, n, first] of q) {
      if (goal(x, y)) {
        if (!first) return null;
        if (first.x === here[0] && first.y === here[1]) {
          if ((p.cd.bridge || 0) > sim.time || Math.hypot(here[0] + 0.5 - p.x, here[1] + 0.5 - p.y) > 0.3) return this.center(here);
          p.dir = first.d;
          sim.action(this.i, 'bridge');
          return [0, 0];
        }
        const path = this.search((a, b) => a === first.x && b === first.y, bad);
        return path && path.length > 1 ? this.steer(path[1]) : null;
      }
      for (const d of DIR_LIST) {
        const a = x + d[0], b = y + d[1];
        if (!prev.has(key(a, b)) && this.passable(a, b, bad)) { prev.set(key(a, b), 1); q.push([a, b, n, first]); }
        let k = 1;
        while (k <= ABILITIES.bridge.length && sim.tile(x + d[0] * k, y + d[1] * k) === '_' && !(k > 1 && goal(x + d[0] * k, y + d[1] * k))) k++; // målet kan vara ute på själva bron
        const tx = x + d[0] * k, ty = y + d[1] * k;
        if (k < 2 || n > 2 || prev.has(key(tx, ty)) || !(this.passable(tx, ty, bad) || goal(tx, ty))) continue;
        prev.set(key(tx, ty), 1); q.push([tx, ty, n + 1, first || { x, y, d }]);
      }
    }
    return null;
  }

  // Ett steg mot en plats som kanske inte går att nå: till den närmaste rutan som går
  approach(x, y) {
    let best = null, bd = Infinity;
    this.search((a, b) => { const d = Math.hypot(a - x, b - y); if (d < bd) { bd = d; best = [a, b]; } return false; }, this.hazards());
    const path = best && this.search((a, b) => a === best[0] && b === best[1], this.hazards());
    return path && path.length > 1 ? this.steer(path[1]) : [0, 0];
  }

  // Som search, men räknar släckt skuggolv som gångbart: boten vet var vägen går även innan ljuset är där
  searchDark(goal, bad) {
    const sim = this.sim, real = sim.lit;
    sim.lit = () => true;
    try { return this.search(goal, bad); } finally { sim.lit = real; }
  }

  // ---------- Varje bildruta ----------
  // Returnerar styrspakens riktning [mx, my] för boten.
  update(dt) {
    const sim = this.sim, p = this.p, h = this.human;
    if (!p.alive || sim.complete) return [0, 0];
    // Kastad, indragen eller bytt till en annan plats: stanna där
    if (p.jumps !== this.jumps) { this.jumps = p.jumps; if (this.mode === 'hold' || this.mode === 'goto') { this.mode = 'hold'; this.goal = [Math.floor(p.x), Math.floor(p.y)]; } }
    if (p.prism) this.bend();
    // Hur länge boten velat någonstans utan att komma vidare
    const wants = this.mode === 'follow' ? h.alive && Math.hypot(h.x - p.x, h.y - p.y) > 2.5 : !!this.goal && Math.hypot(this.goal[0] + 0.5 - p.x, this.goal[1] + 0.5 - p.y) > 0.8;
    if (!wants || !this.mark || Math.hypot(this.mark[0] - p.x, this.mark[1] - p.y) > 2.5) { this.mark = [p.x, p.y]; this.stuckT = 0; } else this.stuckT += dt;
    this.autoAbilities();
    const bad = this.hazards();
    const here = [Math.floor(p.x), Math.floor(p.y)];

    // Står boten i fara: gå till närmaste säkra ruta först
    if (bad.has(key(...here))) {
      const path = this.search((x, y) => !bad.has(key(x, y)), sim.boss?.kind === 'clock' && sim.boss.mode === 'chase' ? handCells(sim, sim.boss) : new Set());
      if (path && path.length > 1) return this.steer(path[1]);
    }

    // Spelaren står på en utgång: gå till en ledig utgång
    const hOnExit = h.alive && sim.tile(Math.floor(h.x), Math.floor(h.y)) === 'E';
    if (hOnExit && this.mode !== 'push' && this.mode !== 'use') {
      if (sim.tile(...here) === 'E') return this.center(here);
      const path = this.search((x, y) => sim.tile(x, y) === 'E' && !(Math.floor(h.x) === x && Math.floor(h.y) === y), bad);
      if (path && path.length > 1) return this.steer(path[1]);
    }

    switch (this.mode) {
      case 'follow': {
        const own = sim.boss && BOSSES[sim.boss.kind] && sim.boss.mode !== 'sleep' && sim.boss.mode !== 'dead'; // bossen har en egen taktik
        const v = own && duel(this, sim.boss, bad);
        if (v) return v;
        const q = !own && h.alive && this.quarry();
        if (q) return this.engage(q, bad);
        const d = Math.hypot(h.x - p.x, h.y - p.y);
        if (!h.alive || d < 1.4) return [0, 0];
        const hx = Math.floor(h.x), hy = Math.floor(h.y);
        const path = this.search((x, y) => Math.abs(x - hx) + Math.abs(y - hy) <= 1 && Math.hypot(x + 0.5 - h.x, y + 0.5 - h.y) < 1.5, bad);
        // Spelaren är redan över på andra sidan: kom efter på en egen bro
        if (!path) return (this.stuckT > 1 && !own && this.crossing((x, y) => x === hx && y === hy, bad)) || [0, 0];
        if (path.length === 1) return d > 1.6 ? this.toward(h.x, h.y, 0.7) : [0, 0];
        return this.steer(path[1]);
      }
      case 'goto': case 'hold': {
        const [gx, gy] = this.goal;
        if (here[0] === gx && here[1] === gy) { this.mode = 'hold'; return this.center(here); }
        const path = this.search((x, y) => x === gx && y === gy, bad);
        if (!path) {
          const there = (x, y) => x === gx && y === gy, over = this.mode === 'goto' && (this.crossing(there, bad) || this.slip(there, bad) || this.leap(there, bad));
          if (over) return over;
          // Bara en stråle i vägen? Med prismat eller skölden går det bra
          for (const a of ['prism', 'shield']) if (this.mode === 'goto' && sim.has(p, a) && !p[a] && this.search(there, sim.floorHazards(p, new Set()))) { sim.action(this.i, a); return [0, 0]; }
          if (this.mode === 'goto') { this.thinkT += dt; if (this.thinkT > 1.5) { this.thinkT = 0; this.say('I can’t get there right now. I’ll go as soon as the way opens.'); this.mode = 'hold'; } }
          return [0, 0];
        }
        this.thinkT = 0;
        return this.steer(path[1]);
      }
      case 'push': return this.doPush(bad, here);
      case 'use': return this.doUse(bad, here);
    }
    return [0, 0];
  }

  doPush(bad, here) {
    const sim = this.sim, e = this.task.ent, p = this.p;
    if (e.removed) { this.task = null; this.mode = 'hold'; this.goal = here; return [0, 0]; }
    if (this.task.from && (e.x !== this.task.from[0] || e.y !== this.task.from[1])) {
      // Knuffat ett steg: stanna kvar och vänta på nästa order
      this.mode = 'hold'; this.goal = here; this.task = null;
      return [0, 0];
    }
    if (this.task.dir) {
      const [dx, dy] = this.task.dir;
      const sx = e.x - dx, sy = e.y - dy;
      if (here[0] === sx && here[1] === sy) {
        // Rätta in sig mot blockets mitt och gå rakt in i det
        const off = dx ? (sy + 0.5 - p.y) : (sx + 0.5 - p.x);
        this.task.t = (this.task.t || 0) + 1 / 60;
        if (this.task.t > 3) { this.say('The block won’t move.'); this.mode = 'hold'; this.goal = here; this.task = null; return [0, 0]; }
        return dx ? [dx, off * 4] : [off * 4, dy];
      }
    }
    // Välj sida: den närmaste rutan bredvid blocket där blocket har plats att glida åt andra hållet
    const ok = new Map();
    for (const d of DIR_LIST) {
      const sx = e.x - d[0], sy = e.y - d[1], tx = e.x + d[0], ty = e.y + d[1];
      const t = sim.tile(tx, ty);
      if (t === '#' || t === 'G' || t === ':' || sim.solidAt(tx, ty)) continue;
      if (sim.entAt(tx, ty, (o) => o.type === 'door')?.open === false) continue;
      ok.set(key(sx, sy), d);
    }
    const path = this.search((x, y) => ok.has(key(x, y)), bad);
    if (!path) { this.say('I can’t get at that block to push it.'); this.mode = 'hold'; this.goal = here; this.task = null; return [0, 0]; }
    const end = path[path.length - 1];
    this.task.dir = ok.get(key(...end));
    this.task.from = [e.x, e.y];
    this.task.t = 0;
    if (path.length === 1) return this.center(here);
    return this.steer(path[1]);
  }

  // Går till en ruta där kraften når målet, siktar och använder den
  doGift(a, ok, face, bad, here) {
    const sim = this.sim, p = this.p, done = (text) => { if (text) this.say(text); this.mode = 'hold'; this.goal = here; this.task = null; return [0, 0]; };
    if (ok(...here)) {
      if (Math.hypot(here[0] + 0.5 - p.x, here[1] + 0.5 - p.y) > 0.1) return this.center(here);
      if ((p.cd[a] || 0) > sim.time) return [0, 0];
      p.dir = face(...here);
      sim.action(this.i, a);
      return done();
    }
    const path = this.search(ok, bad);
    return path && path.length > 1 ? this.steer(path[1]) : done('I can’t get there.');
  }

  doUse(bad, here) {
    const sim = this.sim, e = this.task.ent, p = this.p;
    const [ex, ey] = this.task.put || [e.x, e.y], beside = (x, y) => Math.abs(x - ex) + Math.abs(y - ey) === 1, to = (x, y) => [ex - x, ey - y];
    if (this.task.put) return this.doGift('carry', beside, to, bad, here);
    if (e.type === 'brittle') return this.doGift('smash', beside, to, bad, here);
    if (PUSHABLE.has(e.type)) return this.doGift('carry', beside, to, bad, here);
    if (e.type === 'brazier') {
      const aim = (x, y) => { const q = { x: x + 0.5, y: y + 0.5 }; return DIR_LIST.find((d) => sim.sparkPath({ ...q, dir: d }).hit === e); };
      return this.doGift('spark', aim, aim, bad, here);
    }
    if (e.type === 'terminal') {
      const d = Math.hypot(e.x + 0.5 - p.x, e.y + 0.5 - p.y);
      if (d <= ABILITIES.link.range - 0.3) {
        if ((p.cd.link || 0) <= sim.time) { sim.action(this.i, 'link'); this.mode = 'hold'; this.goal = here; this.task = null; }
        return [0, 0];
      }
      const path = this.search((x, y) => Math.hypot(e.x - x, e.y - y) <= ABILITIES.link.range - 1, bad);
      if (!path) { this.say('I can’t get close to the terminal.'); this.mode = 'hold'; this.goal = here; this.task = null; return [0, 0]; }
      return path.length > 1 ? this.steer(path[1]) : [0, 0];
    }
    if (sim.interactTarget(p) === e) {
      sim.action(this.i, 'interact');
      this.mode = 'hold'; this.goal = here; this.task = null;
      return [0, 0];
    }
    const path = this.search((x, y) => Math.abs(x - e.x) + Math.abs(y - e.y) === 1, bad);
    if (!path) { this.say('I can’t get there.'); this.mode = 'hold'; this.goal = here; this.task = null; return [0, 0]; }
    if (path.length === 1) return this.toward(e.x + 0.5, e.y + 0.5, 0.5);
    return this.steer(path[1]);
  }

  autoAbilities() {
    const sim = this.sim, p = this.p, h = this.human;
    if (sim.has(p, 'lantern') && this.autoLantern && !p.lantern) {
      const near = (q) => {
        for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) if (sim.tile(Math.floor(q.x) + dx, Math.floor(q.y) + dy) === ':') return true;
        return false;
      };
      if (near(p) || (h.alive && near(h))) sim.action(this.i, 'lantern');
    }
    // Frys en väktare som är på väg in i spelaren
    if (sim.has(p, 'freeze') && (p.cd.freeze || 0) <= sim.time) {
      // Den som står närmast målet först: den bakom ryggen är redan passerad
      const [gx, gy] = this.goal || [h.x, h.y], far = (e) => Math.hypot(e.x - gx, e.y - gy);
      for (const e of sim.ents.filter((q) => q.type === 'sentry').sort((a, b) => far(a) - far(b))) {
        if (sim.frozen(e) || (this.goal && Math.hypot(e.px - gx, e.py - gy) > Math.hypot(p.x - gx, p.y - gy) + 0.6)) continue;
        // Bara när väktaren håller på att träffa spelaren; boten själv går undan på egen hand
        // ... eller när boten själv inte kommit förbi den på en stund
        const close = (h.alive && this.threat(e, h)) || (this.stuckT > 1.5 && Math.hypot(e.px - p.x, e.py - p.y) < 2.2);
        if (!close || Math.hypot(e.px - p.x, e.py - p.y) > ABILITIES.freeze.range || !sim.los(p.x, p.y, e.px, e.py)) continue;
        const saved = p.dir;
        for (const d of DIR_LIST) { p.dir = d; if (sim.freezeTarget(p) === e) break; }
        if (sim.freezeTarget(p) === e) { sim.action(this.i, 'freeze'); this.say('I froze the sentry!'); }
        else p.dir = saved;
        break;
      }
    }
  }

  // Förutsäger väktarens och spelarens väg en kort stund framåt
  threat(e, h) {
    const len = Math.hypot(e.bx - e.ax, e.by - e.ay);
    let es = e.s, sd = e.sd;
    const hl = Math.hypot(h.mx, h.my) || 1;
    for (let t = 0; t <= 0.8; t += 0.05) {
      const ex = e.ax + (e.bx - e.ax) * es + 0.5, ey = e.ay + (e.by - e.ay) * es + 0.5;
      const hx = h.x + (h.mx / Math.max(1, hl)) * SPEED * t, hy = h.y + (h.my / Math.max(1, hl)) * SPEED * t;
      if (Math.hypot(ex - hx, ey - hy) < 0.8) return true;
      if (len > 0) {
        es += (sd * e.speed * 0.05) / len;
        if (es >= 1) { es = 1; sd = -1; } else if (es <= 0) { es = 0; sd = 1; }
      }
    }
    return false;
  }

  // ---------- Styrning ----------
  steer([nx, ny]) { return this.toward(nx + 0.5, ny + 0.5, 0); }
  center([x, y]) {
    const p = this.p, dx = x + 0.5 - p.x, dy = y + 0.5 - p.y;
    if (Math.hypot(dx, dy) < 0.06) return [0, 0];
    return this.toward(x + 0.5, y + 0.5, 0);
  }
  toward(tx, ty, stop) {
    const p = this.p, dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    if (d <= stop || d < 0.001) return [0, 0];
    const k = Math.min(1, d / (SPEED / 60));
    return [(dx / d) * k, (dy / d) * k];
  }
}

const FAIL = {
  bridge: 'There is no pit next to me to bridge.',
  magnet: 'I don’t see a metal crate in a straight line.',
  freeze: 'There is nothing to freeze nearby.',
  link: 'No terminal in range.',
  swap: 'We can only swap while the Thread between us is whole.',
  recall: 'Something is standing on my mark.',
  spark: 'I can’t see a brazier in a straight line from here.',
  toss: 'Stand next to me, and I need somewhere to throw you.',
  reel: 'I can only reel you in while the Thread between us is whole.',
  carry: 'There is nothing to lift here, or no room to put it down.',
  smash: 'There is no cracked wall next to me.',
  stomp: 'There are no pillars nearby.',
  dash: 'There is nowhere to dash from here.',
};
