"""Opt-in loopback account preview. Provision users locally with this module."""
import gateway
import tryon
import private_share
import argparse
import getpass
import hashlib
import hmac
import json
import os
import secrets
import sqlite3
import time
from contextlib import closing
from http.cookies import SimpleCookie, CookieError
from pathlib import Path

SCHEMA = """
CREATE TABLE IF NOT EXISTS users(name TEXT PRIMARY KEY, salt BLOB NOT NULL, verifier BLOB NOT NULL,
 revision INTEGER NOT NULL DEFAULT 0, snapshot TEXT);
CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY, name TEXT NOT NULL, expires INTEGER NOT NULL);
"""
COOKIE = "poosha_beta"


def db_path():
    return os.environ.get("POOSHA_ACCOUNT_DB")


def password_hash(password, salt):
    return hashlib.pbkdf2_hmac("sha256", password.encode(), salt, 600000)


def provision(name, password):
    if not db_path() or not name.strip() or len(name) > 100 or not 12 <= len(password) <= 256:
        raise ValueError("Set POOSHA_ACCOUNT_DB and provide a name and a 12–256 character password")
    os.umask(0o077)
    salt = secrets.token_bytes(16)
    with closing(sqlite3.connect(db_path())) as db, db:
        db.executescript(SCHEMA)
        db.execute("INSERT INTO users(name,salt,verifier) VALUES(?,?,?)",
                   (name, salt, password_hash(password, salt)))


RESET_SCHEMA = """CREATE TABLE IF NOT EXISTS resets(
 name TEXT PRIMARY KEY, digest TEXT UNIQUE NOT NULL, expires INTEGER NOT NULL)"""


def issue_reset(name, handoff):
    if not db_path() or not Path(db_path()).is_file():
        raise ValueError("Select the existing beta database")
    token = secrets.token_urlsafe(32)
    digest = hashlib.sha256(token.encode()).hexdigest()
    with closing(sqlite3.connect(db_path())) as db, db:
        db.execute(RESET_SCHEMA)
        if not db.execute("SELECT 1 FROM users WHERE name=?", (name,)).fetchone():
            raise ValueError("Unknown account")
        db.execute("INSERT OR REPLACE INTO resets VALUES(?,?,?)",
                   (name, digest, int(time.time()) + 900))
        fd = os.open(handoff, os.O_CREAT | os.O_EXCL | os.O_WRONLY, 0o600)
        with os.fdopen(fd, "w") as out:
            out.write(token + "\n")


def redeem(h, db, payload):
    token, password = payload.get("token"), payload.get("password")
    if not isinstance(token, str) or len(token) != 43 or not isinstance(password, str) or not 12 <= len(password) <= 256:
        return reply(h, 400, {})
    digest = hashlib.sha256(token.encode()).hexdigest()
    db.execute(RESET_SCHEMA)
    row = db.execute("SELECT name FROM resets WHERE digest=? AND expires>?",
                     (digest, int(time.time()))).fetchone()
    if not row:
        return reply(h, 400, {})
    salt = secrets.token_bytes(16)
    db.execute("UPDATE users SET salt=?,verifier=? WHERE name=?", (salt,password_hash(password,salt),row[0]))
    db.execute("DELETE FROM sessions WHERE name=?", (row[0],))
    db.execute("DELETE FROM resets WHERE name=?", (row[0],))
    db.commit()
    return reply(h, 200, {})


def current_session(handler, db):
    cookies = SimpleCookie()
    try:
        cookies.load(handler.headers.get("Cookie", ""))
    except CookieError:
        return None
    token = cookies.get(COOKIE)
    if not token:
        return None
    digest = hashlib.sha256(token.value.encode()).hexdigest()
    return db.execute("SELECT name,token FROM sessions WHERE token=? AND expires>?",
                      (digest, int(time.time()))).fetchone()


def reply(handler, status, body, cookie=None, html=False):
    data = body.encode() if html else json.dumps(body).encode()
    handler.send_response(status)
    handler.send_header("Content-Type", ("text/html" if html else "application/json") + "; charset=utf-8")
    handler.send_header("Content-Length", str(len(data)))
    handler.send_header("Cache-Control", "no-store")
    handler.send_header("X-Frame-Options", "DENY")
    if cookie is not None:
        handler.send_header("Set-Cookie", f"{COOKIE}={cookie}; Path=/account; HttpOnly; SameSite=Strict" +
                            ("" if cookie else "; Max-Age=0"))
    handler.end_headers()
    handler.wfile.write(data)


def account_ai(h, db, owner, path, payload):
    if path == "/account/api/status" and h.command == "GET":
        return reply(h, 200, {"enabled": gateway.enabled(), "vision": gateway.vision_enabled()})
    if h.command != "POST" or path not in ("/account/api/style", "/account/api/vision"):
        return reply(h, 404, {})
    if payload.get("consent") is not True:
        return reply(h, 403, {})
    if not gateway.enabled() or (path.endswith("/vision") and not gateway.vision_enabled()):
        return reply(h, 503, {})
    try:
        if path.endswith("/vision"):
            result = gateway.vision(payload)
        else:
            if set(payload) != {"consent", "revision", "prompt", "matchSpec"} or not isinstance(payload["matchSpec"], dict):
                return reply(h, 400, {})
            raw, revision = db.execute("SELECT snapshot,revision FROM users WHERE name=?", (owner,)).fetchone()
            if not raw or type(payload["revision"]) is not int or payload["revision"] != revision:
                return reply(h, 409, {})
            state = json.loads(raw)
            wardrobe = []
            for garment in state["wardrobe"]:
                item = {k: garment[k] for k in ("id","name","category","color","occasions")}
                pattern = (garment.get("visionReview") or {}).get("pattern")
                if pattern and payload["matchSpec"].get("patternPreferences"):
                    item["pattern"] = pattern
                wardrobe.append(item)
            result = gateway.style(dict(consent=True, prompt=payload["prompt"], matchSpec=payload["matchSpec"],
                                        wardrobe=wardrobe, prefs={k:state["prefs"].get(k,[]) for k in ("styles","disliked")}))
        return reply(h, 200, result)
    except (gateway.GatewayError, KeyError, TypeError, ValueError):
        return reply(h, 400, {"error":"Invalid model request or response"})


def activation(db, name, saved=False):
    if os.getenv("POOSHA_BETA_SIGNALS")!="1":
        return
    db.execute("CREATE TABLE IF NOT EXISTS activation(name TEXT PRIMARY KEY,started INTEGER NOT NULL,first_save INTEGER)")
    if saved:
        db.execute("UPDATE activation SET first_save=COALESCE(first_save,?) WHERE name=?", (int(time.time()),name))
    else:
        db.execute("INSERT OR IGNORE INTO activation VALUES(?,?,NULL)", (name,int(time.time())))


def table_exists(db, name):
    return db.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (name,)).fetchone() is not None


def export_account(db, owner):
    raw = db.execute("SELECT snapshot FROM users WHERE name=?", (owner,)).fetchone()[0]
    result = {"format":"poosha-account-v1", "username":owner,
              "snapshot":json.loads(raw) if raw else None, "authoredShares":[], "activation":None}
    if table_exists(db, "look_shares"):
        rows = db.execute("SELECT recipient,content,expires FROM look_shares WHERE owner=?", (owner,))
        result["authoredShares"] = [{"recipient":who,"content":json.loads(content),"expires":expires}
                                    for who,content,expires in rows]
    if table_exists(db,"activation"):
        row=db.execute("SELECT started,first_save FROM activation WHERE name=?", (owner,)).fetchone()
        if row:
            result["activation"]={"started":row[0],"firstSave":row[1]}
    return result


def delete_account(h, db, owner, payload):
    password=payload.get("password")
    if set(payload)!={"confirmation","password"} or payload["confirmation"]!="حذف حساب" or not isinstance(password,str) or not 1<=len(password)<=256:
        return reply(h,400,{})
    salt,verifier=db.execute("SELECT salt,verifier FROM users WHERE name=?", (owner,)).fetchone()
    if not hmac.compare_digest(password_hash(password,salt),verifier):
        return reply(h,403,{})
    if table_exists(db,"look_shares"):
        db.execute("DELETE FROM look_shares WHERE owner=? OR recipient=?", (owner,owner))
    for table in ("activation","resets","sessions"):
        if table_exists(db,table):
            db.execute("DELETE FROM "+table+" WHERE name=?", (owner,))
    db.execute("DELETE FROM users WHERE name=?", (owner,))
    db.commit()
    return reply(h,200,{},"")


def handle(h, root):
    if not db_path() or not Path(db_path()).is_file():
        return reply(h, 404, {})
    path = h.path
    post = h.command == "POST"
    payload = {}
    if post:
        if h.headers.get("Origin") != "http://" + h.headers["Host"] or h.headers.get_content_type() != "application/json":
            return reply(h, 403, {})
        try:
            length = int(h.headers.get("Content-Length", 0))
            limits = {"/account/state":64_000_000, "/account/api/tryon":8_100_000, "/account/api/vision":8_100_000, "/account/api/style":2_000_000}
            if not 0 < length <= limits.get(path, 4096):
                return reply(h, 413, {})
            payload = json.loads(h.rfile.read(length))
            if not isinstance(payload, dict):
                raise ValueError()
        except (ValueError, UnicodeError):
            return reply(h, 400, {})
    with closing(sqlite3.connect(db_path())) as db:
        if post and not path.startswith("/account/api/"):
            db.execute("BEGIN IMMEDIATE")
        elif not post and path=="/account/export":
            db.execute("BEGIN")
        if path == "/account/reset":
            if post:
                return redeem(h, db, payload)
            return reply(h, 200, (root/"server"/"reset.html").read_text(), html=True)
        session = current_session(h, db)
        if path.split('?')[0]=='/account/sharing' or path.startswith('/account/shared/'):
            return private_share.handle(h, db, session, payload, reply)
        if not post and path == "/account/":
            if not session:
                page=(root/"server"/"signin.html").read_text()
                if getattr(h.server,"beta",False):
                    page=page.replace("<!-- beta-notice -->","<p>برای ارزیابی بتا فقط زمان اولین ورود موفق و اولین ذخیره استایل شخصی ثبت می‌شود.</p>").replace('<a href="/">باز کردن کمد محلی</a>',"")
                return reply(h, 200, page, html=True)
            page = (root/"index.html").read_text().replace("<head>", '<head><base href="/">')
            page = page.replace('src/storage.js', 'src/account-storage.js').replace('<div id="root">',
                '<header><button id="account-exit">خروج از حساب</button></header><div id="root">')
            # A per-session binding prevents an old tab writing into a newly signed-in account.
            page = page.replace("<head>", '<head><meta name="account-binding" content="' + session[1] + '">')
            return reply(h, 200, page, html=True)
        if post and path == "/account/login":
            name, password = payload.get("name"), payload.get("password")
            if not isinstance(name,str) or not isinstance(password,str) or len(password)>256:
                return reply(h, 400, {})
            user = db.execute("SELECT salt,verifier FROM users WHERE name=?", (name,)).fetchone()
            candidate = password_hash(password, user[0] if user else bytes(16))
            if not user or not hmac.compare_digest(candidate,user[1]):
                return reply(h, 401, {})
            if session:
                db.execute("DELETE FROM sessions WHERE token=?", (session[1],))
            activation(db,name)
            token = secrets.token_urlsafe(32)
            digest = hashlib.sha256(token.encode()).hexdigest()
            db.execute("DELETE FROM sessions WHERE expires<=?", (int(time.time()),))
            db.execute("INSERT INTO sessions VALUES(?,?,?)", (digest,name,int(time.time())+28800))
            db.commit()
            return reply(h, 200, {}, token)
        if not session or h.headers.get("X-Poosha-Session") != session[1]:
            return reply(h, 401, {})
        if not post and path=="/account/export":
            return reply(h,200,export_account(db,session[0]))
        if post and path=="/account/delete":
            return delete_account(h,db,session[0],payload)
        if path=="/account/api/tryon":
            return tryon.handle(h,db,session[0],payload,reply)
        if path.startswith("/account/api/"):
            return account_ai(h, db, session[0], path, payload)
        if post and path == "/account/logout":
            db.execute("DELETE FROM sessions WHERE token=?", (session[1],))
            db.commit()
            return reply(h, 200, {}, "")
        if path != "/account/state":
            return reply(h, 404, {})
        if not post:
            data = db.execute("SELECT snapshot FROM users WHERE name=?", (session[0],)).fetchone()[0]
            return reply(h, 200, json.loads(data) if data else None)
        data, expected = payload.get("state"), payload.get("expected")
        if set(payload) != {"state","expected"} or not isinstance(data,dict) or not (
                expected is None or type(expected) is int and 0 < expected < 2**53) or (
                type(data.get("_revision")) is not int or data["_revision"] != (expected or 0)+1):
            return reply(h, 400, {})
        changed = db.execute("UPDATE users SET snapshot=?,revision=? WHERE name=? AND revision=?",
                             (json.dumps(data,ensure_ascii=False),data["_revision"],session[0],expected or 0))
        if changed.rowcount and isinstance(data.get("saved"),list) and data["saved"] and data.get("sample") is False:
            activation(db,session[0],saved=True)
        db.commit()
        return reply(h, 200 if changed.rowcount else 409, {})


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("name")
    parser.add_argument("--issue-reset", metavar="NEW_PRIVATE_FILE")
    args = parser.parse_args()
    if args.issue_reset:
        issue_reset(args.name, args.issue_reset)
    else:
        provision(args.name, getpass.getpass("New password: "))
