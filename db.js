// Maǵlıwmatlar qatlamı: Firebase Realtime Database yamasa demo ushın yadtaǵı baza
import { CONFIG, loadConfig } from './config.js';

const FB = 'https://www.gstatic.com/firebasejs/10.12.2/';
export const DEMO = new URLSearchParams(location.search).has('demo');

let api = null;

async function firebaseStore() {
  await loadConfig();
  const { initializeApp } = await import(FB + 'firebase-app.js');
  const d = await import(FB + 'firebase-database.js');
  const app = initializeApp(CONFIG.firebase);
  const db = d.getDatabase(app);
  let offset = 0;
  d.onValue(d.ref(db, '.info/serverTimeOffset'), s => { offset = s.val() || 0; });
  const R = p => d.ref(db, p);
  return {
    now: () => Date.now() + offset,
    sub(path, cb) { return d.onValue(R(path), s => cb(s.val())); },
    async once(path) { return (await d.get(R(path))).val(); },
    set: (path, v) => d.set(R(path), v),
    patch: (path, v) => d.update(R(path), v),
    push: (path, v) => d.push(R(path), v),
    del: (path) => d.remove(R(path)),
    onLeave(path, v) { const od = d.onDisconnect(R(path)); return v === null ? od.remove() : od.set(v); },
    onChildAdded(path, cb) { return d.onChildAdded(R(path), s => cb(s.key, s.val())); },
    async tx(path, fn) {
      const r = await d.runTransaction(R(path), cur => { if (cur === null) return null; /* kesh bos — server mánisi menen qayta isleydi */ const v = fn(cur); return v === undefined ? undefined : v; }, { applyLocally: false });
      return { committed: r.committed, value: r.snapshot.val() };
    },
  };
}

// --- Demo: yadtaǵı baza (Firebase'siz kórip shıǵıw ushın) ---
function memoryStore() {
  const root = {}; const subs = new Set(); let pushN = 0;
  const parts = p => p.split('/').filter(Boolean);
  const getAt = p => parts(p).reduce((o, k) => (o == null ? undefined : o[k]), root);
  const clone = v => (v === undefined ? null : JSON.parse(JSON.stringify(v)));
  function setAt(p, v) {
    const ks = parts(p); let o = root;
    for (let i = 0; i < ks.length - 1; i++) { if (o[ks[i]] == null || typeof o[ks[i]] !== 'object') o[ks[i]] = {}; o = o[ks[i]]; }
    if (v === null || v === undefined) delete o[ks.at(-1)]; else o[ks.at(-1)] = clone(v);
  }
  function emit(p) {
    for (const s of subs) if (s.path.startsWith(p) || p.startsWith(s.path)) setTimeout(() => s.cb(clone(getAt(s.path))), 0);
  }
  return {
    now: () => Date.now(),
    sub(path, cb) { const s = { path, cb }; subs.add(s); setTimeout(() => cb(clone(getAt(path))), 0); return () => subs.delete(s); },
    async once(path) { return clone(getAt(path)); },
    async set(path, v) { setAt(path, v); emit(path); },
    async patch(path, obj) { for (const k in obj) setAt(path + '/' + k, obj[k]); emit(path); },
    async push(path, v) { const k = 'k' + (++pushN) + Date.now(); setAt(path + '/' + k, v); emit(path + '/' + k); return { key: k }; },
    async del(path) { setAt(path, null); emit(path); },
    onLeave() {},
    onChildAdded(path, cb) {
      const seen = new Set();
      return this.sub(path, v => { for (const k in (v || {})) if (!seen.has(k)) { seen.add(k); cb(k, v[k]); } });
    },
    async tx(path, fn) {
      const v = fn(clone(getAt(path)));
      if (v === undefined) return { committed: false, value: clone(getAt(path)) };
      setAt(path, v); emit(path); return { committed: true, value: clone(v) };
    },
  };
}

let pending = null;
export async function store() {
  if (api) return api;
  if (!pending) pending = (DEMO ? Promise.resolve(memoryStore()) : firebaseStore()).then(a => (api = a)).catch(e => { pending = null; throw e; });
  return pending;
}

// Cloudflare Worker'ge «waqıya bar» dep xabar beriw (bot birden juwap beriwi ushın)
export function ping() {
  if (DEMO || location.protocol === 'file:') return;
  try { fetch(new URL('api/tick', location.origin + '/'), { method: 'POST', keepalive: true }).catch(() => {}); } catch {}
}
