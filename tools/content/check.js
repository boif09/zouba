// CLI: valida content/src (errores → exit 1; avisos solo se listan).
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { loadContent, validate } from "./lib.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const srcDir = process.argv[2] ? resolve(process.argv[2]) : resolve(root, "content/src");

const content = loadContent(srcDir);
const { errors, warnings } = validate(content);
const nUnits = content.stages.reduce((n, s) => n + (s.units?.length ?? 0), 0);

console.log(`content:check — ${content.stages.length} etapas, ${nUnits} unidades`);
console.log(`AVISOS (${warnings.length})`);
for (const w of warnings) console.log(`  · ${w}`);
console.log(`ERRORES (${errors.length})`);
for (const e of errors) console.log(`  ✗ ${e}`);
process.exit(errors.length ? 1 : 0);
