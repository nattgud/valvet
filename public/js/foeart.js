// De tjugo bossarna från shared/foes.js, ritade var för sig. Varje boss har en egen siluett och visar sitt läge:
// när den är öppen för ett anfall snurrar samma gyllene ring runt alla, och det som ska användas just nu pulserar.
import { ICE, GOLD, NOVA, ASK, poly, eyes, body } from './bossart.js';
import { FOES } from '../shared/foes.js';

const TAU = Math.PI * 2, INK = '#1a1020';
const blob = (g, x, y, rx, ry, fill, line = INK, w = 0, rot = 0) => { g.beginPath(); g.ellipse(x, y, rx, ry, rot, 0, TAU); if (fill) { g.fillStyle = fill; g.fill(); } if (w) { g.strokeStyle = line; g.lineWidth = w; g.stroke(); } };
const form = (g, pts, fill, line = INK, w = 0) => { poly(g, pts); g.fillStyle = fill; g.fill(); if (w) { g.strokeStyle = line; g.lineWidth = w; g.stroke(); } };
const box = (g, x, y, w, h, r, fill, line = INK, lw = 0) => { g.beginPath(); g.roundRect(x, y, w, h, r); g.fillStyle = fill; g.fill(); if (lw) { g.strokeStyle = line; g.lineWidth = lw; g.stroke(); } };
const fade = (g, y0, y1, a, b) => { const q = g.createLinearGradient(0, y0, 0, y1); q.addColorStop(0, a); q.addColorStop(1, b); return q; };
const line = (g, pts, col, w) => { g.strokeStyle = col; g.lineWidth = w; g.lineCap = 'round'; g.lineJoin = 'round'; poly(g, pts, false); g.stroke(); };
// Ögon som är slutna i sömnen och kryss när bossen är omtöcknad
const look = (g, s, r, col, dx = 0.3, y = -0.15, w = 0.11, h = 0.17, tilt = 0.2) => {
  if (s.asleep || s.open) {
    g.strokeStyle = col; g.lineWidth = r * 0.07; g.lineCap = 'round';
    for (const k of [-1, 1]) {
      const x = k * r * dx, q = r * w * 1.1;
      g.beginPath();
      if (s.asleep) g.arc(x, r * y, q, 0.2, Math.PI - 0.2); else { g.moveTo(x - q, r * y - q); g.lineTo(x + q, r * y + q); g.moveTo(x + q, r * y - q); g.lineTo(x - q, r * y + q); }
      g.stroke();
    }
  } else eyes(g, r, s.angry ? '#ff5a68' : col, dx, y, w, h, tilt);
};
const st = (s) => (s.frozen ? 'f' : s.asleep ? 's' : s.open ? 'o' : s.angry ? 'r' : 'a');
// En ring på golvet: här landar slaget
const spot = (s, x, y, r, hot) => {
  const { R, ctx, ts, t } = s, [cx, cy] = R.toScreen(x, y);
  ctx.fillStyle = hot ? `rgba(255,60,80,${0.3 + 0.12 * Math.sin(t * 24)})` : 'rgba(10,6,24,0.4)';
  ctx.beginPath(); ctx.ellipse(cx, cy, r * ts, r * ts * 0.85, 0, 0, TAU); ctx.fill();
  ctx.strokeStyle = hot ? '#ff5f6d' : 'rgba(255,255,255,0.4)'; ctx.lineWidth = ts * 0.06; ctx.stroke();
};
// Det som bossens tur gäller just nu
const callOut = (s) => {
  if (s.asleep || !s.ph.shield) return;
  const { R, ctx, sim, ts, t } = s;
  for (const o of sim.ents) {
    if (!(o.type === 'plate' || o.type === 'receiver') || !s.ph.shield.includes(o.out)) continue;
    const [x, y] = R.toScreen(o.x + 0.5, o.y + 0.5), k = (t * 0.9) % 1;
    ctx.strokeStyle = GOLD; ctx.lineWidth = ts * 0.06;
    ctx.globalAlpha = 0.9; ctx.beginPath(); ctx.arc(x, y, ts * 0.56, 0, TAU); ctx.stroke();
    ctx.globalAlpha = 0.6 * (1 - k); ctx.beginPath(); ctx.arc(x, y, ts * (0.56 + 0.5 * k), 0, TAU); ctx.stroke(); ctx.globalAlpha = 1;
  }
};

export function foeUnder(s) {
  const { R, ctx, e, ts, t } = s;
  callOut(s);
  if (e.kind === 'magpie' && e.mode !== 'chase' && (s.angry || e.mode === 'dash')) spot(s, e.tx, e.ty, 1, true);
  if (e.kind === 'angler' && s.angry) spot(s, e.tx, e.ty, 1.3, true);
  if (e.kind === 'jack' && s.angry) spot(s, e.px, e.py, 2.3, true);
  if (e.kind === 'yeti' && e.mode === 'aim') spot(s, e.tx, e.ty, 1.3, e.shut);
  if (s.open) {
    ctx.strokeStyle = GOLD; ctx.lineWidth = ts * 0.09; ctx.setLineDash([ts * 0.3, ts * 0.22]); ctx.lineDashOffset = -t * ts;
    ctx.beginPath(); ctx.arc(s.x, s.y, ts * (1.3 + 0.06 * Math.sin(t * 7)), 0, TAU); ctx.stroke(); ctx.setLineDash([]);
  }
}

const SHOT = { librarian: '#e8d9b0', angler: '#5a4a9a', jack: '#ff9ecb', rose: '#ffc4dd', kiln: '#ff9a4a', mimic: '#ffcf4a' };
export function foeOver(s) {
  const { R, ctx, e, ts, t } = s;
  for (const [sx, sy, vx, vy] of e.shots || []) {
    const [x, y] = R.toScreen(sx, sy), a = Math.atan2(vy, vx);
    ctx.save(); ctx.translate(x, y); ctx.shadowColor = SHOT[e.kind]; ctx.shadowBlur = ts * 0.25;
    ctx.fillStyle = SHOT[e.kind]; ctx.strokeStyle = INK; ctx.lineWidth = ts * 0.04;
    if (e.kind === 'librarian') { ctx.rotate(t * 7); ctx.fillRect(-ts * 0.24, -ts * 0.17, ts * 0.48, ts * 0.34); ctx.strokeRect(-ts * 0.24, -ts * 0.17, ts * 0.48, ts * 0.34); ctx.beginPath(); ctx.moveTo(0, -ts * 0.17); ctx.lineTo(0, ts * 0.17); ctx.stroke(); }
    else if (e.kind === 'rose') { ctx.rotate(a); poly(ctx, [[ts * 0.34, 0], [-ts * 0.12, -ts * 0.13], [-ts * 0.3, 0], [-ts * 0.12, ts * 0.13]]); ctx.fill(); ctx.stroke(); }
    else if (e.kind === 'jack') { ctx.rotate(t * 9); poly(ctx, Array.from({ length: 10 }, (_, i) => [Math.cos((i * TAU) / 10) * ts * (i % 2 ? 0.12 : 0.27), Math.sin((i * TAU) / 10) * ts * (i % 2 ? 0.12 : 0.27)])); ctx.fill(); ctx.stroke(); }
    else { ctx.beginPath(); ctx.arc(0, 0, ts * 0.21, 0, TAU); ctx.fill(); ctx.stroke(); ctx.fillStyle = 'rgba(255,255,255,0.6)'; ctx.beginPath(); ctx.arc(-ts * 0.06, -ts * 0.07, ts * 0.06, 0, TAU); ctx.fill(); }
    ctx.restore();
  }
}
// Vinkeln skickas i små steg och glider mjukt på skärmen
const turning = (s) => { const { e, dt } = s; if (e.vis === undefined) e.vis = e.ang || 0; const d = ((((e.ang || 0) - e.vis + Math.PI) % TAU) + TAU) % TAU - Math.PI; e.vis += d * Math.min(1, dt * 14); return e.vis; };

export const FOE_ART = {
  // En skatdrottning med krona. Äpplet ligger kvar på ön när hon flyger.
  magpie(s) {
    const { R, ctx, e, ts, t } = s, [ax, ay] = R.toScreen(e.x + 0.5, e.y + 0.5), fly = !s.asleep && (e.mode !== 'chase' || Math.hypot(e.px - e.x - 0.5, e.py - e.y - 0.5) > 0.5);
    R.put(ctx, R.sprite('magpie:apple', 1.4, 1.4, (g, u) => { blob(g, -u * 0.13, u * 0.05, u * 0.27, u * 0.31, '#ffcf4a', '#7a4a08', u * 0.04); blob(g, u * 0.13, u * 0.05, u * 0.27, u * 0.31, '#ffcf4a'); line(g, [[0, -u * 0.2], [u * 0.08, -u * 0.42]], '#6b3f1a', u * 0.06); blob(g, u * 0.2, -u * 0.38, u * 0.14, u * 0.07, '#7fc25a', INK, 0, -0.4); blob(g, -u * 0.17, -u * 0.07, u * 0.06, u * 0.09, '#fff6d0'); }), 'magpie:apple', ax, ay, ts * 1.4, ts * 1.4);
    if (!fly) s.y -= ts * 0.45;
    body(s, `magpie:${st(s)}:${fly ? 1 : 0}`, 3.4, (g, u) => {
      const r = u * 0.9;
      form(g, [[-r * 0.2, r * 0.5], [-r * 0.32, r * 1.6], [0, r * 1.35], [r * 0.32, r * 1.6], [r * 0.2, r * 0.5]], '#16305a', '#0a1428', u * 0.04);
      for (const k of [-1, 1]) { form(g, fly ? [[k * r * 0.3, -r * 0.2], [k * r * 1.1, -r * 0.8], [k * r * 1.65, -r * 0.3], [k * r * 1.25, -r * 0.1], [k * r * 1.3, r * 0.2], [k * r * 0.85, r * 0.15], [k * r * 0.4, r * 0.45]] : [[k * r * 0.35, -r * 0.25], [k * r * 0.85, r * 0.1], [k * r * 0.6, r * 0.85], [k * r * 0.3, r * 0.6]], '#1d2438', '#0a0c18', u * 0.04); line(g, fly ? [[k * r * 0.55, -r * 0.15], [k * r * 1.2, -r * 0.4]] : [[k * r * 0.55, 0], [k * r * 0.55, r * 0.5]], '#f4f4ff', u * 0.09); }
      blob(g, 0, r * 0.1, r * 0.5, r * 0.62, '#f6f3ff', '#1a1c2e', u * 0.05); blob(g, 0, -r * 0.45, r * 0.42, r * 0.38, '#1b1f34', '#0a0c18', u * 0.04);
      form(g, [[-r * 0.13, -r * 0.38], [r * 0.13, -r * 0.38], [0, -r * 0.02]], '#ffb347', '#6b3a08', u * 0.03);
      form(g, [[-r * 0.3, -r * 0.75], [-r * 0.36, -r * 1.15], [-r * 0.15, -r * 0.92], [0, -r * 1.25], [r * 0.15, -r * 0.92], [r * 0.36, -r * 1.15], [r * 0.3, -r * 0.75]], '#ff8fa3', '#7a1c3a', u * 0.03);
      look(g, s, r, '#ffe27a', 0.2, -0.5, 0.08, 0.1, 0.3);
    }, { bob: fly ? 0.14 : 0.03, shadow: fly ? 1.4 : 0, sx: fly ? 1 + Math.sin(t * 16) * 0.06 : 1 });
    return fly ? 1.75 : 1.55;
  },

  // En padda stor som en kulle. När stenen fastnat gapar den.
  toad(s) {
    const { R, ctx, e, ts, x, y } = s;
    if (e.mode === 'dash') { const [tx, ty] = R.toScreen(e.tx, e.ty); ctx.lineCap = 'round'; for (const [w, c] of [[0.52, '#7a1f3a'], [0.36, '#ff8fa6']]) { ctx.strokeStyle = c; ctx.lineWidth = ts * w; ctx.beginPath(); ctx.moveTo(x, y); ctx.lineTo(tx, ty); ctx.stroke(); } ctx.fillStyle = '#ff8fa6'; ctx.beginPath(); ctx.arc(tx, ty, ts * 0.38, 0, TAU); ctx.fill(); ctx.lineCap = 'butt'; }
    body(s, `toad:${st(s)}`, 3.6, (g, u) => {
      const r = u * 1.05, c = ['#8fae4a', '#3f5a24'];
      for (const k of [-1, 1]) { blob(g, k * r * 0.95, r * 0.55, r * 0.42, r * 0.3, c[1], '#1c2a10', u * 0.04); for (const q of [-0.2, 0, 0.2]) blob(g, k * r * 1.05 + q * r, r * 0.8, r * 0.09, r * 0.07, '#a9c76a'); }
      blob(g, 0, r * 0.1, r * 1.12, r * 0.86, fade(g, -r, r, ...c), '#1c2a10', u * 0.05);
      blob(g, 0, r * 0.45, r * 0.75, r * 0.42, '#d9d08a');
      for (const [a, b, q] of [[-0.75, -0.25, 0.1], [0.8, -0.1, 0.12], [0.05, -0.6, 0.09], [-0.9, 0.2, 0.07], [0.6, -0.45, 0.07]]) blob(g, a * r, b * r, q * r, q * r, '#a9c76a');
      for (const k of [-1, 1]) { blob(g, k * r * 0.52, -r * 0.72, r * 0.3, r * 0.28, c[0], '#1c2a10', u * 0.04); if (s.asleep) line(g, [[k * r * 0.35, -r * 0.7], [k * r * 0.69, -r * 0.7]], '#1c2a10', u * 0.06); else { blob(g, k * r * 0.52, -r * 0.74, r * 0.2, r * 0.19, s.angry ? '#ff8a5a' : '#ffd84d'); blob(g, k * r * 0.52, -r * 0.74, r * 0.15, r * 0.05, '#14180a'); } }
      if (s.open) { blob(g, 0, r * 0.12, r * 0.78, r * 0.55, '#5a1228', '#1c2a10', u * 0.05); box(g, -r * 0.4, -r * 0.18, r * 0.8, r * 0.7, r * 0.12, fade(g, -r * 0.2, r * 0.5, '#b9b4a4', '#6d685c'), '#33302a', u * 0.05); }
      else { g.beginPath(); g.moveTo(-r * 0.8, -r * 0.08); g.quadraticCurveTo(0, r * 0.35, r * 0.8, -r * 0.08); g.strokeStyle = '#1c2a10'; g.lineWidth = u * 0.07; g.stroke(); }
    }, { bob: 0.02, shadow: 2.4 });
    return 1.75;
  },

  // En tjur av glas som man ser igenom, med skal som spricker för varje slag
  bull(s) {
    body(s, `bull:${st(s)}:${s.e.layer}`, 3.4, (g, u) => {
      const r = u * 0.92;
      for (const k of [-1, 1]) { box(g, k * r * 0.5 - r * 0.16, r * 0.45, r * 0.32, r * 0.55, r * 0.08, '#4fae96', '#0f3a34', u * 0.04); g.beginPath(); g.moveTo(k * r * 0.45, -r * 0.55); g.quadraticCurveTo(k * r * 1.35, -r * 0.55, k * r * 1.15, -r * 1.3); g.quadraticCurveTo(k * r * 0.95, -r * 0.85, k * r * 0.4, -r * 0.85); g.closePath(); g.fillStyle = '#f3fffb'; g.fill(); g.strokeStyle = '#2f7d6d'; g.lineWidth = u * 0.04; g.stroke(); blob(g, k * r * 0.78, -r * 0.38, r * 0.24, r * 0.12, '#6fd0b6', '#0f3a34', u * 0.03, k * 0.35); }
      g.globalAlpha = 0.88; form(g, [[-r * 0.85, -r * 0.1], [-r * 0.55, -r * 0.75], [r * 0.55, -r * 0.75], [r * 0.85, -r * 0.1], [r * 0.8, r * 0.65], [0, r * 0.85], [-r * 0.8, r * 0.65]], fade(g, -r, r, '#c9fff0', '#3f9d88'), '#0f4a40', u * 0.05); g.globalAlpha = 1;
      form(g, [[-r * 0.55, -r * 0.75], [r * 0.1, -r * 0.75], [-r * 0.45, r * 0.5], [-r * 0.85, -r * 0.1]], 'rgba(255,255,255,0.28)');
      blob(g, 0, r * 0.32, r * 0.42, r * 0.28, '#dffff6', '#0f4a40', u * 0.04); for (const k of [-1, 1]) blob(g, k * r * 0.16, r * 0.3, r * 0.06, r * 0.09, '#0f4a40'); g.beginPath(); g.arc(0, r * 0.5, r * 0.14, 0, TAU); g.strokeStyle = GOLD; g.lineWidth = u * 0.05; g.stroke();
      if (s.e.layer) line(g, [[r * 0.5, -r * 0.7], [r * 0.25, -r * 0.4], [r * 0.5, -r * 0.15], [r * 0.3, r * 0.1]], '#0f4a40', u * 0.04);
      if (s.e.layer > 1) line(g, [[-r * 0.2, -r * 0.75], [-r * 0.05, -r * 0.5], [-r * 0.3, -r * 0.3]], '#0f4a40', u * 0.04);
      look(g, s, r, '#0f4a40', 0.34, -0.25, 0.1, 0.12, 0.3);
    }, { shadow: 2 });
    return 1.7;
  },

  // En klippt häck med ruff och krona
  duke(s) {
    body(s, `duke:${st(s)}:${s.e.layer}`, 3.4, (g, u) => {
      const r = u * 0.92;
      form(g, [[-r * 0.35, -r * 0.1], [r * 0.35, -r * 0.1], [r * 0.95, r * 0.95], [-r * 0.95, r * 0.95]], fade(g, -r * 0.2, r, '#6f9a35', '#2c4a1c'), '#142409', u * 0.05);
      g.save(); g.beginPath(); g.rect(-r, 0, r * 2, r); g.clip(); for (let i = -3; i <= 3; i++) blob(g, i * r * 0.28, r * 0.95, r * 0.17, r * 0.17, '#4d7a2a', '#142409', u * 0.03); g.restore();
      for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU; blob(g, Math.cos(a) * r * 0.5, -r * 0.12 + Math.sin(a) * r * 0.2, r * 0.2, r * 0.14, '#e6f0c4', '#5a7a2a', u * 0.025); }
      blob(g, 0, -r * 0.5, r * 0.43, r * 0.47, fade(g, -r, 0, '#b6d94c', '#5f8a2c'), '#142409', u * 0.05);
      const left = 5 - s.e.layer * 2;
      for (let i = 0; i < left; i++) { const q = (i - (left - 1) / 2) * r * 0.2; form(g, [[q - r * 0.12, -r * 0.84], [q * 1.5, -r * 1.4], [q + r * 0.12, -r * 0.84]], i % 2 ? '#ffd36b' : '#8fc24a', '#3a4a10', u * 0.03); }
      line(g, [[-r * 0.28, -r * 0.24], [0, -r * 0.32], [r * 0.28, -r * 0.24]], '#2c4a1c', u * 0.08);
      look(g, s, r, '#fff3b0', 0.18, -0.55, 0.08, 0.1, -0.3);
    }, { shadow: 1.9 });
    if (s.open) { s.ctx.fillStyle = '#fff'; s.ctx.font = `800 ${s.ts * 0.7}px sans-serif`; s.ctx.textAlign = 'center'; s.ctx.fillText('?', s.x + s.ts * 0.85, s.y - s.ts * 0.9); }
    return 1.75;
  },

  // En lång bokmask: hela spåret av pappersringar gör ont
  worm(s) {
    const { R, ctx, e, ts } = s, segs = e.segs || [];
    for (let i = segs.length - 1; i >= 0; i--) {
      const [x, y] = R.toScreen(...segs[i]), k = 1 - i * 0.05, key = 'worm:seg' + (i % 2);
      R.put(ctx, R.sprite(key, 1.4, 1.4, (g, u) => { blob(g, 0, 0, u * 0.48, u * 0.44, fade(g, -u * 0.5, u * 0.5, i % 2 ? '#f0dcb0' : '#e0a868', i % 2 ? '#a8895a' : '#8a5426'), '#3a2210', u * 0.05); g.strokeStyle = 'rgba(58,34,16,0.4)'; g.lineWidth = u * 0.03; for (const q of [-0.15, 0.05]) { g.beginPath(); g.moveTo(-u * 0.3, q * u); g.lineTo(u * 0.3, q * u); g.stroke(); } }), key, x, y, ts * 1.4 * k, ts * 1.4 * k, 0, 1, 1, 0, 0, s.open ? 0.5 : 1);
    }
    body(s, `worm:${st(s)}`, 2.8, (g, u) => {
      const r = u * 0.78;
      blob(g, 0, 0, r * 0.95, r * 0.88, fade(g, -r, r, '#ffd9a0', '#a8642e'), '#3a2210', u * 0.05);
      for (const k of [-1, 1]) { line(g, [[k * r * 0.3, -r * 0.75], [k * r * 0.5, -r * 1.25]], '#3a2210', u * 0.06); blob(g, k * r * 0.5, -r * 1.28, r * 0.13, r * 0.13, '#ffcf7a', '#3a2210', u * 0.03); }
      for (const k of [-1, 1]) blob(g, k * r * 0.36, -r * 0.18, r * 0.31, r * 0.31, 'rgba(230,250,255,0.55)', '#5a3a1a', u * 0.06); line(g, [[-r * 0.07, -r * 0.18], [r * 0.07, -r * 0.18]], '#5a3a1a', u * 0.06);
      look(g, s, r, '#2a1608', 0.36, -0.18, 0.1, 0.14, 0);
      form(g, [[-r * 0.3, r * 0.3], [r * 0.3, r * 0.3], [r * 0.2, r * 0.55], [r * 0.08, r * 0.38], [-r * 0.08, r * 0.38], [-r * 0.2, r * 0.55]], '#fff6e0', '#3a2210', u * 0.03);
    }, { bob: 0.03 });
    return 1.5;
  },

  // Bakom disken, med uppsatt hår, glasögon och en stapel böcker
  librarian(s) {
    const lit = s.e.bind > 0.02;
    body(s, `lib:${st(s)}:${lit ? 1 : 0}`, 3, (g, u) => {
      const r = u * 0.85;
      form(g, [[-r * 0.3, -r * 0.2], [r * 0.3, -r * 0.2], [r * 0.75, r * 0.7], [-r * 0.75, r * 0.7]], fade(g, 0, r, '#7a64c4', '#38296b'), '#170f30', u * 0.05);
      box(g, -r * 0.95, r * 0.5, r * 1.9, r * 0.5, r * 0.06, fade(g, r * 0.5, r, '#a8764a', '#5a361c'), '#2a170a', u * 0.05);
      for (const [q, c] of [[0, '#c94f5a'], [1, '#4f9ac9'], [2, '#d9b54a']]) box(g, r * 0.35, r * (0.36 - q * 0.14), r * 0.5, r * 0.14, 2, c, '#2a170a', u * 0.025);
      blob(g, 0, -r * 1.0, r * 0.26, r * 0.24, '#d8d4e6', '#4a4460', u * 0.04); blob(g, 0, -r * 0.55, r * 0.46, r * 0.46, '#d8d4e6', '#4a4460', u * 0.04); blob(g, 0, -r * 0.42, r * 0.35, r * 0.37, '#f3d9c4');
      line(g, [[-r * 0.3, -r * 1.2], [r * 0.3, -r * 0.85]], '#c94f5a', u * 0.06);
      for (const k of [-1, 1]) blob(g, k * r * 0.17, -r * 0.44, r * 0.15, r * 0.13, lit ? '#fff7c0' : 'rgba(190,230,255,0.8)', '#2a1f4a', u * 0.045);
      line(g, [[-r * 0.1, -r * 0.18], [r * 0.1, -r * 0.18]], '#8a4a4a', u * 0.05);
      look(g, s, r, '#2a1f4a', 0.17, -0.44, 0.045, 0.06, 0);
    }, { bob: 0.015 });
    return 1.55;
  },

  // En snöjätte. När den hoppar hänger den högt över sin skugga.
  yeti(s) {
    const { e, ts, t } = s, air = e.mode === 'aim';
    if (air) s.y -= ts * (e.shut ? 1.2 : 2.6);
    body(s, `yeti:${st(s)}:${air ? 1 : 0}`, 3.8, (g, u) => {
      const r = u * 1.05, out = [];
      for (let i = 0; i < 26; i++) { const a = (i / 26) * TAU, q = r * (i % 2 ? 0.93 : 1.08); out.push([Math.cos(a) * q, r * 0.05 + Math.sin(a) * q * 0.95]); }
      for (const k of [-1, 1]) { blob(g, k * r * (air ? 1.05 : 0.95), air ? -r * 0.55 : r * 0.35, r * 0.33, r * 0.42, '#dcecff', '#4a6a94', u * 0.04, k * 0.4); blob(g, k * r * 0.45, r * 0.98, r * 0.33, r * 0.2, '#9fb9d9', '#4a6a94', u * 0.04); }
      form(g, out, fade(g, -r, r, '#ffffff', '#a9c6ea'), '#4a6a94', u * 0.05);
      for (const k of [-1, 1]) form(g, [[k * r * 0.45, -r * 0.8], [k * r * 0.85, -r * 1.3], [k * r * 0.7, -r * 0.6]], '#8f7a66', '#3a2c22', u * 0.04);
      blob(g, 0, -r * 0.18, r * 0.62, r * 0.5, '#8fb4e0', '#4a6a94', u * 0.04);
      look(g, s, r, '#ffffff', 0.24, -0.3, 0.1, 0.12, 0.1);
      g.beginPath(); g.ellipse(0, r * 0.06, r * 0.3, r * 0.14, 0, 0, TAU); g.fillStyle = '#23406b'; g.fill(); for (const k of [-1, 1]) form(g, [[k * r * 0.2, -r * 0.04], [k * r * 0.1, -r * 0.05], [k * r * 0.15, r * 0.13]], '#fff');
    }, { shadow: air ? 0 : 2.2, bob: 0.04 });
    return 1.75;
  },

  // En djupfisk av bläck med en lykta på ett spö
  angler(s) {
    const { ctx, e, ts, x, y, t } = s;
    body(s, `angler:${st(s)}`, 3.8, (g, u) => {
      const r = u * 0.95;
      form(g, [[r * 0.7, 0], [r * 1.45, -r * 0.6], [r * 1.25, 0], [r * 1.45, r * 0.6]], '#352a72', '#0d0a24', u * 0.04);
      form(g, [[-r * 0.1, -r * 0.7], [r * 0.4, -r * 1.05], [r * 0.6, -r * 0.45]], '#352a72', '#0d0a24', u * 0.04);
      blob(g, 0, 0, r * 1.0, r * 0.78, fade(g, -r, r, '#5a4aa8', '#1d1648'), '#0d0a24', u * 0.05);
      g.beginPath(); g.moveTo(-r * 0.98, -r * 0.05); g.quadraticCurveTo(-r * 0.2, r * 0.05, r * 0.2, r * 0.1); g.quadraticCurveTo(-r * 0.2, r * 0.75, -r * 0.9, r * 0.32); g.closePath(); g.fillStyle = '#0a0618'; g.fill();
      for (let i = 0; i < 6; i++) { const q = -0.88 + i * 0.17; form(g, [[q * r, -r * 0.03], [(q + 0.13) * r, -r * 0.01], [(q + 0.07) * r, r * 0.24]], '#f4f0ff'); if (i < 5) form(g, [[(q + 0.08) * r, r * 0.46], [(q + 0.2) * r, r * 0.46], [(q + 0.14) * r, r * 0.22]], '#f4f0ff'); }
      if (s.open) line(g, [[-r * 0.4, -r * 0.45], [-r * 0.15, -r * 0.2]], '#ffe27a', u * 0.06), line(g, [[-r * 0.15, -r * 0.45], [-r * 0.4, -r * 0.2]], '#ffe27a', u * 0.06);
      else { blob(g, -r * 0.28, -r * 0.33, r * 0.17, r * 0.17, s.angry ? '#ff5a68' : '#e8ffd0', '#0d0a24', u * 0.04); blob(g, -r * 0.32, -r * 0.33, r * 0.07, r * 0.07, '#0d0a24'); }
      g.beginPath(); g.moveTo(-r * 0.05, -r * 0.7); g.quadraticCurveTo(-r * 0.5, -r * 1.55, -r * 1.05, -r * 0.95); g.strokeStyle = '#2a2160'; g.lineWidth = u * 0.07; g.stroke();
    }, { shadow: s.open ? 2 : 0, bob: s.open ? 0 : 0.08 });
    const lx = x - ts * 1.0, ly = y - ts * (0.88 + 0.05 * Math.sin(t * 4)); ctx.fillStyle = '#ffe9a0'; ctx.shadowColor = '#ffd86b'; ctx.shadowBlur = ts * 0.8; ctx.beginPath(); ctx.arc(lx, ly, ts * 0.2, 0, TAU); ctx.fill(); ctx.shadowBlur = 0;
    return 1.7;
  },

  // En dirigent av mässing. Strålkastaren från pannan följer Nova.
  maestro(s) {
    const { R, ctx, e, ts, x, y, t } = s, a = turning(s);
    if (!s.asleep && !s.stun) {
      const l = Math.hypot(e.tx - e.px, e.ty - e.py) * ts, hot = e.one ? '255,240,190' : '255,190,90';
      ctx.save(); ctx.translate(x, y); ctx.rotate(a);
      for (const [w, o] of [[0.8, 0.18], [0.45, 0.35], [0.14, 0.9]]) { ctx.fillStyle = `rgba(${hot},${o})`; ctx.fillRect(0, (-w * ts) / 2, l, w * ts); }
      ctx.restore();
    }
    body(s, `maestro:${st(s)}:${e.shut ? 1 : 0}`, 3.4, (g, u) => {
      const r = u * 0.88, m = ['#ffe0a0', '#a86a24'];
      form(g, [[-r * 0.3, 0], [r * 0.3, 0], [r * 0.62, r * 0.75], [r * 0.3, r * 1.05], [0, r * 0.7], [-r * 0.3, r * 1.05], [-r * 0.62, r * 0.75]], '#2b2036', '#0e0914', u * 0.05);
      form(g, [[-r * 0.16, 0], [r * 0.16, 0], [0, r * 0.5]], '#fff6e4'); form(g, [[-r * 0.22, -r * 0.03], [0, r * 0.07], [-r * 0.22, r * 0.17]], '#c9364f'); form(g, [[r * 0.22, -r * 0.03], [0, r * 0.07], [r * 0.22, r * 0.17]], '#c9364f');
      line(g, [[-r * 0.35, r * 0.15], [-r * 0.85, -r * 0.05]], m[1], u * 0.13); line(g, [[r * 0.35, r * 0.15], [r * 0.85, -r * 0.4]], m[1], u * 0.13); blob(g, r * 0.85, -r * 0.4, r * 0.12, r * 0.12, m[0], INK, u * 0.03); line(g, [[r * 0.85, -r * 0.4], [r * 1.15, -r * 1.1]], '#fff6e4', u * 0.05);
      blob(g, 0, -r * 0.4, r * 0.44, r * 0.42, fade(g, -r * 0.8, 0, ...m), '#4a2a08', u * 0.05); for (const k of [-1, 1]) blob(g, k * r * 0.44, -r * 0.4, r * 0.09, r * 0.09, m[1], '#4a2a08', u * 0.03);
      box(g, -r * 0.34, -r * 1.35, r * 0.68, r * 0.55, r * 0.04, '#2b2036', '#0e0914', u * 0.04); box(g, -r * 0.55, -r * 0.86, r * 1.1, r * 0.12, r * 0.05, '#2b2036', '#0e0914', u * 0.04); box(g, -r * 0.34, -r * 0.98, r * 0.68, r * 0.11, 0, e.shut ? '#c9364f' : GOLD);
      look(g, s, r, '#3a1c04', 0.18, -0.42, 0.07, 0.1, 0); line(g, [[-r * 0.2, -r * 0.16], [0, -r * 0.24], [r * 0.2, -r * 0.16]], '#4a2a08', u * 0.06);
    });
    return 1.75;
  },

  // Fyra lådor. Den låda där Jack sitter skakar, och sedan flyger han upp.
  jack(s) {
    const { R, ctx, e, ts, t } = s, up = s.open || e.mode === 'dash';
    for (const [i, [bx, by]] of (e.spots || []).entries()) {
      const here = i === s.ph.at && !s.asleep, [x, y] = R.toScreen(bx + 0.5, by + 0.5), key = `jack:box:${here && up ? 1 : 0}`;
      R.put(ctx, R.sprite(key, 2, 2, (g, u) => {
        if (here && up) form(g, [[-u * 0.55, -u * 0.25], [-u * 0.7, -u * 0.8], [u * 0.45, -u * 0.8], [u * 0.55, -u * 0.25]], '#b8447a', '#3a1030', u * 0.05);
        box(g, -u * 0.55, -u * 0.25, u * 1.1, u * 0.8, u * 0.08, fade(g, -u * 0.3, u * 0.6, '#ff9ecb', '#9a3a78'), '#3a1030', u * 0.05);
        form(g, [[0, -u * 0.12], [u * 0.28, u * 0.15], [0, u * 0.42], [-u * 0.28, u * 0.15]], GOLD, '#3a1030', u * 0.03); line(g, [[u * 0.55, u * 0.15], [u * 0.75, u * 0.15], [u * 0.75, -u * 0.05]], GOLD, u * 0.07);
      }), key, x + (here && s.angry ? Math.sin(t * 50) * ts * 0.06 : 0), y, ts * 2, ts * 2);
    }
    if (s.asleep || !(up || s.stun)) return 0.95;
    s.y -= ts * 0.75;
    body(s, `jack:${st(s)}`, 3, (g, u) => {
      const r = u * 0.7;
      for (let i = 0; i < 5; i++) blob(g, 0, r * (0.75 + i * 0.16), r * (0.24 + i * 0.03), r * 0.08, null, '#c9c4d8', u * 0.06);
      for (const [k, c] of [[-1, '#5fc9d8'], [1, '#ffcf4a']]) { form(g, [[k * r * 0.1, -r * 0.7], [k * r * 1.15, -r * 1.15], [k * r * 0.62, -r * 0.2]], c, '#3a1030', u * 0.04); blob(g, k * r * 1.18, -r * 1.12, r * 0.15, r * 0.15, GOLD, '#3a1030', u * 0.03); }
      blob(g, 0, 0, r * 0.68, r * 0.68, '#fff0e4', '#3a1030', u * 0.05); for (const k of [-1, 1]) blob(g, k * r * 0.4, r * 0.18, r * 0.14, r * 0.1, '#ff9ab0'); blob(g, 0, r * 0.02, r * 0.14, r * 0.14, '#ff4a5e', '#3a1030', u * 0.03);
      g.beginPath(); g.arc(0, r * 0.12, r * 0.38, 0.25, Math.PI - 0.25); g.strokeStyle = '#3a1030'; g.lineWidth = u * 0.07; g.stroke();
      look(g, s, r, '#3a1030', 0.26, -0.22, 0.09, 0.14, 0);
    }, { shadow: 0, bob: 0.1, rot: Math.sin(t * 6) * 0.12 });
    return 1.5;
  },

  // En klocka i peruk. Urtavlan är bärnsten eller turkos: så klädd ska man vara.
  judge(s) {
    const { ctx, e, ts, x, t } = s, col = e.face ? ASK : NOVA;
    body(s, `judge:${st(s)}:${e.face}:${e.layer}`, 3.4, (g, u) => {
      const r = u * 0.92;
      form(g, [[-r * 0.5, r * 0.1], [r * 0.5, r * 0.1], [r * 0.95, r], [-r * 0.95, r]], fade(g, 0, r, '#4a3568', '#1d1430'), '#0c0716', u * 0.05); form(g, [[-r * 0.2, r * 0.3], [r * 0.2, r * 0.3], [r * 0.12, r * 0.85], [-r * 0.12, r * 0.85]], '#fff');
      for (const k of [-1, 1]) for (let i = 0; i < 4; i++) blob(g, k * r * (0.62 + (i % 2) * 0.05), r * (-0.75 + i * 0.3), r * 0.2, r * 0.17, '#efeaf8', '#8a82a4', u * 0.03);
      for (let i = -2; i <= 2; i++) blob(g, i * r * 0.24, -r * (1.0 - Math.abs(i) * 0.06), r * 0.18, r * 0.17, '#efeaf8', '#8a82a4', u * 0.03);
      blob(g, 0, -r * 0.35, r * 0.6, r * 0.6, col, '#3a2408', u * 0.08); blob(g, 0, -r * 0.35, r * 0.46, r * 0.46, 'rgba(255,255,255,0.55)');
      for (let i = 0; i < 12; i++) { const a = (i / 12) * TAU; line(g, [[Math.cos(a) * r * 0.4, -r * 0.35 + Math.sin(a) * r * 0.4], [Math.cos(a) * r * 0.45, -r * 0.35 + Math.sin(a) * r * 0.45]], '#3a2408', u * 0.03); }
      line(g, s.open ? [[-r * 0.2, 0], [0, -r * 0.06], [r * 0.2, 0]] : [[-r * 0.25, -r * 0.08], [r * 0.25, -r * 0.08]], '#3a2408', u * 0.07);
      if (e.layer) line(g, [[r * 0.3, -r * 0.8], [r * 0.1, -r * 0.55], [r * 0.3, -r * 0.3]], '#3a2408', u * 0.04); if (e.layer > 1) line(g, [[-r * 0.45, -r * 0.1], [-r * 0.2, -r * 0.3], [-r * 0.4, -r * 0.55]], '#3a2408', u * 0.04);
      look(g, s, r, '#3a2408', 0.2, -0.42, 0.07, 0.1, 0);
    }, { rot: s.open ? 0.28 : Math.sin(t * 1.5) * 0.03 });
    return 1.75;
  },

  // En smal fäktare. Klingan pekar alltid mot Ask, och ryggen lyser guld bara när han är förvirrad.
  fencer(s) {
    const { ctx, e, sim, ts, x, y, t } = s, a = turning(s), lost = e.yank > sim.time;
    if (!s.asleep && !s.stun) {
      ctx.strokeStyle = lost ? GOLD : '#8f98c4'; ctx.lineWidth = ts * (lost ? 0.16 : 0.06); ctx.globalAlpha = lost ? 0.75 + 0.25 * Math.sin(t * 12) : 0.45; ctx.beginPath(); ctx.arc(x, y, ts * 0.95, a + Math.PI - 0.8, a + Math.PI + 0.8); ctx.stroke(); ctx.globalAlpha = 1; // den öppna ryggen
      ctx.save(); ctx.translate(x, y); ctx.rotate(a + (lost ? Math.sin(t * 9) * 0.5 : 0)); poly(ctx, [[ts * 0.4, -ts * 0.07], [ts * 1.6, 0], [ts * 0.4, ts * 0.07]]); ctx.fillStyle = '#eef4ff'; ctx.fill(); ctx.strokeStyle = '#4a5270'; ctx.lineWidth = ts * 0.03; ctx.stroke(); ctx.fillStyle = GOLD; ctx.beginPath(); ctx.arc(ts * 0.42, 0, ts * 0.17, 0, TAU); ctx.fill(); ctx.restore();
    }
    const q = { ...s, open: lost };
    body(s, `fencer:${lost ? 'o' : st(s)}`, 3, (g, u) => {
      const r = u * 0.85;
      form(g, [[-r * 0.25, -r * 0.2], [r * 0.25, -r * 0.2], [r * 0.6, r * 0.95], [r * 0.15, r * 0.75], [-r * 0.5, r * 1.05]], fade(g, -r * 0.2, r, '#ff9a5c', '#8a2f1c'), '#33100a', u * 0.05);
      box(g, -r * 0.2, -r * 0.2, r * 0.4, r * 0.65, r * 0.1, '#fff0dc', '#33100a', u * 0.04);
      blob(g, 0, -r * 0.52, r * 0.36, r * 0.4, '#3b3f5c', '#12142a', u * 0.05); g.save(); g.beginPath(); g.ellipse(0, -r * 0.5, r * 0.28, r * 0.31, 0, 0, TAU); g.clip(); for (let i = -4; i <= 4; i++) { line(g, [[i * r * 0.09, -r], [i * r * 0.09, 0]], '#8f98c4', u * 0.02); line(g, [[-r, -r * 0.5 + i * r * 0.09], [r, -r * 0.5 + i * r * 0.09]], '#8f98c4', u * 0.02); } g.restore();
      g.beginPath(); g.moveTo(0, -r * 0.88); g.quadraticCurveTo(r * 0.2, -r * 1.5, r * 0.75, -r * 1.25); g.quadraticCurveTo(r * 0.4, -r * 1.1, r * 0.14, -r * 0.86); g.closePath(); g.fillStyle = '#ff5f4a'; g.fill();
      look(g, q, r, '#ffe9b0', 0.14, -0.52, 0.06, 0.08, 0.3);
    });
    return 1.6;
  },

  // Ett runt fönster av färgat glas som vandrar längs muren och gråter
  rose(s) {
    const { ctx, ts, t, e } = s;
    body(s, `rose:${st(s)}:${e.layer}`, 3, (g, u) => {
      const r = u * 0.95, c = ['#ff7fb0', '#7fb0ff', '#ffd36b', '#8fe3c4', '#c99bff', '#ff9a7a'];
      blob(g, 0, 0, r, r, '#4a4058', '#1a1424', u * 0.06);
      for (let i = 0; i < 12; i++) { g.save(); g.rotate((i / 12) * TAU); g.beginPath(); g.moveTo(-r * 0.09, -r * 0.45); g.lineTo(-r * 0.2, -r * 0.78); g.arc(0, -r * 0.76, r * 0.2, Math.PI, 0); g.lineTo(r * 0.09, -r * 0.45); g.closePath(); g.fillStyle = s.asleep ? '#5c566c' : c[i % 6]; g.fill(); g.strokeStyle = '#1a1424'; g.lineWidth = u * 0.035; g.stroke(); g.restore(); }
      blob(g, 0, 0, r * 0.42, r * 0.42, s.asleep ? '#7a7390' : '#ffe4f0', '#1a1424', u * 0.05);
      look(g, s, r, '#5a1c44', 0.16, -0.05, 0.06, 0.09, 0); g.beginPath(); g.arc(0, r * 0.27, r * 0.12, Math.PI * 1.15, Math.PI * 1.85); g.strokeStyle = '#5a1c44'; g.lineWidth = u * 0.05; g.stroke();
      for (const k of [-1, 1]) blob(g, k * r * 0.18, r * 0.14, r * 0.035, r * 0.09, '#7fc7ff');
    }, { shadow: 0, bob: 0, rot: s.frozen ? 0 : Math.sin(t * 0.8) * 0.12 });
    return 1.35;
  },

  // En kista med tänder. Skyltarna på locket visar vägen ut, i ordning: ett bokmärke eller en krok.
  mimic(s) {
    const { ctx, e, ts, x, y, t } = s, gape = e.mode === 'aim', full = e.mode === 'gulp', way = s.ph.way;
    s.angry = false; // öppet gap är en inbjudan, inte ett anfall
    body(s, `mimic:${s.asleep ? 's' : s.stun ? 'z' : gape ? 'g' : full ? 'f' : 'a'}`, 3.6, (g, u) => {
      const r = u * 0.95, wood = ['#e0a84a', '#8a5420'], lift = gape ? 0.55 : 0.08;
      for (const k of [-1, 1]) blob(g, k * r * 0.55, r * 0.82, r * 0.22, r * 0.14, '#6b3f16', '#2a1604', u * 0.04);
      if (gape) { box(g, -r * 0.85, -r * 0.6, r * 1.7, r * 1.0, r * 0.1, '#3a0a1c', '#2a1604', u * 0.05); g.beginPath(); g.moveTo(-r * 0.3, r * 0.1); g.quadraticCurveTo(0, -r * 0.35, r * 0.3, r * 0.1); g.lineTo(r * 0.22, r * 0.7); g.lineTo(-r * 0.22, r * 0.7); g.closePath(); g.fillStyle = '#ff6f8a'; g.fill(); }
      box(g, -r * 0.9, r * 0.02, r * 1.8, r * 0.78, r * 0.1, fade(g, 0, r * 0.8, ...wood), '#2a1604', u * 0.05); for (const k of [-0.62, 0.62]) box(g, k * r - r * 0.09, r * 0.02, r * 0.18, r * 0.78, 0, '#ffe08a', '#6b4a10', u * 0.025);
      for (let i = 0; i < 7; i++) form(g, [[(-0.8 + i * 0.23) * r, r * 0.04], [(-0.6 + i * 0.23) * r, r * 0.04], [(-0.7 + i * 0.23) * r, -r * 0.2]], '#fff8e4', '#6b4a10', u * 0.02);
      g.save(); g.translate(0, -r * lift); g.beginPath(); g.moveTo(-r * 0.92, 0); g.lineTo(-r * 0.92, -r * 0.35); g.quadraticCurveTo(-r * 0.9, -r * 0.75, 0, -r * 0.78); g.quadraticCurveTo(r * 0.9, -r * 0.75, r * 0.92, -r * 0.35); g.lineTo(r * 0.92, 0); g.closePath(); g.fillStyle = fade(g, -r * 0.8, 0, '#ffcf6a', '#a86a28'); g.fill(); g.strokeStyle = '#2a1604'; g.lineWidth = u * 0.05; g.stroke();
      for (let i = 0; i < 6; i++) form(g, [[(-0.7 + i * 0.23) * r, 0], [(-0.5 + i * 0.23) * r, 0], [(-0.6 + i * 0.23) * r, r * 0.2]], '#fff8e4', '#6b4a10', u * 0.02); g.restore();
      const q = { ...s, open: false }; g.save(); g.translate(0, -r * (lift - 0.02)); look(g, q, r, '#ff4a5e', 0.62, -0.3, 0.09, 0.11, 0.2); g.restore();
    }, { bob: full ? 0.12 : 0.03, shadow: 2, sx: full ? 1 + Math.sin(t * 14) * 0.05 : 1 });
    if (!s.asleep && way) for (const [i, w0] of [way, s.ph.then].entries()) { // skyltarna, i den ordning som hakarna ska öppnas
      if (!w0) continue;
      const done = !i && e.one, next = !!i === !!e.one, c = w0 === 'recall' ? NOVA : ASK, sx = x + (i ? 1 : -1) * ts * 0.4, py = y - ts * (gape ? 1.05 : 0.5), w = ts * (next ? 0.32 : 0.24);
      ctx.globalAlpha = done ? 0.35 : next ? 1 : 0.8;
      ctx.fillStyle = '#1b1430'; ctx.strokeStyle = c; ctx.lineWidth = ts * (next ? 0.07 : 0.035); ctx.beginPath(); ctx.arc(sx, py, w * 1.13, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = c; ctx.lineWidth = ts * 0.06;
      if (w0 === 'recall') { poly(ctx, [[sx - w * 0.45, py - w * 0.7], [sx + w * 0.45, py - w * 0.7], [sx + w * 0.45, py + w * 0.75], [sx, py + w * 0.3], [sx - w * 0.45, py + w * 0.75]]); ctx.fill(); }
      else { ctx.beginPath(); ctx.arc(sx - w * 0.35, py, w * 0.35, 0, TAU); ctx.moveTo(sx, py); ctx.lineTo(sx + w * 0.8, py); ctx.moveTo(sx + w * 0.35, py - w * 0.35); ctx.lineTo(sx, py); ctx.lineTo(sx + w * 0.35, py + w * 0.35); ctx.stroke(); }
      if (!i) { ctx.strokeStyle = '#fff'; ctx.lineWidth = ts * 0.06; ctx.beginPath(); ctx.moveTo(x - ts * 0.05, py - ts * 0.09); ctx.lineTo(x + ts * 0.05, py); ctx.lineTo(x - ts * 0.05, py + ts * 0.09); ctx.stroke(); }
      ctx.globalAlpha = 1;
    }
    if (full) s.R.timerArc(ctx, x, y, ts * 1.3, 1 - Math.min(1, e.modeT / 3.4), '#ff8fa6');
    return gape ? 1.95 : 1.45;
  },

  // En sångare utan ögon, i kåpa, med järnplattor över hjärtat
  cantor(s) {
    const { ctx, e, ts, x, y, t } = s;
    if (!s.asleep && !s.stun && !s.open) for (let i = 0; i < 3; i++) { const k = (t * 0.6 + i / 3) % 1; ctx.strokeStyle = `rgba(190,255,248,${0.45 * (1 - k)})`; ctx.lineWidth = ts * 0.05; ctx.beginPath(); ctx.arc(x, y - ts * 0.4, ts * (0.6 + 1.5 * k), 0, TAU); ctx.stroke(); }
    body(s, `cantor:${st(s)}:${e.layer}`, 3.4, (g, u) => {
      const r = u * 0.92;
      g.beginPath(); g.moveTo(0, -r * 1.3); g.bezierCurveTo(r * 0.75, -r * 1.1, r * 0.55, -r * 0.2, r * 0.85, r); g.quadraticCurveTo(0, r * 1.15, -r * 0.85, r); g.bezierCurveTo(-r * 0.55, -r * 0.2, -r * 0.75, -r * 1.1, 0, -r * 1.3); g.fillStyle = fade(g, -r, r, '#8fd8d2', '#1f4a58'); g.fill(); g.strokeStyle = '#0c222c'; g.lineWidth = u * 0.05; g.stroke();
      blob(g, 0, -r * 0.62, r * 0.38, r * 0.44, '#f0e6da', '#0c222c', u * 0.04); box(g, -r * 0.42, -r * 0.84, r * 0.84, r * 0.2, r * 0.05, '#fff', '#8a9aa0', u * 0.03);
      if (s.asleep) line(g, [[-r * 0.1, -r * 0.38], [r * 0.1, -r * 0.38]], '#5a2a34', u * 0.05); else blob(g, 0, -r * 0.4, r * 0.12, r * (s.open ? 0.08 : 0.17), '#5a2a34', '#2a1018', u * 0.03);
      blob(g, 0, r * 0.28, r * 0.16, r * 0.16, '#ffe9a0'); // hjärtat bakom plattorna
      for (let i = 0; i < 3 - e.layer; i++) box(g, -r * (0.4 - i * 0.06), r * (0.02 + i * 0.2), r * (0.8 - i * 0.12), r * 0.24, r * 0.05, fade(g, r * i * 0.2, r * (0.25 + i * 0.2), '#aab4c4', '#59627a'), '#1c2230', u * 0.04);
      for (const k of [-1, 1]) blob(g, k * r * 0.55, r * 0.05, r * 0.14, r * 0.18, '#f0e6da', '#0c222c', u * 0.03);
    });
    return 1.85;
  },

  // Ett vaxljus som går, med låga och droppar
  candle(s) {
    const { ctx, e, ts, x, y, t } = s, kneel = s.open, top = kneel ? 0.95 : 1.35;
    body(s, `candle:${st(s)}:${e.layer}`, 3.6, (g, u) => {
      const r = u * 0.9, h = kneel ? 0.55 : 1;
      blob(g, 0, r * 0.9, r * 0.8, r * 0.26, '#c9963a', '#4a3008', u * 0.05); g.beginPath(); g.arc(r * 0.85, r * 0.75, r * 0.2, 0, TAU); g.strokeStyle = '#c9963a'; g.lineWidth = u * 0.09; g.stroke();
      box(g, -r * 0.45, -r * h, r * 0.9, r * (0.85 + h), r * 0.12, fade(g, -r, r, '#fff8dc', '#e0bd78'), '#6b4a18', u * 0.05); blob(g, 0, -r * h, r * 0.45, r * 0.14, '#fffbe8', '#6b4a18', u * 0.04);
      for (const [q, l] of [[-0.45, 0.6], [-0.2, 0.3], [0.32, 0.75], [0.45, 0.4]]) { box(g, q * r - r * 0.08, -r * h, r * 0.16, r * l, r * 0.08, '#fffbe8', '#c9a45a', u * 0.02); }
      line(g, [[0, -r * h], [0, -r * (h + 0.16)]], '#3a2410', u * 0.05);
      g.save(); g.translate(0, r * (1 - h) * 0.6); look(g, s, r, '#6b3a10', 0.18, -0.25, 0.07, 0.11, 0); blob(g, 0, r * 0.08, r * 0.09, r * 0.06, '#6b3a10'); g.restore();
    }, { bob: 0.02 });
    if (!s.asleep) for (const [w, h, c] of [[0.26, 0.55, 'rgba(255,170,60,0.85)'], [0.14, 0.34, '#fff6c0']]) { const fy = y - ts * (top - 0.12), q = Math.sin(t * 11) * ts * 0.05; ctx.fillStyle = c; ctx.beginPath(); ctx.moveTo(x - ts * w * 0.8, fy); ctx.quadraticCurveTo(x - ts * w, fy - ts * h * 0.5, x + q, fy - ts * h); ctx.quadraticCurveTo(x + ts * w, fy - ts * h * 0.5, x + ts * w * 0.8, fy); ctx.quadraticCurveTo(x, fy + ts * w * 0.7, x - ts * w * 0.8, fy); ctx.fill(); }
    return top + 0.75;
  },

  // Loket på sin räls, sett uppifrån
  train(s) {
    const { R, ctx, e, ts, dt, t, frozen } = s, a = turning(s);
    if (!s.asleep && !frozen && !s.stun && Math.random() < dt * 22) R.part(e.px, e.py, (Math.random() - 0.5) * 0.5, -0.7, 1.1, '#cfc4c0', 0.1, -0.2, true);
    for (const [cx, cy, ca] of s.sim && !s.asleep ? FOES.train.cars(s.sim, e) : []) {
      const [x, y] = R.toScreen(cx, cy);
      ctx.save(); ctx.translate(x, y); ctx.rotate(ca);
      box(ctx, -ts * 0.62, -ts * 0.4, ts * 1.24, ts * 0.8, ts * 0.1, '#6a2a34', '#0e060a', ts * 0.06);
      box(ctx, -ts * 0.46, -ts * 0.26, ts * 0.92, ts * 0.52, ts * 0.06, frozen ? '#bff0ff' : '#2a1a14', '#c9963a', ts * 0.04);
      line(ctx, [[ts * 0.62, 0], [ts * 0.85, 0]], '#c9963a', ts * 0.09);
      ctx.restore();
    }
    const flip = Math.cos(a) < -0.01;
    body(s, `train:${st(s)}`, 3.4, (g, u) => {
      const r = u * 0.9;
      box(g, -r * 0.95, -r * 0.5, r * 1.7, r, r * 0.12, fade(g, -r * 0.5, r * 0.5, '#5a3a44', '#23141c'), '#0e060a', u * 0.05);
      for (const q of [-0.7, -0.15, 0.4]) for (const k of [-1, 1]) box(g, q * r - r * 0.18, k * r * 0.52 - r * 0.07, r * 0.36, r * 0.14, r * 0.05, '#c9963a', '#3a2408', u * 0.03);
      form(g, [[r * 0.72, -r * 0.5], [r * 1.2, 0], [r * 0.72, r * 0.5]], '#ff7a4a', '#4a1408', u * 0.05); for (const k of [-0.25, 0, 0.25]) line(g, [[r * 0.74, k * r * 1.2], [r * 1.05, k * r * 0.4]], '#4a1408', u * 0.03);
      box(g, -r * 0.9, -r * 0.4, r * 0.6, r * 0.8, r * 0.06, '#8a2f2a', '#0e060a', u * 0.04); blob(g, r * 0.35, 0, r * 0.23, r * 0.23, '#1a1014', '#c9963a', u * 0.06); blob(g, -r * 0.05, 0, r * 0.12, r * 0.12, '#ffcf6a', '#3a2408', u * 0.03);
      if (!s.asleep) for (const k of [-1, 1]) blob(g, r * 0.8, k * r * 0.25, r * 0.1, r * 0.1, frozen ? '#bff0ff' : '#fff0b0');
    }, { rot: a, bob: 0, shadow: 1.9 });
    return 1.35;
  },

  // En kakelugn med ansikte. Stängd brinner munnen, kvävd gapar den efter luft.
  kiln(s) {
    const { R, ctx, e, ts, t } = s;
    for (const [vx, vy, k] of s.asleep || s.stun ? [] : e.zones || []) {
      const [x, y] = R.toScreen(vx + 0.5, vy + 0.5);
      if (k === 1) { ctx.fillStyle = `rgba(255,70,60,${0.25 + 0.12 * Math.sin(t * 22)})`; ctx.beginPath(); ctx.arc(x, y, ts * 1.35, 0, TAU); ctx.fill(); }
      if (k === 2) for (let i = 0; i < 9; i++) { const a = (i / 9) * TAU + t * 3, q = ts * (0.5 + 0.75 * ((t * 2.3 + i * 0.37) % 1)); ctx.fillStyle = i % 2 ? 'rgba(255,150,60,0.8)' : 'rgba(255,225,130,0.85)'; ctx.beginPath(); ctx.arc(x + Math.cos(a) * q, y + Math.sin(a) * q, ts * 0.33, 0, TAU); ctx.fill(); }
    }
    const hush = !e.shut && !s.asleep;
    if (hush && !s.stun) { ctx.strokeStyle = GOLD; ctx.lineWidth = ts * 0.08; ctx.setLineDash([ts * 0.3, ts * 0.22]); ctx.lineDashOffset = -t * ts; ctx.beginPath(); ctx.arc(s.x, s.y, ts * 1.6, 0, TAU); ctx.stroke(); ctx.setLineDash([]); }
    body(s, `kiln:${st(s)}:${hush ? 1 : 0}`, 3.2, (g, u) => {
      const r = u * 0.92;
      box(g, -r * 0.28, -r * 1.3, r * 0.56, r * 0.5, r * 0.05, '#8a4a3a', '#2a120c', u * 0.05); g.beginPath(); g.moveTo(-r * 0.85, r * 0.9); g.lineTo(-r * 0.85, -r * 0.2); g.quadraticCurveTo(-r * 0.8, -r * 0.95, 0, -r * 0.95); g.quadraticCurveTo(r * 0.8, -r * 0.95, r * 0.85, -r * 0.2); g.lineTo(r * 0.85, r * 0.9); g.closePath(); g.fillStyle = fade(g, -r, r, '#ffb09a', '#9a4434'); g.fill(); g.strokeStyle = '#2a120c'; g.lineWidth = u * 0.06; g.stroke();
      for (const q of [-0.5, 0.05]) line(g, [[-r * 0.8, q * r + r * 0.05], [r * 0.8, q * r + r * 0.05]], 'rgba(42,18,12,0.25)', u * 0.03); for (const k of [-0.45, 0.45]) line(g, [[k * r, -r * 0.45], [k * r, r * 0.1]], 'rgba(42,18,12,0.25)', u * 0.03);
      g.beginPath(); g.moveTo(-r * 0.5, r * 0.75); g.lineTo(-r * 0.5, r * 0.35); g.quadraticCurveTo(0, r * (hush ? -0.2 : 0.05), r * 0.5, r * 0.35); g.lineTo(r * 0.5, r * 0.75); g.closePath(); g.fillStyle = s.asleep ? '#2a120c' : hush ? '#5a2a3a' : '#ff8a3a'; g.fill(); g.strokeStyle = '#2a120c'; g.lineWidth = u * 0.05; g.stroke();
      if (!s.asleep) for (const [q, h] of hush ? [[0, 0.16]] : [[-0.28, 0.35], [0, 0.5], [0.28, 0.32]]) form(g, [[(q - 0.13) * r, r * 0.74], [q * r, r * (0.74 - h)], [(q + 0.13) * r, r * 0.74]], '#ffe48a');
      const q = { ...s, open: false }; look(g, q, r, hush ? '#dff0ff' : '#fff0b0', 0.32, -0.35, 0.11, 0.15, hush ? -0.5 : 0.35);
    }, { bob: 0, shadow: 2 });
    return 1.75;
  },

  // En drake av slagg som följer golvet. Hjärtat i bröstet är tomt.
  drake(s) {
    const { e, ts, t, ctx, x, y } = s;
    body(s, `drake:${st(s)}:${e.one ? 1 : 0}`, 4, (g, u) => {
      const r = u * 0.95, c = e.one ? ['#a87a7a', '#4a2c34'] : ['#ff7a5a', '#6b1424'];
      g.beginPath(); g.moveTo(r * 0.3, r * 0.5); g.quadraticCurveTo(r * 1.5, r * 0.9, r * 1.35, -r * 0.05); g.quadraticCurveTo(r * 1.15, r * 0.45, r * 0.4, r * 0.1); g.closePath(); g.fillStyle = c[1]; g.fill(); g.strokeStyle = '#22060c'; g.lineWidth = u * 0.04; g.stroke(); form(g, [[r * 1.35, 0], [r * 1.15, -r * 0.3], [r * 1.55, -r * 0.35]], c[0], '#22060c', u * 0.03);
      for (const k of [-1, 1]) form(g, [[k * r * 0.3, -r * 0.1], [k * r * 1.25, -r * 1.0], [k * r * 1.35, -r * 0.35], [k * r * 1.0, -r * 0.25], [k * r * 0.95, r * 0.1], [k * r * 0.6, 0]], '#8a2030', '#22060c', u * 0.04);
      blob(g, 0, r * 0.35, r * 0.65, r * 0.6, fade(g, -r * 0.3, r, ...c), '#22060c', u * 0.05); blob(g, 0, r * 0.45, r * 0.36, r * 0.42, '#ffcf9a'); blob(g, 0, r * 0.4, r * 0.14, r * 0.14, '#22060c');
      for (const k of [-1, 1]) { blob(g, k * r * 0.5, r * 0.92, r * 0.22, r * 0.12, c[1], '#22060c', u * 0.03); form(g, [[k * r * 0.2, -r * 0.8], [k * r * 0.5, -r * 1.35], [k * r * 0.42, -r * 0.65]], '#ffe0b0', '#22060c', u * 0.03); }
      form(g, [[-r * 0.45, -r * 0.65], [0, -r * 0.88], [r * 0.45, -r * 0.65], [r * 0.32, -r * 0.2], [r * 0.18, r * 0.05], [-r * 0.18, r * 0.05], [-r * 0.32, -r * 0.2]], fade(g, -r * 0.9, 0, ...c), '#22060c', u * 0.05);
      for (const k of [-1, 1]) blob(g, k * r * 0.08, -r * 0.05, r * 0.03, r * 0.05, '#22060c');
      look(g, s, r, '#ffe27a', 0.23, -0.45, 0.08, 0.1, -0.4);
    }, { shadow: 2.1 });
    return 1.75;
  },

  // En jätte av svart järn med hammare. Ju varmare, desto vitare.
  smith(s) {
    const { ctx, e, ts, t, x, y } = s, heat = s.open ? 5 : Math.round(Math.min(1, e.bind) * 4);
    if (heat > 2) { ctx.fillStyle = `rgba(255,220,150,${0.12 + 0.05 * Math.sin(t * 9)})`; ctx.beginPath(); ctx.arc(x, y, ts * 1.7, 0, TAU); ctx.fill(); }
    body(s, `smith:${st(s)}:${heat}`, 3.8, (g, u) => {
      const r = u * 1.02, hot = ['#4a4c5c', '#7a4a4a', '#b8503a', '#e8843a', '#ffc46a', '#fff6d8'][heat], low = ['#1c1d28', '#2f1a20', '#5a2018', '#9a3c18', '#d8782a', '#ffd890'][heat], ink = heat > 3 ? '#8a3a10' : '#0a0a12';
      for (const k of [-1, 1]) box(g, k * r * 0.38 - r * 0.22, r * 0.55, r * 0.44, r * 0.45, r * 0.08, low, ink, u * 0.04);
      form(g, [[-r * 0.95, -r * 0.45], [r * 0.95, -r * 0.45], [r * 0.6, r * 0.7], [-r * 0.6, r * 0.7]], fade(g, -r * 0.5, r * 0.7, hot, low), ink, u * 0.05);
      form(g, [[-r * 0.38, r * 0.0], [r * 0.38, 0], [r * 0.5, r * 0.75], [-r * 0.5, r * 0.75]], '#6b4226', '#24140a', u * 0.04);
      blob(g, -r * 0.98, -r * 0.05, r * 0.24, r * 0.4, hot, ink, u * 0.04); blob(g, r * 0.98, -r * 0.05, r * 0.24, r * 0.4, hot, ink, u * 0.04);
      line(g, [[r * 1.0, r * 0.45], [r * 1.2, -r * 0.75]], '#6b4226', u * 0.12); box(g, r * 0.85, -r * 1.15, r * 0.75, r * 0.45, r * 0.06, '#8f96ac', '#1c1e2a', u * 0.05);
      blob(g, 0, -r * 0.68, r * 0.36, r * 0.38, fade(g, -r, -r * 0.3, hot, low), ink, u * 0.05); form(g, [[-r * 0.34, -r * 0.58], [r * 0.34, -r * 0.58], [r * 0.2, -r * 0.05], [0, -r * 0.2], [-r * 0.2, -r * 0.05]], '#e8e4dc', ink, u * 0.03);
      look(g, s, r, heat > 3 ? '#7a2a08' : '#ffb04a', 0.15, -0.74, 0.07, 0.08, 0.3);
      if (e.layer) line(g, [[-r * 0.7, -r * 0.4], [-r * 0.45, -r * 0.1], [-r * 0.6, r * 0.2]], ink, u * 0.05); if (e.layer > 1) line(g, [[r * 0.75, -r * 0.4], [r * 0.5, -r * 0.15], [r * 0.55, r * 0.3]], ink, u * 0.05);
    }, { shadow: 2.3 });
    return 1.6;
  },
};

// Golvgaller som ugnen andas genom
export function drawVent(R, ctx, e, cx, cy) {
  const ts = R.ts;
  R.put(ctx, R.sprite('vent', 1, 1, (g, u) => { blob(g, 0, 0, u * 0.45, u * 0.45, '#2a1814', '#a8745a', u * 0.07); for (const q of [-0.2, 0, 0.2]) line(g, [[-u * 0.25, q * u], [u * 0.25, q * u]], '#ff8a4a', u * 0.06); }), 'vent', cx, cy, ts, ts);
}
// Drakens hjärtan i väggarna: Novas i bärnsten, Asks i turkost
export function drawHeart(R, ctx, e, cx, cy) {
  const ts = R.ts, col = e.heart === 'nova' ? NOVA : ASK, key = 'heart:' + e.heart, k = 1 + (e.pressed ? 0 : 0.08 * Math.max(0, Math.sin(R.t * 5)));
  R.put(ctx, R.sprite(key, 1.2, 1.2, (g, u) => { g.beginPath(); g.moveTo(0, u * 0.42); g.bezierCurveTo(-u * 0.7, -u * 0.05, -u * 0.35, -u * 0.55, 0, -u * 0.2); g.bezierCurveTo(u * 0.35, -u * 0.55, u * 0.7, -u * 0.05, 0, u * 0.42); g.fillStyle = col; g.fill(); g.strokeStyle = '#22060c'; g.lineWidth = u * 0.06; g.stroke(); blob(g, -u * 0.18, -u * 0.17, u * 0.07, u * 0.05, 'rgba(255,255,255,0.8)', INK, 0, -0.6); }), key, cx, cy, ts * 1.2 * k, ts * 1.2 * k);
}
// En klocka i muren som Nova kan ringa i på håll. Den som just ringt är tyst nästa gång.
export function drawChime(R, ctx, e, cx, cy, used) {
  const ts = R.ts, key = 'chimebell:' + (used ? 1 : 0);
  R.put(ctx, R.sprite(key, 1.4, 1.4, (g, u) => { box(g, -u * 0.42, -u * 0.5, u * 0.84, u * 0.12, u * 0.03, '#6b4226', '#24140a', u * 0.03); g.beginPath(); g.moveTo(-u * 0.38, u * 0.28); g.quadraticCurveTo(-u * 0.24, u * 0.1, -u * 0.22, -u * 0.12); g.quadraticCurveTo(0, -u * 0.52, u * 0.22, -u * 0.12); g.quadraticCurveTo(u * 0.24, u * 0.1, u * 0.38, u * 0.28); g.closePath(); g.fillStyle = used ? '#6d6a78' : fade(g, -u * 0.4, u * 0.3, '#ffe9a0', '#c08a2a'); g.fill(); g.strokeStyle = '#2a1a08'; g.lineWidth = u * 0.05; g.stroke(); blob(g, 0, u * 0.34, u * 0.09, u * 0.09, used ? '#4a4854' : '#8a5a18', '#2a1a08', u * 0.03); }), key, cx, cy, ts * 1.4, ts * 1.4, e.on ? Math.sin(R.t * 26) * 0.3 : 0);
}
