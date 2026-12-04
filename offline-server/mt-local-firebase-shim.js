/* Modul Transformasi — Local SQLite Adapter (Firebase Compat API Shim)
 * Automatically injected by offline-server/server.js.
 * Routes all FB.db and FB.auth calls to /api/db/* and /api/auth/* backed by SQLite.
 */
(function () {
  'use strict';

  const TOKEN_KEY = 'mt_offline_session_token';
  const getToken = () => {
    try { return localStorage.getItem(TOKEN_KEY) || ''; } catch (_) { return ''; }
  };
  const setToken = (t) => {
    try {
      if (t) localStorage.setItem(TOKEN_KEY, t);
      else localStorage.removeItem(TOKEN_KEY);
    } catch (_) {}
  };

  function makeErr(code, message) {
    const e = new Error(message || code || 'Kesalahan server lokal');
    e.code = code || 'unknown';
    return e;
  }

  async function apiFetch(path, opts) {
    const o = Object.assign({ method: 'GET', headers: {} }, opts || {});
    const token = getToken();
    if (token) o.headers.Authorization = 'Bearer ' + token;
    if (o.body && typeof o.body !== 'string') {
      o.headers['Content-Type'] = 'application/json';
      o.body = JSON.stringify(o.body);
    }
    let res;
    try {
      res = await fetch(path, o);
    } catch (e) {
      throw makeErr('unavailable', 'Tidak dapat menghubungi server lokal. Pastikan Node.js server berjalan.');
    }
    const text = await res.text();
    let json = {};
    try { json = text ? JSON.parse(text) : {}; } catch (_) {}
    if (!res.ok) {
      throw makeErr(json.code || (res.status === 403 ? 'permission-denied' : 'internal'), json.message || res.statusText);
    }
    return json;
  }

  // -------------------------------------------------------------------------
  // SSE Real-time Event Hub (for multi-user live sync)
  // -------------------------------------------------------------------------
  let sse = null;
  let sseReconnectTimer = null;
  const colListeners = new Map(); // collectionName -> Set<fn>

  function ensureSse() {
    if (sse || !getToken()) return;
    try {
      sse = new EventSource('/api/db/events?token=' + encodeURIComponent(getToken()));
      sse.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'change' && Array.isArray(msg.collections)) {
            msg.collections.forEach((col) => {
              const set = colListeners.get(col);
              if (set) set.forEach((fn) => { try { fn(); } catch (_) {} });
            });
          }
        } catch (_) {}
      };
      sse.onerror = () => {
        closeSse();
        if (getToken() && colListeners.size > 0) {
          clearTimeout(sseReconnectTimer);
          sseReconnectTimer = setTimeout(ensureSse, 3000);
        }
      };
    } catch (_) {}
  }

  function closeSse() {
    clearTimeout(sseReconnectTimer);
    if (sse) {
      try { sse.close(); } catch (_) {}
      sse = null;
    }
  }

  function subscribeCol(col, fn) {
    if (!colListeners.has(col)) colListeners.set(col, new Set());
    colListeners.get(col).add(fn);
    ensureSse();
    return () => {
      const set = colListeners.get(col);
      if (set) {
        set.delete(fn);
        if (set.size === 0) colListeners.delete(col);
      }
      if (colListeners.size === 0) closeSse();
    };
  }

  // -------------------------------------------------------------------------
  // Auth Compat Implementation
  // -------------------------------------------------------------------------
  let primaryUser = null;
  let authInitialized = false;
  let authInitPromise = null;
  const authListeners = new Set();

  function wrapUser(u) {
    if (!u) return null;
    return {
      uid: u.uid,
      email: u.email,
      async getIdToken() {
        return getToken();
      },
      async updatePassword(newPassword) {
        await apiFetch('/api/auth/update-password', {
          method: 'POST',
          body: { password: newPassword }
        });
      }
    };
  }

  function notifyAuth() {
    authListeners.forEach((cb) => {
      try { cb(primaryUser); } catch (_) {}
    });
  }

  async function initAuthOnce() {
    if (authInitialized) return primaryUser;
    if (!authInitPromise) {
      authInitPromise = (async () => {
        if (getToken()) {
          try {
            const res = await apiFetch('/api/auth/me');
            primaryUser = wrapUser(res.user);
            if (!primaryUser) setToken('');
          } catch (_) {
            primaryUser = null;
          }
        } else {
          primaryUser = null;
        }
        authInitialized = true;
        return primaryUser;
      })();
    }
    return authInitPromise;
  }

  function createAuthInstance(appName) {
    const isSecondary = appName !== '[DEFAULT]';
    return {
      get currentUser() {
        return isSecondary ? null : primaryUser;
      },
      onAuthStateChanged(cb) {
        if (isSecondary) {
          setTimeout(() => cb(null), 0);
          return () => {};
        }
        authListeners.add(cb);
        initAuthOnce().then(() => {
          if (authListeners.has(cb)) cb(primaryUser);
        });
        return () => authListeners.delete(cb);
      },
      async signInWithEmailAndPassword(email, password) {
        const res = await apiFetch('/api/auth/login', {
          method: 'POST',
          body: { email, password }
        });
        setToken(res.token);
        primaryUser = wrapUser({ uid: res.uid, email: res.email });
        authInitialized = true;
        ensureSse();
        notifyAuth();
        return { user: primaryUser };
      },
      async createUserWithEmailAndPassword(email, password) {
        // Used by Superadmin (often via secondary app 'sec') to create login accounts
        const res = await apiFetch('/api/auth/create-user', {
          method: 'POST',
          body: { email, password }
        });
        return { user: { uid: res.uid, email: res.email } };
      },
      async signOut() {
        if (isSecondary) return;
        try {
          if (getToken()) await apiFetch('/api/auth/logout', { method: 'POST' });
        } catch (_) {}
        closeSse();
        setToken('');
        primaryUser = null;
        authInitialized = true;
        notifyAuth();
      },
      async sendPasswordResetEmail() {
        throw makeErr(
          'auth/operation-not-allowed',
          'Mode offline tidak mengirim email. Hubungi Superadmin untuk reset kata sandi.'
        );
      }
    };
  }

  // -------------------------------------------------------------------------
  // Firestore Compat Implementation
  // -------------------------------------------------------------------------
  function makeDocSnap(id, data) {
    const exists = data !== null && data !== undefined;
    return {
      id,
      exists,
      metadata: { fromCache: false, hasPendingWrites: false },
      data() {
        return exists ? JSON.parse(JSON.stringify(data)) : undefined;
      }
    };
  }

  function makeQuerySnap(docsArr, prevMap) {
    const snaps = docsArr.map((d) => makeDocSnap(d.id, d.data));
    const changes = [];
    if (prevMap) {
      const nextMap = new Map(docsArr.map((d) => [d.id, JSON.stringify(d.data)]));
      docsArr.forEach((d, idx) => {
        const prev = prevMap.get(d.id);
        const cur = nextMap.get(d.id);
        if (prev === undefined) changes.push({ type: 'added', doc: snaps[idx] });
        else if (prev !== cur) changes.push({ type: 'modified', doc: snaps[idx] });
      });
      prevMap.forEach((raw, id) => {
        if (!nextMap.has(id)) {
          changes.push({ type: 'removed', doc: makeDocSnap(id, JSON.parse(raw)) });
        }
      });
    } else {
      snaps.forEach((s) => changes.push({ type: 'added', doc: s }));
    }
    return {
      docs: snaps,
      empty: snaps.length === 0,
      size: snaps.length,
      metadata: { fromCache: false, hasPendingWrites: false },
      forEach(cb) { snaps.forEach(cb); },
      docChanges() { return changes; }
    };
  }

  function createDocRef(col, id) {
    return {
      _col: col,
      id: String(id),
      async get() {
        const res = await apiFetch(
          '/api/db/doc/' + encodeURIComponent(col) + '/' + encodeURIComponent(id)
        );
        return makeDocSnap(String(id), res.exists ? res.data : null);
      },
      async set(data) {
        await apiFetch(
          '/api/db/doc/' + encodeURIComponent(col) + '/' + encodeURIComponent(id),
          { method: 'PUT', body: { data } }
        );
      },
      async delete() {
        await apiFetch(
          '/api/db/doc/' + encodeURIComponent(col) + '/' + encodeURIComponent(id),
          { method: 'DELETE' }
        );
      },
      onSnapshot(a, b, c) {
        const onNext = typeof a === 'function' ? a : b;
        const onErr = typeof a === 'function' ? b : c;
        let active = true;
        let lastJson = undefined;
        const fetchAndEmit = async () => {
          if (!active) return;
          try {
            const snap = await this.get();
            if (!active) return;
            const curJson = snap.exists ? JSON.stringify(snap.data()) : '__MISSING__';
            if (curJson !== lastJson) {
              lastJson = curJson;
              onNext(snap);
            }
          } catch (e) {
            if (active && onErr) onErr(e);
          }
        };
        fetchAndEmit();
        const unsubSse = subscribeCol(col, fetchAndEmit);
        return () => {
          active = false;
          unsubSse();
        };
      }
    };
  }

  function createQuery(col, spec) {
    const s = Object.assign({ where: [], orderBy: [], limit: null, startAfter: null }, spec || {});
    return {
      _col: col,
      doc(id) {
        return createDocRef(col, id);
      },
      where(field, op, value) {
        return createQuery(col, {
          ...s,
          where: [...s.where, { field, op, value }]
        });
      },
      orderBy(field, dir) {
        return createQuery(col, {
          ...s,
          orderBy: [...s.orderBy, { field, dir: dir || 'asc' }]
        });
      },
      limit(n) {
        return createQuery(col, { ...s, limit: n });
      },
      startAfter(cursor) {
        const val = cursor && typeof cursor === 'object' && 'id' in cursor ? cursor.id : cursor;
        return createQuery(col, { ...s, startAfter: val });
      },
      async get() {
        const res = await apiFetch('/api/db/query/' + encodeURIComponent(col), {
          method: 'POST',
          body: s
        });
        return makeQuerySnap(res.docs || [], null);
      },
      onSnapshot(a, b, c) {
        const onNext = typeof a === 'function' ? a : b;
        const onErr = typeof a === 'function' ? b : c;
        let active = true;
        let prevMap = null;
        let running = false;
        let queued = false;

        const fetchAndEmit = async () => {
          if (!active) return;
          if (running) { queued = true; return; }
          running = true;
          try {
            const res = await apiFetch('/api/db/query/' + encodeURIComponent(col), {
              method: 'POST',
              body: s
            });
            if (!active) return;
            const docs = res.docs || [];
            const snap = makeQuerySnap(docs, prevMap);
            const isFirst = prevMap === null;
            prevMap = new Map(docs.map((d) => [d.id, JSON.stringify(d.data)]));
            if (isFirst || snap.docChanges().length > 0) {
              onNext(snap);
            }
          } catch (e) {
            if (active && onErr) onErr(e);
          } finally {
            running = false;
            if (queued && active) {
              queued = false;
              fetchAndEmit();
            }
          }
        };

        fetchAndEmit();
        const unsubSse = subscribeCol(col, fetchAndEmit);
        return () => {
          active = false;
          unsubSse();
        };
      }
    };
  }

  function createFirestoreInstance() {
    return {
      collection(name) {
        return createQuery(name);
      },
      batch() {
        const ops = [];
        return {
          set(docRef, data) {
            ops.push({ type: 'set', col: docRef._col, id: docRef.id, data });
          },
          delete(docRef) {
            ops.push({ type: 'delete', col: docRef._col, id: docRef.id });
          },
          async commit() {
            if (!ops.length) return;
            await apiFetch('/api/db/batch', { method: 'POST', body: { ops } });
          }
        };
      },
      async runTransaction(updateFn) {
        const ops = [];
        const tx = {
          async get(docRef) {
            return await docRef.get();
          },
          set(docRef, data) {
            ops.push({ type: 'set', col: docRef._col, id: docRef.id, data });
          },
          delete(docRef) {
            ops.push({ type: 'delete', col: docRef._col, id: docRef.id });
          }
        };
        const result = await updateFn(tx);
        if (ops.length) {
          await apiFetch('/api/db/batch', { method: 'POST', body: { ops } });
        }
        return result;
      },
      async enablePersistence() { return; },
      async clearPersistence() { return; },
      async waitForPendingWrites() { return; }
    };
  }

  // -------------------------------------------------------------------------
  // Expose window.firebase compat global
  // -------------------------------------------------------------------------
  const apps = [];
  const defaultFirestore = createFirestoreInstance();
  const defaultAuth = createAuthInstance('[DEFAULT]');

  const firebaseShim = {
    apps,
    __isOfflineSqliteShim: true,
    initializeApp(cfg, name) {
      const appName = name || '[DEFAULT]';
      const existing = apps.find((a) => a.name === appName);
      if (existing) return existing;
      const authInst = appName === '[DEFAULT]' ? defaultAuth : createAuthInstance(appName);
      const app = {
        name: appName,
        options: cfg || {},
        auth() { return authInst; },
        firestore() { return defaultFirestore; }
      };
      apps.push(app);
      return app;
    },
    firestore: Object.assign(function () { return defaultFirestore; }, {
      FieldPath: {
        documentId() { return '__name__'; }
      }
    }),
    auth() { return defaultAuth; }
  };

  window.firebase = firebaseShim;
  window.__MT_OFFLINE_SQLITE__ = true;
})();
