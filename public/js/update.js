// Håller spelet uppdaterat. En installerad app laddas aldrig om av sig själv: den ligger kvar i minnet
// och telefonen visar gärna en sparad sida. Därför frågar spelet själv efter version.json när det startar,
// när man kommer tillbaka till det och då och då, och laddar om så fort det går utan att störa.
import { VERSION } from './config.js';

const KEY = 'valvet.updated', EVERY = 5 * 60e3, AGAIN = 10 * 60e3;
const busy = () => /INPUT|TEXTAREA|SELECT/.test(document.activeElement?.tagName || '');
let pending = null, opts = { idle: () => true, onPending() {} }, last = 0, going = false;

export const updateReady = () => !!pending;

// Samma version försöks bara en gång per stund, så att en trög cache aldrig ger en evig omladdning
function tried(v) {
  try { const t = JSON.parse(sessionStorage.getItem(KEY)); return t?.v === v && Date.now() - t.at < AGAIN; } catch { return false; }
}

export const canReload = () => !!pending && !going && !tried(pending);

export async function reloadNow() {
  if (going) return;
  going = true;
  try { sessionStorage.setItem(KEY, JSON.stringify({ v: pending, at: Date.now() })); } catch {}
  // Byt ut den sparade sidan först. Alla andra filer har versionen i adressen.
  try { await Promise.race([fetch(location.href, { cache: 'reload' }), new Promise((r) => setTimeout(r, 4000))]); } catch {}
  location.reload();
}

// Laddar om nu om inget är igång, annars får spelet veta att det finns en ny version
export function applyUpdate() {
  if (!pending || going) return;
  if (!tried(pending) && !busy() && opts.idle()) reloadNow();
  else opts.onPending();
}

// Svaret får ta högst några sekunder. När telefonen vaknar är nätet ofta inte igång än och då görs nya försök.
async function newest() {
  const stop = new AbortController(), t = setTimeout(() => stop.abort(), 6000);
  try {
    const r = await fetch('version.json?t=' + Date.now(), { cache: 'no-store', signal: stop.signal });
    return r.ok ? (await r.json()).version || null : null;
  } catch { return null; } finally { clearTimeout(t); }
}

let timer = 0, running = false, fails = 0;
const later = (ms) => { clearTimeout(timer); timer = setTimeout(checkUpdate, ms); };

export async function checkUpdate() {
  if (VERSION === 'dev' || document.hidden || going) return; // dold: kollen görs när spelet syns igen
  if (running) return;
  const wait = last + 3000 - Date.now();
  if (wait > 0) return later(wait);
  running = true;
  const v = await newest();
  running = false;
  last = Date.now();
  fails = v ? 0 : fails + 1;
  later(v || fails > 5 ? EVERY : 2000 * fails);
  if (!v) return; // utan nät spelar man vidare på den version man har
  pending = v !== VERSION ? v : null;
  applyUpdate();
}

export function watchUpdates(o) {
  opts = { ...opts, ...o };
  const wake = () => { fails = 0; checkUpdate(); };
  document.addEventListener('visibilitychange', wake);
  window.addEventListener('focus', wake);
  window.addEventListener('pageshow', (e) => { if (e.persisted) wake(); });
  window.addEventListener('online', wake);
  document.addEventListener('focusout', () => setTimeout(applyUpdate, 300));
  setInterval(() => { if (Date.now() - last > EVERY * 1.5) checkUpdate(); }, 30e3); // om telefonen har sövt klockan
  return checkUpdate();
}
