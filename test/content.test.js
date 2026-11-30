import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, readdirSync, writeFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadContent, validate, forceTts, pyNum, pyPlain, resolveWithLexicon } from "../tools/content/lib.js";
import { buildContent } from "../tools/content/build.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const srcDir = join(root, "content/src");
const defaults = JSON.parse(readFileSync(join(srcDir, "polyphones.json"), "utf8")).defaults;
const tmp = () => mkdtempSync(join(tmpdir(), "zouba-content-"));

test("el contenido real valida sin errores", () => {
  const { errors } = validate(loadContent(srcDir));
  assert.deepEqual(errors, []);
});

test("la fuente china recortada cubre todos los hanzi del contenido", () => {
  // Si falla: python tools/fonts/subset.py (y commitear public/fonts).
  const covered = new Set(JSON.parse(readFileSync(join(root, "public/fonts/chars.json"), "utf8")));
  const missing = new Set();
  for (const f of readdirSync(srcDir).filter((x) => x.endsWith(".json"))) {
    for (const c of readFileSync(join(srcDir, f), "utf8")) if (/\p{Script=Han}/u.test(c) && !covered.has(c)) missing.add(c);
  }
  assert.deepEqual([...missing], []);
});

test("pinyin forzado para TTS", () => {
  assert.equal(forceTts("银行", "yín háng", defaults), "银[h][áng]");
  assert.equal(forceTts("还了", "huán le", defaults), "[h][uán]了");
  assert.equal(forceTts("一点儿", "yī diǎn r", defaults), "一点儿");
  assert.equal(forceTts("银行在哪儿？", "yín xíng zài nǎ r", defaults), "银行在哪儿？");
  assert.equal(forceTts("不行", "bú xíng", defaults), "不行");
});

test("derivados de pinyin", () => {
  assert.equal(pyNum("yín háng"), "yin2 hang2");
  assert.equal(pyNum("xiè xie"), "xie4 xie5");
  assert.equal(pyPlain("nǚ ér"), "nver");
  assert.equal(resolveWithLexicon("慢慢说", { 慢: "màn", 说: "shuō", 慢慢: "màn màn" }), "màn màn shuō");
});

test("el validador detecta errores típicos", () => {
  const c = loadContent(srcDir);
  c.stages[0].units[0].py = "nǐ";
  c.stages[0].units[1].zh = "您好1";
  c.stages[1].units[0].id = c.stages[0].units[0].id;
  const { errors } = validate(c);
  assert.ok(errors.some((e) => /hanzi vs/.test(e)));
  assert.ok(errors.some((e) => /cifras/.test(e)));
  assert.ok(errors.some((e) => /id repetido/.test(e)));
});

test("build determinista, completo y sin restos", () => {
  const out = tmp();
  const jobs = join(out, "jobs.json");
  try {
    const a = buildContent({ srcDir, outDir: out, jobsPath: jobs });
    const manifestA = readFileSync(join(out, "manifest.json"), "utf8");
    const jobsA = readFileSync(jobs, "utf8");
    const b = buildContent({ srcDir, outDir: out, jobsPath: jobs });
    assert.equal(readFileSync(join(out, "manifest.json"), "utf8"), manifestA);
    assert.equal(readFileSync(jobs, "utf8"), jobsA);
    assert.equal(a.manifest.version, b.manifest.version);

    const m = JSON.parse(manifestA);
    assert.match(m.version, /^[0-9a-f]{8}$/);
    for (const f of [...m.stages.map((s) => s.file), ...Object.values(m.files)]) assert.ok(readdirSync(out).includes(f), f);

    // Todos los términos de conceptos se resuelven en el léxico compilado.
    const lex = JSON.parse(readFileSync(join(out, m.files.lexicon), "utf8"));
    const concepts = JSON.parse(readFileSync(join(out, m.files.concepts), "utf8"));
    for (const [id, c] of Object.entries(concepts)) for (const t of c.any) assert.ok(lex[t] || resolveWithLexicon(t, lex), `${id}:${t}`);

    // Campos derivados y audio.
    const st0 = JSON.parse(readFileSync(join(out, m.stages[0].file), "utf8"));
    const u = st0.units.find((x) => x.id === "w.nihao");
    assert.equal(u.py_num, "ni3 hao3");
    assert.equal(u.py_plain, "nihao");
    assert.match(u.audio.normal, /^media\/audio\/[0-9a-f]{12}\.ogg$/);
    assert.ok(u.audio.slow);
    const list = JSON.parse(jobsA);
    assert.ok(list.some((j) => j.file === u.audio.normal && j.speed === 1 && j.text === u.tts));
    assert.ok(list.some((j) => j.file === u.audio.slow && j.speed === 0.8));
    assert.equal(new Set(list.map((j) => j.file)).size, list.length);

    // Ilustraciones: copiadas con hash, referenciadas desde la unidad, y piezas de las palabras.
    const st1 = JSON.parse(readFileSync(join(out, m.stages[1].file), "utf8"));
    const ren = [...st0.units, ...st1.units].find((x) => x.id === "b.ren"); // 人 se enseña ya en «En el avión» (etapa 0)
    assert.match(ren.img.draw, /^content\/img\/ren\.[0-9a-f]{8}\.webp$/);
    assert.match(ren.img.strokes, /^content\/img\/ren-trazos\.[0-9a-f]{8}\.webp$/);
    for (const p of Object.values(ren.img)) assert.ok(readdirSync(join(out, "img")).includes(p.slice("content/img/".length)), p);
    assert.deepEqual(st1.units.find((x) => x.id === "h.chukou").blocks, ["b.chu", "b.kou"]);
    assert.deepEqual(st1.units.find((x) => x.id === "b.xiu").blocks, ["b.ren", "b.mu"]);
    assert.equal(ren.blocks, undefined);
    assert.deepEqual(st0.units.find((x) => x.id === "h0.youren").blocks, ["b.ren"], "有人 lleva la pieza 人");

    // Archivos antiguos con hash se eliminan al recompilar.
    writeFileSync(join(out, "etapa-0.deadbeef.json"), "{}");
    writeFileSync(join(out, "lexicon.00000000.json"), "{}");
    writeFileSync(join(out, "img", "ren.deadbeef.webp"), "x");
    buildContent({ srcDir, outDir: out, jobsPath: jobs });
    const left = readdirSync(out);
    assert.ok(!left.includes("etapa-0.deadbeef.json") && !left.includes("lexicon.00000000.json"));
    assert.ok(!readdirSync(join(out, "img")).includes("ren.deadbeef.webp"));
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("el build falla si falta una ilustración", () => {
  const out = tmp();
  try {
    assert.throws(() => buildContent({ srcDir, outDir: out, jobsPath: join(out, "j.json"), imgDir: join(out, "vacio") }), /Faltan \d+ imágenes/);
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});

test("el build falla si hay errores de validación", () => {
  const src = tmp();
  const out = tmp();
  try {
    for (const f of readdirSync(srcDir)) writeFileSync(join(src, f), readFileSync(join(srcDir, f)));
    const e0 = JSON.parse(readFileSync(join(src, "etapa-0.json"), "utf8"));
    e0.units[0].py = "nǐ";
    writeFileSync(join(src, "etapa-0.json"), JSON.stringify(e0));
    assert.throws(() => buildContent({ srcDir: src, outDir: out, jobsPath: join(out, "j.json") }), /errores/);
  } finally {
    rmSync(src, { recursive: true, force: true });
    rmSync(out, { recursive: true, force: true });
  }
});
