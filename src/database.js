import { DatabaseSync } from 'node:sqlite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Cada migración se aplica una sola vez, en orden. PRAGMA user_version guarda la última aplicada.
// Nunca editar una migración ya desplegada: añadir una nueva al final.
// El contenido del curso NO vive aquí (son JSON estáticos): solo personas y progreso.
export const MIGRATIONS = [
  {
    version: 1,
    name: 'esquema inicial',
    sql: `
      CREATE TABLE users (
        id            INTEGER PRIMARY KEY,
        username      TEXT NOT NULL UNIQUE,
        display_name  TEXT NOT NULL,
        settings_json TEXT NOT NULL DEFAULT '{}',
        -- Contador monotónico: toda mutación visible lo incrementa y guarda su valor en la fila (rev).
        user_rev      INTEGER NOT NULL DEFAULT 0,
        created_at    TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
      );

      -- Fuente de verdad del aprendizaje: una fila por respuesta. Idempotente por id (UUID del cliente).
      CREATE TABLE review_log (
        id              TEXT PRIMARY KEY,
        user_id         INTEGER NOT NULL REFERENCES users(id),
        unit_id         TEXT NOT NULL,
        skill           TEXT NOT NULL CHECK (skill IN ('L','S','R','T','P')),
        exercise        TEXT NOT NULL,
        rating          INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 4),
        silent          INTEGER NOT NULL DEFAULT 0 CHECK (silent IN (0, 1)),
        response_ms     INTEGER,
        detail_json     TEXT,
        session_id      TEXT,
        device_id       TEXT NOT NULL,
        reviewed_at_raw TEXT NOT NULL,
        reviewed_at     TEXT NOT NULL,
        received_at     TEXT NOT NULL
      );
      CREATE INDEX ix_review_log_order ON review_log(user_id, unit_id, skill, reviewed_at, id);

      -- Caché derivada de review_log (solo habilidades con FSRS: L y S). Se puede reconstruir entera.
      CREATE TABLE skill_state (
        user_id       INTEGER NOT NULL REFERENCES users(id),
        unit_id       TEXT NOT NULL,
        skill         TEXT NOT NULL,
        card_json     TEXT NOT NULL,
        due           TEXT NOT NULL,
        introduced_at TEXT NOT NULL,
        pending_voice INTEGER NOT NULL DEFAULT 0,
        updated_at    TEXT NOT NULL,
        rev           INTEGER NOT NULL,
        PRIMARY KEY (user_id, unit_id, skill)
      );
      CREATE INDEX ix_skill_state_rev ON skill_state(user_id, rev);

      CREATE TABLE sessions (
        id          TEXT PRIMARY KEY,
        user_id     INTEGER NOT NULL REFERENCES users(id),
        started_at  TEXT NOT NULL,
        ended_at    TEXT,
        mode        TEXT NOT NULL,
        kind        TEXT NOT NULL DEFAULT 'daily',
        stats_json  TEXT,
        device_id   TEXT NOT NULL
      );
      CREATE INDEX ix_sessions_user ON sessions(user_id, started_at);

      CREATE TABLE mission_progress (
        user_id     INTEGER NOT NULL REFERENCES users(id),
        mission_id  TEXT NOT NULL,
        status      TEXT NOT NULL CHECK (status IN ('available','in_progress','passed','skipped')),
        best_score  REAL,
        attempts    INTEGER NOT NULL DEFAULT 0,
        passed_at   TEXT,
        rev         INTEGER NOT NULL,
        PRIMARY KEY (user_id, mission_id)
      );
      CREATE INDEX ix_mission_progress_rev ON mission_progress(user_id, rev);

      -- Eventos de misión ya aplicados (idempotencia del outbox).
      CREATE TABLE mission_events (
        id         TEXT PRIMARY KEY,
        user_id    INTEGER NOT NULL REFERENCES users(id),
        mission_id TEXT NOT NULL,
        applied_at TEXT NOT NULL
      );

      CREATE TABLE stamps (
        user_id   INTEGER NOT NULL REFERENCES users(id),
        stamp_id  TEXT NOT NULL,
        earned_at TEXT NOT NULL,
        rev       INTEGER NOT NULL,
        PRIMARY KEY (user_id, stamp_id)
      );
      CREATE INDEX ix_stamps_rev ON stamps(user_id, rev);
    `,
  },
];

export function openDatabase({ dbPath = process.env.DB_PATH || path.join(projectRoot, 'data', 'zouba.db') } = {}) {
  if (dbPath !== ':memory:') fs.mkdirSync(path.dirname(dbPath), { recursive: true });
  const db = new DatabaseSync(dbPath);
  db.exec('PRAGMA foreign_keys = ON;');
  if (dbPath !== ':memory:') db.exec('PRAGMA journal_mode = WAL;');
  db.exec('PRAGMA busy_timeout = 5000;');
  migrate(db);
  return db;
}

export function migrate(db, migrations = MIGRATIONS) {
  const current = Number(db.prepare('PRAGMA user_version').get().user_version);
  for (const migration of migrations) {
    if (migration.version <= current) continue;
    db.exec('BEGIN IMMEDIATE;');
    try {
      db.exec(migration.sql);
      db.exec(`PRAGMA user_version = ${Number(migration.version)};`);
      db.exec('COMMIT;');
    } catch (error) {
      db.exec('ROLLBACK;');
      throw new Error(`Falló la migración ${migration.version} (${migration.name}): ${error.message}`);
    }
  }
}

// Ejecuta fn dentro de una transacción (síncrona) y la deshace si lanza.
export function transaction(db, fn) {
  db.exec('BEGIN IMMEDIATE;');
  try {
    const result = fn();
    db.exec('COMMIT;');
    return result;
  } catch (error) {
    db.exec('ROLLBACK;');
    throw error;
  }
}
