// Verbindung zum Server: Lobby, Spielstart, Zustände der Spieler und des Gegners.
export class Net {
  constructor(handlers) {
    this.h = handlers;
    this.ws = null;
    this.id = null;
    this.lobby = null;
    this.closing = false;
  }

  // serverUrl: leer = Server, von dem das Spiel geladen wurde; sonst z. B. "http://1.2.3.4:8787"
  connect(serverUrl = '') {
    return new Promise((resolve, reject) => {
      let target;
      if (serverUrl.trim()) {
        target = serverUrl.trim().replace(/^http/, 'ws').replace(/\/+$/, '');
      } else {
        const proto = location.protocol === 'https:' ? 'wss' : 'ws';
        target = `${proto}://${location.host}`;
      }
      let ws;
      try {
        ws = new WebSocket(target);
      } catch {
        return reject(new Error('Die Server-Adresse ist ungültig.'));
      }
      ws.onopen = () => {
        this.ws = ws;
        resolve();
      };
      ws.onerror = () => reject(new Error(`Kein Kontakt zum Server (${target}).`));
      ws.onclose = () => {
        const wasOpen = this.ws === ws;
        if (wasOpen) this.ws = null;
        if (wasOpen && !this.closing) this.h.onClose?.();
      };
      ws.onmessage = (e) => this.onMessage(JSON.parse(e.data));
    });
  }

  send(msg) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) this.ws.send(JSON.stringify(msg));
  }

  get isHost() {
    return !!this.lobby && this.lobby.hostId === this.id;
  }

  onMessage(m) {
    switch (m.t) {
      case 'joined':
        this.id = m.id;
        this.lobby = m.lobby;
        this.h.onLobby?.(m.lobby);
        break;
      case 'lobby':
        this.lobby = m.lobby;
        this.h.onLobby?.(m.lobby);
        break;
      case 'start': this.h.onStart?.(m.chapter); break;
      case 'end': this.h.onEnd?.(); break;
      case 'state': this.h.onState?.(m.id, m.data); break;
      case 'enemy': this.h.onEnemy?.(m.data); break;
      case 'left': this.h.onLeft?.(m.id); break;
      case 'error': this.h.onError?.(m.msg); break;
    }
  }

  close() {
    this.closing = true;
    const ws = this.ws;
    this.ws = null;
    this.lobby = null;
    ws?.close();
  }
}
