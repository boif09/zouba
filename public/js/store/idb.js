// IndexedDB mínimo. Todo lo guardado lleva el usuario dueño (owner) para que dos personas
// puedan usar el mismo móvil sin mezclar progreso ni colas (docs/design/03 §6).
const DB_NAME = 'zouba';
const DB_VERSION = 1;
let dbPromise = null;

function open() {
  dbPromise ??= new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      db.createObjectStore('kv');                                     // clave "<owner>|<nombre>"
      db.createObjectStore('state', { keyPath: 'key' });              // "<owner>|<unidad>|<habilidad>"
      const outbox = db.createObjectStore('outbox', { keyPath: 'id' });
      outbox.createIndex('owner', 'owner');
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
  return dbPromise;
}

function done(tx) {
  return new Promise((resolve, reject) => {
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
    tx.onabort = () => reject(tx.error);
  });
}

function request(req) {
  return new Promise((resolve, reject) => {
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function kvGet(owner, name, fallback = null) {
  const db = await open();
  const value = await request(db.transaction('kv').objectStore('kv').get(`${owner}|${name}`));
  return value === undefined ? fallback : value;
}

export async function kvSet(owner, name, value) {
  const db = await open();
  const tx = db.transaction('kv', 'readwrite');
  tx.objectStore('kv').put(value, `${owner}|${name}`);
  return done(tx);
}

// Estado FSRS local: Map "<unidad>|<habilidad>" -> { card, due, introduced_at, pending_voice, rev }
export async function loadStates(owner) {
  const db = await open();
  const range = IDBKeyRange.bound(`${owner}|`, `${owner}|￿`);
  const rows = await request(db.transaction('state').objectStore('state').getAll(range));
  return new Map(rows.map((r) => [r.key.slice(owner.length + 1), r.value]));
}

export async function putStates(owner, entries) {
  const db = await open();
  const tx = db.transaction('state', 'readwrite');
  const store = tx.objectStore('state');
  for (const [key, value] of entries) store.put({ key: `${owner}|${key}`, value });
  return done(tx);
}

export async function outboxAdd(item) {
  const db = await open();
  const tx = db.transaction('outbox', 'readwrite');
  tx.objectStore('outbox').put(item);
  return done(tx);
}

export async function outboxList(owner) {
  const db = await open();
  const rows = await request(db.transaction('outbox').objectStore('outbox').index('owner').getAll(owner));
  return rows.sort((a, b) => a.seq - b.seq);
}

export async function outboxOwners() {
  const db = await open();
  const keys = await request(db.transaction('outbox').objectStore('outbox').index('owner').getAllKeys());
  const rows = await Promise.all(keys.map((k) => request(db.transaction('outbox').objectStore('outbox').get(k))));
  return [...new Set(rows.map((r) => r.owner))];
}

export async function outboxDelete(ids) {
  const db = await open();
  const tx = db.transaction('outbox', 'readwrite');
  const store = tx.objectStore('outbox');
  for (const id of ids) store.delete(id);
  return done(tx);
}

export async function outboxMarkError(id, error) {
  const db = await open();
  const tx = db.transaction('outbox', 'readwrite');
  const store = tx.objectStore('outbox');
  const item = await request(store.get(id));
  if (item) store.put({ ...item, error });
  return done(tx);
}

// «Empezar de cero»: borra el progreso local de una persona (estado, cola y datos guardados),
// salvo las claves indicadas (por defecto, sus ajustes).
export async function clearOwner(owner, { keep = ['settings'] } = {}) {
  const db = await open();
  const tx = db.transaction(['kv', 'state', 'outbox'], 'readwrite');
  const range = IDBKeyRange.bound(`${owner}|`, `${owner}|￿`);
  tx.objectStore('state').delete(range);
  const kv = tx.objectStore('kv');
  const keys = await request(kv.getAllKeys(range));
  for (const key of keys) if (!keep.includes(String(key).slice(owner.length + 1))) kv.delete(key);
  const outbox = tx.objectStore('outbox');
  for (const id of await request(outbox.index('owner').getAllKeys(owner))) outbox.delete(id);
  return done(tx);
}
