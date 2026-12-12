// Downloads the on-device background-removal model into public/models (not committed; weights are kept apart from code).
// Model: ISNet "general use" (DIS, Qin et al.), Apache-2.0 — https://github.com/xuebinqin/DIS — as the ONNX export
// published by the rembg project (MIT). About 170 MB, downloaded once and then cached by the browser.
// Run only on purpose:  npm run fetch-model -w @poosha/web
import { createWriteStream, existsSync, mkdirSync, renameSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';

const URL_ = 'https://github.com/danielgatis/rembg/releases/download/v0.0.0/isnet-general-use.onnx';
const out = join(dirname(new URL(import.meta.url).pathname), '..', 'public', 'models');
const file = join(out, 'isnet.onnx');
if (existsSync(file)) { console.log('already there:', file, statSync(file).size, 'bytes'); process.exit(0); }
mkdirSync(out, { recursive: true });
const res = await fetch(URL_);
if (!res.ok || !res.body) throw new Error('download failed: HTTP ' + res.status);
await pipeline(Readable.fromWeb(res.body), createWriteStream(file + '.part'));
renameSync(file + '.part', file);
console.log('model ->', file, statSync(file).size, 'bytes');
