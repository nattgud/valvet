// Valvet – gemensam spelsimulering. Samma kod körs på servern (som bestämmer)
// och i webbläsaren (för förutsägelse, övningsläge och baneditorn).
import { BOSSES, bossHits } from './bosses.js';

export const TICK = 1 / 20;
export const PLAYER_R = 0.3;
export const SPEED = 4.2;
export const LANTERN_R = 3.5;
const SAFE = 2.5; // sekunder av skydd mot skuggor och bossar efter en återuppståndelse
export const THREAD_MAX = 12; // Tråden mellan spelarna brister om avståndet blir större än så
export const ROLES = ['nova', 'ask'];
export const ROLE_NAMES = { nova: 'Nova', ask: 'Ask' };

export const ABILITIES = {
  lantern: { role: 'nova', name: 'Lantern', desc: 'Lights up shadow floor so it holds your weight. Press again to put it out.', toggle: true },
  freeze: { role: 'nova', name: 'Freeze', desc: 'Freezes a sentry, spinning mirror, timed door or boss for a few seconds.', cooldown: 6, duration: 5, range: 7 },
  link: { role: 'nova', name: 'Link', desc: 'Wakes a terminal up to 6 tiles away, even through walls and glass.', cooldown: 1, range: 6 },
  push: { role: 'ask', name: 'Force', desc: 'Walk into a stone block or metal crate to push it.', passive: true },
  bridge: { role: 'ask', name: 'Bridge', desc: 'Builds an energy bridge across the pit in front of you for 6 seconds.', cooldown: 7, duration: 6, length: 4 },
  magnet: { role: 'ask', name: 'Magnet', desc: 'Pulls a metal crate in the direction you face towards you.', cooldown: 2, range: 7 },
  swap: { role: 'nova', name: 'Swap', desc: 'You and Ask change places, as long as the Thread between you is whole.', cooldown: 1.5 },
  echo: { role: 'nova', name: 'Echo', desc: 'Leaves an echo of you behind for 8 seconds. It holds down the plate it stands on.', cooldown: 9, duration: 8 },
  phase: { role: 'nova', name: 'Phase', desc: 'Walk straight through glass for 3 seconds.', cooldown: 4, duration: 3 },
  prism: { role: 'nova', name: 'Prism', desc: 'Lasers cannot hurt you. Step into one and it turns the way you face.', toggle: true },
  recall: { role: 'nova', name: 'Recall', desc: 'Press once to leave a mark. Press again, from anywhere, to jump back to it.', cooldown: 0.6 },
  spark: { role: 'nova', name: 'Spark', desc: 'Shoots a spark straight ahead, over pits and through glass. It lights braziers and bounces off mirrors.', cooldown: 0.8, range: 14 },
  mask: { role: 'nova', name: 'Mask', desc: 'Wear Ask’s colour for 3 seconds. Teal veils and teal lamps take you for Ask.', cooldown: 4, duration: 3 },
  toss: { role: 'ask', name: 'Toss', desc: 'Throws Nova up to 4 tiles the way you face, over pits and glass. She has to stand next to you.', cooldown: 1.5, range: 4 },
  shield: { role: 'ask', name: 'Shield', desc: 'Lasers stop at you and cannot hurt you. Nova is safe behind your back.', toggle: true },
  carry: { role: 'ask', name: 'Carry', desc: 'Lifts the block in front of you. Press again to put it down in front of you.', cooldown: 0.3 },
  stomp: { role: 'ask', name: 'Stomp', desc: 'Every raised pillar sinks, and every sunken one rises.', cooldown: 0.8, range: 9 },
  reel: { role: 'ask', name: 'Reel', desc: 'Pulls Nova to you along the Thread, over pits and through glass.', cooldown: 2 },
  smash: { role: 'ask', name: 'Smash', desc: 'Breaks the cracked wall right in front of you.', cooldown: 0.8 },
  dash: { role: 'ask', name: 'Dash', desc: 'Rushes 4 tiles ahead, across pits, spikes and lasers, unharmed.', cooldown: 1.5, range: 4 },
};
export const ROLE_ABILITIES = { nova: ['lantern', 'freeze', 'link', 'swap', 'echo', 'phase', 'prism', 'recall', 'spark', 'mask'], ask: ['push', 'bridge', 'magnet', 'toss', 'shield', 'carry', 'stomp', 'reel', 'smash', 'dash'] };

export const DIRS = { r: [1, 0], l: [-1, 0], u: [0, -1], d: [0, 1] };
export const TILE_CHARS = ['.', '#', '_', ':', 'G', 'E', '~', '%'];
export const TILE_NAMES = { '.': 'Floor', '#': 'Wall', '_': 'Pit', ':': 'Shadow floor', G: 'Glass', E: 'Exit', '~': 'Ice', '%': 'Mosaic' };

const DEFAULT_LEGEND = { N: { type: 'spawn', role: 'nova' }, K: { type: 'spawn', role: 'ask' } };

// Standardvärden för varje objekttyp. Nya typer läggs till här, i DYN och i update().
export const ENTITY_DEFAULTS = {
  spawn: { role: 'nova' },
  plate: { out: 'a', linger: 0 },
  door: { needs: ['a'], mode: 'all', invert: false, timer: 0, latch: false },
  lever: { out: 'a', on: false },
  terminal: { out: 'a', on: false },
  block: {},
  crate: {},
  emitter: { dir: 'r', needs: [], mode: 'all' },
  mirror: { orient: '/', rotating: 0, fixed: false },
  receiver: { out: 'a', charge: 0, latch: false },
  sentry: { to: null, speed: 2 },
  crystal: { out: 'a', charge: 0, latch: false, linger: 0 },
  shade: { out: '', speed: 1.7, respawn: 8, phase: 0 },
  boss: { out: 'z', kind: 'warden', name: 'The Warden', phases: [{ speed: 1.3 }, { speed: 1.7 }, { speed: 2.1, dash: 5 }], hold: 1.5, range: 9 },
  checkpoint: {},
  shard: {},
  dial: { out: 'a', n: 1, sym: 0, goal: 1 },
  glyph: { sym: 0, n: 1, role: '', needs: [] },
  chime: { out: 'a', n: 1, sym: 0, role: '' },
  lamp: { out: 'a', on: false, role: '' },
  veil: { role: 'nova', needs: [] },
  portal: { pair: 'A', needs: [], latch: false },
  golem: { role: 'nova', grp: 'g' },
  crack: { out: 'a', needs: [] },
  mist: { fake: false, needs: [], off: [] },
  spike: { period: 2.4, up: 1.1, phase: 0, off: [] },
  bell: { grp: 'g' },
  brittle: {},
  pillar: { grp: 'g', up: false },
  brazier: { out: 'a', hold: 0 },
};
export const ENTITY_NAMES = {
  spawn: 'Start', plate: 'Pressure plate', door: 'Door', lever: 'Lever', terminal: 'Terminal', block: 'Stone block',
  crate: 'Metal crate', emitter: 'Laser', mirror: 'Mirror', receiver: 'Receiver', sentry: 'Sentry', crystal: 'Crystal', shade: 'Shade', boss: 'Boss',
  checkpoint: 'Checkpoint', shard: 'Memory shard', dial: 'Dial', glyph: 'Wall sign', chime: 'Singing stone', lamp: 'Lamp',
  veil: 'Veil', portal: 'Portal', golem: 'Mirror statue', crack: 'Cracked floor', mist: 'Mist floor', spike: 'Spikes', bell: 'Reset bell',
  brittle: 'Cracked wall', pillar: 'Pillar', brazier: 'Brazier',
};
export const SYMBOLS = 4; // sol, måne, stjärna, öga

const SOLID = new Set(['block', 'crate', 'lever', 'terminal', 'emitter', 'mirror', 'receiver', 'crystal', 'dial', 'lamp', 'golem', 'bell', 'brittle', 'brazier']);
const PUSHABLE = new Set(['block', 'crate']);
const HEAVY = new Set(['block', 'crate', 'golem']); // trycker ner plattor
const FLOOR_ENT = new Set(['veil', 'portal', 'crack', 'mist', 'spike', 'chime']); // ligger i golvet och flyttas aldrig
const LAMP_GAP = 3; // lampor med så många rutor emellan hör ihop

// Fält som ändras under spelet och skickas i varje ögonblicksbild
export const DYN = {
  plate: ['pressed', 'sealed', 'until'], door: ['open', 'frozenUntil', 'openUntil'], lever: ['on'], terminal: ['on'],
  block: ['x', 'y', 'removed'], crate: ['x', 'y', 'removed'], emitter: ['active'],
  mirror: ['orient', 'frozenUntil'], receiver: ['active', 'hitT'], sentry: ['px', 'py', 'frozenUntil'],
  crystal: ['active', 'hitT', 'until'], shade: ['px', 'py', 'awake', 'backAt', 'frozenUntil'],
  boss: ['px', 'py', 'layer', 'bind', 'mode', 'modeT', 'tx', 'ty', 'shut', 'frozenUntil', 'ang', 'zones', 'yank', 'shots', 'segs', 'face', 'gulp', 'one'],
  checkpoint: ['lit'], shard: ['taken'],
  dial: ['sym'], glyph: ['seen'], chime: ['lit'], lamp: ['on'], veil: ['now', 'removed'], portal: ['open'], golem: ['x', 'y'],
  crack: ['gone', 'done', 'on'], mist: ['on', 'clear'], spike: ['safe'],
  brittle: ['removed'], pillar: ['up', 'removed'], brazier: ['active', 'until'],
};

const NEVER = 1e9;
const clone = (o) => JSON.parse(JSON.stringify(o));
const r3 = (v) => Math.round(v * 1000) / 1000;

// Gör om en bana (med eller utan teckenförklaring) till standardformatet
export function normalizeLevel(raw) {
  raw = raw || {};
  const legend = { ...DEFAULT_LEGEND, ...(raw.legend || {}) };
  const rows = Array.isArray(raw.tiles) ? raw.tiles : [];
  const height = Math.max(3, Math.min(64, raw.height || rows.length || 3));
  const width = Math.max(3, Math.min(64, raw.width || Math.max(3, ...rows.map((r) => String(r).length))));
  const tiles = [];
  const entities = [];
  for (let y = 0; y < height; y++) {
    const src = String(rows[y] ?? '');
    let row = '';
    for (let x = 0; x < width; x++) {
      const c = src[x] ?? '#';
      if (TILE_CHARS.includes(c)) { row += c; continue; }
      const def = legend[c];
      if (def) {
        const { tile = '.', ...e } = def;
        row += TILE_CHARS.includes(tile) ? tile : '.';
        entities.push({ ...e, x, y });
      } else row += '.';
    }
    tiles.push(row);
  }
  for (const e of raw.entities || []) entities.push({ ...e });
  const ab = raw.abilities || {};
  return {
    id: raw.id || 'custom',
    name: String(raw.name || 'Untitled level').slice(0, 60),
    chapter: raw.chapter || null,
    width, height, tiles,
    entities: entities
      .filter((e) => ENTITY_DEFAULTS[e.type] && Number.isInteger(e.x) && Number.isInteger(e.y))
      .map((e) => ({ ...clone(ENTITY_DEFAULTS[e.type]), ...e })),
    dark: !!raw.dark,
    theme: /^[a-z]{1,12}$/.test(raw.theme) ? raw.theme : '',
    abilities: {
      nova: (ab.nova || []).filter((a) => ROLE_ABILITIES.nova.includes(a)),
      ask: (ab.ask || []).filter((a) => ROLE_ABILITIES.ask.includes(a)),
    },
    intro: Array.isArray(raw.intro) ? raw.intro : [],
    outro: Array.isArray(raw.outro) ? raw.outro : [],
    hint: raw.hint || '',
    par: raw.par || 0,
    // Banor där krafterna byts på vägen: zones säger vilken del varje ruta hör till, acts är salar som avlöser varandra
    ...(raw.zones && Array.isArray(raw.zones.rows) ? { zones: raw.zones } : {}),
    ...(Array.isArray(raw.acts) ? { acts: raw.acts.map(normalizeLevel) } : {}),
  };
}

// Kontrollerar en egen bana. Returnerar en lista med problem (tom = ok).
export function validateLevel(raw) {
  const errs = [];
  const L = normalizeLevel(raw);
  if (L.width > 48 || L.height > 32) errs.push('The level can be at most 48 × 32 tiles.');
  if (L.entities.length > 400) errs.push('Too many objects (at most 400).');
  const spawns = L.entities.filter((e) => e.type === 'spawn');
  if (!spawns.some((s) => s.role === 'nova')) errs.push('Start point for Nova is missing.');
  if (!spawns.some((s) => s.role === 'ask')) errs.push('Start point for Ask is missing.');
  if (!L.tiles.some((r) => r.includes('E'))) errs.push('The level needs at least one exit tile.');
  for (const s of spawns) {
    const t = L.tiles[s.y]?.[s.x];
    if (t === '#' || t === 'G' || t === '_' || t === ':' || t === undefined) errs.push(`The start point for ${s.role === 'nova' ? 'Nova' : 'Ask'} is ${t === undefined ? 'outside the level' : 'on ' + TILE_NAMES[t].toLowerCase()}.`);
  }
  const outs = new Set(L.entities.flatMap((e) => [...(e.out ? [e.out] : []), ...(e.outs || [])]));
  for (const e of L.entities) {
    for (const n of [...(e.needs || []), ...(e.off || [])]) if (!outs.has(n)) errs.push(`${ENTITY_NAMES[e.type]} at (${e.x},${e.y}) waits for signal "${n}" that nothing sends.`);
  }
  return errs;
}

// Avstånd från punkten till sträckan
export function distToLine([x0, y0, x1, y1], px, py) {
  const dx = x1 - x0, dy = y1 - y0, l = dx * dx + dy * dy;
  const k = l ? Math.max(0, Math.min(1, ((px - x0) * dx + (py - y0) * dy) / l)) : 0;
  return Math.hypot(px - x0 - dx * k, py - y0 - dy * k);
}
function crosses(ax, ay, bx, by, cx, cy, dx, dy) {
  const s = (px, py, qx, qy, rx, ry) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
  return s(ax, ay, bx, by, cx, cy) * s(ax, ay, bx, by, dx, dy) < 0 && s(cx, cy, dx, dy, ax, ay) * s(cx, cy, dx, dy, bx, by) < 0;
}

export class Sim {
  constructor(level) {
    this.level = normalizeLevel(level);
    this.epoch = 0;
    this.maxHearts = 0; this.hearts = 0; // 0 = inga hjärtan, man kan falla hur ofta som helst
    this.free = -1; // en figur vars fall inte kostar något (boten)
    this.fails = 0; // hur många gånger hjärtana har tagit slut
    this.past = { time: 0, deaths: 0 }; // försöken före det här
    this.reset();
  }

  // ---------- Hjärtan ----------
  setHearts(max, gone = 0) { this.maxHearts = max; this.hearts = max - gone; }
  // Hjärtana är slut: allt står stilla en kort stund (outAt), sedan bestämmer den som kör salen vad som händer
  get over() { return this.outAt > 0 && this.time >= this.outAt; }
  retry() {
    this.past.time += this.time; this.past.deaths += this.deaths; this.fails++;
    this.reset();
    this.hearts = this.maxHearts;
    this.ev({ t: 'retry' });
  }
  // Omstart från menyn: hjärtana som är borta kommer inte tillbaka
  restart() { this.reset(); this.ev({ t: 'retry', asked: true }); }
  stats() { return { time: Math.round(this.past.time + this.time), deaths: this.past.deaths + this.deaths, shards: this.shards, total: this.totalShards }; }

  reset() {
    this.time = 0;
    this.act = 0; this.actT = 0;
    this.players = null;
    this.events = [];
    this.stage(this.level.acts ? this.level.acts[0] : this.level);
    this.complete = false;
    this.shards = 0;
    this.totalShards = this.ents.filter((e) => e.type === 'shard').length;
    this.deaths = 0;
    this.outAt = 0;
    this.bridgeId = 0;
  }

  // Nästa sal i en strid med flera: rummet byts runt spelarna, men tiden och fallen räknas vidare
  loadAct(n) {
    this.act = n; this.actT = 0;
    this.stage(this.level.acts[n]);
    for (const p of this.players) p.safe = this.time + 2;
    if (this.maxHearts) this.hearts = Math.min(this.maxHearts, this.hearts + 1); // varje ansikte som faller ger ett hjärta tillbaka
  }
  // Finns det fler salar kvar efter den här?
  get more() { return !!this.level.acts && this.act < this.level.acts.length - 1; }

  stage(L) {
    this.scene = L; // den bana som syns just nu
    this.w = L.width; this.h = L.height;
    this.tiles = L.tiles.map((r) => r.split(''));
    this.rev = (this.rev || 0) + 1;
    this.epoch++;
    this.ents = [];
    const spawns = {};
    let id = 1;
    for (const src of L.entities) {
      if (src.type === 'spawn') { spawns[src.role] = src; continue; }
      const e = clone(src);
      e.id = id++;
      this.initEnt(e);
      this.ents.push(e);
    }
    this.floorEnts = new Map();
    for (const e of this.ents) if (FLOOR_ENT.has(e.type)) this.floorEnts.set(e.y * this.w + e.x, e);
    const old = this.players;
    this.players = ROLES.map((role, i) => {
      const s = spawns[role] || spawns[ROLES[1 - i]] || { x: 1, y: 1 };
      const x = s.x + 0.5, y = s.y + 0.5;
      const p = { i, role, x, y, sx: x, sy: y, dir: [0, 1], mx: 0, my: 0, alive: true, respawnAt: 0, safe: 0, lantern: false, cd: {}, prism: false, shield: false, ghost: 0, mask: 0, mark: null, carry: 0, warp: 0, pushT: 0, hintT: 0, cell: null, gate: null, zone: 0 };
      return old ? Object.assign(old[i], p, { warp: old[i].warp + 1 }) : p; // boten och skärmen håller fast i samma spelare
    });
    this.bridges = [];
    this.echoes = [];
    this.signals = {};
    this.thread = null;
    this.beams = [];
    this.boss = this.ents.find((e) => e.type === 'boss') || null;
  }

  initEnt(e) {
    switch (e.type) {
      case 'door': e.open = false; e.openUntil = 0; e.prevCond = false; e.frozenUntil = 0; break;
      case 'lever': case 'terminal': e.on = !!e.on; break;
      case 'block': case 'crate': e.removed = false; e.pull = null; e.slide = null; e.ox = e.x; e.oy = e.y; break;
      case 'golem': e.ox = e.x; e.oy = e.y; break;
      case 'lamp': e.on = !!e.on; break;
      case 'glyph': e.seen = !e.needs.length; break;
      case 'chime': e.lit = false; break;
      case 'veil': e.now = e.role; break;
      case 'portal': e.open = !e.needs.length; break;
      case 'crack': e.gone = false; e.done = false; e.on = !e.needs.length; break;
      case 'mist': e.on = !e.needs.length; e.clear = false; break;
      case 'spike': e.safe = false; break;
      case 'emitter': e.active = true; break;
      case 'mirror': e.rotT = 0; e.frozenUntil = 0; break;
      case 'receiver': e.active = false; e.hitT = 0; break;
      case 'sentry': {
        const to = Array.isArray(e.to) ? e.to : [e.x, e.y];
        e.ax = e.x; e.ay = e.y; e.bx = to[0]; e.by = to[1];
        e.s = 0; e.sd = 1; e.px = e.x + 0.5; e.py = e.y + 0.5; e.frozenUntil = 0;
        break;
      }
      case 'plate': e.pressed = false; e.until = 0; break;
      case 'brittle': e.removed = false; break;
      case 'pillar': e.up = !!e.up; e.removed = false; break;
      case 'brazier': e.active = false; e.until = 0; break;
      case 'crystal': e.active = false; e.hitT = 0; e.until = 0; break;
      case 'shade': e.px = e.x + 0.5; e.py = e.y + 0.5; e.awake = false; e.backAt = e.phase > 0 ? NEVER : 0; e.frozenUntil = 0; break;
      case 'boss':
        e.px = e.x + 0.5; e.py = e.y + 0.5; e.layer = 0; e.bind = 0; e.mode = 'sleep'; e.modeT = 0;
        e.tx = e.px; e.ty = e.py; e.shut = e.kind === 'clock'; e.frozenUntil = 0; e.ang = e.ang || 0; e.zones = []; e.yank = 0; e.shots = []; e.segs = []; e.face = 0; e.gulp = 0; e.one = false;
        break;
      case 'checkpoint': e.lit = false; break;
      case 'shard': e.taken = false; break;
    }
  }

  ev(e) { this.events.push(e); }
  takeEvents() { return this.events.splice(0); }
  // Krafterna spelaren har just nu: de byts med salen i sista striden, och med rummet i den sista världen
  zoneAt(p) { const r = this.scene.zones?.rows[Math.floor(p.y)]; return r ? Math.max(0, r.charCodeAt(Math.floor(p.x)) - 48) || 0 : 0; }
  powers(p) { const z = this.scene.zones; return (z ? z.powers[this.zoneAt(p)] || this.scene.abilities : this.scene.abilities)[p.role]; }
  has(p, a) { return this.powers(p).includes(a); }
  frozen(e) { return (e.frozenUntil || 0) > this.time; }

  // ---------- Rutor och kollision ----------
  tile(x, y) { return x < 0 || y < 0 || x >= this.w || y >= this.h ? '#' : this.tiles[y][x]; }
  setTile(x, y, c) { this.tiles[y][x] = c; this.rev++; }
  bridged(x, y) {
    for (const b of this.bridges) for (const t of b.tiles) if (t[0] === x && t[1] === y) return true;
    return false;
  }
  lit(x, y) {
    if (this.boss?.mode === 'dead' && !this.more) return true; // när bossen är borta blir det ljust överallt
    for (const p of this.players) {
      if (!p.alive || !p.lantern) continue;
      const dx = x + 0.5 - p.x, dy = y + 0.5 - p.y;
      if (dx * dx + dy * dy <= LANTERN_R * LANTERN_R) return true;
    }
    return false;
  }
  floorOK(x, y) {
    const t = this.tile(x, y);
    if (t === '#' || t === 'G') return false;
    if (t === '_') return this.bridged(x, y);
    if (t === ':') return this.lit(x, y) || this.bridged(x, y);
    const e = this.floorEnts.get(y * this.w + x);
    return !(e && e.type === 'crack' && !e.done && (e.gone || !e.on));
  }
  // Det som ligger i golvet på rutan: slöja, portal, sprucken sten, dimma, spjut eller sjungande sten
  floorEnt(x, y, type) {
    const e = this.floorEnts.get(y * this.w + x);
    return e && !e.removed && (!type || e.type === type) ? e : null;
  }
  group(e) { return this.ents.filter((o) => o.type === e.type && o.out === e.out); }
  twin(e) { return this.ents.find((o) => o !== e && o.type === 'portal' && o.pair === e.pair) || null; }
  portalAt(x, y) { const e = this.floorEnt(x, y, 'portal'); return e && e.open ? this.twin(e) : null; }
  // Står spelaren på väg in i en portal men har inte dragits in än?
  entering(p) { const x = Math.floor(p.x), y = Math.floor(p.y); return p.gate !== y * this.w + x && !!this.portalAt(x, y); }
  spikeUp(e, t = this.time) { return !e.safe && (!e.period || (((t + e.phase) % e.period) + e.period) % e.period < e.up); }
  // Golv som den som går någon annanstans ska gå runt (vägvalet för boten och testerna)
  avoid(p, x, y, goal) {
    if (this.tile(x, y) === '%') return this.tile(Math.floor(p.x), Math.floor(p.y)) !== '%' && !(goal && this.tile(goal[0], goal[1]) === '%') && this.ents.some((e) => e.type === 'golem' && e.role === p.role);
    const e = this.floorEnt(x, y);
    if (!e || (goal && goal[0] === x && goal[1] === y)) return false;
    if (e.type === 'crack') return !e.done && !(goal && this.floorEnt(goal[0], goal[1], 'crack'));
    if (e.type === 'chime') return (!e.role || e.role === p.role) && !this.signals[e.out];
    return false;
  }
  // Rutor som är farliga för spelaren om den går dit nu
  floorHazards(p, bad) {
    for (const e of this.floorEnts.values()) {
      if (e.type === 'mist' && e.fake && !e.clear) bad.add(e.x + ',' + e.y);
      else if (e.type === 'spike' && !e.safe) {
        const end = (Math.abs(e.x + 0.5 - p.x) + Math.abs(e.y + 0.5 - p.y)) / SPEED + 0.35; // gångvägen, inte fågelvägen
        for (let t = 0; t <= end; t += 0.1) if (this.spikeUp(e, this.time + t)) { bad.add(e.x + ',' + e.y); break; }
      }
    }
    return bad;
  }
  entAt(x, y, pred) {
    for (const e of this.ents) if (e.x === x && e.y === y && !e.removed && (!pred || pred(e))) return e;
    return null;
  }
  solidAt(x, y) { return this.entAt(x, y, (e) => SOLID.has(e.type) || (e.type === 'door' && !e.open) || (e.type === 'pillar' && e.up)); }
  // Den färg som slöjor, lampor och sjungande stenar ser: med masken på går Nova som Ask
  colour(p) { return p.mask > this.time ? 'ask' : p.role; }
  canEnter(x, y, p) {
    if (!this.floorOK(x, y) && !(p && p.ghost > this.time && this.tile(x, y) === 'G')) return false;
    if (this.solidAt(x, y)) return false;
    const v = p && this.floorEnt(x, y, 'veil');
    return !v || v.now === this.colour(p);
  }
  playerOn(x, y, shrink = 0.05) {
    for (const p of this.players) {
      if (!p.alive) continue;
      if (p.x + PLAYER_R - shrink > x && p.x - PLAYER_R + shrink < x + 1 && p.y + PLAYER_R - shrink > y && p.y - PLAYER_R + shrink < y + 1) return p;
    }
    return null;
  }
  playerCenterOn(x, y) {
    for (const p of this.players) if (p.alive && Math.floor(p.x) === x && Math.floor(p.y) === y) return p;
    return null;
  }

  // ---------- Tråden ----------
  // Fri sikt för Tråden: murar, stängda dörrar, block och lådor bryter den. Glas släpper igenom.
  clearLine(x0, y0, x1, y1) {
    const n = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / 0.1));
    let lx = NaN, ly = NaN;
    for (let i = 0; i <= n; i++) {
      const x = Math.floor(x0 + ((x1 - x0) * i) / n), y = Math.floor(y0 + ((y1 - y0) * i) / n);
      if (x === lx && y === ly) continue;
      lx = x; ly = y;
      if (this.tile(x, y) === '#') return false;
      if (this.entAt(x, y, (e) => PUSHABLE.has(e.type) || e.type === 'brittle' || (e.type === 'pillar' && e.up) || (e.type === 'door' && !e.open))) return false;
    }
    return true;
  }

  // Den raka linjen mellan spelarna, eller null när den är bruten
  threadLine() {
    const [a, b] = this.players;
    if (!a.alive || !b.alive || Math.hypot(a.x - b.x, a.y - b.y) > THREAD_MAX) return null;
    if (!this.clearLine(a.x, a.y, b.x, b.y)) return null;
    for (const bm of this.beams) for (let i = 1; i < bm.pts.length; i++) if (crosses(a.x, a.y, b.x, b.y, ...bm.pts[i - 1], ...bm.pts[i])) return null;
    return [a.x, a.y, b.x, b.y];
  }

  present(e) { return e.type === 'shade' ? (e.backAt || 0) <= this.time : e.type === 'boss' ? e.mode !== 'dead' : !e.removed; }

  nearest(x, y, range) {
    let best = null, bd = range;
    for (const p of this.players) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (p.alive && !(p.safe > this.time) && d < bd) { bd = d; best = p; }
    }
    return best;
  }

  // Skuggor och bossar söker sig mot en punkt: rakt fram om vägen är fri, annars runt hindren
  hunt(e, tx, ty, speed, dt) {
    const boss = e.type === 'boss', kind = boss && BOSSES[e.kind];
    const free = (x, y) => {
      const t = this.tile(x, y);
      if (t === '#' || (t === 'G' && (!boss || kind?.heavy)) || kind?.shuns?.(this, e, x, y)) return false;
      const s = this.solidAt(x, y);
      return !s || (boss && s.type !== 'door');
    };
    let gx = tx, gy = ty;
    const d = Math.hypot(tx - e.px, ty - e.py);
    if (d < 0.02) return;
    // Har den börjat gå runt ett hörn fullföljer den det, annars kan den stå och vackla i en dörröppning
    let straight = !(e.roundT > this.time);
    const ox = (-(ty - e.py) / d) * 0.3, oy = ((tx - e.px) / d) * 0.3;
    for (let i = 1, n = Math.ceil(d / 0.25); i <= n && straight; i++) {
      const x = e.px + ((tx - e.px) * i) / n, y = e.py + ((ty - e.py) * i) / n;
      if (!free(Math.floor(x + ox), Math.floor(y + oy)) || !free(Math.floor(x - ox), Math.floor(y - oy))) straight = false;
    }
    if (!straight) {
      const sx = Math.floor(e.px), sy = Math.floor(e.py), W = this.w;
      // Den håller fast vid samma mål en halv sekund. Annars byter den sida om en pelare varje gång den jagade korsar en rutgräns, och står still.
      if (!(e.roundT > this.time) || !e.goal) { e.roundT = this.time + 0.5; e.goal = [Math.floor(tx), Math.floor(ty)]; }
      if (e.goal[0] === sx && e.goal[1] === sy) e.goal = [Math.floor(tx), Math.floor(ty)];
      const from = new Map([[e.goal[1] * W + e.goal[0], -1]]);
      const q = [e.goal];
      let found = false;
      for (let i = 0; i < q.length && !found; i++) {
        const [x, y] = q[i];
        for (const [dx, dy] of Object.values(DIRS)) {
          const nx = x + dx, ny = y + dy, k = ny * W + nx;
          if (from.has(k) || (!free(nx, ny) && !(nx === sx && ny === sy))) continue;
          from.set(k, y * W + x);
          if (nx === sx && ny === sy) { found = true; break; }
          q.push([nx, ny]);
        }
      }
      if (!found) return;
      const n = from.get(sy * W + sx);
      if (n >= 0) { gx = (n % W) + 0.5; gy = Math.floor(n / W) + 0.5; }
      // Rätta in sig i rutan först så att hörn inte skärs av
      if (gx !== e.px && Math.abs(gy - (sy + 0.5)) < 0.01 && Math.abs(e.py - gy) > 0.12) { gx = sx + 0.5; }
      else if (gy !== e.py && Math.abs(gx - (sx + 0.5)) < 0.01 && Math.abs(e.px - gx) > 0.12) { gy = sy + 0.5; }
    }
    const l = Math.hypot(gx - e.px, gy - e.py), k = Math.min(1, (speed * dt) / (l || 1));
    e.px += (gx - e.px) * k; e.py += (gy - e.py) * k;
  }

  updateShade(e, dt, line) {
    const T = this.time, b = this.boss;
    if (e.phase > 0 && b) {
      // Bossens skuggor kommer först när den tappat så många lager, och försvinner med den
      if (b.mode === 'dead') { e.backAt = NEVER; return; }
      if (e.backAt === NEVER && b.layer >= e.phase && b.mode !== 'stun') { e.backAt = T; e.awake = true; }
    }
    if (e.backAt > T) { e.px = e.x + 0.5; e.py = e.y + 0.5; return; }
    if (this.frozen(e)) return; // isen skyddar den också
    const p = this.nearest(e.px, e.py, e.awake ? 99 : 7);
    if (!e.awake) {
      if (p && this.clearLine(e.px, e.py, p.x, p.y)) { e.awake = true; this.ev({ t: 'wake', x: e.px, y: e.py }); }
    } else if (p) this.hunt(e, p.x, p.y, e.speed, dt);
    if (line && e.awake && distToLine(line, e.px, e.py) < 0.5) {
      e.backAt = e.respawn > 0 ? T + e.respawn : NEVER + 1;
      e.awake = false;
      this.ev({ t: 'cut', x: e.px, y: e.py });
    }
  }

  // Den grundregeln alla jagande bossar delar: jaga, sikta, kasta sig fram, hämta andan och vackla
  prowl(e, dt, ph, prey) {
    const hx = e.x + 0.5, hy = e.y + 0.5, speed = ph.speed || 1.5;
    e.modeT += dt;
    const p = prey || this.nearest(e.px, e.py, 99);
    const near = p && Math.hypot(p.x - hx, p.y - hy) < e.range;
    if (e.mode === 'stun') {
      this.hunt(e, hx, hy, 4, dt);
      if (e.modeT > 2.2) { e.mode = 'chase'; e.modeT = 0; }
    } else if (e.mode === 'chase') {
      if (near) this.hunt(e, p.x, p.y, speed, dt); else this.hunt(e, hx, hy, speed, dt);
      if (ph.dash && near && e.modeT > ph.dash) {
        // Sikta: en tydlig varning innan den kastar sig framåt
        e.mode = 'aim'; e.modeT = 0;
        const d = Math.hypot(p.x - e.px, p.y - e.py) || 1, l = Math.min(6, d + 1.5);
        e.tx = e.px + ((p.x - e.px) / d) * l; e.ty = e.py + ((p.y - e.py) / d) * l;
        this.ev({ t: 'bossAim', x: e.px, y: e.py });
      }
    } else if (e.mode === 'aim') {
      if (e.modeT > 0.9) { e.mode = 'dash'; e.modeT = 0; }
    } else if (e.mode === 'dash') {
      const d = Math.hypot(e.tx - e.px, e.ty - e.py), k = Math.min(1, (9 * dt) / (d || 1));
      const nx = e.px + (e.tx - e.px) * k, ny = e.py + (e.ty - e.py) * k;
      if (d < 0.1 || e.modeT > 0.8 || this.tile(Math.floor(nx), Math.floor(ny)) === '#') { e.mode = 'rest'; e.modeT = 0; } else { e.px = nx; e.py = ny; }
    } else if (e.mode === 'rest') {
      // Andfådd efter utfallet: spelarnas chans
      // Står den mot en vägg vacklar den ut på golvet igen, så att det går att ställa sig på båda sidor
      if ([[1.6, 0], [-1.6, 0], [0, 1.6], [0, -1.6]].some(([ox, oy]) => this.tile(Math.floor(e.px + ox), Math.floor(e.py + oy)) === '#')) this.hunt(e, hx, hy, 1.8, dt);
      if (e.modeT > 2) { e.mode = 'chase'; e.modeT = 0; }
    }
  }

  updateBoss(e, dt, line) {
    if (e.mode === 'dead') return;
    if (BOSSES[e.kind]) return BOSSES[e.kind].update(this, e, dt);
    const ph = e.phases[e.layer] || {};
    e.shut = !!(ph.shield && ph.shield.length && !ph.shield.every((n) => this.signals[n]));
    if (this.frozen(e)) return;
    if (e.mode === 'sleep') {
      const p = this.nearest(e.px, e.py, 99);
      if (p && Math.hypot(p.x - e.x - 0.5, p.y - e.y - 0.5) < e.range && this.clearLine(e.px, e.py, p.x, p.y)) { e.mode = 'chase'; e.modeT = 0; this.ev({ t: 'bossWake', x: e.px, y: e.py }); }
      return;
    }
    const held = line && !e.shut && e.mode !== 'stun' && distToLine(line, e.px, e.py) < 0.65;
    this.prowl(e, dt, { ...ph, speed: (ph.speed || 1.5) * (held ? 0.5 : 1) });
    if (held) e.bind += dt / e.hold; else e.bind = Math.max(0, e.bind - dt * 0.04);
    if (e.bind >= 1) {
      e.bind = 0; e.layer++; e.modeT = 0;
      e.mode = e.layer >= e.phases.length ? 'dead' : 'stun';
      this.ev({ t: e.mode === 'dead' ? 'bossDead' : 'sever', x: e.px, y: e.py, left: e.phases.length - e.layer });
    }
  }

  // ---------- Rörelse ----------
  movePlayer(p, mx, my, dt) {
    p.mx = mx; p.my = my;
    if (!p.alive || this.outAt || this.swallowed(p)) return;
    const len = Math.hypot(mx, my);
    if (len > 1) { mx /= len; my /= len; }
    if (len > 0.25) p.dir = Math.abs(mx) > Math.abs(my) ? [Math.sign(mx), 0] : [0, Math.sign(my)];
    const sp = SPEED * dt;
    if (mx) this.moveAxis(p, mx * sp, 0, dt, true);
    if (my) this.moveAxis(p, 0, my * sp, dt, true);
  }

  // Flyttar längs en axel och stannar mot det som inte går att gå in i.
  // Rutor man redan står i blockerar inte, så att man alltid kan ta sig ut.
  moveAxis(p, dx, dy, dt, assist) {
    const r = PLAYER_R, E = 1e-4;
    if (dx) {
      let nx = p.x + dx;
      const cur = dx > 0 ? Math.floor(p.x + r - E) : Math.floor(p.x - r);
      const tx = dx > 0 ? Math.floor(nx + r - E) : Math.floor(nx - r);
      if (tx !== cur) {
        const y0 = Math.floor(p.y - r), y1 = Math.floor(p.y + r - E);
        let blocked = false;
        for (let ty = y0; ty <= y1; ty++) if (!this.canEnter(tx, ty, p)) blocked = true;
        if (blocked) {
          nx = dx > 0 ? tx - r - E : tx + 1 + r + E;
          // Hörnhjälp: glid in i öppningen om man nästan träffar den
          const cy = Math.floor(p.y);
          if (assist && this.canEnter(tx, cy, p)) {
            const off = cy + 0.5 - p.y;
            const step = Math.sign(off) * Math.min(Math.abs(off), SPEED * dt * 0.8);
            if (step) this.moveAxis(p, 0, step, dt, false);
          }
        }
      }
      p.x = nx;
    }
    if (dy) {
      let ny = p.y + dy;
      const cur = dy > 0 ? Math.floor(p.y + r - E) : Math.floor(p.y - r);
      const ty = dy > 0 ? Math.floor(ny + r - E) : Math.floor(ny - r);
      if (ty !== cur) {
        const x0 = Math.floor(p.x - r), x1 = Math.floor(p.x + r - E);
        let blocked = false;
        for (let tx = x0; tx <= x1; tx++) if (!this.canEnter(tx, ty, p)) blocked = true;
        if (blocked) {
          ny = dy > 0 ? ty - r - E : ty + 1 + r + E;
          const cx = Math.floor(p.x);
          if (assist && this.canEnter(cx, ty, p)) {
            const off = cx + 0.5 - p.x;
            const step = Math.sign(off) * Math.min(Math.abs(off), SPEED * dt * 0.8);
            if (step) this.moveAxis(p, step, 0, dt, false);
          }
        }
      }
      p.y = ny;
    }
  }

  // Slukad av en boss: man sitter fast tills någon kraft tar en därifrån
  swallowed(p) { return !!this.boss && this.boss.gulp === p.i + 1; }

  // Servern tar emot en position från klienten och godtar den om den går att nå.
  // Returnerar true om positionen fick rättas (klienten ska då hoppa till serverns läge).
  acceptPosition(p, nx, ny, maxDist) {
    if (!p.alive || !Number.isFinite(nx) || !Number.isFinite(ny)) return false;
    if (this.swallowed(p)) return Math.hypot(p.x - nx, p.y - ny) > 0.35;
    let dx = nx - p.x, dy = ny - p.y;
    const d = Math.hypot(dx, dy);
    if (d > 2.5) return true;
    if (d > maxDist) { dx *= maxDist / d; dy *= maxDist / d; }
    const steps = Math.max(1, Math.ceil(Math.max(Math.abs(dx), Math.abs(dy)) / 0.2));
    for (let i = 0; i < steps; i++) {
      this.moveAxis(p, dx / steps, 0, 0, false);
      this.moveAxis(p, 0, dy / steps, 0, false);
    }
    return Math.hypot(p.x - nx, p.y - ny) > 0.35;
  }

  // ---------- Block ----------
  moveBlock(b, dx, dy) {
    if (b.fixed) return false;
    const nx = b.x + dx, ny = b.y + dy;
    const t = this.tile(nx, ny);
    if (t === '#' || t === 'G' || t === ':') return false;
    if (this.solidAt(nx, ny) || this.playerOn(nx, ny)) return false;
    if (this.entAt(nx, ny, (e) => e.type === 'door')?.open === false) return false;
    const fe = this.floorEnt(nx, ny);
    if (fe && fe.type !== 'chime') return false;
    b.slide = t === '~' ? { dx, dy, t: 0 } : null; // på is glider det vidare tills något tar emot
    b.fx = b.x; b.fy = b.y; b.x = nx; b.y = ny; b.mt = this.time;
    if (t === '_') {
      b.removed = true; b.pull = null;
      this.setTile(nx, ny, '.');
      this.ev({ t: 'fill', x: nx, y: ny });
    }
    return true;
  }

  checkPush(p, dt) {
    if (!p.alive || Math.hypot(p.mx, p.my) < 0.5) { p.pushT = 0; return; }
    const d = Math.abs(p.mx) > Math.abs(p.my) ? [Math.sign(p.mx), 0] : [0, Math.sign(p.my)];
    const r = PLAYER_R;
    let tx, ty, gap, off;
    if (d[0]) {
      const edge = p.x + d[0] * r;
      tx = Math.floor(edge + d[0] * 0.06); ty = Math.floor(p.y);
      gap = d[0] > 0 ? tx - edge : edge - (tx + 1);
      off = Math.abs(p.y - (ty + 0.5));
    } else {
      const edge = p.y + d[1] * r;
      ty = Math.floor(edge + d[1] * 0.06); tx = Math.floor(p.x);
      gap = d[1] > 0 ? ty - edge : edge - (ty + 1);
      off = Math.abs(p.x - (tx + 0.5));
    }
    const b = this.entAt(tx, ty, (e) => PUSHABLE.has(e.type));
    if (!b || gap > 0.08 || off > 0.32) { p.pushT = 0; return; }
    if (!this.has(p, 'push')) {
      if (this.time > p.hintT && this.has(this.players[1], 'push')) { p.hintT = this.time + 5; this.ev({ t: 'heavy', p: p.i }); }
      return;
    }
    p.pushT += dt;
    if (p.pushT >= 0.15) {
      p.pushT = 0;
      if (this.moveBlock(b, d[0], d[1])) this.ev({ t: 'push', x: b.x, y: b.y });
    }
  }

  // ---------- Mål för förmågor (används även av klienten för att visa siktet) ----------
  entPos(e) { return e.px !== undefined ? [e.px, e.py] : [e.x + 0.5, e.y + 0.5]; }

  los(x0, y0, x1, y1) {
    const d = Math.hypot(x1 - x0, y1 - y0);
    const n = Math.ceil(d / 0.2);
    const ex = Math.floor(x1), ey = Math.floor(y1);
    for (let i = 1; i < n; i++) {
      const x = Math.floor(x0 + ((x1 - x0) * i) / n), y = Math.floor(y0 + ((y1 - y0) * i) / n);
      if (x === ex && y === ey) continue;
      if (this.tile(x, y) === '#') return false;
    }
    return true;
  }

  freezeTarget(p) {
    let best = null, bs = Infinity;
    for (const e of this.ents) {
      if (e.removed) continue;
      if (!(e.type === 'sentry' || ((e.type === 'shade' || e.type === 'boss') && this.present(e) && !(BOSSES[e.kind] && !BOSSES[e.kind].freeze)) || (e.type === 'mirror' && e.rotating > 0) || (e.type === 'door' && e.timer > 0))) continue;
      const [ex, ey] = this.entPos(e);
      const dx = ex - p.x, dy = ey - p.y, d = Math.hypot(dx, dy);
      if (d > ABILITIES.freeze.range || !this.los(p.x, p.y, ex, ey)) continue;
      const dot = d > 0.01 ? (dx * p.dir[0] + dy * p.dir[1]) / d : 1;
      const s = d * (dot > 0.5 ? 1 : dot > -0.2 ? 2.5 : 5);
      if (s < bs) { bs = s; best = e; }
    }
    return best;
  }

  linkTarget(p) {
    let best = null, bd = Infinity;
    for (const e of this.ents) {
      if (e.type !== 'terminal') continue;
      const d = Math.hypot(e.x + 0.5 - p.x, e.y + 0.5 - p.y);
      if (d <= ABILITIES.link.range && d < bd) { bd = d; best = e; }
    }
    return best;
  }

  magnetTarget(p) {
    const half = this.halfTarget(p);
    if (half) return half;
    let x = Math.floor(p.x), y = Math.floor(p.y);
    for (let i = 0; i < ABILITIES.magnet.range; i++) {
      x += p.dir[0]; y += p.dir[1];
      const t = this.tile(x, y);
      if (t === '#' || t === 'G') return null;
      const s = this.solidAt(x, y);
      if (s) return s.type === 'crate' ? s : null;
    }
    return null;
  }

  // Masken på en av de sönderslitna halvorna är av järn: magneten når den i blickriktningen
  halfTarget(p) {
    let best = null, bd = ABILITIES.magnet.range;
    for (const e of this.ents) {
      if (e.type !== 'boss' || e.kind !== 'sundered' || e.mode !== 'chase' || this.frozen(e)) continue;
      const dx = e.px - p.x, dy = e.py - p.y, along = dx * p.dir[0] + dy * p.dir[1], off = Math.abs(dx * p.dir[1]) + Math.abs(dy * p.dir[0]);
      if (along > 2 && along < bd && off < 1.2 && this.clearLine(p.x, p.y, e.px, e.py)) { bd = along; best = e; }
    }
    return best;
  }

  bridgeTiles(p) {
    const out = [];
    let x = Math.floor(p.x), y = Math.floor(p.y);
    for (let i = 0; i < ABILITIES.bridge.length; i++) {
      x += p.dir[0]; y += p.dir[1];
      if (this.tile(x, y) !== '_') break;
      out.push([x, y]);
    }
    return out;
  }

  interactTarget(p) {
    let best = null, bd = 1.4;
    for (const e of this.ents) {
      if (!(e.type === 'lever' || e.type === 'terminal' || e.type === 'dial' || e.type === 'bell' || (e.type === 'lamp' && (!e.role || e.role === this.colour(p))) || (e.type === 'mirror' && !e.fixed && !(e.rotating > 0)))) continue;
      const d = Math.hypot(e.x + 0.5 - p.x, e.y + 0.5 - p.y);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }

  // ---------- De nya krafternas mål ----------
  mate(p) { return this.players[1 - p.i]; }
  ahead(p, k = 1) { return [Math.floor(p.x) + p.dir[0] * k, Math.floor(p.y) + p.dir[1] * k]; }

  // Gnistans väg: rakt fram tills något tar emot. Speglar vänder den.
  sparkPath(p) {
    let [dx, dy] = p.dir, [x, y] = [Math.floor(p.x), Math.floor(p.y)], hit = null;
    const pts = [[p.x, p.y]];
    for (let n = 0; n < ABILITIES.spark.range * 2; n++) {
      x += dx; y += dy;
      const s = this.solidAt(x, y);
      if (this.tile(x, y) === '#' || (s && s.type !== 'mirror')) {
        if (s && s.type === 'brazier') hit = s;
        pts.push([x + 0.5 - (hit ? 0 : dx * 0.5), y + 0.5 - (hit ? 0 : dy * 0.5)]);
        break;
      }
      if (s) { pts.push([x + 0.5, y + 0.5]); [dx, dy] = s.orient === '/' ? [-dy, -dx] : [dy, dx]; }
    }
    return { pts, hit };
  }

  // Där Nova landar om Ask kastar henne: den bortersta lediga rutan inom räckhåll. Murar och dörrar stoppar kastet.
  tossSpot(p) {
    const n = this.mate(p);
    if (!n.alive || Math.hypot(n.x - p.x, n.y - p.y) > 1.6) return null;
    // Han måste nå henne: inget kast tvärs genom en vägg eller ett fönster
    const mx = Math.floor((n.x + p.x) / 2), my = Math.floor((n.y + p.y) / 2), at = (q) => Math.floor(q.x) === mx && Math.floor(q.y) === my;
    if (!at(p) && !at(n) && '#G'.includes(this.tile(mx, my))) return null;
    let best = null;
    for (let k = 1; k <= ABILITIES.toss.range; k++) {
      const [x, y] = this.ahead(p, k);
      if (this.tile(x, y) === '#' || this.entAt(x, y, (e) => (e.type === 'door' && !e.open) || (e.type === 'pillar' && e.up) || e.type === 'brittle')) break;
      if (k > 1 && this.tile(x, y) !== 'G' && this.canEnter(x, y, n)) best = { x, y };
    }
    return best;
  }
  dashSpot(p) {
    let best = null;
    for (let k = 1; k <= ABILITIES.dash.range; k++) {
      const [x, y] = this.ahead(p, k), v = this.floorEnt(x, y, 'veil');
      if ('#G'.includes(this.tile(x, y)) || this.solidAt(x, y) || (v && v.now !== this.colour(p))) break;
      if (this.canEnter(x, y, p)) best = { x, y };
    }
    return best;
  }
  // Rutan bredvid Ask där Nova hamnar när hon dras in
  reelSpot(p) {
    const n = this.mate(p), x0 = Math.floor(p.x), y0 = Math.floor(p.y);
    if (!n.alive || Math.hypot(n.x - p.x, n.y - p.y) < 1.8 || !this.threadLine()) return null;
    const near = Object.values(DIRS).map(([dx, dy]) => [x0 + dx, y0 + dy]).filter(([x, y]) => this.tile(x, y) !== '_' && this.canEnter(x, y, n) && !this.floorEnts.has(y * this.w + x))
      .sort((a, b) => Math.hypot(a[0] + 0.5 - n.x, a[1] + 0.5 - n.y) - Math.hypot(b[0] + 0.5 - n.x, b[1] + 0.5 - n.y))[0] || [x0, y0];
    return { x: near[0], y: near[1] };
  }
  held(p) { return p.carry ? this.ents.find((e) => e.id === p.carry) || null : null; }
  canPut(x, y) {
    const t = this.tile(x, y), fe = this.floorEnt(x, y);
    return !'#G:'.includes(t) && !(t === '_' && this.bridged(x, y)) && !this.solidAt(x, y) && !this.playerOn(x, y) && !(fe && fe.type !== 'chime') && !this.entAt(x, y, (e) => e.type === 'door');
  }
  carryTarget(p) {
    const [x, y] = this.ahead(p);
    if (p.carry) return this.canPut(x, y) ? { x, y } : null;
    return this.entAt(x, y, (e) => PUSHABLE.has(e.type) && !e.fixed && !e.slide && !e.pull);
  }
  smashTarget(p) { return this.entAt(...this.ahead(p), (e) => e.type === 'brittle'); }
  // Stampet når pelarna i det rum man står i: hela gruppen som den närmaste pelaren hör till
  stompTarget(p) {
    let best = null, bd = ABILITIES.stomp.range;
    for (const e of this.ents) {
      if (e.type !== 'pillar' || e.removed) continue;
      const d = Math.hypot(e.x + 0.5 - p.x, e.y + 0.5 - p.y);
      if (d < bd) { bd = d; best = e; }
    }
    return best;
  }
  // Flytta en spelare direkt till en annan plats, utan att den går rutorna emellan
  jump(p, x, y) {
    p.x = x; p.y = y; p.warp++; p.jumps = (p.jumps || 0) + 1;
    p.cell = [Math.floor(x), Math.floor(y)];
    p.gate = p.cell[1] * this.w + p.cell[0];
  }
  drop(p) {
    const e = this.held(p);
    p.carry = 0;
    if (e) { e.x = e.ox; e.y = e.oy; e.removed = false; }
  }

  // En boss som är öppen för just den här kraften
  foeTakes(p, a) { const e = this.boss; return !!e && e.mode !== 'dead' && !!BOSSES[e.kind]?.takes?.(this, e, p, a); }

  // Det mål en förmåga skulle träffa just nu (för siktet på skärmen)
  aim(p, a) {
    if (this.foeTakes(p, a)) return this.boss;
    if (a === 'swap') return this.threadLine() ? this.mate(p) : null;
    if (a === 'reel') return this.reelSpot(p) ? this.mate(p) : null;
    if (a === 'toss') return this.tossSpot(p);
    if (a === 'dash') return this.dashSpot(p);
    if (a === 'carry') return this.carryTarget(p);
    if (a === 'smash') return this.smashTarget(p);
    if (a === 'stomp') return this.stompTarget(p);
    if (a === 'spark') return this.sparkPath(p).hit;
    if (a === 'recall') return p.mark && { x: p.mark[0], y: p.mark[1] };
    if (a === 'freeze') return this.freezeTarget(p);
    if (a === 'link') return this.linkTarget(p);
    if (a === 'magnet') return this.magnetTarget(p);
    if (a === 'interact') return this.interactTarget(p);
    return null;
  }

  // ---------- Handlingar ----------
  action(i, a) {
    const p = this.players[i];
    if (!p || !p.alive || this.complete || this.outAt) return;
    if (a === 'interact') return this.interact(p);
    if (!ABILITIES[a] || !this.has(p, a) || ABILITIES[a].passive) return;
    const info = ABILITIES[a];
    if (info.toggle) {
      p[a] = !p[a];
      this.ev({ t: a === 'lantern' ? a : 'toggle', p: i, a, on: p[a], x: p.x, y: p.y });
      return;
    }
    if ((p.cd[a] || 0) > this.time) return;
    if (this.foeTakes(p, a)) { p.cd[a] = this.time + info.cooldown; BOSSES[this.boss.kind].power(this, this.boss); return; }
    const was = this.players.map((q) => ({ x: q.x, y: q.y })), pts = a === 'spark' ? this.sparkPath(p) : null;
    let ok = false;
    if (a === 'freeze') {
      const e = this.freezeTarget(p);
      if (e) {
        e.frozenUntil = this.time + (BOSSES[e.kind]?.freeze || info.duration);
        const [x, y] = this.entPos(e);
        this.ev({ t: 'freeze', x, y });
        ok = true;
      }
    } else if (a === 'link') {
      const e = this.linkTarget(p);
      if (e) {
        e.on = !e.on;
        this.ev({ t: 'link', x: e.x + 0.5, y: e.y + 0.5, p: i, on: e.on });
        ok = true;
      }
    } else if (a === 'bridge') {
      const tiles = this.bridgeTiles(p);
      if (tiles.length) {
        this.bridges.push({ id: ++this.bridgeId, until: this.time + info.duration, tiles });
        this.ev({ t: 'bridge', x: tiles[0][0] + 0.5, y: tiles[0][1] + 0.5 });
        ok = true;
      }
    } else if (a === 'magnet') {
      const e = this.magnetTarget(p);
      if (e && e.type === 'boss') {
        e.yank = this.time + 0.7;
        this.ev({ t: 'magnet', x: e.px, y: e.py });
        ok = true;
      } else if (e) {
        e.pull = { dx: -p.dir[0], dy: -p.dir[1], t: 0.1 };
        this.ev({ t: 'magnet', x: e.x + 0.5, y: e.y + 0.5 });
        ok = true;
      }
    }
    else ok = this.gift(p, a, info);
    if (ok) {
      p.cd[a] = this.time + info.cooldown;
      const e = this.boss; // bossen svarar på det som just hände
      if (e && e.mode !== 'dead' && e.mode !== 'sleep' && e.mode !== 'stun') BOSSES[e.kind]?.after?.(this, e, p, a, was, pts);
    }
    else this.ev({ t: 'fail', p: i, a });
  }

  // Krafterna som hittas längre ner i Valvet
  gift(p, a, info) {
    const T = this.time, n = this.mate(p), x0 = Math.floor(p.x), y0 = Math.floor(p.y);
    if (a === 'swap') {
      if (!this.threadLine()) return false;
      const [px, py, nx, ny] = [p.x, p.y, n.x, n.y];
      this.jump(p, nx, ny); this.jump(n, px, py);
      this.ev({ t: 'swap', x: px, y: py, x2: nx, y2: ny });
    } else if (a === 'echo') {
      this.echoes = [{ x: x0, y: y0, until: T + info.duration }];
      this.ev({ t: 'echo', x: x0 + 0.5, y: y0 + 0.5 });
    } else if (a === 'phase') { p.ghost = T + info.duration; this.ev({ t: 'phase', p: p.i, x: p.x, y: p.y }); }
    else if (a === 'mask') { p.mask = T + info.duration; this.ev({ t: 'mask', p: p.i, x: p.x, y: p.y }); }
    else if (a === 'recall') {
      if (!p.mark) { p.mark = [x0, y0]; this.ev({ t: 'mark', x: x0 + 0.5, y: y0 + 0.5 }); return true; }
      if (!this.canEnter(...p.mark, p)) return false;
      const [mx, my] = p.mark;
      this.ev({ t: 'recall', x: p.x, y: p.y, x2: mx + 0.5, y2: my + 0.5 });
      p.mark = null;
      this.jump(p, mx + 0.5, my + 0.5);
    } else if (a === 'spark') {
      const s = this.sparkPath(p);
      this.ev({ t: 'spark', pts: s.pts, hit: !!s.hit });
      if (s.hit) { if (!s.hit.active) this.ev({ t: 'brazier', x: s.hit.x + 0.5, y: s.hit.y + 0.5 }); s.hit.active = true; s.hit.until = T + s.hit.hold; }
    } else if (a === 'toss' || a === 'dash') {
      const to = a === 'toss' ? this.tossSpot(p) : this.dashSpot(p), who = a === 'toss' ? n : p;
      if (!to) return false;
      this.ev({ t: a, p: who.i, x: who.x, y: who.y, x2: to.x + 0.5, y2: to.y + 0.5 });
      this.jump(who, to.x + 0.5, to.y + 0.5);
    } else if (a === 'reel') {
      const to = this.reelSpot(p);
      if (!to) return false;
      this.ev({ t: 'reel', p: n.i, x: n.x, y: n.y, x2: to.x + 0.5, y2: to.y + 0.5 });
      this.jump(n, to.x + 0.5, to.y + 0.5);
    } else if (a === 'smash') {
      const e = this.smashTarget(p);
      if (!e) return false;
      e.removed = true;
      this.ev({ t: 'smash', x: e.x + 0.5, y: e.y + 0.5 });
    } else if (a === 'stomp') {
      const e = this.stompTarget(p);
      if (!e) return false;
      for (const o of this.ents) if (o.type === 'pillar' && o.grp === e.grp) o.up = !o.up;
      this.ev({ t: 'stomp', x: p.x, y: p.y });
    } else if (a === 'carry') {
      const e = this.carryTarget(p);
      if (!e) return false;
      if (!p.carry) { p.carry = e.id; e.removed = true; this.ev({ t: 'lift', x: e.x + 0.5, y: e.y + 0.5 }); return true; }
      const b = this.held(p), { x, y } = e;
      p.carry = 0;
      if (this.tile(x, y) === '_') { this.setTile(x, y, '.'); b.x = x; b.y = y; this.ev({ t: 'fill', x, y }); return true; }
      b.x = x; b.y = y; b.removed = false;
      this.ev({ t: 'thud', x: x + 0.5, y: y + 0.5 });
    } else return false;
    return true;
  }

  interact(p) {
    const e = this.interactTarget(p);
    if (!e) return;
    if (e.type === 'lever') {
      e.on = !e.on;
      if (e.twin) for (const o of this.ents) if (o.type === 'lever' && o.twin && o.out === e.out) o.on = e.on;
      this.ev({ t: 'lever', x: e.x + 0.5, y: e.y + 0.5, on: e.on });
    } else if (e.type === 'mirror') {
      e.orient = e.orient === '/' ? '\\' : '/';
      this.ev({ t: 'mirror', x: e.x + 0.5, y: e.y + 0.5 });
    } else if (e.type === 'dial') {
      e.sym = (e.sym + 1) % SYMBOLS;
      this.ev({ t: 'dial', x: e.x + 0.5, y: e.y + 0.5 });
    } else if (e.type === 'lamp') {
      const all = this.group(e);
      if (all.every((o) => o.on)) return; // klart: lamporna är låsta
      for (const o of all) if (o === e || (o.x === e.x && Math.abs(o.y - e.y) === LAMP_GAP) || (o.y === e.y && Math.abs(o.x - e.x) === LAMP_GAP)) o.on = !o.on;
      this.ev({ t: all.every((o) => o.on) ? 'solved' : 'lamp', x: e.x + 0.5, y: e.y + 0.5 });
    } else if (e.type === 'bell') {
      const all = this.ents.filter((o) => o.ox !== undefined && o.grp === e.grp);
      if (all.some((o) => this.playerOn(o.ox, o.oy))) { this.ev({ t: 'bellBlocked', p: p.i }); return; }
      for (const q of this.players) if (all.some((o) => o.id === q.carry)) q.carry = 0;
      for (const o of all) { o.x = o.ox; o.y = o.oy; o.slide = null; o.pull = null; o.removed = false; }
      this.ev({ t: 'bell', x: e.x + 0.5, y: e.y + 0.5 });
    } else if (e.type === 'terminal') {
      this.ev({ t: 'linkOnly', p: p.i });
    }
  }

  kill(p, why) {
    if (!p.alive) return;
    p.alive = false;
    p.ghost = p.mask = 0;
    if (p.carry) this.drop(p);
    p.respawnAt = this.time + 1.2;
    this.deaths++;
    const cost = this.hearts > 0 && p.i !== this.free;
    if (cost) this.hearts--;
    this.ev({ t: 'die', p: p.i, why, x: p.x, y: p.y, hp: cost ? this.hearts : undefined });
    if (cost && !this.hearts) { this.outAt = this.time + 2; this.ev({ t: 'out' }); }
  }

  cond(e) {
    if (!e.needs || !e.needs.length) return true;
    const c = e.mode === 'any' ? e.needs.some((n) => this.signals[n]) : e.needs.every((n) => this.signals[n]);
    return e.invert ? !c : c;
  }

  traceBeam(em, hits) {
    let [dx, dy] = DIRS[em.dir] || DIRS.r;
    let x = em.x, y = em.y;
    const pts = [[x + 0.5, y + 0.5]];
    const cells = [], met = new Set();
    for (let n = 0; n < 300; n++) {
      x += dx; y += dy;
      if (this.tile(x, y) === '#') { pts.push([x + 0.5 - dx * 0.5, y + 0.5 - dy * 0.5]); break; }
      const foe = this.boss, bulk = foe && foe.mode !== 'dead' && BOSSES[foe.kind]?.bulk;
      if (bulk && Math.hypot(foe.px - x - 0.5, foe.py - y - 0.5) < bulk) { pts.push([x + 0.5, y + 0.5]); break; } // en boss i vägen stoppar strålen
      const s = this.solidAt(x, y);
      if (s) {
        if (s.type === 'mirror') {
          pts.push([x + 0.5, y + 0.5]);
          [dx, dy] = s.orient === '/' ? [-dy, -dx] : [dy, dx];
          continue;
        }
        if (s.type === 'receiver') { pts.push([x + 0.5, y + 0.5]); hits.add(s); break; }
        pts.push([x + 0.5 - dx * 0.5, y + 0.5 - dy * 0.5]);
        break;
      }
      // Asks sköld stoppar strålen, Novas prisma vänder den dit hon tittar
      const who = this.players.find((p) => p.alive && (p.shield || p.prism) && Math.floor(p.x) === x && Math.floor(p.y) === y);
      if (who && who.shield) { pts.push([x + 0.5 - dx * 0.3, y + 0.5 - dy * 0.3]); break; }
      cells.push([x, y, dx !== 0]);
      if (who) {
        pts.push([x + 0.5, y + 0.5]);
        if (met.has(who.i) || (who.dir[0] === -dx && who.dir[1] === -dy)) break;
        met.add(who.i);
        [dx, dy] = who.dir;
      }
    }
    return { pts, cells };
  }

  // Spelaren har klivit från en ruta till nästa: statyer, sjungande stenar och sprucket golv svarar
  stepped(p, from, to) {
    const dx = to[0] - from[0], dy = to[1] - from[1];
    if (Math.abs(dx) <= 1 && Math.abs(dy) <= 1 && this.tile(...from) === '%' && this.tile(...to) === '%') {
      for (const g of this.ents) {
        if (g.type !== 'golem' || g.role !== p.role) continue;
        for (const [mx, my] of [[-dx, 0], [0, -dy]]) {
          if (!mx && !my) continue;
          const x = g.x + mx, y = g.y + my;
          if (this.tile(x, y) !== '%' || this.solidAt(x, y) || this.playerOn(x, y)) continue;
          g.x = x; g.y = y;
          this.ev({ t: 'golem', x: x + 0.5, y: y + 0.5 });
        }
      }
    }
    const left = this.floorEnt(...from, 'crack');
    if (left && left.on && !left.done && !left.gone && !this.players.some((o) => o !== p && o.alive && Math.floor(o.x) === from[0] && Math.floor(o.y) === from[1])) {
      left.gone = true;
      const all = this.group(left);
      this.ev({ t: 'crack', x: left.x + 0.5, y: left.y + 0.5 });
      if (all.every((e) => e.gone)) { for (const e of all) { e.gone = false; e.done = true; } this.ev({ t: 'solved', x: left.x + 0.5, y: left.y + 0.5 }); }
    }
    const c = this.floorEnt(...to, 'chime');
    if (c && (!c.role || c.role === this.colour(p))) {
      const all = this.group(c), k = all.filter((e) => e.lit).length, total = all.filter((e) => e.n > 0).length;
      if (k === total || c.lit) return;
      if (c.n === k + 1) { c.lit = true; this.ev({ t: k + 1 === total ? 'solved' : 'chime', n: c.sym, x: c.x + 0.5, y: c.y + 0.5 }); } else {
        for (const e of all) e.lit = false;
        if (c.n === 1) c.lit = true;
        this.ev({ t: c.lit ? 'chime' : 'wrong', n: c.sym, x: c.x + 0.5, y: c.y + 0.5 });
      }
    }
  }

  updateFloor(dt) {
    const T = this.time;
    for (const p of this.players) {
      if (!p.alive) { p.cell = null; p.gate = null; continue; }
      let c = [Math.floor(p.x), Math.floor(p.y)];
      if (p.cell && (p.cell[0] !== c[0] || p.cell[1] !== c[1])) this.stepped(p, p.cell, c);
      const k = c[1] * this.w + c[0];
      if (p.gate !== null && p.gate !== k) p.gate = null;
      const to = p.gate === k ? null : this.portalAt(...c);
      if (to && Math.hypot(p.x - c[0] - 0.5, p.y - c[1] - 0.5) < 0.36 && !this.solidAt(to.x, to.y)) {
        this.ev({ t: 'portal', x: p.x, y: p.y, x2: to.x + 0.5, y2: to.y + 0.5 });
        p.x = to.x + 0.5; p.y = to.y + 0.5; p.warp++;
        c = [to.x, to.y]; p.gate = to.y * this.w + to.x;
      }
      p.cell = c;
    }
    // Sprucket golv lagar sig när försöket är över: ingen står kvar på det, eller den som gör det kommer ingenstans
    const seen = new Set();
    for (const e of this.floorEnts.values()) {
      if (e.type !== 'crack' || e.done || seen.has(e.out)) continue;
      seen.add(e.out);
      const all = this.group(e);
      if (!all.some((o) => o.gone)) { e.idle = 0; continue; }
      const trying = this.players.some((p) => p.alive && p.cell && this.floorEnt(...p.cell, 'crack')?.out === e.out
        && Object.values(DIRS).some(([dx, dy]) => this.canEnter(p.cell[0] + dx, p.cell[1] + dy, p)));
      e.idle = trying && e.on ? 0 : (e.idle || 0) + dt;
      if (e.idle > 1.2) { e.idle = 0; for (const o of all) o.gone = false; this.ev({ t: 'mend', x: e.x + 0.5, y: e.y + 0.5 }); }
    }
  }

  // ---------- Ett steg i simuleringen ----------
  update(dt) {
    if (this.complete) return;
    this.time += dt;
    this.dt = dt;
    if (this.outAt) return;
    const T = this.time;

    for (const p of this.players) {
      if (!p.alive && T >= p.respawnAt) {
        p.alive = true; p.x = p.sx; p.y = p.sy; p.warp++;
        p.safe = T + SAFE; // skuggor och bossar ser en inte direkt efter ett fall
        this.ev({ t: 'respawn', p: p.i });
      }
    }
    if (this.more && this.boss.mode === 'dead' && (this.actT += dt) > 2.4) {
      this.loadAct(this.act + 1);
      this.ev({ t: 'act', n: this.act });
      return;
    }
    if (this.scene.zones) for (const p of this.players) {
      const z = p.alive ? this.zoneAt(p) : p.zone;
      if (z === p.zone) continue;
      p.zone = z;
      // Det man lånade i förra rummet blir kvar där
      if (p.carry && !this.has(p, 'carry')) this.drop(p);
      for (const a of ['lantern', 'prism', 'shield']) if (p[a] && !this.has(p, a)) p[a] = false;
      if (!this.has(p, 'recall')) p.mark = null;
      this.ev({ t: 'zone', p: p.i, z });
    }
    this.updateFloor(dt);
    for (const p of this.players) this.checkPush(p, dt);

    for (const e of this.ents) {
      if (!e.slide || e.removed) continue;
      e.slide.t += dt;
      if (e.slide.t < 0.07) continue;
      const { dx, dy } = e.slide;
      if (!this.moveBlock(e, dx, dy)) { e.slide = null; this.ev({ t: 'thud', x: e.x + 0.5, y: e.y + 0.5 }); }
    }

    for (const e of this.ents) {
      if (!e.pull || e.removed) continue;
      e.pull.t += dt;
      if (e.pull.t >= 0.13) {
        e.pull.t = 0;
        if (!this.moveBlock(e, e.pull.dx, e.pull.dy)) e.pull = null;
      }
    }

    const before = this.bridges.length;
    this.bridges = this.bridges.filter((b) => b.until > T);
    if (this.bridges.length !== before) this.ev({ t: 'bridgeEnd' });
    if (this.echoes.length && this.echoes[0].until <= T) { this.echoes = []; this.ev({ t: 'echoEnd' }); }

    // Tråden tänder kristaller, klipper skuggor och binder bossar
    const line = this.thread = this.threadLine();
    for (const e of this.ents) {
      if (e.type === 'crystal') {
        const on = line && distToLine(line, e.x + 0.5, e.y + 0.5) < 0.4;
        if (on) {
          e.hitT += dt;
          if (e.hitT >= e.charge) {
            if (!e.active) { e.active = true; this.ev({ t: 'crystal', x: e.x + 0.5, y: e.y + 0.5 }); }
            e.until = T + e.linger;
          }
        } else {
          e.hitT = 0;
          if (e.active && !e.latch && T >= e.until) { e.active = false; this.ev({ t: 'crystalOff' }); }
        }
      } else if (e.type === 'shade') this.updateShade(e, dt, line);
      else if (e.type === 'boss') {
        this.updateBoss(e, dt, line);
        if (this.more) for (const v of this.events) if (v.t === 'bossDead') v.t = 'faceFall'; // bara ett ansikte som faller av
      }
    }

    // Signaler från plattor, spakar, terminaler och mottagare
    const sig = {};
    for (const e of this.ents) {
      if (e.type === 'plate') {
        const was = e.pressed;
        const who = this.playerCenterOn(e.x, e.y), burnt = who && !who.shield && !who.prism && this.beams.some((b) => b.cells.some(([x, y]) => x === e.x && y === e.y)); // den som just bränns hinner inte trycka ner den
        e.pressed = !!((!e.heavy && ((who && !burnt) || this.echoes.some((o) => o.x === e.x && o.y === e.y))) || this.entAt(e.x, e.y, (b) => HEAVY.has(b.type) && !b.slide));
        if (e.pressed !== was) this.ev({ t: e.pressed ? 'plateOn' : 'plateOff', x: e.x + 0.5, y: e.y + 0.5 });
        if (e.pressed) e.until = T + e.linger;
        if (e.pressed || (e.linger > 0 && e.until > T)) sig[e.out] = true;
      } else if ((e.type === 'lever' || e.type === 'terminal') && e.on) sig[e.out] = true;
      else if ((e.type === 'receiver' || e.type === 'crystal') && e.active) sig[e.out] = true;
      else if (e.type === 'crack' && e.done) sig[e.out] = true;
      else if (e.type === 'brazier') {
        if (e.active && e.hold > 0 && e.until <= T) { e.active = false; this.ev({ t: 'crystalOff' }); }
        if (e.active) sig[e.out] = true;
      }
      else if (e.type === 'dial' || e.type === 'lamp' || e.type === 'chime') {
        if (e.out in sig) continue;
        sig[e.out] = this.group(e).every((o) => (o.type === 'dial' ? o.sym === o.goal : o.type === 'lamp' ? o.on : o.lit || !o.n));
      } else if (e.type === 'shade' && e.out && e.backAt > T) sig[e.out] = true;
      else if (e.type === 'boss') { if (e.mode === 'dead' && !this.more) sig[e.out] = true; for (const n of BOSSES[e.kind]?.signals?.(e) || []) sig[n] = true; }
    }
    this.signals = sig;

    for (const e of this.ents) {
      if (e.type === 'door') {
        const c = this.cond(e);
        let want;
        if (e.timer > 0) {
          if (c && !e.prevCond) e.openUntil = T + e.timer;
          e.prevCond = c;
          if (this.frozen(e)) { if (e.open) e.openUntil = Math.max(e.openUntil, T + dt); }
          want = c || T < e.openUntil;
        } else want = c;
        if (e.latch && e.open) want = true;
        if (!want && e.open && (this.playerOn(e.x, e.y, 0.02) || this.entAt(e.x, e.y, (b) => PUSHABLE.has(b.type)))) want = true;
        if (want !== e.open) { e.open = want; this.ev({ t: want ? 'doorOpen' : 'doorClose', x: e.x + 0.5, y: e.y + 0.5 }); }
      } else if (e.type === 'veil') {
        const was = e.now;
        e.now = e.needs.length && this.cond(e) ? ROLES[1 - ROLES.indexOf(e.role)] : e.role;
        if (was !== e.now && !this.ents.some((o) => o.type === 'veil' && o.flipT === T)) { e.flipT = T; this.ev({ t: 'veils' }); }
      } else if (e.type === 'portal') {
        const was = e.open;
        e.open = (e.latch && e.open && e.needs.length > 0) || this.cond(e);
        if (e.open && !was) this.ev({ t: 'gate', x: e.x + 0.5, y: e.y + 0.5 });
      } else if (e.type === 'glyph') e.seen = this.cond(e);
      else if (e.type === 'crack') e.on = this.cond(e);
      else if (e.type === 'mist') { e.on = this.cond(e); e.clear = e.off.some((n) => sig[n]); } else if (e.type === 'spike') e.safe = e.off.some((n) => sig[n]);
      else if (e.type === 'emitter') {
        e.active = this.cond(e);
      } else if (e.type === 'mirror' && e.rotating > 0 && !this.frozen(e)) {
        e.rotT += dt;
        if (e.rotT >= e.rotating) { e.rotT -= e.rotating; e.orient = e.orient === '/' ? '\\' : '/'; }
      } else if (e.type === 'sentry' && !this.frozen(e)) {
        const len = Math.hypot(e.bx - e.ax, e.by - e.ay);
        if (len > 0) {
          e.s += (e.sd * e.speed * dt) / len;
          if (e.s >= 1) { e.s = 1; e.sd = -1; } else if (e.s <= 0) { e.s = 0; e.sd = 1; }
        }
        e.px = e.ax + (e.bx - e.ax) * e.s + 0.5;
        e.py = e.ay + (e.by - e.ay) * e.s + 0.5;
      }
    }

    // Laserstrålar
    const hits = new Set();
    this.beams = [];
    for (const e of this.ents) if (e.type === 'emitter' && e.active) this.beams.push(this.traceBeam(e, hits));
    if (this.boss && BOSSES[this.boss.kind]?.rays) for (const r of BOSSES[this.boss.kind].rays(this, this.boss)) this.beams.push(this.traceBeam(r, hits));
    for (const e of this.ents) {
      if (e.type !== 'receiver') continue;
      if (hits.has(e)) {
        e.hitT += dt;
        if (!e.active && e.hitT >= e.charge) { e.active = true; this.ev({ t: 'charged', x: e.x + 0.5, y: e.y + 0.5 }); }
      } else {
        e.hitT = 0;
        if (!e.latch) e.active = false;
      }
    }

    // Faror
    const r = PLAYER_R - 0.06;
    for (const p of this.players) {
      if (!p.alive) continue;
      if (!p.prism && !p.shield) for (const b of this.beams) {
        for (const [x, y, h] of b.cells) {
          const bx0 = h ? x : x + 0.4, bx1 = h ? x + 1 : x + 0.6, by0 = h ? y + 0.4 : y, by1 = h ? y + 0.6 : y + 1;
          // Den som trampar på en platta i strålen kan inte trycka sig intill kanten av rutan
          const on = Math.floor(p.x) === x && Math.floor(p.y) === y && this.ents.some((e) => e.type === 'plate' && e.x === x && e.y === y);
          if (on || (p.x + r > bx0 && p.x - r < bx1 && p.y + r > by0 && p.y - r < by1)) { this.kill(p, 'laser'); break; }
        }
        if (!p.alive) break;
      }
      if (!p.alive) continue;
      for (const e of this.ents) {
        if (e.type === 'sentry' && !this.frozen(e) && Math.hypot(e.px - p.x, e.py - p.y) < 0.62) { this.kill(p, 'sentry'); break; }
      }
      if (!(p.safe > T)) for (const e of this.ents) {
        if (e.type === 'boss' ? bossHits(this, e, p) : e.type === 'shade' && e.awake && this.present(e) && !this.frozen(e) && Math.hypot(e.px - p.x, e.py - p.y) < 0.58) { this.kill(p, e.type); break; }
      }
      if (!p.alive) continue;
      const fe = this.floorEnt(Math.floor(p.x), Math.floor(p.y));
      if (fe?.type === 'mist' && fe.fake && !fe.clear) this.kill(p, 'mist');
      else if (fe?.type === 'spike' && this.spikeUp(fe)) this.kill(p, 'spike');
      else if (!this.floorOK(Math.floor(p.x), Math.floor(p.y)) && this.tile(Math.floor(p.x), Math.floor(p.y)) !== 'G') this.kill(p, 'fall');
    }

    // Fragment och kontrollpunkter
    for (const e of this.ents) {
      if (e.type === 'shard' && !e.taken) {
        for (const p of this.players) {
          if (p.alive && Math.hypot(e.x + 0.5 - p.x, e.y + 0.5 - p.y) < 0.6) {
            e.taken = true; this.shards++;
            this.ev({ t: 'shard', x: e.x + 0.5, y: e.y + 0.5 });
            break;
          }
        }
      } else if (e.type === 'checkpoint') {
        for (const p of this.players) {
          if (p.alive && Math.hypot(e.x + 0.5 - p.x, e.y + 0.5 - p.y) < 0.7 && (p.sx !== e.x + 0.5 || p.sy !== e.y + 0.5)) {
            p.sx = e.x + 0.5; p.sy = e.y + 0.5;
            if (!e.lit) { e.lit = true; this.ev({ t: 'checkpoint', x: e.x + 0.5, y: e.y + 0.5 }); }
          }
        }
      }
    }

    // Båda på utgången = banan klar
    if (!this.outAt && this.players.every((p) => p.alive && this.tile(Math.floor(p.x), Math.floor(p.y)) === 'E')) {
      this.complete = true;
      this.ev({ t: 'complete' });
    }
  }

  // ---------- Nätverk ----------
  snapshot(withTiles, events = []) {
    return {
      t: r3(this.time),
      ep: this.epoch,
      ac: this.act || undefined,
      rev: this.rev,
      tiles: withTiles ? this.tiles.map((r) => r.join('')) : undefined,
      p: this.players.map((p) => ({ x: r3(p.x), y: r3(p.y), d: p.dir, a: p.alive, l: p.lantern, w: p.warp, cd: p.cd, fx: [p.prism ? 1 : 0, p.shield ? 1 : 0, r3(p.ghost), r3(p.mask), p.mark, p.carry] })),
      e: this.ents.map((e) => (DYN[e.type] || []).map((k) => (typeof e[k] === 'number' ? r3(e[k]) : e[k]))),
      b: this.bridges.map((b) => [b.id, r3(b.until), b.tiles]),
      ec: this.echoes.map((e) => [e.x, e.y, r3(e.until)]),
      bm: this.beams.map((b) => b.pts),
      sh: this.shards,
      dn: this.deaths,
      hp: [this.hearts, this.maxHearts, r3(this.outAt)],
      c: this.complete,
      ev: events,
    };
  }

  // Används av klienten. Den egna spelarens position behålls (förutsägelse) om den inte ska rättas.
  applySnapshot(s, me) {
    if (this.level.acts && (s.ac || 0) !== this.act) this.loadAct(s.ac || 0);
    if (s.tiles) this.tiles = s.tiles.map((r) => r.split(''));
    if (s.rev !== undefined) this.rev = s.rev;
    this.time = s.t;
    s.e.forEach((vals, i) => {
      const e = this.ents[i];
      if (!e) return;
      (DYN[e.type] || []).forEach((k, j) => { e[k] = vals[j]; });
    });
    this.bridges = s.b.map(([id, until, tiles]) => ({ id, until, tiles }));
    this.echoes = (s.ec || []).map(([x, y, until]) => ({ x, y, until }));
    this.beams = s.bm.map((pts) => ({ pts, cells: [] }));
    this.shards = s.sh;
    this.deaths = s.dn;
    if (s.hp) [this.hearts, this.maxHearts, this.outAt] = s.hp;
    this.complete = s.c;
    const newEpoch = s.ep !== this.epoch;
    this.epoch = s.ep;
    s.p.forEach((sp, i) => {
      const p = this.players[i];
      const snap = i !== me || newEpoch || sp.w !== p.warp || !sp.a || !p.alive;
      p.alive = sp.a; p.lantern = sp.l; p.warp = sp.w; p.cd = sp.cd;
      if (sp.fx) { [p.prism, p.shield] = [!!sp.fx[0], !!sp.fx[1]]; [, , p.ghost, p.mask, p.mark, p.carry] = sp.fx; }
      if (snap) { p.x = sp.x; p.y = sp.y; }
      if (i !== me) p.dir = sp.d;
    });
  }
}
