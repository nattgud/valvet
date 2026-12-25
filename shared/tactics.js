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
