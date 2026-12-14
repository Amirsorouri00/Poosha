"""AI boundary to any OpenAI-compatible server (free local Ollama by default). Credentials stay server-side."""
import json, re

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from . import config as C
from .auth import current_user

router = APIRouter(prefix="/ai", tags=["ai"])
CATS = ["top", "bottom", "dress", "layer", "shoes", "bag", "accessory"]
COLORS = ["black", "white", "cream", "beige", "grey", "navy", "brown", "denim", "olive", "burgundy", "red", "pink", "green", "blue", "yellow", "orange", "purple"]
OCCS = ["daily", "work", "party", "gym", "cafe", "travel", "formal"]


async def chat(model: str, messages: list, json_mode: bool = True, timeout: float = 120, url: str | None = None) -> str:
    headers = {"Authorization": f"Bearer {C.LLM_KEY}"} if C.LLM_KEY else {}
    payload = {"model": model, "messages": messages, "temperature": 0.4}
    if json_mode:
        payload["response_format"] = {"type": "json_object"}
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            r = await client.post(f"{url or C.LLM_URL}/chat/completions", json=payload, headers=headers)
            r.raise_for_status()
            return r.json()["choices"][0]["message"]["content"]
    except (httpx.HTTPError, KeyError, IndexError) as e:
        raise HTTPException(503, f"مدل در دسترس نیست: {type(e).__name__}")


@router.get("/status")
async def status():
    try:
        async with httpx.AsyncClient(timeout=3) as client:
            r = await client.get(f"{C.LLM_URL}/models", headers={"Authorization": f"Bearer {C.LLM_KEY}"} if C.LLM_KEY else {})
            names = {m.get("id") for m in r.json().get("data", [])}
    except Exception:
        names = set()
    text = C.LLM_MODEL in names
    if C.STYLE_URL != C.LLM_URL:  # separate stylist server: ready if it answers
        try:
            async with httpx.AsyncClient(timeout=3) as client:
                text = (await client.get(f"{C.STYLE_URL}/models")).status_code == 200
        except Exception:
            text = False
    return {"text": text, "vision": C.VISION_MODEL in names, "model": C.STYLE_MODEL, "visionModel": C.VISION_MODEL}


class Prompt(BaseModel):
    system: str = Field(max_length=4000)
    user: str = Field(max_length=20000)


class StyleBody(BaseModel):
    prompt: Prompt


@router.post("/style")
async def style(body: StyleBody, _: str = Depends(current_user)):
    # Clients validate every returned ID against the closet (parseModelLooks in @poosha/core).
    text = await chat(C.STYLE_MODEL, [{"role": "system", "content": body.prompt.system}, {"role": "user", "content": body.prompt.user}], url=C.STYLE_URL)
    return {"text": text, "model": C.STYLE_MODEL}


class TagBody(BaseModel):
    image: str = Field(max_length=8_000_000)  # data URL or our media URL


@router.post("/tag")
async def tag(body: TagBody, _: str = Depends(current_user)):
    if not (re.match(r"^data:image/(jpeg|png|webp);base64,", body.image) or body.image.startswith(C.PUBLIC_URL + "/media/")):
        raise HTTPException(422, "تصویر نامعتبر است")
    prompt = ("Identify the single main garment in this photo. Reply JSON only: "
              f'{{"name":"short Persian name","category":one of {CATS},"color":one of {COLORS},"occasions":subset of {OCCS}}}')
    text = await chat(C.VISION_MODEL, [{"role": "user", "content": [{"type": "text", "text": prompt}, {"type": "image_url", "image_url": {"url": body.image}}]}])
    try:
        data = json.loads(re.search(r"\{[\s\S]*\}", text).group(0))
    except Exception:
        raise HTTPException(502, "پاسخ مدل قابل خواندن نبود")
    out = {}
    if isinstance(data.get("name"), str):
        out["name"] = data["name"][:40]
    if data.get("category") in CATS:
        out["category"] = data["category"]
    if data.get("color") in COLORS:
        out["color"] = data["color"]
    if isinstance(data.get("occasions"), list):
        out["occasions"] = [o for o in data["occasions"] if o in OCCS]
    return out
