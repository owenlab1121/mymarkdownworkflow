// 下載語意搜尋模型（約 16 MB）到 app/model/，並核對 SHA-256。解壓縮用系統內建的 unzip（Windows 用 tar）。
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

const V = '1.26.0-beta36', A = 'langchain4j-embeddings-bge-small-zh-v15-q';
const URL_ = `https://repo1.maven.org/maven2/dev/langchain4j/${A}/${V}/${A}-${V}.jar`;
const JAR = 'c05fccac32a9c762d2bf27f3bee3af27992fcb0c7a591fceaf3e6bd03b5c1f67';
const ONNX = '15b717c382bcb518ba457b93ea6850ede7f4f1cd8937454aa06972366cd19bcc';
const VOCAB = '8550a78ca2dd304e6a4b45baa9780db8a93cfacc564b4d1c319905db0122f1e4';
const check = (name, data, want) => { const got = createHash('sha256').update(data).digest('hex'); if (got !== want) throw Error(`${name} 的 SHA-256 不符：${got}`); };

const out = fileURLToPath(new URL('../app/model/', import.meta.url)), tmp = mkdtempSync(path.join(tmpdir(), 'bge-'));
try {
  const r = await fetch(URL_); if (!r.ok) throw Error(`下載失敗：HTTP ${r.status}`);
  const jar = Buffer.from(await r.arrayBuffer()), file = path.join(tmp, 'model.jar'); check('套件', jar, JAR); writeFileSync(file, jar);
  const names = ['bge-small-zh-v1.5-q.onnx', 'bge-small-zh-v1.5-q-tokenizer.json'];
  if (process.platform === 'win32') execFileSync(path.join(process.env.SystemRoot, 'System32', 'tar.exe'), ['-xf', file, '-C', tmp, ...names]); // Windows 內建的 tar 可以解 zip
  else execFileSync('unzip', ['-q', file, ...names, '-d', tmp]);
  const onnx = readFileSync(path.join(tmp, 'bge-small-zh-v1.5-q.onnx')); check('模型', onnx, ONNX);
  const map = JSON.parse(readFileSync(path.join(tmp, 'bge-small-zh-v1.5-q-tokenizer.json'), 'utf8')).model.vocab;
  const words = []; for (const [w, i] of Object.entries(map)) words[i] = w;
  const vocab = Buffer.from(words.join('\n')); check('字彙表', vocab, VOCAB);
  mkdirSync(out, { recursive: true }); writeFileSync(path.join(out, 'bge.onnx'), onnx); writeFileSync(path.join(out, 'vocab.txt'), vocab);
  console.log('模型已放到 ' + out);
} finally { rmSync(tmp, { recursive: true, force: true }); }
