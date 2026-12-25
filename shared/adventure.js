// Äventyret: fem världar med 25 salar och en boss var, och till sist Fyren. 131 etapper med ett slut.
// Varje värld har fem kapitel om fem salar, och varje kapitel har sina egna två krafter: en för Nova och en för Ask.
// Ett frö bestämmer hela resan: vilka salar man möter och hur de ser ut.
// Samma frö och etapp ger alltid samma bana, så servern och båda spelarna bygger likadant.
import { rngOf, roomFloor, windingPath, usesOf } from './rooms.js';
import { PUZZLES, flood } from './puzzles.js';
import { STEPS } from './gifts.js';
import { PASSAGES } from './trials.js';
import { ARENAS } from './arenas.js';
import { fold, foldSolution } from './shape.js';
import { normalizeLevel, ABILITIES } from './sim.js';
import { WORLDS, CHAPTERS, BANTER, EPILOGUE, HINTS, BOSS_HINTS } from './story.js';

export { WORLDS, CHAPTERS };
export const HALLS = 25; // salar före varje boss
export const PARTS = 5; // salar i varje kapitel
export const PER = HALLS + 1;
export const LAST = WORLDS.length * PER; // etappen uppe vid Fyren
export const STAGES = LAST + 1;
export const BOSS_KINDS = WORLDS.map((c) => c.boss);

// Var i äventyret är vi? n = salens nummer i världen 1–25 (26 = bossen), h = salens nummer i kapitlet 1–5
export function stageInfo(stage) {
  if (stage >= LAST) return { world: WORLDS.length, chapter: CHAPTERS.length, n: 0, h: 0, end: true, boss: false, label: 'The Beacon' };
  const world = Math.floor(stage / PER), n = (stage % PER) + 1, boss = n === PER, chapter = world * PARTS + Math.min(PARTS - 1, Math.floor((n - 1) / PARTS)), h = boss ? 0 : ((n - 1) % PARTS) + 1;
  return { world, chapter, n, h, boss, end: false, label: boss ? `World ${world + 1} · ${WORLDS[world].bossName}` : `Chapter ${chapter + 1} · Hall ${n} of ${HALLS}` };
}
export const stageOf = (chapter, h = 1) => Math.floor(chapter / PARTS) * PER + (chapter % PARTS) * PARTS + h - 1;

// Krafterna man har i en etapp. Valvet lånar ut dem: när ett kapitel är slut byts de mot två nya.
export function powersAt(stage) {
  const i = stageInfo(stage);
  return i.end ? WORLDS[WORLDS.length - 1].bossPowers : i.boss ? WORLDS[i.world].bossPowers : CHAPTERS[i.chapter].powers;
}

// En sparad resa från tiden då äventyret hade fem kapitel med tio salar (56 etapper) flyttas till samma plats i det nya
export function migrateRun(r) {
  if (!r || r.v === 2) return r;
  const old = r.stage | 0, k = Math.floor(old / 11), n = old % 11;
  const stage = old >= 56 ? STAGES : old >= 55 ? LAST : k * PER + (n === 10 ? HALLS : Math.floor(n / 2) * PARTS); // alltid till ett kapitels början
  return { ...r, v: 2, stage };
}

// Handbyggda salar: kapitel -> { sal i kapitlet: valbara banor }
const LANDMARKS = {
  0: { 1: ['01-awakening', 'the-thread'], 5: ['02-corridor-of-darkness', 'red-line'] },
  5: { 5: ['09-stopwatch', 'held-breath'] },
  18: { 5: ['10-the-archivist', '14-magnet-causeway'] },
  20: { 5: ['11-clockwork-mirrors'] },
  24: { 1: ['07-lantern-bearer', '21-tethered'], 2: ['15-lights-out', '03-hall-of-mirrors'], 3: ['16-the-mainspring', '22-the-bound-heart'], 5: ['28-the-twin-engines', '04-the-heart'] },
};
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
const SPOILS = { phase: ['lanes', 'portals'], swap: ['veils', 'lanes', 'portals'], mask: ['veils', 'lamps', 'melody'], dash: ['spikes', 'breath', 'mist'], toss: ['spikes', 'breath', 'mist', 'lanes'], reel: ['lanes', 'veils'], recall: ['breath'], bridge: ['breath', 'mist'] };

const plans = new Map();
// Hela resans plan: en post per etapp. Räknas ut en gång per frö.
export function planFor(seed) {
  if (plans.has(seed)) return plans.get(seed);
  const rng = rngOf(Math.imul((seed >>> 0) + 11, 2246822519)), plan = [], used = new Set(), decks = {};
  const talk = WORLDS.map((_, w) => rng.shuffle(BANTER.filter(([q]) => q === w)));
  let deck = [], last = [];
  // Mekanismerna delas ut som en kortlek, och de sju senaste kommer aldrig tillbaka direkt
  const common = (powers) => {
    const can = (r) => !last.includes(r) && !powers.some((a) => (SPOILS[a] || []).includes(r));
    let i = deck.findIndex(can);
    if (i < 0) { deck = [...deck, ...rng.shuffle(COMMON)]; i = deck.findIndex(can); }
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
  CHAPTERS.forEach((c, k) => {
    const marks = LANDMARKS[k] || {}, names = rng.shuffle(c.halls), nova = c.powers.nova[0], ask = c.powers.ask[0], both = [nova, ask], all = both.concat(c.powers.nova, c.powers.ask);
    const flip = rng.int(0, 1), done = new Set();
    // Ett pusselrum för kraften som inte redan varit med i kapitlet, annars dess hinder och en mekanism
    const task = (a) => { const r = trial(a); if (done.has(r)) return [PASS[a], common(all)]; done.add(r); return [r]; };
    for (let h = 1; h <= PARTS; h++) {
      const quiet = [...plan].reverse().findIndex((p) => p.intro?.length);
      const intro = c.beats[h] || (quiet !== 0 && rng() < 0.6 && talk[c.world].length ? talk[c.world].pop()[1] : []);
      if (marks[h]) {
        const id = rng.pick(marks[h].filter((i) => !used.has(i)));
        used.add(id);
        plan.push({ mark: id, intro, rng: rng.int(1, 1e9) });
        continue;
      }
      let picks;
      if (k === CHAPTERS.length - 1) picks = rng.shuffle(['weights', 'magnets', 'gaps']);
      else if (h === 1 || (h === 2 && marks[1])) picks = [...rng.shuffle(both.map((a) => PASS[a])), common(all)]; // lär ut båda krafterna
      else if (h === 4) picks = rng.shuffle([`relay-${nova}-${ask}`, common(all)]); // var sin bana, sida vid sida
      else if (h === 5) picks = rng.shuffle([task(nova), task(ask)]).flat(); // kapitlets prov
      else { const a = both[(h + flip) % 2], b = both[(h + flip + 1) % 2]; picks = rng.shuffle([task(a), [PASS[b]]]).flat(); }
      // Ingen väktare precis före skuggornas näste: den som flyr bakåt ska inte springa rakt in i den
      const s = picks.indexOf('sentinel');
      if (s >= 0 && picks[s + 1] === 'nest') { picks[s] = 'nest'; picks[s + 1] = 'sentinel'; }
      plan.push({ picks, name: names.pop(), intro, rng: rng.int(1, 1e9) });
    }
    if (k % PARTS === PARTS - 1) plan.push({ boss: WORLDS[c.world].boss, rng: rng.int(1, 1e9) });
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
const ALL = WORLDS[WORLDS.length - 1].bossPowers;
const SOLID = ['block', 'crate', 'lever', 'terminal', 'emitter', 'mirror', 'receiver', 'crystal', 'dial', 'lamp', 'golem', 'bell', 'brittle', 'brazier', 'pillar'];

export function bossHall(kind, seed) {
  const rng = rngOf(seed), r = ARENAS[kind]({ rng });
  const sh = fold(r.g, [], { flipX: rng() < 0.5, flipY: rng() < 0.5, transpose: rng() < 0.5 && r.g[0].length <= 22 });
  const i = BOSS_KINDS.indexOf(kind), c = WORLDS[i];
  return {
    id: `boss-${kind}-${seed}`, name: c.bossName, theme: c.theme, tiles: sh.g.map((x) => x.join('')), abilities: c.bossPowers, hint: BOSS_HINTS[kind], intro: c.bossIntro, outro: c.bossOutro,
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
  const r = roomFloor(1 + info.chapter + Math.floor(info.h / 2), rng, ch, p.picks);
  const sh = windingPath(r, rng), mid = (r.g.length - 1) / 2;
  const path = new Set(r.g[0].map((_, x) => String(sh.pt(x, mid)))), ents = r.ents.map(sh.ent), spawn = r.spawn.map((q) => sh.pt(...q));
  // Ett minnesfragment vid sidan av vägen
  const taken = new Set([...ents.map((e) => e.x + ',' + e.y), ...spawn.map(String)]), solid = new Set(ents.filter((e) => SOLID.includes(e.type)).map((e) => e.x + ',' + e.y));
  const spots = [...flood(sh.g, ...spawn[0], solid)].map((k) => k.split(',').map(Number)).filter(([x, y]) => sh.g[y][x] === '.' && !path.has(x + ',' + y) && !taken.has(x + ',' + y));
  if (spots.length) { const [x, y] = rng.pick(spots); ents.push({ type: 'shard', x, y }); }
  const tips = p.picks.filter((q) => info.h < 3 || !(STEPS[q] || PASSAGES[q])); // de korta hindren förklaras bara när kraften är ny
  return {
    id: `hall-${seed}-${stage}`, name: p.name, theme: c.theme, tiles: sh.g.map((x) => x.join('')), entities: [...spawns(...spawn), ...ents], abilities: powersAt(stage),
    dark: info.chapter > 2 && c.powers.nova.includes('lantern') && !p.picks.some((q) => PUZZLES[q]), // de finurligaste rummen måste gå att se
    hint: tips.map(hintFor).filter(Boolean).join('\n'), intro: p.intro, outro: [], rooms: p.picks, solution: foldSolution(r.solution, sh, r.spawn),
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
