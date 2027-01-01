// 產生 app/editor.js、app/kb-worker.js，並放入 onnxruntime 的 wasm
import { build } from 'esbuild';
import { copyFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
process.chdir(fileURLToPath(new URL('..', import.meta.url)));
const common = { bundle: true, minify: true, charset: 'utf8', legalComments: 'eof', logLevel: 'info' };
await build({ ...common, entryPoints: ['editor-src/editor.js'], target: 'chrome140', outfile: 'app/editor.js' });
await build({ ...common, entryPoints: ['kb-src/worker.js'], platform: 'node', target: 'node22', outfile: 'app/kb-worker.js',
  define: { 'import.meta.url': '__META_URL' }, banner: { js: 'const __META_URL=require("node:url").pathToFileURL(__filename).href;' } });
mkdirSync('app/vendor', { recursive: true });
for (const x of ['mjs', 'wasm']) copyFileSync(`node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.${x}`, `app/vendor/ort-wasm-simd-threaded.${x}`);
