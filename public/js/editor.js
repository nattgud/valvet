// Valvet – baneditor. Bygg en bana, testa den direkt och publicera den med en kod.
import { Renderer } from './render.js';
import { connect, call } from './session.js';
import { Sim, normalizeLevel, validateLevel, TILE_CHARS, TILE_NAMES, ENTITY_DEFAULTS, ENTITY_NAMES, ROLE_ABILITIES, ABILITIES } from '../shared/sim.js';
import { VERSION } from './config.js';
import { watchUpdates } from './update.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const KEY = 'valvet.editor.level';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const clone = (o) => JSON.parse(JSON.stringify(o));

function toast(text, cls = '') {
  const el = document.createElement('div');
  el.className = 'toast ' + cls;
  el.textContent = text;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), 3300);
}

// ---------- Banans data ----------
function blankLevel(w = 16, h = 11) {
  const tiles = [];
  for (let y = 0; y < h; y++) {
    let r = '';
    for (let x = 0; x < w; x++) r += x === 0 || y === 0 || x === w - 1 || y === h - 1 ? '#' : '.';
    tiles.push(r);
  }
  const ex = Math.floor(w / 2);
  tiles[1] = tiles[1].slice(0, ex - 1) + 'EE' + tiles[1].slice(ex + 1);
  return {
    name: 'My level', width: w, height: h, tiles,
    entities: [{ type: 'spawn', role: 'nova', x: 2, y: h - 2 }, { type: 'spawn', role: 'ask', x: w - 3, y: h - 2 }],
    dark: false, abilities: { nova: [], ask: [] }, hint: '',
    intro: [{ who: 'story', text: 'Two wanderers stand before a new hall.' }], outro: [{ who: 'vault', text: 'WELL DONE. MOVE ON.' }],
  };
}

// Plockar ut det som editorn sparar, så att interna fält inte följer med
function tidy(raw) {
  const L = normalizeLevel(raw);
  const keep = ['type', 'x', 'y', 'role', 'out', 'needs', 'mode', 'invert', 'timer', 'on', 'dir', 'orient', 'rotating', 'fixed', 'charge', 'latch', 'to', 'speed',
    'heavy', 'name', 'grp', 'pair', 'linger', 'respawn', 'phase', 'phases', 'hold', 'range', 'period', 'up', 'fake', 'twin', 'n', 'sym', 'goal', 'off'];
  return {
    name: L.name, width: L.width, height: L.height, tiles: L.tiles,
    entities: L.entities.map((e) => Object.fromEntries(keep.filter((k) => e[k] !== undefined).map((k) => [k, clone(e[k])]))),
    dark: L.dark, theme: L.theme, abilities: L.abilities, hint: L.hint, intro: L.intro, outro: L.outro,
  };
}

let level;
try {
  const raw = JSON.parse(localStorage.getItem(KEY));
  if (!raw || !Array.isArray(raw.tiles) || raw.tiles.length < 5) throw 0;
  level = tidy(raw);
} catch { level = blankLevel(); }
let sim = null;
const undo = [], redo = [];

function rebuild() {
  sim = new Sim(level);
  sim.update(0.001);
  sim.takeEvents();
  $('#ed-title').textContent = level.name || 'Level editor';
}
function save() { try { localStorage.setItem(KEY, JSON.stringify(level)); } catch {} }
function changed() { rebuild(); save(); }
function checkpoint() {
  undo.push(JSON.stringify(level));
  if (undo.length > 80) undo.shift();
  redo.length = 0;
}
function doUndo(from, to) {
  if (!from.length) return;
  to.push(JSON.stringify(level));
  level = JSON.parse(from.pop());
  state.sel = null;
  changed();
  fillForms();
  renderProps();
}

// ---------- Verktyg ----------
const state = { tool: 't:#', sel: null, channel: 'a', zoom: 1, cx: null, cy: null, hover: null, pickTo: false };
const ENT_TOOLS = ['spawn:nova', 'spawn:ask', 'plate', 'door', 'lever', 'terminal', 'block', 'crate', 'emitter', 'mirror', 'receiver', 'sentry', 'crystal', 'shade', 'boss', 'checkpoint', 'shard', 'dial', 'glyph', 'chime', 'lamp', 'veil', 'portal', 'golem', 'bell', 'crack', 'mist', 'spike', 'brittle', 'pillar', 'brazier'];
const MISC = [['select', 'Select', '👆'], ['erase', 'Erase', '⌫'], ['pan', 'Move view', '✋']];

function iconLevel(tool) {
  const tiles = ['...', '...', '...'];
  const entities = [];
  if (tool.startsWith('t:')) {
    const c = tool[2];
    tiles[1] = '.' + c + '.';
    if (c === '#') { tiles[0] = '.#.'; }
  } else if (tool.startsWith('spawn:')) {
    entities.push({ type: 'spawn', role: tool.slice(6), x: 1, y: 1 });
  } else {
    const e = { type: tool, x: 1, y: 1 };
    if (tool === 'door') e.needs = [];
    entities.push(e);
  }
  return { width: 3, height: 3, tiles, entities, abilities: { nova: [], ask: [] } };
}

const iconRenderers = new WeakMap();
function drawIcon(cv, tool) {
  let r = iconRenderers.get(cv);
  if (!r) { r = new Renderer(cv); iconRenderers.set(cv, r); } else r.resize();
  const L = iconLevel(tool);
  const s = new Sim(L);
  s.update(0.001);
  for (const e of s.ents) { if (e.type === 'door') e.open = false; if (e.type === 'shard') e.taken = false; }
  r.layout(s, [1.5, 1.5], { fixedTs: r.vw, snap: true, cam: [1.5 * r.vw, 1.5 * r.vw] });
  r.draw(s, { me: -1, dt: 0, editor: true, spawns: L.entities.filter((e) => e.type === 'spawn') });
  return r;
}

const icons = [];
function buildPalette() {
  const add = (box, tool, label, emoji) => {
    const b = document.createElement('button');
    b.dataset.tool = tool;
    b.innerHTML = emoji ? `<span style="font-size:22px;height:30px;line-height:30px">${emoji}</span>${esc(label)}` : `<canvas></canvas>${esc(label)}`;
    b.onclick = () => setTool(tool);
    box.appendChild(b);
    if (!emoji) icons.push([b.querySelector('canvas'), tool]);
  };
  for (const c of TILE_CHARS) add($('#ed-tiles'), 't:' + c, TILE_NAMES[c]);
  for (const t of ENT_TOOLS) add($('#ed-ents'), t, t.startsWith('spawn:') ? 'Start ' + (t.endsWith('nova') ? 'Nova' : 'Ask') : ENTITY_NAMES[t]);
  for (const [t, label, emoji] of MISC) add($('#ed-misc'), t, label, emoji);
  requestAnimationFrame(paintIcons);
}
function paintIcons() {
  for (const [cv, tool] of icons) { try { drawIcon(cv, tool); } catch (e) { console.warn(e); } }
}
let iconT;
window.addEventListener('resize', () => { clearTimeout(iconT); iconT = setTimeout(paintIcons, 200); });

function setTool(t) {
  state.tool = t;
  state.pickTo = false;
  $$('.palette button').forEach((b) => b.classList.toggle('on', b.dataset.tool === t));
  const msg = {
    select: 'Tap an object to change it.', erase: 'Tap or drag to remove objects. Where there is no object, the tile becomes plain floor.', pan: 'Drag to move the view. Pinch or scroll to zoom.',
  }[t];
  setMsg(msg || (t.startsWith('t:') ? `Painting: ${TILE_NAMES[t[2]]}` : 'Tap to place. Tap the object again with Select to change it.'));
}
function setMsg(t) { $('#ed-msg').textContent = t || ''; }

const entAt = (x, y) => level.entities.findIndex((e) => e.x === x && e.y === y);
const setTileAt = (x, y, c) => { const r = level.tiles[y]; level.tiles[y] = r.slice(0, x) + c + r.slice(x + 1); };

// Utför verktyget på en ruta. Returnerar true om banan ändrades.
function apply(x, y, first) {
  if (x < 0 || y < 0 || x >= level.width || y >= level.height) return false;
  const t = state.tool;
  if (state.pickTo) {
    const e = state.sel;
    if (e && e.type === 'sentry') { e.to = [x, y]; state.pickTo = false; setMsg('End point set.'); renderProps(); return true; }
    return false;
  }
  if (t.startsWith('t:')) {
    const c = t[2];
    if (level.tiles[y][x] === c) return false;
    const i = entAt(x, y);
    // Murar, glas och avgrund kan inte ha objekt på sig
    if (i >= 0 && (c === '#' || c === 'G' || c === '_')) {
      if (level.entities[i].type === 'spawn') { if (first) toast('A start point is here. Move it first.'); return false; }
      level.entities.splice(i, 1);
      if (state.sel && !level.entities.includes(state.sel)) { state.sel = null; renderProps(); }
    }
    setTileAt(x, y, c);
    return true;
  }
  if (t === 'erase') {
    const i = entAt(x, y);
    if (i < 0) {
      // Inget objekt här: sudda rutan till vanligt golv (ytterkanten får vara kvar som mur)
      const edge = x === 0 || y === 0 || x === level.width - 1 || y === level.height - 1;
      if (edge || level.tiles[y][x] === '.') return false;
      setTileAt(x, y, '.');
      return true;
    }
    if (level.entities[i].type === 'spawn') { if (first) toast('Start points can be moved but not removed.'); return false; }
    level.entities.splice(i, 1);
    if (state.sel && !level.entities.includes(state.sel)) { state.sel = null; renderProps(); }
    return true;
  }
  if (t === 'select') {
    if (!first) return false;
    const i = entAt(x, y);
    state.sel = i >= 0 ? level.entities[i] : null;
    renderProps();
    if (state.sel) { $('[data-tab=tools]').click(); $('#ed-panel').scrollTop = 0; }
    return false;
  }
  if (t === 'pan') return false;
  if (!first) return false;
  // Placera ett objekt
  let e;
  if (t.startsWith('spawn:')) {
    const role = t.slice(6);
    e = level.entities.find((s) => s.type === 'spawn' && s.role === role);
    const other = entAt(x, y);
    if (other >= 0 && level.entities[other] !== e) level.entities.splice(other, 1);
    if (e) { e.x = x; e.y = y; } else level.entities.push((e = { type: 'spawn', role, x, y }));
  } else {
    const i = entAt(x, y);
    if (i >= 0) {
      if (level.entities[i].type === t) { state.sel = level.entities[i]; renderProps(); return false; }
      if (level.entities[i].type === 'spawn') { toast('A start point is here. Move it first.'); return false; }
      level.entities.splice(i, 1);
    }
    e = { type: t, x, y, ...clone(ENTITY_DEFAULTS[t]) };
    if ('out' in e) e.out = state.channel;
    if (t === 'door') e.needs = [state.channel];
    if (t === 'sentry') e.to = [x, y];
    level.entities.push(e);
  }
  const tile = level.tiles[y][x];
  if (tile === '#' || tile === '_' || tile === 'G' || (tile === 'E' && e.type !== 'spawn')) setTileAt(x, y, '.');
  state.sel = e;
  renderProps();
  if (e.type === 'sentry') { state.pickTo = true; setMsg('Tap the tile where the sentry should turn around.'); }
  return true;
}

// ---------- Egenskaper för valt objekt ----------
function renderProps() {
  const box = $('#ed-props');
  const e = state.sel;
  if (!e || !level.entities.includes(e)) { box.innerHTML = ''; state.sel = null; return; }
  const f = [];
  const txt = (k, label, ph = '') => f.push(`<label class="field">${label}<input data-k="${k}" value="${esc(Array.isArray(e[k]) ? e[k].join(', ') : e[k] ?? '')}" placeholder="${ph}"></label>`);
  const num = (k, label, step = 0.5) => f.push(`<label class="field">${label}<input data-k="${k}" data-num="1" type="number" min="0" max="60" step="${step}" value="${e[k] ?? 0}"></label>`);
  const chk = (k, label) => f.push(`<label class="check"><input data-k="${k}" type="checkbox" ${e[k] ? 'checked' : ''}> ${label}</label>`);
  const sel = (k, label, opts) => f.push(`<label class="field">${label}<select data-k="${k}">${opts.map(([v, n]) => `<option value="${esc(v)}" ${e[k] === v ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`);
  const int = (k, label, lo, hi) => f.push(`<label class="field">${label}<input data-k="${k}" data-num="1" data-lo="${lo}" data-hi="${hi}" type="number" min="${lo}" max="${hi}" step="1" value="${e[k] ?? lo}"></label>`);
  const sym = (k, label) => f.push(`<label class="field">${label}<select data-k="${k}" data-num="1">${['Sun', 'Moon', 'Star', 'Eye'].map((n, i) => `<option value="${i}" ${e[k] === i ? 'selected' : ''}>${n}</option>`).join('')}</select></label>`);
  const who = (k, label, none) => sel(k, label, [...(none ? [['', none]] : []), ['nova', 'Nova'], ['ask', 'Ask']]);
  switch (e.type) {
    case 'spawn': f.push('<p class="tip">The player starts here. There must be one for each role.</p>'); break;
    case 'plate': txt('out', 'Sends on channel', 'a'); chk('heavy', 'Too heavy for players'); f.push('<p class="tip">Active while a player, a block, a crate or a statue stands on the plate. A heavy plate ignores players.</p>'); num('linger', 'Stays down after stepping off (seconds)', 0.1); break;
    case 'lever': txt('out', 'Sends on channel', 'a'); chk('on', 'On from the start'); break;
    case 'terminal': txt('out', 'Sends on channel', 'a'); chk('on', 'On from the start'); f.push('<p class="tip">Can only be switched on with Nova\'s Link ability.</p>'); break;
    case 'receiver': txt('out', 'Sends on channel', 'a'); num('charge', 'Seconds of laser needed'); chk('latch', 'Stays on once charged'); break;
    case 'crystal':
      txt('out', 'Sends on channel', 'a'); num('charge', 'Seconds of Thread needed'); num('linger', 'Stays lit for (seconds)'); chk('latch', 'Stays lit for good (gold base)');
      f.push('<p class="tip">Lit by the Thread, the straight line between the players.</p>');
      break;
    case 'shade':
      txt('out', 'Sends on channel while it is gone', 'a'); num('speed', 'Speed (tiles per second)', 0.1); num('respawn', 'Comes back after (seconds, 0 = never)');
      f.push('<p class="tip">Wakes when it sees a player and hunts the nearest one. The Thread cuts it.</p>');
      break;
    case 'boss':
      txt('out', 'Sends on channel when defeated', 'z'); txt('name', 'Name'); num('hold', 'Seconds of Thread per layer');
      f.push('<p class="tip">Has three layers and gets faster with each one. Hold the Thread through it.</p>');
      break;
    case 'door':
      txt('needs', 'Opened by channels', 'a, b');
      sel('mode', 'Condition', [['all', 'All channels'], ['any', 'Any channel']]);
      num('timer', 'Stays open (seconds, 0 = while the condition holds)');
      chk('invert', 'Inverted (closed by the signal)');
      chk('latch', 'Stays open once opened (gold frame)');
      break;
    case 'emitter':
      sel('dir', 'Direction', [['r', 'Right →'], ['l', 'Left ←'], ['u', 'Up ↑'], ['d', 'Down ↓']]);
      txt('needs', 'Switched on by channels (empty = always on)', '');
      sel('mode', 'Condition', [['all', 'All channels'], ['any', 'Any channel']]);
      break;
    case 'mirror':
      sel('orient', 'Angle', [['/', '/'], ['\\', '\\']]);
      num('rotating', 'Turns every X seconds (0 = still)');
      chk('fixed', 'Fixed (players cannot turn it)');
      break;
    case 'sentry':
      num('speed', 'Speed (tiles per second)');
      f.push(`<p class="tip">Patrols between (${e.x},${e.y}) and (${(e.to || [e.x, e.y]).join(',')}).</p><button id="pp-to" class="small">Pick end point</button>`);
      break;
    case 'dial': txt('out', 'Sends on channel when all its dials are right', 'a'); int('n', 'Number (dots)', 1, 8); sym('sym', 'Shows at the start'); sym('goal', 'Right sign'); break;
    case 'glyph': sym('sym', 'Sign'); int('n', 'Number (dots)', 1, 8); who('role', 'Colour', 'No one'); txt('needs', 'Visible while channels are on (empty = always)', ''); break;
    case 'chime': txt('out', 'Sends on channel when the melody is done', 'a'); int('n', 'Order (0 = wrong stone)', 0, 8); sym('sym', 'Sign'); who('role', 'Answers to', 'Both'); break;
    case 'lamp': txt('out', 'Sends on channel when all its lamps are lit', 'a'); chk('on', 'Lit from the start'); who('role', 'Can be touched by', 'Both'); f.push('<p class="tip">Also switches the lamps on the same channel exactly three tiles away.</p>'); break;
    case 'veil': who('role', 'Lets through'); txt('needs', 'Changes colour when channels are on', ''); break;
    case 'portal': sel('pair', 'Pair', [...'ABCDEFGHJKLM'].map((v) => [v, v])); txt('needs', 'Opened by channels (empty = always open)', ''); chk('latch', 'Stays open once opened'); break;
    case 'golem': who('role', 'Follows'); txt('grp', 'Bell group', 'g'); f.push('<p class="tip">Walks on mosaic only, in the opposite direction.</p>'); break;
    case 'bell': txt('grp', 'Resets blocks, crates and statues in group', 'g'); break;
    case 'block': case 'crate': txt('grp', 'Bell group (empty = cannot be reset)', ''); break;
    case 'crack': txt('out', 'Sends on channel when every stone is crossed', 'a'); txt('needs', 'Exists while channels are on (empty = always)', ''); break;
    case 'mist': chk('fake', 'Not there (you fall through)'); txt('needs', 'Revealed by channels', ''); txt('off', 'Cleared by channels', ''); break;
    case 'pillar': txt('grp', 'Group (moves together)', 'g'); chk('up', 'Raised from the start'); break;
    case 'brazier': txt('out', 'Channel when lit', 'a'); num('hold', 'Seconds it burns (0 = for good, gold frame)', 0.1); break;
    case 'spike': num('period', 'Seconds per beat (0 = always up)', 0.1); num('up', 'Seconds up', 0.1); num('phase', 'Offset (seconds)', 0.1); txt('off', 'Lowered by any of the channels', ''); break;
    default: f.push(`<p class="tip">${ENTITY_NAMES[e.type]} has no settings.</p>`);
  }
  box.innerHTML = `<div class="head"><b>${e.type === 'spawn' ? 'Start ' + (e.role === 'nova' ? 'Nova' : 'Ask') : ENTITY_NAMES[e.type]} (${e.x},${e.y})</b>${e.type === 'spawn' ? '' : '<button id="pp-del" class="small ghost">Remove</button>'}</div>${f.join('')}`;
  box.querySelectorAll('[data-k]').forEach((inp) => {
    inp.addEventListener('change', () => {
      checkpoint();
      const k = inp.dataset.k;
      let v;
      if (inp.type === 'checkbox') v = inp.checked;
      else if (inp.dataset.num) { v = Math.max(+inp.dataset.lo || 0, Math.min(+inp.dataset.hi || 60, Number(inp.value) || 0)); if (inp.dataset.hi) v = Math.round(v); }
      else if (k === 'needs' || k === 'off') v = inp.value.split(/[\s,]+/).map((s) => s.trim().slice(0, 12)).filter(Boolean);
      else v = inp.value.trim().slice(0, k === 'name' ? 24 : 12);
      if (k === 'out' && !v) v = 'a';
      e[k] = v;
      if (k === 'out') state.channel = v;
      if (k === 'needs' && v.length) state.channel = v[0];
      changed();
    });
  });
  const del = $('#pp-del');
  if (del) del.onclick = () => { checkpoint(); level.entities.splice(level.entities.indexOf(e), 1); state.sel = null; renderProps(); changed(); };
  const to = $('#pp-to');
  if (to) to.onclick = () => { state.pickTo = true; setMsg('Tap the tile where the sentry should turn around.'); };
}

// ---------- Banans inställningar och berättelse ----------
const WHO_IN = { nova: 'nova', ask: 'ask', valvet: 'vault', vault: 'vault', berättare: 'story', narrator: 'story', story: 'story' };
const WHO_OUT = { nova: 'nova', ask: 'ask', vault: 'vault', story: 'narrator' };
const linesToText = (ls) => ls.map((l) => `${WHO_OUT[l.who] || 'narrator'}: ${l.text}`).join('\n');
const textToLines = (t) => t.split('\n').map((s) => s.trim()).filter(Boolean).slice(0, 12).map((s) => {
  const m = s.match(/^([a-zåäö]+)\s*:\s*(.*)$/i);
  if (m && WHO_IN[m[1].toLowerCase()]) return { who: WHO_IN[m[1].toLowerCase()], text: m[2].slice(0, 240) };
  return { who: 'story', text: s.slice(0, 240) };
}).filter((l) => l.text);

function fillForms() {
  $('#lv-name').value = level.name;
  $('#lv-w').value = level.width;
  $('#lv-h').value = level.height;
  $('#lv-theme').value = level.theme || 'vault';
  $('#lv-dark').checked = level.dark;
  $('#lv-hint').value = level.hint || '';
  $('#lv-intro').value = linesToText(level.intro);
  $('#lv-outro').value = linesToText(level.outro);
  for (const role of ['nova', 'ask']) {
    $('#lv-ab-' + role).innerHTML = ROLE_ABILITIES[role].map((a) =>
      `<label><input type="checkbox" data-role="${role}" data-ab="${a}" ${level.abilities[role].includes(a) ? 'checked' : ''}> ${ABILITIES[a].name}</label>`).join('');
  }
  $$('[data-ab]').forEach((c) => {
    c.onchange = () => {
      checkpoint();
      const list = ROLE_ABILITIES[c.dataset.role].filter((a) => $(`[data-role=${c.dataset.role}][data-ab=${a}]`).checked);
      level.abilities[c.dataset.role] = list;
      changed();
    };
  });
}

const bind = (sel, fn) => $(sel).addEventListener('change', () => { checkpoint(); fn($(sel)); changed(); });
bind('#lv-name', (el) => { level.name = el.value.trim().slice(0, 40) || 'My level'; });
bind('#lv-theme', (el) => { level.theme = el.value; });
bind('#lv-dark', (el) => { level.dark = el.checked; });
bind('#lv-hint', (el) => { level.hint = el.value.trim().slice(0, 300); });
bind('#lv-intro', (el) => { level.intro = textToLines(el.value); });
bind('#lv-outro', (el) => { level.outro = textToLines(el.value); });

$('#lv-resize').onclick = () => {
  const w = Math.max(5, Math.min(48, Math.round(+$('#lv-w').value) || level.width));
  const h = Math.max(5, Math.min(32, Math.round(+$('#lv-h').value) || level.height));
  if (w === level.width && h === level.height) return;
  checkpoint();
  const tiles = [];
  for (let y = 0; y < h; y++) {
    let r = '';
    for (let x = 0; x < w; x++) r += level.tiles[y]?.[x] ?? '#';
    tiles.push(r);
  }
  level.tiles = tiles;
  level.width = w;
  level.height = h;
  level.entities = level.entities.filter((e) => e.x < w && e.y < h || e.type === 'spawn');
  for (const e of level.entities) { e.x = Math.min(e.x, w - 2); e.y = Math.min(e.y, h - 2); if (Array.isArray(e.to)) e.to = [Math.min(e.to[0], w - 1), Math.min(e.to[1], h - 1)]; }
  state.cx = null;
  changed();
  fillForms();
  toast(`The level is now ${w} × ${h} tiles.`);
};
$('#lv-new').onclick = () => {
  if (!confirm('Start a new empty level? The current one can be restored with Undo.')) return;
  checkpoint();
  level = blankLevel();
  loaded();
};

function loaded() {
  state.sel = null;
  state.cx = null;
  state.zoom = 1;
  changed();
  fillForms();
  renderProps();
  $('#ed-pub').hidden = true;
}

async function loadTemplates() {
  try {
    const c = await fetch(`shared/levels/campaign.json?v=${VERSION}`).then((r) => r.json());
    const ids = c.acts.flatMap((a) => a.levels);
    $('#lv-template').innerHTML = ids.map((id, i) => `<option value="${id}">${i + 1}. ${id.replace(/^\d+-/, '').replace(/-/g, ' ')}</option>`).join('');
  } catch { $('#lv-template').innerHTML = '<option value="">(could not be loaded)</option>'; }
}
$('#lv-load-tpl').onclick = async () => {
  const id = $('#lv-template').value;
  if (!id) return;
  try {
    const raw = await fetch(`shared/levels/${id}.json?v=${VERSION}`).then((r) => r.json());
    checkpoint();
    level = tidy(raw);
    level.name = raw.name + ' (copy)';
    loaded();
    toast('Level opened. Change it however you like!');
  } catch { toast('Could not open the level.', 'warn'); }
};

// ---------- Kontroll, publicering och filer ----------
function check(show = true) {
  const errs = validateLevel(level);
  const ul = $('#ed-errors');
  ul.className = errs.length ? '' : 'ok';
  ul.innerHTML = errs.length ? errs.map((e) => `<li>${esc(e)}</li>`).join('') : '<li>✓ The level looks playable. Test it yourself before you publish!</li>';
  if (show && errs.length) $('[data-tab=file]').click();
  return errs;
}
$('#ed-check').onclick = () => check();

let sock = null;
async function net(ev, data) {
  if (!sock) sock = connect();
  if (!sock.connected) await new Promise((res, rej) => { sock.once('connect', res); setTimeout(() => rej(new Error('timeout')), 8000); }).catch(() => {});
  if (!sock.connected) return { ok: false, error: 'Cannot reach the game server right now.' };
  if (!sock.data) {
    let cid = null;
    try { cid = JSON.parse(localStorage.getItem('valvet.cid')); } catch {}
    let name = 'Builder';
    try { name = JSON.parse(localStorage.getItem('valvet.name')) || name; } catch {}
    await call(sock, 'hello', { cid: cid || 'ed' + Math.random().toString(36).slice(2), name, progress: 0 });
    sock.data = true;
  }
  return call(sock, ev, data);
}

$('#ed-publish').onclick = async () => {
  if (check().length) return;
  $('#ed-status').textContent = 'Publishing …';
  const r = await net('level:save', { level });
  if (!r.ok) {
    $('#ed-status').textContent = '';
    const ul = $('#ed-errors');
    ul.className = '';
    ul.innerHTML = (r.errors || [r.error || 'Publishing failed.']).map((e) => `<li>${esc(e)}</li>`).join('');
    return;
  }
  $('#ed-status').textContent = 'Done! Share the code with a friend.';
  $('#ed-code').textContent = r.code;
  $('#ed-play').href = `./?level=${r.code}`;
  $('#ed-pub').hidden = false;
};
$('#ed-copy').onclick = async () => {
  const link = new URL(`./?level=${$('#ed-code').textContent}`, location.href).href;
  try { await navigator.clipboard.writeText(link); toast('Link copied.'); } catch { prompt('Copy the link:', link); }
};
$('#ed-load').onclick = async () => {
  const code = $('#ed-load-code').value.trim().toUpperCase();
  if (!code) return;
  const r = await net('level:get', { code });
  if (!r.ok) return toast(r.error || 'No level found.', 'warn');
  checkpoint();
  level = tidy(r.level);
  loaded();
  toast(`Opened “${level.name}”.`);
};
$('#ed-export').onclick = () => {
  const blob = new Blob([JSON.stringify(level, null, 1)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = (level.name || 'level').toLowerCase().replace(/[^a-z0-9]+/g, '-') + '.json';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
};
$('#ed-import').onclick = () => $('#ed-file').click();
$('#ed-file').onchange = async () => {
  const f = $('#ed-file').files[0];
  if (!f) return;
  try {
    const raw = JSON.parse(await f.text());
    checkpoint();
    level = tidy(raw);
    loaded();
    toast('Level opened.');
  } catch { toast('The file is not a valid level.', 'warn'); }
  $('#ed-file').value = '';
};

$('#ed-test').onclick = () => {
  const errs = validateLevel(level);
  if (errs.some((e) => /start point|exit/i.test(e))) { check(); return; }
  save();
  location.href = './?test=1';
};
$('#ed-undo').onclick = () => doUndo(undo, redo);
$('#ed-redo').onclick = () => doUndo(redo, undo);
$('#ed-panel-btn').onclick = () => document.body.classList.toggle('panel-big');
$$('.tabs button').forEach((b) => {
  b.onclick = () => {
    $$('.tabs button').forEach((o) => o.classList.toggle('on', o === b));
    $$('[data-pane]').forEach((p) => { p.hidden = p.dataset.pane !== b.dataset.tab; });
    if (b.dataset.tab === 'file') check(false);
    if (b.dataset.tab === 'tools') requestAnimationFrame(paintIcons);
  };
});
window.addEventListener('keydown', (e) => {
  if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName)) return;
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') { e.preventDefault(); doUndo(e.shiftKey ? redo : undo, e.shiftKey ? undo : redo); }
  else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') { e.preventDefault(); doUndo(redo, undo); }
  else if (e.key === 'Delete' && state.sel && state.sel.type !== 'spawn') { checkpoint(); level.entities.splice(level.entities.indexOf(state.sel), 1); state.sel = null; renderProps(); changed(); }
  else if (e.key === 'Escape') { state.sel = null; state.pickTo = false; renderProps(); }
});

// ---------- Kartan: ritning, målning, zoom och panorering ----------
const cv = $('#ed-cv');
const renderer = new Renderer(cv);
new ResizeObserver(() => renderer.resize()).observe($('#ed-stage'));

function fitTs() { return Math.max(6, Math.min((renderer.vw - 16) / level.width, (renderer.vh - 16) / level.height)); }
function view() {
  const ts = fitTs() * state.zoom;
  if (state.cx === null) { state.cx = level.width / 2; state.cy = level.height / 2; }
  return ts;
}
function cellAt(ev) {
  const r = cv.getBoundingClientRect();
  const [x, y] = renderer.toWorld(ev.clientX - r.left, ev.clientY - r.top);
  return [Math.floor(x), Math.floor(y)];
}
function zoomBy(f, sx, sy) {
  const before = sx !== undefined ? renderer.toWorld(sx, sy) : null;
  state.zoom = Math.max(1, Math.min(6, state.zoom * f));
  if (before) {
    const ts = view();
    state.cx = before[0] - (sx - renderer.vw / 2) / ts;
    state.cy = before[1] - (sy - renderer.vh / 2) / ts;
  }
  if (state.zoom === 1) { state.cx = level.width / 2; state.cy = level.height / 2; }
}
$('#ed-zin').onclick = () => zoomBy(1.4);
$('#ed-zout').onclick = () => zoomBy(1 / 1.4);
$('#ed-zfit').onclick = () => { state.zoom = 1; state.cx = null; };
cv.addEventListener('wheel', (e) => {
  e.preventDefault();
  const r = cv.getBoundingClientRect();
  zoomBy(e.deltaY < 0 ? 1.15 : 1 / 1.15, e.clientX - r.left, e.clientY - r.top);
}, { passive: false });

const pointers = new Map();
let stroke = null, gesture = null;
cv.addEventListener('pointerdown', (e) => {
  cv.setPointerCapture(e.pointerId);
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (pointers.size === 2) {
    // Två fingrar: avbryt målningen och nyp/panorera i stället
    if (stroke?.changed) doUndo(undo, []);
    stroke = null;
    const [a, b] = [...pointers.values()];
    gesture = { d: Math.hypot(a.x - b.x, a.y - b.y), mx: (a.x + b.x) / 2, my: (a.y + b.y) / 2, zoom: state.zoom, cx: state.cx, cy: state.cy };
    return;
  }
  if (pointers.size > 2) return;
  if (state.tool === 'pan' || e.button === 1 || e.button === 2) {
    stroke = { pan: true, x: e.clientX, y: e.clientY, cx: state.cx, cy: state.cy };
    return;
  }
  const [x, y] = cellAt(e);
  stroke = { last: `${x},${y}`, changed: false };
  checkpoint();
  if (apply(x, y, true)) { stroke.changed = true; changed(); }
});
cv.addEventListener('pointermove', (e) => {
  const [hx, hy] = cellAt(e);
  state.hover = [hx, hy];
  if (!pointers.has(e.pointerId)) return;
  pointers.set(e.pointerId, { x: e.clientX, y: e.clientY });
  if (gesture && pointers.size === 2) {
    const [a, b] = [...pointers.values()];
    const d = Math.hypot(a.x - b.x, a.y - b.y);
    state.zoom = Math.max(1, Math.min(6, gesture.zoom * (d / Math.max(20, gesture.d))));
    const ts = view();
    state.cx = gesture.cx - ((a.x + b.x) / 2 - gesture.mx) / ts;
    state.cy = gesture.cy - ((a.y + b.y) / 2 - gesture.my) / ts;
    return;
  }
  if (!stroke) return;
  if (stroke.pan) {
    const ts = view();
    state.cx = stroke.cx - (e.clientX - stroke.x) / ts;
    state.cy = stroke.cy - (e.clientY - stroke.y) / ts;
    return;
  }
  const key = `${hx},${hy}`;
  if (key === stroke.last) return;
  stroke.last = key;
  if (apply(hx, hy, false)) { stroke.changed = true; changed(); }
});
const end = (e) => {
  pointers.delete(e.pointerId);
  if (pointers.size < 2) gesture = null;
  if (pointers.size === 0) {
    if (stroke && !stroke.pan && !stroke.changed) undo.pop();
    stroke = null;
  }
};
cv.addEventListener('pointerup', end);
cv.addEventListener('pointercancel', end);
cv.addEventListener('pointerleave', () => { state.hover = null; });
cv.addEventListener('contextmenu', (e) => e.preventDefault());

function overlay(ctx, r) {
  const ts = r.ts;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 1;
  ctx.beginPath();
  for (let x = 0; x <= level.width; x++) { const [sx, sy] = r.toScreen(x, 0); ctx.moveTo(sx + 0.5, sy); ctx.lineTo(sx + 0.5, sy + level.height * ts); }
  for (let y = 0; y <= level.height; y++) { const [sx, sy] = r.toScreen(0, y); ctx.moveTo(sx, sy + 0.5); ctx.lineTo(sx + level.width * ts, sy + 0.5); }
  ctx.stroke();
  // Kanalnamn bredvid objekt som sänder eller lyssnar
  if (ts >= 18) {
    ctx.font = `600 ${Math.max(9, ts * 0.26)}px system-ui`;
    ctx.textAlign = 'right';
    ctx.textBaseline = 'top';
    for (const e of level.entities) {
      const label = e.out || (e.needs?.length ? e.needs.join(e.mode === 'any' ? '|' : '+') : '');
      if (!label) continue;
      const [sx, sy] = r.toScreen(e.x + 1, e.y);
      ctx.fillStyle = 'rgba(0,0,0,0.65)';
      const w = ctx.measureText(label).width + 6;
      ctx.fillRect(sx - w - 1, sy + 1, w, ts * 0.3 + 2);
      ctx.fillStyle = '#fff';
      ctx.fillText(label, sx - 4, sy + 2);
    }
  }
  const sel = state.sel;
  if (sel) {
    const [sx, sy] = r.toScreen(sel.x, sel.y);
    ctx.strokeStyle = '#ffd36b';
    ctx.lineWidth = 2;
    ctx.strokeRect(sx + 1, sy + 1, ts - 2, ts - 2);
    if (sel.type === 'sentry' && Array.isArray(sel.to)) {
      const [tx, ty] = r.toScreen(sel.to[0], sel.to[1]);
      ctx.setLineDash([4, 4]);
      ctx.strokeRect(tx + 3, ty + 3, ts - 6, ts - 6);
      ctx.setLineDash([]);
    }
  }
  if (state.hover) {
    const [hx, hy] = state.hover;
    if (hx >= 0 && hy >= 0 && hx < level.width && hy < level.height) {
      const [sx, sy] = r.toScreen(hx, hy);
      ctx.strokeStyle = state.pickTo ? '#ff6fa8' : 'rgba(255,255,255,0.55)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(sx + 0.5, sy + 0.5, ts - 1, ts - 1);
    }
  }
  ctx.restore();
}

let last = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - last) / 1000);
  last = now;
  if (sim && renderer.vw > 0) {
    const ts = view();
    sim.time += dt;
    renderer.layout(sim, null, { dt, editor: true, fixedTs: ts, snap: true, cam: [state.cx * ts, state.cy * ts] });
    renderer.draw(sim, { me: -1, dt, editor: true, spawns: level.entities.filter((e) => e.type === 'spawn'), drawEditor: overlay });
  }
  requestAnimationFrame(frame);
}

watchUpdates(); // banan sparas hela tiden, så en omladdning tappar ingenting
buildPalette();
setTool('t:#');
loadTemplates();
fillForms();
rebuild();
requestAnimationFrame(frame);
// För felsökning i konsolen
window.valvetEditor = { get level() { return level; }, get sim() { return sim; }, renderer, state, undo };
