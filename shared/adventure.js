// Äventyret: fem kapitel med tio salar och en boss var, och till sist Fyren. 56 etapper med ett slut.
// Ett frö bestämmer hela resan: vilka salar man möter, hur de ser ut och vilka krafter de kräver.
// Samma frö och etapp ger alltid samma bana, så servern och båda spelarna bygger likadant.
import { rngOf, roomFloor, windingPath, ROOMS } from './rooms.js';
import { PUZZLES, flood } from './puzzles.js';
import { TRIALS, USES } from './trials.js';
import { ARENAS } from './arenas.js';
import { fold, foldSolution } from './shape.js';
import { normalizeLevel } from './sim.js';
import { CHAPTERS, BANTER, EPILOGUE, HINTS, BOSS_HINTS } from './story.js';

export { CHAPTERS };
export const HALLS = 10; // salar före varje boss
export const PER = HALLS + 1;
export const LAST = CHAPTERS.length * PER; // etappen uppe vid Fyren
export const STAGES = LAST + 1;
export const BOSS_KINDS = CHAPTERS.map((c) => c.boss);

// Var i äventyret är vi? n = salens nummer 1–10, 11 = bossen
export function stageInfo(stage) {
  if (stage >= LAST) return { chapter: CHAPTERS.length, n: 0, end: true, boss: false, label: 'The Beacon' };
  const chapter = Math.floor(stage / PER), n = (stage % PER) + 1, boss = n === PER;
  return { chapter, n, boss, end: false, label: `Chapter ${chapter + 1} · ${boss ? CHAPTERS[chapter].bossName : `Hall ${n} of ${HALLS}`}` };
}

// Krafterna hittas längs vägen: [etapp, roll, kraft]
export const POWERS = [[0, 'nova', 'lantern'], [0, 'ask', 'push'], [3, 'ask', 'bridge'], [6, 'nova', 'freeze'], [PER, 'ask', 'magnet'], [PER + 3, 'nova', 'link']];
export function powersAt(stage) {
  const r = { nova: [], ask: [] };
  for (const [at, role, a] of POWERS) if (stage >= at) r[role].push(a);
  return r;
}

// Handbyggda salar, tre per kapitel: [sal, valbara banor]. Den tionde salen är kapitlets prov.
const LANDMARKS = [
  [[1, ['01-awakening', 'the-thread']], [3, ['02-corridor-of-darkness', 'red-line']], [10, ['15-lights-out', '03-hall-of-mirrors']]],
  [[3, ['09-stopwatch', 'held-breath']], [7, ['passing-light', '05-leapfrog', 'through-glass']], [10, ['10-the-archivist', '14-magnet-causeway']]],
  [[3, ['11-clockwork-mirrors', '07-lantern-bearer']], [7, ['first-shades', '05-leapfrog', 'through-glass']], [10, ['16-the-mainspring', '04-the-heart']]],
  [[2, ['21-tethered', 'star-chart']], [6, ['first-shades', 'through-glass', 'passing-light']], [10, ['22-the-bound-heart', '04-the-heart']]],
  [[3, ['27-ignition', 'star-chart']], [6, ['07-lantern-bearer', '21-tethered', '11-clockwork-mirrors']], [10, ['28-the-twin-engines', '16-the-mainspring']]],
];
// Pusselrummen som hör hemma i varje kapitel
const POOLS = [
  ['mist', 'breath', 'lamps', 'gloom', 'constellation', 'portals', 'nest', 'lanes', 'gaps', 'stepping', 'gate', 'melody', 'severed'],
  ['ice', 'cipher', 'melody', 'gate', 'beams', 'patrol', 'spinner', 'constellation', 'severed', 'lamps', 'magnets', 'breath', 'twins'],
  ['spikes', 'twins', 'spinner', 'stepping', 'airlock', 'weights', 'magnets', 'patrol', 'gate', 'cipher', 'lanes', 'beams', 'portals'],
  ['veils', 'portals', 'airlock', 'lanes', 'twins', 'melody', 'stepping', 'magnets', 'gloom', 'nest', 'constellation', 'ice', 'mist'],
  ['beams', 'severed', 'gate', 'spikes', 'lamps', 'cipher', 'veils', 'ice', 'weights', 'airlock', 'breath', 'spinner', 'nest'],
];
const PASS = { lantern: 'shadow', bridge: 'chasm', push: 'rubble', magnet: 'haul', freeze: 'sentinel', link: 'lock' };
const FAVOUR = [[], ['freeze', 'magnet'], ['link', 'bridge'], ['magnet', 'lantern'], ['bridge', 'push']]; // krafterna som kapitlets boss kräver

const plans = new Map();
// Hela resans plan: en post per etapp. Räknas ut en gång per frö.
export function planFor(seed) {
  if (plans.has(seed)) return plans.get(seed);
  const rng = rngOf(Math.imul((seed >>> 0) + 11, 2246822519)), plan = [], used = new Set(), since = {};
  let last = [];
  CHAPTERS.forEach((c, k) => {
    const marks = new Map(LANDMARKS[k].map(([n, ids]) => { const id = rng.pick(ids.filter((i) => !used.has(i))); used.add(id); return [n, id]; }));
    const names = rng.shuffle(c.halls), talk = rng.shuffle(BANTER.filter(([q]) => q === k));
    let deck = [];
    // Rummen delas ut som en kortlek. De sex senaste kommer aldrig tillbaka direkt.
    const draw = (stage) => {
      const own = powersAt(stage), can = (r) => !last.includes(r) && (USES[r] || []).every((a) => own.nova.includes(a) || own.ask.includes(a));
      let i = deck.findIndex(can);
      if (i < 0) { deck = rng.shuffle(POOLS[k]); i = deck.findIndex(can); }
      const r = deck.splice(i, 1)[0];
      last = [...last, r].slice(-6);
      return r;
    };
    for (let n = 1; n <= HALLS; n++) {
      const stage = k * PER + n - 1, own = powersAt(stage), intro = c.beats[n] || (talk.length ? talk.pop()[1] : []);
      if (marks.has(n)) { plan.push({ mark: marks.get(n), intro, rng: rng.int(1, 1e9) }); continue; }
      // En eller två pusselrum, och hinder på vägen så att båda får använda sina krafter i varje sal
      const rooms = [draw(stage), ...(n > 4 || k > 1 ? [draw(stage)] : [])], uses = new Set(rooms.flatMap((r) => USES[r] || [])), ways = [];
      for (const role of ['nova', 'ask']) {
        if (own[role].some((a) => uses.has(a)) && !(rooms.length < 2 && !ways.length && role === 'ask')) continue;
        // Den kraft som vilat längst, men helst en som kapitlets boss kommer att kräva
        const rest = new Map(own[role].map((a) => [a, (since[a] || 0) - (FAVOUR[k].includes(a) ? 1.5 : 0) + (uses.has(a) ? 9 : 0) + rng()]));
        const a = [...own[role]].sort((x, y) => rest.get(x) - rest.get(y))[0];
        ways.push(PASS[a]);
        uses.add(a);
      }
      for (const a of uses) since[a] = stage + 1;
      const picks = [], w = rng.shuffle(ways);
      // Ingen väktare precis före skuggornas näste: den som flyr bakåt ska inte springa rakt in i den
      rooms.forEach((r, i) => { if (w[i]) picks.push(r === 'nest' && w[i] === 'sentinel' ? 'shadow' : w[i]); picks.push(r); });
      picks.push(...w.slice(rooms.length));
      plan.push({ picks, name: names.pop(), intro, rng: rng.int(1, 1e9) });
    }
    plan.push({ boss: c.boss, rng: rng.int(1, 1e9) });
  });
  plan.push({ end: true, rng: rng.int(1, 1e9) });
  if (plans.size > 200) plans.clear();
  plans.set(seed, plan);
  return plan;
}
// Banfilen som etappen behöver, eller null när den byggs helt och hållet
export const markFor = (seed, stage) => planFor(seed)[stage]?.mark || null;

const spawns = (a, b) => [{ type: 'spawn', role: 'nova', x: a[0], y: a[1] }, { type: 'spawn', role: 'ask', x: b[0], y: b[1] }];
const ALL = { nova: ['lantern', 'freeze', 'link'], ask: ['push', 'bridge', 'magnet'] };
const SOLID = ['block', 'crate', 'lever', 'terminal', 'emitter', 'mirror', 'receiver', 'crystal', 'dial', 'lamp', 'golem', 'bell'];

export function bossHall(kind, seed) {
  const rng = rngOf(seed), r = ARENAS[kind]({ rng });
  const sh = fold(r.g, [], { flipX: rng() < 0.5, flipY: rng() < 0.5, transpose: rng() < 0.5 && r.g[0].length <= 22 });
  const i = BOSS_KINDS.indexOf(kind), c = CHAPTERS[i];
  return {
    id: `boss-${kind}-${seed}`, name: c.bossName, theme: c.theme, tiles: sh.g.map((x) => x.join('')), abilities: powersAt(i * PER + HALLS), hint: BOSS_HINTS[kind], intro: c.bossIntro, outro: c.bossOutro,
    entities: [...spawns(...r.spawn.map((p) => sh.pt(...p))), ...r.ents.map(sh.ent)], solution: foldSolution(r.solution, sh, r.spawn),
  };
}

// En handbyggd sal, spegelvänd på ett eget sätt för varje resa
function markHall(raw, p, c, stage) {
  const L = normalizeLevel(raw), rng = rngOf(p.rng), sh = fold(L.tiles.map((r) => [...r]), [], { flipX: rng() < 0.5, flipY: rng() < 0.5 });
  return { ...L, chapter: null, id: `${L.id}-${stage}`, width: 0, height: 0, theme: c.theme, tiles: sh.g.map((r) => r.join('')), entities: L.entities.map(sh.ent), intro: p.intro, outro: [], shape: sh };
}

function builtHall(seed, stage, p, c, info) {
  const rng = rngOf(p.rng);
  let n = 0;
  const ch = () => 'abcdefghijklmnopqrstuvwxy'[n++ % 25];
  ch.back = (k) => { n -= k; };
  const r = roomFloor(1 + info.chapter * 5 + Math.floor(info.n / 2), rng, ch, p.picks);
  const sh = windingPath(r, rng), mid = (r.g.length - 1) / 2;
  const path = new Set(r.g[0].map((_, x) => String(sh.pt(x, mid)))), ents = r.ents.map(sh.ent), spawn = r.spawn.map((q) => sh.pt(...q));
  // Ett minnesfragment vid sidan av vägen
  const taken = new Set([...ents.map((e) => e.x + ',' + e.y), ...spawn.map(String)]), solid = new Set(ents.filter((e) => SOLID.includes(e.type)).map((e) => e.x + ',' + e.y));
  const spots = [...flood(sh.g, ...spawn[0], solid)].map((k) => k.split(',').map(Number)).filter(([x, y]) => sh.g[y][x] === '.' && !path.has(x + ',' + y) && !taken.has(x + ',' + y));
  if (spots.length) { const [x, y] = rng.pick(spots); ents.push({ type: 'shard', x, y }); }
  const rooms = p.picks.filter((q) => ROOMS[q] || TRIALS[q] || PUZZLES[q]), tips = [...rooms, ...(stage < 2 * PER ? p.picks.filter((q) => !rooms.includes(q)) : [])];
  return {
    id: `hall-${seed}-${stage}`, name: p.name, theme: c.theme, tiles: sh.g.map((x) => x.join('')), entities: [...spawns(...spawn), ...ents], abilities: powersAt(stage),
    dark: info.chapter > 2 && rng() < 0.35 && !p.picks.some((q) => PUZZLES[q]), // de finurligaste rummen måste gå att se
    hint: tips.map((q) => HINTS[q]).filter(Boolean).join('\n'), intro: p.intro, outro: [], rooms: p.picks, solution: foldSolution(r.solution, sh, r.spawn),
  };
}

// Fyren: fem kristaller runt den stora lampan. Tråden ger tillbaka lågorna, en efter en.
function beacon(p) {
  const rng = rngOf(p.rng), R = 8, size = 2 * R + 3, c = R + 1, needs = ['a', 'b', 'c', 'd', 'e'], order = rng.shuffle(needs), turn = rng() * Math.PI * 2, ents = [], solution = [];
  const g = Array.from({ length: size + 3 }, (_, y) => Array.from({ length: size }, (_, x) => { const d = Math.hypot(x - c, y - c); return d > R + 0.3 ? '#' : d < 1.5 ? 'G' : d > 2.6 && d < 3.5 ? '%' : '.'; }));
  for (let i = 0; i < 5; i++) {
    const a = turn + (i * 2 * Math.PI) / 5, x = Math.round(c + Math.cos(a) * 5.2), y = Math.round(c + Math.sin(a) * 5.2), flat = Math.abs(Math.cos(a)) > Math.abs(Math.sin(a));
    ents.push({ type: 'crystal', x, y, out: order[i], charge: 1, latch: true });
    solution.push(['go', flat ? { 0: [x, y - 1], 1: [x, y + 1] } : { 0: [x - 1, y], 1: [x + 1, y] }], ['wait', 1.3]);
  }
  // Trappan ner till byn öppnas när alla fem brinner
  const y = c + R + 1;
  g[y][c] = '.';
  ents.push({ type: 'door', x: c, y, needs, latch: true });
  for (const x of [c - 1, c, c + 1]) g[y + 1][x] = x === c ? '.' : 'E';
  solution.push(['go', { 0: [c - 1, y + 1], 1: [c + 1, y + 1] }]);
  const tiles = g.slice(0, y + 3).map((r) => r.join(''));
  return { id: `beacon-${p.rng}`, name: EPILOGUE.name, theme: EPILOGUE.theme, hint: EPILOGUE.hint, intro: EPILOGUE.intro, outro: EPILOGUE.outro, tiles, entities: [...spawns([c - 1, c + 7], [c + 1, c + 7]), ...ents], abilities: ALL, solution };
}

// raw = banfilen från markFor(), när etappen är en handbyggd sal
export function makeStage(seed, stage, raw = null) {
  const p = planFor(seed)[stage], info = stageInfo(stage);
  if (!p) return null;
  if (p.end) return beacon(p);
  if (p.boss) return bossHall(p.boss, p.rng);
  if (p.mark) return raw && markHall(raw, p, CHAPTERS[info.chapter], stage);
  return builtHall(seed, stage, p, CHAPTERS[info.chapter], info);
}
