const { WebSocketServer } = require('ws');
const fs = require('fs');
const path = require('path');
const os = require('os');

const PORT = parseInt(process.env.RELAY_PORT, 10) || 9876;
const wss = new WebSocketServer({ port: PORT, host: '0.0.0.0' });

const DATA_DIR = path.join(__dirname, '../../data');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

function dataFile(code) {
  return path.join(DATA_DIR, `${code}.json`);
}

// Detect and print LAN IPs
const nets = os.networkInterfaces();
const ips = [];
for (const name of Object.keys(nets)) {
  for (const net of nets[name]) {
    if (net.family === 'IPv4' && !net.internal) {
      ips.push(net.address);
    }
  }
}
console.log(`[Relay] WebSocket server running on port ${PORT}`);
console.log(`[Relay] Data dir: ${DATA_DIR}`);
if (ips.length > 0) {
  console.log(`[Relay] LAN IPs: ${ips.join(', ')}`);
  console.log(`[Relay] Guests should connect to: ws://${ips[0]}:${PORT}`);
} else {
  console.log('[Relay] No LAN IP detected (guests may need to use the host IP manually)');
}

const hosts = new Map();
const guests = new Map();
const guestUsers = new Map(); // establishmentCode → Set of userCodes

function send(ws, data) {
  if (ws.readyState === 1) {
    ws.send(JSON.stringify(data));
  }
}

wss.on('connection', (ws) => {
  let role = null;
  let code = null;
  let userCode = null;

  ws.on('message', (raw) => {
    let msg;
    try {
      msg = JSON.parse(raw.toString());
    } catch {
      return;
    }

    if (!msg || !msg.type) return;

    // Track userCode for guest connections so we can notify the host on disconnect
    if (msg.payload && msg.payload.userCode) {
      userCode = msg.payload.userCode;
      if (role === 'guest' && code && userCode) {
        if (!guestUsers.has(code)) guestUsers.set(code, new Set());
        guestUsers.get(code).add(userCode);
      }
    }

    switch (msg.type) {
      case 'REGISTER_HOST': {
        role = 'host';
        code = msg.establishmentCode;
        if (!hosts.has(code)) hosts.set(code, new Set());
        hosts.get(code).add(ws);
        send(ws, { type: 'REGISTERED', role: 'host', establishmentCode: code });

        // Send saved data back to host on reconnect
        const saved = loadData(code);
        if (saved) {
          send(ws, { type: 'HOST_DATA_LOAD', payload: saved });
        }

        console.log(`[Relay] Host registered: ${code}`);
        break;
      }

      case 'REGISTER_GUEST': {
        role = 'guest';
        code = msg.establishmentCode;
        if (!guests.has(code)) guests.set(code, new Set());
        guests.get(code).add(ws);
        send(ws, { type: 'REGISTERED', role: 'guest', establishmentCode: code });
        console.log(`[Relay] Guest registered: ${code}`);
        break;
      }

      case 'SAVE_HOST_DATA': {
        if (role !== 'host' || !code) return;
        saveData(code, msg.payload);
        send(ws, { type: 'HOST_DATA_SAVED' });
        console.log(`[Relay] Host data saved: ${code}`);
        break;
      }

      case 'LOAD_HOST_DATA': {
        if (role !== 'host' || !code) return;
        const saved = loadData(code);
        send(ws, { type: 'HOST_DATA_LOAD', payload: saved || null });
        break;
      }

      case 'GET_CONNECTED_GUESTS': {
        if (role !== 'host' || !code) return;
        const connected = guestUsers.get(code);
        send(ws, { type: 'CONNECTED_GUESTS', payload: { userCodes: connected ? [...connected] : [] } });
        break;
      }

      default: {
        if (!role || !code) return;

        const forwarded = { ...msg, _from: role };

        if (role === 'guest') {
          // Guest → Host
          const hostSockets = hosts.get(code);
          if (hostSockets) {
            for (const h of hostSockets) {
              send(h, forwarded);
            }
          }
        } else if (role === 'host') {
          // Host → Guest (with _to targeting if present)
          const guestSockets = guests.get(code);
          if (guestSockets) {
            for (const g of guestSockets) {
              send(g, forwarded);
            }
          }
        }
        break;
      }
    }
  });

  ws.on('close', () => {
    if (role && code) {
      if (role === 'host' && hosts.has(code)) {
        hosts.get(code).delete(ws);
        if (hosts.get(code).size === 0) {
          hosts.delete(code);
          // Notify and disconnect all guests for this establishment
          const guestSockets = guests.get(code);
          if (guestSockets) {
            const shutdownMsg = { type: 'HOST_SHUTDOWN', _from: 'host' };
            for (const g of guestSockets) {
              send(g, shutdownMsg);
              g.close();
            }
            guests.delete(code);
          }
          if (guestUsers.has(code)) {
            guestUsers.delete(code);
          }
        }
      }
      if (role === 'guest' && guests.has(code)) {
        guests.get(code).delete(ws);
        if (guests.get(code).size === 0) guests.delete(code);

        if (userCode && guestUsers.has(code)) {
          guestUsers.get(code).delete(userCode);
          if (guestUsers.get(code).size === 0) guestUsers.delete(code);
        }

        // Notify host that this guest disconnected (handles silent disconnects)
        if (userCode) {
          const hostSockets = hosts.get(code);
          if (hostSockets) {
            const leaveMsg = { type: 'GUEST_LEAVE', payload: { userCode } };
            for (const h of hostSockets) {
              send(h, leaveMsg);
            }
          }
        }
      }
      console.log(`[Relay] ${role} disconnected: ${code}`);
    }
  });
});

function saveData(code, data) {
  try {
    fs.writeFileSync(dataFile(code), JSON.stringify(data, null, 2), 'utf-8');
    return true;
  } catch (e) {
    console.error(`[Relay] Failed to save data for ${code}:`, e.message);
    return false;
  }
}

function loadData(code) {
  try {
    const file = dataFile(code);
    if (fs.existsSync(file)) {
      return JSON.parse(fs.readFileSync(file, 'utf-8'));
    }
  } catch (e) {
    console.error(`[Relay] Failed to load data for ${code}:`, e.message);
  }
  return null;
}