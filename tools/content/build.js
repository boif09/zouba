// Compila content/src → public/content (JSON con hash en el nombre + manifest.json) y la lista de
// trabajos de TTS. Determinista: sin marcas de tiempo.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, rmSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, join, resolve } from "node:path";
import { loadContent, validate, buildLexicon, forceTts, pyNum, pyPlain, sha256 } from "./lib.js";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "../..");

const SLOW_STAGES = new Set([0, 1]); // versión lenta para las unidades de estas etapas
const SLOW_SPEED = 0.8;
const hash8 = (s) => sha256(s).slice(0, 8);
const readJson = (p) => JSON.parse(readFileSync(p, "utf8"));

export function buildContent({
  srcDir = join(root, "content/src"),
  outDir = join(root, "public/content"),
  jobsPath = join(here, "out/tts-jobs.json"),
  profilePath = join(here, "audio-profile.json"),
  voicesPath = join(here, "voices.json"),
  imgDir = join(root, "content/img/app"),
} = {}) {
  const content = loadContent(srcDir);
  const { errors, warnings } = validate(content);
  if (errors.length) {
    const e = new Error(`El contenido tiene ${errors.length} errores:\n` + errors.map((x) => `  ✗ ${x}`).join("\n"));
    e.errors = errors;
    throw e;
  }

  const profile = readJson(profilePath);
  const voices = readJson(voicesPath);
  const profileString = JSON.stringify(profile) + ":" + content.polyphonesHash;
  const defaults = content.polyphones.defaults ?? {};
  const charById = new Map(content.characters.map((c) => [c.id, c]));
  const jobs = new Map(); // file → { file, voice, speed, text }

  // Registra un audio y devuelve su ruta relativa.
  const audioRef = (voice, speed, text) => {
    const h = sha256(JSON.stringify([profileString, voice, speed, text])).slice(0, 12);
    const file = `media/audio/${h}.ogg`;
    if (!jobs.has(file)) jobs.set(file, { file, voice, speed, text });
    return file;
  };
  const speakerVoice = (c) => (c?.voice && voices.available.includes(c.voice) ? c.voice : voices.fallback);

  // Deriva campos de una frase hablada de un personaje (escenas y diálogos).
  const speakLine = (l) => {
    const c = charById.get(l.speaker);
    const tts = forceTts(l.zh, l.py, defaults);
    const speed = l.speed ?? c?.speed ?? 1;
    return { ...l, tts, audio: { normal: audioRef(speakerVoice(c), speed, tts) } };
  };
  // Deriva campos de una palabra suelta (unidades, pares de sonidos).
  const speakItem = (o, slow) => {
    const tts = forceTts(o.zh, o.py, defaults);
    const audio = { normal: audioRef(voices.unitVoice, 1, tts) };
    if (slow) audio.slow = audioRef(voices.unitVoice, SLOW_SPEED, tts);
    return { ...o, py_num: pyNum(o.py), py_plain: pyPlain(o.py), tts, audio };
  };

  // Ilustraciones de los caracteres (tools/img/exportar.py): se copian con hash a public/content/img.
  const images = {}; // archivo de salida → Buffer
  const imageErrors = [];
  const imageRef = (name) => {
    const ref = {};
    for (const [key, file] of [["draw", `${name}.webp`], ["strokes", `${name}-trazos.webp`]]) {
      const src = join(imgDir, file);
      if (!existsSync(src)) {
        imageErrors.push(`${file} no existe en content/img/app (ejecuta tools/img/exportar.py)`);
        continue;
      }
      const data = readFileSync(src);
      const out = `${file.slice(0, -".webp".length)}.${hash8(data)}.webp`;
      images[out] = data;
      ref[key] = `content/img/${out}`;
    }
    return ref;
  };
  // Carácter suelto con ilustración → unidad que lo enseña (para «se forma con» en las palabras).
  const blockByChar = new Map();
  for (const st of content.stages) for (const u of st.units) if (u.img && [...u.zh].length === 1) blockByChar.set(u.zh, u.id);
  const withImages = (u) => {
    const out = { ...u };
    if (u.img) out.img = imageRef(u.img);
    // Los que declara el contenido (休 = 人 + 木, aunque 人 vaya estrecho) y los que aparecen tal cual en zh.
    const found = [...u.zh].map((c) => blockByChar.get(c));
    const blocks = [...new Set([...(u.blocks ?? []), ...found])].filter((id) => id && id !== u.id);
    if (blocks.length) out.blocks = blocks;
    return out;
  };

  const outputs = {}; // nombre lógico → contenido serializado
  const stageEntries = [];
  let unitCount = 0;

  for (const st of content.stages) {
    const { _file, ...rest } = st;
    const slow = SLOW_STAGES.has(st.stage);
    const out = {
      ...rest,
      units: st.units.map((u) => withImages(speakItem(u, slow))),
      scenes: (st.scenes ?? []).map((sc) => ({ ...sc, lines: sc.lines.map(speakLine) })),
      dialogues: (st.dialogues ?? []).map((d) => {
        const nodes = {};
        for (const [nid, n] of Object.entries(d.nodes)) {
          nodes[nid] = n.end ? n : { ...n, say: speakLine(n.say), ...(n.fallback ? { fallback: speakLine(n.fallback) } : {}) };
        }
        return { ...d, nodes };
      }),
    };
    unitCount += out.units.length;
    const body = JSON.stringify(out);
    const file = `etapa-${st.stage}.${hash8(body)}.json`;
    outputs[file] = body;
    stageEntries.push({ stage: st.stage, title_es: st.title_es, file, units: out.units.length });
  }

  const sounds = {
    ...content.sounds,
    tone_pairs: (content.sounds.tone_pairs ?? []).map((tp) => speakItem(tp, false)),
    minimal_pairs: (content.sounds.minimal_pairs ?? []).map((mp) => ({ ...mp, a: speakItem(mp.a, false), b: speakItem(mp.b, false) })),
    initial_pairs: (content.sounds.initial_pairs ?? []).map((mp) => ({ ...mp, a: speakItem(mp.a, false), b: speakItem(mp.b, false) })),
    tone_sets: (content.sounds.tone_sets ?? []).map((ts) => ({ ...ts, items: ts.items.map((it) => speakItem(it, false)) })),
  };

  const lexicon = buildLexicon(content);
  const concepts = {};
  for (const [id, c] of Object.entries(content.concepts)) {
    concepts[id] = { ...c, terms: c.any.map((t) => ({ zh: t, py_plain: pyPlain(lexicon[t.replace(/[\p{P}\p{S}\s]/gu, "")]) })) };
  }

  const named = { sounds, concepts, characters: content.characters, lexicon };
  const files = {};
  for (const [name, data] of Object.entries(named)) {
    const body = JSON.stringify(data);
    const file = `${name}.${hash8(body)}.json`;
    outputs[file] = body;
    files[name] = file;
  }

  if (imageErrors.length) {
    const e = new Error(`Faltan ${imageErrors.length} imágenes:\n` + imageErrors.map((x) => `  ✗ ${x}`).join("\n"));
    e.errors = imageErrors;
    throw e;
  }

  const version = hash8([...Object.keys(outputs), ...Object.keys(images)].sort().join("\n"));
  const manifest = { version, stages: stageEntries, files };
  mkdirSync(outDir, { recursive: true });
  // Limpia hashes antiguos antes de escribir.
  const keep = new Set(Object.keys(outputs));
  for (const f of readdirSync(outDir)) {
    if (/^(etapa-\d+|sounds|concepts|characters|lexicon)\.[0-9a-f]{8}\.json$/.test(f) && !keep.has(f)) rmSync(join(outDir, f));
  }
  for (const [f, body] of Object.entries(outputs)) writeFileSync(join(outDir, f), body);
  const imgOut = join(outDir, "img");
  mkdirSync(imgOut, { recursive: true });
  for (const f of readdirSync(imgOut)) if (/\.[0-9a-f]{8}\.webp$/.test(f) && !(f in images)) rmSync(join(imgOut, f));
  for (const [f, data] of Object.entries(images)) if (!existsSync(join(imgOut, f))) writeFileSync(join(imgOut, f), data);
  writeFileSync(join(outDir, "manifest.json"), JSON.stringify(manifest, null, 2) + "\n");

  const jobList = [...jobs.values()].sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
  mkdirSync(dirname(jobsPath), { recursive: true });
  writeFileSync(jobsPath, JSON.stringify(jobList, null, 2) + "\n");

  return { manifest, warnings, unitCount, imageCount: Object.keys(images).length, jobCount: jobList.length, lexiconSize: Object.keys(lexicon).length };
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const r = buildContent();
    console.log(`content:build OK — versión ${r.manifest.version}`);
    console.log(`  etapas: ${r.manifest.stages.length}, unidades: ${r.unitCount}, léxico: ${r.lexiconSize} entradas`);
    console.log(`  imágenes: ${r.imageCount}`);
    console.log(`  trabajos de audio: ${r.jobCount}`);
    console.log(`  avisos: ${r.warnings.length}`);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}
