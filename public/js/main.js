// Valvet – klientens huvudprogram: menyer, rum, berättelse, kontroller och spelloop.
import { Renderer, COLORS } from './render.js';
import { Input } from './input.js';
import { sfx, unlockAudio, isMuted, setMuted, isMusicOn, setMusicOn, setMusicMood, setMusicDucked } from './audio.js';
import { NetSession, LocalSession, WatchSession, connect, call } from './session.js';
import { Sim, ABILITIES, ROLE_ABILITIES, ROLE_NAMES } from '../shared/sim.js';
import { makeStage, markFor, stageInfo, powersAt, migrateRun, WORLDS, HALLS, PER, LAST, STAGES } from '../shared/adventure.js';
import { advance, isClean, isLive, isGold, cleanIn, CHANCES, BACK_LINE } from '../shared/tries.js';
import { BOSS_TIPS } from '../shared/story.js';
import { VERSION } from './config.js';
import { watchUpdates, checkUpdate, applyUpdate, updateReady, canReload, reloadNow } from './update.js';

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
  push: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="12" y="7" width="9" height="10" rx="1.5"/><path d="M2 12h7M6 8.5 9.5 12 6 15.5"/></svg>',
  swap: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 8h14M14.5 4.5 18 8l-3.5 3.5M20 16H6M9.5 12.5 6 16l3.5 3.5"/></svg>',
  echo: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M5 20v-7a4 4 0 0 1 8 0v7z" fill="currentColor"/><path d="M13 9.5a4 4 0 0 1 3 3.9V20M16 6a7 7 0 0 1 5 6.7V20" stroke-dasharray="2.5 2.5"/></svg>',
  phase: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5v19" stroke-dasharray="3 2.5"/><path d="M3 12h17M16 8l4 4-4 4"/></svg>',
  prism: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 4 20.5 19h-17z"/><path d="M1.5 13.5 8 12M16 12l6.5-3M16.5 13.5l6 1"/></svg>',
  recall: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M7 3h10v18l-5-4.5L7 21z"/><path d="M10 9.5h4M12 7.5v4"/></svg>',
  spark: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13.5 2 6 13.5h5L9.5 22 18 10h-5.5z" fill="currentColor"/></svg>',
  mask: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M3.5 6c5.5-2 11.5-2 17 0 .5 8-3 13.5-8.5 15C6.5 19.5 3 14 3.5 6z"/><path d="M7.5 11h3M13.5 11h3" stroke-width="2.6"/></svg>',
  toss: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="18.5" cy="8" r="2.8" fill="currentColor"/><path d="M3 20c1-9 5.5-14 12-14" stroke-dasharray="3 2.5"/><path d="M2 20.5h7"/></svg>',
  shield: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M12 2.5 20 5.5v6c0 5-3.2 8.3-8 10-4.8-1.7-8-5-8-10v-6z"/><path d="M12 7v9"/></svg>',
  carry: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="6.5" y="2.5" width="11" height="8" rx="1.5" fill="currentColor"/><path d="M5 13V8M19 13V8M5 13c0 3 2.5 4 7 4s7-1 7-4M12 17v4.5"/></svg>',
  stomp: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 2.5v9H6.5L12 17l5.5-5.5H15v-9z" fill="currentColor"/><path d="M3 21h18M4 17.5l-1.5-2M20 17.5l1.5-2"/></svg>',
  reel: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><circle cx="6" cy="12" r="3.5"/><path d="M9.5 12H21M16 8l-4 4 4 4"/></svg>',
  smash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 7.5 12 3l3.5 5.5-8 4.5z" fill="currentColor"/><path d="M11 11l8.5 10"/><path d="M18 5l2-2M19.5 9H22"/></svg>',
  dash: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M9 5l7 7-7 7M15 5l7 7-7 7M2 9h4M1.5 15H6"/></svg>',
};
const FAIL = {
  freeze: 'Nothing to freeze in range. Face your target.',
  link: 'No terminal within six tiles.',
  bridge: 'No pit in front of you. Stand at the edge and face it.',
  magnet: 'No metal crate in the direction you face.',
  swap: 'You can only swap while the Thread between you is whole.',
  echo: 'There is no room for an echo here.',
  recall: 'Something is standing on your mark.',
  toss: 'Nova has to stand next to you, with free floor within four tiles where you face.',
  dash: 'No free floor to land on in that direction.',
  reel: 'You can only reel while the Thread is whole and there is room beside you.',
  carry: 'Face a block to lift it. Face a free tile to put it down.',
  smash: 'Face a cracked wall and stand right next to it.',
  stomp: 'No pillars close enough to feel it.',
};
const DEATH = { laser: 'got burned by a laser beam', sentry: 'got caught by a sentry', fall: 'fell into the darkness', shade: 'was swallowed by a Shade', boss: 'was struck down', mist: 'stepped on a stone that was not there', spike: 'was caught by the spikes' };
const BOSS_DEATH = { thorn: 'was caught by the roots', rime: 'was touched by the frost', clock: 'was struck by the hand', sundered: 'was caught by a mask', unlit: 'was swallowed by the dark',
  magpie: 'was pecked by the Queen', toad: 'met the tongue', bull: 'was run down', duke: 'was caught by the Duke', worm: 'was read to pieces', librarian: 'was hit by a heavy book', yeti: 'was sat on',
  angler: 'became bait', maestro: 'stood in the spotlight', jack: 'was caught by the sparks', judge: 'was found guilty', fencer: 'met the blade', rose: 'was hit by a splinter', mimic: 'was bitten',
  cantor: 'was heard', candle: 'was burned by wax', train: 'was on the track', kiln: 'was scorched', drake: 'was singed', smith: 'was under the hammer' };
const POWERS_ALL = 3; // fler än så ryms inte i en rad: då är det den sista världen
const bossOf = (sim) => sim.ents.find((x) => x.type === 'boss');
const WHO = { nova: 'Nova', ask: 'Ask', story: 'Narrator', vault: 'The Vault' };

const app = {
  sock: null, ready: null, room: null, session: null, phase: 'menu',
  pings: [], emotes: {}, ref: null, test: false,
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
  else setTimeout(applyUpdate, 0); // en väntande ny version laddas så fort man är tillbaka i menyn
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
const fmtTime = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

// ---------- Äventyret ----------
const levelCache = {};
async function fetchLevel(id) {
  if (!levelCache[id]) levelCache[id] = fetch(`shared/levels/${id}.json?v=${VERSION}`).then((r) => r.json());
  return levelCache[id];
}
async function loadStage(ref) {
  const mark = markFor(ref.seed, ref.stage);
  return makeStage(ref.seed, ref.stage, mark && await fetchLevel(mark));
}

// Spelarens resa: fröet bestämmer salarna, stage är nästa etapp. Den sparas i webbläsaren.
// clean = etapperna som klarats utan att hjärtana tog slut. hard, hurt, out och lost förklaras i shared/tries.js.
const newRun = (hard = false) => ({ v: 3, seed: 1 + Math.floor(Math.random() * 1e9), stage: 0, time: 0, falls: 0, shards: 0, hard, hurt: 0, out: 0, lost: 0, clean: [] });
// En sal i den egna resan, med allt som servern och spelet behöver för att räkna hjärtan
const refFor = (stage, r = run()) => ({ type: 'quest', seed: r.seed, stage, front: r.stage, hard: !!r.hard, hurt: r.hurt || 0, out: r.out || 0, lost: r.lost || 0 });
function run() {
  const old = store.get('run', null);
  let r = migrateRun(old);
  if (r !== old) store.set('run', r); // en resa från tiden med färre salar
  if (!r || !r.seed || r.stage > STAGES) { r = newRun(); store.set('run', r); }
  return r;
}
function saveRun(r) {
  store.set('run', r);
  if (app.sock?.connected) app.sock.emit('run', refFor(r.stage, r));
}
// En klarad etapp för resan framåt. Att spela om en gammal sal ändrar ingenting.
// Följer man med på en väns resa och kommer längre än på sin egen tar man över den.
function cleared(ref, stats) {
  const r = run(), same = ref?.seed === r.seed;
  if (ref?.type !== 'quest') return;
  const was = r.clean || [], clean = stats.clean && !was.includes(ref.stage) ? [...was, ref.stage] : was;
  if (ref.stage < r.stage) { if (same && clean !== was) saveRun({ ...r, clean }); return; }
  const next = advance({ ...ref, front: ref.stage });
  saveRun({ ...r, seed: ref.seed, hard: same ? !!r.hard : !!ref.hard, hurt: 0, out: 0, lost: next.lost, clean, stage: ref.stage + 1, time: r.time + stats.time, falls: r.falls + stats.deaths, shards: r.shards + stats.shards });
  if (ref.stage === LAST) store.set('finished', store.get('finished', 0) + 1);
}
// Ett hjärta har gått, eller så har salen eller världen börjat om: spara det, så att en omladdning inte ger nya hjärtan
function noteTry(ref, back) {
  const r = run();
  if (ref.seed !== r.seed || !isLive(ref)) return;
  if (back) { if (r.hard && r.stage >= ref.stage && r.stage < ref.stage + PER) saveRun({ ...r, stage: ref.stage, hurt: 0, out: 0, lost: 0, clean: (r.clean || []).filter((s) => s < ref.stage) }); }
  else if (r.stage === ref.stage) saveRun({ ...r, hurt: ref.hurt, out: ref.out, lost: ref.lost });
}
// Glöderna: en för varje boss, i världens färg. En värld där ingen sal började om får en guldlåga.
const ember = (c, lit, gold) => `<i class="ember${lit ? ' lit' : ''}${lit && gold ? ' gold' : ''}" style="--c:${c.color}"></i>`;
const embers = (stage, clean = app.tv ? [] : run().clean) => `<div class="embers">${WORLDS.map((c, i) => ember(c, stage > i * PER + HALLS, isGold(clean, i))).join('')}</div>`;
const triesLeft = (lost) => `${CHANCES - lost} ${CHANCES - lost === 1 ? 'try' : 'tries'} left`;
const openWorlds = new Set(); // världar som är utfällda på kartan
// Världens krafter: Novas i bärnsten, Asks i turkost
const powerIcons = (own) => (own.nova.length > POWERS_ALL ? '' : ['nova', 'ask'].map((r) => own[r].map((a) => `<i class="pw ${r}" title="${ABILITIES[a].name}: ${esc(ABILITIES[a].desc)}">${ICONS[a]}</i>`).join('')).join(''));

// Kartan: 25 världar med fem salar och en boss var, och Fyren längst ner. Bara världen man är i är utfälld.
function questMap(el, { run: r, selected, onPick, onNew, goLabel, onGo, onMode, disabled }) {
  const done = r.stage > LAST, at = Math.min(r.stage, LAST), info = stageInfo(at), pick = selected ?? -1;
  el.innerHTML = '';
  const add = (tag, cls, html) => { const d = document.createElement(tag); d.className = cls; d.innerHTML = html || ''; el.appendChild(d); return d; };
  const node = (stage, cls, text, title) => {
    const b = document.createElement('button');
    const pure = stage < r.stage && (r.clean || []).includes(stage);
    if (pure) title += ', cleared without starting over';
    b.className = `node ${cls}${stage < r.stage ? ' done' : ''}${pure ? ' pure' : ''}${stage === at && !done ? ' now' : ''}${stage === pick ? ' sel' : ''}`;
    b.innerHTML = text; b.title = title; b.setAttribute('aria-label', title);
    b.disabled = disabled || stage > r.stage;
    b.onclick = () => onPick(stage);
    return b;
  };
  add('div', 'q-top' + (done ? ' won' : ''), `${embers(r.stage, r.clean)}<b>${done ? 'The beacon is burning' : info.end ? 'The Beacon' : WORLDS[info.world].name}</b><small>${done ? 'Start again, and the Vault has moved all its halls.' : info.label}</small>${r.hard ? `<small class="hard">Hard journey${done || info.end ? '' : ` · ${triesLeft(r.lost || 0)} in this world`}</small>` : ''}`);
  // Hårt läge väljs innan resan har börjat
  if (onMode && !r.stage) {
    const m = add('div', 'modes');
    for (const [hard, name, text] of [[false, 'Normal', 'Three hearts in every hall. When they are gone, the hall starts over.'], [true, 'Hard', 'The same hearts, but when a world has made you start over three times, the whole world starts over.']]) {
      const b = document.createElement('button');
      b.className = !!r.hard === hard ? 'sel' : '';
      b.setAttribute('aria-pressed', !!r.hard === hard);
      b.innerHTML = `<b>${name}</b><small>${text}</small>`;
      b.onclick = () => onMode(hard);
      m.appendChild(b);
    }
  }
  if (onGo) {
    const b = add('button', 'primary', done ? 'New journey' : r.stage ? goLabel || 'Continue' : 'Begin the journey');
    b.onclick = () => (done ? onNew() : onGo(at));
  }
  const show = stageInfo(pick >= 0 && pick <= r.stage ? pick : at).world;
  WORLDS.forEach((w, i) => {
    const from = i * PER, open = r.stage >= from, full = open && (i === show ? !openWorlds.has(-i - 1) : openWorlds.has(i));
    const d = add('div', 'chapter' + (open ? '' : ' shut') + (full ? ' full' : ''));
    d.style.setProperty('--c', w.color);
    const head = document.createElement('button');
    head.className = 'ch-head';
    head.disabled = !open;
    head.setAttribute('aria-expanded', full);
    head.innerHTML = `${ember(w, r.stage > from + HALLS, isGold(r.clean, i))}<div><small>World ${i + 1}${isGold(r.clean, i) ? ' · <em>Gold flame</em>' : ''}</small><b>${open ? w.name : '? ? ?'}</b></div><span>${open ? `${Math.max(0, Math.min(PER, r.stage - from))}/${PER}` : '🔒'}</span>`;
    head.onclick = () => {
      const k = i === show ? -i - 1 : i;
      if (openWorlds.has(k)) openWorlds.delete(k); else openWorlds.add(k);
      questMap(el, { run: r, selected, onPick, onNew, goLabel, onGo, onMode, disabled });
    };
    d.appendChild(head);
    if (!full) return;
    const row = document.createElement('div');
    row.className = 'path';
    for (let h = 0; h < HALLS; h++) row.appendChild(node(from + h, '', String(h + 1), `Hall ${h + 1}`));
    const met = r.stage >= from + HALLS;
    row.appendChild(node(from + HALLS, 'boss', '☠', met ? w.bossName : 'The boss'));
    d.insertAdjacentHTML('beforeend', `<div class="pt-head"><p>${esc(w.blurb)}</p><span>${powerIcons(w.powers)}</span></div>`);
    d.appendChild(row);
    d.insertAdjacentHTML('beforeend', `<p class="foe">☠ ${met ? esc(w.bossName) : 'Someone is waiting behind the last door'}</p>` + (r.clean && r.stage >= from + PER && !isGold(r.clean, i) ? `<p class="togold">Gold flame: ${cleanIn(r.clean, i)} of ${PER}. Play the halls without a gold dot again, and don’t run out of hearts.</p>` : ''));
  });
  const end = add('div', 'chapter end' + (r.stage >= LAST ? '' : ' shut'));
  end.style.setProperty('--c', '#ffe9a8');
  end.appendChild(node(LAST, 'top', '☀', 'The Beacon'));
  if (onNew && !done && r.stage > 0) {
    const b = add('button', 'ghost', 'Start a new journey');
    b.onclick = () => { if (b.dataset.sure) onNew(); else { b.dataset.sure = 1; b.textContent = 'Really start over, with all new halls?'; } };
  }
}
function restart(after) { saveRun(newRun()); after(); }
function setMode(hard, after) { saveRun({ ...run(), hard, lost: 0 }); after(); }

// ---------- Nätverk ----------
function ensureNet() {
  if (app.ready) return app.ready;
  app.sock = connect();
  const sock = app.sock;
  app.ready = new Promise((resolve) => {
    sock.on('connect', async () => {
      app.connected = true;
      const r = await call(sock, 'hello', { cid, name: myName(), run: refFor(run().stage) });
      if (r.ok) resolve();
      if (r.boot && app.boot && r.boot !== app.boot) roomGone();
      app.boot = r.boot;
      checkUpdate();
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
  sock.on('play', () => { app.phase = 'play'; closeDialog(); titleCard(); });
  sock.on('try', (d) => { app.ref = d.ref; if (!app.tv) noteTry(d.ref, d.back); updateHud(true); });
  sock.on('outro', (d) => {
    app.phase = 'outro';
    app.ref = d.ref;
    if (!app.tv) cleared(d.ref, d.stats);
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
  sock.on('ping', (d) => addPing(d));
  sock.on('emote', (d) => addEmote(d.p, d.k));
  sock.on('toast', (d) => toast(d.text));
  return app.ready;
}

// Servern har startat om (oftast för en ny version) och då finns rummet inte kvar
function roomGone() {
  if (app.queued) { app.queued = false; showQueueCount(); if (!app.session) screen('menu'); }
  if (!app.room || app.session?.local) return;
  app.room = null;
  endSession();
  if (app.tv) return screen('tv');
  history.replaceState(null, '', location.pathname);
  const text = 'The game was just updated, so the room closed. Your journey is saved. Create a new room to go on.';
  try { sessionStorage.setItem('valvet.note', text); } catch {}
  screen('menu');
  status('#m-status', text);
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
  else { closeDialog(); titleCard(); }
}

// När en sal börjar visas dess namn, och ett helt världskort i världens första sal.
// Den som just hittat en ny kraft får veta vad den gör.
function titleCard() {
  const ref = app.ref, el = $('#title-card'), s = app.session;
  if (ref?.type !== 'quest' || !s) return;
  const i = stageInfo(ref.stage), w = WORLDS[i.world], first = i.h === 1, big = first || i.boss || i.end;
  const own = powersAt(ref.stage), role = s.watch ? null : s.player.role;
  el.className = big ? 'big' : '';
  el.style.setProperty('--c', w?.color || '#ffe9a8');
  el.innerHTML = i.end ? '<small>Epilogue</small><b>The Beacon</b>'
    : first ? `<small>World ${i.world + 1} of ${WORLDS.length}</small><b>${esc(w.name)}</b><i>${esc(w.blurb)}</i><div class="pws">${powerIcons(own)}</div>`
    : i.boss ? `<small>World ${i.world + 1} · Boss</small><b>${esc(w.bossName)}</b>${w.every ? '<i>Five old faces, and then its own.</i>' : `<div class="pws">${powerIcons(own)}</div>`}`
    : `<small>Hall ${i.h} of ${HALLS}</small><b>${esc(s.sim.level.name)}</b>`;
  el.hidden = true; void el.offsetWidth; el.hidden = false;
  clearTimeout(app.cardT);
  app.cardT = setTimeout(() => { el.hidden = true; }, 3600);
  // Världens krafter förklaras när den börjar, var och en för den som bär den
  if (!big || i.end || i.boss) return; // bossen har ett eget tips, och kortet visar krafternas ikoner
  if (ref.stage > 0) sfx('relic');
  const mine = role ? own[role] : [];
  if (mine.length > POWERS_ALL) toast('Your power changes at every door. Keep an eye on your button.', 'tip');
  else if (mine.length === 1) toast(`Your power here: ${ABILITIES[mine[0]].name}. ${ABILITIES[mine[0]].desc}`, 'tip');
  else if (mine.length) toast(`Your powers here: ${mine.map((a) => ABILITIES[a].name).join(', ')}.`, 'tip');
}

function endSession() {
  app.session = null;
  $('#title-card').hidden = true;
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
  app.session = new LocalSession(level, { me: soloRole(), bot: true, ref: test || ref?.type !== 'quest' ? null : ref, onTry: localTry });
  app.ref = ref;
  app.test = test;
  app.phase = 'intro';
  app.room = null;
  setupLevelUI();
  screen(null);
  renderer.cam.init = false;
  const lines = app.session.sim.level.intro;
  if (lines.length && !test) showStory(lines, 'intro', {});
  else { app.phase = 'play'; closeDialog(); titleCard(); }
}

// Hårt läge: tredje gången hjärtana tar slut i en värld börjar hela världen om
function localTry(w) {
  app.ref = w.ref;
  noteTry(w.ref, w.back);
  if (w.back) loadStage(w.ref).then((L) => startLocal({ ...L, intro: [BACK_LINE, ...(L.intro || [])] }, w.ref));
}

async function nextLocal() {
  const ref = app.ref;
  if (ref?.type === 'quest' && ref.stage < LAST) {
    const next = advance(ref);
    if (canReload()) updateAndResume(next); else startQuest(next);
  }
  else if (app.test) location.href = 'editor.html';
  else { endSession(); screen('menu'); }
}

// Laddar den nya versionen och fortsätter i samma sal efteråt
function updateAndResume(ref) {
  try { sessionStorage.setItem('valvet.resume', JSON.stringify({ ...ref, v: 3 })); } catch {}
  reloadNow();
}
function takeSession(k) {
  try { const v = sessionStorage.getItem('valvet.' + k); sessionStorage.removeItem('valvet.' + k); return v; } catch { return null; }
}

const startQuest = async (ref) => startLocal(await loadStage(ref), ref);

// ---------- Banans gränssnitt ----------
function setupLevelUI() {
  $('#toasts').textContent = ''; // råd från förra salen gäller inte här
  const s = app.session;
  app.bossFalls = 0;
  app.rooms = new Set([0]);
  setMusicMood(s.sim.ents.some((e) => e.type === 'boss') ? 'boss' : s.sim.level.dark ? 'dark' : 'play', [...(s.sim.level.name || '')].reduce((a, c) => a + c.charCodeAt(0), 0));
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

// Vilka krafter som gäller just nu: salen i sista striden, och rummet i den sista världen
const kitOf = (s) => `${s.sim.act}:${s.sim.zoneAt(s.player)}:${s.bot ? s.sim.zoneAt(s.sim.players[s.bot.i]) : 0}`;
function newKit(s) {
  const was = (app.kit || '').split(':'), now = kitOf(s).split(':'), z = s.sim.scene.zones, i = +now[1];
  buildAbilities();
  if (s.bot) buildBotBar();
  if (!z || was[1] === now[1]) return;
  sfx('relic');
  if (app.rooms.has(i)) return; // ett rum presenteras bara en gång
  app.rooms.add(i);
  const w = WORLDS[z.worlds[i]], a = s.sim.powers(s.player)[0];
  toast(`${w.name}. ${ABILITIES[a].name}: ${ABILITIES[a].desc}`, 'tip');
}
// Det mörka tar ett nytt ansikte: nytt rum, nya krafter
function newAct(s) {
  const sim = s.sim, b = sim.boss, last = !sim.more, el = $('#title-card');
  renderer.newScene();
  if (!s.watch) { buildAbilities(); if (s.bot) buildBotBar(); }
  const w = WORLDS.find((q) => q.boss === b.kind);
  el.className = 'big';
  el.style.setProperty('--c', last ? '#c9b8ff' : w.color);
  el.innerHTML = `<small>${last ? 'No faces left' : `Face ${sim.act + 1} of ${sim.level.acts.length - 1}`}</small><b>${esc(w.bossName)}</b><div class="pws">${powerIcons(sim.scene.abilities)}</div>`;
  el.hidden = true; void el.offsetWidth; el.hidden = false;
  clearTimeout(app.cardT);
  app.cardT = setTimeout(() => { el.hidden = true; }, 3600);
}
function buildAbilities() {
  const s = app.session;
  const p = s.player;
  const el = $('#abilities');
  el.innerHTML = '';
  app.abBtns = [];
  app.abList = [];
  app.kit = kitOf(s);
  for (const a of s.sim.powers(p)) {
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

// Lyser knappen? Tända krafter, tidsbestämda krafter som verkar just nu, ett lagt märke och ett lyft block
const powerOn = (sim, p, a) => (a === 'phase' ? p.ghost > sim.time : a === 'mask' ? p.mask > sim.time : a === 'echo' ? sim.echoes.length > 0
  : a === 'recall' ? !!p.mark : a === 'carry' ? !!p.carry : !!ABILITIES[a].toggle && p[a]);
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
    heartChip(sim);
    return;
  }
  if (app.kit !== kitOf(s)) newKit(s);
  for (const ab of app.abBtns) {
    const info = ABILITIES[ab.a];
    const left = Math.max(0, (p.cd[ab.a] || 0) - sim.time);
    const frac = info.cooldown ? left / info.cooldown : 0;
    ab.cd.style.background = frac > 0 ? `conic-gradient(rgba(0,0,0,0.62) ${frac * 360}deg, transparent 0)` : '';
    ab.cdn.textContent = left > 0.05 ? Math.ceil(left) : '';
    ab.b.classList.toggle('on', powerOn(sim, p, ab.a));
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
  heartChip(sim);
}
// Hjärtana som ni delar på, och hur många försök som är kvar i världen i hårt läge
const HEART = '<svg viewBox="0 0 24 24"><path d="M12 20.5 3.8 12.4a5 5 0 0 1 7.1-7.1l1.1 1.1 1.1-1.1a5 5 0 0 1 7.1 7.1z"/></svg>';
function heartChip(sim) {
  const el = $('#hud-hearts'), hard = app.ref?.hard && isLive(app.ref), key = `${sim.hearts}/${sim.maxHearts}/${hard ? app.ref.lost : ''}`;
  el.hidden = !sim.maxHearts;
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  el.setAttribute('aria-label', `${sim.hearts} of ${sim.maxHearts} hearts left`);
  el.innerHTML = Array.from({ length: sim.maxHearts }, (_, i) => `<i class="${i < sim.hearts ? 'on' : ''}">${HEART}</i>`).join('') + (hard ? `<small>${triesLeft(app.ref.lost || 0)}</small>` : '');
}
// Hjärtana är slut: säg vad som händer nu, medan allt står stilla
function outCard() {
  const ref = app.ref, i = stageInfo(ref.stage), what = i.boss ? 'fight' : 'hall', el = $('#title-card'), left = CHANCES - (ref.lost || 0) - 1, hard = ref.hard && isLive(ref);
  el.className = 'big out';
  el.style.setProperty('--c', '#ff7a8a');
  el.innerHTML = `<small>Out of hearts</small><b>The ${hard && left <= 0 ? 'world' : what} starts over</b>${hard && left > 0 ? `<i>${triesLeft(CHANCES - left)} in this world</i>` : ''}`;
  el.hidden = true; void el.offsetWidth; el.hidden = false;
  clearTimeout(app.cardT);
  app.cardT = setTimeout(() => { el.hidden = true; }, 3600);
}
function shardChip(sim) {
  const el = $('#hud-shards');
  el.hidden = !sim.totalShards;
  el.textContent = `◆ ${sim.shards}/${sim.totalShards}`;
}

function setBanner(text) {
  app.banner = text;
  $('#banner').hidden = !text;
  $('#banner').textContent = text;
}

// ---------- Händelser från simuleringen ----------
const roleCol = (i) => (app.session?.sim.players[i]?.role === 'ask' ? COLORS.ask : COLORS.nova);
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
        toast(`${name(e.p)} ${(e.why === 'boss' && BOSS_DEATH[bossOf(s.sim)?.kind]) || DEATH[e.why] || 'fell'}.`, 'warn');
        // Den som kämpar länge med en boss får hela taktiken förklarad
        if (e.why === 'boss' && ++app.bossFalls % 5 === 3 && s.sim.scene.hint) toast(s.sim.scene.hint, 'tip');
        if (e.p === me) navigator.vibrate?.(120);
        if (e.hp !== undefined) {
          updateHud(true);
          const h = $('#hud-hearts'); h.classList.remove('hit'); void h.offsetWidth; h.classList.add('hit');
          if (e.hp === 1) toast('One heart left.', 'warn');
        }
        break;
      case 'out': outCard(); sfx('foeNo'); setBanner(''); break;
      case 'retry':
        renderer.newScene();
        if (!s.watch) { buildAbilities(); if (s.bot) buildBotBar(); }
        updateHud(true);
        if (e.asked) toast(s.sim.hearts < s.sim.maxHearts ? 'The level restarts. Lost hearts stay lost.' : 'The level restarts.');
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
      case 'toggle': renderer.addFx('ring', e.x, e.y, roleCol(e.p)); sfx(e.on ? 'toggleOn' : 'toggleOff'); break;
      case 'swap': case 'recall': case 'reel': case 'toss': case 'dash': {
        const c = e.t === 'swap' ? '#ffffff' : roleCol(e.t === 'recall' ? 0 : e.p);
        renderer.addTrail([[e.x, e.y], [e.x2, e.y2]], c, e.t === 'toss' || e.t === 'swap' ? 0.9 : 0);
        renderer.addFx('ring', e.x2, e.y2, c);
        if (e.t === 'swap') renderer.addFx('ring', e.x, e.y, c);
        sfx(e.t);
        break;
      }
      case 'echo': case 'mark': case 'phase': case 'mask': renderer.addFx('ring', e.x, e.y, e.t === 'mask' ? COLORS.ask : e.t === 'phase' ? '#bfe4ff' : COLORS.nova); sfx(e.t); break;
      case 'spark': renderer.addTrail(e.pts, '#ffe27a', 0); if (!e.hit) renderer.addFx('dust', ...e.pts[e.pts.length - 1]); sfx('spark'); break;
      case 'brazier': renderer.addFx('burst', e.x, e.y, '#ffb347'); sfx('brazier'); break;
      case 'smash': renderer.addFx('dust', e.x, e.y); renderer.addFx('burst', e.x, e.y, '#c9b79c'); sfx('smash'); break;
      case 'stomp': renderer.addFx('dust', e.x, e.y); renderer.addFx('ring', e.x, e.y, '#d9d2c0'); sfx('stomp'); break;
      case 'lift': renderer.addFx('dust', e.x, e.y); sfx('lift'); break;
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
          const sim = s.sim;
          app.ref = s.ref || app.ref;
          const stats = { ...sim.stats(), clean: !!s.ref && isClean(sim, s.ref) };
          cleared(app.ref, stats);
          const hasNext = app.ref?.type === 'quest' && app.ref.stage < LAST;
          setTimeout(() => showStory(app.test ? [] : sim.level.outro, 'outro', { stats, hasNext }), 700);
        }
        break;
      case 'crystal': renderer.addFx('ring', e.x, e.y, '#fff3cf'); sfx('crystal'); break;
      case 'cut': renderer.addFx('burst', e.x, e.y, '#a98bff'); sfx('cut'); break;
      case 'bossWake': {
        const b = bossOf(s.sim);
        sfx('bossWake');
        if ($('#title-card').hidden) toast(b?.name || 'The Warden', 'boss'); // kortet visar redan namnet
        if (BOSS_TIPS[b?.kind]) toast(BOSS_TIPS[b.kind], 'tip');
        break;
      }
      case 'sever':
        renderer.addFx('burst', e.x, e.y, '#ffd36b'); renderer.addFx('ring', e.x, e.y, '#ffd36b');
        sfx('sever'); navigator.vibrate?.([40, 40, 80]);
        break;
      case 'lash': sfx('lash'); for (const [x, y] of e.z || []) renderer.addFx('dust', x + 0.5, y + 0.5); break;
      case 'well': renderer.addFx('ring', e.x, e.y, '#8fe36b'); sfx('well'); break;
      case 'shatter': renderer.addFx('burst', e.x, e.y, '#dff6ff'); renderer.addFx('burst', e.x, e.y, '#8fd8ff'); sfx('shatter'); break;
      case 'clang': renderer.addFx('dust', e.x, e.y); sfx('clang'); toast('The crate goes straight through. Nova has to freeze it first.'); break;
      case 'sear': renderer.addFx('dust', e.x, e.y); if (performance.now() - (app.searT || 0) > 180) { app.searT = performance.now(); sfx('sear'); } break;
      case 'foeOpen': renderer.addFx('ring', e.x, e.y, '#ffe27a'); sfx('foeOpen'); break;
      case 'foeNo':
        renderer.addFx('dust', e.x, e.y);
        if (performance.now() - (app.noT || 0) > 900) { app.noT = performance.now(); sfx('clang'); toast('That did nothing. It has to be open first.'); }
        break;
      case 'chip': renderer.addFx(e.g ? 'ring' : 'dust', e.x, e.y, COLORS.ask); sfx(e.g ? 'clang' : 'chip'); break;
      case 'slam': renderer.addFx('dust', e.x, e.y); renderer.addFx('ring', e.x, e.y, '#d9d2c0'); sfx('stomp'); break;
      case 'lock': renderer.addFx('ring', e.x, e.y, '#ff5f6d'); sfx('lock'); break;
      case 'gulp': renderer.addFx('dust', e.x, e.y); sfx('gulp'); break;
      case 'face': renderer.addFx('ring', e.x, e.y, e.f ? COLORS.ask : COLORS.nova); sfx('veils'); break;
      case 'home': renderer.addFx('ring', e.x, e.y, '#ff6fa8'); sfx('home'); break;
      case 'faceFall':
        for (const [dx, dy] of [[0, 0], [-0.6, 0.3], [0.6, -0.3]]) renderer.addFx('burst', e.x + dx, e.y + dy, '#a98bff');
        renderer.addFx('ring', e.x, e.y, '#a98bff');
        sfx('sever'); navigator.vibrate?.([60, 40, 120]);
        toast(s.sim.act === s.sim.level.acts.length - 2 ? 'The last face breaks.' : 'The face breaks.', 'boss');
        { const f = $('#fade'); f.hidden = true; void f.offsetWidth; f.hidden = false; clearTimeout(app.fadeT); app.fadeT = setTimeout(() => { f.hidden = true; }, 3400); }
        break;
      case 'act': newAct(s); sfx('bossWake'); break;
      case 'bossDead':
        for (const [dx, dy] of [[0, 0], [-0.7, 0.3], [0.7, -0.3], [0, -0.8]]) renderer.addFx('burst', e.x + dx, e.y + dy, '#ffe9b0');
        renderer.addFx('ring', e.x, e.y, '#ffd36b');
        sfx('bossDead'); navigator.vibrate?.(250);
        toast('The way is open.', 'boss');
        break;
      default:
        if (['bolt', 'crystalOff', 'wake', 'bossAim', 'lantern', 'lever', 'mirror', 'plateOn', 'plateOff', 'doorOpen', 'doorClose', 'bridgeEnd', 'echoEnd'].includes(e.t)) sfx(e.t);
    }
  }
}

// Första gången man möter något nytt förklaras det med en mening, en enda gång
const TIPS = {
  socket: 'A plate with iron corners is too heavy for you. It needs a stone, a crate or a statue.',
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
  brittle: 'This wall is cracked. Ask can smash it.',
  pillar: 'When Ask stomps, raised pillars sink and sunken ones rise. Both of you can walk where a pillar is sunk.',
  linger: 'A plate with a dashed ring stays down for a moment after you step off. The ring shows how long.',
  brazier: 'A brazier is lit by Nova’s Spark. Without a gold frame it burns out after a while.',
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
    socket: () => has((e) => e.type === 'plate' && e.heavy),
    thread: () => sim.time > 1.5 && !!sim.threadLine(),
    linger: () => has((e) => e.type === 'plate' && e.linger > 0),
    crystal: () => has((e) => e.type === 'crystal'),
    shade: () => has((e) => e.type === 'shade' && sim.present(e)),
    boss: () => has((e) => e.type === 'boss' && !BOSS_TIPS[e.kind] && e.mode !== 'sleep' && e.mode !== 'dead'),
    shell: () => has((e) => e.type === 'boss' && !BOSS_TIPS[e.kind] && e.shut && e.mode !== 'sleep' && e.mode !== 'dead'),
    gold: () => has((e) => e.latch && (e.type === 'crystal' || e.type === 'door')),
    ice: () => has((e) => e.type === 'block' && sim.level.tiles.some((r) => r.includes('~'))),
    golem: () => has((e) => e.type === 'golem' && e.role === p.role),
  };
  for (const k of ['chime', 'dial', 'lamp', 'veil', 'crack', 'mist', 'portal', 'spike', 'brittle', 'pillar', 'brazier']) test[k] = () => has((e) => e.type === k);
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
  const q = d.kind === 'outro' && app.ref?.type === 'quest' ? stageInfo(app.ref.stage) : null;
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
    const left = q && !q.end ? HALLS - q.h : 0, w = q && WORLDS[q.world];
    $('#dlg-who').textContent = d.kind === 'hint' ? 'Hint' : q ? `Hall ${q.h} of ${HALLS} cleared` : 'Level complete';
    $('#dlg-text').textContent = d.kind === 'hint' ? d.text
      : !q ? 'Well done, you made it through the hall together!'
      : left ? `${left} ${left > 1 ? 'halls' : 'hall'} left in ${w.name}.`
      : `Only one door left. Behind it waits ${w.bossName}.`;
    $('#dlg-text').className = d.kind === 'hint' ? 'hint' : '';
  }
  $('#dlg-step').textContent = d.lines.length > 1 ? `${d.i + 1} / ${d.lines.length}` : '';
  $('#dlg-stats').hidden = !showStats;
  if (showStats) {
    const st = d.stats, all = q?.end && !app.tv ? run() : null;
    if (all && !d.sung) { d.sung = true; sfx('finale'); }
    $('#dlg-stats').innerHTML = all ? `${embers(STAGES)}<div><b>${fmtTime(all.time)}</b><small>Whole journey</small></div><div><b>${all.falls}</b><small>Falls</small></div><div><b>${all.shards}</b><small>Shards</small></div><div class="gold"><b>${WORLDS.filter((_, i) => isGold(all.clean, i)).length}/${WORLDS.length}</b><small>Gold flames${all.hard ? ', hard' : ''}</small></div>` :
      (q?.boss || q?.end ? embers(app.ref.stage + 1) : '') + `<div><b>${fmtTime(st.time)}</b><small>Time</small></div><div><b>${st.deaths}</b><small>Falls</small></div>` +
      (st.total ? `<div><b>${st.shards}/${st.total}</b><small>Shards</small></div>` : '') +
      (st.clean ? '<div class="gold"><b>✓</b><small>Never started over</small></div>' : '') +
      (q?.boss && !app.tv ? (isGold(run().clean, q.world) ? '<p class="gold">A gold flame! No hall in this world had to start over.</p>' : `<p>Gold flame: ${cleanIn(run().clean, q.world)} of ${PER} without starting over. Replay the rest from the map.</p>`) : '');
  }
  const btn = $('#dlg-next');
  btn.disabled = false;
  if (!atEnd) btn.textContent = 'Continue';
  else if (d.kind === 'intro') btn.textContent = 'We are ready!';
  else if (d.kind === 'hint') btn.textContent = 'Close';
  else btn.textContent = d.hasNext ? (q?.boss ? (q.world < WORLDS.length - 1 ? 'Next world' : 'Climb to the beacon') : q?.h === HALLS ? 'Face the boss' : 'Next hall') : app.test ? 'To the editor' : q?.end ? 'The end' : 'Done';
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
    if (d.kind === 'intro') { app.phase = 'play'; closeDialog(); titleCard(); }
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
  const select = async (stage) => {
    const res = await call(app.sock, 'room:select', { ref: refFor(stage) });
    if (!res.ok) status('#lb-status', res.error || 'Could not select the hall.', true);
  };
  const q = r.ref.type === 'quest';
  // Rollkorten visar krafterna i kapitlet som är valt
  const own = q ? powersAt(r.ref.stage) : null;
  for (const role of ['nova', 'ask']) $('#lb-pw-' + role).textContent = !own ? '' : own[role].length > POWERS_ALL ? 'A new power at every door' : own[role].map((a) => ABILITIES[a].name).join(' · ');
  // Värden väljer på sin egen karta. Medspelaren ser var resan börjar.
  questMap($('#lb-levels'), {
    run: r.host || !q ? run() : { ...r.ref },
    selected: q ? r.ref.stage : -1, disabled: !r.host, onPick: select,
    onNew: r.host ? () => restart(() => select(0)) : null,
    onMode: r.host ? (hard) => setMode(hard, () => select(0)) : null,
  });
  $('#lb-custom').disabled = $('#lb-custom-btn').disabled = !r.host;
  const both = r.players.every((p) => p && p.connected);
  $('#lb-start').disabled = !r.host || !both;
  $('#lb-swap').disabled = !both && !r.players[1 - r.you] ? false : false;
  let st;
  if (!both) st = 'Send the room code or the link to your partner.';
  else if (r.host) st = `You start in: ${r.ref.type === 'custom' ? 'custom level ' + r.ref.code + ' – ' : ''}${r.refName || ''}`;
  else st = `Waiting for ${r.players[1 - r.you]?.name || 'the host'} to start. You begin in: ${r.refName || ''}`;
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
function showSolo() {
  screen('solo');
  showSoloRole();
  const go = (stage) => { unlockAudio(); startQuest(refFor(stage)); };
  questMap($('#solo-levels'), { run: run(), onPick: go, onGo: go, onNew: () => restart(showSolo), onMode: (hard) => setMode(hard, showSolo) });
}
$('#m-solo').onclick = showSolo;
$('#m-help').onclick = () => screen('help');
// Hjälpen listar alla krafter, med samma ikoner som knapparna
for (const role of ['nova', 'ask']) $('#help-' + role).innerHTML = ROLE_ABILITIES[role].map((a) => `<li><i class="pw ${role}">${ICONS[a]}</i><span><b>${ABILITIES[a].name}</b> ${esc(ABILITIES[a].desc)}</span></li>`).join('');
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
  $('#ps-info').textContent = app.session.local ? 'Playing with a bot' : `Room ${app.room?.code || ''} · the game keeps running while the menu is open`;
  $('#ps-restart').textContent = app.session.local ? 'Restart level' : 'Vote to restart';
  $('#ps-view').hidden = app.session.local || !(app.room?.tv > 0);
  $('#ps-view').textContent = viewPref() === 'tv' ? 'Show the game on this phone' : 'Show the game on the TV only';
  $('#ps-update').hidden = !(updateReady() && app.session.local && app.ref?.type === 'quest');
  $('#scr-pause').hidden = false;
}
$('#ps-update').onclick = () => updateAndResume(app.ref);
$('#ps-resume').onclick = () => { $('#scr-pause').hidden = true; };
$('#ps-hint').onclick = () => {
  $('#scr-pause').hidden = true;
  const s = app.session, z = s?.sim.scene.zones, h = (z && s.player && z.hints[s.sim.zoneAt(s.player)]) || s?.sim.scene.hint;
  showStory([], 'hint', { text: h || 'No hint for this level. Talk to each other and experiment!' });
};
$('#ps-restart').onclick = () => {
  $('#scr-pause').hidden = true;
  if (app.session.local) app.session.restart();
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
  for (const a of s.sim.powers(s.sim.players[bot.i])) {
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
    ab.b.classList.toggle('on', powerOn(sim, p, ab.a));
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
const AIM_COLORS = { freeze: COLORS.ice, link: '#3dfc9a', magnet: '#ff6fa8', interact: '#ffffff', swap: '#ffffff', recall: COLORS.nova, spark: '#ffe27a', toss: COLORS.ask, dash: COLORS.ask, reel: COLORS.ask, carry: COLORS.ask, smash: '#ffd9a0', stomp: '#d9d2c0' };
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
    // Mot en vaken boss dras kameran mot den, men aldrig så långt att den egna figuren hamnar vid kanten
    const boss = sim.ents.find((e) => e.type === 'boss' && e.mode !== 'sleep' && e.mode !== 'dead');
    const pull = (from, to, view) => Math.max(-view, Math.min(view, (to - from) * 0.45)) + from;
    const focus = boss ? [pull(p.x, boss.px, (renderer.vw / renderer.ts) * 0.22), pull(p.y, boss.py, (renderer.vh / renderer.ts) * 0.2)] : [p.x, p.y];
    renderer.layout(sim, focus, { dt, inset: hudInset(), wide: !!boss });
    // Sikten för förmågorna visar vad som kommer att träffas
    const aims = [];
    app.targets = {};
    let bridgePreview = null;
    if (p.alive && playing) {
      const it = sim.interactTarget(p);
      if (it) aims.push({ x: it.x + 0.5, y: it.y + 0.5, color: AIM_COLORS.interact });
      for (const a of sim.powers(p)) {
        const ready = (p.cd[a] || 0) <= sim.time;
        if (a === 'bridge') { const t = sim.bridgeTiles(p); if (ready && t.length) { bridgePreview = t; app.targets.bridge = true; } continue; }
        if (!AIM_COLORS[a] || !ready) continue;
        const t = sim.aim(p, a);
        if (!t) continue;
        app.targets[a] = true;
        if (a === 'recall') continue; // märket syns redan på golvet
        const [x, y] = t.type ? sim.entPos(t) : t.role ? [t.x, t.y] : [t.x + 0.5, t.y + 0.5];
        // Kastet, rusningen och gnistan visar hela sin väg
        aims.push({ x, y, color: AIM_COLORS[a], path: a === 'spark' ? sim.sparkPath(p).pts : a === 'dash' ? [[p.x, p.y], [x, y]] : a === 'toss' ? [[sim.mate(p).x, sim.mate(p).y], [x, y]] : null });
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

// ---------- Ny version ----------
let hiddenAt = 0, told = false;
document.addEventListener('visibilitychange', () => { if (document.hidden) hiddenAt = Date.now(); });
const updateOpts = {
  idle: () => !app.session && !app.queued && (app.tv ? !app.room?.players.some(Boolean) : !app.room),
  onPending() {
    if (!app.session?.local || app.ref?.type !== 'quest') return;
    // Borta länge: börja om salen i den nya versionen. Annars byts versionen när salen är klar.
    if (hiddenAt && Date.now() - hiddenAt > 30 * 60e3 && app.phase !== 'outro' && canReload()) return updateAndResume(app.ref);
    if (!told) toast('A new version is ready. It loads when you finish this hall.', 'tip');
    told = true;
  },
};

// ---------- Start ----------
async function boot() {
  watchUpdates(updateOpts);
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
  let again = null;
  try { again = migrateRun(JSON.parse(takeSession('resume'))); } catch {}
  if (again?.type === 'quest') startQuest(again);
  const note = takeSession('note');
  if (note) status('#m-status', note);
  ensureNet().catch(() => {}); // anslut direkt så att kö-räknaren på Quick match syns
  const code = params.get('room') || params.get('rum');
  const bana = params.get('level') || params.get('bana');
  if (code) { $('#in-code').value = code.toUpperCase(); if (store.get('name', '')) joinRoom(code); else { status('#m-status', 'Enter your name and press Join.'); $('#in-name').focus(); } }
  else if (bana) createRoom({ type: 'custom', code: bana.toUpperCase() });
}
boot();
