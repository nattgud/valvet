// Valvets server: Socket.IO för spelet. Lokalt serverar den också klientfilerna.
//   npm start  →  http://localhost:3000
import fs from 'fs';
import path from 'path';
import http from 'http';
import { fileURLToPath } from 'url';
import express from 'express';
import { Server } from 'socket.io';
import { normalizeLevel } from '../shared/sim.js';
import { Lobby } from './lobby.js';
import { LevelStore } from './store.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const DATA_DIR = process.env.DATA_DIR || path.join(ROOT, 'data');

// Kampanjens banor läses in en gång vid start
const levelsDir = path.join(ROOT, 'shared', 'levels');
const campaignFile = JSON.parse(fs.readFileSync(path.join(levelsDir, 'campaign.json'), 'utf8'));
const campaign = campaignFile.acts.flatMap((a) => a.levels);
const levels = {};
for (const id of campaign) levels[id] = normalizeLevel(JSON.parse(fs.readFileSync(path.join(levelsDir, id + '.json'), 'utf8')));

const app = express();
app.disable('x-powered-by');
app.get('/health', (req, res) => res.json({ ok: true, rooms: lobby.rooms.size }));

// Utvecklingsläge: servera klienten direkt från projektet
const pub = path.join(ROOT, 'public');
if (fs.existsSync(pub)) {
  app.use(express.static(pub));
  app.use('/shared', express.static(path.join(ROOT, 'shared')));
  const vendor = path.join(ROOT, 'node_modules/socket.io-client/dist/socket.io.esm.min.js');
  app.get('/vendor/socket.io.esm.min.js', (req, res) => res.sendFile(vendor));
}

const server = http.createServer(app);
const io = new Server(server, { cors: { origin: true }, serveClient: false, pingInterval: 10000, pingTimeout: 8000, maxHttpBufferSize: 400000 });
const lobby = new Lobby(io, { campaign, levels, store: new LevelStore(DATA_DIR) });

server.listen(PORT, HOST, () => console.log(`Valvet multiplayer server on ${HOST}:${PORT} (${campaign.length} levels)`));
