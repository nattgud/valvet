// Äventyret: 25 världar med fem salar och en egen boss var, och till sist Fyren. 151 etapper med ett slut.
// Varje värld har sitt eget utseende och sina egna två krafter: en för Nova och en för Ask.
// Ett frö bestämmer hela resan: vilka salar man möter och hur de ser ut.
// Samma frö och etapp ger alltid samma bana, så servern och båda spelarna bygger likadant.
import { rngOf, roomFloor, windingPath, usesOf } from './rooms.js';
import { PUZZLES, flood } from './puzzles.js';
import { STEPS, PAIRS } from './gifts.js';
import { PASSAGES } from './trials.js';
import { DUET_OF } from './duets.js';
import { ARENAS } from './arenas.js';
import { FOES } from './foes.js';
import { fold, foldSolution } from './shape.js';
import { normalizeLevel, ABILITIES } from './sim.js';
import { WORLDS, BANTER, EPILOGUE, HINTS, BOSS_HINTS } from './story.js';

export { WORLDS };
export const HALLS = 5; // salar i varje värld, före bossen
export const PER = HALLS + 1;
export const LAST = WORLDS.length * PER; // etappen uppe vid Fyren
export const STAGES = LAST + 1;
export const BOSS_KINDS = WORLDS.map((c) => c.boss);

// Var i äventyret är vi? h = salens nummer i världen 1–5 (0 = bossen)
export function stageInfo(stage) {
  if (stage >= LAST) return { world: WORLDS.length, h: 0, end: true, boss: false, label: 'The Beacon' };
  const world = Math.floor(stage / PER), n = (stage % PER) + 1, boss = n === PER;
  return { world, h: boss ? 0 : n, boss, end: false, label: `World ${world + 1} · ${boss ? WORLDS[world].bossName : `Hall ${n} of ${HALLS}`}` };
}

// Krafterna man har i en etapp. Valvet lånar ut dem: när en värld är slut byts de mot två nya.
const SIX = { nova: ['lantern', 'freeze', 'link'], ask: ['push', 'bridge', 'magnet'] };
export const powersAt = (stage) => (stageInfo(stage).end ? SIX : WORLDS[stageInfo(stage).world].powers);

// Sparade resor från tidigare upplägg flyttas till samma plats i det nya. Kapitlen har samma ordning som världarna nu.
export function migrateRun(r) {
  if (!r || r.v === 3) return r;
  const old = r.stage | 0;
  let stage;
  if (r.v === 2) { // fem världar med fem kapitel om fem salar och en boss: 131 etapper
    const w = Math.floor(old / 26), n = old % 26;
    stage = old >= 131 ? STAGES : old >= 130 ? LAST : n === 25 ? (w * 5 + 4) * PER + HALLS : (w * 5 + Math.floor(n / 5)) * PER + (n % 5);
  } else { // fem kapitel med tio salar och en boss: 56 etapper
    const w = Math.floor(old / 11), n = old % 11;
    stage = old >= 56 ? STAGES : old >= 55 ? LAST : n === 10 ? (w * 5 + 4) * PER + HALLS : (w * 5 + Math.floor(n / 2)) * PER;
  }
  return { ...r, v: 3, stage };
}

// Handbyggda salar: värld -> { sal: valbara banor }. Bara de som behöver bådas krafter, utom den allra första som bara lär ut Tråden.
const LANDMARKS = {
  0: { 1: ['01-awakening', 'the-thread'], 5: ['02-corridor-of-darkness'] },
  18: { 5: ['10-the-archivist', '14-magnet-causeway'] },
};
// Varje värld har ett eget rum där de två krafterna måste mötas. Det är världens prov, i den femte salen.
// Där den salen är handbyggd kommer rummet i den tredje, och i värld 21–24 i båda.
const FINAL = WORLDS.length - 1;
const duetIn = (k, h) => (h === 5 ? !LANDMARKS[k]?.[5] : h === 3 && (k >= 20 || !!LANDMARKS[k]?.[5]));
// Varje krafts korta hinder, och dess pusselrum
const PASS = {
  lantern: 'shadow', bridge: 'chasm', push: 'rubble', magnet: 'haul', freeze: 'sentinel', link: 'lock',
  echo: 'vigil', swap: 'trade', phase: 'pane', prism: 'curtain', recall: 'anchor', spark: 'ember', mask: 'masquerade',
  toss: 'leap', shield: 'march', carry: 'porter', stomp: 'pillars', reel: 'tether', smash: 'breach', dash: 'sprint',
};
const ROOMS_FOR = {
  lantern: ['gloom', 'moths'], bridge: ['stepping'], push: ['severed', 'ice'], magnet: ['beams'], freeze: ['gate', 'patrol', 'spinner'], link: ['airlock'],
  echo: ['trio', 'triad'], swap: ['exchange', 'tollgates'], phase: ['vitrine', 'glasshouse'], prism: ['refract', 'doublebend'], recall: ['errand', 'sprinter'], spark: ['ricochet', 'volley'], mask: ['disguise', 'understudy'],
  toss: ['catapult', 'overfire'], shield: ['eclipse', 'bodyguard'], carry: ['mason', 'scales'], stomp: ['colonnade', 'twinspires'], reel: ['lifeline', 'angler'], smash: ['quarry', 'tunnel'], dash: ['gauntlet', 'spikerun'],
};
// Valvets egna mekanismer, som inte kräver någon kraft, och de krafter som skulle göra dem för lätta
const COMMON = ['mist', 'breath', 'lamps', 'constellation', 'portals', 'nest', 'melody', 'cipher', 'twins', 'veils', 'spikes', 'lanes'];
// De svåraste kommer först när man hunnit bli varm i kläderna
const TOUGH = ['nest', 'twins', 'cipher', 'breath'];
const SPOILS = { phase: ['lanes', 'portals'], swap: ['veils', 'lanes', 'portals'], mask: ['veils', 'lamps', 'melody'], dash: ['spikes', 'breath', 'mist'], toss: ['spikes', 'breath', 'mist', 'lanes'], reel: ['lanes', 'veils'], recall: ['breath'], bridge: ['breath', 'mist'] };

const plans = new Map();
// Hela resans plan: en post per etapp. Räknas ut en gång per frö.
export function planFor(seed) {
  if (plans.has(seed)) return plans.get(seed);
  const rng = rngOf(Math.imul((seed >>> 0) + 11, 2246822519)), plan = [], used = new Set(), decks = {};
  const talk = [0, 1, 2, 3, 4].map((t) => rng.shuffle(BANTER.filter(([q]) => q === t)));
  let deck = [], last = [];
  // Mekanismerna delas ut som en kortlek, och de sju senaste kommer aldrig tillbaka direkt
  const common = (powers, k) => {
    const can = (r, gap = 7) => !last.slice(-gap).includes(r) && !powers.some((a) => (SPOILS[a] || []).includes(r));
    let i = k < 3 ? deck.findIndex((r) => can(r) && !TOUGH.includes(r)) : -1;
    if (i < 0) i = deck.findIndex((r) => can(r));
    if (i < 0 || (k < 3 && TOUGH.includes(deck[i]))) { deck = [...deck, ...rng.shuffle(COMMON)]; i = deck.findIndex((r) => can(r) && (k > 2 || !TOUGH.includes(r))); }
    for (let gap = 6; i < 0; gap--) i = deck.findIndex((r) => can(r, gap));
    const r = deck.splice(i, 1)[0];
    last = [...last, r].slice(-7);
    return r;
  };
  // Kraftens pusselrum i tur och ordning, så att varje rum hinner vila så länge som möjligt
  const trial = (a) => {
    if (!decks[a]) decks[a] = rng.shuffle(ROOMS_FOR[a]);
    const r = decks[a].shift();
    decks[a].push(r);
    return r;
  };
  WORLDS.forEach((c, k) => {
    const marks = LANDMARKS[k] || {}, names = rng.shuffle(c.halls), nova = c.powers.nova[0], ask = c.powers.ask[0], both = [nova, ask], all = both.concat(c.powers.nova, c.powers.ask);
    const flip = rng.int(0, 1), done = new Set();
    // Ett pusselrum för kraften som inte redan varit med i världen, annars dess hinder och en mekanism
    const task = (a) => { const r = trial(a); if (done.has(r)) return [PASS[a], common(all, k)]; done.add(r); return [r]; };
    for (let h = 1; h <= HALLS; h++) {
      const quiet = [...plan].reverse().findIndex((p) => p.intro?.length);
      const intro = c.beats[h] || (quiet !== 0 && rng() < 0.6 && talk[c.region].length ? talk[c.region].pop()[1] : []);
      if (marks[h]) {
        const id = rng.pick(marks[h].filter((i) => !used.has(i)));
        used.add(id);
        plan.push({ mark: id, intro, rng: rng.int(1, 1e9) });
        continue;
      }
      let picks;
      let walk;
      if (k === FINAL) {
        // Sista världen: ett rum från var och en av de andra 24, i samma ordning som man gick dem. Krafterna byts i varje dörr.
        walk = WORLDS.slice(0, FINAL).map((_, i) => i).slice((h - 1) * 5, h * 5);
        const big = new Set(rng.shuffle(walk).slice(0, 2));
        picks = walk.map((i, n) => (i >= 20 || big.has(i) ? DUET_OF[i] : PASS[PAIRS[i][(n + flip + h) % 2]]));
      }
      else if (h === 3 && duetIn(k, h)) picks = rng.shuffle([DUET_OF[k], PASS[both[flip]]]);
      else if (h === 5 && duetIn(k, h)) picks = rng.shuffle([[DUET_OF[k]], task(both[1 - flip])]).flat();
      else if (h === 1 || (h === 2 && marks[1])) picks = [...rng.shuffle(both.map((a) => PASS[a])), common(all, k)]; // lär ut båda krafterna
      else if (h === 4) picks = rng.shuffle([`relay-${nova}-${ask}`, common(all, k)]); // var sin bana, sida vid sida
      else { const a = both[(h + flip) % 2], b = both[(h + flip + 1) % 2]; picks = rng.shuffle([task(a), [PASS[b]]]).flat(); }
      // Längre in på resan blir salarna längre: ett rum till på samma tre hjärtan, först i två av salarna och sedan i alla
      if (!walk && picks.length < 4 && (k >= 16 || (k >= 8 && (h === 3 || h === 5)))) picks.splice(rng.int(0, picks.length), 0, common(all, k));
      // Ingen väktare precis före skuggornas näste: den som flyr bakåt ska inte springa rakt in i den
      const s = picks.indexOf('sentinel');
      if (s >= 0 && picks[s + 1] === 'nest') { picks[s] = 'nest'; picks[s + 1] = 'sentinel'; }
      plan.push({ picks, walk, name: walk ? c.halls[h - 1] : names.pop(), intro, rng: rng.int(1, 1e9) });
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

// Ledtråden för ett rum. Stafetten förklarar också de två krafterna.
const hintFor = (q) => (q.startsWith('relay-') ? [HINTS.relay, ...usesOf(q).map((a) => `${ABILITIES[a].name}: ${ABILITIES[a].desc}`)].join('\n') : HINTS[q]);

const spawns = (a, b) => [{ type: 'spawn', role: 'nova', x: a[0], y: a[1] }, { type: 'spawn', role: 'ask', x: b[0], y: b[1] }];
const SOLID = ['block', 'crate', 'lever', 'terminal', 'emitter', 'mirror', 'receiver', 'crystal', 'dial', 'lamp', 'golem', 'bell', 'brittle', 'brazier', 'pillar'];

// Ansiktena The Unlit kan ta på sig: de bossar vars sal fungerar med ett enda lager, ett från varje del av resan
export const FACES = [['magpie', 'toad', 'bull', 'duke'], ['rime', 'worm', 'yeti', 'angler'], ['judge', 'fencer'], ['sundered', 'mimic', 'cantor', 'candle'], ['train', 'kiln', 'smith']];
// Finalen: fem gamla fiender efter varandra, med deras salar och krafter, och sedan mörkret självt
function finale(seed) {
  const rng = rngOf(seed), acts = FACES.map((f) => faceHall(rng.pick(f), rng.int(1, 1e9))), last = lair('unlit', rng.int(1, 1e9));
  return { ...acts[0], id: last.id, name: last.name, theme: last.theme, abilities: last.abilities, intro: last.intro, outro: last.outro, hint: last.hint, acts: [...acts, last], solution: last.solution };
}
export function faceHall(kind, seed) {
  const L = lair(kind, seed, 1); // sista världen: i sin svåraste form
  return { ...L, intro: [], outro: [], entities: L.entities.map((e) => (e.type === 'boss' ? { ...e, phases: [e.phases[e.phases.length - 1]] } : e)) };
}
export const bossHall = (kind, seed) => (kind === 'unlit' ? finale(seed) : lair(kind, seed));

// Bossarna blir svårare värld för värld: först få lager, långa varningar och gott om tid, till sist tvärtom.
// t = hur långt in på resan, 0 i första världen och 1 i den sista
const mix = (a, b, t) => a + (b - a) * t;
const CURVE = { every: [1.5, 0.65], dash: [1.5, 0.7], open: [1.45, 0.75], bite: [1.3, 0.8], air: [1.25, 0.85], speed: [0.72, 1.3], turn: [0.75, 1.2] };
// Vissa bossar är av naturen svårare eller lättare än sin plats på resan. Uppmätt med tools/curve.mjs.
// Små steg: ingen boss får bli lättare än de som stod två världar tidigare.
const LEAN = { rime: -0.25, maestro: -0.15, unlit: -0.5, drake: -0.1, duke: 0.1, yeti: 0.3, train: 0.2, judge: 0.15, rose: -0.05, cantor: 0.15, mimic: 0.15 };
const LAYERS = [2, 2, 2, 3, 3, 3, 3, 3, 4, 4, 4, 4, 4, 4, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5, 5];
const FIXED = new Set(['thorn', 'clock', 'jack', 'kiln', 'candle', 'mimic', 'unlit']); // här bestämmer salen hur många lager det är
export function grade(kind, phases, t) {
  const N = phases.length, n = FIXED.has(kind) ? N : LAYERS[Math.round(t * 23)];
  const list = Array.from({ length: n }, (_, i) => phases[i] || { ...phases[N - 1 - ((i - N + 1) % 2)], ...pick(phases[N - 1], 1 + (i - N + 1) * 0.05) });
  return list.map((p) => { const o = { ...p }; for (const [k, [a, b]] of Object.entries(CURVE)) if (o[k]) o[k] = +(o[k] * mix(a, b, t + (LEAN[kind] || 0))).toFixed(3); return o; });
}
// Ett extra lager är lite snabbare än det förra, med uppgiften från ett tidigare
const FASTER = new Set(['speed', 'turn']);
const pick = (p, f) => Object.fromEntries(Object.entries(p).filter(([k]) => CURVE[k]).map(([k, v]) => [k, FASTER.has(k) ? v * f : v / f]));

function lair(kind, seed, at) {
  const rng = rngOf(seed), r = (ARENAS[kind] || FOES[kind].arena)({ rng }), t = at ?? Math.min(1, BOSS_KINDS.indexOf(kind) / 23);
  for (const e of r.ents) if (e.type === 'boss' && e.phases) e.phases = grade(kind, e.phases, t);
  const sh = fold(r.g, [], { flipX: rng() < 0.5, flipY: rng() < 0.5, transpose: rng() < 0.5 && r.g[0].length <= 22 });
  const i = BOSS_KINDS.indexOf(kind), c = WORLDS[i];
  return {
    id: `boss-${kind}-${seed}`, name: c.bossName, theme: c.theme, tiles: sh.g.map((x) => x.join('')), abilities: kind === 'unlit' ? { nova: ['lantern', 'freeze', 'link'], ask: ['bridge'] } : c.powers, hint: BOSS_HINTS[kind], intro: c.bossIntro, outro: c.bossOutro,
    entities: [...spawns(...r.spawn.map((p) => sh.pt(...p))), ...r.ents.map(sh.ent)], solution: foldSolution(r.solution, sh, r.spawn),
  };
}

// En handbyggd sal, spegelvänd på ett eget sätt för varje resa
function markHall(raw, p, c, stage) {
  const L = normalizeLevel(raw), own = powersAt(stage), rng = rngOf(p.rng), sh = fold(L.tiles.map((r) => [...r]), [], { flipX: rng() < 0.5, flipY: rng() < 0.5 });
  return { ...L, chapter: null, id: `${L.id}-${stage}`, abilities: { nova: L.abilities.nova.filter((a) => own.nova.includes(a)), ask: L.abilities.ask.filter((a) => own.ask.includes(a)) }, width: 0, height: 0, theme: c.theme, tiles: sh.g.map((r) => r.join('')), entities: L.entities.map(sh.ent), intro: p.intro, outro: [], shape: sh };
}

function builtHall(seed, stage, p, c, info) {
  const rng = rngOf(p.rng);
  let n = 0;
  const ch = () => 'abcdefghijklmnopqrstuvwxy'[n++ % 25];
  ch.back = (k) => { n -= k; };
  const r = roomFloor(1 + info.world + Math.floor(info.h / 2), rng, ch, p.picks, 9, p.walk ? 99 : 44);
  const sh = windingPath(r, rng), mid = (r.g.length - 1) / 2;
  const path = new Set(r.g[0].map((_, x) => String(sh.pt(x, mid)))), ents = r.ents.map(sh.ent), spawn = r.spawn.map((q) => sh.pt(...q));
  // Ett minnesfragment vid sidan av vägen
  const taken = new Set([...ents.map((e) => e.x + ',' + e.y), ...spawn.map(String)]), solid = new Set(ents.filter((e) => SOLID.includes(e.type)).map((e) => e.x + ',' + e.y));
  const spots = [...flood(sh.g, ...spawn[0], solid)].map((k) => k.split(',').map(Number)).filter(([x, y]) => sh.g[y][x] === '.' && !path.has(x + ',' + y) && !taken.has(x + ',' + y));
  if (spots.length) { const [x, y] = rng.pick(spots); ents.push({ type: 'shard', x, y }); }
  const zones = p.walk && zonesOf(r, sh, p.walk);
  const tips = p.picks.filter((q) => info.h < 3 || !(STEPS[q] || PASSAGES[q])); // de korta hindren förklaras bara när kraften är ny
  return {
    id: `hall-${seed}-${stage}`, name: p.name, theme: c.theme, tiles: sh.g.map((x) => x.join('')), entities: [...spawns(...spawn), ...ents], abilities: powersAt(stage),
    dark: !p.walk && info.world > 2 && c.powers.nova.includes('lantern') && !p.picks.some((q) => PUZZLES[q]), // de finurligaste rummen måste gå att se
    hint: tips.map(hintFor).filter(Boolean).join('\n'), intro: p.intro, outro: [], rooms: p.picks, ...(zones ? { zones } : {}), solution: foldSolution(r.solution, sh, r.spawn),
  };
}

// Vilket rum varje ruta hör till i den sista världen. Ett nytt rum börjar i dörren till det.
function zonesOf(r, sh, walk) {
  const h = sh.g.length, w = sh.g[0].length, rows = Array.from({ length: h }, () => Array(w).fill(null)), q = [];
  r.g.forEach((row, y) => row.forEach((_, x) => {
    const [a, b] = sh.pt(x, y);
    if (!rows[b] || a < 0 || a >= w) return;
    rows[b][a] = Math.min(walk.length - 1, r.doors.filter((d) => x >= d - 1).length);
    q.push([a, b]);
  }));
  for (const [x, y] of q) for (const [i, j] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) if (rows[y + j]?.[x + i] === null) { rows[y + j][x + i] = rows[y][x]; q.push([x + i, y + j]); }
  return { rows: rows.map((v) => v.map((c) => c || 0).join('')), worlds: walk, powers: walk.map((i) => WORLDS[i].powers), themes: walk.map((i) => WORLDS[i].theme), hints: r.picks.map((q) => hintFor(q) || '') };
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
  return { id: `beacon-${p.rng}`, name: EPILOGUE.name, theme: EPILOGUE.theme, hint: EPILOGUE.hint, intro: EPILOGUE.intro, outro: EPILOGUE.outro, tiles, entities: [...spawns([c - 1, c + 7], [c + 1, c + 7]), ...ents], abilities: SIX, solution };
}

// raw = banfilen från markFor(), när etappen är en handbyggd sal
export function makeStage(seed, stage, raw = null) {
  const p = planFor(seed)[stage], info = stageInfo(stage);
  if (!p) return null;
  if (p.end) return beacon(p);
  if (p.boss) return bossHall(p.boss, p.rng);
  if (p.mark) return raw && markHall(raw, p, WORLDS[info.world], stage);
  return builtHall(seed, stage, p, WORLDS[info.world], info);
}
