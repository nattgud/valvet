// Ritar Valvet på en canvas. All grafik görs med kod, inga bildfiler behövs.
import { LANTERN_R, PLAYER_R, ABILITIES } from '../shared/sim.js';
import { BOSSES } from '../shared/bosses.js';
import { drawAdventureBoss, drawWell } from './bossart.js';
import { drawVent, drawHeart, drawChime } from './foeart.js';
import { themeOf } from './themes.js';

// Äldre webbläsare (t.ex. på Chromecast) saknar roundRect. Utan den kraschar ritningen.
if (typeof CanvasRenderingContext2D !== 'undefined' && !CanvasRenderingContext2D.prototype.roundRect) {
  CanvasRenderingContext2D.prototype.roundRect = function (x, y, w, h, r) {
    r = Array.isArray(r) ? r[0] || 0 : +r || 0;
    r = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
    this.moveTo(x + r, y);
    this.arcTo(x + w, y, x + w, y + h, r);
    this.arcTo(x + w, y + h, x, y + h, r);
    this.arcTo(x, y + h, x, y, r);
    this.arcTo(x, y, x + w, y, r);
    this.closePath();
  };
}

export const COLORS = {
  bg: '#0a0c18', floor: '#2a2e48', wallTop: '#4a4f78', wallFace: '#2a2d4c', wallEdge: '#6c72a6',
  pit: '#03040a', nova: '#ffb547', novaDark: '#b8661f', ask: '#3fd6c6', askDark: '#17807a',
  beam: '#ff3b4e', ice: '#9fe8ff', gold: '#ffd36b', ghost: '#a594ff', bridge: '#7ef0ff',
};
// Mekanismernas färger. Aldrig bärnsten eller turkost: de betyder Nova och Ask. Varje färg har också en form,
// så att de går att skilja åt även för den som ser färger dåligt. Ordningen: h, a, b, c, d, e, f, g.
const CHANNEL = [['#7384ff', 'square'], ['#5aa2ff', 'circle'], ['#ff6fcf', 'square'], ['#b4f03c', 'triangle'], ['#ffffff', 'diamond'], ['#a970ff', 'diamond'], ['#ff4d55', 'triangle'], ['#ffb3c7', 'circle']];
const channel = (ch) => {
  let h = 0;
  for (const c of String(ch)) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  return CHANNEL[h % CHANNEL.length];
};
export const channelColor = (ch) => channel(ch)[0];
const hash = (x, y) => {
  let h = (Math.imul(x | 0, 374761393) + Math.imul(y | 0, 668265263)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h = Math.imul(h ^ (h >>> 16), 2246822507);
  h ^= h >>> 15;
  return (h >>> 8) / 16777216;
};
// Mjukt brus för stora, långsamma variationer i ljus och färg
const smoothNoise = (x, y) => {
  const xi = Math.floor(x), yi = Math.floor(y), fx = x - xi, fy = y - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = hash(xi, yi), b = hash(xi + 1, yi), c = hash(xi, yi + 1), d = hash(xi + 1, yi + 1);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
};
const hexRgb = (h) => `${parseInt(h.slice(1, 3), 16)},${parseInt(h.slice(3, 5), 16)},${parseInt(h.slice(5, 7), 16)}`;
// Var sin färg: det som bara gäller Nova är bärnstensgult, det som bara gäller Ask är turkost
const roleColor = (role) => (role === 'nova' ? COLORS.nova : role === 'ask' ? COLORS.ask : '#c9cdf0');
// Portalernas par har var sin färg och bokstav
const PAIR = { A: '#5ab0ff', B: '#ff7ad1', C: '#8df06a', D: '#ff4f6d', E: '#c38bff', F: '#ffe066', G: '#ff6b6b', H: '#6f7dff', J: '#b8e35a', K: '#ff9ac0', L: '#8fa8ff', M: '#f0f2ff' };
const pairColor = (p) => PAIR[p] || channelColor(p);
// De fyra tecknen på visare, väggar och sjungande stenar: sol, måne, stjärna och öga
function symbol(g, n, x, y, r, col) {
  g.fillStyle = g.strokeStyle = col; g.lineWidth = Math.max(1.2, r * 0.24); g.lineCap = g.lineJoin = 'round';
  g.beginPath();
  if (n === 0) {
    g.arc(x, y, r * 0.45, 0, Math.PI * 2); g.fill();
    g.beginPath();
    for (let i = 0; i < 8; i++) { const a = (i * Math.PI) / 4; g.moveTo(x + Math.cos(a) * r * 0.7, y + Math.sin(a) * r * 0.7); g.lineTo(x + Math.cos(a) * r, y + Math.sin(a) * r); }
    g.stroke();
  } else if (n === 1) {
    g.arc(x, y, r * 0.9, 0.7, Math.PI * 2 - 0.7); g.quadraticCurveTo(x - r * 0.35, y, x + r * 0.69, y + r * 0.58); g.fill();
  } else if (n === 2) {
    for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + (i * Math.PI) / 5, q = i % 2 ? r * 0.42 : r; g[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * q, y + Math.sin(a) * q); }
    g.closePath(); g.fill();
  } else {
    g.moveTo(x - r, y); g.quadraticCurveTo(x, y - r * 1.15, x + r, y); g.quadraticCurveTo(x, y + r * 1.15, x - r, y); g.closePath(); g.stroke();
    g.beginPath(); g.arc(x, y, r * 0.32, 0, Math.PI * 2); g.fill();
  }
  g.lineCap = 'butt'; g.lineJoin = 'miter';
}
// Ordningen visas som prickar, i två rader när de är fler än fyra
function dots(g, n, x, y, r, col) {
  g.fillStyle = col;
  const rows = n > 4 ? [Math.ceil(n / 2), Math.floor(n / 2)] : [n];
  rows.forEach((k, j) => { for (let i = 0; i < k; i++) { g.beginPath(); g.arc(x + (i - (k - 1) / 2) * r * 2.9, y + j * r * 2.7, r, 0, Math.PI * 2); g.fill(); } });
}
const FLAT = new Set(['plate', 'checkpoint', 'chime', 'crack', 'mist', 'spike', 'veil', 'portal', 'glyph']);
const EMOTE_TEXT ={ ok: '👍', wait: '✋', help: '❓', here: '📍', go: '➡️', love: '💛' };

export class Renderer {
  constructor(canvas) {
    this.c = canvas;
    this.ctx = canvas.getContext('2d');
    this.dark = document.createElement('canvas');
    this.staticC = document.createElement('canvas');
    this.staticKey = '';
    this.disp = new Map();
    this.fx = [];
    this.t = 0;
    this.zoomAll = false;
    this.cam = { x: 0, y: 0, init: false };
    this.ts = 40;
    this.theme = themeOf(null);
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }

  // Lätt läge för svaga enheter (TV-boxar): inga mjuka skuggor och ingen extra glöd.
  // shadowBlur är den överlägset dyraste operationen på svag grafik.
  setLite(on) {
    this.lite = on;
    if (on) Object.defineProperty(this.ctx, 'shadowBlur', { configurable: true, get: () => 0, set: () => {} });
    else delete this.ctx.shadowBlur;
  }

  // Förritade bilder (sprites). Det som ser likadant ut bildruta efter bildruta ritas en gång
  // till en egen canvas och stämplas sedan ut med drawImage, vilket är mycket billigare än att
  // rita om gradienter, kurvor och mjuka skuggor varje gång. Upplösningen avrundas i små steg
  // så att en kamera som zoomar inte tvingar fram nya bilder varje bildruta.
  spriteScale() {
    const px = this.ts * (this.layered ? Math.min(2, window.devicePixelRatio || 1) : this.dpr);
    return Math.pow(2, Math.ceil(Math.log2(Math.max(4, px)) * 8) / 8);
  }

  // w och h i tiles; paint(g, s) ritar med s = pixlar per tile och origo i bildens mitt
  sprite(key, w, h, paint) {
    const s = this.spriteScale();
    if (!this.sprites || this.spritesS !== s || this.sprites.size > 600) { this.sprites = new Map(); this.spritesS = s; }
    let c = this.sprites.get(key);
    if (!c) {
      c = document.createElement('canvas');
      c.width = Math.max(1, Math.ceil(w * s)); c.height = Math.max(1, Math.ceil(h * s));
      const g = c.getContext('2d');
      g.translate(c.width / 2, c.height / 2);
      paint(g, s);
      c.tw = w; c.th = h;
      this.sprites.set(key, c);
    }
    return c;
  }

  // Rita en förritad bild. (px, py) är vridpunkten i skärmkoordinater och bildens mitt ligger
  // (offx, offy) från den efter vridning och skalning; w och h är storleken i pixlar.
  // På TV:n blir bilden i stället ett eget element i full upplösning som grafikkortet flyttar.
  put(ctx, c, key, px, py, w, h, rot = 0, sx = 1, sy = 1, offx = 0, offy = 0, alpha = 1) {
    if (this.domLayer != null) return this.domPut(c, key, px, py, w, h, rot, sx, sy, offx, offy, alpha);
    if (alpha !== 1) ctx.globalAlpha = alpha;
    ctx.imageSmoothingEnabled = true;
    if (!rot && sx === 1 && sy === 1) ctx.drawImage(c, px + offx - w / 2, py + offy - h / 2, w, h);
    else {
      ctx.save(); ctx.translate(px, py); if (rot) ctx.rotate(rot); ctx.scale(sx, sy);
      ctx.drawImage(c, offx - w / 2, offy - h / 2, w, h);
      ctx.restore();
    }
    if (alpha !== 1) ctx.globalAlpha = 1;
  }

  // Element återanvänds per bild och lager; bara stilar som ändrats skrivs.
  domPut(c, key, px, py, w, h, rot, sx, sy, offx, offy, alpha) {
    const L = this.layers[this.domLayer];
    let pool = L.pool.get(key);
    if (!pool) L.pool.set(key, (pool = []));
    const n = L.used.get(key) || 0;
    L.used.set(key, n + 1);
    let el = pool[n];
    if (!el) {
      el = document.createElement('canvas');
      el.width = c.width; el.height = c.height;
      el.getContext('2d').drawImage(c, 0, 0);
      el.style.cssText = 'position:absolute;left:0;top:0;transform-origin:0 0;will-change:transform';
      el.st = {};
      L.world.appendChild(el);
      pool.push(el);
    }
    const st = el.st, f = (v) => Math.round(v * 100) / 100;
    if (st.w !== w || st.h !== h) { st.w = w; st.h = h; el.style.width = w + 'px'; el.style.height = h + 'px'; }
    // Läget räknas relativt banans hörn, så att en kamera som rör sig bara flyttar själva lagret
    let tr = `translate(${f(px - this.ox)}px,${f(py - this.oy)}px)`;
    if (rot) tr += ` rotate(${Math.round(rot * 1000) / 1000}rad)`;
    if (sx !== 1 || sy !== 1) tr += ` scale(${Math.round(sx * 1000) / 1000},${Math.round(sy * 1000) / 1000})`;
    tr += ` translate(${f(offx - w / 2)}px,${f(offy - h / 2)}px)`;
    if (st.tr !== tr) { st.tr = tr; el.style.transform = tr; }
    const z = ++L.z;
    if (st.z !== z) { st.z = z; el.style.zIndex = z; }
    const op = Math.round(alpha * 100) / 100;
    if (st.op !== op) { st.op = op; el.style.opacity = op; }
    if (st.hid) { st.hid = false; el.style.display = ''; }
  }

  // Före och efter en TV-bildruta: nollställ räkningen och göm element som inte användes
  domBegin() {
    const s = this.spriteScale();
    for (const L of this.layers) {
      if (L.scale !== s) { for (const pool of L.pool.values()) for (const el of pool) el.remove(); L.pool.clear(); L.scale = s; }
      L.used = new Map(); L.z = 0;
    }
  }

  domEnd() {
    for (const L of this.layers) for (const [key, pool] of L.pool) {
      for (let i = L.used.get(key) || 0; i < pool.length; i++) {
        const el = pool[i];
        if (!el.st.hid) { el.st.hid = true; el.style.display = 'none'; }
      }
    }
  }

  // Mjuk oval skugga (fyller hela bilden)
  shadowSprite(a) {
    return this.radSprite('shadow:' + a, [[0, `rgba(0,0,8,${a})`], [0.75, `rgba(0,0,8,${a})`], [1, 'rgba(0,0,8,0)']]);
  }

  // Mjukt runt sken, samma bild i alla storlekar (gradienter tål att skalas)
  // stops = [[läge, css-färg], ...]
  radSprite(key, stops) {
    if (!this.glows) this.glows = new Map();
    let c = this.glows.get(key);
    if (!c) {
      c = document.createElement('canvas');
      c.width = c.height = 64;
      const g = c.getContext('2d');
      const gr = g.createRadialGradient(32, 32, 0, 32, 32, 32);
      for (const [at, col] of stops) gr.addColorStop(at, col);
      g.fillStyle = gr; g.fillRect(0, 0, 64, 64);
      this.glows.set(key, c);
    }
    return c;
  }

  glowSprite(rgb, stops = [[0, 1], [0.4, 0.35], [1, 0]]) {
    return this.radSprite('glow:' + rgb + ':' + stops.join(';'), stops.map(([at, a]) => [at, `rgba(${rgb},${a})`]));
  }

  // Rita ett sken med radien R (pixlar) och styrkan a
  glowAt(ctx, sx, sy, R, rgb, a, stops) {
    if (a <= 0.003) return;
    ctx.globalAlpha = Math.min(1, a);
    ctx.drawImage(this.glowSprite(rgb, stops), sx - R, sy - R, R * 2, R * 2);
    ctx.globalAlpha = 1;
  }

  resize() {
    this.dpr = Math.min(this.maxDpr || 2, window.devicePixelRatio || 1);
    const w = this.c.clientWidth || window.innerWidth, h = this.c.clientHeight || window.innerHeight;
    this.c.width = Math.round(w * this.dpr);
    this.c.height = Math.round(h * this.dpr);
    this.dark.width = this.c.width;
    this.dark.height = this.c.height;
    this.vw = w; this.vh = h;
  }

  // Tilestorlek och kamera. I helbildsläge (eller i editorn) syns hela banan.
  // En ny sal i sista striden: allt som gled mjukt från en plats till en annan börjar om
  newScene() { this.disp.clear(); this.walk?.clear(); this.cam.init = false; this.parts = []; }

  layout(sim, focus, opts = {}) {
    // inset = det som täcks av knappar på små skärmar. Banan får rullas förbi kanten så att spelaren aldrig göms där.
    const { l = 0, r = 0, t = 0, b = 0, soft } = opts.inset || {};
    const fit = soft ? Math.min(this.vw / sim.w, this.vh / sim.h) : Math.min((this.vw - l - r) / sim.w, (this.vh - t - b) / sim.h);
    const near = Math.min(64, Math.min(this.vw, this.vh) / (opts.wide ? 10.5 : 8.5)); // wide: bossen ska också synas
    const ts = opts.fixedTs || (this.zoomAll || opts.editor ? fit : Math.max(fit, near));
    this.ts = Math.max(6, ts);
    const W = sim.w * this.ts, H = sim.h * this.ts;
    let tx = focus ? focus[0] * this.ts : W / 2, ty = focus ? focus[1] * this.ts : H / 2;
    const clamp = (v, size, view, a, z) => {
      const lo = view / 2 - a, hi = size - view / 2 + z;
      return lo >= hi ? (lo + hi) / 2 : Math.max(lo, Math.min(hi, v + (z - a) / 2));
    };
    tx = clamp(tx, W, this.vw, l, r);
    ty = clamp(ty, H, this.vh, t, b);
    if (opts.cam) { tx = opts.cam[0]; ty = opts.cam[1]; }
    if (!this.cam.init || opts.snap) { this.cam.x = tx; this.cam.y = ty; this.cam.init = true; }
    const k = 1 - Math.exp(-(opts.dt || 0.016) * 8);
    this.cam.x += (tx - this.cam.x) * k;
    this.cam.y += (ty - this.cam.y) * k;
    this.ox = Math.round(this.vw / 2 - this.cam.x);
    this.oy = Math.round(this.vh / 2 - this.cam.y);
  }

  // TV:n: en gemensam bild när spelarna är nära varandra, annars delad skärm.
  // Skärmen delas längs en linje vinkelrät mot riktningen mellan spelarna. Precis vid gränsen
  // visar båda halvorna exakt samma bild, så delningen glider fram utan hopp.
  drawTv(sim, o = {}) {
    if (this.layered) this.domBegin();
    this.drawTvInner(sim, o);
    if (this.layered) this.domEnd();
    this.domLayer = null;
  }

  drawTvInner(sim, o) {
    const vw = this.vw, vh = this.vh;
    const fit = Math.min(vw / sim.w, vh / sim.h);
    const near = Math.min(vw, vh) / 11;
    // Får hela banan plats i en bra storlek visas den i sin helhet
    const L0 = this.layered ? 0 : undefined, L1 = this.layered ? 1 : undefined;
    const begin = () => {
      if (!this.layered) return;
      this.buildLayers(sim);
      this.ctx.setTransform(1, 0, 0, 1, 0, 0);
      this.ctx.clearRect(0, 0, this.c.width, this.c.height);
    };
    if (fit >= near * 0.8) {
      this.ts = fit * 0.96;
      this.ox = Math.round((vw - sim.w * this.ts) / 2);
      this.oy = Math.round((vh - sim.h * this.ts) / 2);
      begin();
      this.draw(sim, { ...o, layer: L0 });
      if (this.layered) { this.setLayer(0, true, this.ox, this.oy); this.setLayer(1, false); }
      return;
    }
    const ts = this.ts = near;
    begin();
    // Spelarnas utjämnade positioner (samma som ritas)
    const pos = sim.players.map((p, i) => this.disp.get('p' + i) || p);
    const [a, b] = pos;
    const hx = ((b.x - a.x) * ts) / 2, hy = ((b.y - a.y) * ts) / 2; // halva avståndet i pixlar
    // Spelarna ska hållas inom en ellips med lite marginal mot kanterna
    const W = Math.max(ts, vw / 2 - ts * 1.6), H = Math.max(ts, vh / 2 - ts * 1.6);
    const h = Math.hypot(hx, hy);
    const nx = h ? hx / h : 1, ny = h ? hy / h : 0;
    const r = 1 / Math.hypot(nx / W, ny / H); // ellipsens radie i spelarnas riktning
    // Kameran hålls inom banan. Samma låsning i båda lägena, så övergången förblir sömlös.
    const lock = (c, size, view) => (size * ts <= view ? size / 2 : Math.max(view / 2 / ts, Math.min(size - view / 2 / ts, c)));
    const center = (wx, wy) => {
      this.ox = Math.round(vw / 2 - lock(wx, sim.w, vw) * ts);
      this.oy = Math.round(vh / 2 - lock(wy, sim.h, vh) * ts);
    };
    if (h <= r) {
      center((a.x + b.x) / 2, (a.y + b.y) / 2);
      this.draw(sim, { ...o, layer: L0 });
      if (this.layered) { this.setLayer(0, true, this.ox, this.oy); this.setLayer(1, false); }
      this.splitA = 0;
      return;
    }
    const k = r / ts;
    const ctx = this.ctx, d = this.dpr, L = (vw + vh) * 2;
    const cx = vw / 2, cy = vh / 2, tx = -ny, ty = nx;
    const quad = (side) => [
      [cx + tx * L, cy + ty * L],
      [cx + tx * L + side * nx * L, cy + ty * L + side * ny * L],
      [cx - tx * L + side * nx * L, cy - ty * L + side * ny * L],
      [cx - tx * L, cy - ty * L],
    ];
    const half = (side) => {
      ctx.save();
      ctx.setTransform(d, 0, 0, d, 0, 0);
      ctx.beginPath();
      quad(side).forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.closePath();
      ctx.clip();
    };
    const cssClip = (side) => 'polygon(' + quad(side).map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',') + ')';
    // Nova på sidan mot -n, Ask på sidan mot +n
    half(-1);
    center(a.x + nx * k, a.y + ny * k);
    this.draw(sim, { ...o, noMotes: true, layer: L0 });
    if (this.layered) this.setLayer(0, true, this.ox, this.oy, cssClip(-1));
    ctx.restore();
    half(1);
    center(b.x - nx * k, b.y - ny * k);
    this.draw(sim, { ...o, noMotes: true, pass2: true, layer: L1 });
    if (this.layered) this.setLayer(1, true, this.ox, this.oy, cssClip(1));
    ctx.restore();
    // Skiljelinjen tonas in medan halvorna glider isär
    const alpha = Math.min(1, (h - r) / (ts * 1.2));
    ctx.setTransform(d, 0, 0, d, 0, 0);
    ctx.strokeStyle = `rgba(5,6,14,${0.85 * alpha})`;
    ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(cx + tx * L, cy + ty * L); ctx.lineTo(cx - tx * L, cy - ty * L); ctx.stroke();
    ctx.strokeStyle = `rgba(255,230,180,${0.35 * alpha})`;
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }

  toScreen(x, y) { return [this.ox + x * this.ts, this.oy + y * this.ts]; }
  toWorld(sx, sy) { return [(sx - this.ox) / this.ts, (sy - this.oy) / this.ts]; }

  smooth(key, x, y, dt, rate = 18) {
    let d = this.disp.get(key);
    if (!d || Math.hypot(d.x - x, d.y - y) > 2.5) { d = { x, y }; this.disp.set(key, d); return d; }
    const k = 1 - Math.exp(-dt * rate);
    d.x += (x - d.x) * k; d.y += (y - d.y) * k;
    return d;
  }

  addFx(kind, x, y, color) {
    const R = Math.random;
    if (kind === 'burst') {
      this.fx.push({ kind: 'ring', x, y, color, t: 0 });
      for (let i = 0; i < 22; i++) {
        const a = R() * Math.PI * 2, s = 1.2 + R() * 2.8;
        this.part(x, y, Math.cos(a) * s, Math.sin(a) * s - 1, 0.5 + R() * 0.6, color || '#fff', 0.05 + R() * 0.05, 3, true);
      }
      return;
    }
    if (kind === 'dust') {
      for (let i = 0; i < 14; i++) {
        const a = R() * Math.PI * 2, s = 0.4 + R() * 1.2;
        this.part(x, y, Math.cos(a) * s, Math.sin(a) * s * 0.6 - 0.3, 0.6 + R() * 0.5, '#9d94b8', 0.07 + R() * 0.07, -0.4, false);
      }
      return;
    }
    if (kind === 'ring') {
      for (let i = 0; i < 10; i++) {
        const a = (i / 10) * Math.PI * 2, s = 1.6 + R();
        this.part(x, y, Math.cos(a) * s, Math.sin(a) * s, 0.45 + R() * 0.25, color || '#fff', 0.04 + R() * 0.03, 0, true);
      }
    }
    this.fx.push({ kind, x, y, color, t: 0 });
  }

  // Ett ljusspår längs en väg. arc = hur högt (i rutor) det bågnar, för den som flyger.
  addTrail(pts, color, arc = 0) {
    if (!pts || pts.length < 2) return;
    this.fx.push({ kind: 'trail', pts, x: pts[0][0], y: pts[0][1], color, arc, t: 0 });
    for (let i = 1; i < pts.length; i++) {
      const [a, b] = pts[i - 1], [c, d] = pts[i], n = Math.ceil(Math.hypot(c - a, d - b) * 2);
      for (let k = 0; k <= n; k++) { const u = k / n; this.part(a + (c - a) * u, b + (d - b) * u - arc * 4 * u * (1 - u), (Math.random() - 0.5) * 0.6, (Math.random() - 0.5) * 0.6, 0.35 + Math.random() * 0.3, color, 0.045, 0, true); }
    }
  }

  // En enkel partikel i världskoordinater (rutor och rutor per sekund)
  part(x, y, vx, vy, life, color, size, grav = 0, glow = false) {
    if (!this.parts) this.parts = [];
    if (this.parts.length > 400) this.parts.shift();
    this.parts.push({ x, y, vx, vy, life, max: life, color, size, grav, glow });
  }

  // ---------- Statiskt lager (rutor) ----------
  buildStatic(sim) {
    const ts = this.ts * this.dpr;
    const key = `${sim.act || 0}:${sim.rev}:${sim.w}x${sim.h}:${ts.toFixed(2)}:${sim.tiles.length}`;
    // Ny simulering (t.ex. efter en ändring i editorn) ritas alltid om, även om rev råkar vara samma
    if (key === this.staticKey && this.staticSim === sim) return;
    this.staticKey = key;
    this.staticSim = sim;
    this.paintStatic(this.staticC, sim, ts);
  }

  // Golv, väggar och fackelhållare: ritas en gång till en stor bild med ts pixlar per tile
  paintStatic(c, sim, ts) {
    c.width = Math.ceil(sim.w * ts);
    c.height = Math.ceil(sim.h * ts);
    const g = c.getContext('2d');
    const L = sim.scene || sim.level, T = themeOf(L), rooms = L.zones && L.zones.themes.map((theme, i) => themeOf({ theme, name: L.name + i }));
    this.track = L.entities?.some((e) => e.kind === 'train');
    g.fillStyle = T.bg;
    g.fillRect(0, 0, c.width, c.height);
    // I den sista världen har varje rum golv och murar från sin egen värld
    for (let y = 0; y < sim.h; y++) for (let x = 0; x < sim.w; x++) {
      this.theme = rooms ? rooms[L.zones.rows[y][x]] || T : T;
      this.drawTile(g, sim, x, y, ts);
    }
    this.theme = T;
    // Facklor på murar som vetter mot golv (inte på mörka banor, där ljuset är en del av pusslet)
    this.torches = [];
    if (!(sim.scene || sim.level).dark) {
      for (let y = 0; y < sim.h - 1; y++) for (let x = 1; x < sim.w - 1; x++) {
        if (sim.tile(x, y) !== '#' || sim.tile(x, y + 1) !== '.' || (x + y * 2) % 5 !== 2 || hash(x * 3, y * 5) > 0.55) continue;
        if (this.torches.some((t) => Math.abs(t.x - x) < 3 && t.y === y)) continue;
        this.torches.push({ x, y, ph: hash(x, y) * 10 });
        const px = (x + 0.5) * ts, py = (y + 0.78) * ts;
        g.fillStyle = '#2a1d12';
        g.fillRect(px - ts * 0.08, py - ts * 0.02, ts * 0.16, ts * 0.18);
        g.fillStyle = '#6b4a24';
        g.fillRect(px - ts * 0.12, py - ts * 0.06, ts * 0.24, ts * 0.07);
      }
    }
  }

  // TV: golv och väggar läggs som egna lager i skärmens fulla upplösning. Webbläsarens
  // kompositor flyttar och klipper dem på grafikkortet, så canvasen behöver bara rita det
  // som rör sig och kan ha lägre upplösning utan att banan ser suddig ut.
  enableLayers() {
    if (this.layers) return;
    this.layered = true;
    this.layers = [0, 1].map(() => {
      const wrap = document.createElement('div');
      wrap.style.cssText = `position:fixed;top:0;left:0;width:100vw;height:100vh;overflow:hidden;pointer-events:none;display:none;background:${COLORS.bg}`;
      const world = document.createElement('div');
      world.style.cssText = 'position:absolute;top:0;left:0;width:0;height:0;transform-origin:0 0;will-change:transform';
      const c = document.createElement('canvas');
      c.style.cssText = 'position:absolute;top:0;left:0;z-index:0';
      world.appendChild(c);
      wrap.appendChild(world);
      this.c.parentNode.insertBefore(wrap, this.c);
      return { wrap, world, c, st: {}, pool: new Map(), used: new Map(), z: 0 };
    });
  }

  buildLayers(sim) {
    const ts = this.ts;
    const lim = 4096; // största texturen äldre grafikkretsar klarar
    const px = Math.min(Math.min(2, window.devicePixelRatio || 1) * ts, lim / sim.w, lim / sim.h);
    const key = `${sim.act || 0}:${sim.rev}:${sim.w}x${sim.h}:${px.toFixed(2)}:${ts.toFixed(2)}:${sim.tiles.length}`;
    if (key === this.layerKey && this.layerSim === sim) return;
    this.layerKey = key; this.layerSim = sim;
    const [a, b] = this.layers;
    this.paintStatic(a.c, sim, px);
    b.c.width = a.c.width; b.c.height = a.c.height;
    b.c.getContext('2d').drawImage(a.c, 0, 0);
    for (const l of this.layers) { l.wrap.style.background = this.theme.bg; l.c.style.width = sim.w * ts + 'px'; l.c.style.height = sim.h * ts + 'px'; }
  }

  // Sätt bara stilar som ändrats (att skriva samma stil varje bildruta kostar ändå)
  setLayer(i, show, ox, oy, clip) {
    const l = this.layers[i], st = l.st;
    const disp = show ? 'block' : 'none';
    if (st.disp !== disp) { st.disp = disp; l.wrap.style.display = disp; }
    if (!show) return;
    const tr = `translate3d(${ox}px,${oy}px,0)`;
    if (st.tr !== tr) { st.tr = tr; l.world.style.transform = tr; }
    const cp = clip || 'none';
    if (st.cp !== cp) { st.cp = cp; l.wrap.style.clipPath = cp; l.wrap.style.webkitClipPath = cp; }
  }

  hideLayers() {
    if (this.layers) for (let i = 0; i < 2; i++) this.setLayer(i, false);
  }

  drawTorches(ctx) {
    const ts = this.ts;
    for (const t of this.torches || []) {
      const [sx, sy] = this.toScreen(t.x + 0.5, t.y + 0.7);
      if (sx < -ts || sy < -ts || sx > this.vw + ts || sy > this.vh + ts) continue;
      const f = 0.85 + Math.sin(this.t * 13 + t.ph) * 0.08 + Math.sin(this.t * 21 + t.ph * 2) * 0.06;
      ctx.fillStyle = this.theme.torch[0];
      ctx.beginPath(); ctx.ellipse(sx, sy - ts * 0.08 * f, ts * 0.08, ts * 0.16 * f, Math.sin(this.t * 5 + t.ph) * 0.15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = this.theme.torch[1];
      ctx.beginPath(); ctx.ellipse(sx, sy - ts * 0.03, ts * 0.04, ts * 0.08 * f, 0, 0, Math.PI * 2); ctx.fill();
      if (Math.random() < (this.lastDt || 0.016) * 3) this.part(t.x + 0.5 + (Math.random() - 0.5) * 0.1, t.y + 0.5, (Math.random() - 0.5) * 0.3, -0.8, 0.7, this.theme.torch[0], 0.025, -0.3, true);
    }
  }

  drawTile(g, sim, x, y, ts) {
    const t = sim.tile(x, y);
    const px = x * ts, py = y * ts;
    const v = hash(x, y), v2 = hash(x * 7 + 13, y * 3 + 91), v3 = hash(x + 311, y + 17);
    const wall = (a, b) => sim.tile(a, b) === '#';
    const hole = (a, b) => { const c = sim.tile(a, b); return c === '_' || c === ':' || c === 'G'; };
    const S = ts + 0.5, T = this.theme;
    const lin = (x0, y0, x1, y1, stops) => {
      const gr = g.createLinearGradient(x0, y0, x1, y1);
      stops.forEach(([o, c]) => gr.addColorStop(o, c));
      return gr;
    };

    if (t === '#') {
      // Berg långt från alla golv ritas som mörkt djup, så att hallens egen form syns
      let solid = true;
      for (let dy = -1; dy <= 1 && solid; dy++) for (let dx = -1; dx <= 1; dx++) {
        const a = x + dx, b = y + dy;
        if (a >= 0 && b >= 0 && a < sim.w && b < sim.h && !wall(a, b)) { solid = false; break; }
      }
      if (solid) return this.drawRock(g, x, y, ts, v, v2);
      const faceH = wall(x, y + 1) ? 0 : ts * 0.42;
      const capH = ts - faceH;
      // Murkrön (ovansidan) – svalt sten med mjuk toning
      const hue = T.wall[0] - 2 + v * 8, sat = T.wall[1], lt = T.wall[2] - 1 + v * 5;
      g.fillStyle = lin(px, py, px, py + capH, [[0, `hsl(${hue},${sat}%,${lt + 6}%)`], [1, `hsl(${hue},${sat - 2}%,${lt}%)`]]);
      g.fillRect(px, py, S, capH + 0.5);
      // Stenplattor på krönet
      g.strokeStyle = 'rgba(10,12,30,0.35)';
      g.lineWidth = Math.max(1, ts * 0.025);
      g.beginPath();
      const split = 0.35 + v2 * 0.3;
      if (v3 > 0.4) { g.moveTo(px + ts * split, py); g.lineTo(px + ts * split, py + capH); }
      if (v3 < 0.6 && capH > ts * 0.7) { g.moveTo(px, py + capH * 0.5); g.lineTo(px + S, py + capH * 0.5); }
      g.stroke();
      g.fillStyle = `rgba(255,255,255,${0.025 + v2 * 0.04})`;
      g.fillRect(px + ts * 0.1, py + ts * 0.08, ts * 0.5 * (0.6 + v), Math.max(1, ts * 0.04));
      // Kanter mot öppna ytor
      const edge = Math.max(1, ts * 0.06);
      if (!wall(x, y - 1)) { g.fillStyle = `rgba(${T.edge},0.32)`; g.fillRect(px, py, S, edge); }
      if (!wall(x - 1, y)) { g.fillStyle = 'rgba(0,0,10,0.45)'; g.fillRect(px, py, edge, capH); g.fillStyle = `rgba(${T.edge},0.12)`; g.fillRect(px + edge, py, edge * 0.6, capH); }
      if (!wall(x + 1, y)) { g.fillStyle = 'rgba(0,0,10,0.5)'; g.fillRect(px + ts - edge, py, edge + 0.5, capH); }
      if (faceH) {
        // Murens framsida med tegel
        const fy = py + capH;
        g.fillStyle = lin(px, fy, px, fy + faceH, [[0, `hsl(${hue},${sat + 2}%,${Math.max(8, lt - 12)}%)`], [1, `hsl(${hue},${sat + 4}%,${Math.max(5, lt - 19)}%)`]]);
        g.fillRect(px, fy, S, faceH + 0.5);
        g.fillStyle = 'rgba(0,0,0,0.55)';
        g.fillRect(px, fy, S, Math.max(1, ts * 0.05));
        this.drawFace(g, px, fy, ts, faceH, x, y, v, v2, hue, sat, lt);
      }
      if (T.wallStyle === 'vine' && v2 > 0.45) {
        g.fillStyle = `hsla(${100 + v * 30},40%,30%,0.75)`;
        for (let i = 0; i < 5; i++) { g.beginPath(); g.arc(px + ts * hash(x + i, y * 3), py + capH * hash(x * 3, y + i), ts * (0.06 + hash(i, x - y) * 0.08), 0, Math.PI * 2); g.fill(); }
      }
      return;
    }

    if (t === '_' || t === ':' || t === 'G') {
      // Avgrund: djupt mörker med svaga stjärnor långt ner
      g.fillStyle = lin(px, py, px, py + ts, [[0, T.pit[0]], [1, T.pit[1]]]);
      g.fillRect(px, py, S, S);
      if (T.pitStyle !== 'stars') this.drawDepth(g, px, py, ts, x, y, lin);
      else for (let i = 0; i < 3; i++) {
        const sv = hash(x * 13 + i, y * 17 - i);
        if (sv > 0.55) {
          g.fillStyle = `rgba(${150 + i * 30},${160 + i * 20},255,${0.15 + (sv - 0.55) * 0.9})`;
          const s = Math.max(1, ts * 0.025 * (1 + i * 0.4));
          g.fillRect(px + hash(x + i, y) * ts * 0.9, py + hash(x, y + i * 5) * ts * 0.9, s, s);
        }
      }
      // Klippkant när marken ovanför tar slut
      if (!hole(x, y - 1)) {
        const ch = ts * 0.38;
        g.fillStyle = lin(px, py, px, py + ch, [[0, wall(x, y - 1) ? `hsl(${T.wall[0]},24%,12%)` : `hsl(${T.floor[0]},${T.floor[1]}%,${T.floor[2] + 4}%)`], [0.35, `hsl(${T.wall[0]},24%,10%)`], [1, 'rgba(5,6,16,0)']]);
        g.fillRect(px, py, S, ch);
        g.fillStyle = 'rgba(0,0,0,0.4)';
        for (let k = 0; k < 4; k++) g.fillRect(px + ts * (0.1 + k * 0.25 + v * 0.05), py + ts * 0.05, Math.max(1, ts * 0.02), ch * (0.4 + hash(x + k, y) * 0.5));
      }
      if (!hole(x - 1, y)) { g.fillStyle = lin(px, py, px + ts * 0.15, py, [[0, 'rgba(0,0,0,0.55)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(px, py, ts * 0.15, S); }
      if (!hole(x + 1, y)) { g.fillStyle = lin(px + ts, py, px + ts * 0.85, py, [[0, 'rgba(0,0,0,0.55)'], [1, 'rgba(0,0,0,0)']]); g.fillRect(px + ts * 0.85, py, ts * 0.15 + 0.5, S); }
      if (t === ':') {
        g.strokeStyle = 'rgba(165,148,255,0.16)';
        g.setLineDash([ts * 0.1, ts * 0.12]);
        g.lineWidth = Math.max(1, ts * 0.03);
        g.strokeRect(px + ts * 0.12, py + ts * 0.12, ts * 0.76, ts * 0.76);
        g.setLineDash([]);
      }
      if (t === 'G') {
        // Glasblock som bär lasern igenom
        g.fillStyle = lin(px, py, px + ts, py + ts, [[0, 'rgba(160,215,255,0.32)'], [1, 'rgba(80,130,220,0.18)']]);
        g.fillRect(px + 1, py + 1, ts - 2, ts - 2);
        g.strokeStyle = 'rgba(200,235,255,0.65)';
        g.lineWidth = Math.max(1, ts * 0.045);
        g.strokeRect(px + ts * 0.05, py + ts * 0.05, ts * 0.9, ts * 0.9);
        g.strokeStyle = 'rgba(255,255,255,0.5)';
        g.lineWidth = Math.max(1, ts * 0.035);
        g.beginPath();
        g.moveTo(px + ts * 0.2, py + ts * 0.62); g.lineTo(px + ts * 0.5, py + ts * 0.22);
        g.moveTo(px + ts * 0.36, py + ts * 0.74); g.lineTo(px + ts * 0.58, py + ts * 0.45);
        g.stroke();
      }
      return;
    }

    // Golv: stenplattor med fogar, ljus kant uppe till vänster och skugga nere till höger
    const n = smoothNoise(x / 4.3, y / 4.3), n2 = smoothNoise(x / 7 + 40, y / 7 + 40);
    this.drawFloor(g, px, py, ts, x, y, v, v2, n, n2, lin);
    if (t === '~') {
      // Is: blank och sammanhängande, med repor och en ljus kant där den tar slut
      g.fillStyle = lin(px, py, px + ts, py + ts, [[0, '#6fa9cc'], [0.5, '#5590b8'], [1, '#68a2c6']]); g.fillRect(px, py, S, S);
      g.fillStyle = `rgba(255,255,255,${0.04 + n * 0.12})`; g.fillRect(px, py, S, S);
      g.strokeStyle = 'rgba(255,255,255,0.4)'; g.lineWidth = Math.max(1, ts * 0.025);
      g.beginPath(); g.moveTo(px + ts * (0.1 + v * 0.3), py + ts * 0.8); g.lineTo(px + ts * (0.5 + v * 0.3), py + ts * 0.3);
      if (v2 > 0.5) { g.moveTo(px + ts * 0.55, py + ts * 0.85); g.lineTo(px + ts * 0.8, py + ts * 0.55); }
      g.stroke();
      g.strokeStyle = 'rgba(30,80,120,0.25)'; g.strokeRect(px, py, ts, ts);
      g.fillStyle = 'rgba(235,250,255,0.75)';
      const e = ts * 0.06, dry = (a, b) => sim.tile(a, b) !== '~' && !wall(a, b);
      if (dry(x - 1, y)) g.fillRect(px, py, e, S);
      if (dry(x + 1, y)) g.fillRect(px + ts - e, py, e, S);
      if (dry(x, y - 1)) g.fillRect(px, py, S, e);
      if (dry(x, y + 1)) g.fillRect(px, py + ts - e, S, e);
    } else if (t === '%' && this.track) {
      // Nattågets räls: slipers tvärs under två skenor
      const R = (a, b) => sim.tile(a, b) === '%', h = R(x - 1, y) || R(x + 1, y), u = R(x, y - 1) || R(x, y + 1), box = (a, b, w, l) => g.fillRect(px + ts * a, py + ts * b, ts * w, ts * l);
      g.fillStyle = 'rgba(0,0,0,0.4)'; g.fillRect(px, py, S, S);
      g.fillStyle = '#5b3f28';
      for (const q of [0.06, 0.39, 0.72]) { if (u && !h) box(0.08, q, 0.84, 0.2); else box(q, 0.08, 0.2, 0.84); }
      g.fillStyle = '#b9c2d6';
      const l = R(x - 1, y) ? 0 : 0.22, r = R(x + 1, y) ? 1 : 0.78, a = R(x, y - 1) ? 0 : 0.22, b = R(x, y + 1) ? 1 : 0.78;
      if (h) for (const q of [0.22, 0.7]) box(l, q, r - l + 0.02, 0.08);
      if (u) for (const q of [0.22, 0.7]) box(q, a, 0.08, b - a + 0.02);
    } else if (t === '%') {
      // Mosaik: rutmönster som tydligt skiljer sig från vanligt golv
      g.fillStyle = (x + y) % 2 ? '#6d4690' : '#49306c'; g.fillRect(px, py, S, S);
      g.fillStyle = (x + y) % 2 ? '#8560a8' : '#5d4186';
      g.beginPath(); g.moveTo(px + ts * 0.5, py + ts * 0.14); g.lineTo(px + ts * 0.86, py + ts * 0.5); g.lineTo(px + ts * 0.5, py + ts * 0.86); g.lineTo(px + ts * 0.14, py + ts * 0.5); g.closePath(); g.fill();
      g.strokeStyle = 'rgba(15,8,30,0.5)'; g.lineWidth = Math.max(1, ts * 0.04); g.strokeRect(px, py, ts, ts);
    } else if (v < 0.05 && T.floorStyle !== 'grass' && T.floorStyle !== 'plate' && T.floorStyle !== 'grate') {
      g.strokeStyle = 'rgba(0,0,0,0.38)';
      g.lineWidth = Math.max(1, ts * 0.025);
      g.beginPath(); g.moveTo(px + ts * 0.18, py + ts * 0.28); g.lineTo(px + ts * 0.42, py + ts * 0.48); g.lineTo(px + ts * 0.38, py + ts * 0.74); g.moveTo(px + ts * 0.42, py + ts * 0.48); g.lineTo(px + ts * 0.66, py + ts * 0.55); g.stroke();
    } else if (v > 0.95 && n2 > 0.45 && (T.floorStyle === 'slab' || T.floorStyle === 'mosaic')) {
      g.fillStyle = 'rgba(80,140,100,0.22)';
      g.beginPath(); g.ellipse(px + ts * 0.3, py + ts * 0.7, ts * 0.2, ts * 0.09, 0.3, 0, Math.PI * 2); g.fill();
    } else if (v > 0.47 && v < 0.5) {
      // Inristad runa från byggarna
      g.strokeStyle = 'rgba(255,211,107,0.1)';
      g.lineWidth = Math.max(1, ts * 0.03);
      g.beginPath(); g.moveTo(px + ts * 0.5, py + ts * 0.25); g.lineTo(px + ts * 0.5, py + ts * 0.75); g.moveTo(px + ts * 0.5, py + ts * 0.4); g.lineTo(px + ts * 0.68, py + ts * 0.28); g.moveTo(px + ts * 0.5, py + ts * 0.55); g.lineTo(px + ts * 0.68, py + ts * 0.43); g.stroke();
    }
    // Skuggor (ambient occlusion) från murar runt omkring
    if (wall(x, y - 1)) { g.fillStyle = lin(px, py, px, py + ts * 0.5, [[0, 'rgba(0,0,12,0.55)'], [1, 'rgba(0,0,12,0)']]); g.fillRect(px, py, S, ts * 0.5); }
    if (wall(x - 1, y)) { g.fillStyle = lin(px, py, px + ts * 0.3, py, [[0, 'rgba(0,0,12,0.4)'], [1, 'rgba(0,0,12,0)']]); g.fillRect(px, py, ts * 0.3, S); }
    if (wall(x + 1, y)) { g.fillStyle = lin(px + ts, py, px + ts * 0.75, py, [[0, 'rgba(0,0,12,0.3)'], [1, 'rgba(0,0,12,0)']]); g.fillRect(px + ts * 0.75, py, ts * 0.25 + 0.5, S); }
    if (wall(x - 1, y - 1) && !wall(x, y - 1) && !wall(x - 1, y)) {
      g.fillStyle = 'rgba(0,0,12,0.25)';
      g.beginPath(); g.moveTo(px, py); g.lineTo(px + ts * 0.3, py); g.lineTo(px, py + ts * 0.3); g.fill();
    }
    if (t === 'E') {
      // Utgången: en inristad ljuscirkel
      const cx = px + ts / 2, cy = py + ts / 2;
      g.fillStyle = 'rgba(255,200,90,0.08)';
      g.beginPath(); g.arc(cx, cy, ts * 0.42, 0, Math.PI * 2); g.fill();
      g.strokeStyle = 'rgba(255,211,107,0.7)';
      g.lineWidth = Math.max(1, ts * 0.045);
      g.beginPath(); g.arc(cx, cy, ts * 0.36, 0, Math.PI * 2); g.stroke();
      g.lineWidth = Math.max(1, ts * 0.03);
      g.beginPath(); g.arc(cx, cy, ts * 0.22, 0, Math.PI * 2); g.stroke();
      g.beginPath();
      for (let k = 0; k < 8; k++) {
        const a = (k / 8) * Math.PI * 2;
        g.moveTo(cx + Math.cos(a) * ts * 0.24, cy + Math.sin(a) * ts * 0.24);
        g.lineTo(cx + Math.cos(a) * ts * 0.34, cy + Math.sin(a) * ts * 0.34);
      }
      g.stroke();
    }
  }

  // ---------- Hela bilden ----------
  // Berget mellan och utanför hallarna
  drawRock(g, x, y, ts, v, v2) {
    const T = this.theme, px = x * ts, py = y * ts;
    g.fillStyle = `hsla(${T.wall[0]},${T.wall[1]}%,${T.wall[2] * 0.5}%,${0.1 + v * 0.1})`;
    g.beginPath(); g.ellipse(px + ts * (0.3 + v2 * 0.4), py + ts * (0.3 + v * 0.4), ts * (0.25 + v * 0.3), ts * (0.15 + v2 * 0.25), v * 3, 0, Math.PI * 2); g.fill();
  }

  // Murens framsida: det som syns mest när man går i en hall
  drawFace(g, px, fy, ts, h, x, y, v, v2, hue, sat, lt) {
    const T = this.theme, S = ts + 0.5, lw = Math.max(1, ts * 0.025);
    const box = (a, b, w, d, c) => { g.fillStyle = c; g.fillRect(px + a * ts, fy + b * h, w * ts, d * h); };
    g.lineWidth = lw;
    switch (T.wallStyle) {
      case 'shelf': // bokhyllor
        box(0, 0.08, 1.01, 0.92, `hsl(28,38%,${9 + v * 2}%)`);
        for (let r = 0; r < 2; r++) {
          let a = 0.04;
          for (let i = 0; a < 0.9; i++) {
            const k = hash(x * 9 + i, y * 5 + r), w = 0.06 + k * 0.07;
            if (k > 0.14) box(a, 0.12 + r * 0.46 + k * 0.08, w, 0.36 - k * 0.08, `hsl(${[8, 32, 160, 205, 350][Math.floor(hash(i, x + r) * 5)]},${28 + k * 20}%,${24 + k * 14}%)`);
            a += w + 0.015;
          }
          box(0, 0.5 + r * 0.46, 1.01, 0.06, 'hsl(30,40%,24%)');
        }
        break;
      case 'gear': { // kugghjul bakom mässingslister
        const cx = px + ts * 0.5, cy = fy + h * 0.55, r = h * (0.28 + v * 0.14);
        if (v2 > 0.35) {
          g.fillStyle = `hsl(${38 + v * 8},45%,${30 + v * 8}%)`;
          g.beginPath();
          for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2 + v * 3, q = k % 2 ? r : r * 1.28; g[k ? 'lineTo' : 'moveTo'](cx + Math.cos(a) * q, cy + Math.sin(a) * q); }
          g.fill();
          g.fillStyle = 'rgba(0,0,0,0.6)'; g.beginPath(); g.arc(cx, cy, r * 0.4, 0, Math.PI * 2); g.fill();
        }
        box(0, 0, 1.01, 0.12, 'hsl(42,50%,38%)'); box(0, 0.9, 1.01, 0.1, 'hsl(40,40%,24%)');
        break;
      }
      case 'column': // pelare och mörka valv
        box(0.22, 0.2, 0.56, 0.8, 'rgba(4,0,10,0.6)');
        g.fillStyle = 'rgba(4,0,10,0.6)'; g.beginPath(); g.ellipse(px + ts * 0.5, fy + h * 0.22, ts * 0.28, h * 0.16, 0, Math.PI, 0); g.fill();
        box(0, 0, 0.18, 1, `hsl(${hue},${sat}%,${lt - 4}%)`); box(0.82, 0, 0.19, 1, `hsl(${hue},${sat}%,${lt - 8}%)`);
        box(0.05, 0.1, 0.03, 0.85, 'rgba(255,255,255,0.14)'); box(0, 0, 1.01, 0.1, `hsl(${hue},${sat}%,${lt + 4}%)`);
        break;
      case 'basalt': // sexkantiga basaltpelare med glöd i springorna
        for (let i = 0; i < 4; i++) { const k = hash(x * 4 + i, y); box(i * 0.25 + 0.01, k * 0.2, 0.23, 1 - k * 0.2, `hsl(${hue},12%,${9 + k * 9}%)`); }
        if (v > 0.4) box(0.25 * (1 + Math.floor(v2 * 3)) - 0.015, 0.3, 0.03, 0.7, `rgba(255,${90 + v * 70},30,0.75)`);
        break;
      case 'icicle': // istappar
        g.fillStyle = 'rgba(225,245,255,0.8)';
        for (let i = 0; i < 4; i++) { const k = hash(x * 4 + i, y * 3), a = px + ts * (i * 0.25 + 0.02); g.beginPath(); g.moveTo(a, fy); g.lineTo(a + ts * 0.16, fy); g.lineTo(a + ts * 0.08, fy + h * (0.25 + k * 0.65)); g.fill(); }
        break;
      case 'window': { // höga fönster med färgat glas
        const hues = T.glass || [200, 330, 45];
        box(0, 0, 1.01, 0.1, `hsl(${hue},${sat}%,${lt + 6}%)`);
        g.fillStyle = 'rgba(0,0,0,0.6)'; g.beginPath(); g.moveTo(px + ts * 0.18, fy + h); g.lineTo(px + ts * 0.18, fy + h * 0.45); g.quadraticCurveTo(px + ts * 0.5, fy - h * 0.05, px + ts * 0.82, fy + h * 0.45); g.lineTo(px + ts * 0.82, fy + h); g.fill();
        for (let i = 0; i < 6; i++) { const k = hash(x * 6 + i, y); box(0.23 + (i % 3) * 0.185, 0.36 + (i > 2 ? 0.32 : 0), 0.16, 0.27, `hsla(${hues[Math.floor(k * hues.length)]},65%,${40 + k * 22}%,0.85)`); }
        break;
      }
      case 'pipe': // rör med flänsar
        for (let i = 0; i < 3; i++) {
          const k = hash(x * 0 + i, y), b = 0.08 + i * 0.32;
          box(0, b, 1.01, 0.22, `hsl(${hue + i * 8},${sat + 8}%,${lt - 4 + k * 8}%)`); box(0, b + 0.03, 1.01, 0.05, 'rgba(255,255,255,0.2)'); box(0, b + 0.18, 1.01, 0.05, 'rgba(0,0,0,0.35)');
          if (hash(x, i + y) > 0.6) box(0.4, b - 0.03, 0.14, 0.28, `hsl(${hue},${sat}%,${lt + 8}%)`);
        }
        break;
      case 'niche': // nischer med ljus
        box(0, 0.94, 1.01, 0.06, 'rgba(255,255,255,0.12)');
        if (v2 > 0.3) {
          box(0.26, 0.3, 0.48, 0.64, 'rgba(0,0,0,0.65)'); g.beginPath(); g.ellipse(px + ts * 0.5, fy + h * 0.32, ts * 0.24, h * 0.2, 0, Math.PI, 0); g.fill();
          for (let i = 0; i < 3; i++) { const k = hash(x + i, y * 7), q = 0.2 + k * 0.28; box(0.33 + i * 0.13, 0.94 - q, 0.07, q, '#d8cdb4'); g.fillStyle = T.torch[0]; g.beginPath(); g.ellipse(px + ts * (0.365 + i * 0.13), fy + h * (0.9 - q), ts * 0.025, h * 0.08, 0, 0, Math.PI * 2); g.fill(); }
        }
        break;
      case 'hedge': // klippt häck
        for (let i = 0; i < 16; i++) { const a = hash(x * 16 + i, y), b = hash(i, x * 3 + y); g.fillStyle = `hsl(${hue - 10 + a * 24},${sat}%,${lt - 12 + b * 15}%)`; g.beginPath(); g.ellipse(px + ts * (0.06 + a * 0.88), fy + h * (0.08 + b * 0.84), ts * 0.09, h * 0.1, a * 3, 0, Math.PI * 2); g.fill(); }
        break;
      case 'vine': { // rankor över gammal sten
        box(0, 0.5, 1.01, 0.04, 'rgba(0,0,0,0.4)');
        g.strokeStyle = `hsl(${105 + v * 25},42%,30%)`; g.lineWidth = Math.max(1, ts * 0.04);
        for (let i = 0; i < 3; i++) { const k = hash(x * 3 + i, y), a = px + ts * (0.15 + i * 0.33); g.beginPath(); g.moveTo(a, fy); g.quadraticCurveTo(a + ts * 0.12 * (k - 0.5), fy + h * 0.4, a + ts * 0.1 * (k - 0.3), fy + h * (0.35 + k * 0.6)); g.stroke(); }
        if (v2 > 0.7) { g.fillStyle = v > 0.5 ? '#e7a0c8' : '#f3e08a'; g.beginPath(); g.arc(px + ts * (0.2 + v * 0.6), fy + h * 0.45, ts * 0.05, 0, Math.PI * 2); g.fill(); }
        break;
      }
      default: { // tegel eller stora stenblock
        const rows = T.wallStyle === 'block' ? 1 : 2, rh = h / rows, st = T.wallStyle === 'block' ? 1 : 0.5;
        g.strokeStyle = 'rgba(0,0,12,0.42)';
        g.beginPath();
        for (let r = 0; r < rows; r++) {
          const yy = fy + r * rh;
          if (r) { g.moveTo(px, yy); g.lineTo(px + S, yy); }
          for (let k = ((r + x) % 2) * 0.5; k < 1; k += st) if (k > 0.01 || rows === 1) { g.moveTo(px + ts * k, yy); g.lineTo(px + ts * k, yy + rh); }
        }
        g.stroke();
        for (let r = 0; r < rows; r++) box(0, (r * rh) / h + 0.07, 1.01, 0.05, 'rgba(255,255,255,0.05)');
        if (T.wallStyle === 'block') { // solristning
          g.strokeStyle = 'rgba(255,205,120,0.35)';
          if (v > 0.55) { g.beginPath(); g.arc(px + ts * 0.5, fy + h * 0.95, ts * 0.16, Math.PI, 0); g.stroke(); for (let k = 1; k < 5; k++) { const a = Math.PI * (1 + k / 5); g.beginPath(); g.moveTo(px + ts * 0.5 + Math.cos(a) * ts * 0.2, fy + h * 0.95 + Math.sin(a) * ts * 0.2); g.lineTo(px + ts * 0.5 + Math.cos(a) * ts * 0.28, fy + h * 0.95 + Math.sin(a) * ts * 0.28); g.stroke(); } }
        } else if (v > 0.82) {
          g.fillStyle = 'rgba(90,150,110,0.35)';
          g.beginPath(); g.ellipse(px + ts * (0.2 + v2 * 0.6), fy + h * 0.15, ts * 0.12, ts * 0.05, 0, 0, Math.PI * 2); g.fill();
        }
      }
    }
  }

  // Det som skymtar långt ner i avgrunden
  drawDepth(g, px, py, ts, x, y, lin) {
    const T = this.theme, v = hash(x * 5, y * 9), S = ts + 0.5;
    g.save();
    g.beginPath(); g.rect(px, py, S, S); g.clip();
    if (T.pitStyle === 'lava') {
      const n = smoothNoise(x / 2.1 + 9, y / 2.1);
      g.fillStyle = `rgba(255,${70 + n * 70},10,${0.1 + n * 0.25})`; g.fillRect(px, py, S, S);
      g.strokeStyle = 'rgba(255,170,60,0.5)'; g.lineWidth = Math.max(1, ts * 0.05);
      g.beginPath(); g.moveTo(px, py + ts * hash(x, y * 2)); g.quadraticCurveTo(px + ts * 0.5, py + ts * v, px + S, py + ts * hash(x + 1, y * 2)); g.stroke();
      g.fillStyle = 'rgba(30,6,2,0.7)';
      g.beginPath(); g.ellipse(px + ts * (0.25 + v * 0.5), py + ts * (0.3 + hash(y, x) * 0.5), ts * 0.22, ts * 0.12, v * 3, 0, Math.PI * 2); g.fill();
    } else if (T.pitStyle === 'gears') {
      if (v > 0.45) {
        const r = ts * (0.18 + v * 0.2), cx = px + ts * 0.5, cy = py + ts * 0.5;
        g.strokeStyle = `rgba(200,150,60,${0.12 + v * 0.14})`; g.lineWidth = ts * 0.07;
        g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.stroke();
        g.beginPath(); for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 + v; g.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r); g.lineTo(cx + Math.cos(a) * r * 1.35, cy + Math.sin(a) * r * 1.35); } g.stroke();
      }
    } else if (T.pitStyle === 'water') {
      g.strokeStyle = `rgba(${T.edge},0.16)`; g.lineWidth = Math.max(1, ts * 0.03);
      for (let i = 0; i < 2; i++) { const b = py + ts * (0.25 + i * 0.4 + v * 0.15), a = px + ts * hash(x + i, y); g.beginPath(); g.moveTo(a - ts * 0.3, b); g.quadraticCurveTo(a, b - ts * 0.1, a + ts * 0.3, b); g.stroke(); }
      if (v > 0.75) { g.fillStyle = 'hsl(125,32%,24%)'; g.beginPath(); g.arc(px + ts * 0.5, py + ts * 0.55, ts * 0.22, 0.5, Math.PI * 2); g.lineTo(px + ts * 0.5, py + ts * 0.55); g.fill(); if (v > 0.9) { g.fillStyle = '#e9b8d6'; g.beginPath(); g.arc(px + ts * 0.42, py + ts * 0.5, ts * 0.06, 0, Math.PI * 2); g.fill(); } }
    } else {
      g.fillStyle = `rgba(${T.mote},${0.03 + smoothNoise(x / 2, y / 2) * 0.06})`;
      g.beginPath(); g.ellipse(px + ts * v, py + ts * 0.6, ts * 0.8, ts * 0.25, 0, 0, Math.PI * 2); g.fill();
    }
    g.restore();
  }

  drawFloor(g, px, py, ts, x, y, v, v2, n, n2, lin) {
    const T = this.theme, S = ts + 0.5;
    const hue = T.floor[0] - 8 + n2 * 18 + v2 * 4, sat = T.floor[1], lt = T.floor[2] - 4 + n * 6 + v * 2.5;
    const c = (dl, ds = 0, dh = 0) => `hsl(${hue + dh},${sat + ds}%,${lt + dl}%)`;
    const gap = Math.max(1, ts * 0.035), px1 = Math.max(1, ts * 0.03);
    g.fillStyle = T.joint;
    g.fillRect(px, py, S, S);
    const plate = (a, b, w, h, dl) => {
      g.fillStyle = lin(px + a, py + b, px + a + w, py + b + h, [[0, c(dl + 3)], [1, c(dl - 2)]]);
      g.fillRect(px + a, py + b, w, h);
      g.fillStyle = 'rgba(255,255,255,0.07)';
      g.fillRect(px + a, py + b, w, px1); g.fillRect(px + a, py + b, px1, h);
      g.fillStyle = 'rgba(0,0,0,0.22)';
      g.fillRect(px + a, py + b + h - px1, w, px1);
    };
    const inner = ts - gap * 2;
    switch (T.floorStyle) {
      case 'plank': // breda golvbrädor
        for (let r = 0; r < 3; r++) {
          const k = hash(Math.floor((x + r * 2) / 3), y * 3 + r), h = ts / 3;
          g.fillStyle = c(k * 5 - 2, 0, k * 8); g.fillRect(px, py + r * h, S, h - px1 * 0.6);
          g.fillStyle = 'rgba(255,255,255,0.05)'; g.fillRect(px, py + r * h, S, px1 * 0.6);
          g.fillStyle = 'rgba(0,0,0,0.16)'; g.fillRect(px + ts * k * 0.5, py + r * h + h * (0.3 + k * 0.4), ts * 0.45, px1 * 0.5);
          if ((x + r * 2) % 3 === 0) { g.fillStyle = 'rgba(0,0,0,0.5)'; g.fillRect(px, py + r * h, px1, h); }
        }
        return;
      case 'plate': // nitade metallplåtar, två rutor breda
        plate(x % 2 ? 0 : gap, gap, ts - gap + 0.5, inner, (Math.floor(x / 2) + y) % 2 ? 2 : -1);
        g.fillStyle = 'rgba(255,235,190,0.28)';
        for (const b of [0.14, 0.86]) { g.beginPath(); g.arc(px + ts * (x % 2 ? 0.86 : 0.14), py + ts * b, ts * 0.035, 0, Math.PI * 2); g.fill(); }
        if (v > 0.9) { g.fillStyle = 'rgba(0,0,0,0.35)'; for (let k = 0; k < 4; k++) g.fillRect(px + ts * 0.28, py + ts * (0.26 + k * 0.14), ts * 0.44, ts * 0.06); }
        return;
      case 'check': // schackrutig marmor med ådror
        plate(gap * 0.5, gap * 0.5, ts - gap, ts - gap, (x + y) % 2 ? 5 : -5);
        g.strokeStyle = `rgba(${T.edge},0.09)`; g.lineWidth = px1;
        g.beginPath(); g.moveTo(px + ts * v, py + gap); g.quadraticCurveTo(px + ts * v2, py + ts * 0.5, px + ts * hash(y, x), py + ts - gap); g.stroke();
        return;
      case 'grate': // svart sten i snett mönster med glöd i fogarna
        g.fillStyle = c(0); g.fillRect(px, py, S, S);
        g.strokeStyle = 'rgba(0,0,0,0.5)'; g.lineWidth = px1 * 1.6;
        g.beginPath(); g.moveTo(px, py + ts / 2); g.lineTo(px + ts / 2, py); g.lineTo(px + ts, py + ts / 2); g.lineTo(px + ts / 2, py + ts); g.closePath(); g.stroke();
        g.fillStyle = `rgba(255,255,255,${0.015 + v * 0.03})`; g.fill();
        if (v > 0.8) { g.strokeStyle = `rgba(255,110,40,${0.2 + v2 * 0.25})`; g.lineWidth = px1; g.beginPath(); g.moveTo(px + ts / 2, py + ts); g.lineTo(px + (v2 > 0.5 ? ts : 0), py + ts / 2); g.stroke(); }
        return;
      case 'hex': { // sexkantiga plattor, varannan rad förskjuten
        g.fillStyle = c(0); g.fillRect(px, py, S, S);
        const o = y % 2 ? 0.5 : 0, at = (a, b) => [px + ts * a, py + ts * b];
        g.fillStyle = `rgba(255,255,255,${(hash(x + (y % 2), y) * 0.045).toFixed(3)})`; g.fillRect(px + ts * o, py + ts * 0.2, ts * (o ? 0.5 : 1), ts * 0.6);
        g.strokeStyle = T.joint; g.lineWidth = px1 * 1.5;
        g.beginPath(); g.moveTo(...at(o, 0.2)); g.lineTo(...at(o, 0.8));
        if (o) { g.moveTo(...at(0, 0)); g.lineTo(...at(0.5, 0.2)); g.lineTo(...at(1, 0)); g.moveTo(...at(0, 1)); g.lineTo(...at(0.5, 0.8)); g.lineTo(...at(1, 1)); }
        else { g.moveTo(...at(0, 0.2)); g.lineTo(...at(0.5, 0)); g.lineTo(...at(1, 0.2)); g.moveTo(...at(0, 0.8)); g.lineTo(...at(0.5, 1)); g.lineTo(...at(1, 0.8)); }
        g.stroke();
        return;
      }
      case 'herring': // fiskbensparkett eller tegel på högkant
        g.save(); g.beginPath(); g.rect(px, py, S, S); g.clip();
        for (let i = -1; i < 4; i++) for (const d of [1, -1]) {
          const k = hash(x * 4 + i, y * 2 + d);
          g.fillStyle = c(k * 5 - 2.5 + d); g.beginPath();
          const a = d > 0 ? px : px + ts, m = px + ts / 2, b = py + ts * (i / 3 + 0.33);
          g.moveTo(a, b); g.lineTo(m, b - ts * 0.33); g.lineTo(m, b - ts * 0.33 + ts * 0.3); g.lineTo(a, b + ts * 0.3); g.closePath(); g.fill();
        }
        g.restore();
        return;
      case 'snow': // packad snö eller aska med mjuka drivor
        g.fillStyle = c(0); g.fillRect(px, py, S, S);
        g.fillStyle = `rgba(255,255,255,${(0.02 + n * 0.05).toFixed(3)})`; g.fillRect(px, py, S, S);
        for (let i = 0; i < 3; i++) { const a = hash(x * 3 + i, y), b = hash(i * 5, x + y * 3); g.fillStyle = i % 2 ? 'rgba(0,0,0,0.07)' : 'rgba(255,255,255,0.06)'; g.beginPath(); g.ellipse(px + ts * (0.25 + a * 0.5), py + ts * (0.2 + b * 0.6), ts * 0.24, ts * 0.07, 0, 0, Math.PI * 2); g.fill(); }
        return;
      case 'carpet': // vävd matta med romber
        g.fillStyle = c(0); g.fillRect(px, py, S, S);
        g.fillStyle = c((x + y) % 2 ? 4 : -2, 4); g.beginPath(); g.moveTo(px + ts / 2, py + ts * 0.12); g.lineTo(px + ts * 0.88, py + ts / 2); g.lineTo(px + ts / 2, py + ts * 0.88); g.lineTo(px + ts * 0.12, py + ts / 2); g.closePath(); g.fill();
        g.strokeStyle = `rgba(${T.edge},0.1)`; g.lineWidth = px1; g.stroke();
        g.fillStyle = 'rgba(0,0,0,0.1)'; for (let i = 0; i < 5; i++) g.fillRect(px, py + ts * i * 0.2, S, px1);
        return;
      case 'grass': { // mossa och gräs mellan gamla trampstenar
        g.fillStyle = c(0); g.fillRect(px, py, S, S);
        if (v > 0.5) { g.fillStyle = `hsl(90,8%,${22 + v2 * 5}%)`; g.beginPath(); g.ellipse(px + ts * 0.5, py + ts * 0.5, ts * (0.28 + v2 * 0.12), ts * (0.22 + v * 0.1), v2 * 3, 0, Math.PI * 2); g.fill(); g.strokeStyle = 'rgba(0,0,0,0.3)'; g.lineWidth = px1; g.stroke(); }
        g.lineWidth = px1;
        for (let i = 0; i < 7; i++) {
          const a = hash(x * 7 + i, y * 3), b = hash(x * 3, y * 7 + i);
          g.strokeStyle = `hsla(${95 + a * 35},38%,${24 + b * 14}%,0.7)`;
          g.beginPath(); g.moveTo(px + ts * a, py + ts * (0.15 + b * 0.8)); g.lineTo(px + ts * (a + (b - 0.5) * 0.12), py + ts * (0.02 + b * 0.8)); g.stroke();
        }
        if (v2 > 0.93) { g.fillStyle = v > 0.5 ? '#d88ab4' : '#e6d98a'; g.beginPath(); g.arc(px + ts * 0.25, py + ts * 0.3, ts * 0.045, 0, Math.PI * 2); g.fill(); }
        return;
      }
      case 'ice': // blank is med sprickor och frost
        g.fillStyle = lin(px, py, px + ts, py + ts, [[0, c(5)], [0.5, c(0)], [1, c(3)]]); g.fillRect(px, py, S, S);
        g.strokeStyle = 'rgba(225,245,255,0.14)'; g.lineWidth = px1;
        g.beginPath(); g.moveTo(px, py + ts * hash(x, y * 3)); g.lineTo(px + ts * (0.3 + v * 0.4), py + ts * (0.3 + v2 * 0.4)); g.lineTo(px + S, py + ts * hash(x + 1, y * 3));
        if (v > 0.6) { g.moveTo(px + ts * (0.3 + v * 0.4), py + ts * (0.3 + v2 * 0.4)); g.lineTo(px + ts * v2, py + S); }
        g.stroke();
        g.fillStyle = 'rgba(255,255,255,0.07)'; g.beginPath(); g.moveTo(px + ts * 0.1, py + ts * 0.5); g.lineTo(px + ts * 0.5, py + ts * 0.1); g.lineTo(px + ts * 0.6, py + ts * 0.1); g.lineTo(px + ts * 0.1, py + ts * 0.6); g.fill();
        return;
      case 'mosaic': { // stora solhällar: cirklar över 2 × 2 rutor
        plate(gap * 0.5, gap * 0.5, ts - gap, ts - gap, 0);
        const ox = x % 2 ? px : px + ts, oy = y % 2 ? py : py + ts;
        g.save(); g.beginPath(); g.rect(px, py, S, S); g.clip();
        for (const [r, a] of [[0.78, 0.13], [0.42, 0.1]]) { g.strokeStyle = `rgba(255,200,120,${a})`; g.lineWidth = ts * 0.05; g.beginPath(); g.arc(ox, oy, ts * r, 0, Math.PI * 2); g.stroke(); }
        g.restore();
        return;
      }
    }
    plate(gap, gap, inner, inner, 0);
    // Små ojämnheter i stenen
    for (let i = 0; i < 5; i++) {
      const a = hash(x * 5 + i, y * 11 + i * 3);
      g.fillStyle = a > 0.5 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.09)';
      const s = ts * (0.04 + a * 0.06);
      g.fillRect(px + ts * (0.12 + hash(i, x + y) * 0.7), py + ts * (0.12 + hash(y, i + x) * 0.7), s, s);
    }
  }

  draw(sim, o = {}) {
    // pass2 = andra halvan av en delad skärm: samma bildruta, så ingenting ska röra sig en gång till
    const ctx = this.ctx, dt = o.pass2 ? 0 : o.dt || 0.016;
    this.t += dt;
    this.lastDt = dt;
    const ts = this.ts, d = this.dpr;
    ctx.setTransform(d, 0, 0, d, 0, 0);
    this.domLayer = o.layer ?? null;
    if (o.layer == null) {
      this.hideLayers();
      this.buildStatic(sim);
      ctx.fillStyle = this.theme.bg;
      ctx.fillRect(0, 0, this.vw, this.vh);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(this.staticC, this.ox, this.oy, sim.w * ts, sim.h * ts);
    }
    this.drawTorches(ctx);

    // Skuggolv som lyses upp
    for (let y = 0; y < sim.h; y++) for (let x = 0; x < sim.w; x++) {
      if (sim.tiles[y][x] === ':' && (sim.lit(x, y) || o.editor)) this.ghostTile(ctx, x, y, o.editor ? 0.45 : 1);
    }
    for (const b of sim.bridges) {
      const left = b.until - sim.time;
      const a = left < 1.5 ? (Math.sin(this.t * 20) > 0 ? 0.9 : 0.35) : 0.9;
      for (const [x, y] of b.tiles) this.bridgeTile(ctx, x, y, a);
    }
    if (o.bridgePreview) for (const [x, y] of o.bridgePreview) this.bridgeTile(ctx, x, y, 0.25);
    // Utgångarnas sken och små ljuspartiklar som stiger
    const pulse = 0.5 + 0.5 * Math.sin(this.t * 2.5);
    for (let y = 0; y < sim.h; y++) for (let x = 0; x < sim.w; x++) {
      if (this.lite || sim.tiles[y][x] !== 'E') continue;
      const [sx, sy] = this.toScreen(x + 0.5, y + 0.5);
      if (sx < -ts || sy < -ts || sx > this.vw + ts || sy > this.vh + ts) continue;
      this.glowAt(ctx, sx, sy, ts * 0.6, '255,211,107', 0.22 + pulse * 0.18, [[0, 1], [1, 0]]);
      for (let k = 0; k < 3; k++) {
        const ph = (this.t * 0.45 + hash(x + k, y) ) % 1;
        ctx.fillStyle = `rgba(255,225,150,${(1 - ph) * 0.8})`;
        const r = Math.max(1, ts * 0.035 * (1 - ph * 0.5));
        ctx.beginPath(); ctx.arc(sx + (hash(x, y + k) - 0.5) * ts * 0.6 + Math.sin(this.t * 2 + k) * ts * 0.04, sy + ts * 0.25 - ph * ts * 0.9, r, 0, Math.PI * 2); ctx.fill();
      }
    }

    // Objekt: platta saker först, sedan stående
    const flat = [], tall = [];
    for (const e of sim.ents) {
      if (e.removed || (e.type === 'shard' && e.taken)) continue;
      (FLAT.has(e.type) || (e.type === 'pillar' && !e.up) ? flat : tall).push(e);
    }
    for (const e of flat) this.drawEnt(ctx, sim, e, o, dt);
    if (!o.editor) this.drawTraces(ctx, sim);
    tall.sort((a, b) => a.y - b.y);
    for (const e of tall) this.drawEnt(ctx, sim, e, o, dt);
    if (o.editor) for (const s of o.spawns || []) this.drawPlayer(ctx, { role: s.role, x: s.x + 0.5, y: s.y + 0.5, dir: [0, 1], alive: true, lantern: false }, 0, false);

    // Tråden mellan spelarna
    if (!o.editor && !(sim.scene || sim.level).dark) this.drawThread(ctx, sim, o, dt);

    // Laser
    for (const b of sim.beams) this.drawBeam(ctx, b.pts);

    // Spelare
    if (!o.editor) {
      sim.players.forEach((p, i) => {
        if (!p.alive || sim.swallowed?.(p)) return; // i magen på en reliklåda syns ingen
        const pos = i === o.me ? { x: p.x, y: p.y } : this.smooth('p' + i, p.x, p.y, dt, o.smoothRate || 22);
        this.drawPlayer(ctx, { ...p, x: pos.x, y: pos.y, faded: p.ghost > sim.time, masked: p.mask > sim.time, load: p.carry && sim.ents.find((e) => e.id === p.carry) }, i, i === o.me);
        const left = Math.max(p.ghost || 0, p.mask || 0) - sim.time;
        if (left > 0) this.timerArc(ctx, ...this.toScreen(pos.x, pos.y), ts * 0.6, left / 3, p.mask > sim.time ? COLORS.ask : '#cfeaff');
        // Skyddad mot skuggor och bossar en stund efter ett fall
        if (p.safe > sim.time) this.timerArc(ctx, ...this.toScreen(pos.x, pos.y), ts * 0.52, (p.safe - sim.time) / 2.5, '#fff3cf');
      });
    }

    for (const a of o.aims || []) this.drawAim(ctx, a.x, a.y, a.color, a.path);

    if ((sim.scene || sim.level).dark && !o.editor) { this.drawDark(ctx, sim, o); this.drawThread(ctx, sim, o, dt); }
    this.drawFx(ctx, dt);
    if (!o.editor) {
      if (!this.lite) this.drawGlow(ctx, sim, o);
      if (!o.noMotes) this.drawMotes(ctx, sim, dt, (sim.scene || sim.level).dark);
      if (!o.noVignette) this.drawVignette(ctx);
    }
    if (o.editor && o.drawEditor) o.drawEditor(ctx, this);
    for (const pg of o.pings || []) this.drawPing(ctx, pg);
    // Bubblor ovanför spelarna ritas sist så att mörkret inte döljer dem
    if (!o.editor) sim.players.forEach((p, i) => {
      if (!p.alive) return;
      const pos = i === o.me ? p : this.disp.get('p' + i) || p;
      this.drawLabels(ctx, pos, i, i === o.me, o.emotes?.[i], p.role);
    });
  }

  // Novas eko och hennes märke på golvet
  drawTraces(ctx, sim) {
    const ts = this.ts, r = PLAYER_R * ts;
    for (const p of sim.players) if (p.mark) {
      const [sx, sy] = this.toScreen(p.mark[0] + 0.5, p.mark[1] + 0.5), u = ts * (0.3 + 0.03 * Math.sin(this.t * 3));
      ctx.strokeStyle = COLORS.nova; ctx.lineWidth = Math.max(1.5, ts * 0.05);
      ctx.beginPath(); ctx.ellipse(sx, sy + ts * 0.12, u * 1.25, u * 0.8, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.fillStyle = COLORS.nova; // bokmärket, samma form som på knappen
      ctx.beginPath(); ctx.moveTo(sx - u * 0.45, sy - u * 0.95); ctx.lineTo(sx + u * 0.45, sy - u * 0.95); ctx.lineTo(sx + u * 0.45, sy + u * 0.55); ctx.lineTo(sx, sy + u * 0.15); ctx.lineTo(sx - u * 0.45, sy + u * 0.55); ctx.closePath(); ctx.fill();
    }
    for (const e of sim.echoes) {
      const [sx, sy] = this.toScreen(e.x + 0.5, e.y + 0.5), left = e.until - sim.time, rk = r / ts;
      const c = this.sprite('echo', rk * 3, rk * 3, (g, s) => { g.translate(0, rk * s * 0.1); this.paintBody(g, rk * s, s, true, 0, 1, false, '#ffd99a', '#c58a3c'); });
      const a = left < 1.5 ? 0.3 + 0.2 * Math.sin(this.t * 18) : 0.5 + 0.08 * Math.sin(this.t * 4);
      this.put(ctx, c, 'echo', sx, sy + r * 0.85, r * 3, r * 3, 0, 1, 1, 0, -r * 0.95, a);
      this.timerArc(ctx, sx, sy, ts * 0.52, left / 8, COLORS.nova);
    }
  }

  ghostTile(ctx, x, y, a) {
    const ts = this.ts;
    const [sx, sy] = this.toScreen(x, y);
    const c = this.sprite('ghost', 1, 1, (g, s) => {
      const o = -s / 2;
      const gr = g.createLinearGradient(o, o, o + s, o + s);
      gr.addColorStop(0, 'rgba(150,130,255,0.55)');
      gr.addColorStop(1, 'rgba(90,70,200,0.45)');
      g.fillStyle = gr;
      g.fillRect(o + 1, o + 1, s - 2, s - 2);
      g.strokeStyle = 'rgba(210,200,255,0.7)';
      g.lineWidth = Math.max(1, s * 0.04);
      g.strokeRect(o + s * 0.08, o + s * 0.08, s * 0.84, s * 0.84);
    });
    this.put(ctx, c, 'ghost', sx + ts / 2, sy + ts / 2, ts, ts, 0, 1, 1, 0, 0, a);
  }

  bridgeTile(ctx, x, y, a) {
    const ts = this.ts;
    const [sx, sy] = this.toScreen(x, y);
    const c = this.sprite('bridge', 1, 1, (g, s) => {
      const o = -s / 2;
      g.fillStyle = 'rgba(90,230,255,0.35)';
      g.fillRect(o, o + s * 0.08, s, s * 0.84);
      g.strokeStyle = COLORS.bridge;
      g.lineWidth = Math.max(1, s * 0.05);
      for (let i = 0; i < 4; i++) {
        const yy = o + s * (0.2 + i * 0.2);
        g.beginPath(); g.moveTo(o + 2, yy); g.lineTo(o + s - 2, yy); g.stroke();
      }
    });
    this.put(ctx, c, 'bridge', sx + ts / 2, sy + ts / 2, ts, ts, 0, 1, 1, 0, 0, a);
  }

  pips(ctx, sx, sy, chans) {
    const ts = this.ts, r = Math.max(2.5, ts * 0.085);
    chans.forEach((ch, i) => {
      const [color, shape] = channel(ch), x = sx - (chans.length - 1) * r * 1.3 + i * r * 2.6;
      ctx.fillStyle = color;
      ctx.beginPath();
      if (shape === 'circle') ctx.arc(x, sy, r, 0, Math.PI * 2);
      else if (shape === 'square') ctx.rect(x - r * 0.9, sy - r * 0.9, r * 1.8, r * 1.8);
      else if (shape === 'triangle') { ctx.moveTo(x, sy - r * 1.15); ctx.lineTo(x + r * 1.15, sy + r * 0.9); ctx.lineTo(x - r * 1.15, sy + r * 0.9); ctx.closePath(); }
      else { ctx.moveTo(x, sy - r * 1.25); ctx.lineTo(x + r * 1.25, sy); ctx.lineTo(x, sy + r * 1.25); ctx.lineTo(x - r * 1.25, sy); ctx.closePath(); }
      ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.6)';
      ctx.lineWidth = 1;
      ctx.stroke();
    });
  }

  channelColor(ch) { return channelColor(ch); }

  timerArc(ctx, sx, sy, r, frac, color) {
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(2, this.ts * 0.06);
    ctx.beginPath();
    ctx.arc(sx, sy, r, -Math.PI / 2, -Math.PI / 2 + Math.PI * 2 * Math.max(0, Math.min(1, frac)));
    ctx.stroke();
  }

  drawEnt(ctx, sim, e, o, dt) {
    const ts = this.ts;
    let ex = e.x, ey = e.y;
    if (e.type === 'block' || e.type === 'crate' || e.type === 'golem') { const p = this.smooth('e' + e.id, e.x, e.y, dt, 22); ex = p.x; ey = p.y; }
    const [sx, sy] = this.toScreen(ex, ey);
    const cx = sx + ts / 2, cy = sy + ts / 2;
    const frozen = sim.frozen(e);
    // Förritad bild av objektets fasta delar, centrerad på rutan (ritkoden får en egen ruta med origo i mitten)
    const S = (key, paint, a = 1) => {
      const c = this.sprite(key, 2, 2, (g, s) => paint(g, -s / 2, -s / 2, s, 0, 0));
      this.put(ctx, c, key, cx, cy, ts * 2, ts * 2, 0, 1, 1, 0, 0, a);
    };
    ctx.imageSmoothingEnabled = true;
    switch (e.type) {
      case 'plate': {
        if (e.well) { drawWell(this, ctx, e, cx, cy, sim); break; }
        if (e.vent) { drawVent(this, ctx, e, cx, cy); break; }
        if (e.heart) { drawHeart(this, ctx, e, cx, cy); break; }
        const col = channelColor(e.out);
        const down = e.pressed ? ts * 0.03 : 0;
        S(`plate:${e.pressed ? 1 : 0}:${e.out}:${e.heavy ? 1 : 0}`, (ctx, sx, sy, ts, cx, cy) => {
          const down = e.pressed ? ts * 0.03 : 0;
          // Infälld ram
          ctx.fillStyle = 'rgba(0,0,10,0.5)';
          ctx.beginPath(); ctx.roundRect(sx + ts * 0.1, sy + ts * 0.1, ts * 0.8, ts * 0.8, ts * 0.12); ctx.fill();
          // Själva plattan, som sjunker lite när den trycks ner
          const pg = ctx.createLinearGradient(sx, sy + ts * 0.14, sx, sy + ts * 0.86);
          pg.addColorStop(0, e.pressed ? '#5b5f86' : '#7a80ad'); pg.addColorStop(1, e.pressed ? '#3a3d5c' : '#4a4f78');
          ctx.fillStyle = pg;
          ctx.beginPath(); ctx.roundRect(sx + ts * 0.15, sy + ts * 0.15 + down, ts * 0.7, ts * (e.pressed ? 0.67 : 0.62), ts * 0.1); ctx.fill();
          if (!e.pressed) { ctx.fillStyle = '#2e3150'; ctx.fillRect(sx + ts * 0.17, sy + ts * 0.76, ts * 0.66, ts * 0.08); }
          ctx.strokeStyle = e.pressed ? col : 'rgba(200,210,255,0.25)';
          ctx.lineWidth = Math.max(1.5, ts * 0.05);
          if (e.pressed) { ctx.shadowColor = col; ctx.shadowBlur = ts * 0.4; }
          ctx.beginPath(); ctx.roundRect(sx + ts * 0.22, sy + ts * 0.22 + down, ts * 0.56, ts * 0.5, ts * 0.08); ctx.stroke();
          ctx.shadowBlur = 0;
          if (e.heavy) {
            // Järnhörn med nitar: för tung för en spelare, här ska en sten, låda eller staty stå
            for (const [a, b] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
              const x = sx + ts * (a ? 0.97 : 0.03), y = sy + ts * (b ? 0.97 : 0.03), u = a ? -ts : ts, v = b ? -ts : ts;
              ctx.fillStyle = '#b9bfd0'; ctx.strokeStyle = 'rgba(8,9,22,0.85)'; ctx.lineWidth = Math.max(1, ts * 0.03);
              ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + u * 0.34, y); ctx.lineTo(x + u * 0.34, y + v * 0.12); ctx.lineTo(x + u * 0.12, y + v * 0.12); ctx.lineTo(x + u * 0.12, y + v * 0.34); ctx.lineTo(x, y + v * 0.34); ctx.closePath(); ctx.fill(); ctx.stroke();
              ctx.fillStyle = '#4a4f66'; ctx.beginPath(); ctx.arc(x + u * 0.065, y + v * 0.065, ts * 0.03, 0, Math.PI * 2); ctx.fill();
            }
          }
        });
        this.pips(ctx, cx, cy - ts * 0.03 + down, [e.out]);
        // Efterslag: en streckad ring visar att den står kvar en stund, och ringen töms när man klivit av
        if (e.linger > 0) {
          const left = e.pressed ? 1 : (e.until - sim.time) / e.linger;
          ctx.globalAlpha = 0.45; ctx.strokeStyle = '#dfe6ff'; ctx.lineWidth = Math.max(1.5, ts * 0.045); ctx.setLineDash([ts * 0.09, ts * 0.09]);
          ctx.beginPath(); ctx.arc(cx, cy, ts * 0.46, 0, Math.PI * 2); ctx.stroke();
          ctx.setLineDash([]); ctx.globalAlpha = 1;
          if (left > 0) this.timerArc(ctx, cx, cy, ts * 0.46, left, '#dfe6ff');
        }
        break;
      }
      case 'glyph': {
        // Stentavla på muren. Tecknet syns bara när någon håller ljuset tänt.
        const col = e.role ? roleColor(e.role) : '#ffe2a0';
        S(`glyph:${e.seen ? e.sym : '-'}:${e.n}:${e.role}`, (g, sx, sy, ts, cx, cy) => {
          g.fillStyle = '#12142a';
          g.beginPath(); g.roundRect(sx + ts * 0.08, sy + ts * 0.06, ts * 0.84, ts * 0.88, ts * 0.12); g.fill();
          g.strokeStyle = e.seen ? col : '#4a4f78'; g.lineWidth = Math.max(1, ts * 0.045); g.stroke();
          if (e.seen) { g.shadowColor = col; g.shadowBlur = ts * 0.3; symbol(g, e.sym, cx, cy - ts * 0.1, ts * 0.25, col); g.shadowBlur = 0; }
          dots(g, e.n, cx, sy + ts * (e.n > 4 ? 0.74 : 0.8), ts * 0.05, e.seen ? '#f4f1ff' : '#6b7099');
        });
        break;
      }
      case 'chime': {
        const col = roleColor(e.role);
        S(`chime:${e.sym}:${e.role}:${e.lit ? 1 : 0}`, (g, sx, sy, ts, cx, cy) => {
          g.fillStyle = 'rgba(0,0,10,0.5)';
          g.beginPath(); g.arc(cx, cy, ts * 0.45, 0, Math.PI * 2); g.fill();
          const gr = g.createRadialGradient(cx, cy - ts * 0.1, 0, cx, cy, ts * 0.42);
          gr.addColorStop(0, e.lit ? col : '#4b5078'); gr.addColorStop(1, e.lit ? '#2b2e4c' : '#25283f');
          g.fillStyle = gr;
          g.beginPath(); g.arc(cx, cy, ts * 0.4, 0, Math.PI * 2); g.fill();
          g.strokeStyle = col; g.lineWidth = Math.max(1.5, ts * 0.06); g.stroke();
          symbol(g, e.sym, cx, cy, ts * 0.22, e.lit ? '#fffdf2' : col);
        });
        break;
      }
      case 'crack': {
        if (e.done) { S('crackDone', (g, sx, sy, ts) => { g.strokeStyle = COLORS.gold; g.lineWidth = Math.max(1.5, ts * 0.05); g.strokeRect(sx + ts * 0.12, sy + ts * 0.12, ts * 0.76, ts * 0.76); }); break; }
        const v = (e.x * 7 + e.y * 3) % 3;
        S('crackPit', (g, sx, sy, ts) => {
          g.fillStyle = '#04050c'; g.fillRect(sx, sy, ts, ts);
          g.strokeStyle = 'rgba(126,200,255,0.28)'; g.lineWidth = Math.max(1, ts * 0.03); g.setLineDash([ts * 0.12, ts * 0.1]);
          g.strokeRect(sx + ts * 0.14, sy + ts * 0.14, ts * 0.72, ts * 0.72); g.setLineDash([]);
        });
        const a = this.smooth('cr' + e.id, e.on && !e.gone ? 1 : 0, 0, dt, 12).x;
        if (a > 0.02) S('crack:' + v, (g, sx, sy, ts, cx, cy) => {
          const gr = g.createLinearGradient(sx, sy, sx + ts, sy + ts);
          gr.addColorStop(0, '#a9b6dc'); gr.addColorStop(1, '#6c78a6');
          g.fillStyle = gr; g.beginPath(); g.roundRect(sx + ts * 0.05, sy + ts * 0.05, ts * 0.9, ts * 0.9, ts * 0.08); g.fill();
          g.strokeStyle = '#2a3050'; g.lineWidth = Math.max(1, ts * 0.035);
          const k = [0.1, -0.12, 0.02][v] * ts;
          g.beginPath(); g.moveTo(sx + ts * 0.08, sy + ts * 0.3); g.lineTo(cx + k, cy - ts * 0.06); g.lineTo(sx + ts * 0.92, sy + ts * 0.22);
          g.moveTo(cx + k, cy - ts * 0.06); g.lineTo(cx - k, sy + ts * 0.92); g.moveTo(cx, cy + ts * 0.2); g.lineTo(sx + ts * 0.9, sy + ts * 0.74); g.stroke();
        }, a);
        break;
      }
      case 'mist': {
        if (e.clear && !e.fake) break;
        const show = this.smooth('mi' + e.id, e.on || e.clear || o.editor ? 1 : 0, 0, dt, 9).x, v = (e.x + e.y * 2) % 3;
        if (show > 0.02 && e.fake && !e.clear) S('mistBad', (g, sx, sy, ts) => {
          g.fillStyle = '#070512'; g.fillRect(sx, sy, ts, ts);
          g.strokeStyle = 'rgba(255,90,110,0.5)'; g.lineWidth = Math.max(1, ts * 0.035); g.strokeRect(sx + ts * 0.16, sy + ts * 0.16, ts * 0.68, ts * 0.68);
        }, show);
        else if (show > 0.02 && !e.fake) S('mistGood', (g, sx, sy, ts) => {
          g.fillStyle = 'rgba(120,255,190,0.2)'; g.beginPath(); g.roundRect(sx + ts * 0.06, sy + ts * 0.06, ts * 0.88, ts * 0.88, ts * 0.1); g.fill();
          g.strokeStyle = 'rgba(160,255,210,0.8)'; g.lineWidth = Math.max(1, ts * 0.04); g.stroke();
        }, show);
        if (e.clear || show > 0.98) break;
        S('mist:' + v, (g, sx, sy, ts) => {
          g.save(); g.beginPath(); g.rect(sx, sy, ts, ts); g.clip();
          g.fillStyle = '#4d5378'; g.fillRect(sx, sy, ts, ts);
          for (let i = 0; i < 6; i++) {
            const px = sx + ts * hash(i + v, 3), py = sy + ts * hash(5, i * 3 + v), gr = g.createRadialGradient(px, py, 0, px, py, ts * (0.3 + hash(i, v) * 0.25));
            gr.addColorStop(0, 'rgba(196,204,245,0.5)'); gr.addColorStop(1, 'rgba(196,204,245,0)');
            g.fillStyle = gr; g.fillRect(sx, sy, ts, ts);
          }
          g.restore();
        }, (1 - show) * (0.9 + 0.08 * Math.sin(this.t * 1.5 + e.x + e.y)));
        break;
      }
      case 'spike': {
        // Spetsarna tittar fram strax innan de far upp
        const up = sim.spikeUp(e), soon = !up && !e.safe && e.period && sim.spikeUp(e, sim.time + 0.45);
        const k = Math.round(this.smooth('sp' + e.id, up || o.editor ? 1 : soon ? 0.22 : 0, 0, dt, 26).x * 6);
        const holes = [[0.28, 0.4], [0.72, 0.4], [0.28, 0.82], [0.72, 0.82]];
        S('spikeHoles', (g, sx, sy, ts) => {
          g.fillStyle = 'rgba(0,0,10,0.35)'; g.fillRect(sx + ts * 0.04, sy + ts * 0.04, ts * 0.92, ts * 0.92);
          g.fillStyle = '#05060f';
          for (const [a, b] of holes) { g.beginPath(); g.ellipse(sx + ts * a, sy + ts * b, ts * 0.11, ts * 0.06, 0, 0, Math.PI * 2); g.fill(); }
        });
        if (k) S('spike:' + k, (g, sx, sy, ts) => {
          const hh = (k / 6) * ts * 0.4;
          for (const [a, b] of holes) {
            const x = sx + ts * a, y = sy + ts * b, gr = g.createLinearGradient(x - ts * 0.08, 0, x + ts * 0.08, 0);
            gr.addColorStop(0, '#f2f5ff'); gr.addColorStop(1, '#78809f');
            g.fillStyle = gr; g.beginPath(); g.moveTo(x - ts * 0.09, y); g.lineTo(x, y - hh); g.lineTo(x + ts * 0.09, y); g.closePath(); g.fill();
            if (k > 2) { g.fillStyle = '#ff4d62'; g.beginPath(); g.moveTo(x - ts * 0.04, y - hh * 0.6); g.lineTo(x, y - hh); g.lineTo(x + ts * 0.04, y - hh * 0.6); g.closePath(); g.fill(); }
          }
        });
        break;
      }
      case 'veil': {
        const who = e.now || e.role, rgb = hexRgb(roleColor(who));
        S('veil:' + who, (g, sx, sy, ts) => {
          const gr = g.createLinearGradient(0, sy, 0, sy + ts);
          gr.addColorStop(0, `rgba(${rgb},0.62)`); gr.addColorStop(1, `rgba(${rgb},0.3)`);
          g.fillStyle = gr; g.fillRect(sx, sy, ts, ts);
          g.strokeStyle = `rgba(${rgb},0.95)`; g.lineWidth = Math.max(1, ts * 0.05); g.strokeRect(sx + ts * 0.05, sy + ts * 0.05, ts * 0.9, ts * 0.9);
          // Ett märke per färg gör att det går att se skillnad även utan färgseende: trekant för Nova, fyrkant för Ask
          g.fillStyle = 'rgba(10,10,25,0.55)';
          g.beginPath();
          if (who === 'nova') { g.moveTo(sx + ts * 0.5, sy + ts * 0.24); g.lineTo(sx + ts * 0.74, sy + ts * 0.7); g.lineTo(sx + ts * 0.26, sy + ts * 0.7); g.closePath(); }
          else g.rect(sx + ts * 0.3, sy + ts * 0.3, ts * 0.4, ts * 0.4);
          g.fill();
        }, 0.82 + 0.14 * Math.sin(this.t * 2.2 + e.x * 1.3 + e.y));
        break;
      }
      case 'portal': {
        const col = pairColor(e.pair);
        S(`portal:${e.pair}:${e.open ? 1 : 0}`, (g, sx, sy, ts, cx, cy) => {
          const gr = g.createRadialGradient(cx, cy, 0, cx, cy, ts * 0.44);
          gr.addColorStop(0, e.open ? '#ffffff' : '#20233c'); gr.addColorStop(0.35, e.open ? col : '#191b30'); gr.addColorStop(1, '#0a0b1a');
          g.fillStyle = gr; g.beginPath(); g.arc(cx, cy, ts * 0.44, 0, Math.PI * 2); g.fill();
          g.strokeStyle = col; g.globalAlpha = e.open ? 1 : 0.4; g.lineWidth = Math.max(2, ts * 0.08); g.stroke(); g.globalAlpha = 1;
          g.font = `800 ${Math.round(ts * 0.4)}px system-ui`; g.textAlign = 'center'; g.textBaseline = 'middle';
          g.lineWidth = ts * 0.1; g.strokeStyle = '#0a0b1a'; g.lineJoin = 'round';
          g.strokeText(e.pair, cx, cy + ts * 0.02); g.fillStyle = e.open ? '#fff' : '#8a8fb8'; g.fillText(e.pair, cx, cy + ts * 0.02);
        });
        if (e.open) {
          ctx.strokeStyle = col; ctx.lineWidth = Math.max(1, ts * 0.045);
          for (let i = 0; i < 3; i++) { const a = this.t * 2.4 + (i * Math.PI * 2) / 3; ctx.beginPath(); ctx.arc(cx, cy, ts * 0.33, a, a + 0.9); ctx.stroke(); }
        } else if (e.needs.length) this.pips(ctx, cx, sy + ts * 0.86, e.needs);
        break;
      }
      case 'dial': {
        S(`dial:${e.n}`, (g, sx, sy, ts, cx) => {
          g.fillStyle = 'rgba(0,0,10,0.4)'; g.beginPath(); g.ellipse(cx, sy + ts * 0.94, ts * 0.36, ts * 0.08, 0, 0, Math.PI * 2); g.fill();
          const gr = g.createLinearGradient(sx, 0, sx + ts, 0); gr.addColorStop(0, '#8c6a3a'); gr.addColorStop(1, '#4d3920');
          g.fillStyle = gr; g.beginPath(); g.roundRect(sx + ts * 0.14, sy + ts * 0.5, ts * 0.72, ts * 0.45, ts * 0.08); g.fill();
          g.fillStyle = '#d9ac62'; g.beginPath(); g.arc(cx, sy + ts * 0.38, ts * 0.4, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#191a30'; g.beginPath(); g.arc(cx, sy + ts * 0.38, ts * 0.32, 0, Math.PI * 2); g.fill();
          dots(g, e.n, cx, sy + ts * 0.87, ts * 0.05, '#fff3cf');
        });
        const a = this.smooth('di' + e.id, 0, 0, dt, 12);
        if (a.sym !== undefined && a.sym !== e.sym) a.x = 1;
        a.sym = e.sym;
        ctx.save(); ctx.beginPath(); ctx.arc(cx, sy + ts * 0.38, ts * 0.31, 0, Math.PI * 2); ctx.clip();
        symbol(ctx, e.sym, cx, sy + ts * (0.38 + a.x * 0.5), ts * 0.21, sim.group(e).every((q) => q.sym === q.goal) ? '#9dffcf' : '#ffe2a0');
        ctx.restore();
        break;
      }
      case 'lamp': {
        const col = roleColor(e.role);
        S(`lamp:${e.on ? 1 : 0}:${e.role}`, (g, sx, sy, ts, cx) => {
          g.fillStyle = 'rgba(0,0,10,0.4)'; g.beginPath(); g.ellipse(cx, sy + ts * 0.94, ts * 0.32, ts * 0.08, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#3d4268'; g.beginPath(); g.moveTo(sx + ts * 0.24, sy + ts * 0.94); g.lineTo(sx + ts * 0.36, sy + ts * 0.56); g.lineTo(sx + ts * 0.64, sy + ts * 0.56); g.lineTo(sx + ts * 0.76, sy + ts * 0.94); g.fill();
          g.fillStyle = col; g.fillRect(sx + ts * 0.28, sy + ts * 0.74, ts * 0.44, ts * 0.09);
          const gr = g.createRadialGradient(cx, sy + ts * 0.34, 0, cx, sy + ts * 0.34, ts * 0.32);
          if (e.on) { gr.addColorStop(0, '#fffbe6'); gr.addColorStop(0.5, '#ffd873'); gr.addColorStop(1, '#e08a2c'); } else { gr.addColorStop(0, '#30344f'); gr.addColorStop(1, '#171930'); }
          if (e.on) { g.shadowColor = '#ffcf6b'; g.shadowBlur = ts * 0.4; }
          g.fillStyle = gr; g.beginPath(); g.arc(cx, sy + ts * 0.34, ts * 0.29, 0, Math.PI * 2); g.fill(); g.shadowBlur = 0;
          g.strokeStyle = col; g.lineWidth = Math.max(1.5, ts * 0.055); g.stroke();
        });
        if (sim.group(e).every((q) => q.on)) { ctx.strokeStyle = COLORS.gold; ctx.lineWidth = Math.max(1, ts * 0.04); ctx.beginPath(); ctx.arc(cx, sy + ts * 0.34, ts * 0.37, 0, Math.PI * 2); ctx.stroke(); }
        break;
      }
      case 'bell': {
        S('bell', (g, sx, sy, ts, cx) => {
          g.fillStyle = 'rgba(0,0,10,0.4)'; g.beginPath(); g.ellipse(cx, sy + ts * 0.93, ts * 0.4, ts * 0.08, 0, 0, Math.PI * 2); g.fill();
          g.strokeStyle = '#7d6040'; g.lineWidth = ts * 0.09;
          g.beginPath(); g.moveTo(sx + ts * 0.12, sy + ts * 0.94); g.lineTo(sx + ts * 0.12, sy + ts * 0.1); g.lineTo(sx + ts * 0.88, sy + ts * 0.1); g.lineTo(sx + ts * 0.88, sy + ts * 0.94); g.stroke();
          const gr = g.createLinearGradient(sx + ts * 0.25, 0, sx + ts * 0.75, 0); gr.addColorStop(0, '#ffe39a'); gr.addColorStop(1, '#b07a2a');
          g.fillStyle = gr; g.beginPath(); g.moveTo(sx + ts * 0.24, sy + ts * 0.72); g.quadraticCurveTo(sx + ts * 0.36, sy + ts * 0.58, sx + ts * 0.36, sy + ts * 0.38); g.quadraticCurveTo(cx, sy + ts * 0.08, sx + ts * 0.64, sy + ts * 0.38); g.quadraticCurveTo(sx + ts * 0.64, sy + ts * 0.58, sx + ts * 0.76, sy + ts * 0.72); g.closePath(); g.fill();
          g.beginPath(); g.arc(cx, sy + ts * 0.78, ts * 0.07, 0, Math.PI * 2); g.fill();
        });
        break;
      }
      case 'golem': {
        const col = roleColor(e.role);
        S('golem:' + e.role, (g, sx, sy, ts, cx) => {
          g.fillStyle = 'rgba(0,0,10,0.45)'; g.beginPath(); g.ellipse(cx, sy + ts * 0.94, ts * 0.38, ts * 0.1, 0, 0, Math.PI * 2); g.fill();
          const gr = g.createLinearGradient(sx + ts * 0.2, 0, sx + ts * 0.8, 0); gr.addColorStop(0, '#c3c8e0'); gr.addColorStop(1, '#6a7095');
          g.fillStyle = gr;
          g.beginPath(); g.roundRect(sx + ts * 0.18, sy + ts * 0.38, ts * 0.64, ts * 0.54, ts * 0.16); g.fill();
          g.beginPath(); g.roundRect(sx + ts * 0.27, sy + ts * 0.02, ts * 0.46, ts * 0.42, ts * 0.14); g.fill();
          g.strokeStyle = 'rgba(20,22,45,0.5)'; g.lineWidth = Math.max(1, ts * 0.03); g.beginPath(); g.moveTo(sx + ts * 0.3, sy + ts * 0.46); g.lineTo(sx + ts * 0.44, sy + ts * 0.58); g.lineTo(sx + ts * 0.4, sy + ts * 0.9); g.stroke();
          g.fillStyle = col; g.shadowColor = col; g.shadowBlur = ts * 0.25;
          for (const a of [0.4, 0.6]) { g.beginPath(); g.arc(sx + ts * a, sy + ts * 0.23, ts * 0.06, 0, Math.PI * 2); g.fill(); }
          g.shadowBlur = 0; g.fillRect(sx + ts * 0.2, sy + ts * 0.68, ts * 0.6, ts * 0.1);
        });
        break;
      }
      case 'checkpoint': {
        ctx.fillStyle = '#3a3f62';
        ctx.beginPath(); ctx.ellipse(cx, cy + ts * 0.15, ts * 0.28, ts * 0.14, 0, 0, Math.PI * 2); ctx.fill();
        if (e.lit) {
          const f = 0.8 + Math.sin(this.t * 9 + e.id) * 0.15;
          ctx.fillStyle = '#ffb547';
          ctx.beginPath(); ctx.ellipse(cx, cy - ts * 0.02, ts * 0.12 * f, ts * 0.22 * f, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = '#fff1b8';
          ctx.beginPath(); ctx.ellipse(cx, cy + ts * 0.03, ts * 0.05, ts * 0.1, 0, 0, Math.PI * 2); ctx.fill();
        } else {
          ctx.strokeStyle = '#6b7099'; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(cx, cy + ts * 0.1); ctx.lineTo(cx, cy - ts * 0.2); ctx.stroke();
        }
        break;
      }
      case 'door': {
        const horiz = sim.tile(e.x - 1, e.y) === '#' || sim.tile(e.x + 1, e.y) === '#';
        const col = e.timer > 0 ? '#9a7be6' : '#8790c4';
        // Dörren glider: animera mellan stängd (1) och öppen (0)
        const st = this.smooth('d' + e.id, e.open ? 0 : 1, 0, dt, 14).x;
        // Dörrkarm i sten
        ctx.fillStyle = '#1a1c30';
        if (horiz) { ctx.fillRect(sx, sy + ts * 0.05, ts * 0.1, ts * 0.9); ctx.fillRect(sx + ts * 0.9, sy + ts * 0.05, ts * 0.1, ts * 0.9); }
        else { ctx.fillRect(sx + ts * 0.05, sy, ts * 0.9, ts * 0.1); ctx.fillRect(sx + ts * 0.05, sy + ts * 0.9, ts * 0.9, ts * 0.1); }
        if (st > 0.02) {
          ctx.save();
          ctx.beginPath(); ctx.rect(sx, sy, ts, ts); ctx.clip();
          const bars = (x0, y0, w, h) => {
            const gr = ctx.createLinearGradient(x0, y0, horiz ? x0 + w : x0, horiz ? y0 : y0 + h);
            gr.addColorStop(0, '#2a2d4a'); gr.addColorStop(1, '#1c1e34');
            ctx.fillStyle = gr; ctx.fillRect(x0, y0, w, h);
            ctx.fillStyle = col;
            for (let i = 0; i < 3; i++) {
              if (horiz) ctx.fillRect(sx + ts * (0.18 + i * 0.25), y0 + h * 0.1, ts * 0.12, h * 0.8);
              else ctx.fillRect(x0 + w * 0.1, sy + ts * (0.18 + i * 0.25), w * 0.8, ts * 0.12);
            }
            ctx.fillStyle = 'rgba(255,255,255,0.22)';
            if (horiz) ctx.fillRect(x0, y0, w, Math.max(1, ts * 0.04)); else ctx.fillRect(x0, y0, Math.max(1, ts * 0.04), h);
          };
          // Två halvor som glider isär
          if (horiz) { bars(sx, sy + ts * 0.08, ts, ts * 0.42 * st); bars(sx, sy + ts * 0.92 - ts * 0.42 * st, ts, ts * 0.42 * st); }
          else { bars(sx + ts * 0.08, sy, ts * 0.42 * st, ts); bars(sx + ts * 0.92 - ts * 0.42 * st, sy, ts * 0.42 * st, ts); }
          ctx.restore();
        } else {
          ctx.fillStyle = 'rgba(0,0,0,0.25)';
          ctx.fillRect(sx + ts * 0.1, sy + ts * 0.1, ts * 0.8, ts * 0.8);
        }
        // Guldram: dörren förblir öppen när den väl har öppnats
        if (e.latch) { ctx.strokeStyle = COLORS.gold; ctx.lineWidth = Math.max(1.5, ts * 0.06); ctx.strokeRect(sx + ts * 0.04, sy + ts * 0.04, ts * 0.92, ts * 0.92); }
        if (e.timer > 0 && e.open && e.openUntil > sim.time) this.timerArc(ctx, cx, cy, ts * 0.42, (e.openUntil - sim.time) / e.timer, '#c9b4ff');
        this.pips(ctx, cx, sy + ts * 0.5, e.needs || []);
        if (e.mode === 'any' && (e.needs || []).length > 1 && ts > 22) {
          ctx.font = `600 ${Math.round(ts * 0.18)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
          const w = ctx.measureText('or').width + ts * 0.12;
          ctx.fillStyle = 'rgba(10,10,25,0.8)';
          ctx.beginPath(); ctx.roundRect(cx - w / 2, sy + ts * 0.7, w, ts * 0.22, ts * 0.08); ctx.fill();
          ctx.fillStyle = '#e6e8ff'; ctx.fillText('or', cx, sy + ts * 0.815);
          ctx.textBaseline = 'alphabetic';
        }
        break;
      }
      case 'lever': {
        S('lever', (ctx, sx, sy, ts, cx, cy) => {
          // Stenfot med metallbeslag och spak som tippar mjukt
          ctx.fillStyle = 'rgba(0,0,10,0.4)';
          ctx.beginPath(); ctx.ellipse(cx, sy + ts * 0.84, ts * 0.34, ts * 0.09, 0, 0, Math.PI * 2); ctx.fill();
          const bg = ctx.createLinearGradient(0, sy + ts * 0.52, 0, sy + ts * 0.84);
          bg.addColorStop(0, '#5a6090'); bg.addColorStop(1, '#2c3052');
          ctx.fillStyle = bg;
          ctx.beginPath(); ctx.roundRect(sx + ts * 0.2, sy + ts * 0.54, ts * 0.6, ts * 0.28, ts * 0.07); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.18)'; ctx.fillRect(sx + ts * 0.24, sy + ts * 0.56, ts * 0.52, Math.max(1, ts * 0.03));
          ctx.fillStyle = '#141628';
          ctx.beginPath(); ctx.roundRect(sx + ts * 0.3, sy + ts * 0.62, ts * 0.4, ts * 0.07, ts * 0.03); ctx.fill();
        });
        const ang = this.smooth('lv' + e.id, e.on ? 0.65 : -0.65, 0, dt, 16).x;
        const hx = cx + Math.sin(ang) * ts * 0.38, hy = sy + ts * 0.65 - Math.cos(ang) * ts * 0.38;
        ctx.strokeStyle = '#8b90b4'; ctx.lineWidth = Math.max(2, ts * 0.1); ctx.lineCap = 'round';
        ctx.beginPath(); ctx.moveTo(cx, sy + ts * 0.65); ctx.lineTo(hx, hy); ctx.stroke();
        ctx.strokeStyle = '#d7dbf2'; ctx.lineWidth = Math.max(1, ts * 0.04);
        ctx.beginPath(); ctx.moveTo(cx, sy + ts * 0.65); ctx.lineTo(hx, hy); ctx.stroke();
        ctx.lineCap = 'butt';
        const kc = e.on ? channelColor(e.out) : '#e05a5a';
        const kg = ctx.createRadialGradient(hx - ts * 0.03, hy - ts * 0.03, 0, hx, hy, ts * 0.12);
        kg.addColorStop(0, '#fff'); kg.addColorStop(0.35, kc); kg.addColorStop(1, 'rgba(0,0,0,0.6)');
        ctx.fillStyle = kg;
        ctx.beginPath(); ctx.arc(hx, hy, ts * 0.11, 0, Math.PI * 2); ctx.fill();
        this.pips(ctx, cx, sy + ts * 0.9, [e.out]);
        break;
      }
      case 'terminal': {
        if (e.chime) { drawChime(this, ctx, e, cx, cy, sim.boss?.face === e.id); break; }
        S(`term:${e.on ? 1 : 0}`, (ctx, sx, sy, ts, cx, cy) => {
          // Konsol med skärm, scanlines och blinkande text
          ctx.fillStyle = 'rgba(0,0,10,0.4)';
          ctx.beginPath(); ctx.ellipse(cx, sy + ts * 0.88, ts * 0.4, ts * 0.08, 0, 0, Math.PI * 2); ctx.fill();
          const cg = ctx.createLinearGradient(0, sy + ts * 0.12, 0, sy + ts * 0.88);
          cg.addColorStop(0, '#454b78'); cg.addColorStop(1, '#22264a');
          ctx.fillStyle = cg;
          ctx.beginPath(); ctx.roundRect(sx + ts * 0.1, sy + ts * 0.12, ts * 0.8, ts * 0.74, ts * 0.09); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.14)'; ctx.fillRect(sx + ts * 0.16, sy + ts * 0.14, ts * 0.68, Math.max(1, ts * 0.03));
          const scr = e.on ? '#0f3a2a' : '#2a1020';
          ctx.fillStyle = scr;
          ctx.beginPath(); ctx.roundRect(sx + ts * 0.18, sy + ts * 0.21, ts * 0.64, ts * 0.4, ts * 0.05); ctx.fill();
        });
        const tc = e.on ? '#3dfc9a' : '#ff5a7a';
        ctx.fillStyle = tc;
        ctx.globalAlpha = 0.85;
        const n = Math.floor(this.t * 2 + e.id);
        for (let i = 0; i < 3; i++) {
          const w = (0.2 + hash(i + n * (e.on ? 1 : 0), e.id) * 0.32);
          ctx.fillRect(sx + ts * 0.24, sy + ts * (0.27 + i * 0.1), ts * w, Math.max(1, ts * 0.04));
        }
        if (Math.sin(this.t * 6) > 0) ctx.fillRect(sx + ts * 0.62, sy + ts * 0.47, ts * 0.06, ts * 0.06);
        ctx.globalAlpha = 1;
        ctx.fillStyle = 'rgba(0,0,0,0.25)';
        for (let i = 0; i < 6; i++) ctx.fillRect(sx + ts * 0.18, sy + ts * (0.22 + i * 0.065), ts * 0.64, Math.max(1, ts * 0.015));
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = i === 1 && e.on ? '#3dfc9a' : 'rgba(200,205,240,0.45)';
          ctx.beginPath(); ctx.roundRect(sx + ts * (0.24 + i * 0.18), sy + ts * 0.68, ts * 0.12, ts * 0.07, ts * 0.02); ctx.fill();
        }
        this.pips(ctx, cx, sy + ts * 0.93, [e.out]);
        break;
      }
      case 'brittle': // en mur med stora sprickor och lösa stenar
        S('brittle:' + ((e.x * 3 + e.y) % 2), (g, sx, sy, ts, cx, cy) => {
          const T = this.theme, col = (l) => `hsl(${T.wall[0]},${Math.round(T.wall[1] * 0.6)}%,${Math.min(62, T.wall[2] + l)}%)`, f = (e.x * 3 + e.y) % 2 ? -1 : 1;
          g.fillStyle = col(-10); g.fillRect(sx, sy, ts, ts);
          g.fillStyle = col(16); g.fillRect(sx, sy, ts, ts * 0.62);
          g.fillStyle = col(4); g.fillRect(sx, sy + ts * 0.62, ts, ts * 0.38);
          g.strokeStyle = '#08060c'; g.lineWidth = Math.max(2, ts * 0.075); g.lineJoin = 'round';
          const at = (a, b) => [cx + f * (a - 0.5) * ts, sy + b * ts];
          for (const l of [[[0.2, 0], [0.38, 0.22], [0.3, 0.4], [0.52, 0.55], [0.46, 0.8], [0.6, 1]], [[0.38, 0.22], [0.68, 0.14], [0.86, 0.3], [1, 0.26]], [[0.52, 0.55], [0.76, 0.6], [0.84, 0.86]], [[0.3, 0.4], [0, 0.52]]]) {
            g.beginPath(); l.forEach((q, i) => g[i ? 'lineTo' : 'moveTo'](...at(...q))); g.stroke();
          }
          g.strokeStyle = 'rgba(255,235,200,0.4)'; g.lineWidth = Math.max(1, ts * 0.025);
          g.beginPath(); g.moveTo(...at(0.25, 0.02)); g.lineTo(...at(0.43, 0.22)); g.lineTo(...at(0.36, 0.4)); g.stroke();
          g.fillStyle = col(12);
          for (const [a, b, r] of [[0.16, 0.94, 0.08], [0.72, 0.97, 0.06], [0.36, 0.98, 0.05]]) { g.beginPath(); g.arc(...at(a, b), r * ts, 0, Math.PI * 2); g.fill(); }
        });
        break;
      case 'pillar': { // uppe: en hög pelare som stänger vägen, nere: en platta i golvet med samma märke
        const k = Math.round(this.smooth('pi' + e.id, e.up ? 1 : 0, 0, dt, 14).x * 5);
        if (e.shelf) { // i bibliotekariens sal är pelarna bokhyllor som sjunker ner i golvet
          S(`shelf:${k}:${e.x % 3}`, (g, sx, sy, ts) => {
            const lift = (k / 5) * ts * 0.45, x0 = sx + ts * 0.04, w = ts * 0.92, y0 = sy + ts * 0.42 - lift, h = ts * 0.52 + lift;
            g.fillStyle = 'rgba(0,0,10,0.45)'; g.fillRect(x0, sy + ts * 0.06, w, ts * 0.9);
            g.fillStyle = '#7a5230'; g.fillRect(x0, y0 - ts * 0.2, w, ts * 0.24);
            if (!k) return;
            g.fillStyle = '#3d2614'; g.fillRect(x0, y0, w, h);
            for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) {
              const q = hash(e.x * 3 + i, r * 7 + e.x), bh = h * (0.3 + q * 0.1);
              g.fillStyle = ['#a8483f', '#d9b25a', '#4c7f8f', '#7d5a9e', '#5c8a55'][Math.floor(q * 5)];
              g.fillRect(x0 + w * (0.06 + i * 0.15), y0 + h * (0.46 + r * 0.48) - bh, w * 0.12, bh);
            }
            g.fillStyle = '#7a5230'; g.fillRect(x0, y0 + h * 0.46, w, ts * 0.05);
          });
          break;
        }
        S(`pillar:${k}`, (g, sx, sy, ts, cx) => {
          const lift = (k / 5) * ts * 0.42, a = ['#e6dfcb', '#a99f86', '#6f6753'];
          if (!k) { g.fillStyle = 'rgba(0,0,10,0.45)'; g.beginPath(); g.roundRect(sx + ts * 0.05, sy + ts * 0.05, ts * 0.9, ts * 0.9, ts * 0.1); g.fill(); }
          const gr = g.createLinearGradient(sx, 0, sx + ts, 0);
          gr.addColorStop(0, a[1]); gr.addColorStop(0.3, a[0]); gr.addColorStop(1, a[2]);
          g.fillStyle = gr; g.globalAlpha = k ? 1 : 0.55;
          if (k) g.fillRect(sx + ts * 0.1, sy + ts * 0.5 - lift, ts * 0.8, ts * 0.44 + lift);
          g.beginPath(); g.ellipse(cx, sy + ts * 0.5 - lift, ts * 0.4, ts * 0.3, 0, 0, Math.PI * 2); g.fillStyle = a[0]; g.fill();
          if (k) { g.fillStyle = 'rgba(0,0,0,0.25)'; for (const q of [0.3, 0.5, 0.7]) g.fillRect(sx + ts * q - 1, sy + ts * 0.82 - lift, Math.max(1, ts * 0.04), ts * 0.1 + lift); }
          // Pil: åt vilket håll den går vid nästa stamp
          const y = sy + ts * 0.5 - lift, d = k ? 1 : -1;
          g.fillStyle = '#2b2636'; g.beginPath(); g.moveTo(cx, y + d * ts * 0.14); g.lineTo(cx - ts * 0.15, y - d * ts * 0.09); g.lineTo(cx + ts * 0.15, y - d * ts * 0.09); g.closePath(); g.fill();
          g.globalAlpha = 1;
        });
        break;
      }
      case 'brazier': {
        S(`brazier:${e.out}:${e.hold ? 0 : 1}`, (g, sx, sy, ts, cx) => {
          g.fillStyle = 'rgba(0,0,10,0.4)'; g.beginPath(); g.ellipse(cx, sy + ts * 0.9, ts * 0.36, ts * 0.1, 0, 0, Math.PI * 2); g.fill();
          g.fillStyle = '#4b4453'; g.fillRect(cx - ts * 0.07, sy + ts * 0.5, ts * 0.14, ts * 0.36); g.fillRect(cx - ts * 0.22, sy + ts * 0.82, ts * 0.44, ts * 0.08);
          const gr = g.createLinearGradient(0, sy + ts * 0.36, 0, sy + ts * 0.64);
          gr.addColorStop(0, '#a5927a'); gr.addColorStop(1, '#574a45');
          g.fillStyle = gr; g.beginPath(); g.moveTo(sx + ts * 0.1, sy + ts * 0.36); g.lineTo(sx + ts * 0.9, sy + ts * 0.36); g.quadraticCurveTo(sx + ts * 0.8, sy + ts * 0.66, cx, sy + ts * 0.66); g.quadraticCurveTo(sx + ts * 0.2, sy + ts * 0.66, sx + ts * 0.1, sy + ts * 0.36); g.fill();
          g.strokeStyle = e.hold ? '#2c2530' : COLORS.gold; g.lineWidth = Math.max(1.5, ts * (e.hold ? 0.03 : 0.06)); g.stroke();
          g.fillStyle = '#1a1218'; g.beginPath(); g.ellipse(cx, sy + ts * 0.36, ts * 0.38, ts * 0.09, 0, 0, Math.PI * 2); g.fill();
        });
        if (e.active) {
          const f = 0.9 + 0.12 * Math.sin(this.t * 14 + e.id) + 0.06 * Math.sin(this.t * 23);
          for (const [c, w, h] of [['#ff7a2a', 0.27, 0.5], ['#ffc04a', 0.18, 0.36], ['#fff3c4', 0.09, 0.2]]) { ctx.fillStyle = c; ctx.beginPath(); ctx.ellipse(cx, sy + ts * (0.4 - h * 0.45 * f), ts * w, ts * h * f * 0.6, 0, 0, Math.PI * 2); ctx.fill(); }
          if (e.hold > 0) this.timerArc(ctx, cx, cy, ts * 0.5, (e.until - sim.time) / e.hold, '#ffc04a');
        }
        this.pips(ctx, cx, sy + ts * 0.54, [e.out]);
        break;
      }
      case 'block': case 'crate': {
        const metal = e.type === 'crate';
        S(`blk:${e.type}`, (ctx, sx, sy, ts, cx, cy) => {
          ctx.fillStyle = 'rgba(0,0,10,0.45)';
          ctx.beginPath(); ctx.ellipse(sx + ts * 0.55, sy + ts * 0.95, ts * 0.5, ts * 0.12, 0, 0, Math.PI * 2); ctx.fill();
          ctx.fillStyle = metal ? '#3c5269' : '#544c63';
          ctx.beginPath(); ctx.roundRect(sx + ts * 0.05, sy + ts * 0.05, ts * 0.9, ts * 0.9, ts * 0.08); ctx.fill();
          const tg = ctx.createLinearGradient(sx, sy, sx + ts, sy + ts * 0.7);
          tg.addColorStop(0, metal ? '#a6c0da' : '#a99fb6'); tg.addColorStop(1, metal ? '#6e8aa8' : '#7d7390');
          ctx.fillStyle = tg;
          ctx.beginPath(); ctx.roundRect(sx + ts * 0.05, sy + ts * 0.05, ts * 0.9, ts * 0.64, ts * 0.08); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.25)';
          ctx.fillRect(sx + ts * 0.12, sy + ts * 0.08, ts * 0.76, Math.max(1, ts * 0.035));
          if (metal) {
            ctx.strokeStyle = '#3b5068'; ctx.lineWidth = Math.max(1.5, ts * 0.06);
            ctx.beginPath(); ctx.moveTo(sx + ts * 0.1, sy + ts * 0.1); ctx.lineTo(sx + ts * 0.9, sy + ts * 0.62); ctx.moveTo(sx + ts * 0.9, sy + ts * 0.1); ctx.lineTo(sx + ts * 0.1, sy + ts * 0.62); ctx.stroke();
            ctx.fillStyle = '#d0dbe8';
            for (const [a, b] of [[0.14, 0.14], [0.86, 0.14], [0.14, 0.58], [0.86, 0.58]]) { ctx.beginPath(); ctx.arc(sx + ts * a, sy + ts * b, ts * 0.04, 0, Math.PI * 2); ctx.fill(); }
          } else {
            ctx.strokeStyle = 'rgba(0,0,0,0.25)'; ctx.lineWidth = Math.max(1, ts * 0.025);
            ctx.beginPath(); ctx.moveTo(sx + ts * 0.3, sy + ts * 0.1); ctx.lineTo(sx + ts * 0.38, sy + ts * 0.4); ctx.lineTo(sx + ts * 0.6, sy + ts * 0.5); ctx.stroke();
          }
        });
        if (metal && e.pull) { ctx.strokeStyle = 'rgba(255,90,140,0.7)'; ctx.lineWidth = 1; ctx.strokeRect(sx + 2, sy + 2, ts - 4, ts - 4); }
        break;
      }
      case 'emitter': {
        const [dx, dy] = { r: [1, 0], l: [-1, 0], u: [0, -1], d: [0, 1] }[e.dir] || [1, 0];
        S(`emit:${e.dir}:${e.active ? 1 : 0}`, (ctx, sx, sy, ts, cx, cy) => {
          ctx.fillStyle = 'rgba(0,0,10,0.4)';
          ctx.beginPath(); ctx.ellipse(cx, sy + ts * 0.9, ts * 0.42, ts * 0.08, 0, 0, Math.PI * 2); ctx.fill();
          const eg = ctx.createLinearGradient(0, sy + ts * 0.1, 0, sy + ts * 0.9);
          eg.addColorStop(0, '#6d3e5c'); eg.addColorStop(1, '#2e1b2a');
          ctx.fillStyle = eg;
          ctx.beginPath(); ctx.roundRect(sx + ts * 0.1, sy + ts * 0.1, ts * 0.8, ts * 0.8, ts * 0.14); ctx.fill();
          ctx.strokeStyle = 'rgba(255,160,190,0.25)'; ctx.lineWidth = Math.max(1, ts * 0.03);
          ctx.beginPath(); ctx.roundRect(sx + ts * 0.17, sy + ts * 0.17, ts * 0.66, ts * 0.66, ts * 0.1); ctx.stroke();
          // Lins i strålens riktning
          const lx = cx + dx * ts * 0.27, ly = cy + dy * ts * 0.27;
          ctx.fillStyle = '#1a0d16';
          ctx.beginPath(); ctx.arc(lx, ly, ts * 0.17, 0, Math.PI * 2); ctx.fill();
          const lg = ctx.createRadialGradient(lx, ly, 0, lx, ly, ts * 0.14);
          if (e.active) { lg.addColorStop(0, '#fff'); lg.addColorStop(0.4, COLORS.beam); lg.addColorStop(1, 'rgba(120,0,20,0.8)'); }
          else { lg.addColorStop(0, '#7a4050'); lg.addColorStop(1, '#2a1018'); }
          ctx.fillStyle = lg;
          ctx.beginPath(); ctx.arc(lx, ly, ts * 0.13, 0, Math.PI * 2); ctx.fill();
        });
        if ((e.needs || []).length) this.pips(ctx, cx - dx * ts * 0.2, cy - dy * ts * 0.2, e.needs);
        break;
      }
      case 'mirror': {
        S(`mirror:${e.rotating > 0 ? 1 : 0}:${e.fixed ? 1 : 0}`, (ctx, sx, sy, ts, cx, cy) => {
          ctx.fillStyle = 'rgba(0,0,10,0.4)';
          ctx.beginPath(); ctx.ellipse(cx, cy + ts * 0.36, ts * 0.38, ts * 0.09, 0, 0, Math.PI * 2); ctx.fill();
          const mg = ctx.createRadialGradient(cx, cy - ts * 0.1, 0, cx, cy, ts * 0.44);
          mg.addColorStop(0, '#3e4470'); mg.addColorStop(1, '#22263f');
          ctx.fillStyle = mg;
          ctx.beginPath(); ctx.arc(cx, cy, ts * 0.42, 0, Math.PI * 2); ctx.fill();
          ctx.strokeStyle = e.rotating > 0 ? '#c9b4ff' : e.fixed ? '#666b8a' : '#b0b8e0';
          ctx.lineWidth = Math.max(1, ts * 0.05);
          ctx.stroke();
          if (!e.fixed) {
            ctx.fillStyle = 'rgba(200,210,255,0.5)';
            for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; ctx.beginPath(); ctx.arc(cx + Math.cos(a) * ts * 0.36, cy + Math.sin(a) * ts * 0.36, ts * 0.025, 0, Math.PI * 2); ctx.fill(); }
          }
        });
        const target = e.orient === '/' ? 1 : -1;
        const s = this.smooth('mr' + e.id, target, 0, dt, 18).x;
        ctx.lineCap = 'round';
        ctx.strokeStyle = '#59628f'; ctx.lineWidth = Math.max(3.5, ts * 0.17);
        ctx.beginPath(); ctx.moveTo(cx - ts * 0.3, cy + s * ts * 0.3); ctx.lineTo(cx + ts * 0.3, cy - s * ts * 0.3); ctx.stroke();
        const sg = ctx.createLinearGradient(cx - ts * 0.3, cy + s * ts * 0.3, cx + ts * 0.3, cy - s * ts * 0.3);
        const sh = (this.t * 0.4 + e.id * 0.3) % 1;
        sg.addColorStop(0, '#bcd4ff'); sg.addColorStop(Math.max(0, sh - 0.1), '#dfeaff'); sg.addColorStop(sh, '#ffffff'); sg.addColorStop(Math.min(1, sh + 0.1), '#dfeaff'); sg.addColorStop(1, '#a8c0f0');
        ctx.strokeStyle = sg; ctx.lineWidth = Math.max(2, ts * 0.09);
        ctx.beginPath(); ctx.moveTo(cx - ts * 0.3, cy + s * ts * 0.3); ctx.lineTo(cx + ts * 0.3, cy - s * ts * 0.3); ctx.stroke();
        ctx.lineCap = 'butt';
        if (e.rotating > 0) {
          ctx.strokeStyle = 'rgba(201,180,255,0.7)'; ctx.lineWidth = Math.max(1, ts * 0.04);
          const a = this.t * (frozen ? 0 : 3);
          ctx.beginPath(); ctx.arc(cx, cy, ts * 0.48, a, a + 1.2); ctx.stroke();
        }
        break;
      }
      case 'receiver': {
        const charge = e.charge > 0 ? Math.min(1, (e.hitT || 0) / e.charge) : e.active ? 1 : 0;
        // Glöden avrundas i tiondelar så att det räcker med några få förritade bilder
        const glow = Math.round((e.active ? 1 : charge * 0.7) * 10) / 10;
        S(`rcv:${glow}`, (ctx, sx, sy, ts, cx, cy) => {
          ctx.fillStyle = '#2a2e48';
          ctx.fillRect(sx + ts * 0.12, sy + ts * 0.12, ts * 0.76, ts * 0.76);
          ctx.fillStyle = `rgba(${Math.round(120 + 135 * glow)},${Math.round(80 + 120 * glow)},${Math.round(120 + 40 * glow)},1)`;
          if (glow > 0.2) { ctx.shadowColor = '#ff9fb0'; ctx.shadowBlur = ts * glow * 0.7; }
          ctx.beginPath(); ctx.moveTo(cx, sy + ts * 0.15); ctx.lineTo(sx + ts * 0.8, cy); ctx.lineTo(cx, sy + ts * 0.85); ctx.lineTo(sx + ts * 0.2, cy); ctx.closePath(); ctx.fill();
          ctx.shadowBlur = 0;
        });
        if (e.charge > 0 && !e.active && charge > 0) this.timerArc(ctx, cx, cy, ts * 0.45, charge, '#ff9fb0');
        if (e.latch) { ctx.strokeStyle = COLORS.gold; ctx.lineWidth = 2; ctx.strokeRect(sx + ts * 0.1, sy + ts * 0.1, ts * 0.8, ts * 0.8); }
        this.pips(ctx, cx, sy + ts * 0.92, [e.out]);
        break;
      }
      case 'crystal': this.drawCrystal(ctx, sim, e, o, cx, cy); return;
      case 'shade': this.drawShade(ctx, sim, e, o, dt, frozen); return;
      case 'boss': this.drawBoss(ctx, sim, e, o, dt, frozen); return;
      case 'sentry': {
        const p = o.editor ? { x: e.x + 0.5, y: e.y + 0.5 } : this.smooth('e' + e.id, e.px, e.py, dt, 20);
        const [qx, qy] = this.toScreen(p.x, p.y);
        if (o.editor && Array.isArray(e.to)) {
          const [tx, ty] = this.toScreen(e.to[0] + 0.5, e.to[1] + 0.5);
          ctx.strokeStyle = 'rgba(255,80,80,0.6)'; ctx.setLineDash([4, 4]); ctx.lineWidth = 2;
          ctx.beginPath(); ctx.moveTo(qx, qy); ctx.lineTo(tx, ty); ctx.stroke(); ctx.setLineDash([]);
          ctx.strokeRect(tx - ts * 0.2, ty - ts * 0.2, ts * 0.4, ts * 0.4);
        }
        this.put(ctx, this.shadowSprite(0.35), 'shadow:0.35', qx, qy + ts * 0.3, ts * 0.6, ts * 0.2);
        const spin = frozen ? 0 : this.t * 4;
        const spikes = this.sprite(`spikes:${frozen ? 1 : 0}`, 0.8, 0.8, (g, s) => {
          g.fillStyle = frozen ? '#5a8fb0' : '#3d1d2a';
          g.beginPath();
          for (let i = 0; i < 16; i++) {
            const a = (i / 16) * Math.PI * 2, r = s * (i % 2 ? 0.26 : 0.36);
            g.lineTo(Math.cos(a) * r, Math.sin(a) * r);
          }
          g.closePath(); g.fill();
        });
        this.put(ctx, spikes, `spikes:${frozen ? 1 : 0}`, qx, qy, ts * 0.8, ts * 0.8, spin % (Math.PI * 2));
        const core = this.sprite(`sentry:${frozen ? 1 : 0}`, 1.2, 1.2, (g, s) => {
          g.fillStyle = frozen ? COLORS.ice : '#ff4057';
          g.shadowColor = g.fillStyle; g.shadowBlur = s * 0.4;
          g.beginPath(); g.arc(0, 0, s * 0.11, 0, Math.PI * 2); g.fill();
        });
        this.put(ctx, core, `sentry:${frozen ? 1 : 0}`, qx, qy, ts * 1.2, ts * 1.2);
        if (frozen) this.timerArc(ctx, qx, qy, ts * 0.46, (e.frozenUntil - sim.time) / ABILITIES.freeze.duration, COLORS.ice);
        return;
      }
      case 'shard': {
        const bob = Math.sin(this.t * 3 + e.id) * ts * 0.06;
        const w = Math.abs(Math.cos(this.t * 2 + e.id)) * 0.18 + 0.06;
        // Kristallen är en förritad bild som pressas ihop på bredden när den snurrar
        const spr = this.sprite('shard', 1.6, 1.6, (g, s) => {
          g.fillStyle = '#d6b8ff'; g.shadowColor = '#b48cff'; g.shadowBlur = s * 0.5;
          g.beginPath(); g.moveTo(0, -s * 0.25); g.lineTo(s * 0.24, 0); g.lineTo(0, s * 0.25); g.lineTo(-s * 0.24, 0); g.closePath(); g.fill();
        });
        this.put(ctx, spr, 'shard', cx, cy + bob, ts * 1.6, ts * 1.6, 0, w / 0.24, 1);
        return;
      }
    }
    if (frozen && e.type !== 'sentry') {
      ctx.fillStyle = 'rgba(159,232,255,0.25)';
      ctx.fillRect(sx, sy, ts, ts);
      this.timerArc(ctx, cx, cy, ts * 0.48, (e.frozenUntil - sim.time) / ABILITIES.freeze.duration, COLORS.ice);
    }
  }

  // Tråden: spelets kännetecken. Hel = varmt ljus från Nova till Ask. Bruten = två slocknande stumpar.
  drawThread(ctx, sim, o, dt) {
    const [a, b] = sim.players.map((p, i) => (i === o.me ? p : this.disp.get('p' + i) || p));
    if (!sim.players[0].alive || !sim.players[1].alive) { this.threadA = 0; return; }
    const ts = this.ts, whole = !!sim.threadLine();
    this.threadA = (this.threadA || 0) + ((whole ? 1 : 0) - (this.threadA || 0)) * Math.min(1, dt * 14);
    const A = this.threadA;
    const [x0, y0] = this.toScreen(a.x, a.y - 0.05), [x1, y1] = this.toScreen(b.x, b.y - 0.05);
    const dx = x1 - x0, dy = y1 - y0, len = Math.hypot(dx, dy);
    if (len < ts * 0.5) return;
    const ux = dx / len, uy = dy / len;
    ctx.save();
    ctx.lineCap = 'round';
    if (A > 0.03) {
      // Strängen darrar lätt men ligger alltid på den raka linjen som räknas
      const n = Math.max(2, Math.min(16, Math.round(len / (ts * 0.6))));
      ctx.beginPath();
      for (let i = 0; i <= n; i++) {
        const k = i / n, w = Math.sin(k * Math.PI) * Math.sin(this.t * 9 + k * 14) * ts * 0.035;
        const px = x0 + dx * k - uy * w, py = y0 + dy * k + ux * w;
        i ? ctx.lineTo(px, py) : ctx.moveTo(px, py);
      }
      const g = ctx.createLinearGradient(x0, y0, x1, y1);
      g.addColorStop(0, '#ffc069'); g.addColorStop(0.5, '#fff6dc'); g.addColorStop(1, '#5ff0dc');
      ctx.strokeStyle = g;
      ctx.globalAlpha = 0.16 * A; ctx.lineWidth = ts * 0.3; ctx.stroke();
      ctx.globalAlpha = 0.4 * A; ctx.lineWidth = ts * 0.12; ctx.stroke();
      ctx.globalAlpha = A; ctx.lineWidth = Math.max(1.5, ts * 0.045); ctx.stroke();
      // Ljus som vandrar mellan er, åt båda hållen
      for (let j = 0; j < 4; j++) {
        const k = (this.t * 0.45 + j / 4) % 1, q = j % 2 ? k : 1 - k;
        ctx.fillStyle = '#fffbe8'; ctx.globalAlpha = A * Math.sin(k * Math.PI);
        ctx.beginPath(); ctx.arc(x0 + dx * q, y0 + dy * q, ts * 0.055, 0, Math.PI * 2); ctx.fill();
      }
    }
    if (A < 0.97) {
      ctx.setLineDash([ts * 0.07, ts * 0.11]);
      ctx.lineWidth = Math.max(1.5, ts * 0.045);
      ctx.globalAlpha = 0.55 * (1 - A);
      const l = Math.min(ts * 1.1, len * 0.35);
      ctx.strokeStyle = '#ffc069'; ctx.beginPath(); ctx.moveTo(x0 + ux * ts * 0.3, y0 + uy * ts * 0.3); ctx.lineTo(x0 + ux * l, y0 + uy * l); ctx.stroke();
      ctx.strokeStyle = '#5ff0dc'; ctx.beginPath(); ctx.moveTo(x1 - ux * ts * 0.3, y1 - uy * ts * 0.3); ctx.lineTo(x1 - ux * l, y1 - uy * l); ctx.stroke();
    }
    ctx.restore();
  }

  // Skuggans och bossens kropp: en mörk flamma med ögon
  wraith(g, s, r, eye, frozen) {
    const gr = g.createRadialGradient(0, -r * 0.1, r * 0.1, 0, 0, r * 1.15);
    gr.addColorStop(0, frozen ? '#4d7f9e' : '#2a1746'); gr.addColorStop(0.7, frozen ? '#2c5875' : '#120a26'); gr.addColorStop(1, 'rgba(10,5,25,0)');
    g.fillStyle = gr;
    g.beginPath(); g.arc(0, 0, r * 1.15, 0, Math.PI * 2); g.fill();
    g.fillStyle = frozen ? '#39708f' : '#170c2e';
    g.strokeStyle = frozen ? COLORS.ice : '#8a5cff'; g.lineWidth = Math.max(1, r * 0.07);
    g.beginPath();
    g.moveTo(-r * 0.72, r * 0.75);
    g.bezierCurveTo(-r * 0.95, -r * 0.4, -r * 0.45, -r * 0.95, 0, -r * 0.95);
    g.bezierCurveTo(r * 0.45, -r * 0.95, r * 0.95, -r * 0.4, r * 0.72, r * 0.75);
    for (let i = 1; i <= 6; i++) g.lineTo(r * (0.72 - i * 0.24), r * (i % 2 ? 0.48 : 0.8));
    g.closePath(); g.fill(); g.stroke();
    if (eye) {
      g.fillStyle = eye; g.shadowColor = eye; g.shadowBlur = r * 0.35;
      for (const k of [-1, 1]) { g.beginPath(); g.ellipse(k * r * 0.28, -r * 0.2, r * 0.13, r * 0.2, k * 0.25, 0, Math.PI * 2); g.fill(); }
      g.shadowBlur = 0;
    }
  }

  drawShade(ctx, sim, e, o, dt, frozen) {
    if (!o.editor && !sim.present(e)) { this.disp.delete('e' + e.id); return; }
    const ts = this.ts;
    const p = o.editor ? { x: e.x + 0.5, y: e.y + 0.5 } : this.smooth('e' + e.id, e.px, e.py, dt, 20);
    const [x, y] = this.toScreen(p.x, p.y);
    const st = frozen ? 'f' : e.awake || o.editor ? 'a' : 's';
    const key = `shade:${st}`;
    const c = this.sprite(key, 1.2, 1.2, (g, s) => this.wraith(g, s, s * 0.46, st === 's' ? '#6b5a99' : '#f2e6ff', frozen));
    const bob = frozen ? 0 : Math.sin(this.t * (e.awake ? 5 : 2) + e.id) * ts * 0.05;
    this.put(ctx, this.shadowSprite(0.35), 'shadow:0.35', x, y + ts * 0.36, ts * 0.6, ts * 0.18);
    this.put(ctx, c, key, x, y + bob, ts * 1.2, ts * 1.2, 0, 1, st === 's' ? 0.75 : 1 + Math.sin(this.t * 6 + e.id) * 0.04);
    if (e.out) this.pips(ctx, x, y + ts * 0.42, [e.out]);
    if (frozen) this.timerArc(ctx, x, y, ts * 0.46, (e.frozenUntil - sim.time) / ABILITIES.freeze.duration, COLORS.ice);
  }

  drawBoss(ctx, sim, e, o, dt, frozen) {
    if (e.mode === 'dead' && !o.editor) return;
    if (BOSSES[e.kind] && !o.editor) return drawAdventureBoss(this, ctx, sim, e, o, dt, frozen);
    const ts = this.ts;
    const p = o.editor ? { x: e.x + 0.5, y: e.y + 0.5 } : this.smooth('e' + e.id, e.px, e.py, dt, 20);
    const [x, y] = this.toScreen(p.x, p.y);
    const asleep = e.mode === 'sleep' && !o.editor, stun = e.mode === 'stun', aim = e.mode === 'aim';
    if (aim || e.mode === 'dash') {
      // Varning: banan den tänker kasta sig längs
      const [tx, ty] = this.toScreen(e.tx, e.ty);
      ctx.lineCap = 'round';
      ctx.strokeStyle = `rgba(255,70,90,${0.16 + 0.12 * Math.sin(this.t * 24)})`; ctx.lineWidth = ts * 1.7;
      ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, ty); ctx.stroke(); ctx.lineCap = 'butt';
    }
    const st = frozen ? 'f' : asleep ? 's' : aim || e.mode === 'dash' ? 'r' : stun || e.mode === 'rest' ? 'z' : 'a';
    const key = `boss:${st}`;
    const c = this.sprite(key, 2.8, 2.8, (g, s) => {
      const r = s * 0.92;
      // Krona av taggar: skiljer bossen från vanliga skuggor
      g.fillStyle = frozen ? '#8fd0ea' : '#d9b45a';
      for (let i = -2; i <= 2; i++) { g.beginPath(); g.moveTo(i * r * 0.26 - r * 0.11, -r * 0.82 + Math.abs(i) * r * 0.1); g.lineTo(i * r * 0.32, -r * 1.3 + Math.abs(i) * r * 0.14); g.lineTo(i * r * 0.26 + r * 0.11, -r * 0.82 + Math.abs(i) * r * 0.1); g.fill(); }
      this.wraith(g, s, r, st === 's' ? '' : st === 'r' ? '#ff4a5e' : st === 'z' ? '#7d7799' : '#ffe9b0', frozen);
    });
    this.put(ctx, this.shadowSprite(0.45), 'shadow:0.45', x, y + ts * 0.85, ts * 1.7, ts * 0.45);
    const shake = aim ? Math.sin(this.t * 60) * ts * 0.05 : 0;
    this.put(ctx, c, key, x + shake, y + (frozen ? 0 : Math.sin(this.t * 2.2) * ts * 0.08), ts * 2.8, ts * 2.8, 0, 1, 1 + Math.sin(this.t * 3) * 0.03, 0, 0, stun ? 0.55 : 1);
    if (o.editor) return;
    // Skalet bär samma färg som kristallen som bryter det
    const need = e.phases[e.layer]?.shield;
    if (need?.length && !stun && !asleep) {
      const col = channelColor(need[0]);
      ctx.strokeStyle = col; ctx.lineWidth = Math.max(2, ts * (e.shut ? 0.1 : 0.04));
      ctx.globalAlpha = e.shut ? 0.95 : 0.35;
      const turn = this.t * 0.7;
      for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(x, y, ts * 1.12, turn + i * Math.PI / 3, turn + i * Math.PI / 3 + (e.shut ? 0.95 : 0.4)); ctx.stroke(); }
      ctx.globalAlpha = 1;
      this.pips(ctx, x, y + ts * 1.3, need);
    }
    if (e.bind > 0.01) this.timerArc(ctx, x, y, ts * 0.95, e.bind, '#fff3cf');
    // Ett ljus per lager som är kvar
    if (!asleep) for (let i = 0; i < e.phases.length; i++) {
      ctx.fillStyle = i < e.phases.length - e.layer ? '#ffd36b' : 'rgba(255,255,255,0.15)';
      const px = x + (i - (e.phases.length - 1) / 2) * ts * 0.28, py = y - ts * 1.5;
      ctx.beginPath(); ctx.moveTo(px, py - ts * 0.12); ctx.lineTo(px + ts * 0.09, py); ctx.lineTo(px, py + ts * 0.12); ctx.lineTo(px - ts * 0.09, py); ctx.closePath(); ctx.fill();
    }
    if (frozen) this.timerArc(ctx, x, y, ts * 1.05, (e.frozenUntil - sim.time) / ABILITIES.freeze.duration, COLORS.ice);
  }

  drawCrystal(ctx, sim, e, o, cx, cy) {
    const ts = this.ts, lit = e.active || o.editor, key = `crystal:${lit ? 1 : 0}:${e.latch ? 1 : 0}:${e.out}`;
    const c = this.sprite(key, 1.6, 1.6, (g, s) => {
      const u = s, col = channelColor(e.out);
      // Sockel, med guldkant när ljuset stannar kvar
      g.fillStyle = '#232844'; g.strokeStyle = e.latch ? COLORS.gold : '#4d557f'; g.lineWidth = Math.max(1, u * (e.latch ? 0.06 : 0.035));
      g.beginPath(); g.ellipse(0, u * 0.3, u * 0.34, u * 0.15, 0, 0, Math.PI * 2); g.fill(); g.stroke();
      if (lit) { g.shadowColor = col; g.shadowBlur = u * 0.45; }
      const h = u * 0.46, w = u * 0.22;
      const facet = (pts, fill) => { g.fillStyle = fill; g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); g.closePath(); g.fill(); };
      g.globalAlpha = lit ? 1 : 0.5;
      facet([[0, -h], [w, -h * 0.25], [0, h * 0.62], [-w, -h * 0.25]], col);
      g.shadowBlur = 0;
      facet([[0, -h], [w, -h * 0.25], [0, -h * 0.1]], lit ? 'rgba(255,255,255,0.75)' : 'rgba(255,255,255,0.2)');
      facet([[0, -h * 0.1], [w, -h * 0.25], [0, h * 0.62]], 'rgba(0,0,20,0.28)');
      g.globalAlpha = 1; g.strokeStyle = lit ? '#fff' : 'rgba(255,255,255,0.45)'; g.lineWidth = Math.max(1, u * 0.025);
      g.beginPath(); g.moveTo(0, -h); g.lineTo(w, -h * 0.25); g.lineTo(0, h * 0.62); g.lineTo(-w, -h * 0.25); g.closePath(); g.stroke();
    });
    this.put(ctx, c, key, cx, cy - ts * 0.04, ts * 1.6, ts * 1.6);
    if (o.editor) return;
    if (e.active && !e.latch && e.linger > 0 && e.until > sim.time) this.timerArc(ctx, cx, cy, ts * 0.47, (e.until - sim.time) / e.linger, channelColor(e.out));
    else if (!e.active && e.charge > 0 && e.hitT > 0) this.timerArc(ctx, cx, cy, ts * 0.47, e.hitT / e.charge, '#fff3cf');
  }

  drawBeam(ctx, pts) {
    if (pts.length < 2) return;
    const ts = this.ts;
    const path = () => {
      ctx.beginPath();
      pts.forEach(([x, y], i) => { const [sx, sy] = this.toScreen(x, y); i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
    };
    const flick = Math.sin(this.t * 37) * 0.03 + Math.sin(this.t * 23) * 0.02;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    path(); ctx.strokeStyle = 'rgba(255,40,70,0.16)'; ctx.lineWidth = ts * (0.5 + flick); ctx.stroke();
    path(); ctx.strokeStyle = 'rgba(255,59,78,0.35)'; ctx.lineWidth = ts * (0.24 + flick); ctx.stroke();
    path(); ctx.strokeStyle = COLORS.beam; ctx.lineWidth = Math.max(2, ts * 0.1); ctx.stroke();
    path(); ctx.strokeStyle = '#fff0f2'; ctx.lineWidth = Math.max(1, ts * 0.035); ctx.stroke();
    ctx.lineCap = 'butt';
    // Gnistor där strålen träffar något
    const [ex, ey] = pts[pts.length - 1];
    const [sx, sy] = this.toScreen(ex, ey);
    const R = ts * 0.35;
    ctx.drawImage(this.radSprite('beamhit', [[0, 'rgba(255,240,240,0.9)'], [0.3, 'rgba(255,70,90,0.5)'], [1, 'rgba(255,40,70,0)']]), sx - R, sy - R, R * 2, R * 2);
    if (Math.random() < 0.35) {
      const a = Math.random() * Math.PI * 2;
      this.part(ex, ey, Math.cos(a) * 2.2, Math.sin(a) * 2.2 - 0.5, 0.25 + Math.random() * 0.2, '#ff8a96', 0.03, 4, true);
    }
  }

  drawPlayer(ctx, p, i, isMe) {
    const ts = this.ts;
    const [sx, sy] = this.toScreen(p.x, p.y);
    const nova = p.role === 'nova';
    const r = PLAYER_R * ts * (nova ? 1 : 1.08);
    const dt = this.lastDt || 0.016;
    // Gånganimation: fart räknas fram ur hur mycket figuren flyttat sig
    if (!this.walk) this.walk = new Map();
    const key = (p.role || 'x') + i;
    let w = this.walk.get(key);
    if (!w) { w = { x: p.x, y: p.y, spd: 0, ph: 0 }; this.walk.set(key, w); }
    const moved = Math.hypot(p.x - w.x, p.y - w.y);
    const inst = moved < 1 ? moved / Math.max(dt, 0.001) : 0;
    w.spd += (inst - w.spd) * Math.min(1, dt * 12);
    w.x = p.x; w.y = p.y;
    const prevPh = w.ph;
    w.ph += dt * w.spd * 3.2;
    const m = Math.min(1, w.spd / 3);
    if (m > 0.4 && Math.floor(prevPh / Math.PI) !== Math.floor(w.ph / Math.PI)) {
      this.part(p.x + (Math.random() - 0.5) * 0.2, p.y + 0.25, (Math.random() - 0.5) * 0.4, -0.2, 0.4, 'rgba(170,165,200,1)', 0.05, -0.3, false);
    }
    const hop = Math.abs(Math.sin(w.ph)) * ts * 0.06 * m;
    const idle = Math.sin(this.t * 2.4 + i * 1.3) * (1 - m);
    const sq = idle * 0.03 + (Math.abs(Math.cos(w.ph)) - 0.5) * 0.08 * m;
    const [dx, dy] = p.dir || [0, 1];
    const tilt = dx * 0.1 * m + Math.sin(w.ph) * 0.05 * m;
    const blink = ((this.t + i * 1.7) % 3.7) < 0.12;
    const teal = !nova || p.masked, base = teal ? COLORS.ask : COLORS.nova, dark = teal ? COLORS.askDark : COLORS.novaDark; // masken ger Nova Asks färg

    // Skugga
    this.put(ctx, this.shadowSprite(0.45), 'shadow:0.45', sx, sy + r * 0.92, r * 2 * (0.95 - hop / ts), r * 0.66);
    if (isMe) {
      ctx.strokeStyle = nova ? 'rgba(255,200,120,0.6)' : 'rgba(120,240,225,0.6)';
      ctx.lineWidth = Math.max(1.5, ts * 0.03);
      ctx.setLineDash([ts * 0.08, ts * 0.06]);
      ctx.lineDashOffset = -this.t * ts * 0.3;
      ctx.beginPath(); ctx.ellipse(sx, sy + r * 0.92, r * 1.3, r * 0.52, 0, 0, Math.PI * 2); ctx.stroke();
      ctx.setLineDash([]);
    }

    // Kropp och ansikte är förritade per roll, blickriktning och blinkning. Gång, lutning och
    // studs läggs på när bilden ritas (vridpunkt vid fötterna, bildens mitt 0,95 r ovanför).
    const rk = r / ts, skey = `pl:${p.role}:${dx},${dy}:${blink ? 1 : 0}:${p.masked ? 1 : 0}`;
    const spr = this.sprite(skey, rk * 3, rk * 3, (g, s) => {
      g.translate(0, rk * s * 0.1);
      this.paintBody(g, rk * s, s, nova, dx, dy, blink, base, dark);
    });
    this.put(ctx, spr, skey, sx, sy + r * 0.85 - hop, r * 3, r * 3, tilt, 1 + sq, 1 - sq, 0, -r * 0.95, p.faded ? 0.45 : 1);

    if (p.prism) {
      // Prismat: en kristall framför Nova som pekar dit strålen vänds
      const a = Math.atan2(dy, dx), x = sx + dx * r * 1.25, y = sy + dy * r * 1.1 - hop, q = r * 0.62;
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      ctx.beginPath(); ctx.moveTo(q, 0); ctx.lineTo(-q * 0.6, q * 0.8); ctx.lineTo(-q * 0.6, -q * 0.8); ctx.closePath();
      ctx.fillStyle = 'rgba(214,240,255,0.85)'; ctx.fill();
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = Math.max(1.2, ts * 0.035); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(q, 0); ctx.lineTo(-q * 0.6, 0); ctx.strokeStyle = 'rgba(255,120,150,0.8)'; ctx.stroke();
      ctx.restore();
    }
    if (p.shield) {
      // Skölden täcker hela Ask
      ctx.beginPath(); ctx.arc(sx, sy - hop, r * 1.5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(80,240,225,0.13)'; ctx.fill();
      ctx.strokeStyle = 'rgba(170,255,246,0.9)'; ctx.lineWidth = Math.max(1.5, ts * 0.05); ctx.stroke();
      ctx.beginPath(); ctx.arc(sx, sy - hop, r * 1.32, this.t * 1.6, this.t * 1.6 + 1.3); ctx.stroke();
    }
    if (p.load) {
      const metal = p.load.type === 'crate', w = ts * 0.66, h = ts * 0.52, x = sx - w / 2, y = sy - r * 1.35 - h - hop;
      ctx.fillStyle = metal ? '#3c5269' : '#544c63'; ctx.beginPath(); ctx.roundRect(x, y, w, h, ts * 0.06); ctx.fill();
      ctx.fillStyle = metal ? '#8aa6c2' : '#9389a3'; ctx.beginPath(); ctx.roundRect(x, y, w, h * 0.66, ts * 0.06); ctx.fill();
      ctx.strokeStyle = 'rgba(8,9,22,0.7)'; ctx.lineWidth = Math.max(1, ts * 0.03); ctx.beginPath(); ctx.roundRect(x, y, w, h, ts * 0.06); ctx.stroke();
      if (metal) { ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(x + w, y + h * 0.66); ctx.moveTo(x + w, y); ctx.lineTo(x, y + h * 0.66); ctx.stroke(); }
    }

    if (nova && p.lantern) {
      // Lyktan gungar lätt när Nova går
      const sw = Math.sin(w.ph * 0.5 + this.t * 1.5) * 0.25;
      const lx = sx + r * 1.0 + Math.sin(sw) * r * 0.3, ly = sy + r * 0.25 - hop;
      ctx.strokeStyle = 'rgba(90,60,20,0.9)'; ctx.lineWidth = Math.max(1, ts * 0.02);
      ctx.beginPath(); ctx.moveTo(sx + r * 0.75, sy - r * 0.05 - hop); ctx.lineTo(lx, ly - r * 0.25); ctx.stroke();
      ctx.drawImage(this.radSprite('lantern', [[0, 'rgba(255,235,160,0.95)'], [0.25, 'rgba(255,190,90,0.45)'], [1, 'rgba(255,170,60,0)']]), lx - ts * 0.7, ly - ts * 0.7, ts * 1.4, ts * 1.4);
      ctx.fillStyle = '#5a3b12';
      ctx.fillRect(lx - r * 0.2, ly - r * 0.3, r * 0.4, r * 0.08);
      ctx.fillStyle = '#fff6d0';
      ctx.beginPath(); ctx.roundRect(lx - r * 0.16, ly - r * 0.22, r * 0.32, r * 0.42, r * 0.1); ctx.fill();
      if (Math.random() < dt * 6) this.part((lx - this.ox) / ts, (ly - this.oy) / ts, (Math.random() - 0.5) * 0.3, -0.5, 0.8, '#ffd27a', 0.025, -0.2, true);
    }
  }

  paintBody(g, r, s, nova, dx, dy, blink, base, dark) {
    const outline = Math.max(1, s * 0.028);
    if (nova) {
      // Novas mantel med spetsig huva och guldkant
      const gr = g.createLinearGradient(-r, -r * 1.3, r, r);
      gr.addColorStop(0, base === COLORS.ask ? '#b6fff6' : '#ffd08a'); gr.addColorStop(0.45, base); gr.addColorStop(1, dark);
      g.fillStyle = gr;
      g.beginPath();
      g.moveTo(0, -r * 1.3);
      g.bezierCurveTo(r * 0.55, -r * 1.05, r * 1.15, -r * 0.2, r * 1.0, r * 0.82);
      g.quadraticCurveTo(0, r * 1.02, -r * 1.0, r * 0.82);
      g.bezierCurveTo(-r * 1.15, -r * 0.2, -r * 0.55, -r * 1.05, 0, -r * 1.3);
      g.closePath();
      g.fill();
      g.strokeStyle = 'rgba(40,18,0,0.55)'; g.lineWidth = outline; g.stroke();
      g.strokeStyle = '#ffe7a8'; g.lineWidth = Math.max(1, s * 0.03);
      g.beginPath(); g.moveTo(-r * 0.92, r * 0.72); g.quadraticCurveTo(0, r * 0.92, r * 0.92, r * 0.72); g.stroke();
      // Stjärnspänne
      g.fillStyle = '#fff4d0';
      const by = r * 0.42;
      g.beginPath();
      for (let k = 0; k < 8; k++) { const a = (k / 8) * Math.PI * 2 - Math.PI / 2, rr = k % 2 ? r * 0.06 : r * 0.15; g.lineTo(Math.cos(a) * rr, by + Math.sin(a) * rr); }
      g.fill();
    } else {
      // Ask: stadig gestalt med axelplåtar och en glödande runa på bröstet
      const gr = g.createRadialGradient(-r * 0.35, -r * 0.45, r * 0.1, 0, 0, r * 1.15);
      gr.addColorStop(0, '#b6fff6'); gr.addColorStop(0.45, base); gr.addColorStop(1, dark);
      g.fillStyle = gr;
      g.beginPath(); g.roundRect(-r * 0.92, -r * 1.0, r * 1.84, r * 1.86, r * 0.75); g.fill();
      g.strokeStyle = 'rgba(0,30,30,0.55)'; g.lineWidth = outline; g.stroke();
      for (const s of [-1, 1]) {
        const pg = g.createLinearGradient(0, -r * 0.3, 0, r * 0.35);
        pg.addColorStop(0, '#5fe8da'); pg.addColorStop(1, '#0f5f5a');
        g.fillStyle = pg;
        g.beginPath(); g.roundRect(s > 0 ? r * 0.62 : -r * 1.12, -r * 0.3, r * 0.5, r * 0.62, r * 0.2); g.fill();
        g.strokeStyle = 'rgba(0,30,30,0.6)'; g.lineWidth = outline; g.stroke();
      }
      const glow = 0.65;
      g.strokeStyle = `rgba(200,255,250,${glow})`;
      g.lineWidth = Math.max(1, s * 0.035);
      g.shadowColor = '#7ffff0'; g.shadowBlur = s * 0.2;
      g.beginPath(); g.moveTo(0, r * 0.25); g.lineTo(0, r * 0.68); g.moveTo(-r * 0.16, r * 0.38); g.lineTo(0, r * 0.25); g.lineTo(r * 0.16, r * 0.38); g.stroke();
      g.shadowBlur = 0;
    }
    // Ansikte i blickriktningen
    const fx = dx * r * 0.32, fy = -r * 0.22 + dy * r * 0.18;
    if (dy >= 0 || dx) {
      g.fillStyle = 'rgba(18,12,28,0.92)';
      g.beginPath(); g.ellipse(fx, fy, r * 0.52, r * 0.36, 0, 0, Math.PI * 2); g.fill();
      const ex = dx * r * 0.12, eh = blink ? r * 0.02 : r * 0.1;
      g.fillStyle = nova ? '#fff3cf' : '#d9fffb';
      g.shadowColor = nova ? '#ffcf6b' : '#6bfff0'; g.shadowBlur = s * 0.12;
      g.beginPath();
      g.ellipse(fx - r * 0.18 + ex, fy, r * 0.075, eh, 0, 0, Math.PI * 2);
      g.ellipse(fx + r * 0.18 + ex, fy, r * 0.075, eh, 0, 0, Math.PI * 2);
      g.fill();
      g.shadowBlur = 0;
    } else if (nova) {
      g.strokeStyle = 'rgba(120,60,10,0.5)'; g.lineWidth = outline;
      g.beginPath(); g.moveTo(0, -r * 1.2); g.lineTo(0, r * 0.5); g.stroke();
    }
  }

  // Additivt ljus från lysande saker (ritas ovanpå mörkret så att det ser ut att lysa)
  drawGlow(ctx, sim, o) {
    const ts = this.ts;
    const dark = (sim.scene || sim.level).dark;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    const glow = (x, y, rad, rgb, a) => {
      const [sx, sy] = this.toScreen(x, y), R = rad * ts;
      if (sx < -R || sy < -R || sx > this.vw + R || sy > this.vh + R) return;
      this.glowAt(ctx, sx, sy, R, rgb, a);
    };
    const k = dark ? 1.4 : 1;
    const pulse = 0.75 + 0.25 * Math.sin(this.t * 2.5);
    sim.players.forEach((p, i) => {
      if (!p.alive) return;
      const pos = i === o.me ? p : this.disp.get('p' + i) || p;
      if (p.lantern) glow(pos.x + 0.3, pos.y, 2.6, '255,180,80', 0.16 * k);
      glow(pos.x, pos.y, 0.9, p.role === 'nova' ? '255,180,80' : '70,230,210', 0.08 * k);
    });
    for (let y = 0; y < sim.h; y++) for (let x = 0; x < sim.w; x++) if (sim.tiles[y][x] === 'E') glow(x + 0.5, y + 0.5, 1.2, '255,200,90', 0.12 * pulse * k);
    for (const e of sim.ents) {
      if (e.removed) continue;
      switch (e.type) {
        case 'terminal': if (e.on) glow(e.x + 0.5, e.y + 0.4, 1.1, '60,255,150', 0.2 * k); break;
        case 'receiver': glow(e.x + 0.5, e.y + 0.5, e.active ? 1.3 : 0.6, '255,120,160', (e.active ? 0.25 : 0.06) * k); break;
        case 'emitter': if (e.active) glow(e.x + 0.5, e.y + 0.5, 0.9, '255,50,70', 0.22 * k); break;
        case 'shard': if (!e.taken) glow(e.x + 0.5, e.y + 0.5, 1.1, '190,140,255', 0.2 * pulse * k); break;
        case 'checkpoint': if (e.lit) glow(e.x + 0.5, e.y + 0.4, 1.8, '255,170,70', 0.2 * k); break;
        case 'plate': if (e.pressed) glow(e.x + 0.5, e.y + 0.5, 0.8, hexRgb(channelColor(e.out)), 0.14 * k); break;
        case 'lever': if (e.on) glow(e.x + 0.5, e.y + 0.4, 0.6, hexRgb(channelColor(e.out)), 0.12 * k); break;
        case 'crystal': if (e.active) glow(e.x + 0.5, e.y + 0.4, 1.5, hexRgb(channelColor(e.out)), 0.3 * k); break;
        case 'boss': if (sim.present(e)) glow(e.px, e.py, 2.2, e.mode === 'aim' || e.mode === 'dash' ? '255,60,80' : '140,90,255', 0.2 * k); break;
        case 'brazier': if (e.active) glow(e.x + 0.5, e.y + 0.3, 1.9, '255,150,60', 0.3 * k); break;
        case 'lamp': if (e.on) glow(e.x + 0.5, e.y + 0.35, 1.3, '255,200,100', 0.22 * k); break;
        case 'chime': if (e.lit) glow(e.x + 0.5, e.y + 0.5, 1.1, hexRgb(roleColor(e.role)), 0.25 * k); break;
        case 'portal': if (e.open) glow(e.x + 0.5, e.y + 0.5, 1, hexRgb(pairColor(e.pair)), 0.2 * pulse * k); break;
        case 'sentry': glow(e.px, e.py, 1.0, sim.frozen(e) ? '150,230,255' : '255,50,80', 0.16 * k); break;
      }
    }
    for (const t of this.torches || []) glow(t.x + 0.5, t.y + 0.75, 2.4, '255,140,50', 0.1 + Math.sin(this.t * 11 + t.ph) * 0.015);
    for (const b of sim.bridges) for (const [x, y] of b.tiles) glow(x + 0.5, y + 0.5, 0.9, '90,230,255', 0.12 * k);
    for (const b of sim.beams) {
      if (b.pts.length < 2) continue;
      ctx.beginPath();
      b.pts.forEach(([x, y], i) => { const [sx, sy] = this.toScreen(x, y); i ? ctx.lineTo(sx, sy) : ctx.moveTo(sx, sy); });
      ctx.lineJoin = 'round';
      ctx.strokeStyle = `rgba(255,40,70,${0.1 * k})`; ctx.lineWidth = ts * 1.1; ctx.stroke();
      const [ex, ey] = b.pts[b.pts.length - 1];
      glow(ex, ey, 0.8, '255,90,110', 0.3);
    }
    ctx.restore();
  }

  // Svävande dammkorn som fångar ljuset
  drawMotes(ctx, sim, dt, dark) {
    const ts = this.ts;
    const [wx0, wy0] = this.toWorld(0, 0), [wx1, wy1] = this.toWorld(this.vw, this.vh);
    const area = Math.max(1, (wx1 - wx0) * (wy1 - wy0));
    const want = Math.min(70, Math.round(area / 5));
    if (!this.motes) this.motes = [];
    const R = Math.random;
    const spawn = (m) => {
      m.x = wx0 + R() * (wx1 - wx0); m.y = wy0 + R() * (wy1 - wy0);
      m.vx = (R() - 0.5) * 0.15; m.vy = -0.05 - R() * 0.12; m.ph = R() * 6.28; m.s = 0.5 + R();
      return m;
    };
    while (this.motes.length < want) this.motes.push(spawn({}));
    if (this.motes.length > want) this.motes.length = want;
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const m of this.motes) {
      m.x += (m.vx + Math.sin(this.t * 0.7 + m.ph) * 0.05) * dt;
      m.y += (m.vy + this.theme.drift) * dt;
      if (m.x < wx0 - 1 || m.x > wx1 + 1 || m.y < wy0 - 1 || m.y > wy1 + 1) spawn(m);
      const tw = 0.5 + 0.5 * Math.sin(this.t * 1.3 + m.ph * 3);
      const [sx, sy] = this.toScreen(m.x, m.y);
      ctx.fillStyle = dark ? `rgba(255,210,150,${0.12 * tw})` : `rgba(${this.theme.mote},${0.18 * tw})`;
      ctx.beginPath(); ctx.arc(sx, sy, Math.max(0.8, ts * 0.025 * m.s), 0, Math.PI * 2); ctx.fill();
    }
    ctx.restore();
  }

  drawVignette(ctx) {
    const key = `${this.vw}x${this.vh}`;
    if (this.vigKey !== key) {
      this.vigKey = key;
      const c = this.vig || (this.vig = document.createElement('canvas'));
      c.width = Math.max(1, Math.round(this.vw / 2)); c.height = Math.max(1, Math.round(this.vh / 2));
      const g = c.getContext('2d');
      const r = Math.hypot(c.width, c.height) / 2;
      const gr = g.createRadialGradient(c.width / 2, c.height / 2, r * 0.45, c.width / 2, c.height / 2, r);
      gr.addColorStop(0, 'rgba(0,0,10,0)');
      gr.addColorStop(1, 'rgba(0,0,10,0.55)');
      g.fillStyle = gr;
      g.fillRect(0, 0, c.width, c.height);
    }
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(this.vig, 0, 0, this.vw, this.vh);
  }

  drawLabels(ctx, p, i, isMe, emote, role) {
    const ts = this.ts;
    const [sx, sy] = this.toScreen(p.x, p.y);
    if (isMe) {
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.beginPath(); ctx.moveTo(sx, sy - ts * 0.55); ctx.lineTo(sx - ts * 0.09, sy - ts * 0.68); ctx.lineTo(sx + ts * 0.09, sy - ts * 0.68); ctx.fill();
    }
    if (emote && emote.until > this.t) {
      const bx = sx, by = sy - ts * 0.95;
      ctx.fillStyle = 'rgba(255,255,255,0.95)';
      const w = ts * 0.7, h = ts * 0.55;
      ctx.beginPath(); ctx.roundRect(bx - w / 2, by - h / 2, w, h, ts * 0.15); ctx.fill();
      ctx.beginPath(); ctx.moveTo(bx - ts * 0.08, by + h / 2 - 1); ctx.lineTo(bx, by + h / 2 + ts * 0.12); ctx.lineTo(bx + ts * 0.08, by + h / 2 - 1); ctx.fill();
      ctx.font = `${Math.round(ts * 0.36)}px system-ui, "Segoe UI Emoji", "Apple Color Emoji"`;
      ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillStyle = '#111';
      ctx.fillText(EMOTE_TEXT[emote.k] || '•', bx, by + 1);
      ctx.textBaseline = 'alphabetic';
    }
  }

  drawAim(ctx, x, y, color, path) {
    const ts = this.ts;
    const [sx, sy] = this.toScreen(x, y);
    ctx.strokeStyle = color || '#fff';
    if (path) {
      ctx.globalAlpha = 0.6; ctx.lineWidth = Math.max(1.5, ts * 0.045); ctx.lineCap = 'round';
      ctx.setLineDash([1, ts * 0.17]); ctx.lineDashOffset = -this.t * ts;
      ctx.beginPath(); path.forEach((q, i) => ctx[i ? 'lineTo' : 'moveTo'](...this.toScreen(q[0], q[1]))); ctx.stroke();
      ctx.globalAlpha = 1; ctx.lineCap = 'butt';
    }
    ctx.lineWidth = Math.max(1.5, ts * 0.05);
    ctx.setLineDash([ts * 0.15, ts * 0.1]);
    ctx.lineDashOffset = -this.t * ts;
    ctx.beginPath(); ctx.arc(sx, sy, ts * 0.58, 0, Math.PI * 2); ctx.stroke();
    ctx.setLineDash([]);
  }

  drawPing(ctx, pg) {
    const ts = this.ts;
    const [sx, sy] = this.toScreen(pg.x, pg.y);
    const age = this.t - pg.t0;
    const col = pg.p === 0 ? COLORS.nova : COLORS.ask;
    for (let k = 0; k < 2; k++) {
      const a = ((age * 1.4 + k * 0.5) % 1);
      ctx.strokeStyle = col; ctx.globalAlpha = 1 - a; ctx.lineWidth = 2;
      ctx.beginPath(); ctx.arc(sx, sy, ts * (0.2 + a * 0.8), 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    ctx.fillStyle = col;
    ctx.beginPath(); ctx.moveTo(sx, sy); ctx.lineTo(sx - ts * 0.18, sy - ts * 0.4); ctx.lineTo(sx + ts * 0.18, sy - ts * 0.4); ctx.fill();
    ctx.beginPath(); ctx.arc(sx, sy - ts * 0.48, ts * 0.2, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#111'; ctx.font = `bold ${Math.round(ts * 0.28)}px system-ui`; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
    ctx.fillText(pg.k === 'look' ? '?' : '!', sx, sy - ts * 0.47);
    ctx.textBaseline = 'alphabetic';
    // Pil vid skärmkanten om pingen är utanför bilden
    if (sx < 0 || sy < 0 || sx > this.vw || sy > this.vh) {
      const cx = Math.max(24, Math.min(this.vw - 24, sx)), cy = Math.max(70, Math.min(this.vh - 24, sy));
      ctx.fillStyle = col;
      ctx.beginPath(); ctx.arc(cx, cy, 12, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#111'; ctx.font = 'bold 14px system-ui'; ctx.textBaseline = 'middle';
      ctx.fillText('!', cx, cy + 1);
      ctx.textBaseline = 'alphabetic';
    }
  }

  drawFx(ctx, dt) {
    const ts = this.ts;
    this.fx = this.fx.filter((f) => (f.t += dt * 1.3) < 1);
    for (const f of this.fx) {
      const [sx, sy] = this.toScreen(f.x, f.y);
      const a = 1 - f.t, e = 1 - (1 - f.t) * (1 - f.t);
      ctx.globalAlpha = a;
      ctx.strokeStyle = f.color || '#fff';
      if (f.kind === 'trail') {
        ctx.globalAlpha = a * a; ctx.lineWidth = Math.max(2, ts * 0.13 * a); ctx.lineCap = ctx.lineJoin = 'round';
        ctx.beginPath();
        f.pts.forEach((q, i) => {
          const [x, y] = this.toScreen(q[0], q[1]);
          if (!i) ctx.moveTo(x, y);
          else if (f.arc) { const [px, py] = this.toScreen(...f.pts[i - 1]); ctx.quadraticCurveTo((px + x) / 2, (py + y) / 2 - f.arc * ts * 2, x, y); } else ctx.lineTo(x, y);
        });
        ctx.stroke(); ctx.lineCap = 'butt'; ctx.lineJoin = 'miter';
        continue;
      }
      ctx.lineWidth = Math.max(1.5, ts * 0.08 * a);
      ctx.beginPath(); ctx.arc(sx, sy, ts * (0.2 + e * 1.3), 0, Math.PI * 2); ctx.stroke();
      ctx.lineWidth = Math.max(1, ts * 0.03 * a);
      ctx.beginPath(); ctx.arc(sx, sy, ts * (0.1 + e * 0.8), 0, Math.PI * 2); ctx.stroke();
    }
    ctx.globalAlpha = 1;
    // Partiklar
    if (!this.parts) this.parts = [];
    this.parts = this.parts.filter((p) => (p.life -= dt) > 0);
    for (const p of this.parts) {
      p.vy += p.grav * dt;
      p.vx *= 1 - dt * 1.5; p.vy *= 1 - dt * 0.8;
      p.x += p.vx * dt; p.y += p.vy * dt;
      const a = p.life / p.max;
      const [sx, sy] = this.toScreen(p.x, p.y);
      ctx.globalAlpha = Math.min(1, a * 1.4);
      if (p.glow) ctx.globalCompositeOperation = 'lighter';
      ctx.fillStyle = p.color;
      ctx.beginPath(); ctx.arc(sx, sy, Math.max(0.7, ts * p.size * (0.4 + a * 0.6)), 0, Math.PI * 2); ctx.fill();
      ctx.globalCompositeOperation = 'source-over';
    }
    ctx.globalAlpha = 1;
  }

  drawDark(ctx, sim, o) {
    const g = this.dark.getContext('2d');
    const d = this.dpr, ts = this.ts;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.globalCompositeOperation = 'source-over';
    g.clearRect(0, 0, this.dark.width, this.dark.height);
    g.fillStyle = 'rgba(2,3,10,0.94)';
    g.fillRect(0, 0, this.dark.width, this.dark.height);
    g.setTransform(d, 0, 0, d, 0, 0);
    g.globalCompositeOperation = 'destination-out';
    const hole = this.glowSprite('0,0,0', [[0, 1], [0.65, 0.85], [1, 0]]);
    const light = (x, y, r, a = 1) => {
      const [sx, sy] = this.toScreen(x, y), R = r * ts;
      if (sx < -R || sy < -R || sx > this.vw + R || sy > this.vh + R) return;
      g.globalAlpha = a;
      g.drawImage(hole, sx - R, sy - R, R * 2, R * 2);
      g.globalAlpha = 1;
    };
    sim.players.forEach((p, i) => {
      if (!p.alive) return;
      const pos = i === o.me ? p : this.disp.get('p' + i) || p;
      light(pos.x, pos.y, 1.7, 0.8);
      if (p.lantern) light(pos.x, pos.y, LANTERN_R + 0.9, 1);
    });
    for (let y = 0; y < sim.h; y++) for (let x = 0; x < sim.w; x++) if (sim.tiles[y][x] === 'E') light(x + 0.5, y + 0.5, 1.1, 0.6);
    for (const e of sim.ents) {
      if (e.removed) continue;
      if (e.type === 'shard' && !e.taken) light(e.x + 0.5, e.y + 0.5, 0.9, 0.7);
      else if (e.type === 'terminal' || e.type === 'receiver' || e.type === 'emitter') light(e.x + 0.5, e.y + 0.5, 0.9, 0.55);
      else if (e.type === 'sentry' || (e.type === 'shade' && e.awake && sim.present(e))) light(e.px, e.py, 0.8, 0.6);
      else if (e.type === 'crystal') light(e.x + 0.5, e.y + 0.5, e.active ? 1.9 : 0.8, e.active ? 0.9 : 0.6);
      else if (e.type === 'boss' && sim.present(e)) light(e.px, e.py, 2, 0.85);
      else if (['lamp', 'dial', 'glyph', 'portal', 'chime', 'golem'].includes(e.type)) light(e.x + 0.5, e.y + 0.5, e.on || e.lit ? 1.6 : 0.8, e.on || e.lit ? 0.85 : 0.6);
      else if (e.type === 'brazier') light(e.x + 0.5, e.y + 0.5, e.active ? 2.2 : 0.8, e.active ? 0.95 : 0.6);
      else if (e.type === 'checkpoint' && e.lit) light(e.x + 0.5, e.y + 0.5, 1.6, 0.8);
    }
    for (const b of sim.bridges) for (const [x, y] of b.tiles) light(x + 0.5, y + 0.5, 0.9, 0.5);
    g.lineCap = 'round'; g.lineJoin = 'round';
    for (const b of sim.beams) {
      g.beginPath();
      b.pts.forEach(([x, y], i) => { const [sx, sy] = this.toScreen(x, y); i ? g.lineTo(sx, sy) : g.moveTo(sx, sy); });
      g.strokeStyle = 'rgba(0,0,0,0.75)'; g.lineWidth = ts * 0.7; g.stroke();
    }
    if (sim.threadLine()) {
      const [a, b] = sim.players.map((p, i) => (i === o.me ? p : this.disp.get('p' + i) || p));
      g.beginPath(); g.moveTo(...this.toScreen(a.x, a.y)); g.lineTo(...this.toScreen(b.x, b.y));
      g.strokeStyle = 'rgba(0,0,0,0.45)'; g.lineWidth = ts * 1.5; g.stroke();
      g.strokeStyle = 'rgba(0,0,0,0.6)'; g.lineWidth = ts * 0.7; g.stroke();
    }
    for (const pg of o.pings || []) light(pg.x, pg.y, 0.9, 0.7);
    g.globalCompositeOperation = 'source-over';
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.dark, 0, 0);
    ctx.setTransform(d, 0, 0, d, 0, 0);
  }
}
