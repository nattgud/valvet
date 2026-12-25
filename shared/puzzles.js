// Pusselrum som slumpas fram och kontrolleras av en lösare. Varje rum får en egen uppställning, så
// att samma sorts pussel aldrig har samma svar två gånger. Används av Valvet och av kampanjens salar
// (tools/halls.mjs). Ett rum är h rutor högt, man kommer in i (0, mitten) och går ut i sista kolumnen.
// Varje funktion returnerar { g, ents, door, solve } där solve är lösningen som testerna spelar upp.
const WALK = new Set(['.', '~', '%']);
const D4 = [['r', 1, 0], ['l', -1, 0], ['d', 0, 1], ['u', 0, -1]];
const K = (x, y) => x + ',' + y;
const blank = (w, h) => Array.from({ length: h }, (_, y) => Array.from({ length: w }, (_, x) => (y === 0 || y === h - 1 || x === w - 1 ? '#' : '.')));

// Rutorna man når från (sx, sy) utan att gå genom det som står i vägen
export function flood(g, sx, sy, solid) {
  const seen = new Set([K(sx, sy)]), q = [[sx, sy]];
  for (const [x, y] of q) for (const [, dx, dy] of D4) {
    const k = K(x + dx, y + dy);
    if (seen.has(k) || !WALK.has(g[y + dy]?.[x + dx]) || solid.has(k)) continue;
    seen.add(k); q.push([x + dx, y + dy]);
  }
  return seen;
}
const cells = (g, c) => g.flatMap((r, y) => r.flatMap((v, x) => (v === c ? [[x, y]] : [])));
// Ett tal som växer med våningen men aldrig blir större än hi
const grow = (lvl, lo, hi, per = 4) => Math.min(hi, lo + Math.floor(lvl / per));

// ---------- Is: blocket glider tills något tar emot. Nova får själv ställa sig i vägen. ----------
function slideSolve(g, block, goal, start, helper, limit = 150) {
  const w = g[0].length, n4 = [1, -1, w, -w], open = g.flat().map((c) => WALK.has(c)), icy = g.flat().map((c) => c === '~');
  const id = ([x, y]) => y * w + x, xy = (i) => [i % w, Math.floor(i / w)], end0 = id(goal), exit = id([w - 2, (g.length - 1) / 2]);
  // Området runt en ruta när blocket ligger i b. Första platsen i listan är det minsta numret, som namnger området.
  const area = (from, b) => {
    const seen = new Uint8Array(open.length), q = [from];
    let rep = from;
    seen[from] = 1;
    for (let k = 0; k < q.length; k++) for (const d of n4) {
      const c = q[k] + d;
      if (c < 0 || c === b || seen[c] || !open[c] || (Math.abs(d) === 1 && Math.floor(c / w) !== Math.floor(q[k] / w))) continue;
      seen[c] = 1; q.push(c); if (c < rep) rep = c;
    }
    return { seen, q, rep };
  };
  const q = [{ b: id(block), a: id(start), n: id(start), path: [] }], done = new Set();
  for (let i = 0; i < q.length && i < limit; i++) {
    const { b, a, n, path } = q[i], ra = area(a, b), rn = helper ? area(n, b) : ra;
    const k = b * 1e6 + ra.rep * 1e3 + rn.rep;
    if (done.has(k)) continue;
    done.add(k);
    for (const [t, d] of ['r', 'l', 'd', 'u'].entries()) {
      const from = b - n4[t], ray = [];
      if (!ra.seen[from]) continue;
      for (let c = b + n4[t]; open[c]; c += n4[t]) { ray.push(c); if (!icy[c]) break; }
      for (let m = 0; m < (helper ? ray.length : Math.min(1, ray.length)); m++) {
        // m = 0: ingen i vägen. Annars står Nova på ray[m] och blocket stannar rutan före.
        if (m && !rn.seen[ray[m]]) continue;
        let at = ray[m];
        if (!m) { at = n; if (helper && (ray.includes(n) || n === from)) at = rn.q.find((c) => !ray.includes(c) && c !== from); if (at === undefined) continue; }
        const end = m ? ray[m - 1] : ray[ray.length - 1], next = [...path, { d, from: xy(from), nova: xy(at), stop: m > 0 }];
        if (end === end0) {
          // Blocket får inte stänga in någon när det står på plattan
          if (helper && !(area(from, end).seen[exit] && area(at, end).seen[exit])) continue;
          return next;
        }
        q.push({ b: end, a: from, n: at, path: next });
      }
    }
  }
  return null;
}

function ice({ rng, ch, lvl, h, w = 13 }) {
  const mid = (h - 1) / 2, want = grow(lvl, 2, 5, 6), o = ch();
  let best = null;
  for (let t = 0; t < 90; t++) {
    const g = blank(w, h);
    for (let y = 1; y < h - 1; y++) for (let x = 2; x < w - 3; x++) g[y][x] = '~';
    const ic = rng.shuffle(cells(g, '~'));
    for (const [x, y] of ic.splice(0, rng.int(5, 8) + Math.floor((h - 9) / 2) * 2)) g[y][x] = '#';
    const goal = ic[0], block = ic.find(([x, y]) => x > 2 && x < w - 4 && y > 1 && y < h - 2);
    if (!block || block === goal) continue;
    g[1][1] = g[h - 2][w - 2] = '#'; // klockorna står här, en på var sida så att ingen kan bli instängd
    const reach = flood(g, 0, mid, new Set([K(...block)]));
    if (!reach.has(K(w - 2, mid)) || slideSolve(g, block, goal, [0, mid], false)) continue;
    const path = slideSolve(g, block, goal, [0, mid], true);
    if (!path) continue;
    if (!best || path.length > best.path.length) best = { g, goal, block, path };
    if (best.path.length >= want) break;
  }
  if (!best) return null;
  const { g, goal, block, path } = best;
  g[1][1] = g[h - 2][w - 2] = '.';
  const solve = [];
  for (const s of path) solve.push(['go', { 0: s.nova, 1: s.from }], ['push', 1, s.d, 1], ['wait', 0.7]);
  return {
    g, door: { needs: [o], latch: true }, solve, raw: true,
    ents: [{ type: 'block', x: block[0], y: block[1], grp: o }, { type: 'plate', x: goal[0], y: goal[1], out: o, heavy: true }, { type: 'bell', x: 1, y: 1, grp: o }, { type: 'bell', x: w - 2, y: h - 2, grp: o }],
  };
}

// ---------- Spegelstatyer: var sin staty som går åt motsatt håll när ni går på mosaiken ----------
function twins({ rng, ch, lvl, h }) {
  const w = 14, mid = (h - 1) / 2, g = blank(w, h), ents = [], needs = [], solve = [];
  const grp = 'g' + ch();
  for (let y = 1; y < h - 1; y++) if (y !== mid) g[y][6] = '#';
  for (const role of rng.shuffle([0, 1])) {
    const top = needs.length === 0, ys = Array.from({ length: mid - 1 }, (_, i) => (top ? 1 + i : mid + 1 + i));
    let best = null;
    for (let t = 0; t < 14; t++) {
      const f = new Map(), put = (xs, n) => {
        const all = rng.shuffle(xs.flatMap((x) => ys.map((y) => [x, y])));
        all.forEach((c, i) => f.set(K(...c), i < n ? '#' : '%'));
      };
      put([1, 2, 3, 4, 5], rng.int(2, 3) + (mid - 4) * 2); put([7, 8, 9, 10, 11], rng.int(2, 3) + (mid - 4) * 2);
      const at = (x, y) => (y === mid ? (x >= 0 && x <= 5 ? '.' : '#') : f.get(K(x, y)) || '#');
      const statue = rng.pick([...f].filter(([k, c]) => c === '%' && +k.split(',')[0] >= 7))[0].split(',').map(Number);
      const start = [1, mid], prev = new Map([[K(...start) + '|' + K(...statue), null]]), q = [[start, statue]];
      const far = new Map([[K(...statue), q[0]]]);
      let last = q[0];
      for (const s of q) {
        const [p, b] = s;
        for (const [, dx, dy] of D4) {
          const n = [p[0] + dx, p[1] + dy];
          if (at(...n) === '#') continue;
          let m = b;
          if (at(...p) === '%' && at(...n) === '%' && b[0] - dx >= 7 && at(b[0] - dx, b[1] - dy) === '%') m = [b[0] - dx, b[1] - dy];
          const k = K(...n) + '|' + K(...m);
          if (prev.has(k)) continue;
          const e = [n, m];
          prev.set(k, s); q.push(e);
          if (!far.has(K(...m))) { far.set(K(...m), e); last = e; }
        }
      }
      const path = [];
      for (let s = last; s; s = prev.get(K(...s[0]) + '|' + K(...s[1]))) path.unshift(s[0]);
      if (!best || (path.length > best.path.length && path.length < 34)) best = { f, statue, goal: last[1], path };
      if (best.path.length >= grow(lvl, 14, 24, 2)) break;
    }
    for (const [k, c] of best.f) { const [x, y] = k.split(',').map(Number); g[y][x] = c; }
    const o = ch();
    needs.push(o);
    ents.push({ type: 'plate', x: best.goal[0], y: best.goal[1], out: o, heavy: true }, { type: 'golem', x: best.statue[0], y: best.statue[1], role: role ? 'ask' : 'nova', grp });
    solve.push(...best.path.map((p) => ['go', { [role]: p }]));
  }
  g[mid - 1][6] = '.';
  ents.push({ type: 'bell', x: 6, y: mid - 1, grp });
  return { g, ents, door: { needs, latch: true }, solve: [...solve, ['wait', 0.2]], raw: true };
}

// ---------- Melodin: stenar som bara svarar på rätt person, i rätt ordning ----------
function melody({ rng, ch, lvl, h }) {
  const w = 13, mid = (h - 1) / 2, g = blank(w, h), o = ch(), n = grow(lvl, 4, 7, 7);
  const ys = [];
  for (let y = 1; y < h - 1; y += 2) ys.push(y === mid ? y + 1 : y);
  const spots = rng.shuffle([3, 5, 7, 9].flatMap((x) => [...new Set(ys)].filter((y) => Math.abs(y - mid) > 0).map((y) => [x, y])))
    .filter(([, y], i, all) => !all.slice(0, i).some((q) => q[0] === all[i][0] && Math.abs(q[1] - y) < 2));
  const roles = [];
  for (let i = 0; i < n; i++) roles.push(i > 1 && roles[i - 1] === roles[i - 2] ? 1 - roles[i - 1] : i ? rng.int(0, 1) : rng.int(0, 1));
  if (roles.every((r) => r === roles[0])) roles[1] = 1 - roles[0];
  // Högst fyra stenar per person, så att varje tecken bara finns en gång i varje färg
  for (const r of [0, 1]) while (roles.filter((q) => q === r).length > 4) roles[roles.indexOf(r)] = 1 - r;
  const name = (r) => (r ? 'ask' : 'nova'), ents = [], solve = [];
  // Samma tecken kan finnas i båda färgerna men bara en gång i varje, så väggens tavlor räcker för att hitta rätt
  const signs = rng.shuffle([0, 1, 2, 3]), used = { 0: 0, 1: 0 };
  roles.forEach((r, i) => {
    const [x, y] = spots[i], sym = signs[(used[r]++ + r * 2) % 4];
    ents.push({ type: 'chime', x, y, out: o, n: i + 1, sym, role: name(r) }, { type: 'glyph', x: 2 + i, y: 0, sym, n: i + 1, role: name(r) });
    solve.push(['go', { [r]: [x, y] }]);
  });
  const decoys = Math.min(spots.length - n, grow(lvl, 0, 3, 7));
  for (let i = 0; i < decoys; i++) {
    const r = rng.int(0, 1), left = signs.filter((s) => !ents.some((e) => e.type === 'chime' && e.role === name(r) && e.sym === s));
    if (left.length) ents.push({ type: 'chime', x: spots[n + i][0], y: spots[n + i][1], out: o, n: 0, sym: left[0], role: name(r) });
  }
  return { g, ents, door: { needs: [o], latch: true }, solve: [...solve, ['wait', 0.2]] };
}

// ---------- Kodlåset: den ena håller ljuset på väggens tecken, den andra vrider visarna ----------
function cipher({ rng, ch, lvl, h }) {
  const w = 12, g = blank(w, h), o = ch(), p = ch(), n = grow(lvl, 3, 4, 12), ents = [], solve = [];
  const side = rng.int(0, 1), up = rng() < 0.5, py = up ? 1 : h - 2, wy = up ? 0 : h - 1;
  for (let i = 0; i < 3; i++) if (rng() < 0.7) g[rng.int(2, h - 3)][4] = '#';
  g[(h - 1) / 2][4] = '.';
  ents.push({ type: 'plate', x: 2, y: py, out: p });
  solve.push(['go', { [side]: [2, py], [1 - side]: [1, (h - 1) / 2] }]);
  const spots = rng.shuffle([[6, 1], [9, 1], [6, h - 2], [9, h - 2]]).slice(0, n);
  const xs = rng.shuffle([1, 2, 3, 4]);
  spots.forEach(([x, y], i) => {
    const goal = rng.int(0, 3), turns = rng.int(1, 3), at = [x, y === 1 ? 2 : h - 3];
    ents.push({ type: 'dial', x, y, out: o, n: i + 1, goal, sym: (goal - turns + 4) % 4 }, { type: 'glyph', x: xs[i], y: wy, sym: goal, n: i + 1, needs: [p] });
    solve.push(['go', { [1 - side]: at }], ...Array.from({ length: turns }, () => ['act', 1 - side, 'interact']));
  });
  return { g, ents, door: { needs: [o], latch: true }, solve: [...solve, ['wait', 0.2]] };
}

// ---------- Lampnätet: varje lampa vänder sig själv och sina grannar ----------
function lamps({ rng, ch, lvl, h }) {
  const w = 13, mid = (h - 1) / 2, g = blank(w, h), o = ch(), ents = [];
  for (const x of [3, 6, 9]) for (const y of [mid - 3, mid, mid + 3]) ents.push({ type: 'lamp', x, y, out: o, on: true, role: rng() < 0.5 ? 'nova' : 'ask' });
  ents[0].role = 'nova'; ents[8].role = 'ask';
  const flip = (e) => { for (const q of ents) if (q === e || (q.x === e.x && Math.abs(q.y - e.y) === 3) || (q.y === e.y && Math.abs(q.x - e.x) === 3)) q.on = !q.on; };
  const press = [], n = grow(lvl, 2, 5, 6);
  for (const role of ['nova', 'ask']) press.push(rng.pick(ents.filter((e) => e.role === role)));
  for (const e of rng.shuffle(ents)) if (press.length < n && !press.includes(e)) press.push(e);
  press.forEach(flip);
  const solve = press.flatMap((e) => { const i = e.role === 'nova' ? 0 : 1; return [['go', { [i]: [e.x + 1, e.y] }], ['act', i, 'interact']]; });
  return { g, ents, door: { needs: [o], latch: true }, solve: [...solve, ['wait', 0.2]] };
}

// ---------- Slöjorna: bara den med rätt färg kommer igenom, och spakarna byter plats på färgerna ----------
function veils({ rng, ch, lvl, h, k = 3 }) {
  const mid = (h - 1) / 2, w = 2 * k + 6, o1 = ch(), o2 = ch(), a = ch();
  const want = grow(lvl, 2, 4, 8);
  let best = null;
  for (let t = 0; t < 120; t++) {
    const g = blank(w, h);
    const edge = () => { const r = rng(); return r < 0.12 ? '.' : r < 0.4 ? '#' : r < 0.7 ? 'n' : 'a'; };
    for (let x = 2; x <= 2 * k + 2; x++) for (let y = 1; y < h - 1; y++) g[y][x] = x % 2 === 0 ? (y % 2 ? edge() : '#') : y % 2 ? '.' : edge();
    const nodes = rng.shuffle(Array.from({ length: k }, (_, i) => 3 + 2 * i).flatMap((x) => Array.from({ length: (h - 1) / 2 }, (_, i) => [x, 1 + 2 * i])));
    const L = [nodes[0], nodes.find((n) => Math.abs(n[0] - nodes[0][0]) + Math.abs(n[1] - nodes[0][1]) >= 4)];
    const solid = new Set(L.map((c) => K(...c)));
    // Områdena för var och en, med och utan ombytta färger
    const lab = [0, 1].map((r) => [0, 1].map((s) => {
      const view = g.map((row) => row.map((c) => (c === 'n' ? (r === s ? '.' : '#') : c === 'a' ? (r !== s ? '.' : '#') : c)));
      const m = new Map(); let n = 0;
      view.forEach((row, y) => row.forEach((c, x) => { if (c === '.' && !m.has(K(x, y)) && !solid.has(K(x, y))) { n++; for (const q of flood(view, x, y, solid)) if (!m.has(q)) m.set(q, n); } }));
      return m;
    }));
    const right = K(w - 2, mid), q = [{ p: [K(0, mid), K(0, mid)], s: 0, path: [] }], seen = new Set();
    let sol = null;
    for (const st of q) {
      const id = [0, 1].map((r) => lab[r][st.s].get(st.p[r]));
      const key = id.join() + st.s;
      if (seen.has(key)) continue;
      seen.add(key);
      if ([0, 1].every((r) => id[r] === lab[r][st.s].get(right))) { sol = st.path; break; }
      for (const r of [0, 1]) for (const l of L) for (const [, dx, dy] of D4) {
        const c = K(l[0] + dx, l[1] + dy);
        if (lab[r][st.s].get(c) !== id[r]) continue;
        const reps = new Map();
        for (const [cell, v] of lab[1 - r][st.s]) if (v === id[1 - r]) { const nv = lab[1 - r][1 - st.s].get(cell); if (nv && !reps.has(nv)) reps.set(nv, cell); }
        for (const cell of reps.values()) {
          const p = r ? [cell, c] : [c, cell];
          if (!lab[r][1 - st.s].get(c)) continue;
          q.push({ p, s: 1 - st.s, path: [...st.path, { by: r, p }] });
        }
      }
    }
    if (!sol || !sol.length) continue;
    const both = new Set(sol.map((s) => s.by)).size;
    const score = sol.length + both;
    if (!best || score > best.score) best = { g, L, sol, score };
    if (best.sol.length >= want && best.score > best.sol.length + 1) break;
  }
  if (!best) return null;
  const ents = [], { g, L, sol } = best;
  // De två spakarna är tvillingar: drar man i den ena följer den andra med
  g.forEach((row, y) => row.forEach((c, x) => { if (c === 'n' || c === 'a') { row[x] = '.'; ents.push({ type: 'veil', x, y, role: c === 'n' ? 'nova' : 'ask', needs: [a] }); } }));
  for (const [x, y] of L) ents.push({ type: 'lever', x, y, out: a, twin: true });
  ents.push({ type: 'plate', x: w - 2, y: 1, out: o1 }, { type: 'plate', x: w - 2, y: h - 2, out: o2 });
  const N = (s) => s.split(',').map(Number);
  const solve = sol.flatMap((s) => [['go', { 0: N(s.p[0]), 1: N(s.p[1]) }], ['act', s.by, 'interact'], ['wait', 0.1]]);
  return { g, ents, door: { needs: [o1, o2], latch: true }, solve: [...solve, ['go', { 0: [w - 2, 1], 1: [w - 2, h - 2] }], ['wait', 0.2]], raw: true };
}

// ---------- Ett andetag: gå över alla spruckna stenar, men varje sten bara en gång ----------
function breath({ rng, ch, lvl, h, w = 12 }) {
  const mid = (h - 1) / 2, o = ch(), p = ch(), x0 = 3, x1 = w - 4, want = grow(lvl, 13, 24, 2);
  let best = null;
  for (let t = 0; t < 300; t++) {
    let c = [x0, rng.int(1, h - 2)];
    const seen = new Set([K(...c)]), path = [c];
    for (;;) {
      const next = D4.map(([, dx, dy]) => [c[0] + dx, c[1] + dy]).filter(([x, y]) => x >= x0 && x <= x1 && y > 0 && y < h - 1 && !seen.has(K(x, y)));
      if (c[0] === x1 && (path.length >= want || !next.length)) break;
      if (!next.length) break;
      // Hellre åt vänster och åt sidan än rakt mot målet, så att vägen blir krokig
      c = rng.pick(next.flatMap((n) => Array(n[0] > c[0] ? 1 : 2).fill(n)));
      seen.add(K(...c)); path.push(c);
    }
    if (c[0] !== x1 || path.length > 30) continue;
    if (!best || path.length > best.length) best = path;
    if (best.length >= want) break;
  }
  const g = blank(w, h), on = new Set(best.map((c) => K(...c)));
  for (let y = 1; y < h - 1; y++) for (let x = x0; x <= x1; x++) if (!on.has(K(x, y))) g[y][x] = '_';
  const py = best[0][1] > mid ? 1 : h - 2, side = rng.int(0, 1);
  return {
    g, door: { needs: [o], latch: true }, raw: true,
    ents: [{ type: 'plate', x: 1, y: py, out: p }, ...best.map(([x, y]) => ({ type: 'crack', x, y, out: o, needs: [p] }))],
    solve: [['go', { [side]: [1, py], [1 - side]: [x0 - 1, best[0][1]] }], ['wait', 0.1], ...best.map((c) => ['go', { [1 - side]: c }]), ['go', { [1 - side]: [x1 + 1, best[best.length - 1][1]] }], ['wait', 0.3]],
  };
}

// ---------- Dimman: medan den ena står på plattan syns det vilka stenar som bär ----------
function mist({ rng, ch, h, lvl, w = 12 }) {
  const mid = (h - 1) / 2, p = ch(), o = ch(), x0 = 3, x1 = w - 4, g = blank(w, h), want = grow(lvl, 9, 15, 3) + (w - 12);
  let path = null;
  for (let t = 0; t < 200; t++) {
    let c = [x0, rng.int(1, h - 2)];
    const mine = [c], touch = (n) => mine.filter((m) => Math.abs(m[0] - n[0]) + Math.abs(m[1] - n[1]) === 1).length;
    while (c[0] < x1) {
      const next = D4.map(([, dx, dy]) => [c[0] + dx, c[1] + dy]).filter((n) => n[0] >= x0 && n[1] > 0 && n[1] < h - 1 && !mine.some((m) => K(...m) === K(...n)) && touch(n) === 1);
      if (!next.length) break;
      c = rng.pick(next); mine.push(c);
    }
    if (c[0] !== x1) continue;
    if (!path || mine.length > path.length) path = mine;
    if (path.length >= want) break;
  }
  const safe = new Set(path.map((c) => K(...c))), ents = [];
  for (let y = 1; y < h - 1; y++) for (let x = x0; x <= x1; x++) ents.push({ type: 'mist', x, y, fake: !safe.has(K(x, y)), needs: [p], off: [o] });
  const py = path[0][1] > mid ? 1 : h - 2, ly = rng.pick([1, h - 2]), side = rng.int(0, 1);
  ents.push({ type: 'plate', x: 1, y: py, out: p }, { type: 'lever', x: w - 2, y: ly, out: o });
  return {
    g, ents, door: { needs: [o], latch: true }, raw: true,
    solve: [['go', { [side]: [1, py], [1 - side]: [x0 - 1, path[0][1]] }], ...path.map((c) => ['go', { [1 - side]: c }]), ['go', { [1 - side]: [w - 2, ly === 1 ? 2 : h - 3] }], ['act', 1 - side, 'interact'], ['wait', 0.2]],
  };
}

// ---------- Portalerna: slutna kammare som bara hänger ihop genom ljusringarna ----------
function portals({ rng, ch, h, letters = 'ABCDEF' }) {
  const w = 15, mid = (h - 1) / 2, g = blank(w, h), a = ch(), b = ch(), ents = [];
  for (let y = 1; y < h - 1; y++) for (const x of [3, 7, 11]) g[y][x] = '#';
  for (let x = 4; x <= 10; x++) g[mid][x] = '#';
  const rooms = rng.shuffle([[4, 1], [8, 1], [4, mid + 1], [8, mid + 1]]), s = mid - 1;
  const corners = rooms.map(([x, y]) => rng.shuffle([[x, y], [x + 2, y], [x, y + s - 1], [x + 2, y + s - 1]]));
  const pair = (name, p, q, needs) => [p, q].forEach(([x, y]) => ents.push({ type: 'portal', x, y, pair: name, ...(needs ? { needs, latch: true } : {}) }));
  const names = rng.shuffle([...letters]);
  const [p1, p2] = rng.shuffle([[1, 1], [1, h - 2]]);
  pair(names[0], p1, corners[0].pop()); pair(names[1], corners[0].pop(), corners[1].pop());
  pair(names[2], p2, corners[2].pop()); pair(names[3], corners[2].pop(), corners[3].pop());
  // Ett villospår som bara leder runt
  pair(names[4], corners[rng.pick([0, 1])].pop(), corners[rng.pick([2, 3])].pop());
  pair(names[5], [2, mid], [13, rng.pick([1, h - 2])], [a, b]);
  const c1 = [rooms[1][0] + 1, rooms[1][1] + 1], c3 = [rooms[3][0] + 1, rooms[3][1] + 1];
  ents.push({ type: 'plate', x: c1[0], y: c1[1], out: a }, { type: 'plate', x: c3[0], y: c3[1], out: b });
  return { g, ents, door: { needs: [a, b], latch: true }, raw: true, solve: [['go', { 0: c1, 1: c3 }], ['wait', 0.3], ['go', { 0: [13, mid], 1: [12, mid] }]] };
}

// ---------- Spjuten: gå i takt, och håll det sista fältet nere åt varandra ----------
function spikes({ rng, ch, lvl, h }) {
  const w = 14, mid = (h - 1) / 2, g = blank(w, h), p = ch(), o = ch(), ents = [];
  const kinds = rng.shuffle(['pulse', 'rows', 'checker']).slice(0, 2);
  const period = Math.max(2.2, 2.8 - lvl * 0.03), up = period - 1.35;
  [2, 5].forEach((x0, i) => {
    const turn = rng.pick([1, -1]);
    for (let y = 1; y < h - 1; y++) for (const x of [x0, x0 + 1]) {
      const phase = kinds[i] === 'pulse' ? i : kinds[i] === 'rows' ? turn * y * 0.3 : (y % 2) * (period / 2);
      ents.push({ type: 'spike', x, y, period, up, phase: Math.round(phase * 100) / 100, off: [o] });
    }
  });
  for (let y = 1; y < h - 1; y++) for (const x of [8, 9]) ents.push({ type: 'spike', x, y, period: 0, off: [p, o] });
  const py = rng.pick([1, h - 2]), ly = rng.pick([1, h - 2]), side = rng.int(0, 1);
  for (const [x, y] of rng.shuffle([[4, 1], [4, h - 2], [7, h - 1 - py], [10, 1], [10, h - 2]]).slice(0, 2)) g[y][x] = '#';
  ents.push({ type: 'plate', x: 7, y: py, out: p }, { type: 'lever', x: 12, y: ly, out: o });
  return {
    g, ents, door: { needs: [o], latch: true },
    solve: [['go', { 0: [1, mid], 1: [1, mid + 1] }], ['go', { 0: [4, mid], 1: [4, mid + 1] }], ['go', { [side]: [7, py], [1 - side]: [7, mid] }], ['wait', 0.1],
      ['go', { [1 - side]: [12, ly === 1 ? 2 : h - 3] }], ['act', 1 - side, 'interact'], ['wait', 0.2]],
  };
}

// Ett rum kan i sällsynta fall inte slumpas fram på de försök det får. Då försöker det igen.
const sure = (make) => (o) => { for (;;) { const r = make(o); if (r) return r; } };
export const PUZZLES = { ice: sure(ice), twins, melody, cipher, lamps, veils: sure(veils), breath, mist, portals, spikes };
