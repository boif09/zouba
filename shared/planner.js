// Planificador de la sesión diaria (docs/design/03-cliente-pwa.md §4). Puro: sin DOM ni red.
import { retrievability, inLearning, FIRST_RECALL_DELAY_MS } from './srs.js';

export const TEMPLATES = {
  5: { review: 8, fresh: 2, closer: false },
  7: { review: 10, fresh: 3, closer: true },
  10: { review: 14, fresh: 4, closer: true },
  15: { review: 20, fresh: 6, closer: true },
};
const CATCH_UP_THRESHOLD = 30;      // familias vencidas a partir de las cuales el nuevo baja a 1
const WELCOME_BACK_DAYS = 3;
const WELCOME_BACK_REVIEW = 8;
const DAY = 86_400_000;
const DAILY_NEW_MAX = 8;            // tope de encuentros nuevos por día, aunque se hagan varias rondas
const S_PROMOTE_DAYS = 3;           // decirlo (S) entra cuando escucharlo (L) ya aguanta 3 días
const S_PROMOTE_PER_SESSION = 2;
const PRIORITY_TAGS = { urgente: 1.5, reparacion: 1.4, numeros: 1.2, dinero: 1.2, transporte: 1.1 };

export const localDay = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
const introducedDay = (s) => localDay(new Date(s.introduced_at ?? Date.parse(s.due) - FIRST_RECALL_DELAY_MS));
const supportsS = (unit) => (unit.skills ? unit.skills.includes('S') : unit.type !== 'char');

export const stateKey = (unitId, skill) => `${unitId}|${skill}`;

// Índice del contenido compilado: unidades, misiones en orden y relaciones de familia.
export function indexContent(stages) {
  const units = new Map();
  const missions = [];
  const dialogues = new Map();
  const related = new Map(); // unidad -> unidades de su familia (partes y "padres")
  for (const stage of [...stages].sort((a, b) => a.stage - b.stage)) {
    for (const u of stage.units) units.set(u.id, { ...u, stage: stage.stage });
    for (const m of stage.missions) missions.push({ ...m, stage: stage.stage });
    for (const d of stage.dialogues || []) dialogues.set(d.id, d);
  }
  const link = (a, b) => {
    if (!related.has(a)) related.set(a, new Set());
    related.get(a).add(b);
  };
  for (const u of units.values()) for (const p of u.parts || []) { link(u.id, p); link(p, u.id); }
  return { units, missions, dialogues, related };
}

function importance(unit) {
  return Math.max(1, ...(unit?.tags || []).map((t) => PRIORITY_TAGS[t] || 1));
}

// Misión actual de unidades: la primera (en orden) no superada que tiene unidades.
export function currentMission(index, missionProgress = {}) {
  return index.missions.find((m) => missionProgress[m.id]?.status !== 'passed' && m.units.length) || null;
}

export function earMission(index, missionProgress = {}) {
  const current = currentMission(index, missionProgress);
  return index.missions.find((m) => m.drills?.length && missionProgress[m.id]?.status !== 'passed' && (!current || m.stage <= current.stage)) || null;
}

export const unitState = (states, unitId) => states.get(stateKey(unitId, 'L')) || states.get(stateKey(unitId, 'S')) || states.get(stateKey(unitId, 'R'));

export function isIntroduced(states, unitId) {
  return Boolean(unitState(states, unitId));
}

// Unidades nuevas en orden de misión: primero la misión actual, luego las siguientes.
function nextNewUnits(index, states, missionProgress, count) {
  const out = [];
  const start = index.missions.indexOf(currentMission(index, missionProgress));
  if (start < 0) return out;
  for (const m of index.missions.slice(start)) {
    if (m !== index.missions[start] && index.missions[start].boss) break; // primero, superar el jefe
    for (const id of m.units) {
      if (out.length >= count) return out;
      if (!isIntroduced(states, id) && index.units.has(id)) out.push(id);
    }
  }
  return out;
}

// ¿Está lista la misión para su diálogo final? Todas sus unidades presentadas y asentadas.
export function bossReady(index, states, mission, now = new Date()) {
  if (!mission?.boss) return false;
  const minDays = mission.gate?.units_min_stability_days ?? 2;
  return mission.units.every((id) => {
    const s = unitState(states, id);
    return s && s.card.stability >= minDays && Date.parse(s.due) > now.getTime() - DAY * 30;
  });
}

/**
 * @param {object} p
 * @param {ReturnType<typeof indexContent>} p.index
 * @param {Map<string, {card, due, pending_voice}>} p.states  clave `${unidad}|${habilidad}`
 * @param {Record<string, {status}>} p.missionProgress
 * @param {number} p.minutes 5|7|10|15
 * @param {'voz'|'silencio'|'sin-audio'} p.mode
 * @param {string|null} p.lastSessionAt ISO de la última sesión anterior a hoy
 * @param {number} p.sessionsToday sesiones ya hechas hoy (hora local)
 * @param {Date} p.now
 */
export function planSession({ index, states, missionProgress = {}, minutes = 7, mode = 'voz', lastSessionAt = null, sessionsToday = 0, recallRate = null, now = new Date() }) {
  const template = TEMPLATES[minutes] || TEMPLATES[7];
  const away = lastSessionAt ? (now.getTime() - Date.parse(lastSessionAt)) / DAY : 0;
  const welcomeBack = sessionsToday === 0 && away >= WELCOME_BACK_DAYS;
  const today = localDay(now);

  // Primer recuerdo (lo que se conoció un día anterior y aún no se ha recordado nunca): va siempre primero.
  // Vencidas normales: agrupadas por unidad y ordenadas por urgencia.
  const firsts = [];
  const due = [];
  let introducedToday = 0;
  for (const [key, s] of states) {
    const [unitId, skill] = key.split('|');
    if (!index.units.has(unitId)) continue; // contenido retirado
    if (inLearning(s)) {
      if (introducedDay(s) === today) { introducedToday += 1; continue; }
      firsts.push({ unitId, skill, first: true, at: s.introduced_at ?? s.due });
      continue;
    }
    if (Date.parse(s.due) > now.getTime()) continue;
    const r = retrievability(s.card, now);
    let score = (1 - r) * importance(index.units.get(unitId));
    if (skill === 'S' && s.pending_voice && mode === 'voz') score += 1; // recuperar lo dicho en silencio
    due.push({ unitId, skill, score });
  }
  firsts.sort((a, b) => (a.at < b.at ? -1 : a.at > b.at ? 1 : a.unitId < b.unitId ? -1 : 1));
  const dueFamilies = new Set(due.map((d) => d.unitId)).size;
  due.sort((a, b) => b.score - a.score || (a.unitId < b.unitId ? -1 : 1));

  // Decirlo entra más tarde que escucharlo (docs/design/07 §7): cuando L ya está asentada.
  const promotions = [];
  for (const [key, s] of states) {
    const [unitId, skill] = key.split('|');
    const unit = index.units.get(unitId);
    if (skill !== 'L' || !unit || inLearning(s) || !supportsS(unit)) continue;
    if (s.card.stability < S_PROMOTE_DAYS || states.has(stateKey(unitId, 'S'))) continue;
    promotions.push({ unitId, skill: 'S', promote: true, score: s.card.stability });
  }
  promotions.sort((a, b) => a.score - b.score || (a.unitId < b.unitId ? -1 : 1));

  const reviewCap = welcomeBack ? WELCOME_BACK_REVIEW : template.review;
  const picked = [];
  const usedUnits = new Set();
  const blocked = new Set();
  const take = (d) => {
    picked.push({ type: 'review', unitId: d.unitId, skill: d.skill, ...(d.first ? { first: true } : {}), ...(d.promote ? { promote: true } : {}) });
    usedUnits.add(d.unitId);
    for (const r of index.related.get(d.unitId) || []) blocked.add(r);
  };
  // Los primeros recuerdos no compiten con el tope: si se saltan, se pierde el momento clave.
  for (const d of firsts) take(d);
  // Garantiza al menos una de escuchar y una de decir.
  for (const skill of ['L', 'S']) {
    const d = due.find((x) => x.skill === skill && !blocked.has(x.unitId) && !usedUnits.has(x.unitId));
    if (d && picked.length < reviewCap + firsts.length) take(d);
  }
  for (const d of due) {
    if (picked.length >= reviewCap + firsts.length) break;
    if (usedUnits.has(d.unitId) || blocked.has(d.unitId)) continue; // una tarjeta por familia y sesión
    take(d);
  }
  let promoted = 0;
  for (const d of promotions) {
    if (promoted >= S_PROMOTE_PER_SESSION || picked.length >= reviewCap + firsts.length) break;
    if (usedUnits.has(d.unitId) || blocked.has(d.unitId)) continue;
    take(d);
    promoted += 1;
  }

  // Lo nuevo depende de cómo fue el último primer recuerdo y de lo que queda por asentar.
  let freshCount = welcomeBack ? 0 : template.fresh;
  if (!welcomeBack && recallRate != null) {
    if (recallRate < 0.7) freshCount = 1;
    else if (recallRate >= 0.9) freshCount += 1;
  }
  if (!welcomeBack && (dueFamilies > CATCH_UP_THRESHOLD || firsts.length > template.fresh * 2)) freshCount = Math.min(freshCount, 1);
  freshCount = Math.max(0, Math.min(freshCount, DAILY_NEW_MAX - introducedToday));
  const mission = currentMission(index, missionProgress);
  const pendingEar = earMission(index, missionProgress);
  const fresh = (pendingEar ? [] : nextNewUnits(index, states, missionProgress, freshCount)).filter((id) => !blocked.has(id) && !usedUnits.has(id));
  const steps = [];
  const firstSteps = picked.filter((p) => p.first);
  steps.push(...firstSteps);
  if (pendingEar) steps.push({ type: 'ear', missionId: pendingEar.id });
  else if (!welcomeBack) steps.push({ type: 'warmup' });
  // Repaso intercalado: escuchar y decir mezclados (ya vienen ordenados por urgencia).
  steps.push(...picked.filter((p) => !p.first));
  for (const unitId of fresh) steps.push({ type: 'new', unitId });
  if (!welcomeBack && mission?.boss && bossReady(index, states, mission, now)) {
    steps.push({ type: 'boss', missionId: mission.id, dialogueId: mission.boss });
  }

  return {
    kind: welcomeBack ? 'welcome-back' : 'daily',
    mode,
    minutes,
    missionId: mission?.id ?? null,
    earMissionId: pendingEar?.id ?? null,
    dueFamilies,
    firstRecalls: firstSteps.length,
    catchUp: !welcomeBack && dueFamilies > CATCH_UP_THRESHOLD,
    steps,
  };
}

// Días (fecha local YYYY-MM-DD) con práctica en la semana actual (lunes a domingo).
export function weekDays(sessions, now = new Date()) {
  const local = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
  const monday = new Date(now);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const days = Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setDate(monday.getDate() + i);
    return local(d);
  });
  const practiced = new Set(sessions.map((s) => local(new Date(s.started_at ?? s.startedAt))));
  return days.map((day) => ({ day, done: practiced.has(day), today: day === local(now) }));
}

// “Frases que ya podrías usar en China”: unidades con L o S asentadas ≥ 7 días. Nunca se muestra bajando.
export function usefulCount(states, minStabilityDays = 7) {
  const units = new Set();
  for (const [key, s] of states) if (s.card.stability >= minStabilityDays) units.add(key.split('|')[0]);
  return units.size;
}
