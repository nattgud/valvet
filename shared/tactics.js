// Småhjälp som botens bossplaner delar (duel.js och foes.js). Ingenting här får läsa in sim.js:
// foes.js läses in av sim.js, och då skulle de vänta på varandra.
export const D4 = [[1, 0], [-1, 0], [0, -1], [0, 1]];
export const STILL = [0, 0];
export const key = (x, y) => x + ',' + y;
export const cell = (p) => [Math.floor(p.x), Math.floor(p.y)];
export const ready = (bot, a) => (bot.p.cd[a] || 0) <= bot.sim.time && bot.sim.has(bot.p, a);

// Gå till den närmaste rutan som duger. Står boten redan rätt står den still.
export function to(bot, ok, bad, stay = true) {
  const here = cell(bot.p);
  if (stay && ok(...here) && !bad.has(key(...here))) return bot.center(here);
  const path = bot.search(ok, bad, 900);
  return path && path.length > 1 ? bot.steer(path[1]) : STILL;
}
// Som to(), men finns ingen ruta som duger just nu går boten mot bossens hem i stället för att bli stående i ett hörn
export function seek(bot, e, bad, ok, stay) {
  const v = to(bot, ok, bad, stay), here = cell(bot.p);
  if (v !== STILL || ok(...here)) return v;
  return to(bot, (x, y) => Math.hypot(x - e.x, y - e.y) < 4, bad);
}
