// Letar efter saker som inte behövs: kan spelarna nå utgången utan att röra en enda sten, låda eller staty?
// Räknar snällt (Asks bro når över allt där den finns, alla spakar som går att nå slås på), så en träff är en genväg
// eller ett rum där stenen bara är prydnad. Kollar också att varje knapp styr något.
//   node tools/test-needed.mjs [antal per rum]
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { Sim } from '../shared/sim.js';
import { roomFloor, rngOf } from '../shared/rooms.js';
import { ALL_ROOMS, powersFor } from './pick-all.mjs';
import { GIFTS, STEPS } from '../shared/gifts.js';
import { DUETS } from '../shared/duets.js';
import { split, mine } from './split.mjs';
import { bossHall, faceHall, FACES, BOSS_KINDS } from '../shared/adventure.js';

await split(import.meta.url);
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const MOVES = new Set(['block', 'crate', 'golem']);
const SOLID = new Set(['lever', 'terminal', 'emitter', 'mirror', 'receiver', 'crystal', 'dial', 'lamp', 'bell', 'brittle', 'brazier']);

// Knappar vars kanal inget lyssnar på
function idle(sim) {
  const heard = new Set(sim.ents.flatMap((e) => [...(e.needs || []), ...(e.off || []), ...(e.shield || []), ...(e.phases || []).flatMap((p) => p.shield || [])]));
  return sim.ents.filter((e) => ['plate', 'lever', 'terminal', 'dial', 'lamp', 'chime', 'crystal', 'receiver', 'brazier'].includes(e.type) && !e.well && !(e.type === 'terminal' && e.chime) && e.out && !heard.has(e.out));
}

function shortcut(sim) {
  if (!sim.ents.some((e) => MOVES.has(e.type))) return false;
  const K = (x, y) => x + ',' + y, bridge = sim.has(sim.players[1], 'bridge'), on = new Set(), opened = new Set();
  const solid = new Set(sim.ents.filter((e) => MOVES.has(e.type) || SOLID.has(e.type)).map((e) => K(e.x, e.y)));
  // Fasta laserstrålar släpper inte förbi någon utan skydd
  const beam = new Set(sim.beams.flatMap((b) => b.cells.map(([x, y]) => K(x, y))));
  for (const e of sim.ents) if (e.type === 'emitter' && (e.needs || []).length) return false; // strålar som styrs räknas inte här
  for (let again = true; again;) {
    again = false;
    const seen = new Set(), q = sim.players.map((p) => [Math.floor(p.x), Math.floor(p.y)]);
    for (const c of q) seen.add(K(...c));
    for (const [x, y] of q) {
      const to = sim.ents.find((e) => e.type === 'portal' && e.x === x && e.y === y), twin = to && sim.twin(to);
      for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1], ...(twin ? [[twin.x, twin.y]] : [])]) {
        const k = K(nx, ny), t = sim.tile(nx, ny), d = sim.ents.find((e) => e.type === 'door' && e.x === nx && e.y === ny);
        if (seen.has(k) || t === undefined || t === '#' || t === 'G' || (t === '_' && !bridge) || solid.has(k) || beam.has(k) || (d && !opened.has(d))) continue;
        seen.add(k); q.push([nx, ny]);
      }
    }
    if ([...seen].some((k) => sim.tile(...k.split(',').map(Number)) === 'E')) return true;
    const near = (e) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => seen.has(K(e.x + a, e.y + b)));
    for (const e of sim.ents) if (e.out && !on.has(e.out) && e.type !== 'plate' && (e.type === 'terminal' || e.type === 'receiver' || near(e) || seen.has(K(e.x, e.y)))) { on.add(e.out); again = true; }
    const plates = sim.ents.filter((e) => e.type === 'plate' && !e.heavy && seen.has(K(e.x, e.y))).map((e) => e.out);
    for (const d of sim.ents) {
      if (d.type !== 'door' || opened.has(d)) continue;
      const left = new Set((d.needs || []).filter((n) => !on.has(n)));
      if (left.size && !d.latch && !d.invert && d.mode !== 'any') continue; // den som håller plattan kommer inte med
      const ok = d.invert || d.mode === 'any' || ([...left].every((n) => plates.includes(n)) && left.size <= 2);
      if (ok) { opened.add(d); again = true; }
    }
  }
  return false;
}

// Kan båda gå ut utan att använda en enda kraft? Då lär rummet inte ut något.
// Spelarna räknas var för sig (slöjor, lampor). Dörrar är snälla: en håller plattan medan den andra går.
function powerless(sim) {
  const K = (x, y) => x + ',' + y, on = new Set(), opened = new Set();
  const solid = new Set(sim.ents.filter((e) => MOVES.has(e.type) || SOLID.has(e.type) || (e.type === 'pillar' && e.up)).map((e) => K(e.x, e.y)));
  const beam = new Set(sim.beams.flatMap((b) => b.cells.map(([x, y]) => K(x, y))));
  let seen;
  for (let again = true; again;) {
    again = false;
    seen = sim.players.map((p) => {
      const q = [[Math.floor(p.x), Math.floor(p.y)]], s = new Set([K(...q[0])]);
      for (const [x, y] of q) for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
        const k = K(nx, ny), t = sim.tile(nx, ny), d = sim.ents.find((e) => e.type === 'door' && e.x === nx && e.y === ny), v = sim.ents.find((e) => e.type === 'veil' && e.x === nx && e.y === ny);
        if (s.has(k) || t === undefined || '#G_:'.includes(t) || solid.has(k) || beam.has(k) || (d && !opened.has(d)) || (v && v.now !== p.role)) continue;
        if (sim.ents.some((e) => e.type === 'spike' && !(e.period > 0) && e.x === nx && e.y === ny)) continue;
        s.add(k); q.push([nx, ny]);
      }
      return s;
    });
    const exit = (s) => [...s].some((k) => sim.tile(...k.split(',').map(Number)) === 'E');
    if (seen.every(exit)) return true;
    const hold = new Set(sim.ents.filter((e) => e.type === 'plate' && !e.heavy && seen.some((s) => s.has(K(e.x, e.y)))).map((e) => e.out));
    for (const e of sim.ents) {
      const near = (i) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => seen[i].has(K(e.x + a, e.y + b)));
      if (e.out && !on.has(e.out) && ['lever', 'lamp', 'dial'].includes(e.type) && [0, 1].some((i) => near(i) && (!e.role || e.role === sim.players[i].role))) { on.add(e.out); again = true; }
      if (e.type !== 'door' || opened.has(e)) continue;
      const left = new Set((e.needs || []).filter((n) => !on.has(n)));
      // En dörr som inte låses öppen släpper förbi en av dem medan den andra står på plattan, men aldrig båda
      if (left.size && !e.latch && !e.invert) continue;
      if (e.invert || ([...left].every((n) => hold.has(n)) && left.size <= 2)) { opened.add(e); again = true; }
    }
  }
  return false;
}

let bad = 0;
const tell = (what, sim) => {
  const lone = idle(sim), cut = shortcut(sim);
  if (lone.length) { bad++; console.log(`IDLE ${what}: ${lone.map((e) => `${e.type} ${e.out} at ${e.x},${e.y}`).join(' · ')}`); }
  if (cut) { bad++; console.log(`SHORTCUT ${what}: the way out opens without moving a single stone, crate or statue`); }
};
const count = +process.argv[2] || 10;
for (const [k, name] of ALL_ROOMS.entries()) for (let i = 0; i < count && mine(k); i++) {
  let n = 0;
  const ch = () => 'abcdefghijklmnopqrstuvwxy'[n++ % 25];
  ch.back = (k) => { n -= k; };
  const r = roomFloor(1 + i * 3, rngOf(i * 977 + 5), ch, [name]);
  const spawn = (role, [x, y]) => ({ type: 'spawn', role, x, y });
  const was = bad, sim = new Sim({ tiles: r.g.map((x) => x.join('')), entities: [spawn('nova', r.spawn[0]), spawn('ask', r.spawn[1]), ...r.ents], abilities: powersFor(name) });
  sim.update(1 / 60);
  tell(`${name} #${i}`, sim);
  if (name !== 'lifeline' && (GIFTS[name] || STEPS[name] || DUETS[name] || name.startsWith('relay-')) && powerless(sim)) { bad++; console.log(`POWERLESS ${name} #${i}\n${r.g.map((q) => q.join('')).join('\n')}`); }
  if (bad > was) break; // ett exempel per rum räcker
}
for (const f of fs.readdirSync(path.join(ROOT, 'shared/levels'))) {
  const L = JSON.parse(fs.readFileSync(path.join(ROOT, 'shared/levels', f), 'utf8'));
  if (!L.tiles || !mine(0)) continue;
  const sim = new Sim(L); sim.update(1 / 60);
  tell(L.id || f, sim);
}
const LAIRS = [...BOSS_KINDS.filter((k) => k !== 'unlit').map((k) => [k, bossHall(k, 7919)]), ...FACES.flat().map((k) => ['face ' + k, faceHall(k, 7919)]), ['unlit', bossHall('unlit', 7919).acts[5]]];
if (mine(0)) for (const [kind, L] of LAIRS) { const sim = new Sim(L); tell('boss ' + kind, { ...sim, ents: sim.ents.filter((e) => e.type !== 'block' && e.type !== 'crate') }); }
if (bad || mine(0)) console.log(bad ? `${bad} things have no purpose` : 'Everything in every hall has a purpose');
process.exit(bad ? 1 : 0);
