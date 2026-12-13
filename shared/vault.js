// Det oändliga Valvet: våningar som byggs av rum som alla följer samma regler som kampanjen.
// Samma frö och våning ger alltid samma bana, så servern och båda spelarna bygger likadant.
// Varje rum har en egen lösning (solution) som tools/test-vault.mjs spelar upp, så att vi vet
// att varje våning går att klara. Slumpen väljer rum, lägen och svårighet men hittar aldrig på nya regler.
import { MAX_LIGHT } from './sim.js';
import { fold, foldSolution } from './shape.js';
import { PUZZLES, flood } from './puzzles.js';

export const BOSS_EVERY = 5;
export const isBossFloor = (f) => f % BOSS_EVERY === 0;
// Efter en förlust börjar man om på våningen efter den senast besegrade bossen
export const restFloor = (f) => Math.floor((f - 1) / BOSS_EVERY) * BOSS_EVERY + 1;
// Ljuset som följer med till nästa våning. En besegrad boss fyller på allt.
export const nextLight = (f, left) => (isBossFloor(f) ? MAX_LIGHT : Math.max(1, Math.min(MAX_LIGHT, left)));

export function rngOf(seed) {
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
    return {
      g, ents, door: { needs: [o], latch: true },
      solve: [
        ['go', { 0: [3, 4], 1: [2, 6] }], cdReady(0, 'freeze'),
        ['untilAt', (s, at) => { const [x, y] = at.pt(mx, 2), e = s.ents.find((q) => q.type === 'mirror' && q.x === x && q.y === y); return e.orient === at.or('\\') && e.rotT < 0.15; }], ['act', 0, 'freeze'], ['wait', 2.3],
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
      ['untilAt', (s, at) => {
        const e = s.freezeTarget(s.players[0]), [cx, cy] = at.pt(x, MID);
        return e?.type === 'sentry' && Math.hypot(e.px - cx - 0.5, e.py - cy - 0.5) > 0.5 && Math.hypot(e.px - cx - 0.5, e.py - cy - 0.5) < 2;
      }],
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

// [första våningen, namn]. Svårare sorter kommer in senare, men alla hinner visas innan någon kommer tillbaka.
const POOL = [[1, 'constellation'], [1, 'gaps'], [1, 'cipher'], [1, 'mist'], [1, 'lamps'], [1, 'weights'], [1, 'melody'], [2, 'portals'], [2, 'lanes'], [2, 'breath'], [2, 'nest'],
  [3, 'veils'], [3, 'spikes'], [3, 'magnets'], [3, 'ice'], [4, 'spinner'], [4, 'twins'], [4, 'severed'], [4, 'patrol']];
const roomsOn = (f) => (isBossFloor(f) ? 0 : f < 3 ? 2 : f < 11 ? 3 : 4);
// Rummen delas ut som en kortlek: varje sort kommer en gång per varv, och ordningen rubbas bara lite
// mellan varven. Därför kommer ingen sort tillbaka förrän minst tretton andra rum har passerat.
function roomsFor(seed, f) {
  const rng = rngOf(Math.imul((seed >>> 0) + 3, 2246822519));
  let skip = 0;
  for (let i = 1; i < f; i++) skip += roomsOn(i);
  const key = new Map(POOL.map(([min, n]) => [n, min * 1.6 + rng() * 2.2]));
  const seq = POOL.map(([, n]) => n).sort((a, b) => key.get(a) - key.get(b));
  while (seq.length < skip + 4) {
    const last = seq.slice(-POOL.length);
    for (let i = 0; i < last.length; i += 4) seq.push(...rng.shuffle(last.slice(i, i + 4)));
  }
  return seq.slice(skip, skip + roomsOn(f));
}
const FLIP_DIR = { u: 'd', d: 'u', l: 'l', r: 'r' }, FLIP_OR = { '/': '\\', '\\': '/' };

// Flyttar rummets lösning till dess plats i remsan. fold() viker sedan remsan till den färdiga banan.
function place(cmds, ox, flip, H) {
  const fy = (y) => (flip ? H - 1 - y : y);
  const dir = (d) => (flip ? FLIP_DIR[d] : d);
  return cmds.map(([op, ...a]) => {
    if (op === 'go') return ['go', Object.fromEntries(Object.entries(a[0]).map(([i, [x, y]]) => [i, [ox + x, fy(y)]]))];
    if (op === 'face') return ['face', a[0], dir(a[1])];
    if (op === 'push') return ['push', a[0], dir(a[1]), a[2]];
    if (op === 'untilAt') return ['until', (s, sh) => a[0](s, { pt: (x, y) => sh.pt(ox + x, fy(y)), or: (o) => sh.or(ox, flip ? FLIP_OR[o] : o) }), 'the right moment'];
    return [op, ...a];
  });
}

// Rummens form: hörn, nischer och pelare som aldrig står i vägen för det man ska göra
const CUTS = {
  plain: () => [],
  octagon: (w, H) => corners(w, H, [[0, 0], [1, 0], [0, 1]]),
  round: (w, H) => corners(w, H, [[0, 0], [1, 0], [2, 0], [0, 1], [0, 2]]),
  notched: (w, H) => corners(w, H, [[0, 0]]),
  teeth: (w, H) => { const r = []; for (let x = 2; x < w - 2; x += 3) r.push([x, 1], [x, H - 2]); return r; },
  wedge: (w, H) => [[1, 1], [2, 1], [3, 1], [1, 2], [2, 2]].flatMap(([x, y]) => [[x, y], [x, H - 1 - y]]),
  funnel: (w, H) => [1, 2, 3].flatMap((k) => Array.from({ length: 4 - k }, (_, i) => [w - 2 - i, k])).flatMap(([x, y]) => [[x, y], [x, H - 1 - y]]),
};
const corners = (w, H, cells) => cells.flatMap(([x, y]) => [[1 + x, 1 + y], [w - 2 - x, 1 + y], [1 + x, H - 2 - y], [w - 2 - x, H - 2 - y]]);

function carve(r, solve, style) {
  const w = r.g[0].length, H = r.g.length, MID = (H - 1) / 2, keep = new Set();
  const near = (x, y, d) => { for (let b = -d; b <= d; b++) for (let a = -d; a <= d; a++) keep.add((x + a) + ',' + (y + b)); };
  for (const e of r.ents) { near(e.x, e.y, 1); if (e.type === 'block' || e.type === 'crate') near(e.x, e.y, 2); }
  for (const [op, a] of solve) if (op === 'go') for (const p of Object.values(a)) near(...p, 0);
  // Håll linjen mellan spelarna fri där de ska stå med Tråden
  for (const [op, a] of solve) if (op === 'go' && a[0] && a[1]) for (let k = 0; k <= 24; k++) near(Math.round(a[0][0] + ((a[1][0] - a[0][0]) * k) / 24), Math.round(a[0][1] + ((a[1][1] - a[0][1]) * k) / 24), 1);
  const solid = new Set(r.ents.filter((e) => !['shade', 'plate', 'chime', 'spike'].includes(e.type)).map((e) => e.x + ',' + e.y));
  const count = () => flood(r.g, 0, MID, solid).size;
  let open = count();
  for (const [x, y] of CUTS[style](w, H)) {
    if (keep.has(x + ',' + y) || y === MID || r.g[y]?.[x] !== '.') continue;
    const was = flood(r.g, 0, MID, solid).has(x + ',' + y);
    r.g[y][x] = '#';
    const n = count();
    if (n < open - (was ? 1 : 0)) r.g[y][x] = '.'; else open = n; // får aldrig stänga av en del av rummet
  }
}

const NAMES = ['The Warden', 'The Hollow', 'The Pendulum', 'The Weaver', 'The Unlit'];

// Bossarnas salar: N och K = start, P = viloplats, Z = dörr, B = boss, 1–4 = pelare eller kristaller, s = skuggor
const ARENAS = [
  [
    '#####################', '#................#..#', '#.............s..#..#', '#.....1.....2....#..#', '#................#..#', '#.N..............#.E#', '#.P.......B......Z..#',
    '#.K..............#.E#', '#................#..#', '#.....3.....4....#..#', '#..s..........s..#..#', '#................#..#', '#####################',
  ], [
    '#####################', '#######.....#########', '#####.........#######', '####.........s.######', '###....1...2....#####', '##...............#..#', '##.N.............#.E#', '##.P.....B.......Z..#',
    '##.K.............#.E#', '##...............#..#', '###....3...4....#####', '####.s.......s.######', '#####.........#######', '#######.....#########', '#####################',
  ], [
    '###################', '#####...N.K...#####', '###......P......###', '##............s..##', '#.................#', '#.......___.......#', '#...1.._____..2...#', '#......__B__......#',
    '#...3...___...4...#', '#.................#', '##..s.........s..##', '###.............###', '#####.........#####', '#########Z#########', '########...########', '########E.E########', '###################',
  ], [
    '#######################', '########.......########', '########...1...########', '#####............s#####', '###...__.......__...###', '#.....__.......__.....#', '#.N...................#', '#.P..3.....B.......2..#',
    '#.K...................#', '#.....__.......__.....#', '###...__.......__...###', '#####s...........s#####', '########...4...########', '########.......########', '###########Z###########', '#########.....#########', '#########.E.E.#########', '#######################',
  ], [
    '#######################', '#####...........#######', '###.................###', '##...1.........2..s..##', '#.......#.....#.......#', '#.N...................#', '#.P...__...B...__.....#', '#.K...................#',
    '#.......#.....#.......#', '##.s.3.........4..s..##', '###.................###', '#######.........#######', '###########Z###########', '#########.....#########', '#########.E.E.#########', '#######################',
  ],
];

function bossFloor(f, rng, ch) {
  const k = f / BOSS_EVERY, z = ch(), ents = [], at = {}, shades = [], exits = [];
  const g = rng.pick(ARENAS).map((row) => [...row]);
  g.forEach((row, y) => row.forEach((c, x) => {
    if (c === 'E') exits.push([x, y]);
    if ('#._E'.includes(c)) return;
    row[x] = '.';
    if (c === 's') shades.push([x, y]); else at[c] = [x, y];
  }));
  // Bossen i den ihåliga salen svävar över avgrunden
  if (g[at.B[1]][at.B[0] - 1] === '_') g[at.B[1]][at.B[0]] = '_';
  ents.push({ type: 'door', x: at.Z[0], y: at.Z[1], needs: [z], latch: true }, { type: 'checkpoint', x: at.P[0], y: at.P[1] });
  const shields = k >= 2 ? Math.min(2, k - 1) : 0;
  const phases = [];
  for (let i = 0; i < 3; i++) phases.push({ speed: Math.min(2, 1.3 + i * 0.2 + k * 0.08), ...(i + k >= 2 ? { dash: Math.max(3.6, 6 - i - k * 0.3) } : {}) });
  rng.shuffle([1, 2, 3, 4]).forEach((c, i) => {
    const [x, y] = at[c];
    if (i < shields) {
      const o = ch();
      ents.push({ type: 'crystal', x, y, out: o, charge: 0.5, linger: 8 });
      phases[2 - i].shield = [o];
    } else if (g.length < 15 || g[0].length === 21) g[y][x] = '#';
  });
  ents.push({ type: 'boss', x: at.B[0], y: at.B[1], out: z, name: NAMES[(k - 1) % NAMES.length], phases, hold: Math.min(2.4, 1.8 + k * 0.1), range: 12 });
  for (let i = 0; i < Math.min(3, k); i++) ents.push({ type: 'shade', x: shades[i][0], y: shades[i][1], phase: 1 + (i % 2), speed: 1.6, respawn: 9 });
  return {
    g, ents, spawn: [at.N, at.K], bends: [],
    solution: [['fight', [z]], ['wait', 0.3], ['go', { 0: exits[0], 1: exits[1] }]],
  };
}

// picks: rummens namn, eller [namn, inställningar] för kampanjens salar (tools/halls.mjs)
export function roomFloor(f, rng, ch, picks, H = 9) {
  const MID = (H - 1) / 2;
  const g = Array.from({ length: H }, () => ['#']);
  const ents = [], solution = [], doors = [];
  // Starten: två rutor före det första rummet
  for (const [y, row] of g.entries()) row.push(...(y === 0 || y === H - 1 ? '##' : Math.abs(y - MID) < 2 ? '..' : '##'));
  for (const pick of picks) {
    if (g[0].length > 44 && H === 9) break; // banan får vara högst 64 rutor innan den viks
    const [name, opts] = Array.isArray(pick) ? pick : [pick, {}];
    const ox = g[0].length, flip = rng() < 0.5, fy = (y) => (flip ? H - 1 - y : y);
    const r = (PUZZLES[name] || ROOMS[name])({ rng, ch, lvl: f, h: H, ...opts });
    const w = r.g[0].length;
    const solve = typeof r.solve === 'function' ? r.solve(r.ents) : r.solve;
    if (!r.raw) carve(r, solve, opts.cut || rng.pick(name === 'nest' ? ['plain', 'notched', 'octagon'] : Object.keys(CUTS))); // skuggorna kräver svängrum
    for (let y = 0; y < H; y++) g[y].push(...r.g[fy(y)]);
    for (const e of r.ents) {
      const o = { ...e, x: ox + e.x, y: fy(e.y) };
      if (flip && e.dir) o.dir = FLIP_DIR[e.dir];
      if (flip && e.orient) o.orient = FLIP_OR[e.orient];
      if (e.to) o.to = [ox + e.to[0], fy(e.to[1])];
      ents.push(o);
    }
    g[MID][ox + w - 1] = '.';
    ents.push({ type: 'door', x: ox + w - 1, y: MID, ...r.door }, { type: 'checkpoint', x: ox, y: MID });
    solution.push(['go', { 0: [ox, MID], 1: [ox - 1, MID] }], ...place(solve, ox, flip, H), ['wait', 0.3], ['go', { 0: [ox + w - 2, MID] }], ['go', { 0: [ox + w, MID], 1: [ox + w - 2, MID] }]);
    doors.push(ox + w);
  }
  const ex = g[0].length;
  for (const [y, row] of g.entries()) row.push(...(Math.abs(y - MID) < 2 ? '.EE#' : '####'));
  solution.push(['go', { 0: [ex + 2, MID - 1], 1: [ex + 1, MID + 1] }]);
  return { g, ents, spawn: [[1, MID - 1], [1, MID + 1]], solution, doors, picks };
}

// Viker våningen så att rummen ligger efter en slingrande väg i stället för på rad
function windingPath(r, rng) {
  if (!r.doors) return fold(r.g, [], { flipX: rng() < 0.5, flipY: rng() < 0.5 });
  for (let tries = 0; tries < 60; tries++) {
    const bends = r.doors.filter(() => rng() < 0.75).map((at) => ({ at, turn: rng() < 0.5 ? 'cw' : 'ccw', profile: r.g.map((_, y) => (y === (r.g.length - 1) / 2 ? '.' : '#')) }));
    const sh = fold(r.g, bends, { flipX: rng() < 0.5, flipY: rng() < 0.5, transpose: rng() < 0.4, max: 52 });
    if (bends.length && sh) return sh;
  }
  return fold(r.g);
}

// Ny miljö för varje våning: alla hinner visas innan någon kommer tillbaka
const LOOKS = ['beacon', 'garden', 'archive', 'frost', 'clockwork', 'bound', 'vault', 'engine'];
const themeFor = (seed, f) => rngOf(Math.imul((seed >>> 0) + 7, 40503)).shuffle(LOOKS)[(f - 1) % LOOKS.length];

export function makeFloor(seed, floor, light = MAX_LIGHT) {
  const rng = rngOf(Math.imul((seed >>> 0) + 1, 2654435761) ^ Math.imul(floor, 40503));
  let n = 0;
  const ch = () => 'abcdefghijklmnopqrstuvwxy'[n++ % 25];
  ch.back = (k) => { n -= k; };
  const boss = isBossFloor(floor);
  const r = boss ? bossFloor(floor, rng, ch) : roomFloor(floor, rng, ch, roomsFor(seed, floor));
  const sh = windingPath(r, rng);
  r.solution = foldSolution(r.solution, sh, r.spawn);
  const path = new Set(r.g[0].map((_, x) => String(sh.pt(x, MID))));
  r.g = sh.g;
  r.ents = r.ents.map(sh.ent);
  r.spawn = r.spawn.map((p) => sh.pt(...p));
  const taken = new Set([...r.ents.map((e) => e.x + ',' + e.y), ...r.spawn.map(String)]);
  // Ett minnesfragment per våning: det ger tillbaka ett ljus
  const free = [];
  r.g.forEach((row, y) => row.forEach((c, x) => { if (c === '.' && !path.has(x + ',' + y) && !taken.has(x + ',' + y)) free.push([x, y]); }));
  const reach = flood(r.g, ...r.spawn[0], new Set(r.ents.filter((e) => ['block', 'crate', 'lever', 'terminal', 'emitter', 'mirror', 'receiver', 'crystal', 'dial', 'lamp', 'golem', 'bell'].includes(e.type)).map((e) => e.x + ',' + e.y)));
  const spot = rng.pick(free.filter((p) => reach.has(String(p))));
  if (spot) r.ents.push({ type: 'shard', x: spot[0], y: spot[1] });
  return {
    id: `vault-${seed}-${floor}`,
    name: boss ? `Floor ${floor} · ${r.ents.find((e) => e.type === 'boss').name}` : `Floor ${floor}`,
    tiles: r.g.map((row) => row.join('')),
    entities: [{ type: 'spawn', role: 'nova', x: r.spawn[0][0], y: r.spawn[0][1] }, { type: 'spawn', role: 'ask', x: r.spawn[1][0], y: r.spawn[1][1] }, ...r.ents],
    abilities: { nova: ['lantern', 'freeze', 'link'], ask: ['push', 'bridge', 'magnet'] },
    dark: !boss && floor >= 6 && rng() < 0.4 && !r.picks.some((n) => PUZZLES[n]), // de nya rummen måste gå att se
    light,
    theme: themeFor(seed, floor),
    hint: boss ? 'Stand on opposite sides and keep the Thread through its heart. If it wears a shell, light the crystal with the same colour first.' : 'Every door shows coloured dots. Find what sends the same colours. Gold frames stay lit or open.',
    rooms: r.picks,
    solution: r.solution,
  };
}
