// Valvet – klientens huvudprogram: menyer, rum, berättelse, kontroller och spelloop.
import { Renderer, COLORS } from './render.js';
import { Input } from './input.js';
import { sfx, unlockAudio, isMuted, setMuted, isMusicOn, setMusicOn, setMusicMood, setMusicDucked } from './audio.js';
import { NetSession, LocalSession, WatchSession, connect, call } from './session.js';
import { Sim, ABILITIES, ROLE_NAMES, MAX_LIGHT } from '../shared/sim.js';
import { makeFloor, nextLight, restFloor, isBossFloor } from '../shared/vault.js';
import { VERSION } from './config.js';

const $ = (s) => document.querySelector(s);
const $$ = (s) => [...document.querySelectorAll(s)];
const store = {
  get(k, d) { try { const v = localStorage.getItem('valvet.' + k); return v === null ? d : JSON.parse(v); } catch { return d; } },
  set(k, v) { try { localStorage.setItem('valvet.' + k, JSON.stringify(v)); } catch {} },
};
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const params = new URLSearchParams(location.search);

// Klient-id per flik (sessionStorage), så att två flikar blir två spelare men en omladdning återansluter
let cid = null;
try { cid = sessionStorage.getItem('valvet.cid'); } catch {}
if (!cid) {
  cid = Math.random().toString(36).slice(2) + Date.now().toString(36);
  try { sessionStorage.setItem('valvet.cid', cid); } catch {}
}

const ICONS = {
  lantern: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linejoin="round"><path d="M9 2.5h6M12 2.5v2.5"/><path d="M8 7h8l1 3v6a4 4 0 0 1-4 4h-2a4 4 0 0 1-4-4v-6z"/><circle cx="12" cy="13.5" r="2.4" fill="currentColor"/></svg>',
  freeze: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M12 2v20M3.5 7l17 10M20.5 7l-17 10"/><path d="M9.5 3.5 12 6l2.5-2.5M9.5 20.5 12 18l2.5 2.5"/></svg>',
  link: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><circle cx="6" cy="18" r="2" fill="currentColor"/><path d="M10 14a5.5 5.5 0 0 1 0-7.8M14 18a9.5 9.5 0 0 0 0-13.4M18 21.5a14 14 0 0 0 0-19.8"/></svg>',
  bridge: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"><path d="M2 9h20M2 15h20"/><path d="M5 9v6M9.5 9v6M14.5 9v6M19 9v6"/></svg>',
  magnet: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8"><path d="M5 3v9a7 7 0 0 0 14 0V3h-4v9a3 3 0 0 1-6 0V3z"/><path d="M5 7h4M15 7h4"/></svg>',
};
const FAIL = {
  freeze: 'Nothing to freeze in range. Face your target.',
  link: 'No terminal within six tiles.',
  bridge: 'No pit in front of you. Stand at the edge and face it.',
  magnet: 'No metal crate in the direction you face.',
};
const DEATH = { laser: 'got burned by a laser beam', sentry: 'got caught by a sentry', fall: 'fell into the darkness', shade: 'was swallowed by a Shade', boss: 'was struck down', mist: 'stepped on a stone that was not there', spike: 'was caught by the spikes' };
const WHO = { nova: 'Nova', ask: 'Ask', story: 'Narrator', vault: 'The Vault' };

const app = {
  sock: null, ready: null, room: null, session: null, phase: 'menu',
  campaign: [], acts: [], pings: [], emotes: {}, ref: null, test: false,
  dlg: null, abBtns: [], abList: [], backdrop: null, banner: '', connected: false,
  tv: params.has('tv'), // den här skärmen är TV:n
  pad: false, // den här mobilen är bara handkontroll, spelet syns på TV:n
};
if (app.tv) document.body.classList.add('tv');

window.valvet = app; // för felsökning i konsolen
const canvas = $('#cv');
const renderer = new Renderer(canvas);
// TV-boxar har svag grafik: rita i 1080p utan extra pixeltäthet och utan dyra dekorationer
// Upplösningen anpassas efter hur många bilder per sekund TV:n hinner (se mätningen nedan)
if (app.tv) { renderer.maxDpr = 0.8; renderer.resize(); renderer.setLite(true); renderer.enableLayers(); }
const input = new Input(canvas, $('#joy'));

// ---------- Små hjälpfunktioner för gränssnittet ----------
const SCREENS = ['menu', 'queue', 'lobby', 'solo', 'community', 'help', 'tv'];
function screen(name) {
  for (const s of SCREENS) $('#scr-' + s).hidden = s !== name;
  $('#hud').hidden = !!name;
  if (!name) resetPageZoom();
}
const overlayOpen = () => !$('#scr-pause').hidden || !$('#dlg').hidden || !$('#scr-wait').hidden;

let lastToast = { text: '', t: 0 };
function toast(text, cls = '') {
  if (!text) return;
  if (text === lastToast.text && performance.now() - lastToast.t < 2000) return;
  lastToast = { text, t: performance.now() };
  const el = document.createElement('div');
  el.className = 'toast ' + cls;
  el.textContent = text;
  $('#toasts').appendChild(el);
  setTimeout(() => el.remove(), cls === 'tip' ? 7600 : 3300);
  while ($('#toasts').children.length > 3) $('#toasts').firstChild.remove();
}
function status(sel, text, err) {
  const el = $(sel);
  el.textContent = text || '';
  el.classList.toggle('err', !!err);
}
const myName = () => ($('#in-name').value.trim() || 'Player').slice(0, 16);
const progress = () => store.get('progress', 0);
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ---------- Kampanjens banor ----------
const levelCache = {};
async function fetchLevel(id) {
  if (!levelCache[id]) levelCache[id] = fetch(`shared/levels/${id}.json?v=${VERSION}`).then((r) => r.json());
  return levelCache[id];
}
async function loadCampaign() {
  const c = await fetch(`shared/levels/campaign.json?v=${VERSION}`).then((r) => r.json());
  app.acts = c.acts;
  let i = 0;
  for (const act of c.acts) {
    for (const id of act.levels) {
      const lv = await fetchLevel(id);
      app.campaign.push({ index: i++, id, name: lv.name, act: act.name });
    }
  }
}

// Kampanjen har fått nya salar mellan de gamla. Den som redan spelat behåller allt som var upplåst,
// och de nya salarna märks NEW.
function migrateProgress() {
  const v = store.get('campaignV', 1);
  if (v >= 3) return;
  const had = store.get('progress', 0);
  if (had > 0 && v < 2) {
    const old = app.campaign.filter((l) => /^\d/.test(l.id));
    const at = had < old.length ? old[had].index : app.campaign.length;
    store.set('fresh', app.campaign.filter((l) => l.index < at && !/^\d/.test(l.id)).map((l) => l.id));
    store.set('progress', at);
  }
  // Tolv salar byttes ut mot helt nya pussel: de man redan låst upp märks som nya
  const replaced = /^(06|08|12|13|17|18|19|20|23|24|25|26)-/;
  store.set('fresh', [...new Set([...store.get('fresh', []), ...app.campaign.filter((l) => l.index < progress() && replaced.test(l.id)).map((l) => l.id)])]);
  store.set('campaignV', 3);
}
function cleared(index) {
  store.set('progress', Math.max(progress(), index + 1));
  store.set('fresh', store.get('fresh', []).filter((id) => id !== app.campaign[index]?.id));
}

// ---------- Det oändliga Valvet ----------
const vaultOpen = () => progress() > (app.campaign.find((l) => l.id === 'the-warden')?.index ?? 0);
const vaultBest = () => store.get('vaultBest', 0); // högsta klarade våningen
function vaultCleared(floor) { if (floor > vaultBest()) { store.set('vaultBest', floor); return true; } return false; }
const newRun = (floor) => ({ type: 'vault', floor, seed: Math.floor(Math.random() * 1e9), light: nextLight(5, 0) });
const lightText = (n) => '✦'.repeat(Math.max(0, n)) + '✧'.repeat(Math.max(0, MAX_LIGHT - n));
function vaultButtons(container, { selected, onVault, disabled }) {
  const h = document.createElement('div');
  h.className = 'act';
  h.textContent = 'The Endless Vault';
  container.appendChild(h);
  const add = (floor, label, sub) => {
    const b = document.createElement('button');
    b.className = 'vault' + (selected === floor ? ' sel' : '');
    b.innerHTML = `<span class="n">${vaultOpen() ? '∞' : '🔒'}</span><span>${label}<small>${sub}</small></span>`;
    b.disabled = !vaultOpen() || disabled;
    b.onclick = () => onVault(floor);
    container.appendChild(b);
  };
  const best = vaultBest(), rest = restFloor(best + 1);
  add(1, 'Go down from floor 1', !vaultOpen() ? 'Opens when you have beaten The Warden' : best ? `Best so far: floor ${best}` : 'New halls every time, a boss every fifth floor');
  if (rest > 1) add(rest, `Continue from floor ${rest}`, 'Where you beat your last boss');
}

function levelButtons(container, { selected, onPick, disabled, onVault, vault }) {
  container.innerHTML = '';
  vaultButtons(container, { selected: vault, onVault, disabled });
  const fresh = store.get('fresh', []);
  let act = null;
  const done = progress();
  for (const l of app.campaign) {
    if (l.act !== act) {
      act = l.act;
      const h = document.createElement('div');
      h.className = 'act';
      h.textContent = act;
      container.appendChild(h);
    }
    const b = document.createElement('button');
    const locked = l.index > done;
    b.className = (l.index < done ? 'done ' : '') + (selected === l.index ? 'sel' : '');
    b.innerHTML = `<span class="n">${locked ? '🔒' : l.index + 1}</span><span>${esc(l.name)}</span>${fresh.includes(l.id) ? '<i class="new">NEW</i>' : ''}`;
    b.disabled = locked || disabled;
    b.onclick = () => onPick(l.index);
    container.appendChild(b);
  }
}

// ---------- Nätverk ----------
function ensureNet() {
  if (app.ready) return app.ready;
  app.sock = connect();
  const sock = app.sock;
  app.ready = new Promise((resolve) => {
    sock.on('connect', async () => {
      app.connected = true;
      const r = await call(sock, 'hello', { cid, name: myName(), progress: progress() });
      if (r.ok) resolve();
      updateWait();
    });
  });
  sock.on('connect_error', () => {
    if (!app.session) status('#m-status', 'Cannot reach the game server right now. Retrying …', true);
  });
  sock.on('disconnect', () => { app.connected = false; updateWait(); });
  sock.on('room', (info) => {
    if (app.queued) { app.queued = false; showQueueCount(); } // matchad: står inte längre i kön
    app.room = info;
    if (app.tv) { if (info.phase === 'lobby' && !app.session) screen('tv'); updateTv(); updateWait(); return; }
    if (app.session?.local) return;
    if (info.phase === 'lobby' && !app.session) showLobby();
    updateLobby();
    updateWait();
    updateHud(true);
  });
  sock.on('level', (d) => startNet(d));
  sock.on('tv:closed', () => { if (app.tv) { endSession(); tvRoom(true); } });
  sock.on('connect', () => { if (app.tv && app.tvJoined) tvRoom(false); }); // återanslut TV:n efter ett avbrott
  // Hur många som väntar på snabbmatchning (jag själv räknas inte när jag står i kön)
  sock.on('queue:count', (n) => { app.queueCount = n | 0; showQueueCount(); });
  sock.on('snap', (s) => { if (app.session && !app.session.local) handleEvents(app.session.applySnap(s)); });
  sock.on('play', () => { app.phase = 'play'; closeDialog(); });
  sock.on('outro', (d) => {
    app.phase = 'outro';
    if (d.ref?.type === 'campaign' && !app.tv) cleared(d.ref.index);
    if (d.ref?.type === 'vault' && !app.tv && !d.stats.failed) d.stats.record = vaultCleared(d.ref.floor);
    setTimeout(() => showStory(d.lines, 'outro', { stats: d.stats, hasNext: d.hasNext }), 700);
  });
  sock.on('ready', (r) => updateDialogWait(r));
  sock.on('votes', (v) => {
    if (app.tv) return;
    const other = app.room ? 1 - app.room.you : 1;
    if (v[other] && !v[app.room?.you]) setBanner(`${partnerName()} wants to restart the level. Choose Restart in the menu to agree.`);
    else if (v[app.room?.you] && !v[other]) setBanner(`You want to restart. Waiting for ${partnerName()} …`);
    else setBanner('');
  });
  sock.on('lobby', () => { endSession(); showLobby(); });
  sock.on('end', (d) => { if (d.campaign) toast('You have cleared the whole campaign! More halls are on the way.'); });
  sock.on('ping', (d) => addPing(d));
  sock.on('emote', (d) => addEmote(d.p, d.k));
  sock.on('toast', (d) => toast(d.text));
  return app.ready;
}

const partnerName = () => {
  const r = app.room;
  return (r && r.players[1 - r.you]?.name) || 'your partner';
};

async function net(ev, data) {
  status('#m-status', 'Connecting …');
  await ensureNet();
  status('#m-status', '');
  return call(app.sock, ev, data);
}

function startNet(d) {
  const me = app.room ? app.room.you : 0;
  app.session = app.tv ? new WatchSession(d.level, d.snap, app.sock) : new NetSession(app.sock, d.level, me, d.snap);
  app.ref = d.ref;
  app.phase = d.phase;
  app.test = false;
  setupLevelUI();
  screen(null);
  renderer.cam.init = false;
  if (d.phase === 'intro') showStory(d.lines, 'intro', { ready: d.ready });
  else if (d.phase === 'outro') showStory(d.lines, 'outro', { stats: d.stats, hasNext: d.hasNext, ready: d.ready });
  else closeDialog();
}

function endSession() {
  app.session = null;
  setMusicMood('menu');
  app.phase = 'menu';
  closeDialog();
  $('#scr-pause').hidden = true;
  $('#scr-wait').hidden = true;
  input.enabled = false;
  setBanner('');
  if (app.pad) { app.pad = false; document.body.classList.remove('pad'); $('#pad').hidden = true; setMusicDucked(false); }
}

// ---------- Lokalt spel (övning och test från editorn) ----------
async function startLocal(level, ref, test = false) {
  endSession();
  app.session = new LocalSession(level, { me: soloRole(), bot: true });
  app.ref = ref;
  app.test = test;
  app.phase = 'intro';
  app.room = null;
  setupLevelUI();
  screen(null);
  renderer.cam.init = false;
  const lines = app.session.sim.level.intro;
  if (lines.length && !test) showStory(lines, 'intro', {});
  else { app.phase = 'play'; closeDialog(); }
}

async function nextLocal() {
  const ref = app.ref;
  if (ref?.type === 'vault' && app.session) {
    const sim = app.session.sim;
    startVault(sim.failed ? newRun(restFloor(ref.floor)) : { ...ref, floor: ref.floor + 1, light: nextLight(ref.floor, sim.light) });
  } else if (ref?.type === 'campaign' && app.campaign[ref.index + 1]) {
    const l = app.campaign[ref.index + 1];
    startLocal(await fetchLevel(l.id), { type: 'campaign', index: l.index });
  } else if (app.test) location.href = 'editor.html';
  else { endSession(); screen('menu'); }
}

const startVault = (ref) => startLocal(makeFloor(ref.seed, ref.floor, ref.light), ref);

// ---------- Banans gränssnitt ----------
function setupLevelUI() {
  const s = app.session;
  setMusicMood(s.sim.level.dark ? 'dark' : 'play', [...(s.sim.level.name || '')].reduce((a, c) => a + c.charCodeAt(0), 0));
  $('#hud-level').textContent = s.sim.level.name;
  if (s.watch) { app.pings = []; app.emotes = {}; app.abBtns = []; app.abList = []; $('#botbar').hidden = true; updateHud(true); return; }
  $('#btn-switch').hidden = !(s.local && app.test);
  $('#botbar').hidden = !s.bot;
  document.body.classList.toggle('bot', !!s.bot);
  $('#btn-ping small').textContent = s.bot ? 'Come here' : 'Ping';
  if (s.bot) buildBotBar();
  $('#ps-editor').hidden = !app.test;
  $('#ps-leave').hidden = s.local;
  $('#emotes').hidden = true;
  app.pings = [];
  app.emotes = {};
  buildAbilities();
  updateHud(true);
}

function buildAbilities() {
  const s = app.session;
  const p = s.player;
  const el = $('#abilities');
  el.innerHTML = '';
  app.abBtns = [];
  app.abList = [];
  for (const a of s.sim.level.abilities[p.role]) {
    const info = ABILITIES[a];
    if (info.passive) {
      const tag = document.createElement('div');
      tag.className = 'passive';
      tag.textContent = info.name + ': walk into blocks';
      el.appendChild(tag);
      continue;
    }
    const b = document.createElement('button');
    b.className = 'act ' + p.role;
    b.style.color = p.role === 'nova' ? COLORS.nova : COLORS.ask;
    b.innerHTML = `${ICONS[a] || ''}<small>${info.name}</small><div class="cd"></div><div class="cdn"></div>`;
    b.title = info.desc;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); useAbility(a); });
    el.appendChild(b);
    app.abBtns.push({ a, b, cd: b.querySelector('.cd'), cdn: b.querySelector('.cdn') });
    app.abList.push(a);
  }
}

function useAbility(a) {
  unlockAudio();
  if (app.phase !== 'play' || !app.session) return;
  app.session.action(a);
  navigator.vibrate?.(10);
}

let hudT = 0;
function updateHud(force) {
  const s = app.session;
  if (!s) return;
  const sim = s.sim, p = s.player;
  if (s.watch) {
    if (!force && (hudT += 1) % 10) return;
    const pl = app.room?.players || [];
    $('#hud-sub').textContent = `Nova: ${pl[0]?.name || '–'} · Ask: ${pl[1]?.name || '–'} · Room ${app.room?.code || ''}`;
    shardChip(sim);
    return;
  }
  for (const ab of app.abBtns) {
    const info = ABILITIES[ab.a];
    const left = Math.max(0, (p.cd[ab.a] || 0) - sim.time);
    const frac = info.cooldown ? left / info.cooldown : 0;
    ab.cd.style.background = frac > 0 ? `conic-gradient(rgba(0,0,0,0.62) ${frac * 360}deg, transparent 0)` : '';
    ab.cdn.textContent = left > 0.05 ? Math.ceil(left) : '';
    ab.b.classList.toggle('on', ab.a === 'lantern' && p.lantern);
    ab.b.classList.toggle('has-target', !!app.targets?.[ab.a]);
  }
  if (!force && (hudT += 1) % 10) return;
  const role = ROLE_NAMES[p.role];
  let sub;
  if (s.bot) sub = `You are ${role} · ${ROLE_NAMES[sim.players[s.bot.i].role]} is a bot` + (app.test ? ' · swap with ⇄' : '');
  else if (s.local) sub = `You control ${role} · swap with ⇄`;
  else sub = `You are ${role} · ${partnerName()} is ${ROLE_NAMES[s.sim.players[1 - s.me].role]}`;
  $('#hud-sub').textContent = sub;
  shardChip(sim);
}
// I det oändliga Valvet visas ljusen som är kvar, annars hittade minnesfragment
function shardChip(sim) {
  const el = $('#hud-shards'), light = sim.level.light > 0;
  el.hidden = !light && !sim.totalShards;
  el.textContent = light ? (innerWidth < 480 ? `✦ ${sim.light}` : lightText(sim.light)) : `◆ ${sim.shards}/${sim.totalShards}`;
  el.title = light ? 'Light: every fall costs one' : 'Memory shards';
  el.classList.toggle('light', light);
  el.classList.toggle('low', light && sim.light <= 2);
}

function setBanner(text) {
  app.banner = text;
  $('#banner').hidden = !text;
  $('#banner').textContent = text;
}

// ---------- Händelser från simuleringen ----------
function handleEvents(evs) {
  const s = app.session;
  if (!s) return;
  const me = s.me;
  const name = (i) => (s.watch ? app.room?.players[i]?.name || ROLE_NAMES[s.sim.players[i].role]
    : i === me ? 'You' : s.local ? ROLE_NAMES[s.sim.players[i].role] : partnerName());
  for (const e of evs) {
    switch (e.t) {
      case 'die':
        renderer.addFx('burst', e.x, e.y, e.p === 0 ? COLORS.nova : COLORS.ask);
        sfx('die');
        toast(`${name(e.p)} ${DEATH[e.why] || 'fell'}.`, 'warn');
        if (e.p === me) navigator.vibrate?.(120);
        break;
      case 'respawn':
        s.sim.players[e.p].safe = s.sim.time + 2.5; // servern skyddar en stund, det syns som ett blinkande
        sfx('respawn');
        break;
      case 'fill': renderer.addFx('dust', e.x + 0.5, e.y + 0.5); sfx('fill'); break;
      case 'push': sfx('push'); break;
      case 'heavy': if (e.p === me) toast('Too heavy! Ask can push blocks.'); break;
      case 'linkOnly':
        if (e.p === me) toast(s.sim.has(s.player, 'link') ? 'Use Link to wake the terminal.' : 'The terminal can only be woken by Nova\'s Link.');
        break;
      case 'fail': if (e.p === me) { toast(FAIL[e.a]); sfx('fail'); } break;
      case 'chime': renderer.addFx('ring', e.x, e.y, '#fff3cf'); sfx('chime' + (e.n || 0)); break;
      case 'wrong': renderer.addFx('dust', e.x, e.y); sfx('wrong'); toast('Wrong stone. The melody starts over.'); break;
      case 'solved': renderer.addFx('burst', e.x, e.y, '#ffd36b'); sfx('solved'); break;
      case 'dial': case 'lamp': case 'bell': case 'gate': renderer.addFx('ring', e.x, e.y, '#ffe2a0'); sfx(e.t); break;
      case 'bellBlocked': if (e.p === me) { toast('Someone is standing where the statue or the block belongs.'); sfx('fail'); } break;
      case 'crack': renderer.addFx('dust', e.x, e.y); sfx('crack'); break;
      case 'mend': sfx('mend'); toast('The floor mends itself. Cross every stone, but only once.'); break;
      case 'golem': case 'veils': sfx(e.t); break;
      case 'thud': renderer.addFx('dust', e.x, e.y); sfx('thud'); break;
      case 'portal': renderer.addFx('ring', e.x, e.y, '#9fd0ff'); renderer.addFx('ring', e.x2, e.y2, '#9fd0ff'); sfx('portal'); break;
      case 'freeze': renderer.addFx('ring', e.x, e.y, COLORS.ice); sfx('freeze'); break;
      case 'link': renderer.addFx('ring', e.x, e.y, '#3dfc9a'); sfx('link'); break;
      case 'bridge': renderer.addFx('ring', e.x, e.y, COLORS.bridge); sfx('bridge'); break;
      case 'magnet': renderer.addFx('ring', e.x, e.y, '#ff6fa8'); sfx('magnet'); break;
      case 'shard': renderer.addFx('burst', e.x, e.y, '#d6b8ff'); sfx('shard'); toast('You found a memory shard!'); updateHud(true); break;
      case 'checkpoint': renderer.addFx('ring', e.x, e.y, COLORS.nova); sfx('checkpoint'); break;
      case 'charged': renderer.addFx('ring', e.x, e.y, '#ff9fb0'); sfx('charged'); break;
      case 'complete':
        sfx('complete');
        if (s.local) {
          app.phase = 'outro';
          const vault = app.ref?.type === 'vault';
          if (app.ref?.type === 'campaign') cleared(app.ref.index);
          const sim = s.sim;
          const stats = { time: Math.round(sim.time), deaths: sim.deaths, shards: sim.shards, total: sim.totalShards };
          if (vault) Object.assign(stats, { floor: app.ref.floor, light: sim.light, record: vaultCleared(app.ref.floor), boss: isBossFloor(app.ref.floor) });
          const hasNext = vault || !app.test && app.ref?.type === 'campaign' && !!app.campaign[app.ref.index + 1];
          setTimeout(() => showStory(app.test ? [] : sim.level.outro, 'outro', { stats, hasNext }), 700);
        }
        break;
      case 'lost':
        sfx('lost');
        if (s.local) {
          app.phase = 'outro';
          const sim = s.sim;
          setTimeout(() => showStory([], 'outro', { hasNext: true, stats: { time: Math.round(sim.time), deaths: sim.deaths, floor: app.ref?.floor || 1, light: 0, failed: true } }), 700);
        }
        break;
      case 'crystal': renderer.addFx('ring', e.x, e.y, '#fff3cf'); sfx('crystal'); break;
      case 'cut': renderer.addFx('burst', e.x, e.y, '#a98bff'); sfx('cut'); break;
      case 'bossWake': {
        const b = s.sim.ents.find((x) => x.type === 'boss');
        sfx('bossWake');
        toast(b?.name || 'The Warden', 'boss');
        break;
      }
      case 'sever':
        renderer.addFx('burst', e.x, e.y, '#ffd36b'); renderer.addFx('ring', e.x, e.y, '#ffd36b');
        sfx('sever'); navigator.vibrate?.([40, 40, 80]);
        break;
      case 'bossDead':
        for (const [dx, dy] of [[0, 0], [-0.7, 0.3], [0.7, -0.3], [0, -0.8]]) renderer.addFx('burst', e.x + dx, e.y + dy, '#ffe9b0');
        renderer.addFx('ring', e.x, e.y, '#ffd36b');
        sfx('bossDead'); navigator.vibrate?.(250);
        toast('The way is open.', 'boss');
        break;
      default:
        if (['crystalOff', 'wake', 'bossAim', 'lantern', 'lever', 'mirror', 'plateOn', 'plateOff', 'doorOpen', 'doorClose', 'bridgeEnd'].includes(e.t)) sfx(e.t);
    }
  }
}

// Första gången man möter något nytt förklaras det med en mening, en enda gång
const TIPS = {
  thread: 'The light between you is the Thread. It is always a straight line, and walls, closed doors and lasers break it.',
  crystal: 'Crystals light up when the Thread touches them.',
  gold: 'A gold frame means it stays that way. Without gold it goes back after a while.',
  shade: 'A Shade hunts the nearest of you. The Thread cuts right through it.',
  boss: 'Stand on opposite sides and keep the Thread through it until the ring is full.',
  shell: 'The Thread slides off the shell. Light the crystal with the same colour to break it.',
  ice: 'A block slides on ice until something stops it. You can be that something. The bell puts it back.',
  golem: 'The statue with your colour walks on mosaic when you do, but the opposite way. The bell puts it back.',
  chime: 'Singing stones answer only to their own colour, amber for Nova and teal for Ask. The dots on the wall show the order.',
  dial: 'Turn the dials to the signs on the wall. The dots show which sign belongs to which dial.',
  lamp: 'A lamp also switches the lamps beside it. Light them all. Each of you can only touch your own colour.',
  veil: 'Only Nova passes an amber veil, and only Ask passes a teal one. The levers swap the colours.',
  crack: 'Cracked stones hold for one step only. Cross every one of them in a single walk.',
  mist: 'Some stones in the mist are not there. Someone has to stand on the plate so that you can see them.',
  portal: 'Two rings with the same letter belong together.',
  spike: 'The spikes keep time. Their tips show just before they rise.',
  light: 'Every fall costs one light ✦. Memory shards give one back, and a beaten boss fills them all.',
};
let tipT = 0;
function showTips(s) {
  const now = performance.now();
  if (now < tipT || app.test) return;
  tipT = now + 500;
  const seen = store.get('tips', []), p = s.player, sim = s.sim;
  const near = (e) => { const [x, y] = sim.entPos(e); return Math.hypot(x - p.x, y - p.y) < 6; };
  const has = (fn) => sim.ents.some((e) => fn(e) && near(e));
  const test = {
    thread: () => sim.time > 1.5 && !!sim.threadLine(),
    crystal: () => has((e) => e.type === 'crystal'),
    shade: () => has((e) => e.type === 'shade' && sim.present(e)),
    boss: () => has((e) => e.type === 'boss' && e.mode !== 'sleep' && e.mode !== 'dead'),
    shell: () => has((e) => e.type === 'boss' && e.shut && e.mode !== 'sleep' && e.mode !== 'dead'),
    gold: () => has((e) => e.latch && (e.type === 'crystal' || e.type === 'door')),
    ice: () => has((e) => e.type === 'block' && sim.level.tiles.some((r) => r.includes('~'))),
    golem: () => has((e) => e.type === 'golem' && e.role === p.role),
    light: () => !!sim.level.light,
  };
  for (const k of ['chime', 'dial', 'lamp', 'veil', 'crack', 'mist', 'portal', 'spike']) test[k] = () => has((e) => e.type === k);
  for (const k of Object.keys(test)) {
    if (seen.includes(k) || !test[k]()) continue;
    store.set('tips', [...seen, k]);
    toast(TIPS[k], 'tip');
    tipT = now + 7500;
    return;
  }
}

function addPing(d) {
  app.pings.push({ ...d, t0: renderer.t });
  app.pings = app.pings.slice(-6);
  sfx('ping');
}
function addEmote(p, k) { app.emotes[p] = { k, until: renderer.t + 2.6 }; sfx('ui'); }

function sendPing(x, y, k) {
  const s = app.session;
  if (!s) return;
  if (s.local) {
    addPing({ p: s.me, x, y, k });
    if (s.bot && app.phase === 'play') { if (k === 'here') s.bot.follow(); else s.bot.pingAt(x, y + (k === 'look' ? 0 : 0.2)); }
  }
  else app.sock.emit('ping', { x, y, k });
}

// ---------- Berättelse och resultat ----------
function showStory(lines, kind, opts = {}) {
  if (kind === 'outro') setMusicMood('win');
  app.dlg = { lines: lines || [], i: 0, kind, ...opts };
  $('#dlg').hidden = false;
  renderDialog();
}

function renderDialog() {
  const d = app.dlg;
  const atEnd = d.i >= d.lines.length - 1;
  const line = d.lines[d.i];
  const showStats = d.kind === 'outro' && atEnd && d.stats;
  const box = $('#dlg .dlg-box');
  box.className = 'dlg-box ' + (line?.who || '');
  const tx = $('#dlg-text');
  tx.style.animation = 'none'; void tx.offsetWidth; tx.style.animation = '';
  if (line) {
    $('#dlg-avatar').className = 'avatar ' + (line.who || 'story');
    $('#dlg-who').textContent = WHO[line.who] || 'Narrator';
    $('#dlg-text').textContent = line.text;
    $('#dlg-text').className = line.who === 'vault' ? 'vault' : '';
  } else {
    $('#dlg-avatar').className = 'avatar vault';
    const st = d.stats || {}, v = d.kind !== 'hint' && st.floor;
    $('#dlg-who').textContent = d.kind === 'hint' ? 'Hint' : v ? (st.failed ? 'The light went out' : `Floor ${st.floor} cleared`) : 'Level complete';
    $('#dlg-text').textContent = d.kind === 'hint' ? d.text
      : !v ? 'Well done, you made it through the hall together!'
      : st.failed ? (restFloor(st.floor) === st.floor ? `Floor ${st.floor} was too dark. The Vault rearranges its halls, and you try again.` : `You made it to floor ${st.floor}. You wake up on floor ${restFloor(st.floor)}, and the halls have changed.`)
      : st.boss ? 'It let go. All your lights are burning again.'
      : st.record ? 'Deeper than you have ever been.' : 'The stairs go on downwards.';
    $('#dlg-text').className = '';
  }
  $('#dlg-step').textContent = d.lines.length > 1 ? `${d.i + 1} / ${d.lines.length}` : '';
  $('#dlg-stats').hidden = !showStats;
  if (showStats) {
    const st = d.stats;
    $('#dlg-stats').innerHTML = `<div><b>${fmtTime(st.time)}</b><small>Time</small></div><div><b>${st.deaths}</b><small>Falls</small></div>` +
      (st.floor ? `<div><b class="light">${lightText(st.boss ? MAX_LIGHT : st.light)}</b><small>Light</small></div>` : '') +
      (st.total && !st.floor ? `<div><b>${st.shards}/${st.total}</b><small>Shards</small></div>` : '');
  }
  const btn = $('#dlg-next');
  btn.disabled = false;
  if (!atEnd) btn.textContent = 'Continue';
  else if (d.kind === 'intro') btn.textContent = 'We are ready!';
  else if (d.kind === 'hint') btn.textContent = 'Close';
  else if (d.stats?.floor) btn.textContent = d.stats.failed ? 'Try again' : 'Next floor';
  else btn.textContent = d.hasNext ? 'Next hall' : app.test ? 'To the editor' : 'Done';
  status('#dlg-wait', '');
  if (atEnd && d.waiting) waitingText();
  if (app.tv) {
    clearTimeout(app.dlgTimer);
    if (!atEnd) app.dlgTimer = setTimeout(() => { if (app.dlg === d) { d.i++; renderDialog(); } }, 6500);
    else if (app.lastReady) updateDialogWait(app.lastReady);
  }
}

function waitingText() {
  status('#dlg-wait', `Waiting for ${partnerName()} …`);
  $('#dlg-next').disabled = true;
}

function updateDialogWait(ready) {
  app.lastReady = ready;
  if (!app.dlg || !app.room) return;
  if (app.tv) {
    const who = [0, 1].filter((i) => ready[i]).map((i) => app.room.players[i]?.name || ROLE_NAMES[i ? 'ask' : 'nova']);
    status('#dlg-wait', who.length ? `${who.join(' and ')} ${who.length > 1 ? 'are' : 'is'} ready.` : 'Press the button on your phones when you are ready.');
    return;
  }
  const me = app.room.you;
  if (ready[me]) { app.dlg.waiting = true; waitingText(); }
  else if (ready[1 - me]) status('#dlg-wait', `${partnerName()} is ready.`);
}

$('#dlg-next').onclick = () => {
  if (app.tv) return;
  unlockAudio();
  sfx('ui');
  const d = app.dlg;
  if (!d) return;
  if (d.i < d.lines.length - 1) { d.i++; renderDialog(); return; }
  if (d.kind === 'hint') { closeDialog(); return; }
  if (app.session?.local) {
    if (d.kind === 'intro') { app.phase = 'play'; closeDialog(); }
    else nextLocal();
    return;
  }
  if (!d.hasNext && d.kind === 'outro') toast('Back to the room.');
  app.sock.emit('ready');
  d.waiting = true;
  waitingText();
};
$('#dlg').addEventListener('click', (e) => { if (e.target.id === 'dlg') $('#dlg-next').click(); });

function closeDialog() {
  clearTimeout(app.dlgTimer);
  app.lastReady = null;
  $('#dlg').hidden = true;
  if (app.dlg?.kind !== 'hint') app.dlg = null;
  else app.dlg = null;
}

// ---------- Rummet ----------
function showLobby() {
  if (app.session) return;
  if (app.tv) { screen('tv'); updateTv(); return; }
  screen('lobby');
  loadCast();
  updateLobby();
}

function updateLobby() {
  const r = app.room;
  if (!r || $('#scr-lobby').hidden) return;
  $('#lb-code').textContent = r.code;
  r.players.forEach((p, i) => {
    const el = $('#lb-p' + i);
    el.textContent = p ? (i === r.you ? `${p.name} (you)` : p.name) + (p.connected ? '' : ' · disconnected') : 'waiting …';
    el.className = p ? (i === r.you ? 'me' : p.connected ? '' : 'off') : '';
  });
  const sel = r.ref.type === 'campaign' ? r.ref.index : -1;
  levelButtons($('#lb-levels'), {
    selected: sel,
    vault: r.ref.type === 'vault' ? r.ref.floor : -1,
    disabled: !r.host,
    onVault: async (floor) => {
      const res = await call(app.sock, 'room:select', { ref: { type: 'vault', floor } });
      if (!res.ok) status('#lb-status', res.error || 'Could not select the level.', true);
    },
    onPick: async (index) => {
      const res = await call(app.sock, 'room:select', { ref: { type: 'campaign', index } });
      if (!res.ok) status('#lb-status', res.error || 'Could not select the level.', true);
    },
  });
  $('#lb-custom').disabled = $('#lb-custom-btn').disabled = !r.host;
  const both = r.players.every((p) => p && p.connected);
  $('#lb-start').disabled = !r.host || !both;
  $('#lb-swap').disabled = !both && !r.players[1 - r.you] ? false : false;
  let st;
  if (!both) st = 'Send the room code or the link to your partner.';
  else if (r.host) st = `Selected level: ${r.ref.type === 'custom' ? 'custom level ' + r.ref.code + ' – ' : ''}${r.refName || ''}`;
  else st = `Waiting for ${r.players[1 - r.you]?.name || 'the host'} to start. Selected level: ${r.refName || ''}`;
  status('#lb-status', st);
  updateTvBox();
}

function roomLink(code) { return `${location.origin}${location.pathname}?room=${code}`; }

$('#lb-copy').onclick = async () => {
  const link = roomLink(app.room.code);
  try { await navigator.clipboard.writeText(link); toast('Link copied.'); } catch { prompt('Copy the link:', link); }
};
$('#lb-share').onclick = async () => {
  const link = roomLink(app.room.code);
  if (navigator.share) { try { await navigator.share({ title: 'Valvet', text: `Play Valvet with me! Room code: ${app.room.code}`, url: link }); } catch {} }
  else $('#lb-copy').click();
};
$('#lb-swap').onclick = () => app.sock.emit('room:swap');
$('#lb-start').onclick = async () => {
  unlockAudio();
  const r = await call(app.sock, 'room:start');
  if (!r.ok) status('#lb-status', r.error || 'Could not start.', true);
};
$('#lb-custom-btn').onclick = async () => {
  const code = $('#lb-custom').value.trim().toUpperCase();
  if (!code) return;
  const r = await call(app.sock, 'room:select', { ref: { type: 'custom', code } });
  if (!r.ok) status('#lb-status', r.error || 'No level found with that code.', true);
};
$('#lb-leave').onclick = async () => {
  await call(app.sock, 'room:leave');
  app.room = null;
  endSession();
  screen('menu');
  history.replaceState(null, '', location.pathname);
};

// ---------- Huvudmenyn ----------
$('#in-name').value = store.get('name', '');
$('#in-name').addEventListener('change', () => {
  store.set('name', myName());
  if (app.sock?.connected) app.sock.emit('name', { name: myName() });
});

async function createRoom(ref) {
  unlockAudio();
  store.set('name', myName());
  const r = await net('room:create', { ref });
  if (!r.ok) return status('#m-status', r.error || 'Could not create a room.', true);
  history.replaceState(null, '', '?room=' + r.code);
  showLobby();
}
async function joinRoom(code) {
  unlockAudio();
  store.set('name', myName());
  code = code.trim().toUpperCase();
  if (code.length !== 4) return status('#m-status', 'The room code has four characters.', true);
  const r = await net('room:join', { code });
  if (!r.ok) { screen('menu'); return status('#m-status', r.error, true); }
  history.replaceState(null, '', '?room=' + code);
  if (!app.session) showLobby();
}

$('#m-create').onclick = () => createRoom();
$('#m-join').onclick = () => joinRoom($('#in-code').value);
$('#in-code').addEventListener('keydown', (e) => { if (e.key === 'Enter') joinRoom($('#in-code').value); });
$('#m-quick').onclick = async () => {
  unlockAudio();
  store.set('name', myName());
  screen('queue');
  app.queued = true;
  const r = await net('queue:join');
  if (!r.ok || !r.waiting) { app.queued = false; showQueueCount(); }
  if (!r.ok) { screen('menu'); status('#m-status', r.error, true); }
};
function showQueueCount() {
  const n = Math.max(0, (app.queueCount || 0) - (app.queued ? 1 : 0));
  const el = $('#m-qcount');
  el.hidden = !n;
  el.textContent = n === 1 ? '1 player waiting' : `${n} players waiting`;
  $('#m-quick').classList.toggle('has-queue', n > 0);
}
$('#q-cancel').onclick = async () => { await call(app.sock, 'queue:leave'); app.queued = false; showQueueCount(); screen('menu'); };
function soloRole() { return store.get('soloRole') === 'ask' ? 1 : 0; }
function showSoloRole() {
  $('#solo-nova').classList.toggle('sel', soloRole() === 0);
  $('#solo-ask').classList.toggle('sel', soloRole() === 1);
}
$('#solo-nova').onclick = () => { store.set('soloRole', 'nova'); showSoloRole(); };
$('#solo-ask').onclick = () => { store.set('soloRole', 'ask'); showSoloRole(); };
$('#m-solo').onclick = () => {
  screen('solo');
  showSoloRole();
  levelButtons($('#solo-levels'), {
    onVault: (floor) => { unlockAudio(); startVault(newRun(floor)); },
    onPick: async (index) => { unlockAudio(); startLocal(await fetchLevel(app.campaign[index].id), { type: 'campaign', index }); },
  });
};
$('#m-help').onclick = () => screen('help');
$('#m-community').onclick = async () => {
  screen('community');
  $('#cm-list').innerHTML = '<p>Loading levels …</p>';
  const r = await net('level:list');
  const list = r.ok ? r.levels : [];
  $('#cm-list').innerHTML = list.length ? '' : '<p>No levels yet. Build the first one in the level editor!</p>';
  for (const l of list) {
    const d = document.createElement('div');
    d.className = 'item';
    d.innerHTML = `<b>${esc(l.name)}</b><small>${esc(l.author || 'unknown')} · ${l.w}×${l.h} · code ${l.code}</small><div class="row"><button data-a="room">Create room</button><button data-a="solo">Practice</button></div>`;
    d.querySelector('[data-a=room]').onclick = () => createRoom({ type: 'custom', code: l.code });
    d.querySelector('[data-a=solo]').onclick = () => practiceCustom(l.code);
    $('#cm-list').appendChild(d);
  }
};
$('#cm-open').onclick = () => {
  const code = $('#cm-code').value.trim().toUpperCase();
  if (code) createRoom({ type: 'custom', code });
};
async function practiceCustom(code) {
  const r = await net('level:get', { code });
  if (!r.ok) return toast(r.error, 'warn');
  startLocal(r.level, { type: 'custom', code });
}
$$('.back').forEach((b) => { b.onclick = () => screen('menu'); });

// ---------- Spelvyns knappar ----------
$('#btn-use').addEventListener('pointerdown', (e) => { e.preventDefault(); useAbility('interact'); });
$('#btn-ping').addEventListener('pointerdown', (e) => {
  e.preventDefault();
  const p = app.session?.player;
  if (p) sendPing(p.x, p.y - 0.2, 'here');
});
$('#btn-switch').addEventListener('pointerdown', (e) => { e.preventDefault(); switchLocal(); });
$('#btn-zoom').onclick = () => { renderer.zoomAll = !renderer.zoomAll; };
$('#btn-emote').onclick = () => { $('#emotes').hidden = !$('#emotes').hidden; };
$$('#emotes button').forEach((b) => {
  b.onclick = () => {
    const k = b.dataset.emote;
    $('#emotes').hidden = true;
    if (!app.session) return;
    if (app.session.local) {
      addEmote(app.session.me, k);
      const bot = app.session.bot;
      if (bot) { if (k === 'wait') bot.wait(); else if (k === 'here' || k === 'go') bot.follow(); }
    }
    else app.sock.emit('emote', { k });
  };
});
function switchLocal() {
  const s = app.session;
  if (!s?.local) return;
  s.switchPlayer();
  buildAbilities();
  if (s.bot) buildBotBar();
  updateHud(true);
}

$('#btn-menu').onclick = () => openPause();
function openPause() {
  if (!app.session) return;
  $('#ps-sound').textContent = isMuted() ? 'Sound: off' : 'Sound: on';
  $('#ps-music').textContent = isMusicOn() ? 'Music: on' : 'Music: off';
  $('#ps-info').textContent = app.session.local ? 'Practice mode' : `Room ${app.room?.code || ''} · the game keeps running while the menu is open`;
  $('#ps-restart').textContent = app.session.local ? 'Restart level' : 'Vote to restart';
  $('#ps-view').hidden = app.session.local || !(app.room?.tv > 0);
  $('#ps-view').textContent = viewPref() === 'tv' ? 'Show the game on this phone' : 'Show the game on the TV only';
  $('#scr-pause').hidden = false;
}
$('#ps-resume').onclick = () => { $('#scr-pause').hidden = true; };
$('#ps-hint').onclick = () => {
  $('#scr-pause').hidden = true;
  const h = app.session?.sim.level.hint;
  showStory([], 'hint', { text: h || 'No hint for this level. Talk to each other and experiment!' });
};
$('#ps-restart').onclick = () => {
  $('#scr-pause').hidden = true;
  if (app.session.local) { app.session.restart(); toast('The level restarts.'); }
  else app.sock.emit('restart');
};
$('#ps-sound').onclick = () => { setMuted(!isMuted()); $('#ps-sound').textContent = isMuted() ? 'Sound: off' : 'Sound: on'; };
$('#ps-music').onclick = () => { setMusicOn(!isMusicOn()); $('#ps-music').textContent = isMusicOn() ? 'Music: on' : 'Music: off'; };
$('#ps-editor').onclick = () => { location.href = 'editor.html'; };
$('#ps-quit').onclick = () => {
  $('#scr-pause').hidden = true;
  if (app.session.local) { if (app.test) location.href = 'editor.html'; else { endSession(); screen('menu'); } }
  else app.sock.emit('quit');
};
$('#ps-leave').onclick = $('#wait-leave').onclick = async () => {
  if (app.sock) await call(app.sock, 'room:leave');
  app.room = null;
  endSession();
  screen('menu');
  history.replaceState(null, '', location.pathname);
};

function updateWait() {
  const s = app.session;
  if (!s || s.local) { $('#scr-wait').hidden = true; return; }
  if (s.watch) {
    const gone = app.room?.players.find((p) => !p || !p.connected);
    $('#scr-wait').hidden = app.connected && !gone;
    $('#wait-title').textContent = !app.connected ? 'Lost the connection to the server. Retrying …' : `Waiting for ${gone?.name || 'a player'} to come back …`;
    return;
  }
  const partnerGone = app.room && !app.room.players[1 - app.room.you]?.connected;
  const show = !app.connected || partnerGone;
  $('#scr-wait').hidden = !show;
  $('#wait-title').textContent = !app.connected ? 'Lost the connection to the server. Retrying …' : `Waiting for ${partnerName()} to come back …`;
}

input.on('interact', () => useAbility('interact'));
input.on('ability', (i) => { if (app.abList[i]) useAbility(app.abList[i]); });
input.on('ping', () => { const p = app.session?.player; if (p) sendPing(p.x, p.y - 0.2, 'here'); });
input.on('pingAt', (sx, sy) => {
  if (!app.session || app.phase !== 'play' || app.pad) return;
  const [x, y] = renderer.toWorld(sx, sy);
  sendPing(x, y, 'look');
});
input.on('switch', () => switchLocal());
input.on('botAbility', (i) => { const a = app.botAbs?.[i]; if (a) botAbility(a.a); });
input.on('botFollow', () => botCmd('follow'));
input.on('botUse', () => botAbility('interact'));
input.on('zoom', () => { renderer.zoomAll = !renderer.zoomAll; });
input.on('menu', () => ($('#scr-pause').hidden ? openPause() : ($('#scr-pause').hidden = true)));
window.addEventListener('pointerdown', () => unlockAudio(), { once: true });

// ---------- Bot-medspelaren i övningsläget ----------
function buildBotBar() {
  const s = app.session, bot = s.bot;
  const role = s.sim.players[bot.i].role;
  $('#botbar').className = role;
  $('#botbar').style.color = role === 'nova' ? COLORS.nova : COLORS.ask;
  $('#bot-name').textContent = ROLE_NAMES[role];
  const el = $('#bot-abs');
  el.innerHTML = '';
  app.botAbs = [];
  for (const a of s.sim.level.abilities[role]) {
    const info = ABILITIES[a];
    if (info.passive) continue;
    const b = document.createElement('button');
    b.className = 'bb';
    b.innerHTML = `${ICONS[a] || ''}<small>${info.name}</small><div class="cd"></div>`;
    b.title = `${info.name}: ${info.desc} (${app.botAbs.length + 4})`;
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); botAbility(a); });
    el.appendChild(b);
    app.botAbs.push({ a, b, cd: b.querySelector('.cd') });
  }
  app.botModeKey = '';
}
function botAbility(a) {
  unlockAudio();
  const bot = app.session?.bot;
  if (!bot || app.phase !== 'play') return;
  bot.ability(a);
  navigator.vibrate?.(10);
}
function botCmd(c) {
  const bot = app.session?.bot;
  if (!bot || app.phase !== 'play') return;
  if (c === 'follow') bot.toggleFollow();
}
$('#bot-follow').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); botCmd('follow'); });
$('#bot-use').addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); botAbility('interact'); });
const BOT_MODES = { follow: 'following you', goto: 'on the way', hold: 'waiting', push: 'pushing', use: 'going to use' };
function handleBot(s) {
  const bot = s.bot, sim = s.sim, p = sim.players[bot.i];
  const name = ROLE_NAMES[p.role];
  for (const o of bot.take()) {
    if (o.k === 'say') toast(`${name}: ${o.text}`);
    else if (o.k === 'emote') addEmote(bot.i, o.e);
  }
  const mode = !p.alive ? 'coming back …' : BOT_MODES[bot.mode] || '';
  if (mode !== app.botModeKey) {
    app.botModeKey = mode;
    $('#bot-mode').textContent = mode;
    const f = $('#bot-follow');
    f.classList.toggle('on', bot.mode === 'follow');
    f.querySelector('span').textContent = bot.mode === 'follow' ? '🚶' : '✋';
    f.querySelector('small').textContent = bot.mode === 'follow' ? 'Following' : 'Waiting';
  }
  for (const ab of app.botAbs || []) {
    const info = ABILITIES[ab.a];
    const left = Math.max(0, (p.cd[ab.a] || 0) - sim.time);
    const frac = info.cooldown ? left / info.cooldown : 0;
    ab.cd.style.background = frac > 0 ? `conic-gradient(rgba(0,0,0,0.62) ${frac * 360}deg, transparent 0)` : '';
    ab.b.classList.toggle('on', ab.a === 'lantern' && p.lantern);
  }
}

// ---------- Små skärmar ----------
// iPhone kan ändå zooma sidan med nyp. Stoppa gesten, och nollställ zoomen om den redan hänt.
for (const ev of ['gesturestart', 'gesturechange', 'dblclick']) document.addEventListener(ev, (e) => e.preventDefault(), { passive: false });
function resetPageZoom() {
  if (!window.visualViewport || visualViewport.scale < 1.02) return;
  const m = $('meta[name=viewport]'), c = m.content;
  m.content = c.replace('initial-scale=1', 'initial-scale=1.0001,minimum-scale=1');
  setTimeout(() => { m.content = c; window.scrollTo(0, 0); }, 60);
}
window.addEventListener('orientationchange', () => setTimeout(resetPageZoom, 300));
// Sitter zoomen ändå kvar räknas den bort: spelet och knapparna läggs exakt över den synliga delen av sidan.
function fitToVisible() {
  const v = window.visualViewport;
  const on = v && v.scale > 1.01;
  input.zoom = on ? { x: v.offsetLeft, y: v.offsetTop, s: v.scale } : null;
  for (const el of [$('#cv'), $('#hud')]) {
    el.style.transformOrigin = '0 0';
    el.style.transform = on ? `translate(${v.offsetLeft}px, ${v.offsetTop}px) scale(${1 / v.scale})` : '';
  }
  insetT = 0;
}
if (window.visualViewport && !app.tv) for (const ev of ['resize', 'scroll']) visualViewport.addEventListener(ev, fitToVisible);

// Hur mycket av skärmen som täcks av knapparna (mäts sällan, eftersom det kostar att fråga sidan)
let inset = {}, insetT = 0;
function hudInset() {
  const now = performance.now();
  if (now < insetT) return inset;
  insetT = now + 400;
  const w = renderer.vw, h = renderer.vh;
  const big = Math.min(w, h) > 560; // på stora skärmar behåller banan sin storlek men får ändå rullas fram under knapparna
  const z = input.zoom || { x: 0, y: 0, s: 1 };
  const box = (s) => {
    const el = $(s);
    if (!el || el.hidden) return null;
    const b = el.getBoundingClientRect();
    return { left: (b.left - z.x) * z.s, top: (b.top - z.y) * z.s, bottom: (b.bottom - z.y) * z.s };
  };
  const rows = [box('.hud-top'), box('#botbar')].filter(Boolean), ctl = box('#controls');
  const side = w > h && !big; // liggande: knapparna täcker högerkanten, stående: nederkanten
  inset = {
    soft: big,
    t: Math.max(0, ...rows.map((b) => b.bottom)),
    r: side && ctl ? w - ctl.left : 0,
    b: !side && ctl ? h - ctl.top : 0,
  };
  return inset;
}

// ---------- Spelloopen ----------
const AIM_COLORS = { freeze: COLORS.ice, link: '#3dfc9a', magnet: '#ff6fa8', interact: '#ffffff' };
let last = performance.now();

// Fel i webbläsaren rapporteras till servern (syns i serverloggen) och visas på TV:n
let errCount = 0;
function reportError(msg) {
  msg = String(msg || 'unknown error').slice(0, 400);
  if (errCount++ < 8) {
    try { app.sock?.emit('client:error', { msg, tv: app.tv, ua: navigator.userAgent.slice(0, 160) }); } catch {}
    console.error(msg);
  }
  if (app.tv) { const el = $('#tv-err'); el.hidden = false; el.textContent = msg; }
}
window.addEventListener('error', (e) => reportError(`${e.message} @ ${(e.filename || '').split('/').pop()}:${e.lineno}`));
window.addEventListener('unhandledrejection', (e) => reportError('Promise: ' + (e.reason?.stack || e.reason)));

// ---------- Mätning av fördröjning (syns i hörnet på TV:n och i serverloggen) ----------
const stat = { frames: 0, workSum: 0, work: 0, fps: 0, rtt: 0, offset: 0, ppAge: [], t0: performance.now() };
window.valvetStat = stat;
async function measure() {
  const sock = app.sock;
  if (!sock?.connected) return;
  const t0 = Date.now();
  const st = await new Promise((res) => sock.timeout(3000).emit('lat', {}, (err, t) => res(err ? null : t)));
  if (st == null) return;
  const t1 = Date.now();
  stat.rtt = t1 - t0;
  stat.offset = st - (t0 + t1) / 2; // serverns klocka minus vår
}
// TV: golv och väggar har alltid full skärpa (egna lager). Upplösningen för det som rör sig
// höjs så länge TV:n håller sin högsta takt (skärmens egen takt, ofta 50–60) och sänks om den
// tappar tydligt. En nivå som inte orkades med provas inte igen på en stund, så att det inte pendlar.
const tvAdapt = { top: 0, cap: 9, capUntil: 0 };
function adaptTv() {
  const cur = renderer.maxDpr, fps = stat.fps, now = performance.now();
  // Ny bana: allt byggs upp de första sekunderna, så de mätningarna säger inget om TV:n
  const sim = app.session?.sim;
  if (sim !== tvAdapt.sim) { tvAdapt.sim = sim; tvAdapt.changed = now + 3000; return; }
  if (now - (tvAdapt.changed || 0) < 3500) return; // mätningen precis efter ett byte är missvisande
  const max = Math.min(2, devicePixelRatio || 1);
  tvAdapt.top = Math.max(fps, tvAdapt.top * 0.98);
  if (now > tvAdapt.capUntil) tvAdapt.cap = 9;
  let next = cur;
  if (fps < Math.max(30, tvAdapt.top * 0.85) && cur > 0.5) {
    next = Math.max(0.5, cur - (fps < tvAdapt.top * 0.6 ? 0.2 : 0.1));
    tvAdapt.cap = cur - 0.05; tvAdapt.capUntil = now + 60000;
  } else if (fps >= tvAdapt.top * 0.93 && cur < max && cur + 0.1 < tvAdapt.cap) {
    next = Math.min(max, cur + 0.1);
  }
  if (Math.abs(next - cur) > 0.001) { renderer.maxDpr = next; renderer.resize(); tvAdapt.changed = now; }
}
function statLine() {
  const ages = stat.ppAge.slice().sort((a, b) => a - b);
  const med = ages.length ? Math.round(ages[ages.length >> 1]) : null;
  return `${stat.fps} fps · draw ${stat.work} ms · ping ${stat.rtt} ms · ${app.sock?.io?.engine?.transport?.name || '–'}` + (med != null ? ` · move age ${med} ms` : '') + ` · canvas ${renderer.c.width}x${renderer.c.height}` + (renderer.layered ? ' + layers' : '');
}
setInterval(() => {
  const now = performance.now();
  stat.fps = Math.round((stat.frames * 1000) / (now - stat.t0));
  stat.work = stat.frames ? +(stat.workSum / stat.frames).toFixed(1) : 0;
  stat.frames = 0; stat.workSum = 0; stat.t0 = now;
  measure();
  if (app.tv && app.session) adaptTv();
  if (app.tv) $('#tv-stat').textContent = statLine();
}, 2000);
setInterval(() => {
  if (!app.sock?.connected || !app.session || app.session.local) return;
  app.sock.emit('client:stat', { line: statLine(), tv: app.tv, pad: app.pad, ua: navigator.userAgent.slice(0, 120), w: innerWidth, h: innerHeight, dpr: devicePixelRatio });
  stat.ppAge = [];
}, 10000);

// Spelloopen körs med requestAnimationFrame. Ett fel i en bildruta får aldrig stoppa loopen,
// och om webbläsaren slutar ge bildrutor (t.ex. i en iframe på en Chromecast) tar en timer över.
let rafId = 0, timerId = 0;
function tick(now) {
  cancelAnimationFrame(rafId);
  clearTimeout(timerId);
  rafId = requestAnimationFrame(tick);
  timerId = setTimeout(() => tick(performance.now()), 100);
  stat.frames++;
  const w0 = performance.now();
  try { frame(now); } catch (e) { reportError('frame: ' + (e?.stack || e)); }
  stat.workSum += performance.now() - w0;
}

function frame(now) {
  const dt = Math.max(0, Math.min(0.05, (now - last) / 1000));
  last = now;
  const s = app.session;
  if (s?.watch) drawTv(s, dt);
  else if (s) {
    const playing = app.phase === 'play';
    input.enabled = playing && $('#scr-pause').hidden && $('#dlg').hidden && $('#scr-wait').hidden;
    if (!input.enabled) input.release();
    const evs = s.update(dt, input.vector(), input.enabled);
    if (evs.length) handleEvents(evs);
    if (s.bot) handleBot(s);
    const sim = s.sim, p = s.player;
    renderer.layout(sim, [p.x, p.y], { dt, inset: hudInset() });
    // Sikten för förmågorna visar vad som kommer att träffas
    const aims = [];
    app.targets = {};
    let bridgePreview = null;
    if (p.alive && playing) {
      const it = sim.interactTarget(p);
      if (it) aims.push({ x: it.x + 0.5, y: it.y + 0.5, color: AIM_COLORS.interact });
      for (const a of sim.level.abilities[p.role]) {
        const ready = (p.cd[a] || 0) <= sim.time;
        if (a === 'bridge') { const t = sim.bridgeTiles(p); if (ready && t.length) { bridgePreview = t; app.targets.bridge = true; } continue; }
        if (!AIM_COLORS[a] || !ready) continue;
        const t = sim.aim(p, a);
        if (t) { const [x, y] = sim.entPos(t); aims.push({ x, y, color: AIM_COLORS[a] }); app.targets[a] = true; }
      }
    }
    app.pings = app.pings.filter((pg) => renderer.t - pg.t0 < 3.2);
    updatePad();
    if (app.pad) drawPad(p);
    else renderer.draw(sim, { me: s.me, dt, pings: app.pings, emotes: app.emotes, aims, bridgePreview });
    updateHud();
    if (playing) showTips(s);
  } else drawBackdrop(dt);
}

// TV:n visar hela banan med båda spelarna
function drawTv(s, dt) {
  input.enabled = false;
  s.update(dt);
  const sim = s.sim;
  app.pings = app.pings.filter((pg) => renderer.t - pg.t0 < 3.2);
  renderer.drawTv(sim, { me: -1, dt, pings: app.pings, emotes: app.emotes, smoothRate: 40, noMotes: true, noVignette: true });
  updateHud();
}

// Handkontrolläget: mobilen visar bara knapparna och vem man är
function drawPad(p) {
  const c = renderer.ctx, w = canvas.width, h = canvas.height;
  c.setTransform(1, 0, 0, 1, 0, 0);
  const col = p.role === 'nova' ? COLORS.nova : COLORS.ask;
  c.globalAlpha = 1;
  c.globalCompositeOperation = 'source-over';
  c.fillStyle = COLORS.bg;
  c.fillRect(0, 0, w, h);
  const g = c.createRadialGradient(w / 2, h * 0.4, 0, w / 2, h * 0.4, Math.max(w, h) * 0.55);
  g.addColorStop(0, col + '2e');
  g.addColorStop(1, col + '00');
  c.fillStyle = g;
  c.fillRect(0, 0, w, h);
  if (!p.alive) { c.fillStyle = 'rgba(255,80,80,0.18)'; c.fillRect(0, 0, w, h); }
}

const viewPref = () => store.get('view', 'tv'); // 'tv' = spela på TV:n när en TV är ansluten
function updatePad() {
  const on = !!(app.session && !app.session.local && app.room?.tv > 0 && viewPref() === 'tv');
  if (on === app.pad) return;
  app.pad = on;
  document.body.classList.toggle('pad', on);
  $('#pad').hidden = !on;
  setMusicDucked(on);
  renderer.zoomAll = false;
  renderer.cam.init = false;
  if (on) {
    const role = app.session.player.role;
    $('#pad-avatar').className = 'avatar ' + role;
    $('#pad-name').textContent = ROLE_NAMES[role];
    $('#pad-name').style.color = role === 'nova' ? COLORS.nova : COLORS.ask;
    toast('The game is on the TV. Your phone is the controller.');
  }
}
function setViewPref(v) {
  store.set('view', v);
  updateTvBox();
  updatePad();
}

// ---------- TV-skärmen ----------
async function tvRoom(fresh) {
  await ensureNet();
  let r = null;
  if (!fresh && app.tvCode) r = await call(app.sock, 'tv:watch', { code: app.tvCode });
  if (!r?.ok) r = await call(app.sock, 'tv:create');
  if (!r.ok) return status('#tv-status', r.error || 'Could not reach the game server.', true);
  app.tvCode = r.code;
  app.tvJoined = true;
  history.replaceState(null, '', '?tv=' + r.code);
  if (!app.session) screen('tv');
  updateTv();
}
function updateTv() {
  const r = app.room;
  if (!r) return;
  $('#tv-code').textContent = r.code;
  $('#tv-url').innerHTML = `Open <b>${esc(location.host + location.pathname)}</b> on your phone and join with the code.`;
  r.players.forEach((p, i) => {
    const el = $('#tv-p' + i);
    el.textContent = p ? p.name + (p.connected ? '' : ' · disconnected') : 'waiting …';
    el.className = p ? (p.connected ? 'me' : 'off') : '';
  });
  const both = r.players.every((p) => p && p.connected);
  status('#tv-status', both ? `Ready! ${r.players.find(Boolean)?.name || 'The host'} starts the game from their phone. Level: ${r.refName || ''}` : 'Waiting for two players …');
  if (app.session) updateHud(true);
}
async function startTv() {
  unlockAudio();
  window.addEventListener('keydown', () => unlockAudio());
  try { await navigator.wakeLock?.request('screen'); } catch {}
  document.addEventListener('visibilitychange', async () => { if (!document.hidden) try { await navigator.wakeLock?.request('screen'); } catch {} });
  app.tvCode = (params.get('tv') || '').trim().toUpperCase().slice(0, 4) || null;
  screen('tv');
  status('#tv-status', 'Connecting …');
  tvRoom(false);
}

// ---------- Visa på TV:n (Google Cast via den publika mottagaren DashCast, gratis) ----------
const DASHCAST_APP = '84912283';
const DASHCAST_NS = 'urn:x-cast:com.madmod.dashcast';
const cast = { ctx: null, loaded: false, ok: false };
function tvUrl(code) { return `${location.origin}${location.pathname}?tv=${code}`; }
function loadCast() {
  if (cast.loaded) return;
  cast.loaded = true;
  // Cast för webbsidor finns bara i Chrome (Android och dator), inte i Safari på iPhone
  if (!window.chrome || /iPhone|iPad|iPod/.test(navigator.userAgent)) return;
  window.__onGCastApiAvailable = (ok) => {
    if (!ok || !window.cast?.framework) return;
    const cf = window.cast.framework;
    cast.ctx = cf.CastContext.getInstance();
    cast.ctx.setOptions({ receiverApplicationId: DASHCAST_APP, autoJoinPolicy: window.chrome.cast.AutoJoinPolicy.ORIGIN_SCOPED });
    cast.ctx.addEventListener(cf.CastContextEventType.CAST_STATE_CHANGED, () => updateTvBox());
    cast.ok = true;
    updateTvBox();
  };
  const sc = document.createElement('script');
  sc.src = 'https://www.gstatic.com/cv/js/sender/v1/cast_sender.js?loadCastFramework=1';
  document.head.appendChild(sc);
}
function updateTvBox() {
  const r = app.room;
  if (!r) return;
  const st = cast.ok ? cast.ctx.getCastState() : null;
  const S = window.cast?.framework?.CastState;
  $('#lb-cast').hidden = !cast.ok || st === S?.NO_DEVICES_AVAILABLE;
  $('#lb-cast').disabled = st === S?.CONNECTING;
  const hasTv = r.tv > 0;
  $('#lb-view').hidden = !hasTv;
  $('#lb-view-tv').classList.toggle('sel', viewPref() === 'tv');
  $('#lb-view-phone').classList.toggle('sel', viewPref() !== 'tv');
  if (hasTv) $('#lb-tvinfo').textContent = viewPref() === 'tv' ? 'A TV is connected. The game is shown there and your phone becomes the controller.' : 'A TV is connected, but you see the game on your phone.';
  else $('#lb-tvinfo').innerHTML = `${cast.ok && !$('#lb-cast').hidden ? '' : 'Show the game on a TV: '}open <b>${esc(location.host + location.pathname)}?tv=${r.code}</b> in the TV's browser${cast.ok && !$('#lb-cast').hidden ? ' if it has no Chromecast' : ''}.`;
}
$('#lb-cast').onclick = async () => {
  if (!cast.ctx || !app.room) return;
  try {
    if (!cast.ctx.getCurrentSession()) await cast.ctx.requestSession();
    const session = cast.ctx.getCurrentSession();
    if (!session) return;
    await session.sendMessage(DASHCAST_NS, { url: tvUrl(app.room.code), force: true, reload: false, reload_time: 0 });
    $('#lb-tvinfo').textContent = 'Starting on the TV …';
  } catch (err) {
    if (err !== 'cancel' && err !== window.chrome?.cast?.ErrorCode?.CANCEL) $('#lb-tvinfo').textContent = `Could not start on the TV (${err?.message || err}).`;
  }
};
$('#lb-view-tv').onclick = () => setViewPref('tv');
$('#lb-view-phone').onclick = () => setViewPref('phone');
$('#ps-view').onclick = () => {
  setViewPref(viewPref() === 'tv' ? 'phone' : 'tv');
  $('#scr-pause').hidden = true;
};

// Bakgrund i menyerna: en sal som lever sitt eget liv
let bdT = 0;
function drawBackdrop(dt) {
  input.enabled = false;
  const sim = app.backdrop;
  if (!sim) { renderer.ctx.setTransform(1, 0, 0, 1, 0, 0); renderer.ctx.fillStyle = COLORS.bg; renderer.ctx.fillRect(0, 0, canvas.width, canvas.height); return; }
  bdT += dt;
  sim.update(dt);
  sim.takeEvents();
  const cx = sim.w / 2 + Math.sin(bdT * 0.07) * sim.w * 0.25, cy = sim.h / 2 + Math.cos(bdT * 0.05) * sim.h * 0.2;
  renderer.layout(sim, [cx, cy], { dt, fixedTs: Math.max(34, Math.min(renderer.vw, renderer.vh) / 9) });
  renderer.draw(sim, { me: -1, dt });
}

// ---------- Start ----------
async function boot() {
  try { await loadCampaign(); } catch (e) { console.error(e); toast('Could not load the levels.', 'warn'); }
  migrateProgress();
  try {
    app.backdrop = new Sim(await fetchLevel('03-hall-of-mirrors'));
    app.backdrop.ents.filter((e) => e.type === 'mirror' && !e.rotating).forEach((e) => { e.orient = '\\'; });
  } catch {}
  tick(performance.now());

  if (app.tv) return startTv();
  if (params.has('test')) {
    const lv = store.get('editor.level', null);
    if (lv) return startLocal(lv, { type: 'test' }, true);
  }
  screen('menu');
  ensureNet().catch(() => {}); // anslut direkt så att kö-räknaren på Quick match syns
  const code = params.get('room') || params.get('rum');
  const bana = params.get('level') || params.get('bana');
  if (code) { $('#in-code').value = code.toUpperCase(); if (store.get('name', '')) joinRoom(code); else { status('#m-status', 'Enter your name and press Join.'); $('#in-name').focus(); } }
  else if (bana) createRoom({ type: 'custom', code: bana.toUpperCase() });
}
boot();
