'use strict';

/**
 * Modul Transformasi — Offline Windows Server (Zero-Dependency Node.js + Built-in SQLite)
 *
 * Requirements: Node.js >= 22.5 (tested on Node 24) with built-in `node:sqlite`.
 * Database file: ./data/modultransformasi.db (standard SQLite 3, inspectable via DBeaver / DB Browser for SQLite)
 *
 * Usage:
 *   node offline-server/server.js
 *   PORT=8080 HOST=0.0.0.0 node offline-server/server.js
 */

const http = require('node:http');
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { DatabaseSync } = require('node:sqlite');

const ROOT_DIR = path.resolve(__dirname, '..');
const DATA_DIR = path.join(ROOT_DIR, 'data');
const DB_PATH = process.env.MT_DB_PATH || path.join(DATA_DIR, 'modultransformasi.db');
const HOST = process.env.HOST || '0.0.0.0';
const PORT = Number(process.env.PORT || 8080);

// Default initial admin credentials (used only when auth_users is completely empty on first run)
const DEFAULT_BOOTSTRAP_EMAIL = (process.env.MT_INIT_EMAIL || 'superadmin@kemenkeu.go.id').toLowerCase();
const DEFAULT_BOOTSTRAP_PW = process.env.MT_INIT_PASSWORD || 'Transformasi#2026';

fs.mkdirSync(DATA_DIR, { recursive: true });

// ---------------------------------------------------------------------------
// 1. SQLite Database Initialization (Standard SQL tables for SQL clients)
// ---------------------------------------------------------------------------
const db = new DatabaseSync(DB_PATH);
db.exec('PRAGMA journal_mode = WAL;');
db.exec('PRAGMA synchronous = NORMAL;');
db.exec('PRAGMA foreign_keys = ON;');

db.exec(`
  CREATE TABLE IF NOT EXISTS auth_users (
    uid TEXT PRIMARY KEY,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT NOT NULL,
    salt TEXT NOT NULL,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    token TEXT PRIMARY KEY,
    uid TEXT NOT NULL,
    email TEXT NOT NULL,
    created_at TEXT NOT NULL,
    expires_at TEXT NOT NULL,
    FOREIGN KEY (uid) REFERENCES auth_users(uid) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS documents (
    collection TEXT NOT NULL,
    doc_id TEXT NOT NULL,
    data_json TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    updated_by TEXT DEFAULT '',
    PRIMARY KEY (collection, doc_id)
  );

  CREATE INDEX IF NOT EXISTS idx_documents_col ON documents(collection);
  CREATE INDEX IF NOT EXISTS idx_sessions_expires ON sessions(expires_at);
`);

function hashPassword(password, salt) {
  const s = salt || crypto.randomBytes(16).toString('hex');
  const hash = crypto.scryptSync(String(password), s, 64).toString('hex');
  return { salt: s, hash };
}

function verifyPassword(password, salt, expectedHash) {
  const { hash } = hashPassword(password, salt);
  const a = Buffer.from(hash, 'hex');
  const b = Buffer.from(expectedHash, 'hex');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

// Seed initial Superadmin auth account if no auth_users exist yet
(function seedInitialAuthIfEmpty() {
  const row = db.prepare('SELECT COUNT(*) AS cnt FROM auth_users').get();
  if (row.cnt === 0) {
    const now = new Date().toISOString();
    const uid = 'u_' + crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    const { salt, hash } = hashPassword(DEFAULT_BOOTSTRAP_PW);
    db.prepare(
      'INSERT INTO auth_users (uid, email, password_hash, salt, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(uid, DEFAULT_BOOTSTRAP_EMAIL, hash, salt, now, now);
    console.log('[MT-OFFLINE] Akun awal dibuat karena database masih kosong:');
    console.log(`             Email    : ${DEFAULT_BOOTSTRAP_EMAIL}`);
    console.log(`             Password : ${DEFAULT_BOOTSTRAP_PW}`);
    console.log('             Login dengan akun ini untuk bootstrap data awal sebagai Superadmin.');
  }
})();

// ---------------------------------------------------------------------------
// 2. Real-time SSE Broadcast (for multi-user live sync like Firestore onSnapshot)
// ---------------------------------------------------------------------------
const sseClients = new Set();

function broadcastChanges(collections) {
  if (!collections || !collections.length) return;
  const payload = `data: ${JSON.stringify({ type: 'change', collections: [...new Set(collections)], ts: Date.now() })}\n\n`;
  for (const res of sseClients) {
    try {
      res.write(payload);
    } catch (_) {
      sseClients.delete(res);
    }
  }
}

setInterval(() => {
  for (const res of sseClients) {
    try {
      res.write(': keepalive\n\n');
    } catch (_) {
      sseClients.delete(res);
    }
  }
}, 25000).unref();

// ---------------------------------------------------------------------------
// 3. Access Control (mirrors firestore.rules)
// ---------------------------------------------------------------------------
const ALLOWED_DATA_COLS = new Set([
  'programs', 'charters', 'tahap', 'projectRisks', 'projectStakeholders',
  'projectDecisions', 'wbs', 'bukti', 'ms', 'kwide', 'kwideLinks', 'risks',
  'crs', 'usul', 'sub', 'ind', 'sh', 'impl', 'jj', 'jjMod', 'pantau',
  'adopsi', 'tr', 'reviu', 'modMeta', 'psKka', 'log'
]);

const PMO_WRITE_COLS = new Set([
  'programs', 'charters', 'tahap', 'projectRisks', 'projectStakeholders',
  'projectDecisions', 'wbs', 'bukti', 'ms', 'kwide', 'kwideLinks', 'risks', 'crs'
]);

const CMO_WRITE_COLS = new Set([
  'sub', 'ind', 'impl', 'jj', 'jjMod', 'pantau', 'adopsi', 'tr', 'reviu', 'modMeta'
]);

function getDocRaw(col, id) {
  const row = db.prepare('SELECT data_json FROM documents WHERE collection = ? AND doc_id = ?').get(col, id);
  return row ? JSON.parse(row.data_json) : null;
}

function isDbEmpty() {
  return !getDocRaw('config', 'akses');
}

function getUserProfile(email) {
  if (!email) return null;
  return getDocRaw('users', email.toLowerCase());
}

function checkPermission(user, action, col, id, newData) {
  if (!user || !/@kemenkeu\.go\.id$/i.test(user.email)) {
    return { ok: false, code: 'permission-denied', message: 'Harus login dengan akun @kemenkeu.go.id.' };
  }
  const email = user.email.toLowerCase();
  const profile = getUserProfile(email);
  const aktif = !!(profile && profile.aktif === true);
  const role = profile ? profile.role : '';
  const hasRole = (roles) => aktif && roles.includes(role);

  if (col === 'users') {
    if (action === 'read') {
      if (aktif || id === email) return { ok: true };
      return { ok: false, code: 'permission-denied', message: 'Akses ditolak untuk membaca pengguna.' };
    }
    if (action === 'write') {
      const existing = getDocRaw('users', id);
      if (!existing) {
        if (hasRole(['SA']) || (isDbEmpty() && id === email && newData && newData.role === 'SA')) {
          return { ok: true };
        }
      } else {
        if (hasRole(['SA'])) return { ok: true };
        if (aktif && id === email && newData) {
          // Allow self-update of emailAlt only
          const changedKeys = Object.keys(newData).filter(
            (k) => JSON.stringify(newData[k]) !== JSON.stringify(existing[k])
          );
          if (changedKeys.length <= 1 && (changedKeys.length === 0 || changedKeys[0] === 'emailAlt')) {
            return { ok: true };
          }
        }
      }
      return { ok: false, code: 'permission-denied', message: 'Hanya Superadmin yang dapat mengubah data pengguna.' };
    }
    if (action === 'delete') {
      return hasRole(['SA'])
        ? { ok: true }
        : { ok: false, code: 'permission-denied', message: 'Hanya Superadmin yang dapat menghapus pengguna.' };
    }
  }

  if (col === 'config') {
    if (action === 'read') {
      if (aktif || id === 'akses') return { ok: true };
      return { ok: false, code: 'permission-denied', message: 'Akses konfigurasi ditolak.' };
    }
    return hasRole(['SA'])
      ? { ok: true }
      : { ok: false, code: 'permission-denied', message: 'Hanya Superadmin yang dapat mengubah konfigurasi.' };
  }

  if (col === 'files') {
    return aktif
      ? { ok: true }
      : { ok: false, code: 'permission-denied', message: 'Akun tidak aktif.' };
  }

  if (col === 'oneonone') {
    const pusatBaca = hasRole(['SA', 'PMOK', 'CMOK', 'KETUA', 'KAPUS', 'SEKPIM']);
    const pusatTulis = hasRole(['SA', 'PMOK', 'CMOK']);
    const milikUnit = (d) =>
      hasRole(['PMOU', 'CMOU']) && d && d.ownGrp === 'unit' && d.ownUnit === profile.unit;
    const milikTim = (d) =>
      hasRole(['TIM']) && d && d.ownGrp === 'tim' &&
      Array.isArray(d.ownMods) && Array.isArray(profile.modules) &&
      d.ownMods.some((m) => profile.modules.includes(m));
    const bacaTim = (d) =>
      hasRole(['TIM']) && d &&
      Array.isArray(d.modKeys) && Array.isArray(profile.modules) &&
      d.modKeys.some((m) => profile.modules.includes(m));

    if (action === 'read') {
      if (pusatBaca || (aktif && id === 'pub-tim')) return { ok: true };
      if (!id) return aktif ? { ok: true } : { ok: false, code: 'permission-denied', message: 'Akun tidak aktif.' };
      const existing = getDocRaw('oneonone', id);
      if (!existing || milikUnit(existing) || bacaTim(existing)) return { ok: true };
      return { ok: false, code: 'permission-denied', message: 'Akses oneonone ditolak.' };
    }
    const existing = getDocRaw('oneonone', id);
    if (action === 'write') {
      if (pusatTulis || (hasRole(['SEKPIM']) && id === 'cfg-agpim')) return { ok: true };
      if (!existing) {
        if (milikUnit(newData) || milikTim(newData)) return { ok: true };
      } else {
        if ((milikUnit(existing) && milikUnit(newData)) || (milikTim(existing) && milikTim(newData))) {
          return { ok: true };
        }
      }
      return { ok: false, code: 'permission-denied', message: 'Tidak berwenang menulis aktivitas ini.' };
    }
    if (action === 'delete') {
      if (pusatTulis || milikUnit(existing) || milikTim(existing)) return { ok: true };
      return { ok: false, code: 'permission-denied', message: 'Tidak berwenang menghapus aktivitas ini.' };
    }
  }

  if (ALLOWED_DATA_COLS.has(col)) {
    if (action === 'read') {
      return aktif ? { ok: true } : { ok: false, code: 'permission-denied', message: 'Akun tidak aktif.' };
    }
    if (col === 'log') {
      if (action === 'write' && !getDocRaw('log', id) && aktif) return { ok: true };
      return hasRole(['SA'])
        ? { ok: true }
        : { ok: false, code: 'permission-denied', message: 'Log tidak dapat diubah/dihapus.' };
    }
    if (col === 'psKka') {
      return hasRole(['SA', 'PMOK', 'CMOK'])
        ? { ok: true }
        : { ok: false, code: 'permission-denied', message: 'Hanya SA/PMOK/CMOK untuk psKka.' };
    }
    if (PMO_WRITE_COLS.has(col)) {
      return hasRole(['SA', 'PMOK', 'CMOK', 'PMOU'])
        ? { ok: true }
        : { ok: false, code: 'permission-denied', message: 'Tidak memiliki hak tulis PMO.' };
    }
    if (col === 'sh') {
      return hasRole(['SA', 'PMOK', 'CMOK', 'PMOU', 'CMOU', 'TIM'])
        ? { ok: true }
        : { ok: false, code: 'permission-denied', message: 'Tidak memiliki hak tulis stakeholder.' };
    }
    if (col === 'usul') {
      return hasRole(['SA', 'PMOK', 'CMOK', 'PMOU', 'CMOU'])
        ? { ok: true }
        : { ok: false, code: 'permission-denied', message: 'Tidak memiliki hak tulis usulan.' };
    }
    if (CMO_WRITE_COLS.has(col)) {
      return hasRole(['SA', 'PMOK', 'CMOK', 'CMOU', 'TIM'])
        ? { ok: true }
        : { ok: false, code: 'permission-denied', message: 'Tidak memiliki hak tulis CMO.' };
    }
  }

  return { ok: false, code: 'permission-denied', message: `Koleksi tidak diizinkan: ${col}` };
}

// ---------------------------------------------------------------------------
// 4. HTTP Helpers & Auth Middleware
// ---------------------------------------------------------------------------
const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.wasm': 'application/wasm',
  '.gz': 'application/gzip',
  '.txt': 'text/plain; charset=utf-8',
  '.md': 'text/markdown; charset=utf-8',
  '.xlsx': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  '.docx': 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  '.pdf': 'application/pdf'
};

function sendJson(res, status, data) {
  const body = JSON.stringify(data);
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store'
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 20 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > maxBytes) {
        reject(Object.assign(new Error('Payload terlalu besar'), { status: 413 }));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch (e) {
        reject(Object.assign(new Error('JSON tidak valid'), { status: 400 }));
      }
    });
    req.on('error', reject);
  });
}

function getSessionUser(req, urlObj) {
  let token = '';
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    token = authHeader.slice(7).trim();
  } else if (urlObj && urlObj.searchParams.get('token')) {
    token = urlObj.searchParams.get('token').trim();
  }
  if (!token) return null;
  const row = db.prepare('SELECT uid, email, expires_at FROM sessions WHERE token = ?').get(token);
  if (!row) return null;
  if (new Date(row.expires_at).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token = ?').run(token);
    return null;
  }
  return { uid: row.uid, email: row.email, token };
}

function createSession(uid, email) {
  const token = crypto.randomBytes(32).toString('hex');
  const now = new Date();
  const expires = new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000); // 7 days
  db.prepare(
    'INSERT INTO sessions (token, uid, email, created_at, expires_at) VALUES (?, ?, ?, ?, ?)'
  ).run(token, uid, email, now.toISOString(), expires.toISOString());
  return token;
}

// ---------------------------------------------------------------------------
// 5. Query Engine (supports where == / array-contains-any, orderBy, limit, startAfter)
// ---------------------------------------------------------------------------
function getNestedValue(obj, field) {
  if (!obj || typeof obj !== 'object') return undefined;
  return field.split('.').reduce((acc, k) => (acc && acc[k] !== undefined ? acc[k] : undefined), obj);
}

function queryCollection(col, opts = {}) {
  const rows = db.prepare('SELECT doc_id, data_json FROM documents WHERE collection = ?').all(col);
  let docs = rows.map((r) => ({ id: r.doc_id, data: JSON.parse(r.data_json) }));

  if (Array.isArray(opts.where)) {
    for (const w of opts.where) {
      const { field, op, value } = w;
      docs = docs.filter((d) => {
        const v = field === '__name__' ? d.id : getNestedValue(d.data, field);
        if (op === '==') return v === value;
        if (op === '!=') return v !== value;
        if (op === 'in') return Array.isArray(value) && value.includes(v);
        if (op === 'array-contains') return Array.isArray(v) && v.includes(value);
        if (op === 'array-contains-any') {
          return Array.isArray(v) && Array.isArray(value) && v.some((x) => value.includes(x));
        }
        return true;
      });
    }
  }

  if (Array.isArray(opts.orderBy) && opts.orderBy.length) {
    docs.sort((a, b) => {
      for (const o of opts.orderBy) {
        const av = o.field === '__name__' ? a.id : getNestedValue(a.data, o.field);
        const bv = o.field === '__name__' ? b.id : getNestedValue(b.data, o.field);
        const dir = o.dir === 'desc' ? -1 : 1;
        if (av === bv) continue;
        if (av === undefined || av === null) return 1 * dir;
        if (bv === undefined || bv === null) return -1 * dir;
        if (typeof av === 'number' && typeof bv === 'number') return (av - bv) * dir;
        return String(av).localeCompare(String(bv)) * dir;
      }
      return 0;
    });
  } else {
    docs.sort((a, b) => a.id.localeCompare(b.id));
  }

  if (opts.startAfter !== undefined && opts.startAfter !== null) {
    const cursor = opts.startAfter;
    const idx = docs.findIndex((d) => {
      if (opts.orderBy && opts.orderBy.length && opts.orderBy[0].field !== '__name__') {
        const v = getNestedValue(d.data, opts.orderBy[0].field);
        return v === cursor;
      }
      return d.id === cursor;
    });
    if (idx >= 0) {
      docs = docs.slice(idx + 1);
    } else if (!opts.orderBy || !opts.orderBy.length || opts.orderBy[0].field === '__name__') {
      docs = docs.filter((d) => d.id.localeCompare(String(cursor)) > 0);
    }
  }

  if (typeof opts.limit === 'number' && opts.limit > 0) {
    docs = docs.slice(0, opts.limit);
  }

  return docs;
}

// ---------------------------------------------------------------------------
// 6. API Router
// ---------------------------------------------------------------------------
async function handleApi(req, res, urlObj) {
  const pathname = urlObj.pathname;

  if (pathname === '/api/health' && req.method === 'GET') {
    const docCount = db.prepare('SELECT COUNT(*) AS cnt FROM documents').get().cnt;
    const userCount = db.prepare('SELECT COUNT(*) AS cnt FROM auth_users').get().cnt;
    return sendJson(res, 200, {
      ok: true,
      mode: 'sqlite-offline',
      dbPath: path.relative(ROOT_DIR, DB_PATH),
      documents: docCount,
      authUsers: userCount
    });
  }

  // --- Auth Endpoints ---
  if (pathname === '/api/auth/login' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    const userRow = db.prepare('SELECT * FROM auth_users WHERE email = ?').get(email);
    if (!userRow || !verifyPassword(password, userRow.salt, userRow.password_hash)) {
      return sendJson(res, 401, { code: 'auth/invalid-credential', message: 'Email atau kata sandi salah.' });
    }
    const token = createSession(userRow.uid, userRow.email);
    return sendJson(res, 200, { uid: userRow.uid, email: userRow.email, token });
  }

  if (pathname === '/api/auth/logout' && req.method === 'POST') {
    const user = getSessionUser(req, urlObj);
    if (user) {
      db.prepare('DELETE FROM sessions WHERE token = ?').run(user.token);
    }
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/auth/me' && req.method === 'GET') {
    const user = getSessionUser(req, urlObj);
    if (!user) return sendJson(res, 200, { user: null });
    return sendJson(res, 200, { user: { uid: user.uid, email: user.email } });
  }

  if (pathname === '/api/auth/create-user' && req.method === 'POST') {
    const actor = getSessionUser(req, urlObj);
    const profile = actor ? getUserProfile(actor.email) : null;
    if (!actor || !profile || profile.role !== 'SA' || profile.aktif !== true) {
      return sendJson(res, 403, { code: 'permission-denied', message: 'Hanya Superadmin yang dapat membuat akun.' });
    }
    const body = await readJsonBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!email || !/@kemenkeu\.go\.id$/i.test(email)) {
      return sendJson(res, 400, { code: 'auth/invalid-email', message: 'Gunakan email @kemenkeu.go.id.' });
    }
    if (password.length < 6) {
      return sendJson(res, 400, { code: 'auth/weak-password', message: 'Kata sandi minimal 6 karakter.' });
    }
    const exists = db.prepare('SELECT uid FROM auth_users WHERE email = ?').get(email);
    if (exists) {
      return sendJson(res, 409, { code: 'auth/email-already-in-use', message: 'Akun sudah ada.' });
    }
    const now = new Date().toISOString();
    const uid = 'u_' + crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    const { salt, hash } = hashPassword(password);
    db.prepare(
      'INSERT INTO auth_users (uid, email, password_hash, salt, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(uid, email, hash, salt, now, now);
    return sendJson(res, 200, { uid, email });
  }

  if (pathname === '/api/auth/update-password' && req.method === 'POST') {
    const actor = getSessionUser(req, urlObj);
    if (!actor) return sendJson(res, 401, { code: 'unauthenticated', message: 'Belum login.' });
    const body = await readJsonBody(req);
    const password = String(body.password || '');
    if (password.length < 6) {
      return sendJson(res, 400, { code: 'auth/weak-password', message: 'Kata sandi minimal 6 karakter.' });
    }
    const now = new Date().toISOString();
    const { salt, hash } = hashPassword(password);
    db.prepare('UPDATE auth_users SET password_hash = ?, salt = ?, updated_at = ? WHERE uid = ?')
      .run(hash, salt, now, actor.uid);
    return sendJson(res, 200, { ok: true });
  }

  if (pathname === '/api/auth/admin-reset' && req.method === 'POST') {
    const actor = getSessionUser(req, urlObj);
    const profile = actor ? getUserProfile(actor.email) : null;
    if (!actor || !profile || profile.role !== 'SA' || profile.aktif !== true) {
      return sendJson(res, 403, { code: 'permission-denied', message: 'Hanya Superadmin yang dapat mereset akun.' });
    }
    const body = await readJsonBody(req);
    const email = String(body.email || '').trim().toLowerCase();
    const password = String(body.password || '');
    if (!email || password.length < 6) {
      return sendJson(res, 400, { code: 'invalid-argument', message: 'Email dan kata sandi baru wajib diisi.' });
    }
    const now = new Date().toISOString();
    const { salt, hash } = hashPassword(password);
    const existing = db.prepare('SELECT uid FROM auth_users WHERE email = ?').get(email);
    if (existing) {
      db.prepare('UPDATE auth_users SET password_hash = ?, salt = ?, updated_at = ? WHERE email = ?')
        .run(hash, salt, now, email);
      db.prepare('DELETE FROM sessions WHERE email = ?').run(email);
    } else {
      const uid = 'u_' + crypto.randomUUID().replace(/-/g, '').slice(0, 16);
      db.prepare(
        'INSERT INTO auth_users (uid, email, password_hash, salt, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?)'
      ).run(uid, email, hash, salt, now, now);
    }
    return sendJson(res, 200, { ok: true, email });
  }

  // --- SSE Real-time Events ---
  if (pathname === '/api/db/events' && req.method === 'GET') {
    const user = getSessionUser(req, urlObj);
    if (!user) return sendJson(res, 401, { code: 'unauthenticated', message: 'Belum login.' });
    res.writeHead(200, {
      'Content-Type': 'text/event-stream',
      'Cache-Control': 'no-cache',
      Connection: 'keep-alive'
    });
    res.write(`data: ${JSON.stringify({ type: 'connected', ts: Date.now() })}\n\n`);
    sseClients.add(res);
    req.on('close', () => sseClients.delete(res));
    return;
  }

  // --- Database Endpoints (require auth) ---
  const user = getSessionUser(req, urlObj);
  if (!user) {
    return sendJson(res, 401, { code: 'unauthenticated', message: 'Sesi tidak valid. Silakan login kembali.' });
  }

  // GET/PUT/DELETE /api/db/doc/:col/:id
  const docMatch = pathname.match(/^\/api\/db\/doc\/([^/]+)\/(.+)$/);
  if (docMatch) {
    const col = decodeURIComponent(docMatch[1]);
    const id = decodeURIComponent(docMatch[2]);

    if (req.method === 'GET') {
      const perm = checkPermission(user, 'read', col, id);
      if (!perm.ok) return sendJson(res, 403, perm);
      const data = getDocRaw(col, id);
      return sendJson(res, 200, { exists: data !== null, id, data });
    }

    if (req.method === 'PUT') {
      const body = await readJsonBody(req);
      const data = body.data;
      if (!data || typeof data !== 'object') {
        return sendJson(res, 400, { code: 'invalid-argument', message: 'Body data wajib berupa objek.' });
      }
      const perm = checkPermission(user, 'write', col, id, data);
      if (!perm.ok) return sendJson(res, 403, perm);
      const now = new Date().toISOString();
      db.prepare(
        `INSERT INTO documents (collection, doc_id, data_json, updated_at, updated_by)
         VALUES (?, ?, ?, ?, ?)
         ON CONFLICT(collection, doc_id) DO UPDATE SET
           data_json = excluded.data_json,
           updated_at = excluded.updated_at,
           updated_by = excluded.updated_by`
      ).run(col, id, JSON.stringify(data), now, user.email);
      broadcastChanges([col]);
      return sendJson(res, 200, { ok: true, id });
    }

    if (req.method === 'DELETE') {
      const perm = checkPermission(user, 'delete', col, id);
      if (!perm.ok) return sendJson(res, 403, perm);
      db.prepare('DELETE FROM documents WHERE collection = ? AND doc_id = ?').run(col, id);
      broadcastChanges([col]);
      return sendJson(res, 200, { ok: true, id });
    }
  }

  // POST /api/db/query/:col
  const queryMatch = pathname.match(/^\/api\/db\/query\/([^/]+)$/);
  if (queryMatch && req.method === 'POST') {
    const col = decodeURIComponent(queryMatch[1]);
    const perm = checkPermission(user, 'read', col, '');
    if (!perm.ok) return sendJson(res, 403, perm);
    const body = await readJsonBody(req);
    const docs = queryCollection(col, body);
    return sendJson(res, 200, { docs });
  }

  // POST /api/db/batch (atomic write/delete)
  if (pathname === '/api/db/batch' && req.method === 'POST') {
    const body = await readJsonBody(req);
    const ops = Array.isArray(body.ops) ? body.ops : [];
    for (const op of ops) {
      const action = op.type === 'delete' ? 'delete' : 'write';
      const perm = checkPermission(user, action, op.col, op.id, op.data);
      if (!perm.ok) return sendJson(res, 403, perm);
    }
    const now = new Date().toISOString();
    const touched = [];
    const upsert = db.prepare(
      `INSERT INTO documents (collection, doc_id, data_json, updated_at, updated_by)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(collection, doc_id) DO UPDATE SET
         data_json = excluded.data_json,
         updated_at = excluded.updated_at,
         updated_by = excluded.updated_by`
    );
    const del = db.prepare('DELETE FROM documents WHERE collection = ? AND doc_id = ?');

    db.exec('BEGIN IMMEDIATE');
    try {
      for (const op of ops) {
        if (op.type === 'delete') {
          del.run(op.col, op.id);
        } else {
          upsert.run(op.col, op.id, JSON.stringify(op.data), now, user.email);
        }
        touched.push(op.col);
      }
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
    broadcastChanges(touched);
    return sendJson(res, 200, { ok: true, count: ops.length });
  }

  return sendJson(res, 404, { code: 'not-found', message: 'Endpoint API tidak ditemukan.' });
}

// ---------------------------------------------------------------------------
// 7. Static File Server (with automatic local-shim injection on HTML entrypoints)
// ---------------------------------------------------------------------------
function serveStatic(req, res, urlObj) {
  let reqPath = decodeURIComponent(urlObj.pathname);
  if (reqPath === '/') reqPath = '/index.html';

  const safePath = path.normalize(path.join(ROOT_DIR, reqPath));
  if (!safePath.startsWith(ROOT_DIR)) {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  // Block direct download of SQLite database or server internals
  const rel = path.relative(ROOT_DIR, safePath).replace(/\\/g, '/');
  if (rel.startsWith('data/') || rel === 'offline-server/server.js') {
    res.writeHead(403);
    return res.end('Forbidden');
  }

  if (!fs.existsSync(safePath) || fs.statSync(safePath).isDirectory()) {
    res.writeHead(404);
    return res.end('Not Found');
  }

  const ext = path.extname(safePath).toLowerCase();
  const mime = MIME_TYPES[ext] || 'application/octet-stream';

  // Auto-inject local Firebase-to-SQLite shim at the very top of index.html / index2.html
  // (Note: index.html has no <head> tag at top; replacing <head> would match inside inline JS!)
  if (rel === 'index.html' || rel === 'index2.html') {
    let html = fs.readFileSync(safePath, 'utf8');
    const shimTag = '<script src="/offline-server/mt-local-firebase-shim.js"></script>';
    if (!html.includes('mt-local-firebase-shim.js')) {
      if (/^[\s\S]{0,300}<title>/i.test(html)) {
        html = html.replace(/<title>/i, shimTag + '\n<title>');
      } else {
        html = shimTag + '\n' + html;
      }
    }
    res.writeHead(200, { 'Content-Type': mime, 'Cache-Control': 'no-cache' });
    return res.end(html);
  }

  res.writeHead(200, {
    'Content-Type': mime,
    'Cache-Control': rel.startsWith('vendor/') ? 'public, max-age=86400' : 'no-cache'
  });
  fs.createReadStream(safePath).pipe(res);
}

// ---------------------------------------------------------------------------
// 8. Start Server
// ---------------------------------------------------------------------------
const server = http.createServer(async (req, res) => {
  try {
    const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
    if (urlObj.pathname.startsWith('/api/')) {
      await handleApi(req, res, urlObj);
    } else {
      serveStatic(req, res, urlObj);
    }
  } catch (err) {
    console.error('[MT-OFFLINE ERROR]', err);
    if (!res.headersSent) {
      sendJson(res, err.status || 500, {
        code: err.code || 'internal',
        message: err.message || 'Kesalahan internal server.'
      });
    }
  }
});

server.listen(PORT, HOST, () => {
  console.log('===============================================================');
  console.log(' Modul Transformasi — Server Offline (Node.js + SQLite)');
  console.log(` URL lokal   : http://localhost:${PORT}/`);
  console.log(` Database    : ${DB_PATH}`);
  console.log(' SQL Client  : Buka file .db di atas dengan DB Browser / DBeaver');
  console.log('===============================================================');
});
