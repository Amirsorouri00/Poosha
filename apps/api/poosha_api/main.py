"""Poosha API: accounts, closet sync and an AI boundary to any OpenAI-compatible model server.

Defaults to a free local Ollama server (Qwen2.5). Credentials stay server-side. If no model is
reachable, AI endpoints answer 503 and clients use the shared rules stylist in @poosha/core.
"""
import base64, hashlib, hmac, json, os, re, secrets, sqlite3, time
from contextlib import closing

import httpx
from fastapi import Depends, FastAPI, Header, HTTPException
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, Field

LLM_URL = os.getenv("POOSHA_LLM_URL", "http://127.0.0.1:11434/v1").rstrip("/")
LLM_MODEL = os.getenv("POOSHA_LLM_MODEL", "qwen2.5:3b")
VISION_MODEL = os.getenv("POOSHA_VISION_MODEL", "qwen2.5vl:3b")
LLM_KEY = os.getenv("POOSHA_LLM_KEY", "")
DB = os.getenv("POOSHA_DB", "poosha.db")

app = FastAPI(title="Poosha API", version="0.1.0")
app.add_middleware(
    CORSMiddleware,
    allow_origins=os.getenv("POOSHA_CORS", "http://localhost:3000,http://127.0.0.1:3000,http://localhost:8081").split(","),
    allow_methods=["*"], allow_headers=["*"],
)


def db() -> sqlite3.Connection:
    c = sqlite3.connect(DB)
    c.execute("create table if not exists users(id integer primary key, email text unique, pw text)")
    c.execute("create table if not exists sessions(token text primary key, user_id integer, created real)")
    c.execute("create table if not exists closets(user_id integer primary key, state text, updated real)")
    return c


def _hash(pw: str, salt: bytes | None = None) -> str:
    salt = salt or secrets.token_bytes(16)
    return salt.hex() + ":" + hashlib.pbkdf2_hmac("sha256", pw.encode(), salt, 200_000).hex()


def _check(pw: str, stored: str) -> bool:
    salt, _ = stored.split(":")
    return hmac.compare_digest(_hash(pw, bytes.fromhex(salt)), stored)


class Creds(BaseModel):
    email: str = Field(min_length=3, max_length=200)
    password: str = Field(min_length=8, max_length=200)


def user_id(authorization: str = Header("")) -> int:
    token = authorization.removeprefix("Bearer ").strip()
    with closing(db()) as c:
        row = c.execute("select user_id from sessions where token=?", (token,)).fetchone()
    if not row:
        raise HTTPException(401, "نشست معتبر نیست")
    return row[0]


@app.get("/health")
def health():
    return {"ok": True}


@app.post("/auth/register")
def register(body: Creds):
    with closing(db()) as c:
        try:
            cur = c.execute("insert into users(email,pw) values(?,?)", (body.email.lower(), _hash(body.password)))
        except sqlite3.IntegrityError:
            raise HTTPException(409, "این ایمیل قبلاً ثبت شده است")
        token = secrets.token_urlsafe(32)
        c.execute("insert into sessions values(?,?,?)", (token, cur.lastrowid, time.time()))
        c.commit()
    return {"token": token}


@app.post("/auth/login")
def login(body: Creds):
    with closing(db()) as c:
        row = c.execute("select id,pw from users where email=?", (body.email.lower(),)).fetchone()
        if not row or not _check(body.password, row[1]):
            raise HTTPException(401, "ایمیل یا رمز اشتباه است")
        token = secrets.token_urlsafe(32)
        c.execute("insert into sessions values(?,?,?)", (token, row[0], time.time()))
        c.commit()
    return {"token": token}


@app.get("/closet")
def get_closet(uid: int = Depends(user_id)):
    with closing(db()) as c:
        row = c.execute("select state,updated from closets where user_id=?", (uid,)).fetchone()
    return {"state": json.loads(row[0]) if row else None, "updated": row[1] if row else None}


@app.put("/closet")
def put_closet(body: dict, uid: int = Depends(user_id)):
    if body.get("version") != 2 or not isinstance(body.get("wardrobe"), list):
        raise HTTPException(422, "قالب کمد نامعتبر است")
    now = time.time()
    with closing(db()) as c:
        c.execute("insert or replace into closets values(?,?,?)", (uid, json.dumps(body, ensure_ascii=False), now))
        c.commit()
    return {"updated": now}


@app.delete("/account")
def delete_account(uid: int = Depends(user_id)):
    with closing(db()) as c:
        for t, col in (("closets", "user_id"), ("sessions", "user_id"), ("users", "id")):
            c.execute(f"delete from {t} where {col}=?", (uid,))
        c.commit()
    return {"deleted": True}


# ---------------- AI boundary ----------------
async def _chat(model: str, messages: list, json_mode: bool = True, timeout: float = 120) -> str:
    headers = {"Authorization": f"Bearer {LLM_KEY}"} if LLM_KEY else {}
    payload = {"model": model, "messages": messages, "temperature": 0.4}
    if json_mode:
        payload["response_format"] = {"type": "json_object"}
    try:
        async with httpx.AsyncClient(timeout=timeout) as client:
            r = await client.post(f"{LLM_URL}/chat/completions", json=payload, headers=headers)
            r.raise_for_status()
            return r.json()["choices"][0]["message"]["content"]
    except (httpx.HTTPError, KeyError, IndexError) as e:
        raise HTTPException(503, f"مدل در دسترس نیست: {type(e).__name__}")


@app.get("/ai/status")
async def ai_status():
    try:
        async with httpx.AsyncClient(timeout=3) as client:
            r = await client.get(f"{LLM_URL}/models", headers={"Authorization": f"Bearer {LLM_KEY}"} if LLM_KEY else {})
            names = {m.get("id") for m in r.json().get("data", [])}
    except Exception:
        names = set()
    return {"text": LLM_MODEL in names, "vision": VISION_MODEL in names, "model": LLM_MODEL, "visionModel": VISION_MODEL}


class Prompt(BaseModel):
    system: str = Field(max_length=4000)
    user: str = Field(max_length=20000)


class StyleBody(BaseModel):
    prompt: Prompt


@app.post("/ai/style")
async def ai_style(body: StyleBody):
    # The client validates every returned ID against the closet (parseModelLooks in @poosha/core).
    text = await _chat(LLM_MODEL, [{"role": "system", "content": body.prompt.system}, {"role": "user", "content": body.prompt.user}])
    return {"text": text, "model": LLM_MODEL}


CATS = ["top", "bottom", "dress", "layer", "shoes", "bag", "accessory"]
COLORS = ["black", "white", "cream", "beige", "grey", "navy", "brown", "denim", "olive", "burgundy", "red", "pink", "green", "blue", "yellow", "orange", "purple"]
OCCS = ["daily", "work", "party", "gym", "cafe", "travel", "formal"]


class TagBody(BaseModel):
    image: str = Field(max_length=8_000_000)  # data URL


@app.post("/ai/tag")
async def ai_tag(body: TagBody):
    if not re.match(r"^data:image/(jpeg|png|webp);base64,", body.image):
        raise HTTPException(422, "تصویر نامعتبر است")
    base64.b64decode(body.image.split(",", 1)[1][:100] + "==", validate=False)
    prompt = (
        "Identify the single main garment in this photo. Reply JSON only: "
        f'{{"name":"short Persian name","category":one of {CATS},"color":one of {COLORS},"occasions":subset of {OCCS}}}'
    )
    text = await _chat(VISION_MODEL, [{"role": "user", "content": [{"type": "text", "text": prompt}, {"type": "image_url", "image_url": {"url": body.image}}]}])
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
