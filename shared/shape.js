// Formar om en bana utan att ändra hur den löses. En bana byggs som en rak remsa från vänster till höger,
// och här viks remsan runt hörn, vänds och vrids. Reglerna är desamma åt alla håll, så lösningen följer med.
//   strip: rader av tecken, bends: [{ at: kolumn, turn: 'cw' | 'ccw', profile? }]
// I varje hörn fortsätter korridorerna i samma ordning: tvärsnittet (profile) är kolumnen före hörnet.
const VEC = { r: [1, 0], l: [-1, 0], u: [0, -1], d: [0, 1] };
const NAME = { '1,0': 'r', '-1,0': 'l', '0,-1': 'u', '0,1': 'd' };

export function fold(strip, bends = [], { flipX = false, flipY = false, transpose = false, max = 64 } = {}) {
  const H = strip.length, W = strip[0].length;
  const segs = [], cells = new Map();
  let o = [0, 0], d = [1, 0], s = [0, 1], from = 0, clash = false;
  const at = (o, d, s, i, j) => [o[0] + d[0] * i + s[0] * j, o[1] + d[1] * i + s[1] * j];
  const paint = ([x, y], c) => {
    const k = x + ',' + y, old = cells.get(k);
    if (old !== undefined && (old !== '#' || c !== '#')) clash = true;
    cells.set(k, c);
  };
  for (const b of [...bends, null]) {
    const to = b ? b.at : W, n = to - from;
    segs.push({ from, o, d, s });
    for (let i = 0; i < n; i++) for (let j = 0; j < H; j++) paint(at(o, d, s, i, j), strip[j][from + i]);
    if (!b) break;
    const prof = b.profile || strip.map((row) => row[to - 1]), cw = b.turn === 'cw';
    for (let i = 0; i < H; i++) for (let j = 0; j < H; j++) paint(at(o, d, s, n + i, j), prof[cw ? Math.min(j, H - 1 - i) : Math.max(i, j)]);
    const neg = (v) => [-v[0], -v[1]];
    [o, d, s] = cw ? [at(o, d, s, n + H - 1, H), s, neg(d)] : [at(o, d, s, n, -1), neg(s), d];
    from = to;
  }
  // Beskär till det som syns, med en ruta mur runt om
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [k, c] of cells) {
    if (c === '#') continue;
    const [x, y] = k.split(',').map(Number);
    x0 = Math.min(x0, x - 1); x1 = Math.max(x1, x + 1); y0 = Math.min(y0, y - 1); y1 = Math.max(y1, y + 1);
  }
  // Det som står inne i muren (lasrar, terminaler) ska också få plats
  const w0 = x1 - x0 + 1, h0 = y1 - y0 + 1;
  const turn = ([x, y]) => {
    if (flipX) x = -x;
    if (flipY) y = -y;
    return transpose ? [y, x] : [x, y];
  };
  const origin = () => {
    const a = turn([x0, y0]), b = turn([x1, y1]);
    return [Math.min(a[0], b[0]), Math.min(a[1], b[1])];
  };
  const [bx, by] = origin(), w = transpose ? h0 : w0, h = transpose ? w0 : h0;
  if (clash || w > max || h > max) return null;
  const g = Array.from({ length: h }, () => Array(w).fill('#'));
  for (const [k, c] of cells) {
    const [x, y] = turn(k.split(',').map(Number));
    if (g[y - by]?.[x - bx] !== undefined) g[y - by][x - bx] = c;
  }
  const seg = (x) => segs.filter((q) => q.from <= x).pop() || segs[0]; // äldre iPhone saknar findLast
  const pt = (x, y, q = seg(x)) => { const [a, b] = turn(at(q.o, q.d, q.s, x - q.from, y)); return [a - bx, b - by]; };
  const dir = (x, c) => { const q = seg(x), [a, b] = VEC[c]; return NAME[turn([q.d[0] * a + q.s[0] * b, q.d[1] * a + q.s[1] * b]).map((v) => v || 0).join()]; };
  const or = (x, c) => {
    const p = [dir(x, 'r'), dir(x, c === '/' ? 'u' : 'd')].sort().join('');
    return p === 'ru' || p === 'dl' ? '/' : '\\';
  };
  const ent = (e) => {
    const [x, y] = pt(e.x, e.y), r = { ...e, x, y };
    if (e.dir) r.dir = dir(e.x, e.dir);
    if (e.orient) r.orient = or(e.x, e.orient);
    if (e.altar) r.altar = pt(...e.altar);
    if (e.spots) r.spots = e.spots.map(([a, b, ...rest]) => [...pt(a, b), ...rest]);
    if (e.to) r.to = pt(e.to[0], e.to[1], seg(e.x));
    return r;
  };
  return { g, pt, dir, or, ent };
}

// Flyttar en skriven lösning till den nya formen. start = var spelarna står från början.
export function foldSolution(cmds, sh, start) {
  const pos = start.map((p) => [...p]);
  return cmds.map(([op, ...a]) => {
    if (op === 'go') {
      const goals = {};
      for (const [i, p] of Object.entries(a[0])) { pos[i] = [...p]; goals[i] = sh.pt(...p); }
      return ['go', goals];
    }
    if (op === 'face') return ['face', a[0], sh.dir(pos[a[0]][0], a[1])];
    if (op === 'push') {
      const [i, d, n] = a, x = pos[i][0];
      pos[i] = [x + VEC[d][0] * n, pos[i][1] + VEC[d][1] * n];
      return ['push', i, sh.dir(x, d), n];
    }
    if (op === 'until') return ['until', (s) => a[0](s, sh), a[1]];
    return [op, ...a];
  });
}
