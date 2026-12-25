// Rum som bara går att klara med spelarnas krafter. Samma format som i rooms.js och puzzles.js:
// man kommer in i (0, 4) och går ut i sista kolumnen. USES säger vilka krafter varje rum kräver.
//   TRIALS    hela pusselrum byggda kring en kraft
//   PASSAGES  korta hinder på vägen mellan rummen. De flesta saknar dörr: det är själva hindret som spärrar.
import { GIFT_USES } from './gifts.js';

const H = 9, MID = 4;
const blank = (w) => Array.from({ length: H }, (_, y) => Array.from({ length: w }, (_, x) => (y === 0 || y === H - 1 || x === w - 1 ? '#' : '.')));
const col = (g, x, c, y0 = 1, y1 = H - 2) => { for (let y = y0; y <= y1; y++) g[y][x] = c; };
const ready = (i, a) => ['until', (s) => (s.players[i].cd[a] || 0) < s.time, a + ' ready'];

// En slingrande stig av rutor från (x0, y0) till kolumn x1. Varannan kolumn svänger den upp eller ner.
function trail(rng, x0, x1, y0, lo, hi, end = null) {
  const p = [[x0, y0]];
  let y = y0;
  for (let x = x0 + 1; x <= x1; x++) {
    p.push([x, y]);
    if ((x - x0) % 2 || x === x1) {
      const to = x >= x1 - 1 && end !== null ? end : rng.int(lo, hi);
      while (y !== to) { y += Math.sign(to - y); p.push([x, y]); }
    }
  }
  return p;
}

export const TRIALS = {
  // Nova går på glasgången och lyser, Ask går på skuggstigen under. Asks spak släpper ut Nova.
  gloom({ rng, ch }) {
    const w = 13, g = blank(w), a = ch(), b = ch();
    for (let x = 1; x <= 9; x++) { g[MID][x] = 'G'; col(g, x, '_', 5, 7); }
    col(g, 9, '#', 1, 3); g[2][9] = '.';
    const path = trail(rng, 1, 9, rng.int(5, 6), 5, 6);
    for (const [x, y] of path) g[y][x] = ':';
    const lx = rng.int(3, 7), solve = [['lantern', true], ['go', { 0: [1, 3], 1: [0, path[0][1]] }]];
    for (let i = 1; i < path.length; i += 2) solve.push(['go', { 0: [Math.min(8, path[i][0]), 3], 1: path[i] }]);
    solve.push(['go', { 1: path[path.length - 1] }], ['go', { 1: [10, path[path.length - 1][1]] }], ['go', { 0: [lx, 2], 1: [11, 6] }], ['act', 0, 'interact'], ['act', 1, 'interact'], ['wait', 0.3], ['go', { 0: [10, 2] }], ['lantern', false]);
    return { g, raw: true, door: { needs: [a, b], latch: true }, solve, ents: [{ type: 'lever', x: 11, y: 7, out: a }, { type: 'lever', x: lx, y: 1, out: b }, { type: 'door', x: 9, y: 2, needs: [a] }] };
  },

  // Dörren hinner stänga innan den som står på plattan kommer fram. Frys den när den är öppen.
  gate({ rng, ch }) {
    const w = 12, g = blank(w), p = ch(), dy = rng.int(1, 7), px = rng.int(1, 2), py = dy < 4 ? rng.int(6, 7) : rng.int(1, 2);
    col(g, 8, '#'); g[dy][8] = '.';
    const dir = rng() < 0.5, wall = rng.int(4, 5);
    if (dir) for (let y = 1; y < H - 1; y++) if (y !== MID && y !== dy && y !== py) g[y][wall] = '#';
    return {
      g, door: null, ents: [{ type: 'plate', x: px, y: py, out: p }, { type: 'door', x: 8, y: dy, needs: [p], timer: 0.8 }],
      solve: [['go', { 0: [7, dy], 1: [px, py] }], ['wait', 0.3], ['go', { 0: [9, dy] }], ready(0, 'freeze'), ['face', 0, 'l'], ['act', 0, 'freeze'], ['go', { 0: [10, dy], 1: [9, dy] }]],
    };
  },

  // Ask går genom tre slussar. Nova styr dem från andra sidan glaset med Link.
  airlock({ rng, ch }) {
    const w = 13, g = blank(w), a = ch(), b = ch(), c = ch(), X = [2, 8], flip = rng() < 0.5;
    col(g, 0, '.');
    for (let x = 1; x <= 10; x++) { g[MID][x] = 'G'; g[1][x] = '#'; }
    const at = { [a]: X[flip ? 1 : 0], [b]: X[flip ? 0 : 1] };
    for (const x of X) g[1][x] = '.';
    col(g, 10, '#', 1, 3); g[3][10] = '.';
    const rows = [0, 1, 2].map(() => rng.int(5, 7));
    [3, 6, 9].forEach((x, i) => { col(g, x, '#', 5, 7); g[rows[i]][x] = '.'; });
    const third = rng.pick([a, b]), link = (o) => [['go', { 0: [at[o], 2] }], ready(0, 'link'), ['act', 0, 'link'], ['wait', 0.3]];
    return {
      g, raw: true, door: { needs: [c], latch: true },
      ents: [
        { type: 'terminal', x: at[a], y: 1, out: a }, { type: 'terminal', x: at[b], y: 1, out: b }, { type: 'lever', x: 11, y: 7, out: c }, { type: 'door', x: 10, y: 3, needs: [c], latch: true },
        { type: 'door', x: 3, y: rows[0], needs: [a] }, { type: 'door', x: 6, y: rows[1], needs: [b] }, { type: 'door', x: 9, y: rows[2], needs: [third], invert: true },
      ],
      solve: [['go', { 0: [1, 2], 1: [2, rows[0]] }], ...link(a), ['go', { 1: [4, rows[1]] }], ...link(b), ['go', { 1: [7, rows[2]] }], ...link(third), ['go', { 1: [11, 6] }], ['act', 1, 'interact'], ['wait', 0.3], ['go', { 0: [11, 3] }]],
    };
  },

  // Öar i avgrunden: en bro i taget, och en avstickare till spaken
  stepping({ rng, ch }) {
    const w = 13, g = blank(w), o = ch(), r = rng.int(1, 2), ix = rng.int(4, 5), right = rng() < 0.5;
    for (let x = 2; x <= 9; x++) col(g, x, '_');
    for (const x of [ix, ix + 1]) for (const y of [r, r + 1, 6, 7]) g[y][x] = '.';
    const lx = right ? ix + 1 : ix, sx = right ? ix : ix + 1;
    return {
      g, raw: true, door: { needs: [o], latch: true }, ents: [{ type: 'lever', x: lx, y: 7, out: o }],
      solve: [
        ['go', { 0: [1, r + 1], 1: [1, r] }], ready(1, 'bridge'), ['face', 1, 'r'], ['act', 1, 'bridge'], ['go', { 0: [ix, r], 1: [ix + 1, r] }],
        ['go', { 1: [sx, r + 1] }], ready(1, 'bridge'), ['face', 1, 'd'], ['act', 1, 'bridge'], ['go', { 1: [sx, 7] }], ['act', 1, 'interact'],
        ['go', { 1: [sx, 6] }], ready(1, 'bridge'), ['face', 1, 'u'], ['act', 1, 'bridge'], ['go', { 1: [sx, r + 1] }], ['go', { 0: [ix, r], 1: [ix + 1, r] }],
        ready(1, 'bridge'), ['face', 1, 'r'], ['act', 1, 'bridge'], ['go', { 0: [10, r], 1: [11, r] }],
      ],
    };
  },

  // Två laserridåer. Järnlådorna står på fel sida: dra in dem i strålen.
  beams({ rng, ch }) {
    const w = 14, g = blank(w), grp = ch(), y1 = rng.int(2, 3), y2 = rng.int(5, 6);
    return {
      g, door: null,
      ents: [
        { type: 'emitter', x: 4, y: 1, dir: 'd' }, { type: 'crate', x: rng.int(6, 7), y: y1, grp }, { type: 'emitter', x: 9, y: 7, dir: 'u' }, { type: 'crate', x: 11, y: y2, grp },
        { type: 'bell', x: 1, y: rng.pick([1, 7]), grp },
      ],
      solve: [
        ['go', { 0: [1, 4], 1: [3, y1] }], ready(1, 'magnet'), ['face', 1, 'r'], ['act', 1, 'magnet'], ['wait', 1], ['go', { 0: [5, 4], 1: [8, y2] }],
        ready(1, 'magnet'), ['face', 1, 'r'], ['act', 1, 'magnet'], ['wait', 1],
      ],
    };
  },
  // Ett fält av skuggor med två plattor. Ljuset räcker precis till båda, om den som bär det står på en av dem.
  moths({ rng, ch }) {
    const w = 13, g = blank(w), a = ch(), b = ch(), m = rng.int(4, 6), k = m + rng.int(0, 1), top = rng() < 0.5;
    for (let x = 1; x <= 10; x++) col(g, x, '_');
    for (let x = 1; x <= 10; x++) g[MID][x] = ':';
    for (let i = 0; i < 9; i++) { const x = rng.int(1, 9), y = rng.pick([1, 2, 6, 7]); g[y][x] = ':'; }
    for (const y of [2, 3]) g[y][m] = ':';
    g[5][k] = ':';
    const up = [m, 2], dn = [k, 5], P = top ? [up, dn] : [dn, up], solve = [['lantern', true], ['go', { 0: [1, 4], 1: [0, 4] }]];
    for (let x = 3; x <= m; x += 2) solve.push(['go', { 0: [x, 4], 1: [x - 1, 4] }]);
    solve.push(['go', { 0: [P[0][0], 4], 1: [P[0][0] - 1, 4] }], ['go', { 0: top ? [m, 3] : dn, 1: [P[1][0], 4] }], ['go', { 0: P[0], 1: top ? dn : [m, 3] }], ['go', { 1: P[1] }], ['wait', 0.2], ['go', { 1: [P[1][0], 4] }], ['go', { 0: [P[0][0], 4], 1: [P[0][0] - 1, 4] }]);
    for (let x = P[0][0]; x <= 10; x++) solve.push(['go', { 0: [x, 4], 1: [x - 1, 4] }]);
    return { g, raw: true, door: { needs: [a, b], latch: true }, ents: [{ type: 'plate', x: up[0], y: up[1], out: a }, { type: 'plate', x: dn[0], y: dn[1], out: b }], solve: [...solve, ['go', { 0: [11, 3], 1: [11, 4] }], ['lantern', false]] };
  },
};

export const PASSAGES = {
  // En slingrande skuggstig över avgrunden
  shadow({ rng }) {
    const w = rng.int(8, 10), g = blank(w), path = trail(rng, 1, w - 3, MID, 2, 6, MID);
    for (let x = 1; x < w - 2; x++) col(g, x, '_');
    for (const [x, y] of path) g[y][x] = ':';
    const solve = [['lantern', true]];
    for (let i = 1; i < path.length; i += 2) solve.push(['go', { 0: path[i], 1: path[i - 1] }]);
    return { g, raw: true, door: null, ents: [], solve: [...solve, ['go', { 0: [w - 2, 4], 1: path[path.length - 1] }], ['go', { 0: [w - 2, 3], 1: [w - 2, 4] }], ['lantern', false]] };
  },
  // En avgrund som bara är smal nog på ett ställe
  chasm({ rng }) {
    const w = 11, g = blank(w), y = rng.int(1, 7), wide = rng.int(3, 4), by = y + (y < 4 ? 1 : -1);
    for (let r = 1; r < H - 1; r++) for (let x = 2; x < 2 + (r === y ? wide : rng.int(5, 6)); x++) g[r][x] = '_';
    return { g, raw: true, door: null, ents: [], solve: [['go', { 0: [1, by], 1: [1, y] }], ready(1, 'bridge'), ['face', 1, 'r'], ['act', 1, 'bridge'], ['go', { 0: [8, y], 1: [9, y] }]] };
  },
  // Ett stenblock spärrar en gång. Innanför väntar hålet som det passar i.
  rubble({ rng, ch }) {
    const len = rng.int(1, 3), w = len + 5, g = blank(w), y = rng.int(1, 7);
    for (let x = 2; x <= 2 + len; x++) { col(g, x, '#'); g[y][x] = '.'; }
    g[y][2 + len] = '_';
    return { g, raw: true, door: null, ents: [{ type: 'block', x: 2, y, grp: ch() }], solve: [['go', { 0: [0, 4], 1: [1, y] }], ['push', 1, 'r', len], ['wait', 0.3]] };
  },
  // Lådan står på andra sidan hålet och fyller det om den dras hit
  haul({ rng, ch }) {
    const far = rng.int(5, 6), w = far + 4, g = blank(w), y = rng.int(1, 7);
    // Lådan står i gångens mynning, så att en bro över hålet inte räcker för att komma förbi
    for (let x = 3; x < far; x++) { col(g, x, '#'); g[y][x] = x === 3 ? '_' : '.'; }
    return { g, raw: true, door: null, ents: [{ type: 'crate', x: far, y, grp: ch() }], solve: [['go', { 0: [1, 4], 1: [2, y] }], ready(1, 'magnet'), ['face', 1, 'r'], ['act', 1, 'magnet'], ['wait', 1]] };
  },
  // En snabb väktare i en trång gång
  sentinel({ rng, lvl }) {
    const w = 7, g = blank(w), up = rng() < 0.5;
    for (let x = 2; x <= 4; x++) for (const y of [1, 2, 6, 7]) g[y][x] = '#';
    return {
      g, door: null, ents: [{ type: 'sentry', x: 3, y: up ? 3 : 5, to: [3, up ? 5 : 3], speed: Math.min(3.4, 2.4 + lvl * 0.04) }],
      solve: [
        ['go', { 0: [1, 4], 1: [1, 5] }], ready(0, 'freeze'), ['face', 0, 'r'],
        ['untilAt', (s, at) => { const e = s.freezeTarget(s.players[0]), [cx, cy] = at.pt(3, MID), d = e ? Math.hypot(e.px - cx - 0.5, e.py - cy - 0.5) : 0; return e?.type === 'sentry' && d > 0.75 && d < 2; }],
        ['act', 0, 'freeze'], ['go', { 0: [5, 4], 1: [5, 5] }],
      ],
    };
  },
  // Två terminaler bakom glas. Link väljer alltid den närmaste, så Nova måste ställa sig rätt för var och en.
  lock({ rng, ch }) {
    const w = 9, g = blank(w), a = ch(), b = ch(), x1 = rng.int(2, 6), x2 = rng.int(2, 6), up = rng() < 0.5;
    const box = (x, top) => { const y = top ? 1 : 7, y2 = top ? 2 : 6; g[y][x - 1] = '#'; g[y][x + 1] = '#'; g[y2][x] = 'G'; return { type: 'terminal', x, y }; };
    return {
      g, door: { needs: [a, b], latch: true }, ents: [{ ...box(x1, up), out: a }, { ...box(x2, !up), out: b }],
      solve: [['go', { 0: [x1, up ? 3 : 5] }], ready(0, 'link'), ['act', 0, 'link'], ['go', { 0: [x2, up ? 5 : 3] }], ready(0, 'link'), ['act', 0, 'link']],
    };
  },
};

// Vilka krafter varje rum kräver
export const USES = {
  gloom: ['lantern'], moths: ['lantern'], gate: ['freeze'], airlock: ['link'], stepping: ['bridge'], beams: ['magnet'],
  shadow: ['lantern'], chasm: ['bridge'], rubble: ['push'], haul: ['magnet'], sentinel: ['freeze'], lock: ['link'],
  gaps: ['lantern', 'bridge'], spinner: ['freeze'], weights: ['push', 'link'], magnets: ['magnet', 'link'], patrol: ['freeze'], severed: ['push'], ice: ['push'],
  piston: ['freeze', 'push'], smuggle: ['phase', 'carry'], footman: ['mask', 'dash'], crucible: ['prism', 'smash'],
  ...Object.fromEntries(Object.entries(GIFT_USES).map(([r, a]) => [r, [a]])),
};
