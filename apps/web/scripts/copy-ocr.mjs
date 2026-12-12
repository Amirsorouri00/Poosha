// Copies the open-source OCR engine (tesseract.js, Apache-2.0) and its Persian + English data from
// node_modules into public/ocr so receipt photos are read in the browser from this app's own origin:
// no CDN, works offline once cached, and the photo never leaves the device. Not committed (see .gitignore).
import { copyFileSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const out = join(dirname(new URL(import.meta.url).pathname), '..', 'public', 'ocr');
mkdirSync(join(out, 'core'), { recursive: true });
mkdirSync(join(out, 'lang'), { recursive: true });
const dist = dirname(require.resolve('tesseract.js/dist/worker.min.js'));
copyFileSync(join(dist, 'worker.min.js'), join(out, 'worker.min.js'));
const core = dirname(require.resolve('tesseract.js-core/package.json'));
for (const f of ['tesseract-core-lstm.wasm.js', 'tesseract-core-simd-lstm.wasm.js', 'tesseract-core-relaxedsimd-lstm.wasm.js']) copyFileSync(join(core, f), join(out, 'core', f));
for (const l of ['fas', 'eng']) copyFileSync(join(dirname(require.resolve(`@tesseract.js-data/${l}/package.json`)), '4.0.0_best_int', `${l}.traineddata.gz`), join(out, 'lang', `${l}.traineddata.gz`));
console.log('ocr assets ->', out);

// The on-device background model runs on onnxruntime-web (MIT). Its WebAssembly files are served from public/ort too.
const ort = dirname(require.resolve('onnxruntime-web'));
const ortOut = join(out, '..', 'ort');
mkdirSync(ortOut, { recursive: true });
for (const f of ['ort-wasm-simd-threaded.mjs', 'ort-wasm-simd-threaded.wasm', 'ort-wasm-simd-threaded.jsep.mjs', 'ort-wasm-simd-threaded.jsep.wasm']) copyFileSync(join(ort, f), join(ortOut, f));
console.log('onnx runtime ->', ortOut);
