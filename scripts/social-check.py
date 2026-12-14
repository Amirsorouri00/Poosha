"""Two- and three-account privacy check for the community API, on a throwaway SQLite database with synthetic users.
Usage: apps/api/.venv/bin/python scripts/social-check.py   (TRYON_URL unset → the image checker is "off"; see pending case)"""
import os, sys, tempfile
db = tempfile.mktemp(suffix=".db")
os.environ.update(POOSHA_DB_URL=f"sqlite:///{db}", POOSHA_DEV="1", TRYON_URL="http://127.0.0.1:9", MODERATORS="")
sys.path.insert(0, os.path.join(os.path.dirname(__file__), "..", "apps", "api"))
from fastapi.testclient import TestClient  # noqa: E402
from poosha_api import social  # noqa: E402
from poosha_api.main import app  # noqa: E402

c = TestClient(app)
ok = fail = 0


def check(name, cond):
    global ok, fail
    ok, fail = ok + bool(cond), fail + (not cond)
    print(("PASS " if cond else "FAIL ") + name)


def login(email):
    code = c.post("/auth/otp/request", json={"target": email}).json()["devCode"]
    tok = c.post("/auth/otp/verify", json={"target": email, "code": code}).json()["access"]
    return {"authorization": f"Bearer {tok}"}


A, B, Cc = login("a@example.test"), login("b@example.test"), login("c@example.test")
for h, n in ((A, "sara"), (B, "nima"), (Cc, "omid")):
    c.put("/social/me", headers=h, json={"handle": n})
check("profiles are private by default", c.get("/social/me", headers=A).json()["public"] is False)
check("private profile not found by partial search", c.get("/social/search?q=sar", headers=B).json()["people"] == [])
check("private profile found by exact handle", [p["handle"] for p in c.get("/social/search?q=sara", headers=B).json()["people"]] == ["sara"])

real_check = social.check_images
social.check_images = lambda imgs: __import__("asyncio").sleep(0, result="ok")  # checker passes for the privacy cases
look = {"title": "یک روز کاری", "occasion": "work", "pieces": [{"name": "کت سرمه‌ای", "category": "layer", "color": "navy"}]}
pa = c.post("/social/posts", headers=A, json={"look": look, "caption": "برای جلسه", "audience": "public"}).json()
check("post on a private profile is narrowed to followers", pa["audience"] == "followers")
check("stranger cannot open a followers post", c.get(f"/social/posts/{pa['id']}", headers=B).status_code == 404)
check("follow on private profile is a request", c.post("/social/follow/sara", headers=B).json()["follow"] == "requested")
check("request does not grant access", c.get(f"/social/posts/{pa['id']}", headers=B).status_code == 404)
check("owner sees the request", [r["handle"] for r in c.get("/social/requests", headers=A).json()["requests"]] == ["nima"])
c.post("/social/requests/nima/accept", headers=A)
check("accepted follower sees the post", c.get(f"/social/posts/{pa['id']}", headers=B).status_code == 200)
check("accepted follower's feed has it", [p["id"] for p in c.get("/social/feed", headers=B).json()["posts"]] == [pa["id"]])
check("non-follower still cannot", c.get(f"/social/posts/{pa['id']}", headers=Cc).status_code == 404)
check("non-follower sees a locked profile without posts", (lambda r: r["locked"] and r["posts"] == [])(c.get("/social/u/sara", headers=Cc).json()))

r = c.post(f"/social/posts/{pa['id']}/comments", headers=B, json={"text": "خیلی شیک!"})
check("follower can comment", r.status_code == 200 and r.json()["commentList"][0]["text"] == "خیلی شیک!")
check("insult is refused", c.post(f"/social/posts/{pa['id']}/comments", headers=B, json={"text": "احمق"}).status_code == 422)
check("phone number is refused", c.post(f"/social/posts/{pa['id']}/comments", headers=B, json={"text": "زنگ بزن 09121234567"}).status_code == 422)

c.put("/social/me", headers=A, json={"public": True})
pub = c.post("/social/posts", headers=A, json={"look": look, "audience": "public"}).json()
check("public profile can post publicly", pub["audience"] == "public")
check("stranger sees a public post", c.get(f"/social/posts/{pub['id']}", headers=Cc).status_code == 200)
check("stranger still cannot see the followers-only post", c.get(f"/social/posts/{pa['id']}", headers=Cc).status_code == 404)
c.post(f"/social/posts/{pub['id']}/like", headers=Cc); c.post(f"/social/posts/{pub['id']}/like", headers=B)
top = c.get("/social/top", headers=B).json()["posts"]
check("Top 100 ranks the public post with its week likes", top and top[0]["id"] == pub["id"] and top[0]["weekLikes"] == 2)
check("follow on a public profile is immediate", c.post("/social/follow/sara", headers=Cc).json()["follow"] == "following")

rs = c.post("/social/posts", headers=B, json={"look": {**look, "title": "بازسازی با کمد من"}, "restyleOf": pub["id"]}).json()
check("restyle links back to the original", rs["restyleOf"]["id"] == pub["id"])

c.post("/social/block/omid", headers=A)
check("blocked person cannot open the public post", c.get(f"/social/posts/{pub['id']}", headers=Cc).status_code == 404)
check("blocked person cannot open the profile", c.get("/social/u/sara", headers=Cc).status_code == 404)
check("block removes the follow", c.get("/social/u/sara", headers=A).json()["followers"] == 1)
check("blocked person is not in Top 100", all(p["by"]["handle"] != "sara" for p in c.get("/social/top", headers=Cc).json()["posts"]))
c.delete("/social/block/omid", headers=A)

D, E = login("d@example.test"), login("e@example.test")
for h, n in ((D, "dara"), (E, "elham")):
    c.put("/social/me", headers=h, json={"handle": n})
for h in (Cc, D, E):
    c.post("/social/report", headers=h, json={"target": "post", "id": pub["id"], "reason": "نامناسب"})
check("3 reports send a post to review", c.get(f"/social/posts/{pub['id']}", headers=B).status_code == 404)
check("owner still sees the post under review", c.get(f"/social/posts/{pub['id']}", headers=A).json()["status"] == "review")

import asyncio  # noqa: E402
social.check_images = real_check  # the real checker, pointed at a closed port
check("image checker off → post waits as pending", asyncio.run(real_check(["data:image/png;base64,AA"])) == "pending")

check("moderator queue is closed to normal users", c.get("/social/mod/queue", headers=A).status_code == 403)
check("account delete succeeds", c.delete("/account", headers=A).status_code == 200)
check("deleted person's handle is gone", c.get("/social/u/sara", headers=B).status_code == 404)
check("their posts are gone from the follower feed", all(p["by"]["handle"] != "sara" for p in c.get("/social/feed", headers=B).json()["posts"]))
print(f"{ok} passed, {fail} failed")
os.remove(db)
sys.exit(1 if fail else 0)
