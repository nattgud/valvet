// Valvets miljöer. Varje miljö har egna material för golv, murar och avgrunder, så att
// hallarna inte ser likadana ut. Golven hålls mörka och dova så att objekt, kanaler och lasrar syns lika bra överallt.
//   wall/floor: [nyans, mättnad %, ljus %]
export const THEMES = {
  vault: {
    bg: '#0a0c18', wall: [238, 22, 31], floor: [232, 21, 18], joint: 'hsl(232,30%,9%)', floorStyle: 'slab', wallStyle: 'brick',
    edge: '190,200,255', pit: ['#05061a', '#020210'], pitStyle: 'stars', torch: ['#ff8a2a', '#ffe6a0'], mote: '200,210,255', drift: -0.1,
  },
  beacon: {
    bg: '#140c08', wall: [27, 30, 33], floor: [26, 24, 20], joint: 'hsl(24,30%,9%)', floorStyle: 'mosaic', wallStyle: 'block',
    edge: '255,220,170', pit: ['#170b06', '#060201'], pitStyle: 'stars', torch: ['#ff8a2a', '#fff0b0'], mote: '255,205,130', drift: -0.15,
  },
  archive: {
    bg: '#07110f', wall: [168, 24, 23], floor: [30, 34, 19], joint: 'hsl(26,40%,8%)', floorStyle: 'plank', wallStyle: 'shelf',
    edge: '180,235,215', pit: ['#04110f', '#010605'], pitStyle: 'mist', torch: ['#58e0b0', '#e6fff2'], mote: '235,225,180', drift: 0.04,
  },
  clockwork: {
    bg: '#100d07', wall: [40, 34, 30], floor: [205, 13, 21], joint: 'hsl(210,20%,8%)', floorStyle: 'plate', wallStyle: 'gear',
    edge: '255,225,150', pit: ['#140f07', '#050301'], pitStyle: 'gears', torch: ['#ffb02a', '#fff6c0'], mote: '255,230,170', drift: -0.35,
  },
  bound: {
    bg: '#0e0716', wall: [285, 20, 34], floor: [280, 14, 21], joint: 'hsl(285,30%,9%)', floorStyle: 'check', wallStyle: 'column',
    edge: '235,200,255', pit: ['#10051c', '#05010b'], pitStyle: 'stars', torch: ['#b36bff', '#f3deff'], mote: '220,170,255', drift: -0.05,
  },
  engine: {
    bg: '#120607', wall: [8, 18, 20], floor: [12, 9, 17], joint: 'hsl(14,60%,9%)', floorStyle: 'grate', wallStyle: 'basalt',
    edge: '255,170,130', pit: ['#5a1606', '#240602'], pitStyle: 'lava', torch: ['#ff5a1a', '#ffe08a'], mote: '255,140,70', drift: -0.7,
  },
  garden: {
    bg: '#06100a', wall: [112, 26, 24], floor: [104, 24, 17], joint: 'hsl(110,30%,9%)', floorStyle: 'grass', wallStyle: 'vine',
    edge: '200,245,170', pit: ['#03140f', '#010705'], pitStyle: 'mist', torch: ['#ffd24a', '#fffbd0'], mote: '200,255,150', drift: -0.03,
  },
  frost: {
    bg: '#07121c', wall: [200, 34, 47], floor: [204, 30, 25], joint: 'hsl(206,45%,14%)', floorStyle: 'ice', wallStyle: 'icicle',
    edge: '235,250,255', pit: ['#04172a', '#010811'], pitStyle: 'stars', torch: ['#4ac8ff', '#eafcff'], mote: '235,248,255', drift: 0.35,
  },
};

// Varje bana skiftar lite i ton även inom samma miljö
export function themeOf(level) {
  const base = THEMES[level?.theme] || THEMES.vault;
  let h = 7;
  for (const c of String(level?.name || '')) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const dh = (h % 17) - 8, dl = ((h >> 5) % 5) - 2;
  return { ...base, wall: [base.wall[0] + dh, base.wall[1], base.wall[2] + dl], floor: [base.floor[0] - dh, base.floor[1], base.floor[2] + dl * 0.6], seed: h % 997 };
}
