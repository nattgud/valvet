// Äventyrets bossar. Var och en följer sina egna regler och kräver sin egen taktik:
// De som är byggda kring en världs två krafter ligger i foes.js. Här är de första fem:
//   thorn    Mother Thorn       rotad i marken. Knuffa stenar över hennes källor (Force), som bara öppnar sig i lyktans ljus.
//   rime     The Rime King      går inte att skada när han är mjuk. Frys honom och dra en järnlåda genom honom.
//   clock    The Great Hand     en svepande visare. Länka rätt terminal, bygg bron till navet, vrid om nyckeln.
//   sundered The Sundered       två halvor som stöter bort varandra. Magneten slår ihop dem, lyktan gör dem fasta, Tråden binder dem.
//   unlit    The Unlit          bär fem gamla fienders ansikten, ett i taget, med deras salar och krafter (finale() i adventure.js).
//                               Sedan står mörkret självt kvar: elden, och altaret där Tråden tänder alla glöder.
// Den gamla sorten ('warden') finns kvar för baneditorn och ligger i sim.js.
import { distToLine, DIRS, ROLES } from './sim.js';
import { FOES } from './foes.js';

export const HUB_R = 1.9;   // så nära mitten når visaren inte
export const HAND_R = 8.7;  // så långt ut når den
const OPEN_T = 8;           // sekunder som urets hölje står öppet efter en länk
const CLASP_R = 2.6;       // så nära måste en dragen halva komma den andra för att de ska fastna
const BEAM_T = 5;           // sekunder som en laser brinner i den sista striden

const crates = (sim) => sim.ents.filter((e) => e.type === 'crate' && !e.removed);
const hub = (e) => [e.x + 0.5, e.y + 0.5];

// Ett lager är brutet: bossen vacklar, eller dör om det var det sista
function strike(sim, e) {
  e.bind = 0; e.layer++; e.modeT = 0; e.frozenUntil = 0;
  e.mode = e.layer >= e.phases.length ? 'dead' : 'stun';
  // När mörkret faller fylls avgrunden runt altaret, så att ingen blir kvar där ute
  if (e.mode === 'dead' && e.altar) for (let y = 0; y < sim.h; y++) for (let x = 0; x < sim.w; x++) if (sim.tile(x, y) === '_') sim.setTile(x, y, '.');
  sim.ev({ t: e.mode === 'dead' ? 'bossDead' : 'sever', x: e.px, y: e.py, left: e.phases.length - e.layer });
}
function wake(sim, e) {
  const p = sim.nearest(e.px, e.py, e.range);
  if (e.mode !== 'sleep' || !p || !sim.clearLine(e.px, e.py, p.x, p.y)) return;
  e.mode = 'chase'; e.modeT = 0;
  sim.ev({ t: 'bossWake', x: e.px, y: e.py });
}
const bind = (sim, e, on, dt, loss = 0.05, hold = e.hold) => {
  e.bind = on ? e.bind + dt / hold : Math.max(0, e.bind - dt * loss);
  if (e.bind >= 1) { strike(sim, e); return true; }
  return false;
};

// Järnlådor som dras genom en frusen boss krossar honom. Är han inte frusen studsar de bara.
function ram(sim, e) {
  for (const c of crates(sim)) {
    if (!c.pull) {
      // En låda som blivit liggande söker sig hem igen, så att striden aldrig kan låsa sig
      if (c.x === c.ox && c.y === c.oy) { c.idle = 0; continue; }
      c.idle = (c.idle || 0) + sim.dt;
      if (c.idle > 3 && !sim.playerOn(c.ox, c.oy) && !sim.solidAt(c.ox, c.oy)) { c.x = c.ox; c.y = c.oy; c.idle = 0; sim.ev({ t: 'home', x: c.x + 0.5, y: c.y + 0.5 }); }
      continue;
    }
    if (Math.hypot(c.x + 0.5 - e.px, c.y + 0.5 - e.py) > 1.1) continue;
    c.pull = null;
    if (sim.frozen(e)) { sim.ev({ t: 'shatter', x: e.px, y: e.py }); strike(sim, e); return true; }
    sim.ev({ t: 'clang', x: e.px, y: e.py });
  }
  return false;
}

export const BOSSES = {
  ...FOES,
  thorn: {
    freeze: 0,
    update(sim, e, dt) {
      if (e.mode === 'sleep') { e.zones = []; return wake(sim, e); }
      // Källorna: en sten på en källa stannar där, så snart Nova lyser på dem
      for (const w of sim.ents) {
        if (w.type !== 'plate' || !w.well || w.sealed) continue;
        const b = sim.entAt(w.x, w.y, (o) => o.type === 'block' && !o.slide);
        if (!b || !sim.lit(w.x, w.y)) continue;
        w.sealed = true; b.fixed = true; b.grp = 'sealed';
        sim.ev({ t: 'well', x: w.x + 0.5, y: w.y + 0.5 });
        e.zones = [];
        strike(sim, e);
        return;
      }
      const ph = e.phases[e.layer];
      e.modeT += dt;
      if (e.mode === 'stun') { if (e.modeT > 2.5) { e.mode = 'chase'; e.modeT = 0; } return; }
      if (e.mode === 'chase' && e.modeT > ph.every) {
        // Rötter längs raden eller kolumnen där någon står. Med fler källor täckta blir hon desperat.
        const alive = sim.players.filter((p) => p.alive && !(p.safe > sim.time));
        if (alive.length) {
          e.n = (e.n || 0) + 1;
          const at = e.layer >= 2 ? alive : [alive[e.n % alive.length]], zones = [];
          for (const p of at) {
            const x0 = Math.floor(p.x), y0 = Math.floor(p.y), axis = (e.n + p.i) % 2;
            zones.push([x0, y0]);
            for (const s of [1, -1]) for (let k = 1; k < 8; k++) {
              const c = axis ? [x0 + s * k, y0] : [x0, y0 + s * k];
              if ('#G'.includes(sim.tile(...c))) break;
              zones.push(c);
            }
          }
          e.zones = zones; e.mode = 'aim'; e.modeT = 0;
          sim.ev({ t: 'bossAim', x: e.px, y: e.py });
        }
      } else if (e.mode === 'aim' && e.modeT > 1.15) { e.mode = 'dash'; e.modeT = 0; sim.ev({ t: 'lash', x: e.px, y: e.py, z: e.zones }); }
      else if (e.mode === 'dash' && e.modeT > 0.4) { e.mode = 'chase'; e.modeT = 0; e.zones = []; }
    },
    hits(sim, e, p) {
      if (Math.hypot(e.px - p.x, e.py - p.y) < 1.05) return true;
      return e.mode === 'dash' && e.zones.some(([x, y]) => Math.floor(p.x) === x && Math.floor(p.y) === y);
    },
  },

  rime: {
    freeze: 5,
    update(sim, e, dt) {
      if (e.mode === 'sleep') return wake(sim, e);
      if (e.mode !== 'stun' && ram(sim, e)) return;
      if (sim.frozen(e)) return;
      sim.prowl(e, dt, e.phases[e.layer]);
    },
  },

  clock: {
    freeze: 2.5,
    update(sim, e, dt) {
      if (e.mode === 'sleep') return wake(sim, e);
      const ph = e.phases[e.layer], T = sim.time;
      e.modeT += dt;
      if (e.mode === 'stun' && e.modeT > 2) { e.mode = 'chase'; e.modeT = 0; }
      // Terminalerna slocknar av sig själva. Bara den som har höljets färg öppnar det.
      for (const t of sim.ents) {
        if (t.type !== 'terminal') continue;
        if (!t.on) { t.onT = 0; continue; }
        t.onT = (t.onT || 0) + dt;
        if (t.onT > (ph.shield.includes(t.out) ? OPEN_T : 0.6)) t.on = false;
      }
      e.shut = !sim.ents.some((t) => t.type === 'terminal' && t.on && ph.shield.includes(t.out));
      if (e.mode === 'chase' && !sim.frozen(e)) e.ang += ph.speed * dt;
      const [cx, cy] = hub(e), onHub = sim.players.filter((p) => p.alive && Math.hypot(p.x - cx, p.y - cy) < HUB_R);
      if (!bind(sim, e, !e.shut && onHub.length > 0 && e.mode !== 'stun', dt, 0.3)) return;
      // Navet slungar ut den som vred om nyckeln, så att varje varv måste vinnas på nytt
      for (const t of sim.ents) if (t.type === 'terminal') t.on = false;
      e.shut = true;
      for (const p of onHub) {
        const free = Object.values(DIRS).map(([dx, dy]) => [cx + dx * 5, cy + dy * 5]).filter(([x, y]) => sim.floorOK(Math.floor(x), Math.floor(y)));
        const [x, y] = free.sort((a, b) => BOSSES.clock.gap(e, ...b) - BOSSES.clock.gap(e, ...a))[0];
        sim.ev({ t: 'portal', x: p.x, y: p.y, x2: x, y2: y });
        p.x = x; p.y = y; p.warp++; p.safe = T + 2;
      }
    },
    // Hur många radianer det är kvar innan en visare når punkten
    gap(e, x, y) {
      const ph = e.phases[Math.min(e.layer, e.phases.length - 1)], [cx, cy] = hub(e), a = Math.atan2(y - cy, x - cx), s = Math.sign(ph.speed);
      let best = 99;
      for (let i = 0; i < ph.hands; i++) best = Math.min(best, (((s * (a - e.ang - (i * 2 * Math.PI) / ph.hands)) % (2 * Math.PI)) + 4 * Math.PI) % (2 * Math.PI));
      return best;
    },
    hits(sim, e, p) {
      const [cx, cy] = hub(e), r = Math.hypot(p.x - cx, p.y - cy), ph = e.phases[e.layer];
      if (e.mode !== 'chase' || r < HUB_R || r > HAND_R) return false;
      for (let i = 0; i < ph.hands; i++) {
        const a = e.ang + (i * 2 * Math.PI) / ph.hands;
        if (distToLine([cx + Math.cos(a) * HUB_R, cy + Math.sin(a) * HUB_R, cx + Math.cos(a) * HAND_R, cy + Math.sin(a) * HAND_R], p.x, p.y) < 0.42) return true;
      }
      return false;
    },
  },

  // Två objekt av typen boss: den första leder striden, den andra (half) följer med
  // I lyktans sken kryper de. Drar Ask den ena mot den andra med magneten fastnar de i varandra en stund.
  sundered: {
    freeze: 0,
    update(sim, e, dt) {
      const lead = sim.boss, other = sim.ents.find((o) => o.type === 'boss' && o.half);
      if (e === lead && e.mode === 'sleep') { wake(sim, e); if (e.mode === 'sleep') return; other.mode = 'chase'; other.modeT = 0; }
      if (e.mode === 'sleep') return;
      e.modeT += dt;
      const ph = lead.phases[Math.min(lead.layer, lead.phases.length - 1)];
      if (e.mode === 'stun') {
        sim.hunt(e, ...hub(e), 4, dt);
        if (e.modeT > 2.2) { e.mode = 'chase'; e.modeT = 0; }
      } else if (e.mode === 'stuck') {
        if (e.modeT > ph.open) { e.mode = 'chase'; e.modeT = 0; }
      } else if (e.yank > sim.time) {
        const o = e === lead ? other : lead;
        if (o.mode === 'chase' && Math.hypot(o.px - e.px, o.py - e.py) < CLASP_R) {
          for (const q of [e, o]) { q.mode = 'stuck'; q.modeT = 0; q.yank = 0; }
          sim.ev({ t: 'foeOpen', x: (e.px + o.px) / 2, y: (e.py + o.py) / 2 });
          return;
        }
        const t = sim.players[1], d = Math.hypot(t.x - e.px, t.y - e.py);
        if (d > 2.2) sim.hunt(e, t.x, t.y, 9, dt); else e.yank = 0;
      } else if (!sim.frozen(e)) {
        // Varje halva jagar sin egen, och de byter när ett lager brister. De stöter bort varandra.
        const t = sim.players[ROLES.indexOf(BOSSES.sundered.prey(e))], o = e === lead ? other : lead, gap = Math.hypot(o.px - e.px, o.py - e.py);
        // Möts de på väg mot var sitt byte fastnar de i varandra: då är chansen där
        if (gap < 2.4) sim.hunt(e, e.px + ((e.px - o.px) / (gap || 1)) * 2 + 0.01, e.py + ((e.py - o.py) / (gap || 1)) * 2, 1.2, dt);
        else if (t.alive && !(t.safe > sim.time) && Math.hypot(t.x - e.x - 0.5, t.y - e.y - 0.5) < e.range) sim.hunt(e, t.x, t.y, ph.speed * (lead.held ? 0.45 : sim.lit(Math.floor(e.px), Math.floor(e.py)) ? 0.35 : 1), dt);
        else sim.hunt(e, ...hub(e), ph.speed, dt);
      }
      if (e !== lead) return;
      // Tråden biter bara när halvorna sitter ihop, och bara i Novas ljus
      const L = sim.thread, on = (o) => o.mode === 'stuck' && !o.shut && distToLine(L, o.px, o.py) < 0.75;
      for (const o of [e, other]) o.shut = o.mode === 'stuck' && !sim.lit(Math.floor(o.px), Math.floor(o.py));
      e.one = !!L && (on(e) || on(other));
      e.held = !!L && on(e) && on(other);
      if (bind(sim, e, e.held, dt)) { other.layer = e.layer; other.mode = e.mode; other.modeT = 0; other.frozenUntil = 0; } else other.bind = e.bind;
    },
    prey(e) { return (e.half ? 1 : 0) ^ (e.layer % 2) ? 'ask' : 'nova'; },
    hits(sim, e, p) { return e.mode !== 'stuck' && !(e.yank > sim.time) && Math.hypot(e.px - p.x, e.py - p.y) < 0.85; },
  },

  unlit: {
    freeze: 5,
    update(sim, e, dt) {
      if (e.mode === 'sleep') return wake(sim, e);
      const ph = e.phases[e.layer], L = sim.thread;
      for (const t of sim.ents) {
        if (t.type !== 'terminal') continue;
        t.onT = t.on ? (t.onT || 0) + dt : 0;
        if (t.on && (t.onT > BEAM_T || ph.form !== 'beam')) t.on = false;
      }
      const inLight = sim.lit(Math.floor(e.px), Math.floor(e.py));
      if (ph.form === 'altar') {
        // Den sista skepnaden sitter på altaret och väntar
        e.modeT += dt;
        const [ax, ay] = e.altar;
        e.shut = !inLight;
        if (e.mode === 'stun' && e.modeT > 1.5) { e.mode = 'chase'; e.modeT = 0; }
        if (Math.hypot(e.px - ax - 0.5, e.py - ay - 0.5) > 0.05) sim.hunt(e, ax + 0.5, ay + 0.5, 7, dt);
        else if (e.mode !== 'stun') bind(sim, e, L && inLight && distToLine(L, e.px, e.py) < 0.8, dt, 0.02, ph.hold);
        return;
      }
      if (ph.form === 'ice' && e.mode !== 'stun' && ram(sim, e)) return;
      if (ph.form !== 'ice') ram(sim, { px: -99, py: -99 }); // lådorna går hem även i de andra skepnaderna
      if (ph.form === 'beam' && e.mode !== 'stun') {
        const burning = sim.beams.some((b) => b.pts.some((q, i) => i && distToLine([...b.pts[i - 1], ...q], e.px, e.py) < 0.85));
        if (burning) sim.ev({ t: 'sear', x: e.px, y: e.py });
        if (bind(sim, e, burning, dt, 0.02)) return;
      }
      e.shut = ph.form === 'light' && !inLight;
      if (sim.frozen(e)) return;
      const held = ph.form === 'light' && inLight && L && e.mode !== 'stun' && distToLine(L, e.px, e.py) < 0.7;
      // I den första skepnaden skyr den lyktan och jagar den som går i mörkret
      const dark = ph.form === 'light' && sim.players.filter((p) => p.alive && !p.lantern && !(p.safe > sim.time));
      sim.prowl(e, dt, { ...ph, speed: ph.speed * (held ? 0.4 : inLight && ph.form === 'light' ? 0.75 : 1) }, dark && dark.length === 1 ? dark[0] : null);
      if (ph.form === 'light') bind(sim, e, held, dt);
    },
  },
};

export const bossKind = (e) => BOSSES[e.kind];
// Rör bossen vid spelaren just nu?
export function bossHits(sim, e, p) {
  const k = BOSSES[e.kind];
  if (e.mode === 'stun' || e.mode === 'sleep' || e.mode === 'dead' || (sim.frozen(e) && e.kind !== 'thorn')) return false;
  return k?.hits ? k.hits(sim, e, p) : Math.hypot(e.px - p.x, e.py - p.y) < 1;
}
