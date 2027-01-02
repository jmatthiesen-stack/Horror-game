// Nachtwald: statischer Server + Lobby-Server (WebSocket) für Mehrspieler.
import http from 'node:http';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer } from 'ws';

const ROOT = path.dirname(fileURLToPath(import.meta.url));
const PUBLIC_DIR = path.join(ROOT, 'public');
const THREE_DIR = process.env.THREE_DIR || path.join(ROOT, 'node_modules', 'three');
const PORT = Number(process.env.PORT) || 8080;
const MAX_PLAYERS = 4;
const CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // ohne I, O, 0, 1 (leicht zu verwechseln)
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
};

// ---------- Dateien ausliefern ----------
const server = http.createServer(async (req, res) => {
  try {
    let pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname === '/') pathname = '/index.html';
    let base = PUBLIC_DIR;
    if (pathname.startsWith('/vendor/three/')) {
      base = THREE_DIR;
      pathname = pathname.slice('/vendor/three'.length);
    }
    const file = path.join(base, pathname);
    if (!file.startsWith(base + path.sep)) return res.writeHead(403).end('Forbidden');
    const data = await readFile(file);
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    res.end(data);
  } catch {
    res.writeHead(404).end('Not found');
  }
});

// ---------- Lobbys ----------
const lobbies = new Map();   // code -> lobby
const members = new Map();   // ws -> { id, code }
let nextId = 1;

const clampChapter = (c) => Math.min(10, Math.max(1, Number(c) || 1));
const cleanName = (n) => String(n || '').replace(/[<>]/g, '').trim().slice(0, 16) || 'Spieler';

function makeCode() {
  let code;
  do {
    code = '';
    for (let i = 0; i < 5; i++) code += CODE_CHARS[Math.floor(Math.random() * CODE_CHARS.length)];
  } while (lobbies.has(code));
  return code;
}

function send(ws, msg) {
  if (ws.readyState === 1) ws.send(JSON.stringify(msg));
}

function view(lobby) {
  return {
    code: lobby.code,
    hostId: lobby.hostId,
    chapter: lobby.chapter,
    started: lobby.started,
    players: [...lobby.players.values()].map((p) => ({ id: p.id, name: p.name })),
  };
}

function broadcast(lobby, msg, exceptId = null) {
  for (const p of lobby.players.values()) if (p.id !== exceptId) send(p.ws, msg);
}

function lobbyOf(ws) {
  const m = members.get(ws);
  return m ? lobbies.get(m.code) : null;
}

function addMember(ws, lobby, id, name) {
  lobby.players.set(id, { id, name: cleanName(name), ws });
  members.set(ws, { id, code: lobby.code });
  send(ws, { t: 'joined', id, lobby: view(lobby) });
  broadcast(lobby, { t: 'lobby', lobby: view(lobby) }, id);
}

function removeMember(ws) {
  const m = members.get(ws);
  if (!m) return;
  members.delete(ws);
  const lobby = lobbies.get(m.code);
  if (!lobby) return;
  lobby.players.delete(m.id);
  if (lobby.players.size === 0) {
    lobbies.delete(m.code);
    return;
  }
  if (lobby.hostId === m.id) lobby.hostId = lobby.players.keys().next().value; // neuer Host
  broadcast(lobby, { t: 'lobby', lobby: view(lobby) });
  broadcast(lobby, { t: 'left', id: m.id });
}

// ---------- WebSocket ----------
const wss = new WebSocketServer({ server, maxPayload: 64 * 1024 }); // große Nachrichten abweisen

wss.on('connection', (ws) => {
  const id = String(nextId++);

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }
    // null, Zahlen oder Listen würden sonst beim Zugriff auf msg.t den ganzen Server abstürzen lassen
    if (!msg || typeof msg !== 'object') return;
    const lobby = lobbyOf(ws);
    const isHost = !!lobby && lobby.hostId === id;

    switch (msg.t) {
      case 'create': {
        removeMember(ws);
        const code = makeCode();
        const created = { code, hostId: id, chapter: clampChapter(msg.chapter), started: false, players: new Map() };
        lobbies.set(code, created);
        addMember(ws, created, id, msg.name);
        break;
      }
      case 'join': {
        const code = String(msg.code || '').toUpperCase().replace(/[^A-Z0-9]/g, '');
        const target = lobbies.get(code);
        if (!target) return send(ws, { t: 'error', msg: 'Lobby nicht gefunden.' });
        if (target.started) return send(ws, { t: 'error', msg: 'Das Spiel läuft schon.' });
        if (target.players.size >= MAX_PLAYERS) return send(ws, { t: 'error', msg: 'Die Lobby ist voll.' });
        if (target === lobby) return; // schon in dieser Lobby
        removeMember(ws);
        addMember(ws, target, id, msg.name);
        break;
      }
      case 'chapter':
        if (lobby && isHost) {
          lobby.chapter = clampChapter(msg.chapter);
          broadcast(lobby, { t: 'lobby', lobby: view(lobby) });
        }
        break;
      case 'start':
        if (lobby && isHost && !lobby.started) {
          lobby.started = true;
          broadcast(lobby, { t: 'start', chapter: lobby.chapter });
        }
        break;
      case 'end':
        if (lobby && isHost && lobby.started) {
          lobby.started = false;
          broadcast(lobby, { t: 'end' });
        }
        break;
      case 'state': // Position/Zustand eines Spielers an alle anderen weiterreichen
        if (lobby && lobby.started) broadcast(lobby, { t: 'state', id, data: msg.data }, id);
        break;
      case 'enemy': // Gegner-Zustand kommt nur vom Host
        if (lobby && lobby.started && isHost) broadcast(lobby, { t: 'enemy', data: msg.data }, id);
        break;
      case 'leave':
        removeMember(ws);
        break;
    }
  });

  ws.on('close', () => removeMember(ws));
});

server.on('error', (e) => {
  // z. B. Port schon belegt: im Windows-Fenster als Meldung zeigen statt abzustürzen
  console.error('Serverfehler:', e.message);
  if (process.versions.electron) {
    import('electron').then(({ dialog, app }) => {
      dialog.showErrorBox('Nachtwald startet nicht', `Der Spielserver konnte nicht starten (Port ${PORT} belegt?).\n\n${e.message}`);
      app.quit();
    });
  } else {
    process.exit(1);
  }
});

server.listen(PORT, () => {
  console.log(`Nachtwald läuft auf http://localhost:${PORT}`);
});
