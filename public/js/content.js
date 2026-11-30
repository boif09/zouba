// Carga del contenido compilado (public/content, generado por tools/content/build.js).
import { indexContent } from '../../shared/planner.js';

let loaded = null;

async function getJson(path) {
  const res = await fetch(path, { cache: path.endsWith('manifest.json') ? 'no-cache' : 'default' });
  if (!res.ok) throw new Error(`No se pudo cargar ${path}`);
  return res.json();
}

export async function loadContent() {
  if (loaded) return loaded;
  let manifest;
  try {
    manifest = await getJson('content/manifest.json');
    localStorage.setItem('zouba.manifest', JSON.stringify(manifest));
  } catch (error) {
    // Sin red: último manifiesto conocido (sus archivos con hash están en caché).
    const cached = localStorage.getItem('zouba.manifest');
    if (!cached) throw error;
    manifest = JSON.parse(cached);
  }
  const [stages, sounds, concepts, characters, lexicon] = await Promise.all([
    Promise.all(manifest.stages.map((s) => getJson(`content/${s.file}`))),
    getJson(`content/${manifest.files.sounds}`),
    getJson(`content/${manifest.files.concepts}`),
    getJson(`content/${manifest.files.characters}`),
    getJson(`content/${manifest.files.lexicon}`),
  ]);
  const index = indexContent(stages);
  const charactersById = new Map(characters.map((c) => [c.id, c]));
  const scenes = new Map(stages.flatMap((s) => s.scenes || []).map((sc) => [sc.id, sc]));
  loaded = { manifest, stages, sounds, concepts, characters: charactersById, lexicon, index, scenes };
  return loaded;
}

// Todas las rutas de audio y de ilustraciones de una etapa (para descargarla y usarla sin conexión).
export function stageMediaPaths(stage) {
  const paths = new Set();
  const add = (a) => a && Object.values(a).forEach((p) => p && paths.add(p));
  for (const u of stage.units) { add(u.audio); add(u.img); }
  for (const sc of stage.scenes || []) for (const l of sc.lines) add(l.audio);
  for (const d of stage.dialogues || []) for (const n of Object.values(d.nodes)) { add(n.say?.audio); add(n.fallback?.audio); }
  return [...paths];
}
