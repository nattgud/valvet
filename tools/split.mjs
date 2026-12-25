// Delar ett långsamt test på flera processer som kör samtidigt. Varje process får PART=0..n-1 och PARTS=n.
//   if (split(import.meta.url)) — huvudprocessen startar delarna och väntar, delarna får false och jobbar på
import { spawn } from 'child_process';
import os from 'os';
import { fileURLToPath } from 'url';

export const PART = +(process.env.PART || 0), PARTS = +(process.env.PARTS || 1);
export const mine = (i) => i % PARTS === PART;
export async function split(url, max = 8) {
  if (process.env.PARTS) return false;
  const n = Math.max(1, Math.min(max, os.cpus().length - 2)); // lämna två kärnor till resten av datorn
  const codes = await Promise.all(Array.from({ length: n }, (_, i) => new Promise((done) => {
    const c = spawn(process.execPath, [fileURLToPath(url), ...process.argv.slice(2)], { env: { ...process.env, PART: i, PARTS: n }, windowsHide: true });
    let out = '';
    c.stdout.on('data', (d) => { out += d; }); c.stderr.on('data', (d) => { out += d; });
    c.on('close', (code) => { process.stdout.write(out); done(code); });
  })));
  process.exit(codes.some((c) => c) ? 1 : 0);
}
