
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const bodyParser = require('body-parser');
const ip = require('ip');
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');

let io;
let httpServer;
let masterDataPath;
let encryptionKey; // 32-byte hex key derived from accessKey

// ── RFC-1918 private IP ranges ───────────────────────────────────────────────
const PRIVATE_SUBNETS = [
  /^127\./,
  /^10\./,
  /^192\.168\./,
  /^172\.(1[6-9]|2\d|3[01])\./,
  /^::1$/,
];

function isPrivateIp(addr) {
  if (!addr) return false;
  const clean = addr.replace(/^::ffff:/, ''); // strip IPv6-mapped IPv4
  return PRIVATE_SUBNETS.some(re => re.test(clean));
}

// ── AES-256-GCM helpers ──────────────────────────────────────────────────────
function deriveKey(accessKey) {
  // Derive a 32-byte key from the accessKey using SHA-256
  return crypto.createHash('sha256').update(accessKey).digest('hex').slice(0, 64);
}

function encryptData(plainObj) {
  const json = JSON.stringify(plainObj);
  const iv = crypto.randomBytes(16);
  const cipher = crypto.createCipheriv('aes-256-gcm', Buffer.from(encryptionKey, 'hex'), iv);
  let enc = cipher.update(json, 'utf8', 'base64');
  enc += cipher.final('base64');
  const tag = cipher.getAuthTag().toString('base64');
  return JSON.stringify({ v: 1, iv: iv.toString('base64'), tag, data: enc });
}

function decryptData(raw) {
  try {
    const { iv, tag, data } = JSON.parse(raw);
    const decipher = crypto.createDecipheriv(
      'aes-256-gcm',
      Buffer.from(encryptionKey, 'hex'),
      Buffer.from(iv, 'base64')
    );
    decipher.setAuthTag(Buffer.from(tag, 'base64'));
    let dec = decipher.update(data, 'base64', 'utf8');
    dec += decipher.final('utf8');
    return JSON.parse(dec);
  } catch {
    // If decryption fails (e.g. first run, old plaintext file), return empty
    console.warn('[LAN] Master DB decryption failed — starting fresh.');
    return {};
  }
}

// ── Master DB I/O ────────────────────────────────────────────────────────────
const readMasterDB = () => {
  if (!fs.existsSync(masterDataPath)) return {};
  return decryptData(fs.readFileSync(masterDataPath, 'utf-8'));
};

// Write queue — prevents concurrent write races
let writeQueue = Promise.resolve();
const writeMasterDB = (data) => {
  writeQueue = writeQueue.then(() => {
    fs.writeFileSync(masterDataPath, encryptData(data));
  }).catch(err => console.error('[LAN] Write error:', err));
};

// ── Tables that only Admins may write ────────────────────────────────────────
const ADMIN_ONLY_TABLES = new Set(['users', 'appConfig']);

// ── Server lifecycle ─────────────────────────────────────────────────────────
function startServer(userDataPath, port = 4000, accessKey) {
  if (httpServer) return { ip: ip.address(), port, running: true };

  masterDataPath = path.join(userDataPath, 'lan_master_db.enc');
  encryptionKey = deriveKey(accessKey);

  // If an old plaintext file exists, migrate it
  const legacyPath = path.join(userDataPath, 'lan_master_db.json');
  if (fs.existsSync(legacyPath) && !fs.existsSync(masterDataPath)) {
    try {
      const old = JSON.parse(fs.readFileSync(legacyPath, 'utf-8'));
      fs.writeFileSync(masterDataPath, encryptData(old));
      fs.renameSync(legacyPath, `${legacyPath}.bak`);
      console.log('[LAN] Migrated plaintext master DB to encrypted format.');
    } catch { /* ignore */ }
  }

  if (!fs.existsSync(masterDataPath)) {
    fs.writeFileSync(masterDataPath, encryptData({}));
  }

  const app = express();

  // ── CORS — private subnets only ──────────────────────────────────────────
  app.use(cors({
    origin: (origin, callback) => {
      // Allow same-origin (no origin header) and private subnet origins
      if (!origin) return callback(null, true);
      try {
        const originIp = new URL(origin).hostname;
        if (isPrivateIp(originIp)) return callback(null, true);
      } catch { /* ignore */ }
      callback(new Error('CORS: origin not on private subnet'));
    },
    methods: ['GET', 'POST'],
  }));

  app.use(bodyParser.json({ limit: '50mb' }));

  // ── Bearer token middleware ───────────────────────────────────────────────
  app.use((req, res, next) => {
    const token = req.headers['authorization'];
    if (token !== `Bearer ${accessKey}`) {
      return res.status(401).json({ error: 'Unauthorized' });
    }
    next();
  });

  httpServer = http.createServer(app);

  io = new Server(httpServer, {
    cors: {
      origin: (origin, callback) => {
        if (!origin) return callback(null, true);
        try {
          const originIp = new URL(origin).hostname;
          if (isPrivateIp(originIp)) return callback(null, true);
        } catch { /* ignore */ }
        callback(new Error('Socket CORS: not a private subnet'));
      },
      methods: ['GET', 'POST'],
    },
  });

  // ── REST: Full sync pull (with optional delta `?since=ISO_DATE`) ─────────
  app.get('/api/sync/pull', (req, res) => {
    const db = readMasterDB();
    const since = req.query.since ? new Date(req.query.since) : null;

    if (!since) {
      return res.json(db);
    }

    // Return only records updated after `since`
    const delta = {};
    for (const [table, rows] of Object.entries(db)) {
      if (!Array.isArray(rows)) continue;
      const changed = rows.filter(r => r.updatedAt && new Date(r.updatedAt) > since);
      if (changed.length) delta[table] = changed;
    }
    res.json(delta);
  });

  // ── REST: Initial push — HOST LOOPBACK ONLY ───────────────────────────────
  app.post('/api/sync/init', (req, res) => {
    const remoteIp = req.socket.remoteAddress || '';
    const cleaned = remoteIp.replace(/^::ffff:/, '');
    if (cleaned !== '127.0.0.1' && cleaned !== '::1') {
      console.warn(`[LAN] Blocked /api/sync/init from non-loopback: ${remoteIp}`);
      return res.status(403).json({ error: 'Forbidden: init only allowed from host' });
    }
    writeMasterDB(req.body);
    res.json({ success: true });
  });

  // ── WebSocket ─────────────────────────────────────────────────────────────
  io.on('connection', (socket) => {
    // Validate access key
    if (socket.handshake.auth?.token !== accessKey) {
      socket.emit('auth_error', 'Invalid access key');
      socket.disconnect();
      return;
    }

    const clientRole = socket.handshake.auth?.role || 'Associate';
    const clientAddr = socket.handshake.address;
    if (!isPrivateIp(clientAddr)) {
      socket.emit('auth_error', 'Non-private IP rejected');
      socket.disconnect();
      return;
    }

    console.log(`[LAN] Client connected: ${socket.id} (${clientRole}) from ${clientAddr}`);

    socket.on('push_change', (change) => {
      // Role-based write guard
      if (ADMIN_ONLY_TABLES.has(change.table) && clientRole !== 'Admin') {
        console.warn(`[LAN] Blocked write to ${change.table} by role ${clientRole}`);
        return;
      }

      const db = readMasterDB();
      if (!db[change.table]) db[change.table] = [];

      if (change.action === 'delete') {
        db[change.table] = db[change.table].filter(item => item.id !== change.id);
      } else {
        const idx = db[change.table].findIndex(item => item.id === change.data.id);
        if (idx > -1) {
          db[change.table][idx] = change.data;
        } else {
          db[change.table].push(change.data);
        }
      }

      writeMasterDB(db);
      socket.broadcast.emit('pull_change', change);
    });

    socket.on('disconnect', () => {
      console.log(`[LAN] Client disconnected: ${socket.id}`);
    });
  });

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`[LAN] Server running on ${ip.address()}:${port} (encrypted storage)`);
  });

  return { ip: ip.address(), port, running: true };
}

function stopServer() {
  if (httpServer) {
    httpServer.close();
    httpServer = null;
  }
  if (io) {
    io.close();
    io = null;
  }
}

module.exports = { startServer, stopServer };
