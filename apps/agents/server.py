"""Poosha agents service: the laptop rung of the phone → laptop → rules ladder (docs/agent-experts-plan.md).

Serves every trained expert from ~/PooshaModels/agents/<id>/ (card.json + weights) behind one envelope:
  POST /agents/<id>  {input, version, locale}  →  {output, confidence, ms, ranOn: "laptop", model}
The API proxies /agents/<id> here (POOSHA_AGENTS_URL). Photos arrive as data URLs and are never written to disk.

Run:  ~/PooshaModels/agents-venv/bin/python -m uvicorn server:app --app-dir apps/agents --host 127.0.0.1 --port 8110
"""
import base64, io, json, sys, threading, time
from pathlib import Path

from fastapi import FastAPI, HTTPException
from pydantic import BaseModel

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts" / "agents"))
from common import AGENTS  # noqa: E402

app = FastAPI(title="Poosha agents", version="0.1")
_lock = threading.Lock()
_loaded: dict = {}
HANDLERS: dict = {}


def handler(agent_id):
    def deco(fn):
        HANDLERS[agent_id] = fn
        return fn
    return deco


def card(agent_id):
    p = AGENTS / agent_id / "card.json"
    return json.loads(p.read_text()) if p.exists() else None


def image(data_url: str):
    from PIL import Image
    try:
        im = Image.open(io.BytesIO(base64.b64decode(data_url.split(",", 1)[1])))
        if im.mode in ("RGBA", "LA", "P"):  # cut-outs: transparent background → white, as in the training photos
            im = im.convert("RGBA"); bg = Image.new("RGBA", im.size, (255, 255, 255, 255)); bg.alpha_composite(im); im = bg
        return im.convert("RGB")
    except Exception:
        raise HTTPException(422, "تصویر نامعتبر است")


# ---------- A3 attribute reader ----------
@handler("a3-attributes")
def a3(inp: dict):
    import torch
    net, labels, tf = _a3()
    with torch.no_grad():
        outs = [o.softmax(1)[0] for o in net(tf(image(inp["image"])).unsqueeze(0))]
    res = {}
    for key, p in zip(["category", "color", "season", "style", "type"], outs):
        top = p.topk(3)
        res[key] = {"value": labels[key][top.indices[0]], "p": round(float(top.values[0]), 3),
                    "alternatives": [[labels[key][i], round(float(v), 3)] for v, i in zip(top.values[1:], top.indices[1:])]}
    return res, min(res["category"]["p"], res["color"]["p"])


def _a3():
    import torch
    from torchvision import transforms as T
    if "a3" not in _loaded:
        from train_a3_attributes import Net
        labels = json.loads((AGENTS / "a3-attributes/labels.json").read_text())
        net = Net(len(labels["type"]))
        net.load_state_dict(torch.load(AGENTS / "a3-attributes/model.pt", map_location="cpu"))
        _loaded["a3"] = (net.eval(), labels, T.Compose([T.Lambda(__import__("common").thumb), T.Resize(240), T.CenterCrop(224), T.ToTensor(), T.Normalize([0.5] * 3, [0.5] * 3)]))
    return _loaded["a3"]


# ---------- A1 garment detector ----------
@handler("a1-detector")
def a1(inp: dict):
    """Boxes as fractions of the photo: [{x, y, w, h, category, p}], best first. Confidence: the best box's score."""
    import torch
    from train_a1_detector import CLASSES, decode, letterbox, to_tensor
    net = _a1()
    im = image(inp["image"])
    lb, r, px, py = letterbox(im)
    with torch.no_grad():
        res = decode(*net(to_tensor(lb).unsqueeze(0)), k=30, thresh=float(inp.get("thresh", 0.3)))[0]
    W, H = im.size
    boxes = [{"x": round(max(0, (x0 - px) / r / W), 4), "y": round(max(0, (y0 - py) / r / H), 4),
              "w": round(min(1, (x1 - x0) / r / W), 4), "h": round(min(1, (y1 - y0) / r / H), 4),
              "category": CLASSES[c], "p": round(s, 3)} for x0, y0, x1, y1, s, c in res]
    return {"boxes": boxes}, (boxes[0]["p"] if boxes else 0.0)


def _a1():
    """Reloads when model.pt changes (the trainer saves the best epoch while it runs)."""
    import torch
    from train_a1_detector import Detector, PhoneDetector
    f = AGENTS / "a1-detector/model.pt"
    stamp = f.stat().st_mtime
    if _loaded.get("a1", (None, 0))[1] != stamp:
        m = Detector(pretrained=False)
        m.load_state_dict(torch.load(f, map_location="cpu"))
        _loaded["a1"] = (PhoneDetector(m.eval()).eval(), stamp)
    return _loaded["a1"][0]


@handler("a4-embedder")
def a4(inp: dict):
    """A garment photo -> {vector: 256 numbers, unit length}; compare two with a dot product (1 = same look)."""
    import torch
    from train_a4_embedder import NORM, square
    net = _a4()
    with torch.no_grad():
        v = net(NORM(square(image(inp["image"]).convert("RGB"))).unsqueeze(0))[0]
    c = card("a4-embedder") or {}
    # space: vectors are comparable only within one trained model (the trainer re-saves the best epoch while it runs)
    return {"vector": [round(float(x), 5) for x in v], "space": f"{c.get('version')}/{c.get('trained')}"}, 1.0


def _a4():
    """Reloads when model.pt changes (the trainer saves the best epoch while it runs)."""
    import torch
    from train_a4_embedder import Student
    f = AGENTS / "a4-embedder/model.pt"
    stamp = f.stat().st_mtime
    if _loaded.get("a4", (None, 0))[1] != stamp:
        m = Student(pretrained=False)
        m.load_state_dict(torch.load(f, map_location="cpu"))
        _loaded["a4"] = (m.eval(), stamp)
    return _loaded["a4"][0]


# ---------- B1 intent router (also B6 shopping search) ----------
def _text_model(key, agent_id, build):
    import torch
    from transformers import AutoModel, AutoTokenizer
    if key not in _loaded:
        from common import WEIGHTS
        base = WEIGHTS / "multilingual-e5-small"
        labels = json.loads((AGENTS / f"{agent_id}/labels.json").read_text())
        enc = AutoModel.from_pretrained(base)
        enc.embeddings.word_embeddings = torch.nn.Embedding(len(labels["keep"]), enc.config.hidden_size)
        net = build(enc, labels)
        net.load_state_dict(torch.load(AGENTS / f"{agent_id}/model.pt", map_location="cpu"))
        tokz = AutoTokenizer.from_pretrained(base)
        remap = {o: k for k, o in enumerate(labels["keep"])}
        _loaded[key] = (net.eval(), tokz, remap, labels)
    return _loaded[key]


@handler("b1-router")
def b1(inp: dict):
    import re
    import torch
    from train_b1_router import Router
    from data_b1_intents import tok
    net, tokz, remap, labels = _text_model("b1", "b1-router", lambda enc, l: Router(enc, len(l["intents"]), len(l["tags"])))
    words = tok(str(inp.get("text", ""))[:300])
    if not words:
        raise HTTPException(422, "متن خالی است")
    enc = tokz(words, is_split_into_words=True, truncation=True, max_length=40)
    unk = remap[tokz.unk_token_id]
    ids = torch.tensor([[remap.get(i, unk) for i in enc["input_ids"]]]); mask = torch.ones_like(ids)
    with torch.no_grad():
        li, lt = net(ids, mask)
    p = li.softmax(1)[0]; top = p.topk(2)
    tags = lt.argmax(-1)[0].tolist()
    slots, prev = {}, None
    for pos, w in enumerate(enc.word_ids()):
        if w is None or w == prev:
            continue
        prev = w
        t = labels["tags"][tags[pos]]
        if t == "O":
            continue
        kind, name = t.split("-", 1)
        if kind == "B" or name not in slots:
            slots.setdefault(name, []).append(words[w])
        else:
            slots[name][-1] += " " + words[w]
    return {"intent": labels["intents"][top.indices[0]], "alternative": [labels["intents"][top.indices[1]], round(float(top.values[1]), 3)],
            "slots": slots}, float(top.values[0])


# ---------- B9 text moderation ----------
@handler("b9-moderation")
def b9(inp: dict):
    import torch
    from train_b9_moderation import Mod
    net, tokz, remap, labels = _text_model("b9", "b9-moderation", lambda enc, l: Mod(enc))
    unk = remap[tokz.unk_token_id]
    ids = torch.tensor([[remap.get(i, unk) for i in tokz(str(inp.get("text", ""))[:500], truncation=True, max_length=96)["input_ids"]]])
    with torch.no_grad():
        p = net(ids, torch.ones_like(ids)).softmax(1)[0]
    off = float(p[1])
    return {"label": "offensive" if off >= 0.7 else "ok", "p_offensive": round(off, 3)}, max(off, 1 - off)


# ---------- B3 outfit compatibility ----------
@handler("b3-compat")
def b3(inp: dict):
    """input: {pieces: [{category, color, image?: data URL}]}  →  score 0–1."""
    import torch
    from common import CATEGORIES, COLORS
    from train_b3_compat import Compat
    if "b3" not in _loaded:
        net = Compat(); net.load_state_dict(torch.load(AGENTS / "b3-compat/model.pt", map_location="cpu")); _loaded["b3"] = net.eval()
    net = _loaded["b3"]
    pieces = inp.get("pieces") or []
    if not 2 <= len(pieces) <= 8:
        raise HTTPException(422, "۲ تا ۸ لباس لازم است")
    feats = []
    for pc in pieces:
        if pc.get("image"):
            a3net, _, tf = _a3()
            with torch.no_grad():
                feats.append((a3net.body(tf(image(pc["image"])).unsqueeze(0))[0], 1.0))
        else:
            feats.append((torch.zeros(1280), 0.0))
    f = torch.stack([x for x, _ in feats]).unsqueeze(0); h = torch.tensor([[w for _, w in feats]])
    cat = torch.tensor([[CATEGORIES.index(pc.get("category")) if pc.get("category") in CATEGORIES else CATEGORIES.index("accessory") for pc in pieces]])
    col = torch.tensor([[COLORS.index(pc.get("color")) if pc.get("color") in COLORS else 0 for pc in pieces]])
    with torch.no_grad():
        s = float(net(f, h, cat, col, torch.ones_like(cat, dtype=torch.bool)).sigmoid())
    return {"score": round(s, 3)}, 1.0


# ---------- B8 size and fit ----------
@handler("b8-fit")
def b8(inp: dict):
    """input: {height_cm, weight_kg, age?, body?, category, sizes: [numbers]}  →  per-size small/fit/large, best size."""
    import pickle
    import pandas as pd
    if "b8" not in _loaded:
        _loaded["b8"] = pickle.load(open(AGENTS / "b8-fit/model.pkl", "rb"))
    m = _loaded["b8"]
    sizes = [float(s) for s in (inp.get("sizes") or [])][:20]
    if not sizes:
        raise HTTPException(422, "سایزها لازم است")
    df = pd.DataFrame([dict(height=inp.get("height_cm"), weight=inp.get("weight_kg"), age=inp.get("age"), body=inp.get("body", "unknown"),
                            cat=inp.get("category", "other"), size=s) for s in sizes])
    df["body"] = pd.Categorical(df["body"], categories=m["body"]); df["cat"] = pd.Categorical(df["cat"], categories=m["cat"])
    p = m["model"].predict_proba(df[["height", "weight", "age", "body", "cat", "size"]].astype({"height": float, "weight": float, "age": float}))
    per = [{"size": s, "small": round(float(a), 3), "fit": round(float(b), 3), "large": round(float(c), 3)} for s, (a, b, c) in zip(sizes, p)]
    best = max(per, key=lambda r: r["fit"])
    return {"best": best["size"], "sizes": per}, best["fit"]


@app.get("/agents")
def agents():
    out = []
    for d in sorted(AGENTS.glob("*/card.json")):
        c = json.loads(d.read_text())
        if c.get("id") != d.parent.name:  # a backup (a1-detector-0.1-...) carries the live id; only the live folder is served
            continue
        out.append({k: c.get(k) for k in ("id", "version", "trained", "task", "licence", "runs_on", "test", "size_mb", "thresholds", "phone_pte_mb")} | {"served": c["id"] in HANDLERS})
    return {"agents": out}


class Run(BaseModel):
    input: dict
    version: str = ""
    locale: str = "fa"


@app.post("/agents/{agent_id}")
def run(agent_id: str, body: Run):
    c = card(agent_id)
    if agent_id not in HANDLERS or not c:
        raise HTTPException(404, "این عامل روی لپ‌تاپ آموزش ندیده است")
    t0 = time.time()
    with _lock:
        output, conf = HANDLERS[agent_id](body.input)
    return {"output": output, "confidence": round(conf, 3), "ms": round((time.time() - t0) * 1000), "ranOn": "laptop",
            "model": f"{agent_id}@{c.get('version')} ({c.get('licence')})"}


# Files a development build downloads to run an agent on the phone. Fixed names only: nothing else under ~/PooshaModels is served.
PHONE_FILES = {"phone.pte", "labels.json"}


@app.get("/agents/{agent_id}/files/{name}")
@app.get("/agents/{agent_id}/files/{version}/{name}")
def phone_file(agent_id: str, name: str, version: str = ""):
    from fastapi.responses import FileResponse
    c = card(agent_id)
    if not c:
        raise HTTPException(404, "عامل پیدا نشد")
    if version and version != str(c.get("version")):  # the phone would cache these weights under the wrong version
        raise HTTPException(409, "نسخه‌ی این مدل عوض شده است")
    if name == "tokenizer.json" and agent_id in {"b1-router", "b9-moderation"}:
        from common import WEIGHTS
        return FileResponse(WEIGHTS / "multilingual-e5-small/tokenizer.json")
    if name not in PHONE_FILES or not (AGENTS / agent_id / name).exists():
        raise HTTPException(404, "فایل پیدا نشد")
    return FileResponse(AGENTS / agent_id / name)


@app.get("/health")
def health():
    return {"ok": True, "agents": [k for k in HANDLERS if card(k)]}
