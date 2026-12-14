"""Poosha API: auth (OTP, Google), offline-first sync, media and the AI boundary."""
import os

from fastapi import Depends, FastAPI, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from . import ai, auth, config as C, engines, importer, social, storage, sync, tryon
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
app.include_router(importer.router)

if not C.env("S3_ENDPOINT"):
    os.makedirs(C.MEDIA_DIR, exist_ok=True)
    app.mount("/media", StaticFiles(directory=C.MEDIA_DIR), name="media")

TYPES = {"image/jpeg": "jpg", "image/png": "png", "image/webp": "webp"}


@app.get("/health")
def health():
    return {"ok": True, "dev": C.DEV}


@app.post("/media")
async def upload(file: UploadFile, uid: str = Depends(auth.current_user)):
    if file.content_type not in TYPES:
        raise HTTPException(415, "فقط عکس JPEG، PNG یا WebP")
    data = await file.read(8_000_001)
    if len(data) > 8_000_000:
        raise HTTPException(413, "عکس بزرگ‌تر از ۸ مگابایت است")
    key = f"{uid}/{new_id()}.{TYPES[file.content_type]}"
    url = storage.put(key, data, file.content_type)
    with Session() as s:
        s.add(Media(user_id=uid, key=key, content_type=file.content_type))
        s.commit()
    return {"url": url}
