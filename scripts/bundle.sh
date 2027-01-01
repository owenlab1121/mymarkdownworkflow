#!/bin/bash
# 產生 app/editor.js、app/kb-worker.js，並放入 onnxruntime 的 wasm
set -e; cd "$(dirname "$0")/.."; B=node_modules/.bin/esbuild
"$B" editor-src/editor.js --bundle --minify --charset=utf8 --legal-comments=eof --target=chrome140 --outfile=app/editor.js
"$B" kb-src/worker.js --bundle --minify --charset=utf8 --legal-comments=eof --platform=node --target=node22 --define:import.meta.url=__META_URL --banner:js='const __META_URL=require("node:url").pathToFileURL(__filename).href;' --outfile=app/kb-worker.js
mkdir -p app/vendor; cp node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.{mjs,wasm} app/vendor/
