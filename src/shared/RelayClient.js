export default class RelayClient {
  constructor() {
    this.ws = null;
    this.isConnected = false;
    this.establishmentCode = null;
    this.role = null;
    this.listeners = new Map();
    this._queue = [];
    this.relayUrl = 'ws://localhost:9876';
  }

  connect(role, establishmentCode, relayUrl) {
    if (relayUrl) this.relayUrl = relayUrl;
    this.role = role;
    this.establishmentCode = establishmentCode;

    this.ws = new WebSocket(this.relayUrl);

    this.ws.onopen = () => {
      this.isConnected = true;
      this._sendRaw({
        type: role === 'host' ? 'REGISTER_HOST' : 'REGISTER_GUEST',
        establishmentCode,
      });
      for (const msg of this._queue) {
        this._sendRaw(msg);
      }
      this._queue = [];
    };

    this.ws.onmessage = (e) => {
      try {
        const data = JSON.parse(e.data);
        this._emit(data.type || 'message', data);
      } catch {
        // ignore
      }
    };

    this.ws.onclose = () => {
      this.isConnected = false;
      this._emit('disconnected', {});
      setTimeout(() => {
        if (this.ws && this.ws.readyState === WebSocket.CLOSED) {
          this.connect(this.role, this.establishmentCode);
        }
      }, 2000);
    };

    this.ws.onerror = (err) => { console.warn('[RelayClient] WS error', err.message || err); };
  }

  disconnect() {
    if (this.ws) {
      this.ws.close();
      this.ws = null;
    }
    this.isConnected = false;
    this.establishmentCode = null;
    this.role = null;
    this.listeners.clear();
  }

  send(msg) {
    if (this.isConnected && this.ws && this.ws.readyState === WebSocket.OPEN) {
      this._sendRaw(msg);
    } else {
      this._queue.push(msg);
    }
  }

  _sendRaw(msg) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(msg));
    }
  }

  on(event, callback) {
    if (!this.listeners.has(event)) this.listeners.set(event, new Set());
    this.listeners.get(event).add(callback);
    return () => this.listeners.get(event)?.delete(callback);
  }

  off(event, callback) {
    this.listeners.get(event)?.delete(callback);
  }

  _emit(event, data) {
    const cbs = this.listeners.get(event);
    if (cbs) {
      for (const cb of cbs) cb(data);
    }
    const msgCbs = this.listeners.get('message');
    if (msgCbs) {
      for (const cb of msgCbs) cb(data);
    }
  }
}