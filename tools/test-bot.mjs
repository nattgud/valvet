// Tests the bot partner: a scripted "human" plays every campaign level and gives the bot orders
// the way a real player would (ping tiles and blocks, ask for abilities). Levels without a
// hand-written script are converted automatically from the two-player solutions in solutions.mjs.
//   node tools/test-bot.mjs
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { play, convert } from './botplay.mjs';
import { SOLUTIONS, ent } from './solutions.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (id) => JSON.parse(fs.readFileSync(path.join(ROOT, 'shared/levels', id + '.json'), 'utf8'));
// [the human's role, script]. 0 = Nova, 1 = Ask.
const SCRIPTS = {
  '01-awakening': [
    [0, [['go', 3, 3], ['ping', 11, 1], ['bot', 'at', 11, 1], ['ping', 9, 3], ['bot', 'at', 9, 3], ['bot', 'interact'], ['both', 3, 7, 15, 7], ['wait', 0.2], ['exit', 8, 10]]],
    [1, [['ping', 3, 3], ['bot', 'at', 3, 3], ['go', 11, 1], ['go', 9, 3], ['act', 'interact'], ['both', 15, 7, 3, 7], ['wait', 0.2], ['exit', 10, 10]]],
  ],
  '02-corridor-of-darkness': [
    [0, [['act', 'lantern'], ['ping', 3, 5], ['bot', 'at', 3, 5], ['block', 3, 4], ['block', 3, 3], ['ping', 8, 3], ['bot', 'at', 8, 3], ['block', 9, 3], ['block', 10, 3],
      ['both', 14, 3, 13, 3], ['both', 17, 3, 15, 3], ['both', 17, 5, 17, 3], ['both', 20, 5, 17, 5], ['both', 20, 7, 19, 5], ['ping', 18, 7], ['bot', 'at', 18, 7],
      ['go', 13, 9], ['act', 'interact'], ['go', 20, 8], ['ping', 19, 7], ['bot', 'at', 19, 7], ['both', 17, 9, 20, 9], ['both', 14, 9, 16, 9], ['ping', 13, 10], ['bot', 'at', 13, 10], ['exit', 3, 9]]],
    [1, [['go', 3, 5], ['go', 3, 5], ['push', 'u', 2], ['go', 8, 3], ['push', 'r', 2],
      ['both', 13, 3, 14, 3], ['both', 15, 3, 17, 3], ['both', 17, 3, 17, 5], ['both', 17, 5, 20, 5], ['both', 19, 5, 20, 7], ['go', 18, 7],
      ['ping', 13, 9], ['bot', 'at', 13, 9], ['bot', 'interact'], ['ping', 20, 8], ['bot', 'at', 20, 8], ['go', 19, 7], ['both', 20, 9, 17, 9], ['both', 16, 9, 14, 9], ['go', 13, 10], ['exit', 4, 10]]],
  ],
  '03-hall-of-mirrors': [
    [0, [['ping', 8, 1], ['bot', 'at', 8, 1], ['block', 8, 2], ['block', 8, 3], ['both', 15, 5, 16, 5], ['both', 2, 11, 16, 11], ['act', 'interact'], ['go', 6, 11],
      ['until', (s) => ent(s, 'mirror', 10, 10).orient === '/' && ent(s, 'mirror', 10, 10).rotT < 0.3], ['act', 'freeze'], ['go', 14, 11],
      ['until', (s) => ent(s, 'door', 15, 12).open], ['both', 14, 14, 13, 14], ['bot', 'bridge'], ['both', 3, 14, 2, 14]]],
    [1, [['go', 8, 1], ['push', 'd', 2], ['both', 16, 5, 15, 5], ['both', 16, 11, 2, 11], ['bot', 'interact'], ['ping', 6, 11], ['bot', 'at', 6, 11],
      ['until', (s) => ent(s, 'mirror', 10, 10).orient === '/' && ent(s, 'mirror', 10, 10).rotT < 0.3], ['bot', 'freeze'], ['ping', 14, 11],
      ['until', (s) => ent(s, 'door', 15, 12).open], ['both', 13, 14, 14, 14], ['face', 'l'], ['act', 'bridge'], ['both', 2, 14, 3, 14]]],
  ],
  '04-the-heart': [
    [0, [['face', 'r'], ['until', (s) => { const e = ent(s, 'sentry'); return e.px < 8.5 && e.sd > 0; }], ['act', 'freeze'], ['both', 19, 2, 20, 2],
      ['ping', 21, 5], ['bot', 'at', 21, 5], ['bot', 'magnet'], ['wait', 1], ['ping', 19, 8], ['bot', 'at', 19, 8], ['wait', 1], ['bot', 'magnet'], ['wait', 1.2],
      ['until', (s) => ent(s, 'door', 18, 8).open], ['both', 12, 10, 11, 10], ['act', 'lantern'], ['bot', 'bridge'], ['go', 8, 10], ['act', 'link'], ['go', 9, 11], ['go', 9, 10],
      ['until', (s) => (s.players[1].cd.bridge || 0) < s.time], ['bot', 'bridge'], ['go', 12, 10], ['until', (s) => ent(s, 'door', 14, 12).open],
      ['both', 14, 13, 15, 13], ['go', 9, 13], ['face', 'l'], ['until', (s) => ent(s, 'mirror', 8, 13).orient === '\\' && ent(s, 'mirror', 8, 13).rotT < 0.3], ['act', 'freeze'],
      ['until', (s) => ent(s, 'door', 20, 14).open], ['both', 19, 13, 18, 13], ['both', 22, 14, 23, 14]]],
    [1, [['until', (s) => { const e = ent(s, 'sentry'); return e.px < 8.5 && e.sd > 0; }], ['bot', 'freeze'], ['both', 20, 2, 19, 2],
      ['go', 21, 5], ['face', 'd'], ['act', 'magnet'], ['wait', 1], ['go', 19, 8], ['wait', 1], ['face', 'r'], ['act', 'magnet'], ['wait', 1.2],
      ['until', (s) => ent(s, 'door', 18, 8).open], ['both', 11, 10, 12, 10], ['face', 'l'], ['act', 'bridge'], ['ping', 8, 10], ['bot', 'at', 8, 10], ['bot', 'link'],
      ['ping', 9, 11], ['bot', 'at', 9, 11], ['ping', 9, 10], ['bot', 'at', 9, 10],
      ['until', (s) => (s.players[1].cd.bridge || 0) < s.time], ['face', 'l'], ['act', 'bridge'], ['ping', 12, 10], ['bot', 'at', 12, 10], ['until', (s) => ent(s, 'door', 14, 12).open],
      ['both', 15, 13, 14, 13], ['ping', 9, 13], ['bot', 'at', 9, 13], ['until', (s) => Math.abs(s.ents.filter((e) => e.type === 'sentry').pop().px - 15) > 3 && ent(s, 'mirror', 8, 13).orient === '\\' && ent(s, 'mirror', 8, 13).rotT < 0.3], ['bot', 'freeze'],
      ['until', (s) => ent(s, 'door', 20, 14).open], ['both', 18, 13, 19, 13], ['both', 23, 14, 22, 14]]],
  ],
};

const campaign = JSON.parse(fs.readFileSync(path.join(ROOT, 'shared/levels/campaign.json'), 'utf8'));
for (const id of campaign.acts.flatMap((a) => a.levels)) {
  if (!SCRIPTS[id] && SOLUTIONS[id]) SCRIPTS[id] = [[0, convert(SOLUTIONS[id], 0)], [1, convert(SOLUTIONS[id], 1)]];
}

let failed = 0;
for (const [id, runs] of Object.entries(SCRIPTS)) {
  for (const [me, script] of runs) {
    const role = me === 0 ? 'Nova' : 'Ask ';
    try {
      const r = play(load(id), me, script);
      console.log(`OK   ${id}  you=${role}  ${r.time.toFixed(1)} s${r.said.length ? '  bot: ' + r.said.join(' | ') : ''}`);
    } catch (e) {
      failed++;
      console.log(`FAIL ${id}  you=${role}  ${e.message}`);
    }
  }
}
process.exit(failed ? 1 : 0);
