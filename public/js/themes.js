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
  orchard: { // äppelgård i dubbla rader
    bg: '#120f06', wall: [32, 32, 25], floor: [82, 26, 17], joint: 'hsl(70,30%,9%)', floorStyle: 'grass', wallStyle: 'hedge', pitStyle: 'mist',
    edge: '255,235,170', pit: ['#120f05', '#050401'], torch: ['#ffb03a', '#fff3c0'], mote: '255,190,170', drift: 0.12,
  },
  lily: { // näckrosdammar i skymning
    bg: '#050d16', wall: [190, 28, 25], floor: [176, 18, 17], joint: 'hsl(190,32%,8%)', floorStyle: 'hex', wallStyle: 'vine', pitStyle: 'water',
    edge: '170,235,240', pit: ['#062634', '#031520'], torch: ['#c8ff5a', '#fbffd8'], mote: '215,255,120', drift: -0.08,
  },
  glasshouse: { // växthus: vitt järn och gröna rutor
    bg: '#07130f', wall: [150, 13, 41], floor: [60, 11, 20], joint: 'hsl(150,18%,10%)', floorStyle: 'herring', wallStyle: 'window', pitStyle: 'mist', glass: [140, 165, 95],
    edge: '235,255,240', pit: ['#04160f', '#010805'], torch: ['#ffe07a', '#ffffe6'], mote: '225,255,215', drift: -0.02,
  },
  hedge: { // labyrint av mörka häckar och ljust grus
    bg: '#040c07', wall: [132, 34, 20], floor: [38, 15, 21], joint: 'hsl(36,18%,12%)', floorStyle: 'snow', wallStyle: 'hedge', pitStyle: 'stars',
    edge: '190,235,175', pit: ['#030b08', '#010302'], torch: ['#ff9ad0', '#fff0fa'], mote: '255,180,220', drift: 0.03,
  },
  ledger: { // ekpaneler och röda mattor
    bg: '#0d0908', wall: [22, 34, 24], floor: [352, 26, 18], joint: 'hsl(350,35%,8%)', floorStyle: 'carpet', wallStyle: 'shelf', pitStyle: 'mist',
    edge: '255,215,175', pit: ['#120808', '#050202'], torch: ['#ffa040', '#fff0c8'], mote: '245,220,180', drift: 0.05,
  },
  crystal: { // slipade kristallsalar
    bg: '#0b0a1a', wall: [255, 32, 42], floor: [236, 24, 22], joint: 'hsl(250,36%,12%)', floorStyle: 'hex', wallStyle: 'icicle', pitStyle: 'stars',
    edge: '235,225,255', pit: ['#0d0828', '#040212'], torch: ['#d08aff', '#fbf0ff'], mote: '230,215,255', drift: -0.12,
  },
  blizzard: { // snö som blåst in över stengolvet
    bg: '#0c1218', wall: [212, 15, 37], floor: [214, 15, 26], joint: 'hsl(214,18%,15%)', floorStyle: 'snow', wallStyle: 'block', pitStyle: 'mist',
    edge: '245,250,255', pit: ['#0b1826', '#04090f'], torch: ['#ffb866', '#fff5dd'], mote: '255,255,255', drift: 0.9,
  },
  ink: { // svart trä, spillt bläck och levande ljus
    bg: '#06070c', wall: [226, 24, 18], floor: [222, 17, 14], joint: 'hsl(225,30%,6%)', floorStyle: 'plank', wallStyle: 'niche', pitStyle: 'water',
    edge: '200,205,255', pit: ['#05071c', '#02030c'], torch: ['#ffc45a', '#fff8d8'], mote: '255,220,150', drift: -0.06,
  },
  brass: { // teater: sammet och mässing
    bg: '#120706', wall: [2, 40, 23], floor: [30, 28, 20], joint: 'hsl(24,35%,9%)', floorStyle: 'herring', wallStyle: 'column', pitStyle: 'gears',
    edge: '255,215,130', pit: ['#170a06', '#060202'], torch: ['#ffc24a', '#fff8d0'], mote: '255,225,160', drift: 0.02,
  },
  spring: { // koppar som ärgat grönt
    bg: '#06100f', wall: [164, 22, 28], floor: [20, 20, 19], joint: 'hsl(166,26%,9%)', floorStyle: 'plate', wallStyle: 'pipe', pitStyle: 'gears',
    edge: '185,240,215', pit: ['#05120f', '#010504'], torch: ['#6affc8', '#effff9'], mote: '190,240,215', drift: -0.5,
  },
  pendulum: { // vita urtavlor och svarta visare
    bg: '#0d0d11', wall: [44, 13, 44], floor: [230, 8, 20], joint: 'hsl(230,12%,9%)', floorStyle: 'check', wallStyle: 'gear', pitStyle: 'gears',
    edge: '255,245,215', pit: ['#0c0c12', '#030305'], torch: ['#fff09a', '#ffffff'], mote: '245,240,220', drift: 0,
  },
  foundry: { // blåsvart stål och gjutjärn
    bg: '#090c10', wall: [210, 18, 24], floor: [212, 11, 17], joint: 'hsl(18,50%,11%)', floorStyle: 'grate', wallStyle: 'pipe', pitStyle: 'lava',
    edge: '205,225,245', pit: ['#4a1a04', '#1c0801'], torch: ['#ff8a2a', '#fff0b0'], mote: '255,190,110', drift: -0.6,
  },
  rosewindow: { // rosenfönster i rosa och blått
    bg: '#120812', wall: [322, 20, 35], floor: [300, 13, 20], joint: 'hsl(315,28%,9%)', floorStyle: 'mosaic', wallStyle: 'window', pitStyle: 'stars', glass: [335, 215, 280, 20],
    edge: '255,215,240', pit: ['#170718', '#06020a'], torch: ['#ff8ac0', '#fff0f8'], mote: '255,190,225', drift: -0.04,
  },
  crypt: { // ben, jord och kalla valv
    bg: '#0a0a07', wall: [52, 13, 29], floor: [46, 11, 16], joint: 'hsl(48,20%,7%)', floorStyle: 'slab', wallStyle: 'niche', pitStyle: 'mist',
    edge: '230,225,190', pit: ['#0c0c07', '#030302'], torch: ['#9aff9a', '#f0ffe8'], mote: '200,215,170', drift: 0.02,
  },
  choir: { // blå natt och silverne pelare
    bg: '#060a18', wall: [222, 32, 36], floor: [218, 24, 19], joint: 'hsl(220,36%,9%)', floorStyle: 'carpet', wallStyle: 'column', pitStyle: 'stars',
    edge: '205,225,255', pit: ['#060c24', '#02040e'], torch: ['#8ab8ff', '#f0f6ff'], mote: '195,215,255', drift: -0.1,
  },
  candle: { // vaxgult kapell
    bg: '#120d06', wall: [38, 26, 38], floor: [32, 18, 20], joint: 'hsl(32,26%,9%)', floorStyle: 'hex', wallStyle: 'niche', pitStyle: 'mist',
    edge: '255,235,190', pit: ['#140d05', '#050301'], torch: ['#ffb84a', '#fff9dc'], mote: '255,215,140', drift: -0.2,
  },
  ash: { // grå aska över allt
    bg: '#0c0b0b', wall: [18, 5, 28], floor: [20, 5, 19], joint: 'hsl(18,8%,9%)', floorStyle: 'snow', wallStyle: 'basalt', pitStyle: 'mist',
    edge: '235,225,220', pit: ['#120e0d', '#040303'], torch: ['#ff7a3a', '#ffe8d0'], mote: '225,215,210', drift: 0.3,
  },
  slag: { // svart glas och rostiga rör över en flod av eld
    bg: '#0e0706', wall: [16, 34, 23], floor: [330, 9, 16], joint: 'hsl(12,50%,9%)', floorStyle: 'hex', wallStyle: 'pipe', pitStyle: 'lava',
    edge: '255,185,150', pit: ['#6a1a04', '#2c0802'], torch: ['#ff4a2a', '#ffd8a0'], mote: '255,120,70', drift: -0.5,
  },
  whiteheat: { // blekt av hetta
    bg: '#17100a', wall: [36, 26, 50], floor: [34, 17, 24], joint: 'hsl(26,45%,13%)', floorStyle: 'plate', wallStyle: 'block', pitStyle: 'lava',
    edge: '255,250,225', pit: ['#8a3a08', '#3a1202'], torch: ['#fff0a0', '#ffffff'], mote: '255,240,190', drift: -0.9,
  },
  cinder: { // de sista glöden, mörkrött och guld
    bg: '#0d0508', wall: [346, 28, 25], floor: [350, 14, 16], joint: 'hsl(20,60%,10%)', floorStyle: 'mosaic', wallStyle: 'gear', pitStyle: 'lava',
    edge: '255,205,150', pit: ['#4a0c10', '#1c0306'], torch: ['#ffcf4a', '#fffbe0'], mote: '255,170,90', drift: -0.4,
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
