// Det oändliga Valvet: våningar som byggs av rum som alla följer samma regler som kampanjen.
// Samma frö och våning ger alltid samma bana, så servern och båda spelarna bygger likadant.
// Varje rum har en egen lösning (solution) som tools/test-vault.mjs spelar upp, så att vi vet
// att varje våning går att klara. Slumpen väljer rum, lägen och svårighet men hittar aldrig på nya regler.
import { MAX_LIGHT } from './sim.js';

export const BOSS_EVERY = 5;
export const isBossFloor = (f) => f % BOSS_EVERY === 0;
// Efter en förlust börjar man om på våningen efter den senast besegrade bossen
export const restFloor = (f) => Math.floor((f - 1) / BOSS_EVERY) * BOSS_EVERY + 1;
// Ljuset som följer med till nästa våning. En besegrad boss fyller på allt.
export const nextLight = (f, left) => (isBossFloor(f) ? MAX_LIGHT : Math.max(1, Math.min(MAX_LIGHT, left)));

function rngOf(seed) {
  let a = seed >>> 0;
  const r = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  r.int = (lo, hi) => lo + Math.floor(r() * (hi - lo + 1));
  r.pick = (arr) => arr[Math.floor(r() * arr.length)];
  r.shuffle = (arr) => { const a = [...arr]; for (let i = a.length - 1; i > 0; i--) { const j = r.int(0, i); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  return r;
}

const H = 9, MID = 4;
const blank = (w) => Array.from({ length: H }, (_, y) => Array.from({ length: w }, (_, x) => (y === 0 || y === H - 1 || x === w - 1 ? '#' : '.')));
const col = (g, x, c, y0 = 1, y1 = H - 2) => { for (let y = y0; y <= y1; y++) g[y][x] = c; };
const cdReady = (i, a) => ['until', (s) => (s.players[i].cd[a] || 0) < s.time, a + ' ready'];

// ---------- Rummen ----------
// Varje rum är nio rutor högt. Man kommer in i (0, 4) och går ut genom dörren i sista kolumnen.
// ch() ger en ny färgkanal. Dörrar och kristaller med guldram förblir öppna och tända.
const ROOMS = {
  // Hitta en enda linje som tänder alla kristaller samtidigt
  constellation({ rng, ch, lvl }) {
    const w = 11;
    for (;;) {
      const g = blank(w), ents = [];
      const P = [rng.int(1, 2), rng.int(1, 7)], Q = [rng.int(7, 9), rng.int(1, 7)];
      const dist = (x, y) => {
        const dx = Q[0] - P[0], dy = Q[1] - P[1], k = ((x - P[0]) * dx + (y - P[1]) * dy) / (dx * dx + dy * dy);
        return [Math.hypot(x - P[0] - dx * k, y - P[1] - dy * k), k];
      };
      const near = [], far = [];
      for (let y = 1; y < H - 1; y++) for (let x = 1; x < w - 2; x++) {
        const [d, k] = dist(x, y);
        if (d < 0.25 && k > 0.18 && k < 0.82) near.push([x, y]);
        else if (d > 1.1 && !(y === MID && (x < 2 || x > w - 4))) far.push([x, y]);
      }
      const n = lvl >= 4 ? 3 : 2;
      const cs = rng.shuffle(near).slice(0, n);
      if (cs.length < n || P[1] === Q[1]) continue;
      const needs = [];
      for (const [x, y] of cs) { const o = ch(); needs.push(o); ents.push({ type: 'crystal', x, y, out: o, charge: 0.4 }); }
      for (const [x, y] of rng.shuffle(far).slice(0, 4 + Math.min(4, lvl))) g[y][x] = '#';
      const solid = new Set(cs.map(String));
      const seen = flood(g, 0, MID, solid);
      if (![P, Q, [w - 2, MID]].every((p) => seen.has(String(p)))) { ch.back(n); continue; }
      return { g, ents, door: { needs, latch: true }, solve: [['go', { 0: P, 1: Q }], ['wait', 0.7]] };
    }
  },

  // Skuggolv som kräver Novas lykta, sedan en avgrund som kräver Asks bro
  gaps({ rng, ch }) {
    const w = 12, g = blank(w), o = ch();
    col(g, 2, ':'); col(g, 3, ':'); col(g, 4, ':');
    const wide = rng.int(2, 3);
    for (let i = 0; i < wide; i++) col(g, 7 + i, '_');
    const ly = rng.pick([2, 6]);
    return {
      g, ents: [{ type: 'lever', x: 10, y: ly, out: o }], door: { needs: [o], latch: true },
      solve: [
        ['lantern', true], ['go', { 0: [1, 4], 1: [0, 4] }], ['go', { 0: [3, 4], 1: [1, 4] }], ['go', { 0: [4, 4], 1: [2, 4] }], ['go', { 0: [5, 4], 1: [4, 4] }],
        ['go', { 0: [5, 3], 1: [5, 4] }], ['go', { 1: [6, 4] }], cdReady(1, 'bridge'), ['go', { 0: [5, 4] }], ['face', 1, 'r'], ['act', 1, 'bridge'],
        ['go', { 0: [10, 4], 1: [10, ly + (ly < 4 ? 1 : -1)] }], ['act', 1, 'interact'], ['lantern', false],
      ],
    };
  },

  // Ask ger lasern ström, Nova fryser den snurrande spegeln i rätt ögonblick
  spinner({ rng, ch, lvl }) {
    const w = 11, g = blank(w), p = ch(), o = ch(), mx = rng.int(5, 6);
    const ents = [
      { type: 'emitter', x: 1, y: 2, dir: 'r', needs: [p] },
      { type: 'mirror', x: mx, y: 2, orient: '/', rotating: lvl >= 5 ? 0.9 : 1.2 },
      { type: 'receiver', x: mx, y: 7, out: o, charge: 2, latch: true },
      { type: 'plate', x: 2, y: 6, out: p },
    ];
    const m = (s, ox, oy, fy) => s.ents.find((e) => e.type === 'mirror' && e.x === ox + mx && e.y === oy + fy(2));
    return {
      g, ents, door: { needs: [o], latch: true },
      solve: [
        ['go', { 0: [3, 4], 1: [2, 6] }], cdReady(0, 'freeze'),
        ['untilAt', (s, ox, oy, fy) => { const e = m(s, ox, oy, fy); return e.orient === (fy(0) ? '/' : '\\') && e.rotT < 0.15; }], ['act', 0, 'freeze'], ['wait', 2.3],
        ['go', { 1: [2, 5] }],
      ],
    };
  },

  // Ett block fyller avgrunden, nästa håller plattan. Novas Link når terminalen i väggen.
  weights({ rng, ch }) {
    const w = 12, g = blank(w), a = ch(), b = ch();
    col(g, 5, '_');
    for (const x of [3, 4]) { g[1][x] = '#'; g[3][x] = '#'; }
    for (const [x, y] of [[7, 5], [8, 5], [7, 7], [8, 7], [9, 6]]) g[y][x] = '#';
    const tx = rng.int(8, 9);
    for (const x of [tx - 1, tx + 1]) g[1][x] = '#';
    g[2][tx] = '#';
    return {
      g, door: { needs: [a, b], latch: true },
      ents: [{ type: 'block', x: 3, y: 2 }, { type: 'block', x: 7, y: 6 }, { type: 'plate', x: 8, y: 6, out: a }, { type: 'terminal', x: tx, y: 1, out: b }],
      solve: [
        ['go', { 1: [2, 2] }], ['push', 1, 'r', 2], ['go', { 0: [6, 4], 1: [6, 6] }], ['push', 1, 'r', 1], ['wait', 0.3], cdReady(0, 'link'), ['act', 0, 'link'],
      ],
    };
  },

  // Magneten drar en låda i avgrunden, sedan en till plattan
  magnets({ rng, ch }) {
    const w = 11, g = blank(w), a = ch(), b = ch();
    const up = rng.int(1, 2);
    col(g, 4, '_');
    g[6][4] = '#'; g[5][8] = '#'; g[7][8] = '#'; g[6][9] = '#';
    g[1][2] = '#'; g[2][1] = '#';
    g[1][0] = '#'; // terminalens skåp
    return {
      g, door: { needs: [a, b], latch: true },
      ents: [{ type: 'crate', x: 7, y: up + 1 }, { type: 'crate', x: 8, y: 6 }, { type: 'plate', x: 6, y: 6, out: a }, { type: 'terminal', x: 1, y: 1, out: b }],
      solve: [
        ['go', { 0: [2, 4], 1: [3, up + 1] }], cdReady(0, 'link'), ['act', 0, 'link'], cdReady(1, 'magnet'), ['face', 1, 'r'], ['act', 1, 'magnet'], ['wait', 1],
        ['go', { 0: [5, 4], 1: [5, 6] }], cdReady(1, 'magnet'), ['face', 1, 'r'], ['act', 1, 'magnet'], ['wait', 0.8],
      ],
    };
  },

  // Klipp alla skuggor med Tråden
  nest({ rng, ch, lvl }) {
    const w = 12, g = blank(w), n = lvl >= 8 ? 3 : 2, needs = [], ents = [];
    const spots = rng.shuffle([[8, 2], [9, 6], [7, 6], [9, 3]]).slice(0, n);
    for (const [x, y] of spots) { const o = ch(); needs.push(o); ents.push({ type: 'shade', x, y, out: o, respawn: 0, speed: Math.min(2.3, 1.4 + lvl * 0.06) }); }
    for (const [x, y] of rng.pick([[[4, 2], [4, 6]], [[4, 3], [4, 5]], [[5, 2], [5, 6], [3, 4]]])) g[y][x] = '#';
    return { g, ents, door: { needs, latch: true }, solve: [['go', { 0: [1, 3], 1: [1, 5] }], ['fight', needs]] };
  },

  // Var sin sida av glaset: ni öppnar vägen för varandra, sedan tänder Tråden kristallen mellan er
  lanes({ rng, ch }) {
    const w = 12, g = blank(w), a = ch(), b = ch(), c = ch();
    for (let x = 1; x <= 8; x++) g[MID][x] = 'G';
    for (const y of [1, 3, 5, 7]) g[y][5] = '#';
    const cx = rng.int(7, 8), top = rng.int(0, 1);
    g[MID][cx] = '.';
    return {
      g, door: { needs: [c], latch: true },
      ents: [
        { type: 'plate', x: rng.int(2, 3), y: 6, out: a }, { type: 'door', x: 5, y: 2, needs: [a] },
        { type: 'lever', x: 7, y: 1, out: b }, { type: 'door', x: 5, y: 6, needs: [b] },
        { type: 'crystal', x: cx, y: MID, out: c, charge: 0.6, latch: true },
      ],
      solve: (ents) => [
        ['go', { [top]: [4, 2], [1 - top]: [ents[0].x, 6] }], ['go', { [top]: [7, 2] }], ['act', top, 'interact'], ['wait', 0.2],
        ['go', { [top]: [cx, 2], [1 - top]: [cx, 6] }], ['wait', 1],
      ],
    };
  },

  // Frys väktarna, stå sedan på var sin platta samtidigt
  patrol({ rng, ch, lvl }) {
    const w = 12, g = blank(w), a = ch(), b = ch(), v = Math.min(2.8, 2 + lvl * 0.08);
    for (let x = 3; x <= 7; x++) for (const y of [1, 2, 6, 7]) g[y][x] = '#';
    const x2 = 7, up = rng() < 0.5;
    const pass = (x) => [
      cdReady(0, 'freeze'), ['face', 0, 'r'],
      ['untilAt', (s, ox, oy) => { const e = s.ents.find((q) => q.type === 'sentry' && q.ax === ox + x); return s.freezeTarget(s.players[0]) === e && Math.abs(e.py - (oy + MID + 0.5)) > 0.5; }],
      ['act', 0, 'freeze'],
    ];
    return {
      g, door: { needs: [a, b], latch: true },
      ents: [
        { type: 'sentry', x: 3, y: up ? 3 : 5, to: [3, up ? 5 : 3], speed: v }, { type: 'sentry', x: x2, y: up ? 5 : 3, to: [x2, up ? 3 : 5], speed: v },
        { type: 'plate', x: 9, y: 1, out: a }, { type: 'plate', x: 9, y: 7, out: b },
      ],
      solve: [
        ['go', { 0: [1, 4], 1: [1, 5] }], ...pass(3), ['go', { 0: [5, 4], 1: [5, 5] }],
        ...pass(x2), ['go', { 0: [9, 1], 1: [9, 7] }], ['wait', 0.2],
      ],
    };
  },

  // Lasern klipper Tråden. Skjut ett block i strålen så når Tråden båda kristallerna.
  severed({ rng, ch }) {
    const w = 12, g = blank(w), a = ch(), b = ch(), row = rng.pick([6, 7]);
    for (const [x, y] of [[3, 2], [4, 2], [3, 4], [4, 4], [6, 3]]) g[y][x] = '#';
    return {
      g, door: { needs: [a, b], latch: true },
      ents: [
        { type: 'emitter', x: 5, y: 1, dir: 'd' }, { type: 'block', x: 3, y: 3 },
        { type: 'crystal', x: 4, y: row, out: a, charge: 0.4 }, { type: 'crystal', x: 7, y: row, out: b, charge: 0.4 },
      ],
      solve: [['go', { 1: [2, 3] }], ['push', 1, 'r', 2], ['go', { 0: [8, row], 1: [3, row] }], ['wait', 0.7]],
    };
  },
};

function flood(g, sx, sy, solid) {
  const seen = new Set([sx + ',' + sy]), q = [[sx, sy]];
  for (const [x, y] of q) for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const k = (x + dx) + ',' + (y + dy);
    if (seen.has(k) || g[y + dy]?.[x + dx] !== '.' || solid.has(k)) continue;
    seen.add(k); q.push([x + dx, y + dy]);
  }
  return seen;
}

const POOL = [[1, 'constellation'], [1, 'gaps'], [1, 'weights'], [1, 'lanes'], [2, 'nest'], [2, 'magnets'], [3, 'spinner'], [4, 'severed'], [4, 'patrol']];
const FLIP_DIR = { u: 'd', d: 'u', l: 'l', r: 'r' }, FLIP_OR = { '/': '\\', '\\': '/' };

// Flyttar rummets lösning till dess plats i banan
function place(cmds, ox, oy, flip) {
  const fy = (y) => (flip ? H - 1 - y : y);
  const dir = (d) => (flip ? FLIP_DIR[d] : d);
  return cmds.map(([op, ...a]) => {
    if (op === 'go') return ['go', Object.fromEntries(Object.entries(a[0]).map(([i, [x, y]]) => [i, [ox + x, oy + fy(y)]]))];
    if (op === 'face') return ['face', a[0], dir(a[1])];
    if (op === 'push') return ['push', a[0], dir(a[1]), a[2]];
    if (op === 'untilAt') return ['until', (s) => a[0](s, ox, oy, fy), 'the right moment'];
    return [op, ...a];
  });
}

const NAMES = ['The Warden', 'The Hollow', 'The Pendulum', 'The Weaver', 'The Unlit'];

function bossFloor(f, rng, ch) {
  const k = f / BOSS_EVERY, w = 21, h = 13;
  const g = Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => (y === 0 || y === h - 1 || x === 0 || x === w - 1 || x === w - 4 ? '#' : '.')));
  const z = ch(), ents = [];
  g[6][w - 4] = '.';
  ents.push({ type: 'door', x: w - 4, y: 6, needs: [z], latch: true }, { type: 'checkpoint', x: 2, y: 6 });
  for (const y of [5, 6, 7]) g[y][w - 2] = 'E';
  const spots = rng.pick([[[6, 3], [6, 9], [12, 3], [12, 9]], [[5, 4], [5, 8], [9, 2], [9, 10], [13, 4], [13, 8]], [[8, 3], [10, 9], [5, 8], [13, 4]]]);
  const shields = k >= 2 ? Math.min(2, k - 1) : 0;
  const phases = [];
  for (let i = 0; i < 3; i++) phases.push({ speed: Math.min(2, 1.3 + i * 0.2 + k * 0.08), ...(i + k >= 2 ? { dash: Math.max(3.6, 6 - i - k * 0.3) } : {}) });
  spots.forEach(([x, y], i) => {
    if (i < shields) {
      const o = ch();
      ents.push({ type: 'crystal', x, y, out: o, charge: 0.5, linger: 8 });
      phases[2 - i].shield = [o];
    } else g[y][x] = '#';
  });
  ents.push({ type: 'boss', x: 10, y: 6, out: z, name: NAMES[(k - 1) % NAMES.length], phases, hold: Math.min(2.4, 1.8 + k * 0.1), range: 11 });
  for (let i = 0; i < Math.min(3, k); i++) ents.push({ type: 'shade', x: [14, 3, 14][i], y: [2, 10, 10][i], phase: 1 + (i % 2), speed: 1.6, respawn: 9 });
  return {
    g, ents, spawn: [[2, 5], [2, 7]],
    solution: [['go', { 0: [5, 5], 1: [5, 7] }], ['fight', [z]], ['wait', 0.3], ['go', { 0: [w - 2, 5], 1: [w - 2, 7] }]],
  };
}

function roomFloor(f, rng, ch) {
  const count = f < 3 ? 2 : f < 8 ? 3 : 4;
  const picks = rng.shuffle(POOL.filter(([min]) => min <= f).map(([, n]) => n)).slice(0, count);
  const g = Array.from({ length: H }, () => ['#']);
  const ents = [], solution = [];
  // Starten: två rutor före det första rummet
  for (const [y, row] of g.entries()) row.push(...(y === 0 || y === H - 1 ? '##' : y >= 3 && y <= 5 ? '..' : '##'));
  for (const name of picks) {
    const ox = g[0].length, flip = rng() < 0.5, fy = (y) => (flip ? H - 1 - y : y);
    const r = ROOMS[name]({ rng, ch, lvl: f });
    const w = r.g[0].length;
    for (let y = 0; y < H; y++) g[y].push(...r.g[fy(y)]);
    const solve = typeof r.solve === 'function' ? r.solve(r.ents) : r.solve;
    for (const e of r.ents) {
      const o = { ...e, x: ox + e.x, y: fy(e.y) };
      if (flip && e.dir) o.dir = FLIP_DIR[e.dir];
      if (flip && e.orient) o.orient = FLIP_OR[e.orient];
      if (e.to) o.to = [ox + e.to[0], fy(e.to[1])];
      ents.push(o);
    }
    g[MID][ox + w - 1] = '.';
    ents.push({ type: 'door', x: ox + w - 1, y: MID, ...r.door }, { type: 'checkpoint', x: ox, y: MID });
    solution.push(['go', { 0: [ox, MID], 1: [ox - 1, MID] }], ...place(solve, ox, 0, flip), ['wait', 0.3], ['go', { 0: [ox + w - 2, MID] }], ['go', { 0: [ox + w, MID], 1: [ox + w - 2, MID] }]);
  }
  const ex = g[0].length;
  for (const [y, row] of g.entries()) row.push(...(y >= 3 && y <= 5 ? '.EE#' : '####'));
  solution.push(['go', { 0: [ex + 2, 3], 1: [ex + 1, 5] }]);
  return { g, ents, spawn: [[1, 3], [1, 5]], solution };
}

export function makeFloor(seed, floor, light = MAX_LIGHT) {
  const rng = rngOf(Math.imul((seed >>> 0) + 1, 2654435761) ^ Math.imul(floor, 40503));
  let n = 0;
  const ch = () => 'abcdefghijklmnopqrstuvwxy'[n++ % 25];
  ch.back = (k) => { n -= k; };
  const boss = isBossFloor(floor);
  const r = boss ? bossFloor(floor, rng, ch) : roomFloor(floor, rng, ch);
  const taken = new Set([...r.ents.map((e) => e.x + ',' + e.y), ...r.spawn.map(String)]);
  // Ett minnesfragment per våning: det ger tillbaka ett ljus
  const free = [];
  r.g.forEach((row, y) => row.forEach((c, x) => { if (c === '.' && y !== MID && !taken.has(x + ',' + y)) free.push([x, y]); }));
  const reach = flood(r.g, ...r.spawn[0], new Set(r.ents.filter((e) => ['block', 'crate', 'lever', 'terminal', 'emitter', 'mirror', 'receiver', 'crystal'].includes(e.type)).map((e) => e.x + ',' + e.y)));
  const spot = rng.pick(free.filter((p) => reach.has(String(p))));
  if (spot) r.ents.push({ type: 'shard', x: spot[0], y: spot[1] });
  return {
    id: `vault-${seed}-${floor}`,
    name: boss ? `Floor ${floor} · ${r.ents.find((e) => e.type === 'boss').name}` : `Floor ${floor}`,
    tiles: r.g.map((row) => row.join('')),
    entities: [{ type: 'spawn', role: 'nova', x: r.spawn[0][0], y: r.spawn[0][1] }, { type: 'spawn', role: 'ask', x: r.spawn[1][0], y: r.spawn[1][1] }, ...r.ents],
    abilities: { nova: ['lantern', 'freeze', 'link'], ask: ['push', 'bridge', 'magnet'] },
    dark: !boss && floor >= 6 && rng() < 0.3,
    light,
    hint: boss ? 'Stand on opposite sides and keep the Thread through its heart. If it wears a shell, light the crystal with the same colour first.' : 'Every door shows coloured dots. Find what sends the same colours. Gold frames stay lit or open.',
    solution: r.solution,
  };
}
