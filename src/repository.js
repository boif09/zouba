import { transaction } from './database.js';
import { HttpError, badRequest, conflict } from './errors.js';
import { FSRS_SKILLS, normalizeReviewedAt, replay } from '../shared/srs.js';

const SKILLS = new Set(['L', 'S', 'R', 'T', 'P']);
const MODES = new Set(['voz', 'silencio', 'sin-audio']);
const SESSION_KINDS = new Set(['daily', 'extra', 'welcome-back', 'placement', 'boss', 'free']);
const MISSION_STATUS = new Set(['available', 'in_progress', 'passed', 'skipped']);
const ID = /^[A-Za-z0-9-]{8,64}$/;
const CONTENT_ID = /^[a-z0-9][a-z0-9._-]{0,79}$/;
const MAX_BATCH = 500;
const MAX_DETAIL = 4000;

const DEFAULT_SETTINGS = { minutes: 7, weekGoal: 4, defaultMode: 'voz', reminderTime: null };

function cleanSettings(input, current) {
  const next = { ...current };
  if ('minutes' in input) {
    if (![5, 7, 10, 15].includes(input.minutes)) throw badRequest('Los minutos deben ser 5, 7, 10 o 15.');
    next.minutes = input.minutes;
  }
  if ('weekGoal' in input) {
    if (!Number.isInteger(input.weekGoal) || input.weekGoal < 1 || input.weekGoal > 7) throw badRequest('El objetivo semanal va de 1 a 7 días.');
    next.weekGoal = input.weekGoal;
  }
  if ('defaultMode' in input) {
    if (!MODES.has(input.defaultMode)) throw badRequest('Modo no válido.');
    next.defaultMode = input.defaultMode;
  }
  if ('reminderTime' in input) {
    if (input.reminderTime !== null && !/^([01]\d|2[0-3]):[0-5]\d$/.test(input.reminderTime)) throw badRequest('Hora del aviso no válida (HH:MM).');
    next.reminderTime = input.reminderTime;
  }
  return next;
}

function isoOrThrow(value, field) {
  if (typeof value !== 'string' || !Number.isFinite(Date.parse(value))) throw badRequest(`${field} debe ser una fecha ISO.`);
  return new Date(value).toISOString();
}

function checkId(value, field) {
  if (typeof value !== 'string' || !ID.test(value)) throw badRequest(`${field} no es un identificador válido.`);
  return value;
}

function checkContentId(value, field) {
  if (typeof value !== 'string' || !CONTENT_ID.test(value)) throw badRequest(`${field} no es un identificador de contenido válido.`);
  return value;
}

export function createRepository(db, { now = () => new Date() } = {}) {
  const q = {
    userByName: db.prepare('SELECT * FROM users WHERE username = ?'),
    insertUser: db.prepare('INSERT INTO users (username, display_name, settings_json) VALUES (?, ?, ?)'),
    updateSettings: db.prepare('UPDATE users SET settings_json = ? WHERE id = ?'),
    bumpRev: db.prepare('UPDATE users SET user_rev = user_rev + 1 WHERE id = ? RETURNING user_rev'),
    userRev: db.prepare('SELECT user_rev FROM users WHERE id = ?'),
    insertLog: db.prepare(`INSERT INTO review_log
      (id, user_id, unit_id, skill, exercise, rating, silent, response_ms, detail_json, session_id, device_id, reviewed_at_raw, reviewed_at, received_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT(id) DO NOTHING`),
    logOwner: db.prepare('SELECT user_id FROM review_log WHERE id = ?'),
    logsForKey: db.prepare('SELECT id, skill, exercise, rating, silent, reviewed_at FROM review_log WHERE user_id = ? AND unit_id = ? AND skill = ?'),
    upsertState: db.prepare(`INSERT INTO skill_state (user_id, unit_id, skill, card_json, due, introduced_at, pending_voice, updated_at, rev)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, unit_id, skill) DO UPDATE SET card_json = excluded.card_json, due = excluded.due,
        introduced_at = excluded.introduced_at, pending_voice = excluded.pending_voice, updated_at = excluded.updated_at, rev = excluded.rev`),
    sessionOwner: db.prepare('SELECT user_id FROM sessions WHERE id = ?'),
    upsertSession: db.prepare(`INSERT INTO sessions (id, user_id, started_at, ended_at, mode, kind, stats_json, device_id)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(id) DO UPDATE SET ended_at = COALESCE(excluded.ended_at, sessions.ended_at), stats_json = COALESCE(excluded.stats_json, sessions.stats_json)`),
    missionEventSeen: db.prepare('SELECT user_id FROM mission_events WHERE id = ?'),
    insertMissionEvent: db.prepare('INSERT INTO mission_events (id, user_id, mission_id, applied_at) VALUES (?, ?, ?, ?)'),
    mission: db.prepare('SELECT * FROM mission_progress WHERE user_id = ? AND mission_id = ?'),
    upsertMission: db.prepare(`INSERT INTO mission_progress (user_id, mission_id, status, best_score, attempts, passed_at, rev)
      VALUES (?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT(user_id, mission_id) DO UPDATE SET status = excluded.status, best_score = excluded.best_score,
        attempts = excluded.attempts, passed_at = excluded.passed_at, rev = excluded.rev`),
    insertStamp: db.prepare('INSERT INTO stamps (user_id, stamp_id, earned_at, rev) VALUES (?, ?, ?, ?) ON CONFLICT DO NOTHING'),
    statesSince: db.prepare('SELECT unit_id, skill, card_json, due, introduced_at, pending_voice, rev FROM skill_state WHERE user_id = ? AND rev > ? ORDER BY rev'),
    missionsSince: db.prepare('SELECT mission_id, status, best_score, attempts, passed_at, rev FROM mission_progress WHERE user_id = ? AND rev > ? ORDER BY rev'),
    stampsSince: db.prepare('SELECT stamp_id, earned_at, rev FROM stamps WHERE user_id = ? AND rev > ? ORDER BY rev'),
    recentSessions: db.prepare('SELECT id, started_at, ended_at, mode, kind FROM sessions WHERE user_id = ? AND started_at >= ? ORDER BY started_at'),
    allLogs: db.prepare('SELECT * FROM review_log WHERE user_id = ? ORDER BY reviewed_at, id'),
    allSessions: db.prepare('SELECT * FROM sessions WHERE user_id = ? ORDER BY started_at'),
  };

  function ensureUser(username) {
    let row = q.userByName.get(username);
    if (!row) {
      const displayName = username.charAt(0).toUpperCase() + username.slice(1);
      q.insertUser.run(username, displayName, JSON.stringify(DEFAULT_SETTINGS));
      row = q.userByName.get(username);
    }
    return { ...row, settings: { ...DEFAULT_SETTINGS, ...JSON.parse(row.settings_json) } };
  }

  function updateSettings(user, input) {
    if (!input || typeof input !== 'object') throw badRequest('Ajustes no válidos.');
    const next = cleanSettings(input, user.settings);
    q.updateSettings.run(JSON.stringify(next), user.id);
    return next;
  }

  const nextRev = (userId) => Number(q.bumpRev.get(userId).user_rev);

  // Reproduce el historial de una (unidad, habilidad) y guarda su estado con una nueva revisión.
  function rebuildState(userId, unitId, skill, rev) {
    const result = replay(q.logsForKey.all(userId, unitId, skill));
    if (!result) return null;
    const updatedAt = now().toISOString();
    q.upsertState.run(userId, unitId, skill, JSON.stringify(result.card), result.due, result.introducedAt,
      result.pendingVoice ? 1 : 0, updatedAt, rev);
    return { unit_id: unitId, skill, card: result.card, due: result.due, introduced_at: result.introducedAt, pending_voice: result.pendingVoice, rev };
  }

  function validateReview(r) {
    if (!r || typeof r !== 'object') throw badRequest('Respuesta no válida.');
    const skill = r.skill;
    if (!SKILLS.has(skill)) throw badRequest('Habilidad no válida.');
    if (!Number.isInteger(r.rating) || r.rating < 1 || r.rating > 4) throw badRequest('Valoración no válida.');
    const detail = r.detail == null ? null : JSON.stringify(r.detail);
    if (detail && detail.length > MAX_DETAIL) throw badRequest('Detalle de respuesta demasiado grande.');
    return {
      id: checkId(r.id, 'id'),
      unitId: checkContentId(r.unitId, 'unitId'),
      skill,
      exercise: checkContentId(r.exercise, 'exercise'),
      rating: r.rating,
      silent: r.silent ? 1 : 0,
      responseMs: Number.isInteger(r.responseMs) && r.responseMs >= 0 ? Math.min(r.responseMs, 3_600_000) : null,
      detail,
      sessionId: r.sessionId == null ? null : checkId(r.sessionId, 'sessionId'),
      reviewedAt: isoOrThrow(r.reviewedAt, 'reviewedAt'),
    };
  }

  // Lote del outbox: respuestas, sesiones y eventos de misión. Todo idempotente por id.
  function sync(user, body) {
    if (!body || typeof body !== 'object') throw badRequest('Lote no válido.');
    if (body.owner !== user.username) {
      throw conflict('Este lote pertenece a otro usuario.', { code: 'owner_mismatch', owner: body.owner ?? null });
    }
    const deviceId = checkId(body.deviceId, 'deviceId');
    const reviews = Array.isArray(body.reviews) ? body.reviews : [];
    const sessions = Array.isArray(body.sessions) ? body.sessions : [];
    const missions = Array.isArray(body.missions) ? body.missions : [];
    if (reviews.length + sessions.length + missions.length > MAX_BATCH) throw new HttpError(413, 'Lote demasiado grande.');

    const cleanReviews = reviews.map(validateReview);
    const receivedAt = now().toISOString();

    return transaction(db, () => {
      const accepted = [];
      const affected = new Map();
      for (const r of cleanReviews) {
        const info = q.insertLog.run(r.id, user.id, r.unitId, r.skill, r.exercise, r.rating, r.silent, r.responseMs, r.detail,
          r.sessionId, deviceId, r.reviewedAt, normalizeReviewedAt(r.reviewedAt, receivedAt), receivedAt);
        accepted.push(r.id);
        if (info.changes === 0) {
          // Reenvío del outbox: ya estaba guardada (no cambia nada) salvo que el id sea de otra persona.
          const owner = q.logOwner.get(r.id);
          if (owner && owner.user_id !== user.id) throw conflict('Identificador de respuesta duplicado.');
          continue;
        }
        if (FSRS_SKILLS.has(r.skill)) affected.set(`${r.unitId}\u0000${r.skill}`, [r.unitId, r.skill]);
      }

      let rev = null;
      const bump = () => (rev ??= nextRev(user.id));
      const state = [];
      for (const [unitId, skill] of affected.values()) {
        const row = rebuildState(user.id, unitId, skill, bump());
        if (row) state.push(row);
      }

      for (const s of sessions) {
        const id = checkId(s.id, 'session.id');
        const owner = q.sessionOwner.get(id);
        if (owner && owner.user_id !== user.id) throw conflict('Identificador de sesión duplicado.');
        const mode = MODES.has(s.mode) ? s.mode : 'voz';
        const kind = SESSION_KINDS.has(s.kind) ? s.kind : 'daily';
        const stats = s.stats == null ? null : JSON.stringify(s.stats).slice(0, MAX_DETAIL);
        q.upsertSession.run(id, user.id, isoOrThrow(s.startedAt, 'session.startedAt'),
          s.endedAt ? isoOrThrow(s.endedAt, 'session.endedAt') : null, mode, kind, stats, deviceId);
        accepted.push(id);
      }

      const missionRows = [];
      const stampRows = [];
      for (const m of missions) {
        const id = checkId(m.id, 'mission.id');
        const seen = q.missionEventSeen.get(id);
        if (seen) {
          if (seen.user_id !== user.id) throw conflict('Identificador de evento duplicado.');
          accepted.push(id);
          continue;
        }
        const missionId = checkContentId(m.missionId, 'missionId');
        if (!MISSION_STATUS.has(m.status)) throw badRequest('Estado de misión no válido.');
        const at = isoOrThrow(m.at, 'mission.at');
        const prev = q.mission.get(user.id, missionId);
        const score = typeof m.score === 'number' && m.score >= 0 && m.score <= 1 ? m.score : null;
        const passed = prev?.status === 'passed' || m.status === 'passed';
        const scores = [prev?.best_score, score].filter((n) => n != null);
        const next = {
          status: passed ? 'passed' : m.status,
          best: scores.length ? Math.max(...scores) : null,
          attempts: (prev?.attempts ?? 0) + (m.attempt ? 1 : 0),
          passedAt: prev?.passed_at ?? (m.status === 'passed' ? at : null),
        };
        const r = bump();
        q.upsertMission.run(user.id, missionId, next.status, next.best, next.attempts, next.passedAt, r);
        q.insertMissionEvent.run(id, user.id, missionId, receivedAt);
        missionRows.push({ mission_id: missionId, status: next.status, best_score: next.best, attempts: next.attempts, passed_at: next.passedAt, rev: r });
        for (const stampId of Array.isArray(m.stamps) ? m.stamps : []) {
          const info = q.insertStamp.run(user.id, checkContentId(stampId, 'stamp'), at, r);
          if (info.changes) stampRows.push({ stamp_id: stampId, earned_at: at, rev: r });
        }
        accepted.push(id);
      }

      return { accepted, state, missions: missionRows, stamps: stampRows, userRev: Number(q.userRev.get(user.id).user_rev) };
    });
  }

  function getState(user, since = 0) {
    const from = Number.isInteger(since) && since >= 0 ? since : 0;
    const twoWeeksAgo = new Date(now().getTime() - 15 * 86_400_000).toISOString();
    return {
      userRev: Number(q.userRev.get(user.id).user_rev),
      state: q.statesSince.all(user.id, from).map((row) => ({ ...row, card: JSON.parse(row.card_json), card_json: undefined, pending_voice: Boolean(row.pending_voice) })),
      missions: q.missionsSince.all(user.id, from),
      stamps: q.stampsSince.all(user.id, from),
      recentSessions: q.recentSessions.all(user.id, twoWeeksAgo),
    };
  }

  function exportUser(user) {
    return {
      exportedAt: now().toISOString(),
      user: { username: user.username, settings: user.settings },
      reviews: q.allLogs.all(user.id).map(({ user_id, ...row }) => ({ ...row, detail: row.detail_json ? JSON.parse(row.detail_json) : null, detail_json: undefined })),
      sessions: q.allSessions.all(user.id).map(({ user_id, ...row }) => row),
      ...getState(user, 0),
    };
  }

  // «Empezar de cero»: borra todo el progreso de la persona (respuestas, estado, sesiones, misiones
  // y sellos). Se conservan el usuario y sus ajustes, y user_rev no retrocede: así ningún móvil
  // confunde un estado viejo con uno nuevo.
  const PROGRESS_TABLES = ['review_log', 'skill_state', 'sessions', 'mission_progress', 'mission_events', 'stamps'];
  const resetStmts = PROGRESS_TABLES.map((t) => db.prepare(`DELETE FROM ${t} WHERE user_id = ?`));
  function resetProgress(user) {
    return transaction(db, () => {
      const deleted = {};
      PROGRESS_TABLES.forEach((t, i) => { deleted[t] = Number(resetStmts[i].run(user.id).changes); });
      return { reset: true, deleted, userRev: nextRev(user.id) };
    });
  }

  return { ensureUser, updateSettings, sync, getState, exportUser, resetProgress };
}
