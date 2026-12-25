// Hjärtan, omstarter och hårt läge. Används av servern och av spelet med boten, så att reglerna är exakt desamma.
//
// En resas läge (ref) är { type, seed, stage, front, hard, hurt, out, lost }:
//   front  etappen dit resan har nått. En tidigare sal spelas om för sin guldprick och kan aldrig kosta något.
//   hurt   hjärtan som är borta i salen vid fronten. De följer med om man startar om eller lämnar salen.
//   out    hur många gånger hjärtana har tagit slut i salen vid fronten
//   lost   hårt läge: hur många gånger de har tagit slut i den här världen
import { stageInfo, PER } from './adventure.js';

export const HEARTS = 3, BOSS_HEARTS = 5, CHANCES = 3;

export function heartsFor(ref) {
  if (ref?.type !== 'quest') return 0; // egna banor har inga hjärtan
  const i = stageInfo(ref.stage);
  return i.end ? 0 : i.boss ? BOSS_HEARTS : HEARTS;
}
export const isLive = (ref) => ref.stage >= (ref.front ?? ref.stage);
export const worldStart = (stage) => Math.floor(stage / PER) * PER;

// Delar ut hjärtana när en sal börjar
export function begin(sim, ref) {
  const max = heartsFor(ref);
  sim.setHearts(max, isLive(ref) ? Math.min(ref.hurt || 0, max - 1) : 0);
}

// Efter varje steg: null om inget har hänt, annars resans nya läge.
// again = salen börjar om (anroparen kör sim.retry), back = hela världen börjar om
export function watch(sim, ref) {
  if (!sim.maxHearts || sim.complete) return null;
  const live = isLive(ref);
  if (sim.over) {
    if (!live) return { ref, again: true };
    const lost = (ref.lost || 0) + (ref.hard ? 1 : 0);
    if (ref.hard && lost >= CHANCES) {
      const stage = worldStart(ref.stage);
      return { ref: { ...ref, stage, front: stage, hurt: 0, out: 0, lost: 0 }, back: true };
    }
    return { ref: { ...ref, hurt: 0, out: (ref.out || 0) + 1, lost }, again: true };
  }
  const hurt = sim.maxHearts - sim.hearts;
  return !live || sim.outAt || hurt === (ref.hurt || 0) ? null : { ref: { ...ref, hurt } };
}

// Klarades salen utan att hjärtana tog slut?
export const isClean = (sim, ref) => sim.maxHearts > 0 && !(isLive(ref) ? ref.out : sim.fails);

// Nästa etapp efter en klarad sal
export function advance(ref) {
  const stage = ref.stage + 1;
  if (!isLive(ref)) return { ...ref, stage };
  return { ...ref, stage, front: stage, hurt: 0, out: 0, lost: stage % PER ? ref.lost || 0 : 0 };
}

// En guldlåga: alla fem salar och bossen är klarade utan att någon började om
export const cleanIn = (clean, world) => (clean || []).filter((s) => Math.floor(s / PER) === world).length;
export const isGold = (clean, world) => cleanIn(clean, world) >= PER;

export const BACK_LINE = { who: 'vault', text: 'Three times your light went out. The world has closed, and you stand at its first door again.' };
