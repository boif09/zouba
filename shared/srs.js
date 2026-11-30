// Planificación FSRS común a servidor y navegador.
// El estado de cada (unidad, habilidad) se obtiene REPRODUCIENDO su historial de respuestas en orden,
// así dos dispositivos que sincronizan tarde llegan siempre al mismo resultado.
import { fsrs, generatorParameters, createEmptyCard, Rating } from './vendor/ts-fsrs.js';

// Sin fuzz (determinista) y sin pasos cortos de FSRS: el aprendizaje del día 0 lo llevan los pasos propios (abajo).
const scheduler = fsrs(generatorParameters({ enable_fuzz: false, enable_short_term: false, request_retention: 0.9 }));

// MVP: escuchar y decir llevan tarjeta. R solo la llevan las unidades que únicamente se leen (carteles);
// el cliente nunca envía R para el resto (docs/design/06, revisión de código).
export const FSRS_SKILLS = new Set(['L', 'S', 'R']);
export const RATING = { AGAIN: Rating.Again, HARD: Rating.Hard, GOOD: Rating.Good, EASY: Rating.Easy };

// Ciclo «aprender hoy, recordar mañana» (docs/design/07 §2): el encuentro y el eco del día 0 quedan en el
// historial pero NO avanzan FSRS. La tarjeta nace sin repasos y vence al día siguiente; el primer repaso real
// es el recuerdo del día 1.
export const LEARNING_EXERCISES = new Set(['encounter', 'echo']);
export const isLearningLog = (log) => LEARNING_EXERCISES.has(log.exercise);
export const FIRST_RECALL_DELAY_MS = 12 * 60 * 60 * 1000; // aproximado; el planificador usa el día local
const learningCard = (at) => ({ ...createEmptyCard(at), due: new Date(at.getTime() + FIRST_RECALL_DELAY_MS) });

const MAX_FUTURE_MS = 5 * 60 * 1000;
const MAX_PAST_MS = 30 * 24 * 60 * 60 * 1000;

// Hora de una respuesta para ordenar: la del cliente, pero acotada respecto a la de recepción
// para que un reloj adelantado o una fecha absurda no reordenen el historial.
export function normalizeReviewedAt(rawIso, receivedAtIso) {
  const received = Date.parse(receivedAtIso);
  let t = Date.parse(rawIso);
  if (!Number.isFinite(t)) t = received;
  t = Math.min(Math.max(t, received - MAX_PAST_MS), received + MAX_FUTURE_MS);
  return new Date(t).toISOString();
}

// En modo silencioso, decir (S) se respondió tecleando o montando la frase: progresa, pero como mucho con "Hard".
export function effectiveRating(log) {
  if (log.skill === 'S' && log.silent) return Math.min(log.rating, Rating.Hard);
  return log.rating;
}

// Orden total determinista: (reviewed_at, id).
export function compareLogs(a, b) {
  if (a.reviewed_at !== b.reviewed_at) return a.reviewed_at < b.reviewed_at ? -1 : 1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

// logs: [{ id, skill, exercise, rating, silent, reviewed_at }] de UNA (unidad, habilidad).
// Devuelve { card, due, introducedAt, pendingVoice } o null si no hay historial.
export function replay(logs) {
  if (!logs.length) return null;
  const sorted = [...logs].sort(compareLogs);
  const first = new Date(sorted[0].reviewed_at);
  const real = sorted.filter((log) => !isLearningLog(log));
  let card = real.length ? createEmptyCard(new Date(real[0].reviewed_at)) : learningCard(first);
  let pendingVoice = false;
  for (const log of real) {
    card = scheduler.next(card, new Date(log.reviewed_at), effectiveRating(log)).card;
    if (log.skill === 'S') pendingVoice = Boolean(log.silent);
  }
  return {
    card: serializeCard(card),
    due: card.due.toISOString(),
    introducedAt: first.toISOString(),
    pendingVoice,
  };
}

// Actualización local inmediata (offline) a partir del estado actual. El servidor la sustituirá
// por la reproducción completa del historial al sincronizar.
export function applyReview(state, log) {
  const at = new Date(log.reviewed_at);
  const introducedAt = state?.introduced_at ?? at.toISOString();
  if (isLearningLog(log)) {
    if (state) return state;
    const card = learningCard(at);
    return { card: serializeCard(card), due: card.due.toISOString(), introduced_at: introducedAt, pending_voice: false, rev: 0 };
  }
  const card = state && state.card.reps > 0 ? deserializeCard(state.card) : createEmptyCard(at);
  const next = scheduler.next(card, at, effectiveRating(log)).card;
  return {
    card: serializeCard(next),
    due: next.due.toISOString(),
    introduced_at: introducedAt,
    pending_voice: log.skill === 'S' ? Boolean(log.silent) : Boolean(state?.pending_voice),
    rev: state?.rev ?? 0,
  };
}

// ¿Está la tarjeta todavía en el día 0 (solo encuentro/eco, sin primer recuerdo)?
export const inLearning = (state) => Boolean(state) && state.card.reps === 0;

// Probabilidad de recordar ahora (0..1). Sirve para ordenar el repaso.
export function retrievability(cardJson, now = new Date()) {
  if (!cardJson) return 0;
  return Number(scheduler.retrievability(deserializeCard(cardJson), now));
}

export function serializeCard(card) {
  return {
    due: card.due.toISOString(),
    stability: card.stability,
    difficulty: card.difficulty,
    elapsed_days: card.elapsed_days,
    scheduled_days: card.scheduled_days,
    learning_steps: card.learning_steps,
    reps: card.reps,
    lapses: card.lapses,
    state: card.state,
    last_review: card.last_review ? card.last_review.toISOString() : null,
  };
}

export function deserializeCard(json) {
  return {
    ...json,
    due: new Date(json.due),
    last_review: json.last_review ? new Date(json.last_review) : undefined,
  };
}
