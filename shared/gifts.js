// Rummen för krafterna som hittas längre ner i Valvet. Samma format som i rooms.js: nio rutor högt,
// man kommer in i (0, 4) och går ut i sista kolumnen. Varje kraft har ett kort hinder som lär ut den
// (STEPS) och två pusselrum (GIFTS). Stafetten längst ner sätter ihop två krafter: en bana för var och en.
const H = 9, MID = 4;
const blank = (w) => Array.from({ length: H }, (_, y) => Array.from({ length: w }, (_, x) => (y === 0 || y === H - 1 || x === w - 1 ? '#' : '.')));
const col = (g, x, c, y0 = 1, y1 = H - 2) => { for (let y = y0; y <= y1; y++) g[y][x] = c; };
const row = (g, y, c, x0, x1) => { for (let x = x0; x <= x1; x++) g[y][x] = c; };
const ready = (i, a) => ['until', (s) => (s.players[i].cd[a] || 0) < s.time, a + ' ready'];
const go = (n, a) => ['go', { ...(n && { 0: n }), ...(a && { 1: a }) }];
const use = (i, a, dir) => [ready(i, a), ...(dir ? [['face', i, dir]] : []), ['act', i, a], ['wait', 0.15]];
const touch = (i) => [['act', i, 'interact'], ['wait', 0.2]];
const on = (i, a, v) => ['on', i, a, v];
const lamp = (role, x, y, out) => ({ type: 'lamp', role, x, y, out });
const inward = (y) => y + (y < MID ? 1 : -1);

// En mur med en dörr som bara står öppen så länge plattan hålls nere
function heldDoor(rng, ch) {
  const w = 10, g = blank(w), p = ch(), d = rng.int(1, 7), px = rng.int(1, 3), py = d < 4 ? rng.int(5, 7) : rng.int(1, 3);
  col(g, 6, '#'); g[d][6] = '.';
  return { g, d, plate: [px, py], ents: [{ type: 'plate', x: px, y: py, out: p }, { type: 'door', x: 6, y: d, needs: [p] }] };
}
// En avgrund som bara en av dem tar sig över. Spaken på andra sidan öppnar bron för den andra.
function lonelyPit(rng, ch) {
  const w = 11, g = blank(w), o = ch(), dy = rng.int(1, 7), ly = rng.pick([1, 7]);
  let y; do y = rng.int(1, 7); while (Math.abs(y - dy) < 2);
  for (let x = 4; x <= 6; x++) { col(g, x, '_'); g[dy][x] = '.'; }
  return { g, y, dy, lane: [3, 4, 5, 6, 7].map((x) => [x, dy]), lever: [9, inward(ly)], ents: [{ type: 'lever', x: 9, y: ly, out: o }, { type: 'door', x: 5, y: dy, needs: [o], latch: true }] };
}

// Kapitlens kraftpar: en för Nova och en för Ask, aldrig samma par två gånger. I det sista är alla de första tillbaka.
export const PAIRS = [
  ['lantern', 'push'], ['echo', 'bridge'], ['spark', 'carry'], ['phase', 'smash'], ['mask', 'toss'],
  ['freeze', 'magnet'], ['recall', 'dash'], ['prism', 'stomp'], ['swap', 'carry'], ['spark', 'reel'],
  ['link', 'bridge'], ['echo', 'shield'], ['phase', 'toss'], ['mask', 'smash'], ['swap', 'dash'],
  ['lantern', 'magnet'], ['prism', 'shield'], ['recall', 'reel'], ['link', 'magnet'], ['echo', 'stomp'],
  ['freeze', 'push'], ['phase', 'carry'], ['mask', 'dash'], ['prism', 'smash'], null,
];

export const STEPS = {
  vigil({ rng, ch }) {
    const r = heldDoor(rng, ch);
    return { ...r, door: null, keep: [], solve: [go(r.plate, [5, r.d]), ['wait', 0.2], ...use(0, 'echo'), go([7, r.d], [8, r.d])] };
  },
  anchor({ rng, ch }) {
    const r = heldDoor(rng, ch);
    return { ...r, door: null, keep: [], solve: [go(null, r.plate), go([7, r.d]), ...use(0, 'recall'), go(r.plate), go(null, [7, r.d]), go(null, [8, r.d]), ...use(0, 'recall')] };
  },
  trade({ rng, lvl }) {
    const two = lvl > 12, w = two ? 11 : 8, g = blank(w), v = rng.int(1, 7), ents = [], solve = [];
    [['nova', 0], ...(two ? [['ask', 1]] : [])].forEach(([role, i], k) => {
      const x = 4 + k * 3, y = k ? rng.int(1, 7) : v;
      col(g, x, 'G'); g[y][x] = '.';
      ents.push({ type: 'veil', x, y, role });
      const f = [x + 1, y], b = [x - 1, y];
      solve.push(i ? go(b, f) : go(f, b), ['wait', 0.1], ...use(0, 'swap'), i ? go(f, f) : go(f, f));
    });
    return { g, door: null, ents, keep: [], solve };
  },
  pane({ rng, ch }) {
    const w = 9, g = blank(w), o = ch(), dy = rng.int(1, 7), ly = dy < 4 ? 7 : 1, y = inward(ly);
    col(g, 4, 'G'); g[dy][4] = '.';
    return { g, door: null, keep: [[3, y], [5, y]], ents: [{ type: 'lever', x: 7, y: ly, out: o }, { type: 'door', x: 4, y: dy, needs: [o], latch: true }], solve: [go([3, y], [3, dy]), ...use(0, 'phase'), go([7, y]), ...touch(0), go(null, [5, dy])] };
  },
  curtain({ rng }) {
    const w = 9, g = blank(w), n = rng.int(2, 3), x = rng.int(3, 5);
    return { g, door: null, keep: [[x, 7]], ents: [{ type: 'emitter', x, y: 1, dir: 'd' }], solve: [on(0, 'prism', true), go([x, n], [x - 1, 6]), ['face', 0, 'r'], ['wait', 0.2], go(null, [x + 1, 6]), go([x + 1, n]), go([x + 1, 5]), on(0, 'prism', false)] };
  },
  ember({ rng, ch }) {
    const w = 10, g = blank(w), a = ch(), b = ch(), y1 = rng.int(1, 2), y2 = rng.int(6, 7), ents = [];
    for (const [y, o] of [[y1, a], [y2, b]]) {
      g[y][6] = '_'; g[y][5] = '_'; ents.push({ type: 'brazier', x: 7, y, out: o });
      for (const q of [y - 1, y + 1]) if (q > 0 && q < 8) row(g, q, '#', 5, 7);
      g[y][8] = '#';
    }
    return { g, raw: true, door: { needs: [a, b], latch: true }, ents, solve: [go([rng.int(2, 4), y1]), ...use(0, 'spark', 'r'), go([rng.int(2, 4), y2]), ...use(0, 'spark', 'r')] };
  },
  masquerade({ rng }) {
    const w = 8, g = blank(w), v = rng.int(1, 7), x = rng.int(3, 4);
    col(g, x, rng.pick(['#', 'G'])); g[v][x] = '.';
    return { g, door: null, keep: [], ents: [{ type: 'veil', x, y: v, role: 'ask' }], solve: [go([x - 1, v], [x + 2, v]), ...use(0, 'mask'), go([x + 1, v])] };
  },
  leap({ rng, ch }) {
    const r = lonelyPit(rng, ch);
    return { ...r, door: null, keep: [[7, r.y], ...r.lane], solve: [go([2, r.y], [3, r.y]), ...use(1, 'toss', 'r'), go(r.lever), ...touch(0), go(null, [7, r.dy])] };
  },
  sprint({ rng, ch }) {
    const r = lonelyPit(rng, ch);
    return { ...r, door: null, keep: [[7, r.y], ...r.lane], solve: [go([3, r.dy], [3, r.y]), ...use(1, 'dash', 'r'), go(null, r.lever), ...touch(1), go([7, r.dy])] };
  },
  march({ rng }) {
    const n = rng.int(4, 6), w = n + 5, g = blank(w), y = rng.pick([1, 2, 6, 7]), q = inward(y), solve = [on(1, 'shield', true), go([1, q], [0, q]), go(null, [1, y])];
    for (let x = 2; x < 2 + n; x++) { col(g, x, '#'); g[y][x] = '.'; }
    for (let x = 2; x <= 2 + n; x++) solve.push(go([x - 1, y], [x, y]));
    return { g, raw: true, door: null, ents: [{ type: 'emitter', x: w - 2, y, dir: 'l' }], solve: [...solve, go([2 + n, q]), go([3 + n, MID]), go(null, [2 + n, q]), on(1, 'shield', false)] };
  },
  porter({ rng, ch }) {
    const w = 8, g = blank(w), y = rng.int(1, 7), by = y < 4 ? rng.int(6, 7) : rng.int(1, 2);
    col(g, 4, '#'); g[y][4] = '_';
    return { g, door: null, keep: [], ents: [{ type: 'block', x: 1, y: by, grp: ch() }], solve: [go([0, 4], [2, by]), ...use(1, 'carry', 'l'), go(null, [3, y]), ...use(1, 'carry', 'r')] };
  },
  pillars({ rng, ch }) {
    const w = 10, g = blank(w), grp = ch(), ents = [];
    for (const x of [3, 6]) {
      const y = rng.int(1, 6);
      col(g, x, '#');
      for (const q of [y, y + 1]) { g[q][x] = '.'; ents.push({ type: 'pillar', x, y: q, grp, up: x === 3 }); }
    }
    const a = ents[0].y, b = ents[2].y;
    return { g, door: null, keep: [], ents, solve: [go([2, a], [2, a + 1]), ...use(1, 'stomp'), go([4, a], [5, a]), ...use(1, 'stomp'), go([7, b], [8, b])] };
  },
  tether({ rng }) {
    const w = 10, g = blank(w), v = rng.int(1, 7);
    let y; do y = rng.int(1, 7); while (Math.abs(y - v) < 2);
    for (let q = 1; q < 8; q++) for (const x of [4, 5]) g[q][x] = q === v ? '.' : rng() < 0.6 ? '_' : 'G';
    for (const q of [v - 1, v + 1]) if (q > 0 && q < 8) row(g, q, 'G', 4, 5);
    return { g, door: null, keep: [3, 4, 5, 6].map((x) => [x, v]), ents: [{ type: 'veil', x: 4, y: v, role: 'ask' }], solve: [go([2, y], [7, y]), ['wait', 0.1], ...use(1, 'reel')] };
  },
  breach({ rng }) {
    const w = 9, g = blank(w), a = rng.int(1, 7), b = (a + rng.int(2, 4)) % 7 + 1;
    col(g, 3, '#'); col(g, 6, '#'); g[a][3] = '.'; g[b][6] = '.';
    return { g, door: null, keep: [], ents: [{ type: 'brittle', x: 3, y: a }, { type: 'brittle', x: 6, y: b }], solve: [go(null, [2, a]), ...use(1, 'smash', 'r'), go(null, [5, b]), ...use(1, 'smash', 'r')] };
  },
};

// De fyra sista världarnas egna rum: här räcker ingen kraft ensam, de två måste mötas i samma ögonblick
export const DUETS = {
  // Stenen håller själv dörren öppen som den ska igenom. Nova fryser dörren, Ask knuffar.
  piston({ rng, ch }) {
    const w = 12, g = blank(w), p = ch(), q = ch(), grp = ch(), y = rng.int(2, 6), dx = rng.int(5, 6), qx = rng.int(dx + 2, 9), n = [dx - 2, y < 4 ? y + 1 : y - 1];
    col(g, dx, '#'); g[y][dx] = '.';
    return {
      g, raw: true, door: { needs: [q], latch: true },
      ents: [{ type: 'block', x: dx - 2, y, grp }, { type: 'plate', x: dx - 2, y, out: p, heavy: true }, { type: 'door', x: dx, y, needs: [p, q], mode: 'any', timer: 0.3 }, { type: 'plate', x: qx, y, out: q, heavy: true }, { type: 'bell', x: 1, y: y < 4 ? 7 : 1, grp }],
      solve: [go(n, [dx - 3, y]), ready(0, 'freeze'), ['face', 0, 'r'], ['act', 0, 'freeze'], ['push', 1, 'r', qx - dx + 2], ['wait', 0.3]],
    };
  },
  // Nova går genom glaset och öppnar inifrån. Ask bär in stenen som ska stå där.
  smuggle({ rng, ch }) {
    const w = 13, g = blank(w), a = ch(), b = ch(), m = rng() < 0.5, X = (x) => (m ? 12 - x : x), up = rng() < 0.5, Y = (y) => (up ? y : 8 - y), dx = rng.int(6, 7), px = rng.int(5, 6), sx = rng.int(1, 11), s = [sx, Y(7)];
    for (let x = 4; x <= 9; x++) g[Y(3)][X(x)] = 'G';
    for (const x of [4, 9]) for (const y of [1, 2]) g[Y(y)][X(x)] = 'G';
    g[Y(3)][X(dx)] = '.';
    return {
      g, raw: true, door: { needs: [b], latch: true },
      ents: [{ type: 'plate', x: X(5), y: Y(1), out: a }, { type: 'plate', x: X(8), y: Y(2), out: b, heavy: true }, { type: 'door', x: X(dx), y: Y(3), needs: [a, b], mode: 'any' }, { type: 'block', x: s[0], y: s[1], grp: ch() }],
      solve: [go([X(px === dx ? 5 : px), 4], [s[0], Y(6)]), ...use(1, 'carry', up ? 'd' : 'u'), ...use(0, 'phase'), go([X(px === dx ? 5 : px), Y(2)]), go([X(5), Y(1)]), go(null, [X(dx), 4]), go(null, [X(7), Y(2)]), ...use(1, 'carry', m ? 'l' : 'r'), ['wait', 0.3], go(null, [X(dx), 4]), go([X(dx), 4], [X(dx) + 1, Y(5)])],
    };
  },
  // Ask rusar över och håller skåpet öppet. Lampan där inne lyder bara Ask, så Nova lånar hans färg.
  footman({ rng, ch }) {
    const w = 13, g = blank(w), p = ch(), l = ch(), y = rng.pick([5, 7]), dy = 12 - y, lx = rng.int(1, 3), d = rng.int(1, 3), P = [rng.int(8, 10), rng.pick([1, 2, 6, 7])];
    for (let x = 4; x <= 6; x++) { col(g, x, '_'); g[dy][x] = '.'; }
    for (let x = 1; x <= 4; x++) g[3][x] = '#';
    for (const q of [1, 2]) g[q][0] = g[q][4] = '#';
    g[3][d] = '.';
    return {
      g, raw: true, door: null,
      ents: [{ type: 'plate', x: P[0], y: P[1], out: p }, { type: 'door', x: d, y: 3, needs: [p] }, lamp('ask', lx, 1, l), { type: 'door', x: 5, y: dy, needs: [l], latch: true }],
      solve: [go([1, 4], [3, y]), ...use(1, 'dash', 'r'), go(null, P), ['wait', 0.2], go([lx, 2]), ...use(0, 'mask'), ['face', 0, 'u'], ...touch(0), go([7, dy])],
    };
  },
  // Ask slår upp schakten, sedan ger Ask ugnen ström och Nova vänder strålen in i dem
  crucible({ rng, ch }) {
    const w = 13, g = blank(w), p = ch(), a = ch(), b = ch(), x1 = rng.int(4, 6), x2 = rng.int(8, 9), up = rng() < 0.5, ents = [{ type: 'emitter', x: 1, y: MID, dir: 'r', needs: [p] }], solve = [go([1, 5], [3, up ? 6 : 2])], P = [rng.int(1, 2), up ? 7 : 1];
    g[MID][1] = '.';
    for (const [x, top, out] of [[x1, up, a], [x2, !up, b]]) {
      const Y = (y) => (top ? y : 8 - y);
      for (const q of [x - 1, x + 1]) for (const y of [1, 2]) g[Y(y)][q] = '#';
      ents.push({ type: 'receiver', x, y: Y(1), out, charge: 1, latch: true }, { type: 'brittle', x, y: Y(2) });
      solve.push(go(null, [x, Y(3)]), ...use(1, 'smash', top ? 'u' : 'd'));
    }
    return {
      g, raw: true, door: { needs: [a, b], latch: true }, ents: [...ents, { type: 'plate', x: P[0], y: P[1], out: p }],
      solve: [...solve, on(0, 'prism', true), go([x1, MID]), go(null, P), ['face', 0, up ? 'u' : 'd'], ['wait', 1.4], go([x2, MID]), ['face', 0, up ? 'd' : 'u'], ['wait', 1.4], go(null, [P[0], up ? 6 : 2]), on(0, 'prism', false)],
    };
  },
};

export const GIFTS = {
  // ---------- Eko ----------
  trio({ rng, ch }) {
    const w = 12, g = blank(w), a = ch(), b = ch(), c = ch(), dy = rng.int(1, 7), pa = [rng.int(1, 2), rng.int(1, 2)], pc = [rng.int(2, 4), rng.int(6, 7)], pb = [rng.int(8, 9), rng.pick([1, 2, 6, 7])];
    col(g, 6, '#'); g[dy][6] = '.';
    return { g, door: { needs: [a, b, c], latch: true }, keep: [], ents: [{ type: 'plate', x: pa[0], y: pa[1], out: a }, { type: 'plate', x: pb[0], y: pb[1], out: b }, { type: 'plate', x: pc[0], y: pc[1], out: c }, { type: 'door', x: 6, y: dy, needs: [a], latch: true }], solve: [go(pa, pc), ['wait', 0.2], ...use(0, 'echo'), go(pb)] };
  },
  triad({ rng, ch }) {
    const w = 12, g = blank(w), p = ch(), a = ch(), b = ch(), up = rng() < 0.5, r = up ? rng.int(1, 2) : rng.int(6, 7), plate = [rng.int(4, 6), up ? 7 : 1], x1 = rng.int(4, 5), x2 = rng.int(7, 8);
    return { g, door: { needs: [p, a, b], latch: true }, keep: [], ents: [{ type: 'plate', x: plate[0], y: plate[1], out: p }, { type: 'crystal', x: x1, y: r, out: a, charge: 0.4 }, { type: 'crystal', x: x2, y: r, out: b, charge: 0.4 }], solve: [go(plate, [2, r]), ...use(0, 'echo'), go([10, r]), ['wait', 0.8]] };
  },
  // ---------- Platsbyte ----------
  exchange({ rng, ch }) {
    const w = 12, g = blank(w), a = ch(), b = ch(), ents = [], solve = [], at = {};
    for (const [top, role, out] of [[true, 'nova', a], [false, 'ask', b]]) {
      const Y = (k) => (top ? k : 8 - k), x0 = rng.int(3, 4), v = x0 + rng.int(1, 3), lx = rng.pick([x0 + 1, x0 + 3].filter((x) => x !== v)) || x0 + 1;
      row(g, Y(3), 'G', x0, x0 + 4); g[Y(3)][v] = '.';
      for (const k of [1, 2]) { g[Y(k)][x0] = '#'; g[Y(k)][x0 + 4] = '#'; }
      ents.push({ type: 'veil', x: v, y: Y(3), role }, lamp(role === 'nova' ? 'ask' : 'nova', lx, Y(1), out));
      at[role] = [lx, Y(2)];
      const inn = at[role], out2 = [lx, MID];
      solve.push(role === 'nova' ? go(inn, out2) : go(out2, inn), ['wait', 0.1], ...use(0, 'swap'), ...touch(role === 'nova' ? 1 : 0), ...use(0, 'swap'), role === 'nova' ? go([lx, MID]) : go(null, [lx, MID]));
    }
    return { g, raw: true, door: { needs: [a, b], latch: true }, ents, solve };
  },
  tollgates({ rng }) {
    const w = 13, g = blank(w), ents = [], solve = [], first = rng.int(0, 1);
    [3, 6, 9].forEach((x, k) => {
      const i = (first + k) % 2, y = rng.int(1, 7), f = [x + 1, y], b = [x - 1, y];
      col(g, x, 'G'); g[y][x] = '.';
      ents.push({ type: 'veil', x, y, role: i ? 'ask' : 'nova' });
      solve.push(i ? go(b, f) : go(f, b), ['wait', 0.1], ...use(0, 'swap'), go(f, f));
    });
    return { g, door: null, keep: [], ents, solve };
  },
  // ---------- Fasa ----------
  vitrine({ rng, ch }) {
    const w = 12, g = blank(w), a = ch(), b = ch(), c = ch(), d1 = rng.int(5, 7), d2 = rng.int(5, 7), t = rng.int(1, 3), A = [rng.int(4, 5), rng.int(1, 3)], B = [rng.int(7, 8), rng.int(1, 3)];
    row(g, 4, '#', 1, 9);
    for (const x of [3, 6]) col(g, x, 'G', 1, 3);
    col(g, 9, '#', 1, 3); g[t][9] = '.';
    for (const [x, d] of [[4, d1], [8, d2]]) { col(g, x, '#', 5, 7); g[d][x] = '.'; }
    return {
      g, raw: true, door: null,
      ents: [{ type: 'plate', x: A[0], y: A[1], out: a }, { type: 'plate', x: B[0], y: B[1], out: b }, { type: 'door', x: 4, y: d1, needs: [a] }, { type: 'door', x: 8, y: d2, needs: [b] }, { type: 'lever', x: 10, y: 7, out: c }, { type: 'door', x: 9, y: t, needs: [c], latch: true }],
      solve: [go([2, 2], [3, d1]), ...use(0, 'phase'), go(A), go(null, [5, d1]), go(null, [7, d2]), ...use(0, 'phase'), go(B), go(null, [9, d2]), go(null, [10, 6]), ...touch(1), go([10, t])],
    };
  },
  glasshouse({ rng, ch }) {
    const w = 12, g = blank(w), a = ch(), b = ch(), c = ch(), l1 = rng.int(2, 4), l2 = rng.pick([2, 4]), l3 = rng.int(7, 9), d1 = rng.int(2, 4), d2 = rng.int(7, 9);
    for (const y of [1, 2]) { g[y][1] = 'G'; g[y][5] = 'G'; g[y][6] = '#'; g[y][10] = '#'; }
    row(g, 3, 'G', 1, 5); row(g, 3, '#', 6, 10); g[3][d2] = '.'; row(g, 2, 'G', 7, 9);
    g[2][d2] = 'G';
    row(g, 5, '#', 1, 5); g[5][d1] = '.'; for (const y of [6, 7]) { g[y][1] = '#'; g[y][5] = '#'; }
    return {
      g, raw: true, door: { needs: [c], latch: true },
      ents: [{ type: 'lever', x: l1, y: 1, out: a }, { type: 'door', x: d1, y: 5, needs: [a], latch: true }, { type: 'lever', x: l2, y: 7, out: b }, { type: 'door', x: d2, y: 3, needs: [b], latch: true }, { type: 'lever', x: l3, y: 1, out: c }],
      solve: [go([l1, 4]), ...use(0, 'phase'), go([l1, 2]), ...touch(0), go(null, [l2, 6]), ...touch(1), ...use(0, 'phase'), go([d2, 4]), ready(0, 'phase'), go([d2, 3]), ...use(0, 'phase'), go(d2 === l3 ? [l3 === 7 ? 8 : l3 - 1, 1] : [l3 + Math.sign(d2 - l3), 1]), ...(d2 === l3 ? [['face', 0, l3 === 7 ? 'l' : 'r']] : [['face', 0, d2 > l3 ? 'l' : 'r']]), ...touch(0), ...use(0, 'phase'), go([d2, 4])],
    };
  },
  // ---------- Prisma ----------
  refract({ rng, ch }) {
    const w = 12, g = blank(w), p = ch(), a = ch(), b = ch(), y = rng.pick([3, 5]), x1 = rng.int(4, 5), x2 = rng.int(7, 9), t1 = rng() < 0.5, P = [rng.int(1, 2), y === 3 ? 6 : 2];
    const rec = (x, top, out) => ({ type: 'receiver', x, y: top ? 1 : 7, out, charge: 1, latch: true });
    return {
      g, door: { needs: [a, b], latch: true }, keep: [x1, x2].flatMap((x) => [1, 2, 3, 4, 5, 6, 7].map((q) => [x, q])),
      ents: [{ type: 'emitter', x: 1, y, dir: 'r', needs: [p] }, { type: 'plate', x: P[0], y: P[1], out: p }, rec(x1, t1, a), rec(x2, !t1, b)],
      solve: [on(0, 'prism', true), go([x1, y], P), ['face', 0, t1 ? 'u' : 'd'], ['wait', 1.4], go([x2, y]), ['face', 0, t1 ? 'd' : 'u'], ['wait', 1.4], go(null, [P[0], MID]), on(0, 'prism', false)],
    };
  },
  doublebend({ rng, ch }) {
    const w = 12, g = blank(w), p = ch(), a = ch(), b = ch(), ex = rng.int(2, 3), y1 = rng.int(2, 3), y2 = rng.int(5, 6), mx = rng.int(7, 8), P = [rng.int(5, 6), 7];
    row(g, 7, '#', mx, 9); g[7][mx] = '.';
    return {
      g, door: { needs: [a, b], latch: true }, keep: [...Array.from({ length: 9 }, (_, i) => [ex + i, y1]), ...Array.from({ length: 9 }, (_, i) => [ex + i, y2]), ...Array.from({ length: 7 }, (_, i) => [ex, i + 1])],
      ents: [{ type: 'emitter', x: ex, y: 1, dir: 'd', needs: [p] }, { type: 'plate', x: P[0], y: P[1], out: p }, { type: 'mirror', x: mx, y: y1, orient: '/', fixed: true }, { type: 'receiver', x: mx, y: y1 - 1, out: a, charge: 1, latch: true }, { type: 'receiver', x: 10, y: y2, out: b, charge: 1, latch: true }],
      solve: [on(0, 'prism', true), go([ex, y1], P), ['face', 0, 'r'], ['wait', 1.4], go([ex, y2]), ['face', 0, 'r'], ['wait', 1.4], go([ex + 1, 4]), on(0, 'prism', false), go(null, [P[0], 6])],
    };
  },
  // ---------- Återkallelse ----------
  errand({ rng, ch }) {
    const w = 12, g = blank(w), p1 = ch(), p2 = ch(), x = ch(), y = ch(), d1 = rng.int(5, 8), d2 = rng.int(5, 8), P1 = [rng.int(1, 2), rng.int(1, 2)], P2 = [rng.int(1, 2), rng.int(6, 7)];
    for (const [a, b] of [[3, d1], [5, d2]]) { row(g, a, '#', 4, 9); g[a][b] = '.'; }
    for (const q of [1, 2, 6, 7]) { g[q][4] = '#'; g[q][9] = '#'; }
    return {
      g, raw: true, door: { needs: [x, y], latch: true },
      ents: [{ type: 'plate', x: P1[0], y: P1[1], out: p1 }, { type: 'plate', x: P2[0], y: P2[1], out: p2 }, { type: 'plate', x: d1, y: 2, out: x }, { type: 'plate', x: d2, y: 6, out: y }, { type: 'door', x: d1, y: 3, needs: [p1, x], mode: 'any' }, { type: 'door', x: d2, y: 5, needs: [p2, y], mode: 'any' }],
      solve: [go(null, P1), go([d1, 2]), ...use(0, 'recall'), go(P2), go(null, [d2, 6]), ...use(0, 'recall'), ['wait', 0.3]],
    };
  },
  sprinter({ rng, ch }) {
    const w = 13, g = blank(w), r = ch(), o = ch(), top = rng() < 0.5, Y = (k) => (top ? k : 8 - k), dy = Y(rng.int(5, 6)), dy2 = Y(rng.int(1, 3)), ly = rng.pick([1, 7]);
    row(g, Y(3), '#', 0, 2); g[Y(3)][1] = '.'; g[Y(1)][3] = '#'; g[Y(2)][3] = '#'; g[Y(3)][3] = '#';
    col(g, 8, '#'); g[dy][8] = '.'; g[dy2][8] = '.';
    return {
      g, raw: true, door: null,
      ents: [{ type: 'veil', x: 1, y: Y(3), role: 'nova' }, { type: 'plate', x: rng.int(0, 2), y: Y(1), out: r, linger: 0.8 }, { type: 'door', x: 8, y: dy, needs: [r] }, { type: 'lever', x: 10, y: ly, out: o }, { type: 'door', x: 8, y: dy2, needs: [o], latch: true }],
      solve: (ents) => [go([7, dy], [6, dy2]), ...use(0, 'recall'), go([ents[1].x, ents[1].y]), ready(0, 'recall'), ['act', 0, 'recall'], go([9, dy]), go([10, inward(ly)]), ...touch(0), go(null, [9, dy2])],
    };
  },
  // ---------- Gnista ----------
  ricochet({ rng, ch }) {
    const w = 12, g = blank(w), a = ch(), b = ch(), mx = rng.int(5, 7), start = rng() < 0.5;
    for (const y of [3, 5]) g[y][mx] = '_';
    for (const y of [1, 7]) { g[y][mx - 1] = '#'; g[y][mx + 1] = '#'; }
    return {
      g, door: { needs: [a, b], latch: true }, keep: Array.from({ length: 10 }, (_, x) => [x, MID]),
      ents: [{ type: 'mirror', x: mx, y: MID, orient: start ? '/' : '\\' }, { type: 'brazier', x: mx, y: 1, out: a, hold: 9 }, { type: 'brazier', x: mx, y: 7, out: b, hold: 9 }],
      // Gnistan flyger över avgrunden vid spegeln
      solve: [go([1, MID], [mx - 1, MID]), go(null, [mx - 1, 3]), ...use(0, 'spark', 'r'), go(null, [mx - 1, MID]), ['face', 1, 'r'], ...touch(1), go(null, [mx - 1, 3]), ...use(0, 'spark', 'r')],
    };
  },
  volley({ rng, ch }) {
    const w = 12, g = blank(w), ys = rng.pick([[1, 3, 6], [2, 5, 7], [1, 5, 7], [2, 3, 6], [1, 3, 7]]), ents = [], needs = [], solve = [];
    for (let x = 5; x <= 8; x++) { col(g, x, '_'); g[MID][x] = '.'; }
    col(g, 9, '#'); g[MID][9] = '.';
    for (const y of ys) { const o = ch(); needs.push(o); g[y][9] = '.'; ents.push({ type: 'brazier', x: 9, y, out: o, hold: 5 }); if (y !== 3 && y !== 5) g[y][10] = '#'; }
    for (const y of rng() < 0.5 ? ys : [...ys].reverse()) solve.push(go([rng.int(3, 4), y]), ...use(0, 'spark', 'r'));
    for (const y of [1, 2, 3, 5, 6, 7]) if (!ys.includes(y)) g[y][4 + (rng() < 0.5 ? 1 : 0)] = '#';
    return { g, raw: true, door: { needs, latch: true }, ents, solve };
  },
  // ---------- Mask ----------
  disguise({ rng, ch }) {
    const w = 12, g = blank(w), a = ch(), b = ch(), ents = [], solve = [];
    for (const [top, role, out] of rng.shuffle([[true, 'nova', a], [false, 'ask', b]])) {
      const Y = (k) => (top ? k : 8 - k), x0 = rng.int(2, 5), v = x0 + rng.int(1, 3), lx = v === x0 + 1 ? x0 + 3 : x0 + 1;
      row(g, Y(3), '#', x0, x0 + 4); g[Y(3)][v] = '.';
      for (const k of [1, 2]) { g[Y(k)][x0] = rng.pick(['#', 'G']); g[Y(k)][x0 + 4] = '#'; }
      ents.push({ type: 'veil', x: v, y: Y(3), role }, lamp(role === 'nova' ? 'ask' : 'nova', lx, Y(1), out));
      const plain = ['until', (s) => s.players[0].mask < s.time, 'the mask has faded'];
      if (role === 'nova') solve.push(go([lx, Y(2)]), ...use(0, 'mask'), ...touch(0), plain, go([v, MID]));
      else solve.push(go([v, MID]), ...use(0, 'mask'), go([lx, Y(2)]), plain, ...touch(0), ...use(0, 'mask'), go([v, MID]), plain);
    }
    return { g, raw: true, door: { needs: [a, b], latch: true }, ents, solve };
  },
  understudy({ rng, ch }) {
    const w = 11, g = blank(w), p = ch(), a = ch(), b = ch(), d = rng.int(5, 7), lx = d === 5 ? 7 : 5, P = [rng.int(1, 3), rng.int(6, 7)], bx = rng.int(5, 8);
    row(g, 3, 'G', 4, 8); g[3][d] = '.';
    for (const y of [1, 2]) { g[y][4] = '#'; g[y][8] = '#'; }
    return {
      g, door: { needs: [a, b], latch: true }, keep: [[5, 1], [6, 1], [7, 1], [5, 2], [6, 2], [7, 2]],
      ents: [{ type: 'plate', x: P[0], y: P[1], out: p }, { type: 'door', x: d, y: 3, needs: [p] }, lamp('ask', lx, 1, a), lamp('nova', bx, 7, b)],
      solve: [go([d, MID], P), go([lx, 2]), ...use(0, 'mask'), ...touch(0), go([d, MID]), ['until', (s) => s.players[0].mask < s.time, 'the mask has faded'], go([bx, 6]), ...touch(0)],
    };
  },
  // ---------- Kast ----------
  catapult({ rng, ch }) {
    const w = 12, g = blank(w), a = ch(), b = ch(), ents = [], solve = [];
    for (const [top, out] of rng.shuffle([[true, a], [false, b]])) {
      const Y = (k) => (top ? k : 8 - k), d = rng.int(5, 7), lx = rng.int(5, 6);
      g[Y(1)][4] = 'G'; g[Y(2)][4] = 'G'; row(g, Y(3), 'G', 4, 8); g[Y(3)][d] = '.'; g[Y(1)][8] = '#'; g[Y(2)][8] = '#';
      ents.push({ type: 'lever', x: lx, y: Y(1), out }, { type: 'door', x: d, y: Y(3), needs: [out], latch: true });
      solve.push(go([2, Y(2)], [3, Y(2)]), ...use(1, 'toss', 'r'), go([lx, Y(2)]), ...touch(0), go([d, MID]));
    }
    return { g, raw: true, door: { needs: [a, b], latch: true }, ents, solve };
  },
  overfire({ rng, ch }) {
    const w = 12, g = blank(w), o = ch(), y = rng.int(2, 6), ly = rng.pick([1, 7]), x1 = rng.int(4, 5);
    return {
      g, door: null, keep: [[7, y]],
      ents: [{ type: 'emitter', x: x1, y: 1, dir: 'd', needs: [o], invert: true }, { type: 'emitter', x: 6, y: 7, dir: 'u', needs: [o], invert: true }, { type: 'lever', x: 9, y: ly, out: o }],
      solve: [go([2, y], [3, y]), ...use(1, 'toss', 'r'), go([9, inward(ly)]), ...touch(0), go(null, [8, MID])],
    };
  },
  // ---------- Sköld ----------
  eclipse({ rng, ch }) {
    const w = 12, g = blank(w), a = ch(), b = ch(), r = rng.pick([2, 6]), xa = rng.int(6, 8), xn = rng.int(2, 4), q = inward(r);
    return {
      g, door: { needs: [a, b], latch: true }, keep: Array.from({ length: 11 }, (_, x) => [x, r]),
      ents: [{ type: 'emitter', x: 10, y: r, dir: 'l' }, { type: 'plate', x: xa, y: r, out: a }, { type: 'plate', x: xn, y: r, out: b }],
      solve: [on(1, 'shield', true), go([xn, q], [xa, r]), go([xn, r]), ['wait', 0.3], go([xn, q]), go(null, [xa, q]), on(1, 'shield', false)],
    };
  },
  bodyguard({ rng }) {
    const w = 13, g = blank(w), ents = [], solve = [on(1, 'shield', true)], first = rng.int(0, 1);
    [3, 6, 9].forEach((x, k) => {
      const top = (first + k) % 2 === 0, Y = (n) => (top ? n : 8 - n);
      ents.push({ type: 'emitter', x, y: Y(1), dir: top ? 'd' : 'u' });
      const c = Y(rng.int(5, 6));
      solve.push(go([x - 1, c], [x, Y(rng.int(2, 3))]), go([x + 1, c]), go(null, [x + 1, MID]));
    });
    return { g, door: null, keep: [3, 6, 9].flatMap((x) => [1, 2, 3, 4, 5, 6, 7].flatMap((y) => [[x - 1, y], [x, y], [x + 1, y]])), ents, solve: [...solve, on(1, 'shield', false)] };
  },
  // ---------- Bära ----------
  mason({ rng, ch }) {
    const w = 13, g = blank(w), a = ch(), g1 = ch(), dy = rng.int(1, 7), by = rng.pick([1, 7]), P = [rng.int(2, 3), by === 1 ? rng.int(5, 7) : rng.int(1, 3)], b2 = [7, rng.pick([5, 6, 7])];
    col(g, 5, '#'); g[dy][5] = '.';
    return {
      g, door: null, keep: [[9, 2], [9, 3]],
      ents: [{ type: 'block', x: 1, y: by, grp: g1 }, { type: 'plate', x: P[0], y: P[1], out: a, heavy: true }, { type: 'door', x: 5, y: dy, needs: [a] }, { type: 'emitter', x: 9, y: 1, dir: 'd' }, { type: 'block', x: b2[0], y: b2[1], grp: g1 }],
      solve: [go(null, [2, by]), ...use(1, 'carry', 'l'), go(null, [P[0] + 1, P[1]]), ...use(1, 'carry', 'l'), go([6, MID], [8, b2[1]]), ...use(1, 'carry', 'l'), go(null, [8, 2]), ...use(1, 'carry', 'r')],
    };
  },
  scales({ rng, ch }) {
    const w = 12, g = blank(w), a = ch(), grp = ch(), y = rng.int(1, 7), by = y < 4 ? 7 : 1, B = [rng.int(8, 9), rng.pick([2, 6])], P = [rng.int(2, 3), by === 1 ? rng.int(5, 6) : rng.int(2, 3)];
    col(g, 5, '#'); col(g, 6, '#'); g[y][5] = '_'; g[y][6] = '.';
    return {
      g, door: { needs: [a], latch: true }, keep: [],
      ents: [{ type: 'block', x: 1, y: by, grp }, { type: 'block', x: B[0], y: B[1], grp }, { type: 'plate', x: P[0], y: P[1], out: a, heavy: true }],
      solve: [go([0, 4], [2, by]), ...use(1, 'carry', 'l'), go(null, [4, y]), ...use(1, 'carry', 'r'), go(null, [B[0] - 1, B[1]]), ...use(1, 'carry', 'r'), go(null, [P[0] + 1, P[1]]), ...use(1, 'carry', 'l')],
    };
  },
  // ---------- Stamp ----------
  colonnade({ rng, ch }) {
    const w = 13, g = blank(w), o = ch(), grp = ch(), d = rng.int(4, 7), ents = [], solve = [go([2, 1], [rng.int(4, 6), 5])];
    row(g, 3, 'G', 1, 10); col(g, 10, '#', 4, 7); g[d][10] = '.';
    for (const [k, x] of [3, 5, 7, 9].entries()) { for (const y of [1, 2]) ents.push({ type: 'pillar', x, y, grp, up: k % 2 === 0 }); solve.push(...use(1, 'stomp'), go([k === 3 ? 11 : x + 1, 2])); }
    return { g, raw: true, door: null, ents: [...ents, { type: 'lever', x: 11, y: 1, out: o }, { type: 'door', x: 10, y: d, needs: [o], latch: true }], solve: [...solve, ...touch(0), go(null, [11, d])] };
  },
  twinspires({ rng, ch }) {
    const w = 12, g = blank(w), a = ch(), b = ch(), grp = ch(), ents = [], first = rng() < 0.5, x = rng.int(4, 6);
    for (const [r, out, up] of [[2, a, first], [6, b, !first]]) {
      row(g, r - 1, '#', x, x + 2); row(g, r + 1, '#', x, x + 2);
      const flip = rng() < 0.5;
      ents.push({ type: 'pillar', x: flip ? x + 2 : x, y: r, grp, up }, { type: 'crystal', x: x + 1, y: r, out, charge: 0.5, latch: true });
    }
    const open = first ? 6 : 2, shut = 8 - open;
    return { g, door: { needs: [a, b], latch: true }, keep: [], ents, solve: [go([x - 1, open], [x + 3, open]), ['wait', 0.8], go([x - 1, shut], [x + 3, shut]), ...use(1, 'stomp'), ['wait', 0.8]] };
  },
  // ---------- Inhalning ----------
  lifeline({ rng, ch }) {
    const w = 12, g = blank(w), l = ch(), x0 = rng.int(3, 5), d = x0 + rng.int(1, 2), lx = x0 + 4, ax = x0 + 3;
    row(g, 3, 'G', x0, x0 + 5); g[3][d] = '.';
    for (const y of [1, 2]) { g[y][x0] = '#'; g[y][x0 + 5] = '#'; }
    return { g, door: { needs: [l] }, keep: [[ax, 5], [ax, 4]], raw: true, ents: [{ type: 'lever', x: lx, y: 1, out: l }, { type: 'door', x: d, y: 3, needs: [l], invert: true }], solve: [go([lx, 2], [lx, 5]), ...touch(0), ...use(1, 'reel')] };
  },
  angler({ rng, ch }) {
    const w = 13, g = blank(w), o = ch(), d = rng.int(5, 7), v1 = rng.int(1, 2), v2 = rng.int(5, 7), dx = rng.int(4, 7);
    row(g, 3, '#', 1, 9); row(g, 4, '#', 1, 9);
    g[1][1] = '#'; g[2][1] = '#'; g[v1][1] = '.'; col(g, 1, '#', 5, 7); g[v2][1] = '.';
    for (const y of [1, 2]) row(g, y, '_', 8, 9);
    col(g, dx, '#', 5, 7); g[d][dx] = '.';
    return { g, raw: true, door: null, ents: [{ type: 'veil', x: 1, y: v1, role: 'nova' }, { type: 'veil', x: 1, y: v2, role: 'ask' }, { type: 'lever', x: 7, y: 1, out: o }, { type: 'door', x: dx, y: d, needs: [o], latch: true }], solve: [go([7, 2], [dx - 1, d]), ...touch(0), go(null, [10, 2]), ['wait', 0.1], ...use(1, 'reel')] };
  },
  // ---------- Krossa ----------
  quarry({ rng, ch }) {
    const w = 12, g = blank(w), o = ch(), r = rng.pick([2, 6]), s = r === 2 ? 3 : 5, x1 = rng.int(3, 4), x2 = rng.int(6, 8);
    row(g, r === 2 ? 1 : 7, '#', 1, 10);
    for (let x = 2; x <= 9; x++) if (x !== x1 && x !== x2) g[s][x] = '#';
    g[s][1] = '#'; g[s][10] = '#';
    return { g, raw: true, door: { needs: [o], latch: true }, ents: [{ type: 'emitter', x: 1, y: r, dir: 'r' }, { type: 'brittle', x: x1, y: r }, { type: 'brittle', x: x2, y: r }, { type: 'receiver', x: 10, y: r, out: o, charge: 0.6, latch: true }], solve: [go([5, MID], [x1, s]), ...use(1, 'smash', r === 2 ? 'u' : 'd'), go(null, [x2, s]), ...use(1, 'smash', r === 2 ? 'u' : 'd'), ['wait', 0.8]] };
  },
  tunnel({ rng, ch }) {
    const w = 13, g = blank(w), ents = [], solve = [], needs = [];
    for (const r of rng.shuffle([2, 6])) {
      const x = rng.int(3, 5), o = ch(), n = rng.int(3, 4);
      needs.push(o);
      row(g, r - 1, '#', x, x + n); row(g, r + 1, '#', x, x + n);
      const L = rng() < 0.6, R = !L || rng() < 0.6;
      if (L) { ents.push({ type: 'brittle', x, y: r }); solve.push(go(null, [x - 1, r]), ...use(1, 'smash', 'r')); }
      if (R) { ents.push({ type: 'brittle', x: x + n, y: r }); solve.push(go(null, [x + n + 1, r]), ...use(1, 'smash', 'l')); }
      ents.push({ type: 'crystal', x: x + 2, y: r, out: o, charge: 0.5, latch: true });
      solve.push(R ? go([x - 1, r], [x + n + 1, r]) : go([x + n + 1, r], [x - 1, r]), ['wait', 0.8]);
    }
    return { g, door: { needs, latch: true }, keep: [], ents, solve };
  },
  // ---------- Rusning ----------
  gauntlet({ rng, ch }) {
    const w = 14, g = blank(w), o = ch(), r = rng.int(1, 2), x = 5 + rng.int(0, 1), dn = r + rng.int(3, 5 - r);
    for (let q = 2; q <= 10; q++) col(g, q, '_');
    row(g, 7, '.', 2, 10);
    if (x === 6) for (const y of [1, 2, 3, 4]) g[y][2] = '.';
    g[r][x] = '.'; g[dn][x] = '.'; g[dn][x + 3] = '.';
    return {
      g, raw: true, door: null, ents: [{ type: 'lever', x: 12, y: 1, out: o }, { type: 'door', x: 8, y: 7, needs: [o], latch: true }],
      solve: [go([1, 7], [x === 6 ? 2 : 1, r]), ...use(1, 'dash', 'r'), ...use(1, 'dash', 'd'), ...use(1, 'dash', 'r'), ...use(1, 'dash', 'r'), go(null, [12, 2]), ...touch(1), go([11, 7])],
    };
  },
  spikerun({ rng, ch }) {
    const w = 13, g = blank(w), o = ch(), y1 = rng.int(1, 7), y2 = (y1 + rng.int(1, 5)) % 7 + 1, ents = [];
    for (let y = 1; y <= 7; y++) for (const x of [3, 4, 7, 8, 9]) ents.push({ type: 'spike', x, y, period: 0, off: [o] });
    return { g, raw: true, door: null, ents: [...ents, { type: 'lever', x: 11, y: rng.pick([1, 7]), out: o }], solve: (e) => { const l = e[e.length - 1]; return [go([1, MID], [2, y1]), ...use(1, 'dash', 'r'), go(null, [6, y2]), ...use(1, 'dash', 'r'), go(null, [11, inward(l.y)]), ...touch(1), go([10, MID])]; } };
  },
};

// ---------- Stafetten: var sin bana med glas emellan, och var sin kraft ----------
// Ett hinder är fem kolumner brett och tre rader högt: rad 0 ytterst mot muren, rad 2 närmast glaset.
// put(c, r, tecken), ent(c, r, objekt) och at(c, r) räknar i hindrets egna koordinater. c = -1 är rutan före, 5 rutan efter.
const LANE = {
  lantern: ({ rng, put, at }) => { const r = [rng.int(0, 2)]; for (let c = 1; c < 5; c++) r.push(Math.max(0, Math.min(2, r[c - 1] + rng.int(-1, 1)))); for (let c = 0; c < 5; c++) for (let q = 0; q < 3; q++) put(c, q, '_'); for (let c = 0; c < 5; c++) { put(c, r[c], ':'); if (c) put(c, r[c - 1], ':'); } return [['lantern', true], ['at', -1, r[0]], ['at', 5, r[4]], ['lantern', false]]; },
  echo: (o) => { const d = wall(o, 3), k = o.ch(); o.ent(3, d, { type: 'door', needs: [k] }); const q = o.rng.int(0, 2); o.ent(0, q, { type: 'plate', out: k }); return [['at', 0, q], ['use', 'echo'], ['at', 4, d]]; },
  freeze: (o) => { const d = wall(o, 3), k = o.ch(); o.ent(3, d, { type: 'door', needs: [k], timer: 0.3 }); o.ent(0, d, { type: 'plate', out: k }); return [['at', 0, d], ['wait', 0.3], ['use', 'freeze', 'r'], ['at', 4, d]]; },
  recall: (o) => { const d = wall(o, 4), k = o.ch(); o.ent(4, d, { type: 'door', needs: [k] }); const q = o.rng.int(0, 2); o.ent(0, q, { type: 'plate', out: k, linger: 0.4 }); return [['at', 3, d], ['use', 'recall'], ['at', 0, q], ['ready', 'recall'], ['act', 'recall'], ['at', 5, d]]; },
  link: (o) => { const d = wall(o, 2), k = o.ch(); o.ent(2, d, { type: 'door', needs: [k], latch: true }); o.ent(4, 0, { type: 'terminal', out: k }); return [['at', 1, d], ['use', 'link'], ['at', 3, d]]; },
  phase: (o) => { const n = o.rng.int(1, 2); for (let c = 2; c < 2 + n; c++) for (let r = 0; r < 3; r++) o.put(c, r, 'G'); const r = o.rng.int(0, 2); return [['at', 1, r], ['use', 'phase'], ['at', 4, r]]; },
  mask: (o) => { const c = o.rng.int(1, 3), d = wall(o, c); o.ent(c, d, { type: 'veil', role: 'ask' }); return [['at', c - 1, d], ['use', 'mask'], ['at', c + 1, d]]; },
  prism: (o) => { const k = o.ch(), c = o.rng.int(1, 2); wall(o, 4, 1); o.ent(4, 1, { type: 'door', needs: [k], latch: true }); o.ent(0, 1, { type: 'emitter', dir: 'r', needs: [k], invert: true }); o.ent(c, 0, { type: 'receiver', out: k, charge: 0.8, latch: true }); return [['on', 'prism', true], ['at', c, 1], ['face', 'out'], ['wait', 1.1], ['at', 5, 1], ['on', 'prism', false]]; },
  spark: (o) => { const d = o.rng.int(0, 2), b = (d + o.rng.int(1, 2)) % 3, k = o.ch(); for (let r = 0; r < 3; r++) o.put(2, r, 'G'); o.put(2, d, '.'); o.ent(2, d, { type: 'door', needs: [k], latch: true }); o.ent(4, b, { type: 'brazier', out: k }); return [['at', 0, b], ['use', 'spark', 'r'], ['at', 3, d]]; },
  swap: (o) => { const d = o.rng.int(1, 2); for (let r = 0; r < 3; r++) o.put(2, r, 'G'); o.put(2, d, '.'); o.ent(2, d, { type: 'veil', role: 'ask' }); return [['at', -1, 2], ['mate', -1, 2], ['wait', 0.1], ['use', 'swap'], ['mate-in', 3, 2], ['wait', 0.1], ['use', 'swap']]; },
  push: (o) => { const d = wall(o, 1); wall(o, 2, d); wall(o, 3, d); o.put(3, d, '_'); o.ent(1, d, { type: 'block', grp: o.ch() }); return [['at', 0, d], ['push', 2], ['wait', 0.3]]; },
  bridge: (o) => { for (let c = 1; c < 4; c++) for (let r = 0; r < 3; r++) o.put(c, r, '_'); const r = o.rng.int(0, 2); return [['at', 0, r], ['use', 'bridge', 'r'], ['at', 4, r]]; },
  magnet: (o) => { const d = wall(o, 1); wall(o, 2, d); o.put(1, d, '_'); o.ent(4, d, { type: 'crate', grp: o.ch() }); o.put(3, d, '.'); return [['at', 0, d], ['use', 'magnet', 'r'], ['wait', 1]]; },
  shield: (o) => { const c = o.rng.int(1, 3); o.glass(c, '#'); o.ent(c, 0, { type: 'emitter', dir: o.top ? 'd' : 'u' }); return [['on', 'shield', true], ['at', c + 1, 1], ['on', 'shield', false]]; },
  carry: (o) => { const d = wall(o, 3), b = d === 0 ? 1 : 0; o.put(3, d, '_'); o.ent(0, b, { type: 'block', grp: o.ch() }); return [['at', 1, b], ['use', 'carry', 'l'], ['at', 2, d], ['use', 'carry', 'r']]; },
  stomp: (o) => { const a = wall(o, 1), b = wall(o, 4), grp = o.ch(); o.ent(1, a, { type: 'pillar', grp, up: true }); o.ent(4, b, { type: 'pillar', grp, up: false }); return [['at', 0, a], ['use', 'stomp'], ['at', 3, b], ['use', 'stomp']]; },
  smash: (o) => { const a = wall(o, 1), b = wall(o, 3); o.ent(1, a, { type: 'brittle' }); o.ent(3, b, { type: 'brittle' }); return [['at', 0, a], ['use', 'smash', 'r'], ['at', 2, b], ['use', 'smash', 'r']]; },
  dash: (o) => { for (let c = 1; c < 4; c++) for (let r = 0; r < 3; r++) o.put(c, r, '_'); const r = o.rng.int(0, 2); return [['at', 0, r], ['use', 'dash', 'r']]; },
};
function wall(o, c, d = o.rng.int(0, 2)) { for (let r = 0; r < 3; r++) o.put(c, r, r === d ? '.' : '#'); return d; }

export function relay(nova, ask) {
  return ({ rng, ch }) => {
    const toss = ask === 'toss', reel = ask === 'reel', off = toss ? 6 : 4, end = off + 6, w = end + 5, g = blank(w), ents = [];
    const top = rng() < 0.5, lead = toss || reel || nova === 'swap' ? 0 : rng.int(0, 1), a = ch(), b = ch(), solve = [];
    const Y = (i, r) => ((i === 0) === top ? 1 + r : 7 - r), last = [1, 1];
    row(g, MID, 'G', 1, end + 1);
    const lane = (i, name) => {
      const up = (i === 0) === top, at = (c, r) => [off + c, Y(i, r)];
      const o = { rng, ch, top: up, put: (c, r, t) => { g[Y(i, r)][off + c] = t; }, ent: (c, r, e) => ents.push({ ...e, x: off + c, y: Y(i, r) }), glass: (c, t) => { g[MID][off + c] = t; } };
      return LANE[name](o).flatMap(([op, ...q]) => {
        if (op === 'at') { last[i] = q[1]; return [['go', { [i]: at(...q) }]]; }
        if (op === 'use') return use(i, ...q);
        if (op === 'act') return [['act', i, q[0]]];
        if (op === 'ready') return [ready(i, q[0])];
        if (op === 'on') return [on(i, ...q)];
        if (op === 'face') return [['face', i, up ? 'u' : 'd']];
        if (op === 'push') return [['push', i, 'r', q[0]]];
        if (op === 'mate') return [['go', { [1 - i]: [off + q[0], Y(1 - i, q[1])] }]];
        if (op === 'mate-in') return [['go', { [1 - i]: at(...q) }]];
        return [[op, ...q]];
      });
    };
    // Banornas slut: en vägg med var sin dörr. Med Inhalning finns ingen dörr för Nova, bara glas.
    for (const i of [0, 1]) {
      const d = rng.int(1, 2); // aldrig bakom spaken
      for (let r = 0; r < 3; r++) g[Y(i, r)][end + 1] = reel && i === 0 ? 'G' : '#';
      if (reel && i === 0) continue;
      g[Y(i, d)][end + 1] = '.';
      ents.push({ type: 'door', x: end + 1, y: Y(i, d), needs: [lead === i || toss ? (toss ? a : b) : reel ? a : b], latch: true });
      last[i + 2] = d;
    }
    const lever = (i, out) => { ents.push({ type: 'lever', x: end, y: Y(i, 0), out }); return [['go', { [i]: [end, Y(i, 1)] }], ...touch(i)]; };
    if (toss) {
      for (let r = 0; r < 3; r++) for (const x of [2, 3, 4]) g[Y(0, r)][x] = '_';
      const r = rng.int(0, 2);
      // Kastet går längs Novas bana. Ask går sedan tillbaka till sin egen, som bara är en smal gång.
      solve.push(['go', { 0: [0, Y(0, r)], 1: [1, Y(0, r)] }], ...use(1, 'toss', 'r'), ...(nova === 'swap' ? [] : [['go', { 1: [1, Y(1, 1)] }]]), ...lane(0, nova), ...lever(0, a));
      return { g, raw: true, door: null, ents, solve: [...solve, ['go', { 0: [end + 2, Y(0, last[2])], 1: [end + 2, Y(1, last[3])] }]] };
    }
    if (reel) {
      const d = rng.int(0, 2), v = rng.int(0, 2);
      for (let r = 0; r < 3; r++) { g[Y(1, r)][2] = r === d ? '.' : '#'; g[Y(1, r)][5] = r === v ? '.' : 'G'; }
      ents.push({ type: 'veil', x: 5, y: Y(1, v), role: 'ask' }, { type: 'door', x: 2, y: Y(1, d), needs: [a], latch: true });
      solve.push(...lane(0, nova), ...lever(0, a), ['go', { 1: [end + 2, Y(0, 1)] }], ['wait', 0.1], ...use(1, 'reel'));
      return { g, raw: true, door: null, ents, solve };
    }
    const names = [nova, ask], q = 1 - lead, d = rng.int(0, 2);
    if (nova !== 'swap') {
      for (let r = 0; r < 3; r++) g[Y(q, r)][2] = r === d ? '.' : '#';
      ents.push({ type: 'door', x: 2, y: Y(q, d), needs: [a], latch: true });
    }
    // Med Platsbyte behöver båda stå fritt vid starten, så där spärrar spaken Asks utgång i stället
    const first = [...lane(lead, names[lead]), ...lever(lead, a)], then = [...lane(q, names[q]), ...lever(q, b)];
    if (nova === 'swap') for (const e of ents) if (e.type === 'door' && e.x === end + 1) e.needs = [a, b];
    return { g, raw: true, door: null, ents, solve: [...first, ...then, ['go', { 0: [end + 2, Y(0, last[2])], 1: [end + 2, Y(1, last[3])] }]] };
  };
}

export const GIFT_USES = {
  vigil: 'echo', trio: 'echo', triad: 'echo', trade: 'swap', exchange: 'swap', tollgates: 'swap', pane: 'phase', vitrine: 'phase', glasshouse: 'phase',
  curtain: 'prism', refract: 'prism', doublebend: 'prism', anchor: 'recall', errand: 'recall', sprinter: 'recall', ember: 'spark', ricochet: 'spark', volley: 'spark',
  masquerade: 'mask', disguise: 'mask', understudy: 'mask', leap: 'toss', catapult: 'toss', overfire: 'toss', march: 'shield', eclipse: 'shield', bodyguard: 'shield',
  porter: 'carry', mason: 'carry', scales: 'carry', pillars: 'stomp', colonnade: 'stomp', twinspires: 'stomp', tether: 'reel', lifeline: 'reel', angler: 'reel',
  breach: 'smash', quarry: 'smash', tunnel: 'smash', sprint: 'dash', gauntlet: 'dash', spikerun: 'dash',
};
