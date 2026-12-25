/* WebSocket client + server URL helpers for NATIONS.IO multiplayer rooms. */

export const PUBLIC_SERVER_URL = 'wss://nations-io-92sw.onrender.com/ws';

export function defaultServerUrl() {
  const p = new URLSearchParams(location.search);
  if (p.get('server')) return p.get('server');
  try {
    const saved = localStorage.getItem('nations.server');
    if (saved) return saved;
  } catch (e) { /* storage may be blocked */ }
  if (location.protocol === 'http:' || location.protocol === 'https:') {
    if (location.hostname.endsWith('github.io')) return PUBLIC_SERVER_URL;
    const proto = location.protocol === 'https:' ? 'wss:' : 'ws:';
    return `${proto}//${location.host}/ws`;
  }
  return '';
}

export function normalizeServerUrl(raw) {
  let s = String(raw || '').trim();
  if (!s) s = defaultServerUrl();
  if (!s) return '';
  if (s.startsWith('http://')) s = 'ws://' + s.slice(7);
  else if (s.startsWith('https://')) s = 'wss://' + s.slice(8);
  else if (!/^wss?:\/\//i.test(s)) {
    const local = /^(localhost|127\.0\.0\.1|\[::1\])(:|$)/i.test(s) || /^10\.|^192\.168\./.test(s);
    s = (local ? 'ws://' : 'wss://') + s;
  }
  return s;
}

export class NetClient {
  constructor(handlers = {}) {
    this.handlers = handlers;
    this.ws = null;
    this.connected = false;
    this.closedByUser = false;
    this.id = null;
  }

  connect(url, timeoutMs = 9000) {
    return new Promise((resolve, reject) => {
      if (!url) { reject(Object.assign(new Error('no server'), { code: 'server_unreachable' })); return; }
      let settled = false;
      let ws;
      try {
        ws = new WebSocket(url);
      } catch (err) {
        reject(Object.assign(new Error('bad url'), { code: 'server_unreachable' }));
        return;
      }
      this.ws = ws;
      this.closedByUser = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try { ws.close(); } catch (e) { /* ignore */ }
        reject(Object.assign(new Error('timeout'), { code: 'server_unreachable' }));
      }, timeoutMs);

      ws.onopen = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.connected = true;
        resolve();
      };
      ws.onmessage = (ev) => {
        let msg;
        try { msg = JSON.parse(ev.data); } catch (e) { return; }
        if (!msg || typeof msg !== 'object') return;
        if (msg.t === 'welcome') { this.id = msg.id; if (this.handlers.onWelcome) this.handlers.onWelcome(msg); return; }
        if (msg.t === 'room') { if (this.handlers.onRoom) this.handlers.onRoom(msg.room); return; }
        if (msg.t === 'snap') { if (this.handlers.onSnap) this.handlers.onSnap(msg); return; }
        if (msg.t === 'roundEnd') { if (this.handlers.onRoundEnd) this.handlers.onRoundEnd(msg); return; }
        if (msg.t === 'error') { if (this.handlers.onError) this.handlers.onError(msg.code || 'generic', msg); return; }
        if (msg.t === 'pong') return;
      };
      ws.onerror = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(Object.assign(new Error('connect failed'), { code: 'server_unreachable' }));
        }
      };
      ws.onclose = () => {
        const wasConnected = this.connected;
        this.connected = false;
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(Object.assign(new Error('connect failed'), { code: 'server_unreachable' }));
          return;
        }
        if (this.handlers.onClose && !this.closedByUser) {
          this.handlers.onClose(wasConnected ? 'connection_lost' : 'server_unreachable');
        }
      };
    });
  }

  send(obj) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try { this.ws.send(JSON.stringify(obj)); return true; } catch (e) { return false; }
    }
    return false;
  }

  close() {
    this.closedByUser = true;
    this.connected = false;
    if (this.ws) {
      try { this.ws.onclose = null; this.ws.onmessage = null; this.ws.onerror = null; this.ws.close(); } catch (e) { /* ignore */ }
      this.ws = null;
    }
  }
}
