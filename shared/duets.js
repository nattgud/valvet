// Världarnas egna rum: ett för varje kraftpar, och varje rum kräver båda krafterna. Samma format som i gifts.js.
// Rummen finns bara i sin egen värld, och en gång till i den sista där allt kommer tillbaka.
import { MID, blank, col, row, ready, go, use, touch, on, lamp, inward } from './gifts.js';

export const DUETS = {
  // ---------- Värld 1–20: ett eget rum för varje par ----------
  // Stenarna ligger ute i mörkret. Ask kan bara stå bakom dem så länge Nova lyser.
  stoneway({ rng }) {
    const w = 13, g = blank(w), r = rng.int(2, 3), s = r + 2, h1 = rng.int(3, 4), a = h1 + 2, h2 = a + 2, y0 = rng.int(s, s + 1), turn = rng.int(2, h1), grp = 'stone';
    for (let x = 2; x <= 9; x++) { col(g, x, '_'); g[r][x] = '.'; }
    for (const h of [h1, h2]) { g[r][h] = '_'; g[r + 1][h] = '.'; }
    for (let x = 2; x <= turn; x++) g[y0][x] = ':';
    for (let x = turn; x <= h1; x++) g[s][x] = ':';
    for (const [x, y] of [[a, r + 1], [a, s], [a + 1, s], [h2, s]]) g[y][x] = ':';
    return {
      g, raw: true, door: null, ents: [h1, h2].map((x) => ({ type: 'block', x, y: r + 1, grp })),
      solve: [['lantern', true], go([h1 - 1, r], [1, y0]), go(null, [h1, s]), ['push', 1, 'u', 1], ['wait', 0.2], go(null, [h1, r]), go([h2 - 1, r], [a - 1, r]), go(null, [a, s]), go(null, [h2, s]), ['push', 1, 'u', 1], ['wait', 0.2], go(null, [h2, r]), go([11, r], [10, r]), ['lantern', false]],
    };
  },
  // Bron räcker precis för att lämna ett eko på ön och hinna tillbaka
  borrowed({ rng, ch }) {
    const w = 12, g = blank(w), p = ch(), r = rng.int(1, 2), px = rng.int(6, 7), d = rng.int(4, 7);
    row(g, 3, '#', 2, 8); col(g, 9, '#'); g[d][9] = '.'; g[1][8] = g[2][8] = '#';
    for (const y of [1, 2]) row(g, y, '_', 2, 5);
    return {
      g, raw: true, door: null, ents: [{ type: 'plate', x: px, y: r, out: p }, { type: 'door', x: 9, y: d, needs: [p] }],
      solve: [ready(0, 'echo'), go([1, 3 - r], [1, r]), ...use(1, 'bridge', 'r'), go([px, r]), ['wait', 0.1], ...use(0, 'echo'), go([1, r]), go([8, d], [8, d]), go([10, d], [10, d])],
    };
  },
  // Stenen står i vägen för gnistan, och samma sten ska in genom dörren som elden håller öppen
  kindling({ rng, ch }) {
    const w = 12, g = blank(w), b = ch(), q = ch(), grp = ch(), dy = rng.int(5, 7), py = rng.int(5, 7), sx = rng.int(4, 5);
    row(g, 1, '#', 4, 10); row(g, 3, '#', 4, 10); row(g, 2, '_', sx + 1, 8); g[2][10] = '#';
    col(g, 7, '#', 4, 7); g[dy][7] = '.';
    return {
      g, raw: true, door: { needs: [q], latch: true },
      ents: [{ type: 'block', x: sx, y: 2, grp }, { type: 'brazier', x: 9, y: 2, out: b, hold: 5 }, { type: 'door', x: 7, y: dy, needs: [b] }, { type: 'plate', x: 9, y: py, out: q, heavy: true }, { type: 'bell', x: 1, y: 7, grp }],
      solve: [go([2, 2], [sx - 1, 2]), ...use(1, 'carry', 'r'), go(null, [6, dy]), ...use(0, 'spark', 'r'), go([10, 4], [8, dy]), go(null, [8, py]), ...use(1, 'carry', 'r'), ['wait', 0.3]],
    };
  },
  // Tråden ska genom kristallen: Nova står inne i glaset, Ask slår hål från andra hållet
  fissure({ rng, ch }) {
    const w = 13, g = blank(w), ents = [], solve = [], needs = [];
    for (const top of rng.shuffle([true, false])) {
      const Y = (y) => (top ? y : 8 - y), X = (x) => (top ? x : 12 - x), o = ch(), cx = rng.int(5, 6), bx = rng.int(7, 8), n = rng.int(2, 3);
      needs.push(o);
      for (let x = 4; x <= 8; x++) { g[Y(1)][X(x)] = '#'; g[Y(3)][X(x)] = '#'; }
      for (const y of [1, 2, 3]) g[Y(y)][X(1)] = '#';
      g[Y(3)][X(2)] = g[Y(3)][X(3)] = 'G';
      ents.push({ type: 'crystal', x: X(cx), y: Y(2), out: o, charge: 0.4, latch: true }, { type: 'brittle', x: X(bx), y: Y(2) });
      solve.push(go([X(n), MID], [X(bx + 1), Y(2)]), ...use(1, 'smash', top ? 'l' : 'r'), ...use(0, 'phase'), go([X(n), Y(2)]), go([X(3), Y(2)]), ['wait', 0.7], ...use(0, 'phase'), go([X(n), MID]));
    }
    return { g, raw: true, door: { needs, latch: true }, ents, solve };
  },
  // Nova kastas mot en slöja som bara känner igen Ask, så masken måste sitta på i luften
  costume({ rng, ch }) {
    const w = 13, g = blank(w), l = ch(), r = rng.int(1, 7), far = [1, 2, 3, 4, 5, 6, 7].filter((y) => Math.abs(y - r) > 1), lane = rng.pick(far), top = rng() < 0.5, lx = rng.int(9, 10);
    for (let x = 4; x <= 6; x++) { col(g, x, '_'); g[lane][x] = '.'; }
    col(g, 7, '#'); g[r][7] = '.'; g[lane][7] = '.';
    return {
      g, raw: true, door: null,
      ents: [{ type: 'veil', x: 7, y: r, role: 'ask' }, { type: 'door', x: 5, y: lane, needs: [l], latch: true }, lamp('ask', lx, top ? 1 : 7, l)],
      solve: [go([2, r], [3, r]), ...use(0, 'mask'), ...use(1, 'toss', 'r'), go([lx, top ? 2 : 6]), ...use(0, 'mask'), ...touch(0), go(null, [8, lane])],
    };
  },
  // Lådan ska genom två dörrar i ett enda drag, till hålet framför spaken. Nova kan bara stå på en platta, så den andra får frysa.
  doorstop({ rng, ch }) {
    const w = 13, g = blank(w), a = ch(), b = ch(), o = ch(), ax = rng.int(6, 7), bx = rng.int(ax + 1, 9), pa = rng.int(5, 6), pb = rng.int(5, 7);
    row(g, 1, '#', 4, 11); row(g, 3, 'G', 4, 11); g[2][11] = '#'; g[2][4] = '_';
    return {
      g, raw: true, door: { needs: [o], latch: true },
      ents: [{ type: 'crate', x: 10, y: 2, grp: ch() }, { type: 'door', x: ax, y: 2, needs: [a], timer: 0.3 }, { type: 'door', x: bx, y: 2, needs: [b], timer: 0.3 }, { type: 'plate', x: ax, y: pa, out: a }, { type: 'plate', x: bx, y: pb, out: b }, { type: 'lever', x: 5, y: 1, out: o }],
      solve: [go([ax, pa], [3, 2]), ready(0, 'freeze'), ready(1, 'magnet'), ['face', 0, 'u'], ['act', 0, 'freeze'], go([bx, pb]), ['wait', 0.1], ['face', 1, 'r'], ['act', 1, 'magnet'], ['wait', 1.2], go(null, [5, 2]), ...touch(1), go(null, [3, 2])],
    };
  },
  // Nova håller dörren för Ask men blir själv instängd. Märket utanför är vägen ut.
  ticket({ rng, ch }) {
    const w = 13, g = blank(w), q = ch(), r = ch(), l = ch(), y = rng.int(4, 5), d = rng.int(1, 3), e = rng.int(1, 5), top = rng() < 0.5, R = [rng.int(1, 3), rng.int(1, 2)], qy = rng.pick([1, 2, 3, 4, 5].filter((v) => v !== e));
    row(g, 3, '#', 0, 4); g[3][d] = '.';
    for (const v of [1, 2]) { g[v][0] = '#'; g[v][4] = '#'; }
    for (const x of [4, 5, 6]) for (let v = 1; v <= 5; v++) if (g[v][x] === '.') g[v][x] = '_';
    row(g, 6, '#', 4, 9); col(g, 9, '#', 1, 5); g[e][9] = '.';
    return {
      g, raw: true, door: null,
      ents: [{ type: 'plate', x: 8, y: qy, out: q }, { type: 'door', x: d, y: 3, needs: [q] }, { type: 'plate', x: R[0], y: R[1], out: r }, { type: 'door', x: 9, y: e, needs: [r] }, { type: 'lever', x: 11, y: top ? 1 : 7, out: l }, { type: 'door', x: 6, y: 7, needs: [l], latch: true }, { type: 'veil', x: 8, y: 7, role: 'nova' }],
      solve: [go([2, 5], [3, y]), ...use(1, 'dash', 'r'), go(null, [8, qy]), ...use(0, 'recall'), go(R), go(null, [8, e]), go(null, [10, e]), go(null, [11, top ? 2 : 6]), ...touch(1), ready(0, 'recall'), ['act', 0, 'recall'], ['wait', 0.2], go([10, 7])],
    };
  },
  // Pelarna stänger antingen dörren eller strålen, aldrig båda. Ask stänger in Nova med ljuset.
  shutter({ rng, ch }) {
    const w = 13, g = blank(w), grp = ch(), ents = [], solve = [], first = rng() < 0.5, needs = [], x0 = rng.int(3, 9);
    for (const [k, top] of [first, !first].entries()) {
      const Y = (y) => (top ? y : 8 - y), o = ch(), x = rng.int(4, 9), left = rng() < 0.5, X = (n) => (left ? n : 12 - n), px = X(3) === x ? X(2) : X(3);
      needs.push(o);
      row(g, Y(1), '#', 1, 11); row(g, Y(3), '#', 1, 11); g[Y(3)][x] = '.'; g[Y(1)][x] = '.'; g[Y(2)][X(11)] = '#';
      // k = 0: öppet från början
      ents.push({ type: 'emitter', x: X(1), y: Y(2), dir: left ? 'r' : 'l' }, { type: 'pillar', x: px, y: Y(2), grp, up: !k }, { type: 'pillar', x, y: Y(3), grp, up: !!k }, { type: 'receiver', x, y: Y(1), out: o, charge: 0.8, latch: true });
      if (k) solve.push(...use(1, 'stomp'));
      solve.push(on(0, 'prism', true), go([x, MID], [x0, MID]), go([x, Y(2)]), ...use(1, 'stomp'), ['face', 0, top ? 'u' : 'd'], ['wait', 1.2], ...use(1, 'stomp'), go([x, MID]));
    }
    return { g, raw: true, door: { needs, latch: true }, ents, solve: [...solve, on(0, 'prism', false)] };
  },
  // Bara Nova får gå in, bara Ask kan bära. De byter plats med stenen i famnen.
  handover({ rng, ch }) {
    const w = 13, g = blank(w), q = ch(), grp = ch(), a0 = rng.int(1, 2), b0 = rng.int(6, 7), ents = [], solve = [];
    for (const [k, x0, y] of [[0, a0, (v) => v], [1, b0, (v) => 8 - v]]) {
      const v = x0 + rng.int(1, 3), s = x0 + rng.int(1, 3);
      row(g, y(3), 'G', x0, x0 + 4); g[y(3)][v] = '.';
      for (const n of [1, 2]) { g[y(n)][x0] = 'G'; g[y(n)][x0 + 4] = 'G'; }
      ents.push({ type: 'veil', x: v, y: y(3), role: 'nova' }, k ? { type: 'plate', x: s, y: 7, out: q, heavy: true } : { type: 'block', x: s, y: 1, grp });
      solve.push(go([s, y(2)], [s, MID]), ['wait', 0.1], ...use(0, 'swap'), ...use(1, 'carry', k ? 'd' : 'u'), ...use(0, 'swap'), go([s, MID]));
    }
    return { g, raw: true, door: { needs: [q], latch: true }, ents: [...ents, { type: 'bell', x: 10, y: 1, grp }], solve };
  },
  // En eld nås bara från varje sida, och båda måste brinna samtidigt. Ask drar över Nova mellan skotten.
  crossfire({ rng, ch }) {
    const w = 13, g = blank(w), a = ch(), b = ch(), y2 = rng.pick([3, 5]), n = rng.int(2, 4), bx = rng.int(8, 9);
    for (const x of [5, 6, 7]) col(g, x, '_', 1, 6);
    g[1][bx + 1] = g[2][8] = g[2][bx] = '#'; g[y2][3] = g[y2 - 1][4] = g[y2 + 1][4] = '#';
    return {
      g, raw: true, door: { needs: [a, b], latch: true },
      ents: [{ type: 'veil', x: rng.int(5, 7), y: 7, role: 'ask' }, { type: 'brazier', x: bx, y: 1, out: a, hold: 6 }, { type: 'brazier', x: 4, y: y2, out: b, hold: 6 }],
      solve: [go([n, 1], [8, 4]), ...use(0, 'spark', 'r'), go([4, 1]), ...use(1, 'reel'), go([rng.int(8, 9), y2]), ...use(0, 'spark', 'l'), ['wait', 0.2]],
    };
  },
  // Terminalerna är för långt bort. Halva vägen räcker, om Ask bygger en bro ut i tomma intet.
  limb({ rng, ch }) {
    const w = 13, g = blank(w), a = ch(), b = ch(), y1 = rng.int(1, 2), y2 = rng.int(4, 5), tx = rng.int(9, 10), solve = [];
    for (let x = 2; x <= 9; x++) { col(g, x, '_'); g[6][x] = '#'; g[7][x] = '.'; }
    for (const y of rng.shuffle([y1, y2])) solve.push(go([1, y + 1], [1, y]), ...use(1, 'bridge', 'r'), go([5, y]), ...use(0, 'link'), go([1, y]));
    return { g, raw: true, door: null, ents: [{ type: 'terminal', x: tx, y: y1, out: a }, { type: 'terminal', x: tx, y: y2, out: b }, { type: 'door', x: rng.int(2, 3), y: 7, needs: [a, b], latch: true }], solve };
  },
  // Plattan ligger mitt i strålen. Ask skuggar den tills ekot är på plats, och sedan vägen ut.
  shelter({ rng, ch }) {
    const w = 12, g = blank(w), p = ch(), px = rng.int(1, 3), r = rng.int(1, 2), d = rng.int(3, 5), s = r === 1 ? 2 : r + 1;
    col(g, 8, '#'); g[d][8] = '.';
    return {
      g, raw: true, door: null,
      ents: [{ type: 'emitter', x: 7, y: r, dir: 'l' }, { type: 'emitter', x: 6, y: 7, dir: 'u' }, { type: 'plate', x: px, y: r, out: p }, { type: 'door', x: 8, y: d, needs: [p] }],
      solve: [ready(0, 'echo'), on(1, 'shield', true), go([px, s], [5, r]), go([px, r]), ['wait', 0.1], ...use(0, 'echo'), go([px, s]), go([5, 4], [6, 6]), go([7, d]), go(null, [7, d]), go([9, d], [9, d]), on(1, 'shield', false)],
    };
  },
  // In i glasburen med ett kast, ut genom väggen med Fasa. Däremellan håller Nova två dörrar.
  lob({ rng, ch }) {
    const w = 13, g = blank(w), a = ch(), b = ch(), r = rng.int(1, 3), d1 = rng.int(5, 7), d2 = rng.int(5, 7), A = [6, rng.int(1, 3)], B = [7, rng.int(1, 3)];
    row(g, 4, '#', 3, 8);
    for (const y of [1, 2, 3]) { row(g, y, '_', 3, 5); g[y][8] = 'G'; }
    for (const [x, d] of [[4, d1], [7, d2]]) { col(g, x, '#', 5, 7); g[d][x] = '.'; }
    return {
      g, raw: true, door: null,
      ents: [{ type: 'plate', x: A[0], y: A[1], out: a }, { type: 'plate', x: B[0], y: B[1], out: b }, { type: 'door', x: 4, y: d1, needs: [a] }, { type: 'door', x: 7, y: d2, needs: [b] }],
      solve: [go([1, r], [2, r]), ...use(1, 'toss', 'r'), go(A), go(null, [3, d1]), go(null, [5, d1]), go(null, [6, d2]), go(B), go(null, [9, d2]), ...use(0, 'phase'), go([9, B[1]])],
    };
  },
  // Två väggar att slå igenom, och två slöjor i rad som vill se varsitt ansikte
  gatecrash({ rng, ch }) {
    const w = 13, g = blank(w), o = ch(), m = rng() < 0.5, X = (x) => (m ? 12 - x : x), e = rng.int(3, 4), l = m ? 'l' : 'r', gone = ['until', (s) => s.players[0].mask < s.time, 'the mask has faded'];
    row(g, 1, '#', 1, 11); row(g, 3, '#', 1, 11); for (const x of [1, 2, 11]) g[2][X(x)] = '#';
    g[3][X(e)] = '.';
    for (let x = 2; x <= 10; x += rng.int(2, 3)) g[7][x] = '#';
    return {
      g, raw: true, door: { needs: [o], latch: true },
      ents: [{ type: 'brittle', x: X(e), y: 3 }, { type: 'veil', x: X(5), y: 2, role: 'ask' }, { type: 'brittle', x: X(6), y: 2 }, { type: 'veil', x: X(8), y: 2, role: 'nova' }, { type: 'lever', x: X(10), y: 2, out: o }],
      solve: [go(null, [X(e), 4]), ...use(1, 'smash', 'u'), go([X(e), 4], [X(5), 2]), ...use(1, 'smash', l), go([X(4), 2], [X(e), 4]), ...use(0, 'mask'), go([X(7), 2]), gone, go([X(9), 2]), ...touch(0), go([X(7), 2]), ...use(0, 'mask'), go([X(e), 4]), gone],
    };
  },
  // Ask rusar över, byter plats med Nova och rusar över en gång till
  leapfrog({ rng, ch }) {
    const w = 13, g = blank(w), r1 = rng.int(1, 7), r2 = rng.pick([1, 2, 3, 4, 5, 6, 7].filter((y) => Math.abs(y - r1) > 1)), o = ch(), ly = r2 < 4 ? 7 : 1;
    for (const x of [2, 3, 4, 7, 8, 9]) col(g, x, '_');
    for (const [x, r] of [[5, r1], [10, r2]]) { col(g, x, '#'); g[r][x] = '.'; }
    const hop = (x, r) => [go([x, r], [x, r]), ...use(1, 'dash', 'r'), ['wait', 0.1], ...use(0, 'swap'), ...use(1, 'dash', 'r')];
    return { g, raw: true, door: { needs: [o], latch: true }, ents: [lamp('nova', 11, ly, o)], solve: [...hop(1, r1), ...hop(6, r2), go([11, inward(ly)], [11, MID]), ...touch(0)] };
  },
  // Skuggstigen slutar ute i avgrunden. Därifrån drar Ask in resten av vägen.
  causeway({ rng, ch }) {
    const w = 14, g = blank(w), r = rng.int(2, 6), n = rng.int(1, 2), end = 9 - n, grp = ch(), path = [[2, MID]], solve = [['lantern', true]];
    for (let x = 2; x <= 9; x++) col(g, x, '_');
    for (let x = 2, y = MID; x < end;) {
      const to = x >= end - 2 ? r : rng.int(2, 6);
      while (y !== to) { y += Math.sign(to - y); path.push([x, y]); }
      for (let k = 0; k < 2 && x < end; k++) path.push([++x, y]);
    }
    for (const [x, y] of path) g[y][x] = ':';
    for (let i = 1; i < path.length; i += 2) solve.push(go(path[i], path[i - 1]));
    solve.push(go(path[path.length - 2], path[path.length - 1]));
    for (let k = 0; k < n; k++) solve.push(...use(1, 'magnet', 'r'), ['wait', 1]);
    return { g, raw: true, door: null, ents: Array.from({ length: n }, (_, k) => ({ type: 'crate', x: 10 + k, y: r, grp })), solve: [...solve, go([10, r], [9, r]), go([12, MID], [11, MID]), ['lantern', false]] };
  },
  // Den nedre strålen håller luckan stängd. Ask skuggar mottagaren, och Nova skickar upp sin stråle genom luckan.
  parasol({ rng, ch }) {
    const w = 12, g = blank(w), a = ch(), b = ch(), x = rng.int(3, 8), left = rng() < 0.5, low = rng() < 0.5, y = rng.int(6, 7);
    row(g, 1, '#', 1, 10); row(g, 2, '#', 1, 10); g[2][x] = '.'; g[1][x] = '.'; g[3][0] = '#';
    g[5][x] = '#'; // annars räcker det att vända den nedre strålen rakt upp
    return {
      g, raw: true, door: { needs: [a], latch: true },
      ents: [{ type: 'emitter', x: left ? 1 : 10, y: 3, dir: left ? 'r' : 'l' }, { type: 'emitter', x: low ? 1 : 10, y, dir: low ? 'r' : 'l' }, { type: 'receiver', x: low ? 10 : 1, y, out: b }, { type: 'door', x, y: 2, needs: [b], invert: true }, { type: 'receiver', x, y: 1, out: a, charge: 1, latch: true }],
      solve: [on(0, 'prism', true), on(1, 'shield', true), go([x, 3], [rng.int(3, 8), y]), ['face', 0, 'u'], ['wait', 1.6], go([x, MID], [x === 5 ? 6 : 5, 5]), on(0, 'prism', false), on(1, 'shield', false)],
    };
  },
  // Två plattor som bara Nova når, och bara ett andetag emellan. Ask drar in henne till den ena, märket tar henne till den andra.
  yoyo({ rng, ch }) {
    const w = 13, g = blank(w), p = ch(), o = ch(), px = rng.int(1, 3), x0 = rng.int(4, 5), d = x0 + rng.pick([1, 3]), a = x0 + 4;
    g[7][px - 1] = g[7][px + 1] = '#';
    row(g, 3, 'G', x0, a - 1); row(g, 3, '#', a, a + 2); g[3][d] = '.';
    g[1][x0] = g[2][x0] = 'G'; g[1][a] = g[1][a + 2] = g[2][a + 2] = '#';
    return {
      g, raw: true, door: { needs: [o, p], latch: true },
      ents: [{ type: 'veil', x: px, y: 6, role: 'nova' }, { type: 'plate', x: px, y: 7, out: p }, { type: 'veil', x: d, y: 3, role: 'ask' }, { type: 'veil', x: a, y: 2, role: 'nova' }, { type: 'plate', x: a + 1, y: 1, out: o, linger: 0.6 }],
      solve: [go([px, 7]), ...use(0, 'recall'), go([px, 5], [x0 + 2, 2]), ['wait', 0.1], ...use(1, 'reel'), go([a + 1, 2]), ready(0, 'recall'), go([a + 1, 1]), ['wait', 0.1], ['act', 0, 'recall'], ['wait', 0.3], go(null, [d, MID])],
    };
  },
  // En enda terminal styr båda luckorna, tvärtom mot varandra. Lådan får byta riktning i hörnet.
  dumbwaiter({ rng, ch }) {
    const w = 13, g = blank(w), t = ch(), q = ch(), grp = ch(), c = rng.int(3, 5), ax = c + rng.int(1, 2), kx = ax + rng.int(1, 2), py = 5, n = [rng.int(7, 8), rng.int(5, 7)];
    row(g, 1, '#', c, 11); row(g, 3, '#', c, 11); g[3][c] = '.'; row(g, 2, '#', kx + 1, 11);
    for (const [x, y] of [[9, 6], [10, 6], [11, 6], [9, 7], [11, 7]]) g[y][x] = 'G';
    return {
      g, raw: true, door: { needs: [q], latch: true },
      ents: [{ type: 'crate', x: kx, y: 2, grp }, { type: 'door', x: ax, y: 2, needs: [t] }, { type: 'door', x: c, y: 3, needs: [t], invert: true }, { type: 'terminal', x: 10, y: 7, out: t }, { type: 'plate', x: c, y: py, out: q, heavy: true }, { type: 'bell', x: 1, y: 7, grp }],
      solve: [go(n, [c - 1, 2]), ...use(0, 'link'), ['wait', 0.2], ...use(1, 'magnet', 'r'), ['wait', 1], ...use(0, 'link'), go(null, [c, py + 1]), ...use(1, 'magnet', 'u'), ['wait', 1]],
    };
  },
  // Samma stamp stänger kammaren och öppnar vägen ut. Ekot får bli kvar där inne.
  lockin({ rng, ch }) {
    const w = 13, g = blank(w), p = ch(), grp = ch(), x0 = rng.int(1, 3), e = x0 + rng.int(1, 3), d = rng.int(1, 7), P = [x0 + rng.int(1, 3), rng.int(1, 2)];
    row(g, 3, '#', x0, x0 + 4); g[3][e] = '.';
    for (const y of [1, 2]) { g[y][x0] = '#'; g[y][x0 + 4] = '#'; }
    for (const x of [9, 10]) { col(g, x, '#'); g[d][x] = '.'; }
    return {
      g, raw: true, door: null,
      ents: [{ type: 'pillar', x: e, y: 3, grp, up: true }, { type: 'plate', x: P[0], y: P[1], out: p }, { type: 'pillar', x: 9, y: d, grp, up: false }, { type: 'door', x: 10, y: d, needs: [p] }],
      solve: [ready(0, 'echo'), go([e, MID], [8, d]), ...use(1, 'stomp'), go(P), ['wait', 0.1], ...use(0, 'echo'), go([e, MID]), ...use(1, 'stomp'), go([8, d]), go([11, d], [11, d])],
    };
  },
  // ---------- Värld 21–24 ----------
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

// Rummen i världarnas ordning
export const DUET_OF = ['stoneway', 'borrowed', 'kindling', 'fissure', 'costume', 'doorstop', 'ticket', 'shutter', 'handover', 'crossfire', 'limb', 'shelter', 'lob', 'gatecrash', 'leapfrog', 'causeway', 'parasol', 'yoyo', 'dumbwaiter', 'lockin', 'piston', 'smuggle', 'footman', 'crucible'];
