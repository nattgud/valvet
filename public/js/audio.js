// Små syntljud med Web Audio, så att spelet inte behöver några ljudfiler.
let ctx = null;
let muted = false;
let musicOn = true;
try { muted = localStorage.getItem('valvet.muted') === '1'; musicOn = localStorage.getItem('valvet.music') !== '0'; } catch {}
let master = null, sfxBus = null, musicBus = null, reverb = null;

// Syntetisk efterklang: brus som klingar av, så att det låter som ett stort stenvalv
function makeReverb(sec = 3.2) {
  const len = Math.floor(ctx.sampleRate * sec);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / len, 2.6);
  }
  const cv = ctx.createConvolver();
  cv.buffer = buf;
  return cv;
}

function setupGraph() {
  master = ctx.createGain();
  master.gain.value = muted ? 0 : 1;
  const comp = ctx.createDynamicsCompressor();
  comp.threshold.value = -14; comp.ratio.value = 3;
  master.connect(comp).connect(ctx.destination);
  reverb = makeReverb();
  const wet = ctx.createGain(); wet.gain.value = 0.55;
  reverb.connect(wet).connect(master);
  sfxBus = ctx.createGain(); sfxBus.gain.value = 1;
  sfxBus.connect(master);
  const sfxSend = ctx.createGain(); sfxSend.gain.value = 0.18;
  sfxBus.connect(sfxSend).connect(reverb);
  musicBus = ctx.createGain(); musicBus.gain.value = 0;
  musicBus.connect(master);
  const musSend = ctx.createGain(); musSend.gain.value = 0.9;
  musicBus.connect(musSend).connect(reverb);
}

export function unlockAudio() {
  if (!ctx) {
    try { ctx = new (window.AudioContext || window.webkitAudioContext)(); setupGraph(); } catch { ctx = null; return; }
  }
  if (ctx.state === 'suspended') ctx.resume();
  startMusic();
}
export const isMuted = () => muted;
export function setMuted(m) {
  muted = m;
  try { localStorage.setItem('valvet.muted', m ? '1' : '0'); } catch {}
  if (master) master.gain.setTargetAtTime(m ? 0 : 1, ctx.currentTime, 0.05);
}
export const isMusicOn = () => musicOn;
export function setMusicOn(on) {
  musicOn = on;
  try { localStorage.setItem('valvet.music', on ? '1' : '0'); } catch {}
  applyMusicLevel();
}

function tone(f0, f1, dur, type = 'sine', vol = 0.15, delay = 0) {
  if (!ctx || muted) return;
  const t = ctx.currentTime + delay;
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(f0, t);
  o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(sfxBus);
  o.start(t);
  o.stop(t + dur + 0.05);
}

function noise(dur, vol = 0.12, freq = 800) {
  if (!ctx || muted) return;
  const len = Math.floor(ctx.sampleRate * dur);
  const buf = ctx.createBuffer(1, len, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ctx.createBufferSource();
  src.buffer = buf;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass'; f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = vol;
  src.connect(f).connect(g).connect(sfxBus);
  src.start();
}

const SFX = {
  plateOn: () => tone(320, 480, 0.12, 'triangle', 0.12),
  plateOff: () => tone(400, 260, 0.1, 'triangle', 0.08),
  doorOpen: () => { noise(0.35, 0.1, 500); tone(110, 160, 0.35, 'sawtooth', 0.05); },
  doorClose: () => { noise(0.25, 0.12, 300); tone(160, 90, 0.25, 'sawtooth', 0.05); },
  lever: () => tone(600, 300, 0.08, 'square', 0.07),
  mirror: () => tone(900, 1300, 0.1, 'triangle', 0.08),
  push: () => noise(0.18, 0.15, 260),
  fill: () => { noise(0.5, 0.2, 200); tone(90, 50, 0.5, 'sine', 0.2); },
  lantern: () => tone(700, 1100, 0.18, 'sine', 0.1),
  freeze: () => { tone(1800, 600, 0.4, 'triangle', 0.08); tone(2400, 1200, 0.3, 'sine', 0.05, 0.05); },
  link: () => { tone(500, 1000, 0.12, 'square', 0.06); tone(1000, 1500, 0.12, 'square', 0.05, 0.1); },
  bridge: () => { for (let i = 0; i < 4; i++) tone(400 + i * 150, 500 + i * 150, 0.1, 'triangle', 0.08, i * 0.05); },
  bridgeEnd: () => tone(500, 200, 0.25, 'triangle', 0.06),
  magnet: () => tone(150, 300, 0.4, 'sawtooth', 0.06),
  charged: () => { tone(500, 500, 0.15, 'sine', 0.1); tone(750, 750, 0.25, 'sine', 0.1, 0.12); },
  die: () => { tone(400, 60, 0.5, 'sawtooth', 0.12); noise(0.3, 0.1, 900); },
  respawn: () => tone(300, 700, 0.3, 'sine', 0.08),
  shard: () => { [880, 1175, 1568].forEach((f, i) => tone(f, f, 0.18, 'sine', 0.09, i * 0.07)); },
  checkpoint: () => tone(440, 880, 0.3, 'triangle', 0.1),
  complete: () => { [523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.35, 'triangle', 0.1, i * 0.12)); },
  fail: () => tone(200, 150, 0.12, 'square', 0.05),
  ping: () => { tone(1200, 1200, 0.08, 'sine', 0.1); tone(1600, 1600, 0.1, 'sine', 0.08, 0.09); },
  crystal: () => { [660, 990, 1320].forEach((f, i) => tone(f, f, 0.5, 'sine', 0.07, i * 0.05)); },
  crystalOff: () => tone(700, 350, 0.25, 'sine', 0.05),
  wake: () => { tone(90, 70, 0.6, 'sawtooth', 0.06); tone(140, 100, 0.5, 'sine', 0.08, 0.05); },
  cut: () => { tone(1500, 300, 0.22, 'triangle', 0.1); noise(0.25, 0.1, 1800); },
  bossWake: () => { tone(70, 45, 1.3, 'sawtooth', 0.12); tone(105, 68, 1.2, 'square', 0.04, 0.1); noise(0.9, 0.12, 220); },
  bossAim: () => { tone(220, 520, 0.8, 'sawtooth', 0.06); },
  sever: () => { noise(0.5, 0.18, 700); [392, 587, 784].forEach((f, i) => tone(f, f, 0.45, 'triangle', 0.1, i * 0.08)); tone(160, 50, 0.8, 'sawtooth', 0.08); },
  bossDead: () => { noise(1.2, 0.2, 400); tone(200, 35, 1.6, 'sawtooth', 0.1); [392, 523, 659, 784, 1046].forEach((f, i) => tone(f, f, 0.8, 'triangle', 0.09, 0.4 + i * 0.13)); },
  lash: () => { noise(0.35, 0.22, 900); tone(180, 60, 0.3, 'sawtooth', 0.1); },
  well: () => { noise(0.6, 0.2, 260); tone(130, 60, 0.5, 'sine', 0.16); tone(392, 392, 0.6, 'triangle', 0.08, 0.15); },
  shatter: () => { noise(0.5, 0.2, 5000); [2093, 1760, 1397, 1175].forEach((f, i) => tone(f, f * 0.8, 0.3, 'triangle', 0.07, i * 0.04)); },
  clang: () => { tone(620, 600, 0.4, 'square', 0.04); tone(930, 915, 0.5, 'triangle', 0.07); },
  foeOpen: () => { [784, 1175].forEach((f, i) => tone(f, f, 0.3, 'triangle', 0.1, i * 0.09)); },
  bolt: () => tone(900, 350, 0.16, 'triangle', 0.06),
  chip: () => noise(0.08, 0.07, 2200),
  lock: () => { tone(700, 700, 0.08, 'square', 0.05); tone(700, 700, 0.1, 'square', 0.05, 0.13); },
  gulp: () => { tone(260, 70, 0.35, 'sine', 0.18); noise(0.12, 0.12, 300); },
  sear: () => noise(0.12, 0.07, 3500),
  home: () => tone(300, 500, 0.25, 'sine', 0.05),
  relic: () => { [523, 784, 1046, 1568].forEach((f, i) => tone(f, f, 0.5, 'sine', 0.09, i * 0.12)); },
  finale: () => { [392, 523, 659, 784, 1046, 1318, 1568].forEach((f, i) => tone(f, f, 1.4, 'triangle', 0.08, i * 0.18)); },
  dial: () => { tone(320, 260, 0.06, 'square', 0.05); tone(640, 640, 0.12, 'sine', 0.06, 0.04); },
  lamp: () => { tone(520, 780, 0.16, 'triangle', 0.09); tone(1040, 1040, 0.2, 'sine', 0.04, 0.05); },
  solved: () => { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, f, 0.4, 'sine', 0.08, i * 0.08)); },
  bell: () => { tone(880, 870, 1.2, 'sine', 0.1); tone(1318, 1310, 0.9, 'sine', 0.05); tone(440, 438, 1.4, 'triangle', 0.05); },
  golem: () => { noise(0.14, 0.09, 300); tone(90, 70, 0.14, 'triangle', 0.1); },
  crack: () => { noise(0.18, 0.11, 1400); tone(240, 110, 0.14, 'triangle', 0.07); },
  mend: () => tone(180, 420, 0.4, 'sine', 0.08),
  wrong: () => { tone(220, 170, 0.35, 'square', 0.05); tone(233, 180, 0.35, 'square', 0.04); },
  portal: () => { tone(300, 1400, 0.28, 'sine', 0.1); tone(1400, 500, 0.3, 'triangle', 0.05, 0.1); },
  veils: () => { tone(500, 900, 0.4, 'triangle', 0.07); tone(900, 500, 0.4, 'triangle', 0.06); },
  gate: () => { [392, 587, 880].forEach((f, i) => tone(f, f * 1.01, 0.5, 'sine', 0.08, i * 0.1)); },
  thud: () => { noise(0.12, 0.12, 260); tone(110, 60, 0.16, 'sine', 0.12); },
  chime0: () => tone(523, 523, 0.9, 'sine', 0.13),
  chime1: () => tone(659, 659, 0.9, 'sine', 0.13),
  chime2: () => tone(784, 784, 0.9, 'sine', 0.13),
  chime3: () => tone(988, 988, 0.9, 'sine', 0.13),
  toggleOn: () => { tone(500, 900, 0.16, 'triangle', 0.09); tone(1000, 1400, 0.14, 'sine', 0.04, 0.05); },
  toggleOff: () => tone(800, 420, 0.16, 'triangle', 0.07),
  swap: () => { tone(300, 1200, 0.2, 'sine', 0.1); tone(1200, 300, 0.2, 'triangle', 0.08); },
  echo: () => { [660, 660, 660].forEach((f, i) => tone(f, f * 1.02, 0.3, 'sine', 0.1 / (i + 1), i * 0.12)); },
  echoEnd: () => tone(660, 260, 0.35, 'sine', 0.05),
  phase: () => { tone(1400, 700, 0.35, 'sine', 0.08); tone(2100, 1050, 0.3, 'sine', 0.04, 0.05); },
  mask: () => { tone(392, 415, 0.2, 'triangle', 0.1); tone(587, 622, 0.25, 'triangle', 0.08, 0.1); },
  mark: () => { tone(784, 784, 0.12, 'sine', 0.1); tone(1175, 1175, 0.2, 'sine', 0.07, 0.09); },
  recall: () => { tone(1175, 392, 0.25, 'sine', 0.11); tone(392, 784, 0.2, 'triangle', 0.07, 0.15); },
  spark: () => { tone(2200, 500, 0.14, 'sawtooth', 0.05); noise(0.1, 0.08, 5000); },
  brazier: () => { noise(0.5, 0.16, 1100); tone(196, 392, 0.4, 'triangle', 0.09); },
  toss: () => { noise(0.25, 0.1, 1200); tone(220, 700, 0.3, 'sine', 0.1); },
  dash: () => { noise(0.28, 0.16, 2200); tone(500, 160, 0.22, 'triangle', 0.08); },
  reel: () => { for (let i = 0; i < 5; i++) tone(300 + i * 60, 330 + i * 60, 0.05, 'square', 0.04, i * 0.04); },
  smash: () => { noise(0.45, 0.26, 700); tone(140, 45, 0.4, 'sawtooth', 0.12); },
  stomp: () => { noise(0.4, 0.22, 180); tone(80, 40, 0.45, 'sine', 0.24); },
  lift: () => { noise(0.12, 0.1, 300); tone(120, 220, 0.18, 'triangle', 0.1); },
  ui: () => tone(660, 880, 0.06, 'triangle', 0.06),
};

export function sfx(name) {
  try { SFX[name]?.(); } catch {}
}

// ---------- Generativ stämningsmusik ----------
// Långsamma ackordmattor, en djup bas och glesa klockplock i pentatonisk skala.
// Allt skapas i stunden, så musiken låter lite olika varje gång.
const MOODS = {
  menu: { vol: 0.5, cut: 1400, chords: [[57, 60, 64, 67], [53, 57, 60, 64], [48, 52, 55, 59], [55, 59, 62, 66]], pluck: 0.55, tempo: 9 },
  play: { vol: 0.32, cut: 1100, chords: [[50, 57, 60, 65], [46, 53, 57, 62], [48, 55, 58, 64], [45, 52, 57, 60]], pluck: 0.4, tempo: 10 },
  dark: { vol: 0.34, cut: 700, chords: [[45, 52, 55, 60], [44, 51, 55, 58], [41, 48, 53, 56], [43, 50, 53, 58]], pluck: 0.25, tempo: 12 },
  boss: { vol: 0.46, cut: 900, chords: [[38, 45, 50, 53], [41, 48, 53, 56], [36, 43, 48, 51], [39, 46, 51, 55]], pluck: 0.75, tempo: 5 },
  win: { vol: 0.45, cut: 1800, chords: [[48, 55, 60, 64], [53, 57, 60, 65], [55, 59, 62, 67], [48, 55, 64, 72]], pluck: 0.8, tempo: 6 },
};
let mood = 'menu', moodSeed = 0, timer = null, nextChord = 0, chordIx = 0, nextPluck = 0;
const mtof = (m) => 440 * Math.pow(2, (m - 69) / 12);

// När mobilen bara är handkontroll spelar TV:n musiken, så mobilen tystar sin
let ducked = false;
export function setMusicDucked(d) { if (d !== ducked) { ducked = d; applyMusicLevel(); } }

function applyMusicLevel() {
  if (!musicBus) return;
  const v = musicOn && !ducked ? MOODS[mood].vol : 0;
  musicBus.gain.setTargetAtTime(v, ctx.currentTime, 1.2);
}

export function setMusicMood(m, seed = 0) {
  if (!MOODS[m]) return;
  const changed = m !== mood || seed !== moodSeed;
  mood = m; moodSeed = seed;
  if (changed && ctx) { chordIx = Math.abs(seed) % 4; nextChord = ctx.currentTime + 0.5; }
  applyMusicLevel();
}

function pad(midi, t, dur, cut) {
  const f = mtof(midi);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.05, t + dur * 0.35);
  g.gain.linearRampToValueAtTime(0.0001, t + dur * 1.15);
  const lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.Q.value = 0.7;
  lp.frequency.setValueAtTime(cut * 0.6, t);
  lp.frequency.linearRampToValueAtTime(cut, t + dur * 0.5);
  lp.frequency.linearRampToValueAtTime(cut * 0.5, t + dur * 1.1);
  lp.connect(g).connect(musicBus);
  for (const [type, det] of [['sawtooth', -7], ['sawtooth', 7], ['triangle', 0]]) {
    const o = ctx.createOscillator();
    o.type = type; o.frequency.value = f; o.detune.value = det + (Math.random() - 0.5) * 4;
    const og = ctx.createGain(); og.gain.value = type === 'triangle' ? 0.9 : 0.35;
    o.connect(og).connect(lp);
    o.start(t); o.stop(t + dur * 1.2);
  }
}

function bass(midi, t, dur) {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = 'sine'; o.frequency.value = mtof(midi - 12);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.linearRampToValueAtTime(0.11, t + 1.5);
  g.gain.linearRampToValueAtTime(0.0001, t + dur);
  o.connect(g).connect(musicBus);
  o.start(t); o.stop(t + dur + 0.1);
}

function bell(midi, t, vol = 0.05) {
  const f = mtof(midi);
  const g = ctx.createGain();
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.0001, t + 2.8);
  g.connect(musicBus);
  for (const [mul, v] of [[1, 1], [2.01, 0.3], [3.98, 0.12]]) {
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.type = 'sine'; o.frequency.value = f * mul; og.gain.value = v;
    o.connect(og).connect(g);
    o.start(t); o.stop(t + 3);
  }
}

function tick() {
  if (!ctx || ctx.state !== 'running') return;
  const now = ctx.currentTime, M = MOODS[mood];
  if (nextChord < now) nextChord = now + 0.1;
  while (nextChord < now + 1.5) {
    const ch = M.chords[chordIx % M.chords.length];
    const dur = M.tempo;
    ch.forEach((n) => pad(n, nextChord, dur, M.cut));
    bass(ch[0], nextChord, dur);
    chordIx++;
    nextChord += dur;
    if (nextPluck < nextChord - dur) nextPluck = nextChord - dur + 1;
  }
  while (nextPluck < now + 1.5) {
    if (Math.random() < M.pluck) {
      const ch = M.chords[(chordIx + M.chords.length - 1) % M.chords.length];
      const scale = [0, 2, 3, 7, 10, 12, 14, 15];
      const n = ch[0] + 12 + scale[Math.floor(Math.random() * scale.length)];
      bell(n, nextPluck, 0.035 + Math.random() * 0.03);
      if (Math.random() < 0.25) bell(n + 7, nextPluck + 0.22, 0.025);
    }
    nextPluck += [0.9, 1.35, 1.8, 2.7][Math.floor(Math.random() * 4)];
  }
}

function startMusic() {
  if (!ctx || timer) return;
  nextChord = ctx.currentTime + 0.3;
  nextPluck = ctx.currentTime + 2;
  timer = setInterval(tick, 300);
  tick();
  applyMusicLevel();
}
