// Copia ts-fsrs (bundle UMD autocontenido) a shared/vendor/ como módulo ES usable desde Node y el navegador.
// Uso: npm run vendor  (tras actualizar la versión de ts-fsrs en devDependencies)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const pkg = JSON.parse(fs.readFileSync(path.join(root, 'node_modules', 'ts-fsrs', 'package.json'), 'utf8'));
const umdPath = path.join(root, 'node_modules', 'ts-fsrs', 'dist', 'index.umd.js');
const umd = fs.readFileSync(umdPath, 'utf8');

const header = /^\(function\(global, factory\) \{[\s\S]*?\}\)\(this, function\(exports\) \{/;
if (!header.test(umd)) throw new Error('Formato UMD inesperado: revisa tools/vendor.js');
const body = umd.replace(header, '(function(exports) {').replace(/\}\);\s*$/, '})(__m);');

const names = ['FSRS', 'fsrs', 'createEmptyCard', 'generatorParameters', 'Rating', 'State'];
const out = `// Generado por tools/vendor.js a partir de ts-fsrs ${pkg.version} (MIT). No editar a mano.
const __m = {};
${body}
export const { ${names.join(', ')} } = __m;
export default __m;
`;
const dest = path.join(root, 'shared', 'vendor', 'ts-fsrs.js');
fs.mkdirSync(path.dirname(dest), { recursive: true });
fs.writeFileSync(dest, out);
console.log(`ts-fsrs ${pkg.version} → ${path.relative(root, dest)} (${Math.round(out.length / 1024)} KB)`);
