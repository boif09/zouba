// Utilidades compartidas del pipeline de contenido: carga, derivados de pinyin y validación.
// Sin dependencias; no importa de shared/ (los helpers de tonos viven aquí).
import { readFileSync, readdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";

export const sha256 = (data) => createHash("sha256").update(data).digest("hex");

// ───────────────────────── Texto y pinyin ─────────────────────────

const HAN = /\p{Script=Han}/u;
const PUNCT_ONLY = /^[\p{P}\p{S}]+$/u;
const PUNCT_EDGE = /^[\p{P}\p{S}]+|[\p{P}\p{S}]+$/gu;

/** Lista de hanzi de un texto, en orden (ignora puntuación, letras latinas, etc.). */
export function hanziOf(zh) {
  return [...zh].filter((c) => HAN.test(c));
}

/** Quita puntuación y espacios: clave del léxico. */
export function stripPunct(zh) {
  return zh.replace(/[\p{P}\p{S}\s]/gu, "");
}

/** Sílabas de un pinyin alineado (descarta tokens de pura puntuación y la puntuación pegada). */
export function syllablesOf(py) {
  return String(py)
    .split(/\s+/)
    .map((t) => t.replace(PUNCT_EDGE, ""))
    .filter((t) => t && !PUNCT_ONLY.test(t));
}

const TONE_MARKS = { "̄": 1, "́": 2, "̌": 3, "̀": 4 };

/** "yín" → { base: "yin", tone: 2 }; "ǚ" → { base: "nv"...}; sin marca → tone 5 (neutro). ü → v. */
export function parseSyllable(syl) {
  const nfd = String(syl).toLowerCase().normalize("NFD");
  let tone = 5;
  for (const ch of nfd) if (TONE_MARKS[ch]) tone = TONE_MARKS[ch];
  const base = nfd.replace(/ü/g, "v").replace(/[̀-ͯ]/g, "");
  return { base, tone };
}

/** Sílaba bien formada: solo letras latinas (con ü/marcas de tono) y como mucho una marca. */
export function isValidSyllable(syl) {
  const { base } = parseSyllable(syl);
  if (!/^[a-zv]+$/.test(base)) return false;
  const marks = [...String(syl).normalize("NFD")].filter((c) => TONE_MARKS[c]).length;
  return marks <= 1;
}

/** "yín háng" → "yin2 hang2" (neutro → 5). */
export function pyNum(py) {
  return syllablesOf(py)
    .map((s) => {
      const { base, tone } = parseSyllable(s);
      return base + tone;
    })
    .join(" ");
}

/** "yín háng" → "yinhang" (sin tonos ni espacios; ü → v). */
export function pyPlain(py) {
  return syllablesOf(py)
    .map((s) => parseSyllable(s).base)
    .join("");
}

/** Comparación de pinyin sin tonos ni espacios (para pyd vs py). */
const looseKey = (py) => pyPlain(py).replace(/[^a-z]/g, "");

const INITIALS = /^(zh|ch|sh|b|p|m|f|d|t|n|l|g|k|h|j|q|x|r|z|c|s)/;

/**
 * Separa inicial y final conservando la marca de tono en la final.
 * y/w y las sílabas que empiezan por vocal se tratan como inicial cero (initial = "").
 */
export function splitSyllable(syl) {
  const s = String(syl).normalize("NFC").toLowerCase();
  const { base } = parseSyllable(s);
  const m = INITIALS.exec(base);
  if (!m || m[1].length >= base.length) return { initial: "", final: s };
  return { initial: m[1], final: s.slice(m[1].length) };
}

/**
 * Texto para TTS con pinyin forzado (CosyVoice3): cada hanzi cuyo defaults[] difiere de la sílaba
 * alineada se sustituye por [inicial][final]; inicial cero → [sílaba]. No se tocan 一, 不 ni 儿.
 * Una sílaba neutra con la misma base que la lectura por defecto (看看 kàn kan) no se fuerza.
 */
export function forceTts(zh, py, defaults) {
  const syls = syllablesOf(py);
  let i = 0;
  let out = "";
  for (const ch of zh) {
    if (!HAN.test(ch)) {
      out += ch;
      continue;
    }
    const syl = syls[i++];
    const def = defaults[ch];
    if (syl === undefined || !def || ch === "一" || ch === "不" || ch === "儿") {
      out += ch;
      continue;
    }
    const a = parseSyllable(def);
    const b = parseSyllable(syl);
    if (a.base === b.base && (a.tone === b.tone || b.tone === 5)) {
      out += ch;
      continue;
    }
    const { initial, final } = splitSyllable(syl);
    out += initial ? `[${initial}][${final}]` : `[${final}]`;
  }
  return out;
}

/** Pinyin alineado de un texto hanzi por longest-match sobre el léxico (mínimo de trozos); null si no se resuelve. */
export function resolveWithLexicon(zh, lexicon) {
  const chars = [...zh];
  const n = chars.length;
  const best = new Array(n + 1).fill(null);
  best[0] = { cost: 0 };
  for (let i = 0; i < n; i++) {
    if (!best[i]) continue;
    for (let j = i + 1; j <= n; j++) {
      const key = chars.slice(i, j).join("");
      if (!Object.hasOwn(lexicon, key)) continue;
      const cost = best[i].cost + 1;
      if (!best[j] || cost < best[j].cost) best[j] = { cost, from: i, key };
    }
  }
  if (!best[n]) return null;
  const parts = [];
  for (let j = n; j > 0; j = best[j].from) parts.unshift(lexicon[best[j].key]);
  return parts.join(" ");
}

// ───────────────────────── Carga ─────────────────────────

function readJson(path) {
  try {
    return JSON.parse(readFileSync(path, "utf8"));
  } catch (e) {
    throw new Error(`No se pudo leer ${path}: ${e.message}`);
  }
}

export function loadContent(srcDir) {
  const stageFiles = readdirSync(srcDir)
    .filter((f) => /^etapa-\d+\.json$/.test(f))
    .sort((a, b) => parseInt(a.slice(6), 10) - parseInt(b.slice(6), 10));
  const stages = stageFiles.map((f) => ({ ...readJson(join(srcDir, f)), _file: f }));
  const polyRaw = readFileSync(join(srcDir, "polyphones.json"), "utf8");
  const extraPath = join(srcDir, "lexicon-extra.json");
  const concepts = readJson(join(srcDir, "concepts.json"));
  delete concepts._doc;
  return {
    stages,
    sounds: readJson(join(srcDir, "sounds.json")),
    concepts,
    characters: readJson(join(srcDir, "characters.json")),
    polyphones: JSON.parse(polyRaw),
    // Sin \r: en Windows (core.autocrlf) el archivo tiene CRLF y en el servidor LF; el hash forma parte del
    // nombre de cada audio, así que debe salir igual en los dos o el PC generaría audios con otro nombre.
    polyphonesHash: sha256(polyRaw.replace(/\r\n/g, "\n")),
    lexiconExtra: existsSync(extraPath) ? (readJson(extraPath).words ?? {}) : {},
  };
}

// ───────────────────────── Léxico ─────────────────────────

/** Mapa hanzi → pinyin alineado (unidades, sonidos, extra y términos de conceptos). */
export function buildLexicon(content, issues = { errors: [], warnings: [] }) {
  const lex = {};
  const add = (zh, py, where) => {
    const key = stripPunct(zh);
    const sy = syllablesOf(py);
    if (!key || hanziOf(key).length !== sy.length || [...key].length !== sy.length) return; // el desajuste lo reporta validate()
    const val = sy.join(" ");
    if (Object.hasOwn(lex, key)) {
      if (lex[key] !== val) issues.warnings.push(`léxico: «${key}» con dos lecturas («${lex[key]}» y «${val}» en ${where}); se usa la primera`);
      return;
    }
    lex[key] = val;
  };
  for (const st of content.stages) for (const u of st.units ?? []) add(u.zh, u.py, u.id);
  for (const tp of content.sounds.tone_pairs ?? []) add(tp.zh, tp.py, `tone_pair ${tp.pair}`);
  for (const mp of [...(content.sounds.minimal_pairs ?? []), ...(content.sounds.initial_pairs ?? [])]) {
    add(mp.a.zh, mp.a.py, mp.id);
    add(mp.b.zh, mp.b.py, mp.id);
  }
  for (const ts of content.sounds.tone_sets ?? []) for (const it of ts.items) add(it.zh, it.py, ts.id);
  for (const [zh, py] of Object.entries(content.lexiconExtra)) add(zh, py, "lexicon-extra");
  // Términos de conceptos: longest-match sobre lo acumulado; si se resuelve, el propio término entra.
  for (const [cid, c] of Object.entries(content.concepts)) {
    for (const term of c.any ?? []) {
      const key = stripPunct(term);
      if (Object.hasOwn(lex, key)) continue;
      const py = resolveWithLexicon(key, lex);
      if (py === null) issues.errors.push(`concepto ${cid}: término «${term}» sin pinyin en el léxico (añádelo a content/src/lexicon-extra.json)`);
      else lex[key] = py;
    }
  }
  const sorted = {};
  for (const k of Object.keys(lex).sort()) sorted[k] = lex[k];
  return sorted;
}

// ───────────────────────── Validación ─────────────────────────

// Polifónicos poco frecuentes que, si aparecen y no están en polyphones.json, merecen aviso.
const KNOWN_POLYPHONES = new Set([..."行长还都得觉重乐便只地了着数为发种教空调差藏相铺处应转量传假背朝单曾间降将角解累难切散省宿弹系血薄参更朝乐"]);

export function validate(content) {
  const errors = [];
  const warnings = [];
  const err = (m) => errors.push(m);
  const warn = (m) => warnings.push(m);
  const defaults = content.polyphones?.defaults ?? {};
  const polyWarned = new Set();

  function checkPy(where, zh, py, { pyd } = {}) {
    if (typeof zh !== "string" || typeof py !== "string") return err(`${where}: faltan zh o py`);
    if (/[0-9０-９]/.test(zh)) err(`${where}: cifras árabes en zh «${zh}»`);
    const hz = hanziOf(zh);
    const syl = syllablesOf(py);
    for (const s of syl) if (!isValidSyllable(s)) err(`${where}: sílaba no válida «${s}» en «${py}»`);
    if (hz.length !== syl.length) err(`${where}: ${hz.length} hanzi vs ${syl.length} sílabas «${zh}» / «${py}»`);
    hz.forEach((c, i) => {
      if (c === "儿" && i > 0 && syl[i] !== "r" && syl[i] !== "ér") warn(`${where}: 儿 no marcado como r en «${py}»`);
      if (KNOWN_POLYPHONES.has(c) && !defaults[c] && !polyWarned.has(c)) {
        polyWarned.add(c);
        warn(`polifónico «${c}» (en ${where}) no está en polyphones.json`);
      }
    });
    if (pyd !== undefined && looseKey(pyd) !== looseKey(py)) err(`${where}: pyd no coincide con py «${pyd}» vs «${py}»`);
  }

  const unitIds = new Map(); // id → { unit, stage }
  const seen = new Map(); // id de cualquier tipo → dónde
  const claim = (id, where) => {
    if (typeof id !== "string" || !id) return err(`${where}: id vacío o ausente`);
    if (seen.has(id)) err(`id repetido «${id}» (${seen.get(id)} y ${where})`);
    else seen.set(id, where);
  };
  const stageNums = new Set();
  for (const st of content.stages) {
    if (!Number.isInteger(st.stage)) err(`${st._file ?? "etapa"}: falta «stage» numérico`);
    if (stageNums.has(st.stage)) err(`etapa ${st.stage} repetida`);
    stageNums.add(st.stage);
    for (const u of st.units ?? []) {
      claim(u.id, `unidad de etapa ${st.stage}`);
      unitIds.set(u.id, { unit: u, stage: st.stage });
    }
    for (const m of st.missions ?? []) claim(m.id, `misión de etapa ${st.stage}`);
    for (const sc of st.scenes ?? []) claim(sc.id, `escena de etapa ${st.stage}`);
    for (const d of st.dialogues ?? []) claim(d.id, `diálogo de etapa ${st.stage}`);
  }
  const mpIds = new Set((content.sounds.minimal_pairs ?? []).map((m) => m.id));
  const charIds = new Set(content.characters.map((c) => c.id));
  const conceptIds = new Set(Object.keys(content.concepts));
  const TYPES = new Set(["word", "chunk", "sentence", "pattern", "char"]);

  for (const c of content.characters) {
    if (!c.id) err("personaje sin id");
    if (c.voice != null && typeof c.voice !== "string") err(`personaje ${c.id}: voice inválida`);
    if (c.speed != null && !(c.speed > 0)) err(`personaje ${c.id}: speed inválida`);
  }
  for (const [ch, py] of Object.entries(defaults)) if (!isValidSyllable(py)) err(`polyphones: lectura inválida «${py}» para ${ch}`);

  let pending = 0;
  let noNote = 0;
  for (const st of content.stages) {
    const sn = `etapa ${st.stage}`;
    const missionIds = new Set((st.missions ?? []).map((m) => m.id));
    const sceneIds = new Set((st.scenes ?? []).map((s) => s.id));
    const dlgIds = new Set((st.dialogues ?? []).map((d) => d.id));

    for (const u of st.units ?? []) {
      const w = u.id;
      for (const f of ["type", "zh", "py", "es", "mission"]) if (!u[f]) err(`${w}: falta «${f}»`);
      if (u.type && !TYPES.has(u.type)) err(`${w}: type «${u.type}» no válido`);
      checkPy(w, u.zh, u.py, { pyd: u.pyd });
      for (const p of u.parts ?? []) if (!unitIds.has(p)) err(`${w}: parts → ${p} no existe`);
      for (const b of u.blocks ?? []) if (!unitIds.get(b)?.unit.img) err(`${w}: blocks → ${b} no existe o no tiene img`);
      if (u.task != null && (!u.sign || typeof u.task !== "string")) err(`${w}: task solo vale en carteles (sign: true) y es un texto`);
      for (const a of u.sign_avoid ?? []) if (!unitIds.get(a)?.unit.sign) err(`${w}: sign_avoid → ${a} no existe o no es un cartel`);
      if (u.img != null && (typeof u.img !== "string" || !/^[a-z]+$/.test(u.img))) err(`${w}: img «${u.img}» no válido (nombre en content/img/app)`);
      for (const p of u.confusables ?? []) if (!unitIds.has(p) && !mpIds.has(p) && p.includes(".")) err(`${w}: confusable ${p} no existe`);
      for (const [k, v] of Object.entries(u.slots ?? {})) {
        if (!u.zh.includes(k)) err(`${w}: slot «${k}» no es subcadena de zh «${u.zh}»`);
        for (const x of v) if (!unitIds.has(x)) err(`${w}: slot ${k} → ${x} no existe`);
      }
      if (u.mission && !missionIds.has(u.mission)) err(`${w}: misión ${u.mission} no existe en ${sn}`);
      if (!u.review || u.review === "pendiente") pending++;
      if (!u.note && !u.img) noNote++;
    }

    const listed = new Set();
    for (const m of st.missions ?? []) {
      for (const x of m.units ?? []) {
        listed.add(x);
        const e = unitIds.get(x);
        if (!e) err(`${m.id}: unidad ${x} no existe`);
        else if (e.unit.mission !== m.id) warn(`${m.id}: ${x} pertenece a ${e.unit.mission}`);
      }
      if (m.scene && !sceneIds.has(m.scene)) err(`${m.id}: escena ${m.scene} no existe`);
      if (m.boss && !dlgIds.has(m.boss)) err(`${m.id}: boss ${m.boss} no existe`);
      if (!m.boss) warn(`${m.id}: misión sin boss`);
    }
    for (const u of st.units ?? []) if (!listed.has(u.id)) warn(`${u.id}: no aparece en la lista de unidades de ninguna misión de ${sn}`);

    for (const sc of st.scenes ?? []) {
      (sc.lines ?? []).forEach((l, i) => {
        const w = `${sc.id}#${i}`;
        checkPy(w, l.zh, l.py);
        if (!charIds.has(l.speaker)) err(`${w}: speaker ${l.speaker} no existe`);
        for (const f of l.focus ?? []) if (!unitIds.has(f)) err(`${w}: focus ${f} no existe`);
      });
    }

    for (const d of st.dialogues ?? []) {
      const nodes = d.nodes ?? {};
      for (const c of d.cast ?? []) if (!charIds.has(c)) err(`${d.id}: cast ${c} no existe`);
      if (!nodes[d.start]) err(`${d.id}: start ${d.start} no existe`);
      const reach = new Set([d.start]);
      const queue = [d.start];
      while (queue.length) {
        const n = nodes[queue.shift()];
        if (!n) continue;
        for (const it of n.intents ?? []) {
          if (!reach.has(it.next)) {
            reach.add(it.next);
            queue.push(it.next);
          }
        }
      }
      let endReached = false;
      for (const [nid, n] of Object.entries(nodes)) {
        const w = `${d.id}.${nid}`;
        if (!reach.has(nid)) err(`${w}: nodo inalcanzable`);
        if (n.end) {
          if (reach.has(nid)) endReached = true;
          continue;
        }
        if (!n.say) {
          err(`${w}: falta say`);
          continue;
        }
        if (!charIds.has(n.say.speaker)) err(`${w}: speaker ${n.say.speaker} no existe`);
        checkPy(`${w}.say`, n.say.zh, n.say.py);
        if (n.fallback) checkPy(`${w}.fallback`, n.fallback.zh, n.fallback.py);
        if (!n.intents || n.intents.length === 0) err(`${w}: nodo sin intents (sin salida)`);
        for (const it of n.intents ?? []) {
          const wi = `${w}.${it.id}`;
          if (!nodes[it.next]) err(`${wi}: next ${it.next} no existe`);
          for (const nd of it.need ?? []) {
            const cs = nd.any_of ?? [nd.concept];
            for (const c of cs) if (!conceptIds.has(c)) err(`${wi}: concepto ${c} no existe`);
          }
          for (const ex of it.examples ?? []) checkPy(`${wi}.example`, ex.zh, ex.py);
        }
      }
      if (!endReached) err(`${d.id}: ningún nodo end es alcanzable`);
    }
  }

  for (const tp of content.sounds.tone_pairs ?? []) checkPy(`tone_pair ${tp.pair}`, tp.zh, tp.py);
  for (const mp of [...(content.sounds.minimal_pairs ?? []), ...(content.sounds.initial_pairs ?? [])]) {
    checkPy(`${mp.id}.a`, mp.a.zh, mp.a.py);
    checkPy(`${mp.id}.b`, mp.b.zh, mp.b.py);
  }
  for (const ts of content.sounds.tone_sets ?? []) {
    for (const it of ts.items) checkPy(`${ts.id}.${it.tone}`, it.zh, it.py);
    if (ts.items.map((it) => it.tone).join() !== "1,2,3,4") err(`${ts.id}: debe tener los tonos 1, 2, 3 y 4 en orden`);
  }
  for (const [zh, py] of Object.entries(content.lexiconExtra)) {
    if (hanziOf(zh).length !== syllablesOf(py).length || stripPunct(zh) !== zh) err(`lexicon-extra «${zh}»: «${py}» no alinea una sílaba por hanzi`);
    else if (!syllablesOf(py).every(isValidSyllable)) err(`lexicon-extra «${zh}»: pinyin inválido «${py}»`);
  }
  for (const [cid, c] of Object.entries(content.concepts)) if (!Array.isArray(c.any) || !c.any.length) err(`concepto ${cid}: sin términos`);

  if (pending) warn(`${pending} unidades con review pendiente`);
  if (noNote) warn(`${noNote} unidades sin note ni img`);

  const lexIssues = { errors: [], warnings: [] };
  buildLexicon(content, lexIssues);
  errors.push(...lexIssues.errors);
  warnings.push(...lexIssues.warnings);

  return { errors, warnings };
}
