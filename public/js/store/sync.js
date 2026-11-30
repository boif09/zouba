// Cola offline y sincronización (docs/design/03 §6).
// Todo lo que pasa en una sesión se guarda primero en IndexedDB y luego se envía en lotes idempotentes.
import { api, ApiError, OfflineError, SessionExpiredError } from '../api.js';
import { kvGet, kvSet, outboxAdd, outboxList, outboxDelete, outboxMarkError, putStates } from './idb.js';
import { stateKey } from '../../shared/planner.js';

const BATCH = 200;
let seq = Date.now();
let running = null;
let retryTimer = null;
let backoff = 5_000;
const listeners = new Set();
export const syncStatus = { blockedByLogin: false, offline: false, pending: 0, lastError: null };

export function onSyncChange(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
const emit = () => listeners.forEach((fn) => fn({ ...syncStatus }));

export async function deviceId() {
  let id = localStorage.getItem('zouba.device');
  if (!id) {
    id = `dev-${crypto.randomUUID()}`;
    localStorage.setItem('zouba.device', id);
  }
  return id;
}

// kind: 'review' | 'session' | 'mission'
export async function enqueue(owner, kind, payload) {
  await outboxAdd({ id: payload.id, owner, kind, payload, seq: seq++, createdAt: new Date().toISOString() });
  syncStatus.pending += 1;
  emit();
  schedule(500);
}

function schedule(ms) {
  clearTimeout(retryTimer);
  retryTimer = setTimeout(() => flush(currentOwner), ms);
}

let currentOwner = null;
let onRemoteState = () => {};
export function configureSync({ owner, onState }) {
  currentOwner = owner;
  onRemoteState = onState;
}

// Aplica filas autoritativas del servidor al estado local.
async function applyServer(owner, result) {
  const entries = (result.state || []).map((s) => [stateKey(s.unit_id, s.skill), { card: s.card, due: s.due, introduced_at: s.introduced_at, pending_voice: Boolean(s.pending_voice), rev: s.rev }]);
  if (entries.length) await putStates(owner, entries);
  if (result.missions?.length) {
    const missions = await kvGet(owner, 'missions', {});
    for (const m of result.missions) missions[m.mission_id] = { status: m.status, best_score: m.best_score, attempts: m.attempts, passed_at: m.passed_at };
    await kvSet(owner, 'missions', missions);
  }
  if (result.stamps?.length) {
    const stamps = await kvGet(owner, 'stamps', {});
    for (const s of result.stamps) stamps[s.stamp_id] = s.earned_at;
    await kvSet(owner, 'stamps', stamps);
  }
  if (result.recentSessions) await kvSet(owner, 'recentSessions', result.recentSessions);
  if (result.userRev != null) await kvSet(owner, 'userRev', Math.max(result.userRev, await kvGet(owner, 'userRev', 0)));
  onRemoteState(result);
}

function bodyFor(owner, device, items) {
  return {
    owner,
    deviceId: device,
    reviews: items.filter((i) => i.kind === 'review').map((i) => i.payload),
    sessions: items.filter((i) => i.kind === 'session').map((i) => i.payload),
    missions: items.filter((i) => i.kind === 'mission').map((i) => i.payload),
  };
}

// Devuelve false si hay que parar (sin red, sesión caducada…), true si se puede seguir.
async function isolateInvalid(owner, batch) {
  const device = await deviceId();
  for (const item of batch) {
    try {
      const result = await api('POST', '/sync', bodyFor(owner, device, [item]));
      await outboxDelete(result.accepted);
      await applyServer(owner, result);
    } catch (error) {
      if (error instanceof ApiError && error.status >= 400 && error.status < 500 && error.status !== 409) {
        await outboxMarkError(item.id, error.message);
        continue;
      }
      return false;
    }
  }
  return true;
}

export function flush(owner = currentOwner) {
  if (!owner) return Promise.resolve();
  running ??= (async () => {
    try {
      for (;;) {
        const items = await outboxList(owner);
        syncStatus.pending = items.filter((i) => !i.error).length;
        const batch = items.filter((i) => !i.error).slice(0, BATCH);
        if (!batch.length) break;
        const body = bodyFor(owner, await deviceId(), batch);
        try {
          const result = await api('POST', '/sync', body);
          await outboxDelete(result.accepted);
          await applyServer(owner, result);
          syncStatus.blockedByLogin = false;
          syncStatus.offline = false;
          backoff = 5_000;
        } catch (error) {
          if (error instanceof SessionExpiredError) {
            syncStatus.blockedByLogin = true; // no es un error del evento: esperar al login
            break;
          }
          if (error instanceof OfflineError || (error instanceof ApiError && error.status >= 500)) {
            syncStatus.offline = error instanceof OfflineError;
            schedule(backoff);
            backoff = Math.min(backoff * 2, 5 * 60_000);
            break;
          }
          if (error instanceof ApiError && error.status === 409 && error.body?.code === 'owner_mismatch') {
            break; // la cola es de otra persona: se queda guardada para cuando vuelva a entrar
          }
          // Otro 4xx: el servidor rechaza el lote entero. Se envía elemento a elemento para apartar
          // solo los inválidos y no perder los buenos (revisión de código).
          syncStatus.lastError = error.message;
          if (!(await isolateInvalid(owner, batch))) break;
        }
      }
    } finally {
      running = null;
      emit();
    }
  })();
  return running;
}

// Trae del servidor lo que haya cambiado (otro dispositivo) desde la última revisión conocida.
export async function pull(owner) {
  const since = await kvGet(owner, 'userRev', 0);
  const result = await api('GET', `/state?since=${since}`);
  await applyServer(owner, result);
  return result;
}

addEventListener('online', () => flush());
setInterval(() => flush(), 30_000);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') flush();
});
