// On-device agents for the development build (react-native-executorch, XNNPACK on the CPU).
// The laptop serves each model as phone.pte (+ labels.json, tokenizer.json); files are cached on the phone, so the agents
// keep working away from the laptop. Expo Go has no ExecuTorch, so there the laptop answers instead.
// Inputs are prepared exactly as in training (scripts/agents/export_phone.py, common.thumb).
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { File, Paths } from 'expo-file-system';
import UPNG from 'upng-js';
import { CATEGORY_KEYS, COLOR_KEYS, DETECT_KEYS } from './onDeviceKeys';
import { client } from './store';
import { TIER, phoneCachedRegistered, registerPhone } from './agents';
import { ladder, type AgentId } from '@poosha/core/agents';

type RNE = typeof import('react-native-executorch');
const PHONE: AgentId[] = ['a3-attributes', 'b1-router', 'b9-moderation', 'b3-compat', 'a1-detector', 'a4-embedder', 'a2-cutout', 'b4-stylist'];
const FILES: Record<string, string[]> = {
  'a3-attributes': ['phone.pte', 'labels.json'],
  'b1-router': ['phone.pte', 'labels.json', 'tokenizer.json'],
  'b9-moderation': ['phone.pte', 'labels.json', 'tokenizer.json'],
  'b3-compat': ['phone.pte'],
  'a1-detector': ['phone.pte'],
  'a2-cutout': ['phone.pte'],
  'a4-embedder': ['phone.pte'],
  'b4-stylist': ['phone.pte', 'tokenizer.json', 'tokenizer_config.json'],
};
// B4 is hundreds of MB: downloaded only after the user turns it on in the Agents screen.
const B4_ON = 'poosha.b4.onPhone';
export async function phoneStylistOn() { return (await AsyncStorage.getItem(B4_ON)) === '1'; }
export async function setPhoneStylist(on: boolean) {
  await AsyncStorage.setItem(B4_ON, on ? '1' : '0');
  if (on) await initPhoneAgents();
}
// v2: files are cached per version (the version is in the URL path). The first list cached every update under the first
// version's file, so the phone ran old weights under a new version; it is dropped once and its files deleted.
const MANIFEST = 'poosha.phoneAgents.v2';
const OLD_MANIFEST = 'poosha.phoneAgents';
type Entry = { version: string; trained?: string; paths: Record<string, string> };

let rne: RNE | null = null;
const loaded = new Map<AgentId, { model: import('react-native-executorch').Model; extra: any }>();

/** Called once at start-up. Registers cached models at once, then refreshes them from the laptop when it is reachable. */
export async function initPhoneAgents() {
  if (Constants.executionEnvironment === ExecutionEnvironment.StoreClient) return phoneCachedRegistered(); // Expo Go
  try {
    rne = require('react-native-executorch') as RNE;
  } catch {
    return phoneCachedRegistered();
  }
  rne.setTelemetryEnabled(false); // no download analytics to the library's vendor
  const want = PHONE.filter((id) => ladder(id, TIER, { phone: true, laptop: false })[0] === 'phone');
  const old = await AsyncStorage.getItem(OLD_MANIFEST);
  if (old) {
    for (const e of Object.values(JSON.parse(old) as Record<string, Entry>))
      for (const p of Object.values(e.paths)) {
        try {
          new File(p.startsWith('file://') ? p : 'file://' + p).delete();
        } catch {
          // already gone
        }
      }
    await AsyncStorage.removeItem(OLD_MANIFEST);
  }
  const manifest: Record<string, Entry> = JSON.parse((await AsyncStorage.getItem(MANIFEST)) ?? '{}');
  // iOS moves the app's data folder to a new id when the app is reinstalled, so saved absolute paths go stale (the
  // phone then failed every model with AccessFailed). Paths are re-based onto today's Documents folder; a model whose
  // file is really gone is dropped and downloaded again below.
  for (const [id, e] of Object.entries(manifest)) {
    e.paths = Object.fromEntries(Object.entries(e.paths).map(([f, p]) => [f, rebase(p)]));
    if (!Object.values(e.paths).every((p) => new File(p.startsWith('file://') ? p : 'file://' + p).exists)) delete manifest[id];
  }
  await AsyncStorage.setItem(MANIFEST, JSON.stringify(manifest));
  for (const id of want) if (manifest[id]) register(id, manifest[id]);
  phoneCachedRegistered();
  try {
    const { agents } = await client.agents.list();
    for (const id of want) {
      const card = agents.find((a) => a.id === id);
      if (!card?.phone_pte_mb || manifest[id]?.version === card.version) continue;
      if (id === 'b4-stylist' && !(await phoneStylistOn())) continue;
      const urls = Object.fromEntries(FILES[id].map((f) => [f, client.agents.fileUrl(id, f, card.version)]));
      const paths = await rne.download(urls);
      manifest[id] = { version: card.version, trained: card.trained, paths };
      await AsyncStorage.setItem(MANIFEST, JSON.stringify(manifest));
      loaded.get(id)?.model.dispose();
      loaded.delete(id);
      register(id, manifest[id]);
    }
  } catch {
    // laptop away: the cached models (if any) are used
  }
}

const plain = (p: string) => p.replace(/^file:\/\//, '');
function rebase(p: string) {
  const i = p.indexOf('/Documents/');
  if (i < 0) return p;
  const docs = Paths.document.uri.replace(/^file:\/\//, '').replace(/\/$/, '');
  return (p.startsWith('file://') ? 'file://' : '') + docs + p.slice(i + '/Documents'.length);
}
const readJson = async (p: string) => JSON.parse(await new File(p.startsWith('file://') ? p : 'file://' + p).text());

function model(id: AgentId, e: Entry, extra?: () => Promise<any>) {
  return async () => {
    if (!loaded.has(id)) loaded.set(id, { model: rne!.loadModel(plain(e.paths['phone.pte'])), extra: extra ? await extra() : null });
    return loaded.get(id)!;
  };
}

const softmax = (a: Float32Array) => {
  const m = Math.max(...a), e = Array.from(a, (x) => Math.exp(x - m)), s = e.reduce((x, y) => x + y, 0);
  return e.map((x) => x / s);
};
const top = (p: number[], labels: string[]) => {
  const order = p.map((v, i) => [v, i]).sort((x, y) => y[0] - x[0]);
  return { value: labels[order[0][1]], p: +order[0][0].toFixed(3), alternatives: order.slice(1, 3).map(([v, i]) => [labels[i], +v.toFixed(3)]) };
};

function register(id: AgentId, e: Entry) {
  const tag = `${id}@${e.version} (phone)`;
  if (id === 'a4-embedder') {
    const get = model(id, e);
    registerPhone(id, async (input) => {
      const { model: m } = await get();
      const x = rne!.tensor('float32', [1, 3, 224, 224], (await a1Pixels(String(input.image), 224)).data);
      const out = rne!.tensor('float32', [1, 256]);
      try {
        m.execute('forward', [x], [out]);
        const vector = Array.from(out.getData(new Float32Array(256)), (v) => +v.toFixed(5));
        return { output: { vector, space: `${e.version}/${e.trained}` }, confidence: 1, model: tag };
      } finally {
        x.dispose();
        out.dispose();
      }
    });
  } else if (id === 'a3-attributes') {
    const get = model(id, e, () => readJson(e.paths['labels.json']));
    registerPhone(id, async (input) => {
      const { model: m, extra: labels } = await get();
      const x = rne!.tensor('float32', [1, 3, 224, 224], await a3Pixels(String(input.image)));
      const keys = ['category', 'color', 'season', 'style', 'type'] as const;
      const outs = keys.map((k) => rne!.tensor('float32', [1, labels[k].length]));
      try {
        m.execute('forward', [x], outs);
        const res: Record<string, ReturnType<typeof top>> = {};
        keys.forEach((k, i) => (res[k] = top(softmax(outs[i].getData(new Float32Array(labels[k].length))), labels[k])));
        return { output: res, confidence: Math.min(res.category.p, res.color.p), model: tag };
      } finally {
        x.dispose();
        outs.forEach((t) => t.dispose());
      }
    });
  } else if (id === 'b1-router' || id === 'b9-moderation') {
    const n = id === 'b1-router' ? 40 : 96;
    const get = model(id, e, async () => {
      const labels = await readJson(e.paths['labels.json']);
      const remap = new Map<number, number>((labels.keep as number[]).map((o, k) => [o, k]));
      return { labels, remap, tok: rne!.nlp.loadTokenizer(plain(e.paths['tokenizer.json'])) };
    });
    registerPhone(id, async (input) => {
      const { model: m, extra } = await get();
      const { labels, remap, tok } = extra;
      const unk = remap.get(3)!, pad = remap.get(1)!;
      const text = String(input.text ?? '').slice(0, 500);
      // B1 tags words: encode word by word (as the trainer's is_split_into_words did) and remember where each starts.
      const words = id === 'b1-router' ? text.replace(/[،؟!?.,]/g, ' $& ').split(/\s+/).filter(Boolean) : [text];
      const ids = [remap.get(0)!], first: number[] = [];
      for (const w of words) {
        const pieces = Array.from(tok.encode(w) as Int32Array).filter((t) => t > 3); // drop <s> </s> <pad> <unk> specials
        if (!pieces.length || ids.length + pieces.length >= n) continue;
        first.push(ids.length);
        for (const t of pieces) ids.push(remap.get(t) ?? unk);
      }
      ids.push(remap.get(2)!);
      const len = ids.length;
      const idT = rne!.tensor('int64', [1, n], BigInt64Array.from([...ids, ...Array(n - len).fill(pad)].map(BigInt)));
      const maskT = rne!.tensor('int64', [1, n], BigInt64Array.from(Array.from({ length: n }, (_, i) => BigInt(i < len ? 1 : 0))));
      try {
        if (id === 'b9-moderation') {
          const out = rne!.tensor('float32', [1, 2]);
          m.execute('forward', [idT, maskT], [out]);
          const p = softmax(out.getData(new Float32Array(2)));
          out.dispose();
          return { output: { label: p[1] >= 0.7 ? 'offensive' : 'ok', p_offensive: +p[1].toFixed(3) }, confidence: Math.max(p[0], p[1]), model: tag };
        }
        const nI = labels.intents.length, nT = labels.tags.length;
        const oi = rne!.tensor('float32', [1, nI]), ot = rne!.tensor('float32', [1, n, nT]);
        m.execute('forward', [idT, maskT], [oi, ot]);
        const p = softmax(oi.getData(new Float32Array(nI))), tags = ot.getData(new Float32Array(n * nT));
        oi.dispose();
        ot.dispose();
        const order = p.map((v, i) => [v, i]).sort((a, b) => b[0] - a[0]);
        const slots: Record<string, string[]> = {};
        first.forEach((pos, w) => {
          const row = tags.subarray(pos * nT, pos * nT + nT);
          const t = labels.tags[row.indexOf(Math.max(...row))] as string;
          if (t === 'O') return;
          const [kind, name] = t.split(/-(.*)/s);
          if (kind === 'B' || !slots[name]) (slots[name] ??= []).push(words[w]);
          else slots[name][slots[name].length - 1] += ' ' + words[w];
        });
        return {
          output: { intent: labels.intents[order[0][1]], alternative: [labels.intents[order[1][1]], +order[1][0].toFixed(3)], slots },
          confidence: order[0][0],
          model: tag,
        };
      } finally {
        idT.dispose();
        maskT.dispose();
      }
    });
  } else if (id === 'b4-stylist') {
    // One chat session holds the model (~0.5 GB); it is reset to the system prompt for each request and let go after
    // two idle minutes so iOS does not end the app for memory.
    let session: Promise<import('react-native-executorch').LLMChatSession> | null = null, sys = '', idle: ReturnType<typeof setTimeout> | undefined;
    const drop = async () => { const s = session; session = null; if (s) (await s).dispose(); };
    registerPhone(id, async (input) => {
      const system = String(input.system), user = String(input.user);
      clearTimeout(idle);
      if (session && sys !== system) await drop();
      if (!session) {
        sys = system;
        session = rne!.createLLMChatSession(
          { modelPath: plain(e.paths['phone.pte']), tokenizerPath: plain(e.paths['tokenizer.json']), tokenizerConfigPath: plain(e.paths['tokenizer_config.json']) },
          { generationConfig: { enableThinking: false, maxNewTokens: 500, temperature: 0.2 }, initialMessages: [{ role: 'system', content: system }] },
        );
        session.catch(() => (session = null));
      }
      const s = await session;
      try {
        s.reset();
        const r = await s.sendMessage(user);
        const last = r.messages[r.messages.length - 1];
        const text = typeof last?.content === 'string' ? last.content : '';
        return { output: { text }, confidence: /\{[\s\S]*"looks"[\s\S]*\}/.test(text) ? 1 : 0, model: tag };
      } finally {
        idle = setTimeout(() => void drop(), 120_000);
      }
    });
  } else if (id === 'a2-cutout') {
    const get = model(id, e);
    registerPhone(id, async (input) => {
      const { model: m } = await get();
      const { data } = await a1Pixels(String(input.image), 256, true);
      const x = rne!.tensor('float32', [1, 3, 256, 256], data), out = rne!.tensor('float32', [1, 1, 64, 64]);
      try {
        m.execute('forward', [x], [out]);
        const p = out.getData(new Float32Array(64 * 64));
        let bin = '', fg = 0, sure = 0;
        for (const v of p) {
          bin += String.fromCharCode(Math.round(v * 255));
          if (v > 0.5) fg++;
          if (v < 0.2 || v > 0.8) sure++;
        }
        return { output: { mask: btoa(bin), size: 64, fg: +(fg / p.length).toFixed(3) }, confidence: +(sure / p.length).toFixed(3), model: tag };
      } finally {
        x.dispose();
        out.dispose();
      }
    });
  } else if (id === 'a1-detector') {
    const get = model(id, e);
    registerPhone(id, async (input) => {
      const { model: m } = await get();
      const { data, nw, nh, px, py } = await a1Pixels(String(input.image));
      const C = DETECT_KEYS.length, N = 40 * 40;
      const x = rne!.tensor('float32', [1, 3, 320, 320], data);
      const outs = [rne!.tensor('float32', [1, C, 40, 40]), rne!.tensor('float32', [1, 2, 40, 40]), rne!.tensor('float32', [1, 2, 40, 40])];
      try {
        m.execute('forward', [x], outs);
        const peaks = outs[0].getData(new Float32Array(C * N)), size = outs[1].getData(new Float32Array(2 * N)), off = outs[2].getData(new Float32Array(2 * N));
        const thresh = Number(input.thresh ?? 0.3), boxes: { x: number; y: number; w: number; h: number; category: string; p: number }[] = [];
        for (let c = 0; c < C; c++)
          for (let i = 0; i < N; i++) {
            const p = peaks[c * N + i];
            if (p < thresh) continue;
            const gy = Math.floor(i / 40), gx = i % 40;
            const cx = (gx + off[i]) * 8, cy = (gy + off[N + i]) * 8, w = size[i], h = size[N + i];
            const x0 = Math.max(0, (cx - w / 2 - px) / nw), y0 = Math.max(0, (cy - h / 2 - py) / nh);
            boxes.push({ x: +x0.toFixed(4), y: +y0.toFixed(4), w: +Math.min(1 - x0, w / nw).toFixed(4), h: +Math.min(1 - y0, h / nh).toFixed(4), category: DETECT_KEYS[c], p: +p.toFixed(3) });
          }
        boxes.sort((a, b) => b.p - a.p);
        return { output: { boxes: boxes.slice(0, 30) }, confidence: boxes[0]?.p ?? 0, model: tag };
      } finally {
        x.dispose();
        outs.forEach((t) => t.dispose());
      }
    });
  } else if (id === 'b3-compat') {
    const get = model(id, e);
    registerPhone(id, async (input) => {
      const { model: m } = await get();
      const pieces = ((input.pieces as { category?: string; color?: string }[]) ?? []).slice(0, 8);
      if (pieces.length < 2) throw new Error('۲ تا ۸ لباس لازم است');
      // Category and colour only on the phone (the photo part is masked, as for closet items without photos).
      const idx = (keys: readonly string[], v: string | undefined, d: number) => BigInt(Math.max(0, v ? keys.indexOf(v) : d));
      const cat = BigInt64Array.from({ length: 8 }, (_, i) => (i < pieces.length ? idx(CATEGORY_KEYS, pieces[i].category, CATEGORY_KEYS.indexOf('accessory')) : 0n));
      const col = BigInt64Array.from({ length: 8 }, (_, i) => (i < pieces.length ? idx(COLOR_KEYS, pieces[i].color, 0) : 0n));
      const t = [
        rne!.tensor('float32', [1, 8, 1280]),
        rne!.tensor('float32', [1, 8]),
        rne!.tensor('int64', [1, 8], cat),
        rne!.tensor('int64', [1, 8], col),
        rne!.tensor('bool', [1, 8], Uint8Array.from({ length: 8 }, (_, i) => (i < pieces.length ? 1 : 0))),
      ];
      const out = rne!.tensor('float32', [1]);
      try {
        m.execute('forward', t, [out]);
        const s = 1 / (1 + Math.exp(-out.getData(new Float32Array(1))[0]));
        return { output: { score: +s.toFixed(3) }, confidence: 1, model: tag };
      } finally {
        t.forEach((x) => x.dispose());
        out.dispose();
      }
    });
  }
}

/**
 * A3 input, as common.thumb + the eval transform: fit into 60x80 on white (transparency → white), upscale to 240x320
 * (bilinear), centre-crop 224, scale to [-1, 1], channels first.
 */
async function a3Pixels(src: string): Promise<Float32Array> {
  let uri = src;
  if (src.startsWith('data:')) {
    const f = new File(Paths.cache, `a3-${Date.now()}.${src.startsWith('data:image/png') ? 'png' : 'jpg'}`);
    const b64 = src.split(',')[1], bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    await f.write(bytes);
    uri = f.uri;
  }
  const ctx = ImageManipulator.manipulate(uri);
  const probe = await ctx.renderAsync();
  const s = Math.min(60 / probe.width, 80 / probe.height);
  const w = Math.max(1, Math.round(probe.width * s)), h = Math.max(1, Math.round(probe.height * s));
  ctx.resize({ width: w, height: h });
  const png = await (await ctx.renderAsync()).saveAsync({ format: SaveFormat.PNG, base64: true });
  const bin = atob(png.base64!), raw = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
  const dec = UPNG.decode(raw.buffer as ArrayBuffer), rgba = new Uint8Array(UPNG.toRGBA8(dec)[0]);
  // 60x80 white canvas, photo centred
  const thumb = new Float32Array(60 * 80 * 3).fill(255), ox = Math.floor((60 - dec.width) / 2), oy = Math.floor((80 - dec.height) / 2);
  for (let y = 0; y < dec.height; y++)
    for (let x = 0; x < dec.width; x++) {
      const i = (y * dec.width + x) * 4, a = rgba[i + 3] / 255, o = ((y + oy) * 60 + (x + ox)) * 3;
      for (let c = 0; c < 3; c++) thumb[o + c] = rgba[i + c] * a + 255 * (1 - a);
    }
  // ×4 bilinear to 240x320 (half-pixel centres), crop 224 at (8, 48)
  const out = new Float32Array(3 * 224 * 224);
  for (let y = 0; y < 224; y++) {
    const sy = Math.min(79, Math.max(0, (y + 48 + 0.5) / 4 - 0.5)), y0 = Math.floor(sy), y1 = Math.min(79, y0 + 1), fy = sy - y0;
    for (let x = 0; x < 224; x++) {
      const sx = Math.min(59, Math.max(0, (x + 8 + 0.5) / 4 - 0.5)), x0 = Math.floor(sx), x1 = Math.min(59, x0 + 1), fx = sx - x0;
      for (let c = 0; c < 3; c++) {
        const v =
          (thumb[(y0 * 60 + x0) * 3 + c] * (1 - fx) + thumb[(y0 * 60 + x1) * 3 + c] * fx) * (1 - fy) +
          (thumb[(y1 * 60 + x0) * 3 + c] * (1 - fx) + thumb[(y1 * 60 + x1) * 3 + c] * fx) * fy;
        out[c * 224 * 224 + y * 224 + x] = v / 127.5 - 1;
      }
    }
  }
  return out;
}

/** A1 (320) and A4 (224) input, as train_a1_detector.letterbox / train_a4_embedder.square: fit into S×S on white,
 * ImageNet mean/std, channels first. */
// stretch: resize to S x S (A2 is trained on stretched crops); otherwise fit and pad with white (A1, A4).
async function a1Pixels(src: string, S = 320, stretch = false) {
  let uri = src;
  if (src.startsWith('data:')) {
    const f = new File(Paths.cache, `a1-${Date.now()}.${src.startsWith('data:image/png') ? 'png' : 'jpg'}`);
    const b64 = src.split(',')[1], bin = atob(b64), bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    await f.write(bytes);
    uri = f.uri;
  }
  const ctx = ImageManipulator.manipulate(uri);
  const probe = await ctx.renderAsync();
  const r = S / Math.max(probe.width, probe.height);
  const nw = stretch ? S : Math.max(1, Math.round(probe.width * r)), nh = stretch ? S : Math.max(1, Math.round(probe.height * r));
  ctx.resize({ width: nw, height: nh });
  const png = await (await ctx.renderAsync()).saveAsync({ format: SaveFormat.PNG, base64: true });
  const bin = atob(png.base64!), raw = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) raw[i] = bin.charCodeAt(i);
  const dec = UPNG.decode(raw.buffer as ArrayBuffer), rgba = new Uint8Array(UPNG.toRGBA8(dec)[0]);
  const px = Math.floor((S - dec.width) / 2), py = Math.floor((S - dec.height) / 2);
  const mean = [0.485, 0.456, 0.406], std = [0.229, 0.224, 0.225], P = S * S;
  const data = new Float32Array(3 * P);
  for (let c = 0; c < 3; c++) data.fill((1 - mean[c]) / std[c], c * P, (c + 1) * P); // white padding
  for (let y = 0; y < dec.height; y++)
    for (let x = 0; x < dec.width; x++) {
      const i = (y * dec.width + x) * 4, a = rgba[i + 3] / 255, o = (y + py) * S + (x + px);
      for (let c = 0; c < 3; c++) data[c * P + o] = ((rgba[i + c] * a + 255 * (1 - a)) / 255 - mean[c]) / std[c];
    }
  return { data, nw: dec.width, nh: dec.height, px, py };
}
