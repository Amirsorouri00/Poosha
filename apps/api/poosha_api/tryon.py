"""Avatar try-on (M6): forwards to the local CatVTON service on this computer. Signed-in users only.

The person photo and garment cutouts go only to TRYON_URL (default the same machine) and are not stored.
"""
import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from . import config as C
from .auth import current_user

router = APIRouter(prefix="/tryon", tags=["tryon"])
URL = C.env("TRYON_URL", "http://127.0.0.1:8100").rstrip("/")


class Garment(BaseModel):
    image: str = Field(max_length=8_000_000, pattern=r"^data:image/(png|jpeg|webp);base64,")
    kind: str = Field(pattern="^(upper|lower|overall)$")


class TryOnBody(BaseModel):
    person: str = Field(max_length=8_000_000, pattern=r"^data:image/(png|jpeg|webp);base64,")
    garments: list[Garment] = Field(min_length=1, max_length=3)
    steps: int = Field(default=30, ge=10, le=50)


@router.get("/health")
async def health():
    try:
        async with httpx.AsyncClient(timeout=3) as c:
            r = await c.get(URL + "/health")
            return {"ready": r.status_code == 200, **r.json()}
    except httpx.HTTPError:
        return {"ready": False}


@router.post("")
async def tryon(body: TryOnBody, _: str = Depends(current_user)):
    try:
        async with httpx.AsyncClient(timeout=600) as c:
            r = await c.post(URL + "/tryon", json=body.model_dump())
    except httpx.HTTPError:
        raise HTTPException(503, "سرویس پرو روی لپ‌تاپ در دسترس نیست")
    if r.status_code != 200:
        raise HTTPException(502, "پرو انجام نشد")
    return r.json()
