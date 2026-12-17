"""Poosha API: auth (OTP, Google), offline-first sync, media and the AI boundary."""
import os

from fastapi import Depends, FastAPI, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from . import agents, ai, auth, config as C, engines, importer, shops, social, storage, sync, tryon
from .db import Media, Session, init, new_id

init()
app = FastAPI(title="Poosha API", version="0.2.0")
# Dev also accepts any localhost / LAN port (Next.js falls back to 3001+ when 3000 is busy; Expo web uses 8081).
app.add_middleware(CORSMiddleware, allow_origins=C.CORS, allow_methods=["*"], allow_headers=["*"],
                   allow_origin_regex=r"^http://(localhost|127\.0\.0\.1|192\.168\.\d+\.\d+|172\.\d+\.\d+\.\d+|10\.\d+\.\d+\.\d+):\d+$" if C.DEV else None)
app.include_router(auth.router)
app.include_router(sync.router)
app.include_router(ai.router)
app.include_router(engines.router)
app.include_router(tryon.router)
app.include_router(social.router)
app.include_router(shops.router)
app.include_router(importer.router)
app.include_router(agents.router)

if not C.env("S3_ENDPOINT"):
    os.makedirs(C.MEDIA_DIR, exist_ok=True)
    app.mount("/media", StaticFiles(directory=C.MEDIA_DIR), name="media")

TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}


def sniff(data: bytes) -> str | None:
    if data[:3] == b"\xff\xd8\xff":
        return "image/jpeg"
    if data[:8] == b"\x89PNG\r\n\x1a\n":
        return "image/png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"
    return None


@app.get("/health")
def health():
    return {"ok": True, "dev": C.DEV}


@app.post("/media")
async def upload(file: UploadFile, request: Request, uid: str = Depends(auth.current_user)):
    data = await file.read(8_000_001)
    if len(data) > 8_000_000:
        raise HTTPException(413, "عکس بزرگ‌تر از ۸ مگابایت است")
    # The type comes from the file's own bytes: phones often label in-app photos application/octet-stream.
    kind = sniff(data)
    if not kind:
        raise HTTPException(415, "فقط عکس JPEG، PNG یا WebP")
    key = f"{uid}/{new_id()}.{TYPES[kind]}"
    url = storage.put(key, data, kind, str(request.base_url))
    with Session() as s:
        s.add(Media(user_id=uid, key=key, content_type=kind))
        s.commit()
    return {"url": url}
