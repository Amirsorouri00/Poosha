"""Optional AI engines for photo cleanup and garment reading. Every engine is off until its key is set on the server.

Keys stay server-side (env vars), are never returned, and clients must send consent=true before a photo leaves for a
hosted provider. Reading engines all speak the OpenAI chat format, so any of them can also point at a LiteLLM proxy.
"""
import asyncio, base64, json, re, shutil, subprocess, sys, tempfile
from pathlib import Path

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from . import config as C
from .ai import CATS, COLORS, OCCS
from .auth import current_user

router = APIRouter(prefix="/ai", tags=["ai"])
env = C.env

# Reading (garment type, colour, name): OpenAI-compatible chat endpoints.
READERS = {
    "qwen": {"label": "Qwen (لپ‌تاپ)", "url": C.LLM_URL, "key": C.LLM_KEY, "model": C.VISION_MODEL, "hosted": env("LLM_HOSTED") == "1"},
    "gpt": {"label": "GPT", "url": env("OPENAI_URL", "https://api.openai.com/v1"), "key": env("OPENAI_KEY"), "model": env("OPENAI_VISION_MODEL", "gpt-4.1-mini"), "hosted": True},
    "claude": {"label": "Claude", "url": env("ANTHROPIC_URL", "https://api.anthropic.com/v1"), "key": env("ANTHROPIC_KEY"), "model": env("ANTHROPIC_MODEL", "claude-sonnet-5-5"), "hosted": True},
}
# Cleanup (a clean catalogue photo). fal.ai runs GPU models; OpenAI edits images. Claude cannot make images.
FAL_KEY = env("FAL_KEY")


def _lift_tool() -> str | None:
    """Apple's on-device subject-lift model (macOS 14+), compiled once from tools/lift.swift. Nothing leaves the machine."""
    if sys.platform != "darwin" or env("MAC_LIFT", "1") != "1":
        return None
    src = Path(__file__).resolve().parent.parent / "tools" / "lift.swift"
    out = src.parent / ".bin" / "lift"
    if not out.exists() or out.stat().st_mtime < src.stat().st_mtime:
        if not shutil.which("swiftc"):
            return None
        out.parent.mkdir(exist_ok=True)
        try:
            subprocess.run(["swiftc", "-O", str(src), "-o", str(out)], check=True, capture_output=True, timeout=300)
        except (subprocess.SubprocessError, OSError):
            return None
    return str(out)


LIFT = _lift_tool()
CLEANERS = {
    "mac": {"label": "لپ‌تاپ (Apple)", "ready": bool(LIFT), "hosted": False},
    # Worn clothes: human parsing on the laptop keeps only the garment (not arms or face); other photos use Apple's cut.
    "parts": {"label": "لباس تن (لپ‌تاپ)", "ready": bool(LIFT), "hosted": False},
    "gpu": {"label": "GPU (BiRefNet)", "ready": bool(FAL_KEY), "hosted": True},
    "qwen-edit": {"label": "Qwen Image Edit", "ready": bool(FAL_KEY), "hosted": True},
    "gpt-image": {"label": "GPT Image", "ready": bool(READERS["gpt"]["key"]), "hosted": True},
}
CLEAN_PROMPT = ("Turn this into a clean e-commerce catalogue photo of the same single garment: front view, laid flat and "
                "smoothed, even soft light, plain light grey background. Keep its exact colour, pattern, shape and details. "
                "No person, hanger, text or other objects.")
DATA_URL = re.compile(r"^data:image/(jpeg|png|webp);base64,")


def _reader_ready(r: dict) -> bool:
    # The local Qwen needs no key; hosted ones do.
    return bool(r["key"]) or not r["hosted"]


@router.get("/engines")
def engines():
    return {
        "read": [{"id": k, "label": r["label"], "model": r["model"], "hosted": r["hosted"]} for k, r in READERS.items() if _reader_ready(r)],
        "clean": [{"id": k, "label": c["label"], "hosted": c["hosted"]} for k, c in CLEANERS.items() if c["ready"]],
    }


class EngineBody(BaseModel):
    image: str = Field(max_length=8_000_000)
    engine: str
    consent: bool = False


def _check(body: EngineBody, hosted: bool):
    if not DATA_URL.match(body.image):
        raise HTTPException(422, "تصویر نامعتبر است")
    if hosted and not body.consent:
        raise HTTPException(403, "برای فرستادن عکس به سرویس بیرونی اجازه لازم است")


def _fail(e: Exception):
    raise HTTPException(503, f"سرویس در دسترس نیست: {type(e).__name__}")


async def _vision(body: "EngineBody", prompt: str) -> dict:
    r = READERS.get(body.engine)
    if not r or not _reader_ready(r):
        raise HTTPException(404, "این موتور روی سرور فعال نیست")
    _check(body, r["hosted"])
    payload = {"model": r["model"], "max_tokens": 600, "temperature": 0.1, "messages": [{"role": "user", "content": [
        {"type": "text", "text": prompt}, {"type": "image_url", "image_url": {"url": body.image}}]}]}
    if not r["hosted"]:
        payload["response_format"] = {"type": "json_object"}  # local Ollama: force JSON
    headers = {"Authorization": f"Bearer {r['key']}"} if r["key"] else {}
    if body.engine == "claude":
        headers = {"x-api-key": r["key"], "anthropic-version": "2023-06-01", **headers}
    try:
        async with httpx.AsyncClient(timeout=180) as client:
            res = await client.post(f"{r['url']}/chat/completions", json=payload, headers=headers)
            res.raise_for_status()
            text = res.json()["choices"][0]["message"]["content"]
        return json.loads(re.search(r"\{[\s\S]*\}", text).group(0))
    except (httpx.HTTPError, KeyError, IndexError, AttributeError, ValueError) as e:
        _fail(e)


@router.post("/pieces")
async def pieces(body: EngineBody, _: str = Depends(current_user)):
    """Lists the garments worn in an inspiration photo. Clients validate categories and colours again."""
    data = await _vision(body, "List every garment and shoe worn in this outfit photo. Reply JSON only: "
                               f'{{"pieces":[{{"category":one of {CATS},"color":one of {COLORS}}}]}}')
    items = data.get("pieces") if isinstance(data, dict) else None
    out = [{"category": p["category"], "color": p["color"]} for p in (items or [])
           if isinstance(p, dict) and p.get("category") in CATS and p.get("color") in COLORS][:8]
    return {"pieces": out, "engine": body.engine, "model": READERS[body.engine]["model"]}


@router.post("/read")
async def read(body: EngineBody, _: str = Depends(current_user)):
    r = READERS.get(body.engine)
    if not r or not _reader_ready(r):
        raise HTTPException(404, "این موتور روی سرور فعال نیست")
    _check(body, r["hosted"])
    prompt = ("Identify the single main garment in this photo. Reply JSON only: "
              f'{{"name":"short Persian name","category":one of {CATS},"color":one of {COLORS},"occasions":subset of {OCCS}}}')
    payload = {"model": r["model"], "max_tokens": 300, "messages": [{"role": "user", "content": [
        {"type": "text", "text": prompt}, {"type": "image_url", "image_url": {"url": body.image}}]}]}
    headers = {"Authorization": f"Bearer {r['key']}"} if r["key"] else {}
    if body.engine == "claude":
        headers = {"x-api-key": r["key"], "anthropic-version": "2023-06-01", **headers}
    try:
        async with httpx.AsyncClient(timeout=90) as client:
            res = await client.post(f"{r['url']}/chat/completions", json=payload, headers=headers)
            res.raise_for_status()
            text = res.json()["choices"][0]["message"]["content"]
        data = json.loads(re.search(r"\{[\s\S]*\}", text).group(0))
    except (httpx.HTTPError, KeyError, IndexError, AttributeError, ValueError) as e:
        _fail(e)
    out = {"engine": body.engine, "model": r["model"]}
    if isinstance(data.get("name"), str):
        out["name"] = data["name"][:40]
    if data.get("category") in CATS:
        out["category"] = data["category"]
    if data.get("color") in COLORS:
        out["color"] = data["color"]
    if isinstance(data.get("occasions"), list):
        out["occasions"] = [o for o in data["occasions"] if o in OCCS]
    return out


async def _fetch_data_url(client: httpx.AsyncClient, url: str) -> str:
    if url.startswith("data:"):
        return url
    if not url.startswith("https://"):
        raise HTTPException(502, "پاسخ سرویس نامعتبر بود")
    res = await client.get(url)
    res.raise_for_status()
    kind = res.headers.get("content-type", "image/png").split(";")[0]
    if kind not in ("image/png", "image/jpeg", "image/webp") or len(res.content) > 12_000_000:
        raise HTTPException(502, "پاسخ سرویس نامعتبر بود")
    return f"data:{kind};base64," + base64.b64encode(res.content).decode()


@router.post("/clean")
async def clean(body: EngineBody, _: str = Depends(current_user)):
    c = CLEANERS.get(body.engine)
    if not c or not c["ready"]:
        raise HTTPException(404, "این موتور روی سرور فعال نیست")
    _check(body, c["hosted"])
    if body.engine == "mac":
        return await _lift(body.image)
    if body.engine == "parts":
        try:
            async with httpx.AsyncClient(timeout=120) as client:
                res = await client.post(f"{env('TRYON_URL', 'http://127.0.0.1:8100').rstrip('/')}/garment", json={"image": body.image})
                res.raise_for_status()
                g = res.json()
            if g.get("person"):
                return {"image": g["image"], "engine": "parts", "cutout": True, "category": g["category"], "hidden": g["hidden"]}
        except httpx.HTTPError:
            pass  # parser not running: Apple's cut still works
        return {**(await _lift(body.image)), "engine": "parts"}
    try:
        async with httpx.AsyncClient(timeout=180) as client:
            if body.engine == "gpt-image":
                kind = DATA_URL.match(body.image).group(1)
                raw = base64.b64decode(body.image.split(",", 1)[1])
                res = await client.post(f"{READERS['gpt']['url']}/images/edits",
                                        headers={"Authorization": f"Bearer {READERS['gpt']['key']}"},
                                        data={"model": env("OPENAI_IMAGE_MODEL", "gpt-image-1"), "prompt": CLEAN_PROMPT, "size": "1024x1024", "quality": "medium"},
                                        files={"image": (f"photo.{kind}", raw, f"image/{kind}")})
                res.raise_for_status()
                image = "data:image/png;base64," + res.json()["data"][0]["b64_json"]
            else:
                app, payload = ("fal-ai/birefnet/v2", {"image_url": body.image, "model": "General Use (Heavy)", "output_format": "png"}) \
                    if body.engine == "gpu" else ("fal-ai/qwen-image-edit", {"image_url": body.image, "prompt": CLEAN_PROMPT})
                res = await client.post(f"https://fal.run/{app}", json=payload, headers={"Authorization": f"Key {FAL_KEY}"})
                res.raise_for_status()
                j = res.json()
                url = (j.get("image") or (j.get("images") or [{}])[0]).get("url", "")
                image = await _fetch_data_url(client, url)
    except (httpx.HTTPError, KeyError, IndexError, ValueError) as e:
        _fail(e)
    # The GPU engine returns a transparent cut-out; the edit engines return a finished catalogue photo.
    return {"image": image, "engine": body.engine, "cutout": body.engine == "gpu"}


class FillBody(BaseModel):
    image: str = Field(max_length=12_000_000)
    category: str = "top"


@router.post("/fill")
async def fill(body: FillBody, _: str = Depends(current_user)):
    """Completes parts of a cut-out hidden under other clothes, on the laptop (never a hosted service).
    The result is marked filled so clients label it «تکمیل‌شده با هوش مصنوعی» and can keep the original."""
    if not body.image.startswith("data:image/png;base64,"):
        raise HTTPException(422, "تصویر نامعتبر است")
    try:
        async with httpx.AsyncClient(timeout=300) as client:
            res = await client.post(f"{env('TRYON_URL', 'http://127.0.0.1:8100').rstrip('/')}/fill", json={"image": body.image, "category": body.category})
            if res.status_code == 422:
                raise HTTPException(422, res.json().get("detail", "تصویر نامعتبر است"))
            res.raise_for_status()
            return res.json()
    except httpx.HTTPError as e:
        _fail(e)


async def _lift(image: str) -> dict:
    with tempfile.TemporaryDirectory() as d:
        src, dst = Path(d) / "in", Path(d) / "out.png"
        src.write_bytes(base64.b64decode(image.split(",", 1)[1]))
        proc = await asyncio.create_subprocess_exec(LIFT, str(src), str(dst), stdout=asyncio.subprocess.PIPE, stderr=asyncio.subprocess.DEVNULL)
        try:
            await asyncio.wait_for(proc.communicate(), 60)
        except asyncio.TimeoutError:
            proc.kill()
            raise HTTPException(503, "سرویس در دسترس نیست: زمان تمام شد")
        if proc.returncode == 3:
            raise HTTPException(422, "لباسی در عکس پیدا نشد")
        if proc.returncode or not dst.exists():
            raise HTTPException(503, "سرویس در دسترس نیست: برش عکس")
        out = "data:image/png;base64," + base64.b64encode(dst.read_bytes()).decode()
    # A transparent cut-out, like the GPU engine: clients run their own prettify step on it.
    return {"image": out, "engine": "mac", "cutout": True}
