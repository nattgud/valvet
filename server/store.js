// Sparar spelarnas egna banor som JSON-filer, en fil per bana.
import fs from 'fs';
import path from 'path';
import { normalizeLevel, validateLevel } from '../shared/sim.js';

const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
export const randomCode = (n) => Array.from({ length: n }, () => ALPHABET[Math.floor(Math.random() * ALPHABET.length)]).join('');

const clean = (s, n) => String(s ?? '').replace(/[\u0000-\u001f]/g, ' ').trim().slice(0, n);

export class LevelStore {
  constructor(dir) {
    this.dir = path.join(dir, 'levels');
    fs.mkdirSync(this.dir, { recursive: true });
    this.indexFile = path.join(dir, 'levels-index.json');
    try { this.index = JSON.parse(fs.readFileSync(this.indexFile, 'utf8')); } catch { this.index = []; }
  }

  // Tar bort allt som inte hör till en bana och kontrollerar storlek och innehåll
  sanitize(raw) {
    const L = normalizeLevel(raw);
    const lines = (arr) => (Array.isArray(arr) ? arr : []).slice(0, 12).map((l) => ({
      who: ['nova', 'ask', 'story', 'vault'].includes(l?.who) ? l.who : 'story',
      text: clean(l?.text, 240),
    })).filter((l) => l.text);
    const entities = L.entities.map((e) => {
      const o = { type: e.type, x: e.x, y: e.y };
      for (const k of ['role', 'out', 'mode', 'dir', 'orient', 'name', 'grp', 'pair']) if (e[k] !== undefined) o[k] = clean(e[k], k === 'name' ? 24 : 12);
      for (const k of ['timer', 'rotating', 'charge', 'speed', 'linger', 'respawn', 'phase', 'hold', 'range', 'period', 'up']) if (e[k] !== undefined) o[k] = Math.max(0, Math.min(60, Number(e[k]) || 0));
      for (const k of ['invert', 'fixed', 'latch', 'on', 'fake', 'twin', 'heavy']) if (e[k] !== undefined) o[k] = !!e[k];
      for (const k of ['n', 'sym', 'goal']) if (e[k] !== undefined) o[k] = Math.max(0, Math.min(k === 'n' ? 8 : 3, Math.trunc(Number(e[k])) || 0));
      if (e.type === 'boss') {
        o.phases = (Array.isArray(e.phases) ? e.phases : []).slice(0, 6).map((p) => ({
          speed: Math.max(0.5, Math.min(4, Number(p?.speed) || 1.5)),
          ...(p?.dash ? { dash: Math.max(2, Math.min(20, Number(p.dash) || 5)) } : {}),
          ...(Array.isArray(p?.shield) && p.shield.length ? { shield: p.shield.slice(0, 2).map((n) => clean(n, 12)) } : {}),
        }));
        if (!o.phases.length) o.phases = [{ speed: 1.5 }];
        o.hold = Math.max(0.5, o.hold || 1.5);
      }
      for (const k of ['needs', 'off']) if (Array.isArray(e[k])) o[k] = e[k].slice(0, 8).map((n) => clean(n, 12)).filter(Boolean);
      if (Array.isArray(e.to)) o.to = [Math.trunc(e.to[0]) || 0, Math.trunc(e.to[1]) || 0];
      return o;
    });
    return {
      name: clean(L.name, 40) || 'Untitled level',
      author: clean(raw?.author, 24),
      width: L.width, height: L.height, tiles: L.tiles, entities,
      dark: L.dark, theme: L.theme, abilities: L.abilities, hint: clean(L.hint, 300),
      intro: lines(L.intro), outro: lines(L.outro),
    };
  }

  save(raw) {
    const level = this.sanitize(raw);
    const errs = validateLevel(level);
    if (errs.length) return { ok: false, errors: errs };
    let code;
    do code = randomCode(6); while (fs.existsSync(path.join(this.dir, code + '.json')));
    level.id = 'egen-' + code;
    level.code = code;
    level.created = new Date().toISOString();
    fs.writeFileSync(path.join(this.dir, code + '.json'), JSON.stringify(level));
    this.index.unshift({ code, name: level.name, author: level.author, w: level.width, h: level.height, created: level.created });
    this.index = this.index.slice(0, 500);
    fs.writeFileSync(this.indexFile, JSON.stringify(this.index));
    return { ok: true, code };
  }

  get(code) {
    code = clean(code, 8).toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(code)) return null;
    try { return JSON.parse(fs.readFileSync(path.join(this.dir, code + '.json'), 'utf8')); } catch { return null; }
  }

  list(n = 40) { return this.index.slice(0, n); }
}
