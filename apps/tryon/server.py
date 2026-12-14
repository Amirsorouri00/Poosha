"""Poosha try-on service (M6): CatVTON on this Mac's GPU (MPS), local only.

Listens on 127.0.0.1; only the Poosha API talks to it. Photos are never written to disk or sent anywhere.
CatVTON code and weights are CC BY-NC-SA 4.0 (non-commercial): for testing, not for shipping.
Code: CATVTON_DIR (default ~/PooshaModels/catvton). Weights: WEIGHTS_DIR (default ~/PooshaModels/weights).
Masking uses SCHP human parsing only (DensePose needs detectron2, which does not install on macOS).
Run: CATVTON_DIR=... <venv>/bin/uvicorn server:app --app-dir apps/tryon --host 127.0.0.1 --port 8100
"""
import base64, io, os, sys, time, threading
from pathlib import Path

import numpy as np
import cv2
import torch
from PIL import Image
from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field

CAT = Path(os.environ.get("CATVTON_DIR", Path.home() / "PooshaModels/catvton")).expanduser()
W = Path(os.environ.get("WEIGHTS_DIR", Path.home() / "PooshaModels/weights")).expanduser()
SIZE = (int(os.environ.get("TRYON_W", 576)), int(os.environ.get("TRYON_H", 768)))
STEPS = int(os.environ.get("TRYON_STEPS", 30))
sys.path.insert(0, str(CAT))
os.environ.setdefault("HF_HUB_OFFLINE", "1")

DEVICE = "mps" if torch.backends.mps.is_available() else "cpu"
DTYPE = torch.float16 if DEVICE == "mps" else torch.float32

LIP = {'Background': 0, 'Hat': 1, 'Hair': 2, 'Glove': 3, 'Sunglasses': 4, 'Upper-clothes': 5, 'Dress': 6, 'Coat': 7, 'Socks': 8, 'Pants': 9,
       'Jumpsuits': 10, 'Scarf': 11, 'Skirt': 12, 'Face': 13, 'Left-arm': 14, 'Right-arm': 15, 'Left-leg': 16, 'Right-leg': 17, 'Left-shoe': 18, 'Right-shoe': 19}
ATR = {'Background': 0, 'Hat': 1, 'Hair': 2, 'Sunglasses': 3, 'Upper-clothes': 4, 'Skirt': 5, 'Pants': 6, 'Dress': 7, 'Belt': 8, 'Left-shoe': 9,
       'Right-shoe': 10, 'Face': 11, 'Left-leg': 12, 'Right-leg': 13, 'Left-arm': 14, 'Right-arm': 15, 'Bag': 16, 'Scarf': 17}
MASK = {'upper': ['Upper-clothes', 'Coat', 'Dress', 'Jumpsuits', 'Left-arm', 'Right-arm'],
        'lower': ['Pants', 'Skirt', 'Dress', 'Jumpsuits', 'Left-leg', 'Right-leg'],
        'overall': ['Upper-clothes', 'Coat', 'Dress', 'Pants', 'Skirt', 'Jumpsuits', 'Left-arm', 'Right-arm', 'Left-leg', 'Right-leg']}
KEEP = {'upper': ['Pants', 'Skirt', 'Left-leg', 'Right-leg'], 'lower': ['Upper-clothes', 'Coat', 'Left-arm', 'Right-arm'], 'overall': []}
ALWAYS_KEEP = ['Face', 'Hair', 'Hat', 'Sunglasses', 'Left-shoe', 'Right-shoe', 'Bag', 'Scarf', 'Glove']

_lock = threading.Lock()
_models = {}


def _load():
    if _models:
        return _models
    from diffusers import AutoencoderKL, UNet2DConditionModel
    from diffusers.pipelines.stable_diffusion.safety_checker import StableDiffusionSafetyChecker
    import model.pipeline as P
    from model.SCHP import SCHP

    base = str(W / "sd-inpaint")
    # Point CatVTON's hub ids at the local fp16 files.
    class _Vae:
        from_pretrained = staticmethod(lambda *_a, **_k: AutoencoderKL.from_pretrained(str(W / "vae")))
    class _Unet:
        from_pretrained = staticmethod(lambda path, subfolder=None, **_k: UNet2DConditionModel.from_pretrained(path, subfolder=subfolder, variant="fp16", torch_dtype=DTYPE))
    class _Safety:
        from_pretrained = staticmethod(lambda path, subfolder=None, **_k: StableDiffusionSafetyChecker.from_pretrained(path, subfolder=subfolder, variant="fp16", torch_dtype=DTYPE))
    P.AutoencoderKL, P.UNet2DConditionModel, P.StableDiffusionSafetyChecker = _Vae, _Unet, _Safety
    # At 768x1024 one attention call would need an 18 GB buffer on MPS; run it in query chunks instead.
    import model.attn_processor as A
    sdpa = torch.nn.functional.scaled_dot_product_attention
    def chunked(q, k, v, attn_mask=None, dropout_p=0.0, is_causal=False, step=2048):
        if q.shape[-2] <= step:
            return sdpa(q, k, v, attn_mask=attn_mask, dropout_p=dropout_p, is_causal=is_causal)
        return torch.cat([sdpa(q[..., i:i + step, :], k, v, attn_mask=None if attn_mask is None else attn_mask[..., i:i + step, :])
                          for i in range(0, q.shape[-2], step)], dim=-2)
    class _F:
        def __getattr__(self, n):
            return chunked if n == "scaled_dot_product_attention" else getattr(torch.nn.functional, n)
    A.F = _F()
    t0 = time.time()
    _models["pipe"] = P.CatVTONPipeline(base_ckpt=base, attn_ckpt=str(W / "catvton"), attn_ckpt_version="mix",
                                        weight_dtype=DTYPE, device=DEVICE, skip_safety_check=False, use_tf32=False)
    _models["lip"] = SCHP(ckpt_path=str(W / "catvton/SCHP/exp-schp-201908261155-lip.pth"), device="cpu")  # MPS lacks its adaptive pool
    _models["atr"] = SCHP(ckpt_path=str(W / "catvton/SCHP/exp-schp-201908301523-atr.pth"), device="cpu")
    _models["load_s"] = round(time.time() - t0, 1)
    return _models


def _parts(parse: np.ndarray, names, mapping) -> np.ndarray:
    m = np.zeros(parse.shape, np.uint8)
    for n in names:
        if n in mapping:
            m |= (parse == mapping[n]).astype(np.uint8)
    return m


def cloth_mask(person: Image.Image, kind: str) -> Image.Image:
    """Where the new garment goes: current clothes of that kind (+ limbs it covers), widened, minus face/hair/shoes."""
    m = _load()
    lip, atr = np.array(m["lip"](person)), np.array(m["atr"](person))
    area = _parts(lip, MASK[kind], LIP) | _parts(atr, MASK[kind], ATR)
    keep = _parts(lip, KEEP[kind] + ALWAYS_KEEP, LIP) | _parts(atr, KEEP[kind] + ALWAYS_KEEP, ATR)
    h, w = area.shape
    k = max(3, (max(w, h) // 40) | 1)
    area = cv2.dilate(area * 255, np.ones((k, k), np.uint8), iterations=2)
    area[keep.astype(bool)] = 0
    return Image.fromarray(area).resize(person.size, Image.NEAREST)


def _img(data_url: str) -> Image.Image:
    if not data_url.startswith("data:image/"):
        raise HTTPException(422, "image must be a data URL")
    try:
        return Image.open(io.BytesIO(base64.b64decode(data_url.split(",", 1)[1]))).convert("RGB")
    except Exception:
        raise HTTPException(422, "unreadable image")


def _url(img: Image.Image) -> str:
    b = io.BytesIO(); img.save(b, "JPEG", quality=90)
    return "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode()


class Garment(BaseModel):
    image: str = Field(max_length=12_000_000)
    kind: str = Field(pattern="^(upper|lower|overall)$")


class TryOn(BaseModel):
    person: str = Field(max_length=12_000_000)
    garments: list[Garment] = Field(min_length=1, max_length=3)
    steps: int = Field(default=STEPS, ge=10, le=50)
    seed: int = 42


app = FastAPI(title="Poosha try-on (local)")


@app.get("/health")
def health():
    return {"device": DEVICE, "loaded": bool(_models), "size": SIZE, "steps": STEPS, "licence": "CC BY-NC-SA 4.0 (non-commercial)"}


@app.post("/tryon")
def tryon(body: TryOn):
    person = _img(body.person)
    with _lock:  # one render at a time: the GPU memory fits one
        m = _load()
        t0 = time.time()
        img = person.resize(SIZE)
        g = torch.Generator(device="cpu").manual_seed(body.seed)
        for garment in body.garments:  # upper then lower: each pass dresses one piece
            mask = cloth_mask(img, garment.kind)
            out = m["pipe"](image=img, condition_image=_img(garment.image), mask=mask, num_inference_steps=body.steps,
                            guidance_scale=2.5, width=SIZE[0], height=SIZE[1], generator=g)
            img = out[0] if isinstance(out, list) else out
        if DEVICE == "mps":
            torch.mps.empty_cache()
    return {"image": _url(img), "ms": int((time.time() - t0) * 1000), "steps": body.steps, "device": DEVICE}


# ---------- image check for community posts ----------
# Stable Diffusion's safety checker (a CLIP model already in the inpainting weights), on the CPU so it never waits for a render.
_checker = {}


def _load_checker():
    if not _checker:
        from diffusers.pipelines.stable_diffusion.safety_checker import StableDiffusionSafetyChecker
        from transformers import CLIPImageProcessor
        base = W / "sd-inpaint"
        _checker["proc"] = CLIPImageProcessor.from_pretrained(str(base / "feature_extractor"))
        _checker["model"] = StableDiffusionSafetyChecker.from_pretrained(str(base / "safety_checker"), variant="fp16", torch_dtype=torch.float32).eval()
    return _checker


class Check(BaseModel):
    images: list[str] = Field(min_length=1, max_length=8)


@app.post("/check")
def check(body: Check):
    try:
        imgs = [_img(u) for u in body.images]
    except Exception:
        raise HTTPException(422, "تصویر نامعتبر است")
    c = _load_checker()
    with torch.no_grad():
        clip = c["proc"](imgs, return_tensors="pt").pixel_values
        arrays = np.stack([np.asarray(i.resize((64, 64)), dtype=np.float32) / 255 for i in imgs])
        _, flagged = c["model"](images=arrays, clip_input=clip)
    return {"flagged": [bool(f) for f in flagged], "model": "SD safety checker (CLIP)"}


# ---------- one worn garment out of a photo ----------
# Human parsing (SCHP, already part of the try-on weights) labels each pixel: clothes, skin, hair, bag. In a box the user
# drew, the biggest garment is the one they meant. Pixels of it covered by arms, hair, a bag or another garment are
# marked hidden (alpha 1) so /fill completes only those; true openings such as armholes stay empty.
_parse = {}
GROUPS = {"top": ["Upper-clothes"], "layer": ["Coat"], "bottom": ["Pants", "Skirt"], "dress": ["Dress", "Jumpsuits"],
          "shoes": ["Left-shoe", "Right-shoe"], "bag": ["Bag"], "accessory": ["Scarf", "Hat"]}
SKIN = ["Face", "Left-arm", "Right-arm", "Left-leg", "Right-leg"]


def _parsers():
    if not _parse:
        from model.SCHP import SCHP
        sys.path.insert(0, str(CAT)) if str(CAT) not in sys.path else None
        _parse["lip"] = SCHP(ckpt_path=str(W / "catvton/SCHP/exp-schp-201908261155-lip.pth"), device="cpu")
        _parse["atr"] = SCHP(ckpt_path=str(W / "catvton/SCHP/exp-schp-201908301523-atr.pth"), device="cpu")
    return _parse


class Worn(BaseModel):
    image: str = Field(max_length=12_000_000)


@app.post("/garment")
def garment(body: Worn):
    img = _img(body.image)
    p = _models if _models else _parsers()
    with _lock:
        lip, atr = np.array(p["lip"](img)), np.array(p["atr"](img))
    if lip.shape != (img.height, img.width):
        lip = cv2.resize(lip.astype(np.uint8), img.size, interpolation=cv2.INTER_NEAREST); atr = cv2.resize(atr.astype(np.uint8), img.size, interpolation=cv2.INTER_NEAREST)
    total = lip.size
    skin = (_parts(lip, SKIN, LIP) | _parts(atr, SKIN, ATR)).sum() / total
    masks = {g: (_parts(lip, n, LIP) | _parts(atr, n, ATR)) for g, n in GROUPS.items()}
    cat, m = max(masks.items(), key=lambda kv: kv[1].sum())
    if skin < 0.02 or m.sum() / total < 0.05:
        return {"person": False}
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
    n, lab, stats, _ = cv2.connectedComponentsWithStats(m)
    if n > 1:  # keep the main piece and pieces of a real size (two shoes, a jacket split by an arm)
        big = stats[1:, cv2.CC_STAT_AREA].max()
        m = np.isin(lab, [i for i in range(1, n) if stats[i, cv2.CC_STAT_AREA] >= big * 0.15]).astype(np.uint8)
    hull = np.zeros_like(m)
    cs, _ = cv2.findContours(m, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    cv2.fillPoly(hull, [cv2.convexHull(np.vstack(cs))], 1)
    # Only things that lie over clothes count as covering it: arms, hands, hair, a bag, another garment. Skin seen through a
    # neckline or between the legs is an opening, not a hidden part.
    others = [x for g, ns in GROUPS.items() if g != cat for x in ns] + ["Left-arm", "Right-arm", "Hair", "Glove", "Belt"]
    cover = (_parts(lip, others, LIP) | _parts(atr, others, ATR)).astype(bool)
    hidden = (hull == 1) & (m == 0) & cover
    hidden = cv2.morphologyEx(hidden.astype(np.uint8), cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))
    rgba = np.dstack([np.asarray(img), np.where(m == 1, 255, np.where(hidden == 1, 1, 0)).astype(np.uint8)])
    b = io.BytesIO(); Image.fromarray(rgba, "RGBA").save(b, "PNG")
    return {"person": True, "category": cat, "hidden": round(float(hidden.sum()) / max(1, float(m.sum())), 3),
            "image": "data:image/png;base64," + base64.b64encode(b.getvalue()).decode()}


# ---------- fill hidden parts of a cut-out garment ----------
# A garment photographed under another one has bites missing from its outline. The missing area is the gap between
# the cut-out and its convex hull. Stable Diffusion inpainting fills it when its text encoder is present (sd-inpaint/
# text_encoder + tokenizer), otherwise OpenCV's Telea inpainting does. Both results are labelled as AI-completed.
_fill = {}
WORDS = {"top": "shirt", "bottom": "trousers", "dress": "dress", "layer": "jacket", "shoes": "shoes", "bag": "bag", "accessory": "scarf"}


def _sd_fill():
    base = W / "sd-inpaint"
    if "pipe" not in _fill and (base / "text_encoder").exists() and (base / "tokenizer").exists():
        from diffusers import StableDiffusionInpaintPipeline, AutoencoderKL
        vae = AutoencoderKL.from_pretrained(str(W / "vae"), torch_dtype=DTYPE)
        _fill["pipe"] = StableDiffusionInpaintPipeline.from_pretrained(str(base), vae=vae, torch_dtype=DTYPE, variant="fp16", safety_checker=None,
                                                                         feature_extractor=None).to(DEVICE)
    return _fill.get("pipe")


class Fill(BaseModel):
    image: str = Field(max_length=12_000_000)  # a transparent PNG cut-out
    category: str = "top"
    seed: int = 7


@app.post("/fill")
def fill(body: Fill):
    try:
        rgba = Image.open(io.BytesIO(base64.b64decode(body.image.split(",", 1)[1]))).convert("RGBA")
    except Exception:
        raise HTTPException(422, "تصویر نامعتبر است")
    a = np.asarray(rgba)[:, :, 3]
    solid = (a > 127).astype(np.uint8)
    marked = ((a > 0) & (a <= 2)).astype(np.uint8)  # hidden pixels marked by /garment
    cs, _ = cv2.findContours(solid, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    if not cs:
        raise HTTPException(422, "لباسی در عکس پیدا نشد")
    hull = np.zeros_like(solid)
    cv2.fillPoly(hull, [cv2.convexHull(np.vstack(cs))], 1)
    # Worn garments: exactly the pixels the parser saw covered. Flat photos: bites out of the outline, minus thin slivers.
    # (Soft cut-out edges also have alpha 1-2 here and there; a real mark is a sizeable area.)
    gap = marked if marked.sum() > 0.01 * max(1, solid.sum()) else cv2.morphologyEx(((hull == 1) & (solid == 0)).astype(np.uint8), cv2.MORPH_OPEN, np.ones((9, 9), np.uint8))
    share = float(gap.sum()) / max(1.0, float(hull.sum()))
    if share < 0.02:
        return {"image": body.image, "filled": False, "share": round(share, 3), "engine": "none"}
    white = Image.new("RGB", rgba.size, "white"); white.paste(rgba, mask=Image.fromarray(solid * 255))
    # Background counts as unknown too, so white never bleeds in; the gap starts from the garment's own colour.
    # Colours come from inside the garment: its edge often carries a strip of the neighbouring piece.
    core = cv2.erode(solid, np.ones((11, 11), np.uint8)); core = core if core.sum() > 100 else solid
    src = np.asarray(white).copy(); src[core == 0] = np.median(src[core == 1], axis=0).astype(np.uint8)
    seeded = Image.fromarray(cv2.inpaint(src, ((core == 0) * 255).astype(np.uint8), 9, cv2.INPAINT_TELEA))
    t0 = time.time()
    with _lock:
        pipe = _sd_fill()
        if pipe:
            # SD starts from the OpenCV fill (strength < 1) so it keeps the colour and adds texture. Square 512 input:
            # other sizes come out as noise on Apple GPUs. "Product photo" prompts drew text and logos in the gap.
            w, h = rgba.size; S = max(w, h); off = ((S - w) // 2, (S - h) // 2)
            init = np.asarray(white).copy(); init[gap == 1] = np.asarray(seeded)[gap == 1]
            sq = Image.new("RGB", (S, S), "white"); sq.paste(Image.fromarray(init), off)
            m = Image.new("L", (S, S), 0); m.paste(Image.fromarray(cv2.dilate(gap, np.ones((5, 5), np.uint8)) * 255), off)
            g = torch.Generator(device="cpu").manual_seed(body.seed)
            out = pipe(prompt=f"close-up of the same {WORDS.get(body.category, 'garment')} fabric, same colour and texture, seamless continuation",
                       negative_prompt="text, letters, logo, print, person, hands, other clothes", image=sq.resize((512, 512)),
                       mask_image=m.resize((512, 512)), strength=0.75, num_inference_steps=30, guidance_scale=5,
                       generator=g).images[0].resize((S, S)).crop((off[0], off[1], off[0] + w, off[1] + h))
            engine = "sd-inpaint"
            if DEVICE == "mps":
                torch.mps.empty_cache()
        else:
            out = seeded
            engine = "opencv"
    # Original pixels stay; only the gap is new. The outline becomes the hull.
    res = Image.composite(rgba.convert("RGB"), out, Image.fromarray((solid * 255) if pipe else (core * 255))).convert("RGBA")
    res.putalpha(Image.fromarray(np.maximum(solid, gap) * 255))
    b = io.BytesIO(); res.save(b, "PNG")
    return {"image": "data:image/png;base64," + base64.b64encode(b.getvalue()).decode(), "filled": True, "share": round(share, 3), "engine": engine,
            "ms": int((time.time() - t0) * 1000)}
