// Räknar ut hur ett stenblock knuffas till en ruta. Används när bossalar byggs och av boten.
//   walk(x, y): går det att gå där?  slide(x, y): får blocket ligga där?
// Svaret är en lista med steg: { from: rutan man står på, d: riktningen }, eller null.
const D = [[1, 0], [-1, 0], [0, 1], [0, -1]];

export function pushPlan(walk, block, goal, slide, start = null) {
  const key = (x, y) => x + ',' + y;
  const area = (sx, sy, b) => {
    const seen = new Set([key(sx, sy)]), q = [[sx, sy]];
    for (const [x, y] of q) for (const [dx, dy] of D) {
      const k = key(x + dx, y + dy);
      if (seen.has(k) || k === b || !walk(x + dx, y + dy)) continue;
      seen.add(k); q.push([x + dx, y + dy]);
    }
    return seen;
  };
  const q = [{ b: block, at: start, path: [] }], done = new Set();
  for (const s of q) {
    const bk = key(...s.b);
    if (s.b[0] === goal[0] && s.b[1] === goal[1]) return s.path;
    const reach = s.at && area(...s.at, bk);
    for (const d of D) {
      const from = [s.b[0] - d[0], s.b[1] - d[1]], to = [s.b[0] + d[0], s.b[1] + d[1]], id = bk + '|' + d;
      if (done.has(id) || !walk(...from) || !walk(...to) || !slide(...to) || (reach && !reach.has(key(...from)))) continue;
      done.add(id);
      q.push({ b: to, at: s.b, path: [...s.path, { from, d }] });
    }
  }
  return null;
}
