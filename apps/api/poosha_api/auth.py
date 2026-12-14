import hashlib, hmac, re, secrets, smtplib, time
from email.message import EmailMessage

import httpx, jwt
from fastapi import Request, APIRouter, Depends, Header, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import select

from . import config as C
from .db import Otp, RefreshToken, Session, User, now

router = APIRouter(prefix="/auth", tags=["auth"])
ACCESS_TTL, REFRESH_TTL, OTP_TTL = 60 * 60, 60 * 60 * 24 * 90, 10 * 60
EMAIL = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PHONE = re.compile(r"^\+?\d{10,14}$")
h = lambda s: hashlib.sha256((C.JWT_SECRET + s).encode()).hexdigest()


def normalize(target: str) -> tuple[str, str]:
    t = target.strip().lower().translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789"))
    if EMAIL.match(t):
        return "email", t
    p = re.sub(r"[\s-]", "", t)
    if PHONE.match(p):
        if p.startswith("09"):
            p = "+98" + p[1:]
        return "phone", p
    raise HTTPException(422, "ایمیل یا شماره موبایل معتبر نیست")


def tokens(user: User, s) -> dict:
    access = jwt.encode({"sub": user.id, "exp": int(time.time()) + ACCESS_TTL}, C.JWT_SECRET, "HS256")
    refresh = secrets.token_urlsafe(40)
    s.add(RefreshToken(token_hash=h(refresh), user_id=user.id, expires=now() + REFRESH_TTL))
    return {"access": access, "refresh": refresh, "expiresIn": ACCESS_TTL, "user": {"id": user.id, "email": user.email, "phone": user.phone, "name": user.name}}


def current_user(authorization: str = Header("")) -> str:
    try:
        return jwt.decode(authorization.removeprefix("Bearer ").strip(), C.JWT_SECRET, ["HS256"])["sub"]
    except jwt.PyJWTError:
        raise HTTPException(401, "نشست منقضی شده است")


def deliver(kind: str, target: str, code: str):
    if C.DEV:
        print(f"[poosha dev] OTP for {target}: {code}", flush=True)
    if kind == "email" and C.env("SMTP_HOST"):
        m = EmailMessage()
        m["Subject"], m["From"], m["To"] = "کد ورود پوشا", C.env("SMTP_FROM"), target
        m.set_content(f"کد ورود شما به پوشا: {code}\nاین کد تا ۱۰ دقیقه معتبر است.")
        with smtplib.SMTP(C.env("SMTP_HOST"), int(C.env("SMTP_PORT", "587"))) as srv:
            srv.starttls()
            srv.login(C.env("SMTP_USER"), C.env("SMTP_PASSWORD"))
            srv.send_message(m)
    elif not C.DEV:
        # SMS provider (e.g. Kavenegar) is plugged in here once approved.
        raise HTTPException(503, "ارسال کد هنوز پیکربندی نشده است")


class OtpRequest(BaseModel):
    target: str = Field(max_length=320)


@router.post("/otp/request")
def otp_request(body: OtpRequest, request: Request):
    kind, target = normalize(body.target)
    code = f"{secrets.randbelow(10**6):06d}"
    with Session() as s:
        recent = s.scalars(select(Otp).where(Otp.target == target, Otp.expires > now() + OTP_TTL - 30)).first()
        if recent:
            raise HTTPException(429, "چند ثانیه دیگر دوباره تلاش کن")
        s.add(Otp(target=target, code_hash=h(target + code), expires=now() + OTP_TTL))
        s.commit()
    deliver(kind, target, code)
    # Dev code in the response only for this computer itself; phones on the Wi-Fi read it from the server log.
    local = request.client is not None and request.client.host in ("127.0.0.1", "::1", "testclient")
    return {"sent": True, "kind": kind, **({"devCode": code} if C.DEV and local else {})}


class OtpVerify(BaseModel):
    target: str = Field(max_length=320)
    code: str = Field(min_length=4, max_length=8)


@router.post("/otp/verify")
def otp_verify(body: OtpVerify):
    kind, target = normalize(body.target)
    code = body.code.translate(str.maketrans("۰۱۲۳۴۵۶۷۸۹", "0123456789")).strip()
    with Session() as s:
        otp = s.scalars(select(Otp).where(Otp.target == target, Otp.used == False, Otp.expires > now()).order_by(Otp.expires.desc())).first()  # noqa: E712
        if not otp or otp.attempts >= 5:
            raise HTTPException(400, "کد منقضی شده؛ کد تازه بگیر")
        otp.attempts += 1
        if not hmac.compare_digest(otp.code_hash, h(target + code)):
            s.commit()
            raise HTTPException(400, "کد اشتباه است")
        otp.used = True
        col = User.email if kind == "email" else User.phone
        user = s.scalars(select(User).where(col == target)).first()
        created = user is None
        if created:
            user = User(**{kind: target})
            s.add(user)
            s.flush()
        out = tokens(user, s) | {"created": created}
        s.commit()
    return out


class GoogleBody(BaseModel):
    idToken: str = Field(max_length=4096)


@router.post("/google")
def google(body: GoogleBody):
    if not C.GOOGLE_CLIENT_IDS:
        raise HTTPException(503, "ورود با گوگل پیکربندی نشده است")
    r = httpx.get("https://oauth2.googleapis.com/tokeninfo", params={"id_token": body.idToken}, timeout=10)
    info = r.json() if r.status_code == 200 else {}
    if info.get("aud") not in C.GOOGLE_CLIENT_IDS or info.get("email_verified") not in ("true", True):
        raise HTTPException(401, "توکن گوگل معتبر نیست")
    with Session() as s:
        user = s.scalars(select(User).where((User.google_sub == info["sub"]) | (User.email == info["email"].lower()))).first()
        if not user:
            user = User(email=info["email"].lower(), google_sub=info["sub"], name=info.get("name", "")[:80])
            s.add(user)
            s.flush()
        user.google_sub = info["sub"]
        out = tokens(user, s)
        s.commit()
    return out


class RefreshBody(BaseModel):
    refresh: str = Field(max_length=200)


@router.post("/refresh")
def refresh(body: RefreshBody):
    with Session() as s:
        row = s.get(RefreshToken, h(body.refresh))
        if not row or row.expires < now():
            raise HTTPException(401, "دوباره وارد شو")
        user = s.get(User, row.user_id)
        s.delete(row)  # rotate
        out = tokens(user, s)
        s.commit()
    return out


@router.post("/logout")
def logout(body: RefreshBody):
    with Session() as s:
        row = s.get(RefreshToken, h(body.refresh))
        if row:
            s.delete(row)
            s.commit()
    return {"ok": True}


@router.get("/me")
def me(uid: str = Depends(current_user)):
    with Session() as s:
        u = s.get(User, uid)
        if not u:
            raise HTTPException(401)
        return {"id": u.id, "email": u.email, "phone": u.phone, "name": u.name}
