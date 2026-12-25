// Bossarnas salar. Varje boss har en egen sal som är byggd för just den taktik som krävs.
// N och K = start, P = viloplats, Z = dörren ut, B = bossen, E = utgång.
import { pushPlan } from './push.js';

export const parse = (rows) => {
  const at = {}, exits = [];
  const g = rows.map((row, y) => [...row].map((c, x) => {
    if (c === 'E') exits.push([x, y]);
    if ('#._:%GE'.includes(c)) return c;
    (at[c] = at[c] || []).push([x, y]);
    return '.';
  }));
  return { g, at, exits };
};
export const finish = (a, ents, boss) => {
  const [zx, zy] = a.at.Z[0], [px, py] = a.at.P[0], [bx, by] = a.at.B[0];
  return {
    g: a.g, bends: [], spawn: [a.at.N[0], a.at.K[0]],
    ents: [{ type: 'door', x: zx, y: zy, needs: ['z'], latch: true }, { type: 'checkpoint', x: px, y: py }, { type: 'boss', out: 'z', x: bx, y: by, ...boss }, ...ents],
    solution: [['fight', ['z']], ['wait', 0.3], ['go', { 0: a.exits[0], 1: a.exits[1] }]],
  };
};

export const ARENAS = {
  // Två källor: en i den öppna salen och en i ett sidorum bakom skuggolv
  thorn({ rng }) {
    for (;;) {
      const a = parse([
        '######################', '#...........##########', '#...........::......##', '#...........::......##', '#...........::......##', '#...........::......##', '#N..........##########',
        '#.P......B....Z.....E#', '#K..........########E#', '#...........::......##', '#...........::......##', '#...........::......##', '#...........::......##', '#...........##########', '######################',
      ]);
      const ents = [{ type: 'bell', x: 1, y: rng.pick([1, 13]), grp: 'g' }];
      const spots = [[[3, 5], [2, 4], [2, 7], [1, 3]], rng() < 0.5 ? [[16, 17], [3, 4], [15, 19], [2, 5]] : [[16, 17], [10, 11], [15, 19], [9, 12]]];
      let ok = true;
      spots.forEach(([bx, by, wx, wy], i) => {
        const flip = i === 0 && rng() < 0.5, y = (v) => (flip ? 14 - v : v);
        const b = [rng.int(...bx), y(rng.int(...by))], w = [rng.int(...wx), y(rng.int(...wy))], solid = new Set(ents.map((e) => e.x + ',' + e.y));
        const plan = pushPlan((x, y2) => '.:E'.includes(a.g[y2]?.[x]) && !solid.has(x + ',' + y2), b, w, (x, y2) => a.g[y2][x] === '.');
        if (!plan || plan.length < 3 || plan.length > 8) ok = false;
        ents.push({ type: 'block', x: b[0], y: b[1], grp: 'g' }, { type: 'plate', x: w[0], y: w[1], out: 'abc'[i], well: true });
      });
      if (!ok) continue;
      return finish(a, ents, { kind: 'thorn', name: 'Mother Thorn', range: 10, hold: 2.2, phases: [{ every: 4 }, { every: 3.6 }] });
    }
  },

  // Mosaiken visar linjerna som järnlådorna dras längs
  rime({ rng }) {
    const a = parse([
      '#################', '####...%...######', '###....%....#####', '##.....%.....####', '#......%......###', '#......%......#E#', '#%%%%%%B%%%%%%Z.#', '#......%......#E#', '#......%......###',
      '##.....%.....####', '###....%....#####', '####...%...######', '#####.###########', '####N.K##########', '####.P.##########', '#################',
    ]);
    for (const [x, y] of rng.pick([[[4, 3], [10, 3], [4, 9], [10, 9]], [[4, 4], [10, 8]], [[10, 4], [4, 8]], [[3, 4], [11, 4], [3, 8], [11, 8]]])) a.g[y][x] = '#';
    return finish(a, [[7, 1], [1, 6], [7, 11], [13, 5]].map(([x, y]) => ({ type: 'crate', x, y })),
      { kind: 'rime', name: 'The Rime King', range: 12, hold: 1, phases: [{ speed: 1.5 }, { speed: 1.8, dash: 6 }, { speed: 2.1, dash: 5 }] });
  },

  clock({ rng }) {
    const C = 9, rows = [];
    for (let y = -2; y <= 21; y++) {
      let r = '';
      for (let x = 0; x < 19; x++) {
        const d = Math.hypot(x - C, y - C), hub = Math.abs(x - C) < 2 && Math.abs(y - C) < 2;
        r += x === C && y === C ? 'B' : hub ? '.' : d < 4.6 ? '_' : d < 8.6 ? '.' : '#';
      }
      rows.push([...r]);
    }
    const put = (x, y, c) => { rows[y + 2][x] = c; };
    put(9, 0, 'Z'); put(8, -1, 'E'); put(9, -1, '.'); put(10, -1, 'E');
    put(9, 18, '.'); put(8, 19, 'N'); put(9, 19, '.'); put(10, 19, 'K'); put(9, 20, 'P');
    const a = parse(rows.map((r) => r.join(''))), order = rng.shuffle(['a', 'b', 'c', 'd']), ents = [];
    [[3, 3], [15, 3], [3, 15], [15, 15]].forEach(([x, y], i) => { a.g[y + 2][x] = '#'; ents.push({ type: 'terminal', x, y: y + 2, out: 'abcd'[i] }); }); // ett skal per fas, en terminal per skal
    const s = rng() < 0.5 ? 1 : -1;
    return finish(a, ents, {
      kind: 'clock', name: 'The Great Hand', range: 8.6, hold: 1.2, ang: s > 0 ? Math.PI * 0.75 : Math.PI * 0.25,
      phases: [{ speed: 0.34 * s, hands: 1, shield: [order[0]] }, { speed: -0.42 * s, hands: 1, shield: [order[1]] }, { speed: 0.36 * s, hands: 2, shield: [order[2]] }, { speed: -0.44 * s, hands: 2, shield: [order[3]] }],
    });
  },

  sundered({ rng }) {
    const a = parse([
      '######################', '#####...........######', '###...............####', '##.................###', '#...................##', '#N.................#E#', '#.P......B.........Z.#', '#K.................#E#', '#...................##',
      '##.................###', '###...............####', '#####...........######', '######################',
    ]);
    const [bx, by] = a.at.B[0];
    for (const [x, y] of rng.pick([[[5, 3], [14, 3], [5, 9], [14, 9]], [[5, 6], [14, 6]], [[7, 2], [12, 10], [7, 10], [12, 2]]])) a.g[y][x] = rng.pick(['#', 'G']);
    a.at.B[0] = [bx + 1, by - 3];
    return finish(a, [{ type: 'boss', kind: 'sundered', half: true, out: 'z', name: 'Scorn', x: bx + 1, y: by + 3, range: 14, hold: 0.9, phases: [{}, {}, {}, {}] }],
      { kind: 'sundered', name: 'Sorrow and Scorn', range: 14, hold: 0.9, phases: [{ speed: 1.5, open: 7 }, { speed: 1.7, open: 6.4 }, { speed: 1.9, open: 5.8 }, { speed: 2.1, open: 5.4 }] });
  },

  unlit({ rng }) {
    const a = parse([
      '########################', '####...%...#############', '###....%....############', '##.....%.....__________#', '#......%......_________#', '#......%......__.....__#', '#......%......__.....__#', '#%%%%%%B%%%%%%__.....__#', '#......%......__.....__#',
      '#......%......__.....__#', '#......%......_________#', '##.....%.....__________#', '###....%....############', '####...%...#############', '#####.###Z##############', '####N.K#...#############', '####.P.#E#E#############', '########################',
    ]);
    const ents = [];
    for (const [x, y] of rng.pick([[[4, 5], [10, 9]], [[10, 5], [4, 9]], [[4, 5], [10, 5]]])) a.g[y][x] = '#';
    ents.push({ type: 'emitter', x: 0, y: 4, dir: 'r', needs: ['p'] }, { type: 'terminal', x: 21, y: 2, out: 'p' }, { type: 'emitter', x: 0, y: 10, dir: 'r', needs: ['q'] }, { type: 'terminal', x: 21, y: 12, out: 'q' }); // nås bara från ön: Ask måste bygga vägen dit
    ents.push({ type: 'shade', x: 3, y: 3, phase: 1, speed: 1.4, respawn: 10 }, { type: 'shade', x: 11, y: 11, phase: 1, speed: 1.4, respawn: 10 });
    return finish(a, ents, {
      kind: 'unlit', name: 'The Unlit', range: 14, hold: 1.8, altar: [18, 7],
      // De gamla ansiktena är borta: kvar är bara elden, och till sist den som sitter vid altaret
      phases: [{ form: 'beam', speed: 1.7 }, { form: 'altar', hold: 5 }],
    });
  },
};
