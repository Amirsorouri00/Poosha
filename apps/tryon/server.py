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
