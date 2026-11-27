# 02 · Modelo de datos y API

> Estado: diseño (27/11/2026). Convenciones heredadas de **repartos-app** (la app más madura de la casa): ESM, `node:sqlite` síncrono, migraciones versionadas con `PRAGMA user_version`, usuario por cabecera `Remote-User` de Authelia, outbox idempotente por UUID, tests con `node --test`, `npm run check` con `node --check`, despliegue con PM2 y script con backup.

## 1. Estructura del proyecto

```
zouba/
  server.js                 arranque (rechaza DEV_REMOTE_USER en producción)
  src/
    app.js                  Express: rutas /api
    auth.js                 resolveUser(req) — copia del patrón de repartos
    database.js             DatabaseSync + MIGRATIONS[] + migrate()
    repository.js           consultas
    srs.js                  replay FSRS de review_log → estados
    ai.js                   proxy a Gemini (cuota propia, timeouts)
    push.js                 Web Push (recordatorio amable)
  shared/                   módulos puros usados por servidor y navegador
    fsrs/                   ts-fsrs (vendorizado, versión fijada)
    pinyin.js               normalizar, tonos número↔marca, comparar, pares mínimos
    numbers.js              número → hanzi según contexto (precio, teléfono…)
    match.js                corrector de intenciones de diálogo (conceptos)
    scheduler.js            elección de ítems para la sesión
  public/                   PWA (ver 03-cliente)
  content/src/              contenido fuente (ver 01-contenido)
  tools/                    scripts de pipeline (ver 04-pipeline)
  test/*.test.js
  ecosystem.config.cjs  deploy-zouba.sh  .env.example
```

`DB_PATH=/var/lib/zouba/zouba.db` (fuera del repo). `APP_USERS=xavi,judit`.

## 2. Tablas (SQLite)

El contenido **no** vive en la base de datos: son JSON estáticos versionados. La BD solo guarda personas y progreso, y referencia unidades por `unit_id`.

```sql
-- v1
CREATE TABLE users (
  id            INTEGER PRIMARY KEY,
  username      TEXT NOT NULL UNIQUE,          -- de Remote-User
  display_name  TEXT NOT NULL,
  settings_json TEXT NOT NULL DEFAULT '{}',    -- minutos objetivo, hora aviso, voz preferida, días/semana…
  created_at    TEXT NOT NULL DEFAULT (datetime('now'))
);

-- Fuente de verdad del aprendizaje: un evento por respuesta. Idempotente por id (UUID del cliente).
CREATE TABLE review_log (
  id            TEXT PRIMARY KEY,
  user_id       INTEGER NOT NULL REFERENCES users(id),
  unit_id       TEXT NOT NULL,
  skill         TEXT NOT NULL CHECK (skill IN ('L','S','R','T','P')),
  exercise      TEXT NOT NULL,                 -- tipo de ejercicio
  rating        INTEGER NOT NULL CHECK (rating BETWEEN 1 AND 4),  -- FSRS Again/Hard/Good/Easy
  silent        INTEGER NOT NULL DEFAULT 0,    -- respondido en modo silencioso (S*)
  response_ms   INTEGER,
  detail_json   TEXT,                          -- qué respondió, qué se reconoció, error de tono detectado…
  session_id    TEXT,
  device_id     TEXT NOT NULL,                 -- id aleatorio por instalación
  reviewed_at_raw TEXT NOT NULL,               -- hora del cliente tal cual (ISO)
  reviewed_at   TEXT NOT NULL,                 -- hora normalizada para ordenar (ver “Orden del replay”)
  received_at   TEXT NOT NULL DEFAULT (datetime('now'))
);
CREATE INDEX review_log_order ON review_log(user_id, unit_id, skill, reviewed_at, id);

-- Caché derivada de review_log (se puede reconstruir entera).
CREATE TABLE skill_state (
  user_id     INTEGER NOT NULL REFERENCES users(id),
  unit_id     TEXT NOT NULL,
  skill       TEXT NOT NULL,
  card_json   TEXT NOT NULL,                   -- estado ts-fsrs (due, stability, difficulty, reps, lapses, state…)
  due         TEXT NOT NULL,
  introduced_at TEXT NOT NULL,
  pending_voice INTEGER NOT NULL DEFAULT 0,    -- S respondido solo en silencio: pedir en voz alta cuando se pueda
  updated_at  TEXT NOT NULL,
  rev         INTEGER NOT NULL,                -- cursor de sincronización
  PRIMARY KEY (user_id, unit_id, skill)
);
CREATE INDEX skill_state_due ON skill_state(user_id, due);
CREATE INDEX skill_state_rev ON skill_state(user_id, rev);

CREATE TABLE sessions (
  id          TEXT PRIMARY KEY,                -- UUID del cliente
  user_id     INTEGER NOT NULL REFERENCES users(id),
  started_at  TEXT NOT NULL,
  ended_at    TEXT,
  mode        TEXT NOT NULL,                   -- 'voz' | 'silencio' | 'sin-audio'
  kind        TEXT NOT NULL DEFAULT 'daily',   -- daily | extra | welcome-back | placement | boss
  stats_json  TEXT
);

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

CREATE TABLE stamps (                          -- sellos del pasaporte
  user_id  INTEGER NOT NULL REFERENCES users(id),
  stamp_id TEXT NOT NULL,
  earned_at TEXT NOT NULL,
  rev      INTEGER NOT NULL,
  PRIMARY KEY (user_id, stamp_id)
);

CREATE TABLE push_subscriptions (
  user_id   INTEGER NOT NULL REFERENCES users(id),
  endpoint  TEXT PRIMARY KEY,
  keys_json TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE ai_usage (                        -- cuota propia para la capa gratuita de Gemini
  user_id INTEGER NOT NULL REFERENCES users(id),
  day     TEXT NOT NULL,
  calls   INTEGER NOT NULL DEFAULT 0,
  PRIMARY KEY (user_id, day)
);

CREATE TABLE meta (key TEXT PRIMARY KEY, value TEXT NOT NULL);
-- users.user_rev: contador monotónico por usuario. Toda mutación visible (skill_state, mission_progress, stamps)
-- incrementa user_rev en la misma transacción y guarda ese valor en la columna rev de la fila.
```

### Orden del replay (determinista)
- Clave de orden total: `(reviewed_at, id)`. El UUID desempata eventos con la misma hora.
- `reviewed_at` = `reviewed_at_raw` **acotada** a `[received_at − 30 días, received_at + 5 min]`: un reloj adelantado o una fecha absurda no reordenan el historial. Se conserva la hora original para depurar.
- Al aceptar un lote, `/api/sync` reproduce **todas** las claves (unidad, habilidad) afectadas y devuelve su estado autoritativo; el cliente **sustituye** su estado local por ese, recalcula el plan y, si cambió algo visible, lo dice con discreción (“repaso actualizado desde otro dispositivo”).

### Por qué `review_log` es la fuente de verdad
- Funciona **offline** y con **dos dispositivos**: cada dispositivo calcula FSRS localmente para seguir jugando, pero al sincronizar el servidor **reproduce** el historial de ese (unidad, habilidad) ordenado por `reviewed_at` y obtiene el estado definitivo. Llegar tarde o desordenado no corrompe nada.
- Permite **cambiar los parámetros de FSRS** más adelante (o reentrenarlos con vuestros datos) recalculando todo.
- Es lo que se exporta para el ciclo de “refresco de contenido” (yo genero variantes según vuestros fallos reales).
- Volumen: ~60 respuestas/día × 2 personas × 1 año ≈ 45.000 filas. Trivial para SQLite.

## 3. API

Todas bajo `/api`, JSON, usuario resuelto por `Remote-User` (solo desde loopback) con `APP_USERS` como lista permitida. Escrituras idempotentes por UUID.

| Método y ruta | Uso |
|---|---|
| `GET /api/health` | Para el script de despliegue |
| `GET /api/session` | `{ user, settings, contentVersion }`; crea el usuario si no existe |
| `PUT /api/settings` | Minutos objetivo, días/semana, hora del aviso, voz, modo por defecto |
| `GET /api/state?since=<user_rev>` | Filas de `skill_state`, `mission_progress` y `stamps` con `rev > since` (cada una con su `rev`) + `user_rev` actual + resumen semanal |
| `POST /api/sync` | Lote `{ owner, deviceId, reviews:[…], sessions:[…], missions:[…] }`. Si `owner` ≠ usuario de Authelia → `409` (no se mezcla nada). Inserta con `ON CONFLICT DO NOTHING`, reproduce FSRS de todas las claves afectadas, devuelve `{ accepted:[ids], state: filas afectadas, user_rev }` |
| `POST /api/placement/:stage` | Resultado de la prueba de salto → inicializa estados con estabilidad de partida |
| `POST /api/ai/turn` | Turno de role‑play libre o evaluación de respuesta abierta (Gemini). Cuota diaria propia; si falla → `503` y el cliente usa el corrector local |
| `POST /api/ai/transcribe` | Respaldo del reconocimiento de voz: audio corto (≤ 6 s) → Gemini. El servidor remuxa WebM→OGG con `ffmpeg -c copy` |
| `POST /api/push/subscribe` · `DELETE /api/push/subscribe` | Recordatorio |
| `GET /api/export` | Todo el progreso del usuario en JSON (para el refresco de contenido y como copia de seguridad) |

El contenido y los medios **no pasan por Express**: Nginx los sirve directamente desde `/var/www/zouba/` (`/content/…json`, `/media/audio/…opus`, `/media/img/…webp`), también detrás de Authelia y con caché larga (los nombres llevan hash).

## 4. Seguridad y privacidad
- Sin login propio: Authelia ya protege el subdominio; el servidor solo confía en `Remote-User` si la petición viene de 127.0.0.1 (como repartos).
- La clave de Gemini vive en `.env` del servidor, nunca en el cliente.
- Audios de voz del usuario: no se guardan; se envían a Gemini solo en el respaldo de transcripción y se descartan.
- `GET /api/export` y `/api/sync` solo tocan datos del usuario autenticado.
