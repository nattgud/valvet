// Alla sorters rum, och alla krafter ett rum får använda
import { ROOMS, usesOf } from '../shared/rooms.js';
import { TRIALS, PASSAGES } from '../shared/trials.js';
import { PUZZLES } from '../shared/puzzles.js';
import { GIFTS, STEPS, PAIRS } from '../shared/gifts.js';
import { DUETS } from '../shared/duets.js';
import { ROLE_ABILITIES } from '../shared/sim.js';

export const RELAYS = PAIRS.filter(Boolean).map(([n, a]) => `relay-${n}-${a}`);
export const ALL_ROOMS = [...Object.keys({ ...TRIALS, ...PASSAGES, ...GIFTS, ...STEPS, ...DUETS, ...ROOMS, ...PUZZLES }), ...RELAYS];
// Bara krafterna som rummet är byggt för: då syns det om de räcker
export function powersFor(name) {
  const uses = usesOf(name);
  return Object.fromEntries(['nova', 'ask'].map((r) => [r, ROLE_ABILITIES[r].filter((a) => uses.includes(a))]));
}
