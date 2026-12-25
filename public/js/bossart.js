// Äventyrets bossar, ritade var för sig. Varje boss har en egen siluett och visar sin egen svaghet:
// rötter från källorna, is och kyla, visare och nyckel, två masker, och ett mörker som byter skepnad.
import { ABILITIES } from '../shared/sim.js';
import { HUB_R, HAND_R } from '../shared/bosses.js';
import { WORLDS } from '../shared/story.js';
import { FOE_ART, foeUnder, foeOver } from './foeart.js';

const TAU = Math.PI * 2;
export const ICE = '#9fe8ff', GOLD = '#ffd36b', NOVA = '#ffb547', ASK = '#3fd6c6';
export const poly = (g, pts, close = true) => { g.beginPath(); pts.forEach(([x, y], i) => (i ? g.lineTo(x, y) : g.moveTo(x, y))); if (close) g.closePath(); };
export const eyes = (g, r, col, dx = 0.3, y = -0.15, w = 0.12, h = 0.19, tilt = 0.25) => {
  g.fillStyle = col; g.shadowColor = col; g.shadowBlur = r * 0.35;
  for (const k of [-1, 1]) { g.beginPath(); g.ellipse(k * r * dx, r * y, r * w, r * h, k * tilt, 0, TAU); g.fill(); }
  g.shadowBlur = 0;
};

// De här slår mot en punkt, eller inte alls: ingen bana på golvet
const NO_LANE = new Set(['thorn', 'magpie', 'yeti', 'angler', 'jack', 'mimic', 'maestro']);
export function drawAdventureBoss(R, ctx, sim, e, o, dt, frozen) {
  if (e.mode === 'dead') return;
  const ts = R.ts, p = R.smooth('e' + e.id, e.px, e.py, dt, 20), [x, y] = R.toScreen(p.x, p.y);
  const s = { R, ctx, sim, e, dt, frozen, ts, x, y, t: R.t, asleep: e.mode === 'sleep', stun: e.mode === 'stun', open: e.mode === 'stuck', angry: e.mode === 'aim' || e.mode === 'dash', ph: e.phases[Math.min(e.layer, e.phases.length - 1)] || {} };
  // The Unlit bär ett gammalt ansikte: samma varelse, men av mörker
  s.worn = !!sim.level?.acts && e.kind !== 'unlit';
  if (s.worn) for (let i = 0; i < 7; i++) {
    const a = s.t * (0.5 + i * 0.06) + i * 0.9, q = ts * (1.1 + 0.2 * Math.sin(s.t * 3 + i * 2));
    ctx.fillStyle = 'rgba(10,4,26,0.45)'; ctx.beginPath(); ctx.arc(x + Math.cos(a) * q * 0.8, y + Math.sin(a) * q * 0.65, ts * 0.5, 0, TAU); ctx.fill();
    if (Math.random() < dt * 1.5) R.part(e.px + Math.cos(a) * 0.8, e.py + Math.sin(a) * 0.7, 0, -0.7, 1, '#8a5cff', 0.045, -0.3, true);
  }
  foeUnder(s);
  // Varning: banan den tänker kasta sig längs
  if (s.angry && !NO_LANE.has(e.kind)) {
    const [tx, ty] = R.toScreen(e.tx, e.ty);
    ctx.lineCap = 'round'; ctx.strokeStyle = `rgba(255,70,90,${0.16 + 0.12 * Math.sin(s.t * 24)})`; ctx.lineWidth = ts * 1.7;
    ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, ty); ctx.stroke(); ctx.lineCap = 'butt';
  }
  const top = (ART[e.kind] || FOE_ART[e.kind])(s);
  s.x = x; s.y = y;
  foeOver(s);
  if (e.bind > 0.01) R.timerArc(ctx, x, y, ts * (e.kind === 'sundered' ? 0.85 : 1.15), e.bind, '#fff3cf');
  // Ett ljus per lager som är kvar
  const acts = sim.level?.acts, all = acts ? acts.length - 1 + acts[acts.length - 1].entities.find((q) => q.type === 'boss').phases.length : e.phases.length;
  if (!s.asleep && !e.half) for (let i = 0; i < all; i++) {
    ctx.fillStyle = i < all - (acts ? sim.act : 0) - e.layer ? GOLD : 'rgba(255,255,255,0.15)';
    const px = x + (i - (all - 1) / 2) * ts * 0.28, py = y - ts * top;
    poly(ctx, [[px, py - ts * 0.12], [px + ts * 0.09, py], [px, py + ts * 0.12], [px - ts * 0.09, py]]); ctx.fill();
  }
  if (frozen) R.timerArc(ctx, x, y, ts * 1.25, (e.frozenUntil - sim.time) / ABILITIES.freeze.duration, ICE);
}

export const body = (s, key, size, paint, { bob = 0.06, alpha = 1, shadow = 1.7, sx = 1, rot = 0 } = {}) => {
  const { R, ctx, ts, x, y, e } = s;
  if (shadow) R.put(ctx, R.shadowSprite(0.45), 'shadow:0.45', x, y + ts * 0.85, ts * shadow, ts * 0.42);
  const shake = e.mode === 'aim' ? Math.sin(s.t * 60) * ts * 0.05 : 0, up = s.frozen ? 0 : Math.sin(s.t * 2.2 + (e.half ? 2 : 0)) * ts * bob;
  if (s.worn) {
    const own = paint; key += ':worn';
    paint = (g, u) => { own(g, u); g.shadowBlur = 0; g.globalCompositeOperation = 'source-atop'; g.fillStyle = 'rgba(26,8,64,0.6)'; g.fillRect(-u * size, -u * size, u * size * 2, u * size * 2); g.globalCompositeOperation = 'source-over'; };
  }
  R.put(ctx, R.sprite(key, size, size, paint), key, x + shake, y + up, ts * size, ts * size, rot, sx, s.frozen ? 1 : 1 + Math.sin(s.t * 3) * 0.02, 0, 0, s.stun ? 0.6 : alpha);
};

const ART = {
  // Ett taggigt hjärta i en krans av blad. Gröna ådror löper hit från varje källa som ännu är öppen.
  thorn(s) {
    const { R, ctx, sim, e, ts, x, y, t } = s, wilted = e.layer >= e.phases.length - 1;
    ctx.lineCap = 'round';
    for (const w of sim.ents) {
      if (w.type !== 'plate' || !w.well || w.sealed) continue;
      const [wx, wy] = R.toScreen(w.x + 0.5, w.y + 0.5), dx = x - wx, dy = y - wy, l = Math.hypot(dx, dy) || 1, bend = Math.sin(w.x * 3 + w.y) * ts * 0.9;
      const mx = wx + dx / 2 - (dy / l) * bend, my = wy + dy / 2 + (dx / l) * bend;
      for (const [width, col] of [[0.2, 'rgba(20,50,20,0.75)'], [0.1, '#4f9a45']]) { ctx.strokeStyle = col; ctx.lineWidth = ts * width; ctx.beginPath(); ctx.moveTo(wx, wy); ctx.quadraticCurveTo(mx, my, x, y); ctx.stroke(); }
      // Ljuset som sugs upp ur källan
      for (let i = 0; i < 4; i++) {
        const k = (t * 0.35 + i / 4) % 1, a = (1 - k) * (1 - k), b = 2 * k * (1 - k), c = k * k;
        ctx.fillStyle = '#d4ffb0'; ctx.beginPath(); ctx.arc(a * wx + b * mx + c * x, a * wy + b * my + c * y, ts * 0.07, 0, TAU); ctx.fill();
      }
    }
    ctx.lineCap = 'butt';
    // Golvet spricker först, sedan skjuter taggarna upp
    const up = e.mode === 'dash';
    if (e.mode === 'aim' || up) for (const [zx, zy] of e.zones || []) {
      const [cx, cy] = R.toScreen(zx + 0.5, zy + 0.5);
      ctx.fillStyle = up ? 'rgba(60,20,30,0.55)' : `rgba(255,70,90,${0.2 + 0.14 * Math.sin(t * 22)})`;
      ctx.fillRect(cx - ts * 0.48, cy - ts * 0.48, ts * 0.96, ts * 0.96);
      if (up) for (const [ox, h] of [[-0.26, 0.55], [0, 0.85], [0.26, 0.6]]) {
        ctx.fillStyle = '#3f6b33'; ctx.strokeStyle = '#c9f29a'; ctx.lineWidth = Math.max(1, ts * 0.03);
        poly(ctx, [[cx + (ox - 0.12) * ts, cy + ts * 0.38], [cx + ox * ts * 1.2, cy + (0.38 - h) * ts], [cx + (ox + 0.12) * ts, cy + ts * 0.38]]); ctx.fill(); ctx.stroke();
      } else {
        ctx.strokeStyle = 'rgba(255,210,170,0.85)'; ctx.lineWidth = Math.max(1, ts * 0.04);
        poly(ctx, [[cx - ts * 0.35, cy - ts * 0.1], [cx - ts * 0.08, cy + ts * 0.06], [cx + ts * 0.06, cy - ts * 0.12], [cx + ts * 0.34, cy + ts * 0.14]], false); ctx.stroke();
      }
    }
    body(s, `thorn:${s.asleep ? 's' : s.angry ? 'r' : 'a'}:${wilted ? 1 : 0}`, 3.4, (g, u) => {
      const r = u * 0.95, leaf = wilted ? ['#6b4a2a', '#8f6a3a'] : ['#234f27', '#3f8a3c'];
      for (let i = 0; i < 11; i++) {
        g.save(); g.rotate((i / 11) * TAU); g.fillStyle = leaf[i % 2]; g.strokeStyle = 'rgba(10,20,8,0.7)'; g.lineWidth = u * 0.03;
        const l = wilted ? 1.25 : 1.6;
        g.beginPath(); g.moveTo(-r * 0.26, -r * 0.6); g.quadraticCurveTo(-r * 0.32, -r * 1.2, 0, -r * l); g.quadraticCurveTo(r * 0.32, -r * 1.2, r * 0.26, -r * 0.6); g.fill(); g.stroke(); g.restore();
      }
      const gr = g.createRadialGradient(0, -r * 0.2, r * 0.1, 0, 0, r * 0.95);
      gr.addColorStop(0, wilted ? '#ffd0a0' : '#ff9ab0'); gr.addColorStop(0.5, wilted ? '#b06a50' : '#b02a55'); gr.addColorStop(1, wilted ? '#5a3428' : '#4a0f2e');
      g.fillStyle = gr; g.strokeStyle = '#2a0a1a'; g.lineWidth = u * 0.05;
      g.beginPath(); g.moveTo(0, r * 0.9); g.bezierCurveTo(-r * 1.25, r * 0.1, -r * 0.75, -r * 0.95, 0, -r * 0.5); g.bezierCurveTo(r * 0.75, -r * 0.95, r * 1.25, r * 0.1, 0, r * 0.9); g.fill(); g.stroke();
      g.fillStyle = '#f3e3b0';
      for (const [tx, ty, a] of [[-0.62, -0.3, -0.9], [0.62, -0.3, 0.9], [-0.55, 0.3, -2], [0.55, 0.3, 2], [0, -0.52, 0]]) { g.save(); g.translate(tx * r, ty * r); g.rotate(a); poly(g, [[-r * 0.1, 0], [0, -r * 0.34], [r * 0.1, 0]]); g.fill(); g.restore(); }
      if (s.asleep) { g.strokeStyle = '#ffd0da'; g.lineWidth = u * 0.05; for (const k of [-1, 1]) { g.beginPath(); g.arc(k * r * 0.28, -r * 0.02, r * 0.14, 0.2, Math.PI - 0.2); g.stroke(); } }
      else eyes(g, r, s.angry ? '#fff0f0' : '#ffe9a0', 0.28, -0.02, 0.13, 0.17, -0.35);
    }, { bob: 0 });
    return 2;
  },

  // En kung av dimma och snö. Fryses han blir han till hård, spröd is.
  rime(s) {
    const { R, ctx, ts, x, y, t, e, frozen, dt } = s;
    if (!frozen) {
      for (let i = 0; i < 3; i++) { ctx.fillStyle = `rgba(200,235,255,${0.1 - i * 0.025})`; ctx.beginPath(); ctx.ellipse(x + Math.sin(t * 0.9 + i * 2) * ts * 0.3, y + ts * 0.55, ts * (1.3 + i * 0.35), ts * (0.4 + i * 0.08), 0, 0, TAU); ctx.fill(); }
      if (Math.random() < dt * 14) R.part(e.px + (Math.random() - 0.5) * 2, e.py + (Math.random() - 0.5) * 1.6, (Math.random() - 0.5) * 0.4, 0.3, 1, '#e6f8ff', 0.035, 0.2, true);
    }
    body(s, `rime:${frozen ? 'f' : s.asleep ? 's' : s.angry ? 'r' : 'a'}`, 3.2, (g, u) => {
      const r = u * 0.95;
      // Mantel i facetter
      const m = [[0, -r * 0.75], [r * 0.62, -r * 0.35], [r * 0.95, r * 0.8], [r * 0.4, r * 0.95], [0, r * 0.8], [-r * 0.4, r * 0.95], [-r * 0.95, r * 0.8], [-r * 0.62, -r * 0.35]];
      poly(g, m); const gr = g.createLinearGradient(0, -r, 0, r); gr.addColorStop(0, frozen ? '#e9fbff' : '#7fb6d8'); gr.addColorStop(1, frozen ? '#7fd4f2' : '#22456b');
      g.fillStyle = gr; g.globalAlpha = frozen ? 1 : 0.88; g.fill(); g.globalAlpha = 1; g.strokeStyle = frozen ? '#ffffff' : '#c4ecff'; g.lineWidth = u * (frozen ? 0.07 : 0.04); g.stroke();
      g.fillStyle = 'rgba(255,255,255,0.22)'; poly(g, [[0, -r * 0.75], [r * 0.62, -r * 0.35], [r * 0.15, r * 0.4]]); g.fill();
      g.fillStyle = 'rgba(5,25,60,0.25)'; poly(g, [[-r * 0.62, -r * 0.35], [-r * 0.1, r * 0.3], [-r * 0.95, r * 0.8]]); g.fill();
      // Ansikte med skägg av istappar
      g.fillStyle = frozen ? '#bfeeff' : '#122c4a'; g.beginPath(); g.ellipse(0, -r * 0.3, r * 0.42, r * 0.4, 0, 0, TAU); g.fill();
      g.fillStyle = '#e4f7ff'; for (let i = -3; i <= 3; i++) { poly(g, [[(i - 0.5) * r * 0.13, -r * 0.08], [(i + 0.5) * r * 0.13, -r * 0.08], [i * r * 0.12, r * (0.5 - Math.abs(i) * 0.1)]]); g.fill(); }
      // Krona av istappar
      g.fillStyle = '#dff6ff'; g.strokeStyle = '#6fb9dc'; g.lineWidth = u * 0.025;
      for (let i = -3; i <= 3; i++) { const h = 1.55 - Math.abs(i) * 0.17 - (i % 2 ? 0.12 : 0); poly(g, [[i * r * 0.17 - r * 0.1, -r * 0.6], [i * r * 0.23, -r * h], [i * r * 0.17 + r * 0.1, -r * 0.6]]); g.fill(); g.stroke(); }
      g.fillStyle = '#4f9fd0'; g.fillRect(-r * 0.58, -r * 0.68, r * 1.16, r * 0.12);
      if (!s.asleep) eyes(g, r, frozen ? '#3b7fa6' : s.angry ? '#ff6a7c' : '#aef4ff', 0.18, -0.36, 0.08, 0.1);
      if (frozen) { g.strokeStyle = 'rgba(60,130,170,0.8)'; g.lineWidth = u * 0.04; poly(g, [[-r * 0.5, r * 0.1], [-r * 0.1, r * 0.25], [-r * 0.25, r * 0.6]], false); g.stroke(); poly(g, [[r * 0.45, -r * 0.1], [r * 0.2, r * 0.3], [r * 0.5, r * 0.65]], false); g.stroke(); }
    }, { alpha: frozen ? 1 : 0.9 });
    return 1.95;
  },

  // Ett urverk stort som salen. Visaren sveper runt och nyckeln sitter i navet.
  clock(s) {
    const { R, ctx, e, ts, dt, t, frozen } = s, ph = s.ph, [x, y] = R.toScreen(e.x + 0.5, e.y + 0.5);
    s.x = x; s.y = y;
    // Servern skickar vinkeln i små steg. Här glider visaren mjukt mellan dem.
    if (e.vis === undefined || Math.abs(e.vis - e.ang) > 0.5) e.vis = e.ang;
    if (!frozen && e.mode === 'chase') e.vis += (ph.speed || 0) * dt;
    e.vis += (e.ang - e.vis) * Math.min(1, dt * 8);
    ctx.strokeStyle = 'rgba(255,211,107,0.22)'; ctx.lineWidth = ts * 0.05;
    ctx.beginPath(); ctx.arc(x, y, HAND_R * ts, 0, TAU); ctx.stroke();
    for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU, r0 = (i % 3 ? 8.2 : 7.8) * ts; ctx.lineWidth = ts * (i % 3 ? 0.06 : 0.14); ctx.beginPath(); ctx.moveTo(x + Math.cos(a) * r0, y + Math.sin(a) * r0); ctx.lineTo(x + Math.cos(a) * HAND_R * ts, y + Math.sin(a) * HAND_R * ts); ctx.stroke(); }
    const dir = Math.sign(ph.speed || 1);
    if (!s.stun) for (let i = 0; i < (ph.hands || 1); i++) {
      const a = e.vis + (i * TAU) / (ph.hands || 1);
      // Skenet framför visaren visar vart den är på väg
      if (!s.asleep && !frozen) { ctx.fillStyle = 'rgba(255,90,80,0.11)'; ctx.beginPath(); ctx.arc(x, y, HAND_R * ts, a, a + dir * 0.32, dir < 0); ctx.arc(x, y, HUB_R * ts, a + dir * 0.32, a, dir > 0); ctx.fill(); }
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      const w = ts * 0.3;
      ctx.fillStyle = 'rgba(0,0,0,0.35)'; poly(ctx, [[HUB_R * ts, -w * 0.4 + ts * 0.16], [HAND_R * ts, ts * 0.16], [HUB_R * ts, w + ts * 0.16]]); ctx.fill();
      poly(ctx, [[HUB_R * ts * 0.7, -w * 0.5], [HAND_R * ts * 0.82, -w], [HAND_R * ts, 0], [HAND_R * ts * 0.82, w], [HUB_R * ts * 0.7, w * 0.5]]);
      ctx.fillStyle = frozen ? '#a8e6ff' : s.asleep ? '#6b5a36' : '#e2b452'; ctx.fill(); ctx.strokeStyle = frozen ? '#fff' : '#5a3a10'; ctx.lineWidth = ts * 0.06; ctx.stroke();
      ctx.strokeStyle = 'rgba(255,255,255,0.5)'; ctx.lineWidth = ts * 0.04; ctx.beginPath(); ctx.moveTo(HUB_R * ts, 0); ctx.lineTo(HAND_R * ts * 0.95, 0); ctx.stroke();
      ctx.restore();
    }
    // Navet: kugghjul som snurrar, höljet i färg och nyckeln i mitten
    const gear = `clock:gear:${s.asleep ? 1 : 0}`;
    R.put(ctx, R.sprite(gear, 3, 3, (g, u) => {
      const r = u * 1.1; g.fillStyle = s.asleep ? '#6d5a35' : '#b98534'; g.strokeStyle = '#3c2508'; g.lineWidth = u * 0.06;
      g.beginPath(); for (let i = 0; i < 48; i++) { const a = (i / 48) * TAU, q = i % 4 < 2 ? r * 1.18 : r; g.lineTo(Math.cos(a) * q, Math.sin(a) * q); } g.closePath(); g.fill(); g.stroke();
      g.fillStyle = '#2a1a0a'; g.beginPath(); g.arc(0, 0, r * 0.72, 0, TAU); g.fill();
    }), gear, x, y, ts * 3, ts * 3, e.vis * 2);
    const col = R.channelColor(ph.shield?.[0] || 'a');
    ctx.save(); ctx.translate(x, y); ctx.rotate(e.shut ? 0 : e.bind * TAU);
    ctx.fillStyle = e.shut ? '#8b7a55' : '#ffe9a8'; if (!e.shut) { ctx.shadowColor = '#ffe08a'; ctx.shadowBlur = ts * 0.5; }
    ctx.beginPath(); ctx.arc(0, -ts * 0.26, ts * 0.24, 0, TAU); ctx.arc(0, -ts * 0.26, ts * 0.11, 0, TAU, true); ctx.fill();
    ctx.fillRect(-ts * 0.06, -ts * 0.05, ts * 0.12, ts * 0.5); ctx.fillRect(0, ts * 0.22, ts * 0.2, ts * 0.08); ctx.fillRect(0, ts * 0.36, ts * 0.15, ts * 0.08); ctx.restore();
    if (!s.asleep) {
      ctx.globalAlpha = e.shut ? 1 : 0.5; ctx.strokeStyle = col; ctx.lineWidth = ts * (e.shut ? 0.16 : 0.05);
      const open = e.shut ? 0 : 0.5;
      for (let i = 0; i < 4; i++) { ctx.beginPath(); ctx.arc(x, y, ts * 0.82, t * 0.2 + i * (TAU / 4) + open, t * 0.2 + (i + 1) * (TAU / 4) - 0.06 - open); ctx.stroke(); }
      ctx.globalAlpha = 1;
      if (e.shut) R.pips(ctx, x, y + ts * 1.02, ph.shield || []);
    }
    return 1.75;
  },

  // Två masker som hör ihop: en gråter och en hånler. Ringen visar vem den jagar.
  sundered(s) {
    const { R, ctx, sim, e, ts, x, y, t, frozen } = s;
    if (!e.half) {
      const o = sim.ents.find((q) => q.type === 'boss' && q.half), b = o && (R.disp.get('e' + o.id) || { x: o.px, y: o.py });
      if (b && !s.asleep) {
        // Den slitna tråden mellan dem
        const [bx, by] = R.toScreen(b.x, b.y), dx = bx - x, dy = by - y;
        ctx.strokeStyle = `rgba(200,150,255,${0.35 + 0.15 * Math.sin(t * 5)})`; ctx.lineWidth = ts * 0.06; ctx.setLineDash([ts * 0.16, ts * 0.2]); ctx.lineDashOffset = -t * ts * 0.4;
        ctx.beginPath(); ctx.moveTo(x, y); ctx.quadraticCurveTo(x + dx / 2 - dy * 0.12, y + dy / 2 + dx * 0.12, bx, by); ctx.stroke(); ctx.setLineDash([]);
      }
    }
    if (!s.asleep && !s.stun && e.mode !== 'stuck') {
      ctx.strokeStyle = (e.half ? 1 : 0) ^ (e.layer % 2) ? ASK : NOVA; ctx.lineWidth = ts * 0.07; ctx.globalAlpha = 0.85;
      ctx.beginPath(); ctx.ellipse(x, y + ts * 0.8, ts * 0.72, ts * 0.22, 0, 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
    }
    // Fastklamrade: en guldring kring dem när Tråden biter, en bruten ring i Novas färg när de står i mörkret
    if (e.mode === 'stuck' && !s.asleep) {
      ctx.strokeStyle = e.shut ? NOVA : '#ffd36b'; ctx.lineWidth = ts * 0.1; ctx.globalAlpha = 0.65 + 0.3 * Math.sin(t * 6); if (e.shut) ctx.setLineDash([ts * 0.2, ts * 0.18]);
      ctx.beginPath(); ctx.arc(x, y, ts * 1.02, 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1;
    }
    const scorn = !!e.half;
    body(s, `mask:${scorn ? 1 : 0}:${frozen ? 'f' : s.asleep ? 's' : 'a'}`, 2.4, (g, u) => {
      const r = u * 0.82;
      // Trasig slöja bakom masken
      g.fillStyle = scorn ? '#4a1238' : '#1d2358'; g.beginPath(); g.moveTo(-r * 0.8, -r * 0.2);
      for (let i = 0; i <= 8; i++) g.lineTo(-r * 0.8 + i * r * 0.2, r * (i % 2 ? 0.75 : 1.2));
      g.lineTo(r * 0.8, -r * 0.2); g.fill();
      const gr = g.createLinearGradient(-r, -r, r, r); gr.addColorStop(0, frozen ? '#e6fbff' : scorn ? '#ffe3d6' : '#eef0ff'); gr.addColorStop(1, frozen ? '#8fdcf5' : scorn ? '#c58a8f' : '#8d93c9');
      g.fillStyle = gr; g.strokeStyle = scorn ? '#5a1030' : '#20245a'; g.lineWidth = u * 0.05;
      g.beginPath(); g.moveTo(-r * 0.72, -r * 0.7); g.quadraticCurveTo(0, -r * 1.05, r * 0.72, -r * 0.7); g.bezierCurveTo(r * 0.85, r * 0.2, r * 0.4, r * 0.85, 0, r * 0.9); g.bezierCurveTo(-r * 0.4, r * 0.85, -r * 0.85, r * 0.2, -r * 0.72, -r * 0.7); g.fill(); g.stroke();
      // Den ena halvan av en spricka som passar den andra
      g.lineWidth = u * 0.04; const k = scorn ? -1 : 1; poly(g, [[k * r * 0.68, -r * 0.5], [k * r * 0.42, -r * 0.42], [k * r * 0.5, -r * 0.2]], false); g.stroke();
      g.fillStyle = '#170a20'; g.strokeStyle = '#170a20'; g.lineWidth = u * 0.08; g.lineCap = 'round';
      for (const q of [-1, 1]) { g.save(); g.translate(q * r * 0.32, -r * 0.22); g.rotate(q * (scorn ? 0.45 : -0.4)); g.beginPath(); g.ellipse(0, 0, r * 0.2, r * (scorn ? 0.1 : 0.14), 0, 0, TAU); g.fill(); g.restore(); }
      g.beginPath(); if (scorn) g.arc(r * 0.05, r * 0.12, r * 0.4, 0.15, Math.PI * 0.8); else g.arc(0, r * 0.72, r * 0.32, Math.PI * 1.15, Math.PI * 1.85); g.stroke();
      if (!scorn) { g.fillStyle = '#7fc7ff'; for (const [q, l] of [[-0.36, 0.42], [0.34, 0.26]]) { g.beginPath(); g.ellipse(q * r, (l - 0.08) * r, r * 0.05, r * 0.15, 0, 0, TAU); g.fill(); } }
      if (!s.asleep && !frozen) eyes(g, r, scorn ? '#ff9a7a' : '#a8c8ff', 0.32, -0.22, 0.06, 0.06, 0);
    }, { bob: 0.1, shadow: 1.2, rot: frozen ? 0 : Math.sin(t * 1.7 + (scorn ? 1 : 0)) * 0.08 });
    return 1.45;
  },

  // Den sista väktaren: skugga, is och eld i tur och ordning, och till sist en ensam gestalt på altaret
  unlit(s) {
    const { R, ctx, ts, x, y, t, e, dt, frozen } = s, form = s.ph.form, [ax, ay] = e.altar ? R.toScreen(e.altar[0] + 0.5, e.altar[1] + 0.5) : [x, y];
    // Altaret med de fem lågorna
    ctx.strokeStyle = 'rgba(255,211,107,0.5)'; ctx.lineWidth = ts * 0.06; ctx.beginPath(); ctx.ellipse(ax, ay + ts * 0.3, ts * 1.2, ts * 0.8, 0, 0, TAU); ctx.stroke();
    // De tjugofyra glöderna tänds en efter en medan Tråden brinner. Den tjugofemte är den själv.
    const lit = form === 'altar' ? Math.round(e.bind * 24) : 0;
    WORLDS.slice(0, 24).forEach((w, i) => { const a = (i / 24) * TAU + t * 0.15, on = i < lit; ctx.fillStyle = w.color; ctx.globalAlpha = on ? 1 : 0.35; ctx.beginPath(); ctx.arc(ax + Math.cos(a) * ts * 1.45, ay + ts * 0.25 + Math.sin(a) * ts * 1.05, ts * (on ? 0.13 + 0.03 * Math.sin(t * 9 + i) : 0.07), 0, TAU); ctx.fill(); });
    ctx.globalAlpha = 1;
    const edge = frozen || form === 'ice' ? '#8fe3ff' : form === 'beam' ? '#ff7a3a' : form === 'altar' ? '#d7c4ff' : '#9a6bff', rim = e.shut && !s.stun && !s.asleep;
    for (let i = 0; i < 7; i++) {
      const a = t * (0.6 + i * 0.05) + i * 0.9, q = ts * (1 + 0.16 * Math.sin(t * 3 + i * 2));
      ctx.fillStyle = `rgba(8,4,20,0.4)`; ctx.beginPath(); ctx.arc(x + Math.cos(a) * q * 0.75, y + Math.sin(a) * q * 0.6, ts * 0.45, 0, TAU); ctx.fill();
    }
    if (form === 'beam' && Math.random() < dt * 18) R.part(e.px + (Math.random() - 0.5) * 1.2, e.py + 0.4, 0, -1.2, 0.8, '#ff9a4a', 0.05, -0.5, true);
    body(s, `unlit:${form}:${frozen ? 'f' : s.asleep ? 's' : s.angry ? 'r' : 'a'}`, 3.4, (g, u) => {
      const r = u * 0.95;
      g.fillStyle = frozen ? '#356c88' : '#0a0614'; g.strokeStyle = edge; g.lineWidth = u * 0.06; g.shadowColor = edge; g.shadowBlur = u * 0.3;
      if (form === 'ice') poly(g, [[0, -r * 1.4], [r * 0.35, -r * 0.8], [r * 0.95, -r * 0.9], [r * 0.75, -r * 0.1], [r * 1.15, r * 0.5], [r * 0.4, r * 0.95], [-r * 0.4, r * 0.95], [-r * 1.15, r * 0.5], [-r * 0.75, -r * 0.1], [-r * 0.95, -r * 0.9], [-r * 0.35, -r * 0.8]]);
      else if (form === 'beam') { g.beginPath(); g.moveTo(0, r); g.bezierCurveTo(-r * 1.3, r * 0.9, -r * 0.9, -r * 0.2, -r * 0.75, -r * 0.9); g.quadraticCurveTo(-r * 0.4, -r * 0.3, -r * 0.1, -r * 1.5); g.quadraticCurveTo(r * 0.25, -r * 0.5, r * 0.7, -r * 1.05); g.bezierCurveTo(r * 0.85, -r * 0.2, r * 1.3, r * 0.9, 0, r); g.closePath(); }
      else if (form === 'altar') { g.beginPath(); g.moveTo(0, -r * 1.25); g.bezierCurveTo(r * 0.6, -r * 1.1, r * 0.5, -r * 0.4, r * 0.75, r * 0.95); g.quadraticCurveTo(0, r * 1.1, -r * 0.75, r * 0.95); g.bezierCurveTo(-r * 0.5, -r * 0.4, -r * 0.6, -r * 1.1, 0, -r * 1.25); }
      else { g.beginPath(); g.moveTo(-r * 0.8, r * 0.9); g.bezierCurveTo(-r * 1.2, -r * 0.5, -r * 0.6, -r * 1.2, 0, -r * 1.2); g.bezierCurveTo(r * 0.6, -r * 1.2, r * 1.2, -r * 0.5, r * 0.8, r * 0.9); for (let i = 1; i <= 8; i++) g.lineTo(r * (0.8 - i * 0.2), r * (i % 2 ? 0.55 : 1)); g.closePath(); }
      g.fill(); g.shadowBlur = 0; g.stroke();
      if (form === 'altar') { g.fillStyle = '#221a3a'; g.beginPath(); g.ellipse(0, -r * 0.65, r * 0.34, r * 0.38, 0, 0, TAU); g.fill(); g.strokeStyle = '#8f80c0'; g.beginPath(); g.moveTo(-r * 0.4, r * 0.2); g.quadraticCurveTo(0, r * 0.5, r * 0.4, r * 0.2); g.stroke(); }
      if (!s.asleep) eyes(g, r, s.angry ? '#ff4a5e' : form === 'beam' ? '#ffd08a' : form === 'ice' ? '#d4f6ff' : '#f4ecff', form === 'altar' ? 0.13 : 0.3, form === 'altar' ? -0.65 : -0.3, form === 'altar' ? 0.06 : 0.11, form === 'altar' ? 0.08 : 0.2);
    });
    // Så länge ingen lykta når den glider Tråden av
    if (rim) { ctx.strokeStyle = 'rgba(160,120,255,0.8)'; ctx.lineWidth = ts * 0.08; for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(x, y, ts * 1.3, t * 0.7 + i * Math.PI / 3, t * 0.7 + i * Math.PI / 3 + 0.8); ctx.stroke(); } }
    return 2;
  },
};

// En källa som Mother Thorn dricker ur: en damm med grönt ljus, eller en sten som täpper till den
export function drawWell(R, ctx, e, cx, cy, sim) {
  const ts = R.ts, t = R.t;
  ctx.fillStyle = '#1b2a1c'; ctx.beginPath(); ctx.arc(cx, cy, ts * 0.46, 0, TAU); ctx.fill();
  ctx.strokeStyle = '#7d8a78'; ctx.lineWidth = ts * 0.08; ctx.stroke();
  if (e.sealed) return;
  // I mörkret stänger ingen sten källan: då är vattnet mörkt och en bruten ring i Novas färg visar vad som fattas
  const lit = !sim || sim.lit(e.x, e.y);
  ctx.fillStyle = lit ? '#2f8f6a' : '#1c4a3c'; ctx.beginPath(); ctx.arc(cx, cy, ts * 0.36, 0, TAU); ctx.fill();
  if (!lit) { ctx.strokeStyle = NOVA; ctx.globalAlpha = 0.55 + 0.35 * Math.sin(t * 4); ctx.lineWidth = ts * 0.06; ctx.setLineDash([ts * 0.14, ts * 0.12]); ctx.beginPath(); ctx.arc(cx, cy, ts * 0.46, 0, TAU); ctx.stroke(); ctx.setLineDash([]); ctx.globalAlpha = 1; }
  for (let i = 0; i < 2; i++) { const k = (t * 0.5 + i / 2) % 1; ctx.strokeStyle = `rgba(200,255,190,${0.8 * (1 - k)})`; ctx.lineWidth = ts * 0.04; ctx.beginPath(); ctx.arc(cx, cy, ts * (0.06 + 0.3 * k), 0, TAU); ctx.stroke(); }
}
