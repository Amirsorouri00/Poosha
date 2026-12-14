"""Community (M7): profiles, follows, shared looks, comments, likes, the weekly Top 100, blocks and reports.

Privacy: nothing is shared by default. A profile is private until its owner makes it public; a look is shared only when its
owner posts a snapshot of it, to followers or (on a public profile) to everyone. Closets and try-on avatars are never shared.
Blocks hide both people from each other everywhere. Photos are checked on this server before anyone else sees them; when the
checker is not running, the post waits as pending and only its owner sees it.
"""
import re, time

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import JSON, Boolean, Float, ForeignKey, Index, String, delete, func, or_, select
from sqlalchemy.orm import Mapped, mapped_column

from . import config as C
from .auth import current_user
from .db import Base, Session, User, engine, new_id, now

router = APIRouter(prefix="/social", tags=["social"])


class SocialProfile(Base):
    __tablename__ = "social_profiles"
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    handle: Mapped[str] = mapped_column(String(24), unique=True)
    name: Mapped[str] = mapped_column(String(60), default="")
    bio: Mapped[str] = mapped_column(String(160), default="")
    public: Mapped[bool] = mapped_column(Boolean, default=False)
    created: Mapped[float] = mapped_column(Float, default=now)


class Follow(Base):
    __tablename__ = "follows"
    follower: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    followee: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True, index=True)
    accepted: Mapped[bool] = mapped_column(Boolean, default=False)
    created: Mapped[float] = mapped_column(Float, default=now)


class Post(Base):
    __tablename__ = "posts"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    look: Mapped[dict] = mapped_column(JSON)
    caption: Mapped[str] = mapped_column(String(300), default="")
    place: Mapped[str] = mapped_column(String(60), default="")
    audience: Mapped[str] = mapped_column(String(10), default="followers")  # followers | public
    restyle_of: Mapped[str | None] = mapped_column(String(32), nullable=True)
    status: Mapped[str] = mapped_column(String(10), default="pending")  # pending (checker off) | review (flagged or reported) | ok | hidden
    created: Mapped[float] = mapped_column(Float, default=now, index=True)


class Comment(Base):
    __tablename__ = "comments"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    post_id: Mapped[str] = mapped_column(ForeignKey("posts.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    text: Mapped[str] = mapped_column(String(500))
    created: Mapped[float] = mapped_column(Float, default=now)


class Like(Base):
    __tablename__ = "likes"
    post_id: Mapped[str] = mapped_column(ForeignKey("posts.id", ondelete="CASCADE"), primary_key=True)
    user_id: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    created: Mapped[float] = mapped_column(Float, default=now)


class Block(Base):
    __tablename__ = "blocks"
    blocker: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    blocked: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)


class Report(Base):
    __tablename__ = "reports"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    reporter: Mapped[str] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"))
    target: Mapped[str] = mapped_column(String(10))  # post | comment | user
    target_id: Mapped[str] = mapped_column(String(32))
    reason: Mapped[str] = mapped_column(String(200), default="")
    created: Mapped[float] = mapped_column(Float, default=now)
    __table_args__ = (Index("ix_reports_target", "target", "target_id"),)


Base.metadata.create_all(engine)
HIDE_AFTER = 3  # distinct reports that hide a post or comment until reviewed

# ---------- text filter ----------
# A short list of Persian and English slurs and insults, plus contact details (spam and safety). Not exhaustive: reports cover the rest.
BAD = ["کثافت", "احمق", "خفه شو", "بیشعور", "بی‌شعور", "عوضی", "کصکش", "کسکش", "جنده", "گاییدم", "حرومزاده", "حرامزاده", "fuck", "bitch", "slut", "whore"]
CONTACT = re.compile(r"(\+?98|0)?9\d{9}|[۰-۹]{10,}|https?://|www\.|t\.me/|@\w{4,}\.(com|ir)", re.I)


def clean_text(text: str) -> str:
    t = re.sub(r"\s+", " ", text).strip()
    low = t.lower().replace("‌", "")
    if any(w.replace("‌", "") in low for w in BAD):
        raise HTTPException(422, "این متن واژه‌ی توهین‌آمیز دارد.")
    if CONTACT.search(t):
        raise HTTPException(422, "شماره تلفن و لینک در متن مجاز نیست.")
    return t


# ---------- helpers ----------
HANDLE = re.compile(r"^[a-z0-9_.]{3,24}$")


def _profile(s, uid: str) -> SocialProfile:
    p = s.get(SocialProfile, uid)
    if not p:
        base = "user" + uid[:6]
        p = SocialProfile(user_id=uid, handle=base, name=(s.get(User, uid).name or "")[:60])
        s.add(p)
        s.flush()
    return p


def _by_handle(s, handle: str) -> SocialProfile:
    p = s.scalars(select(SocialProfile).where(SocialProfile.handle == handle.lower())).first()
    if not p:
        raise HTTPException(404, "این کاربر پیدا نشد")
    return p


def _blocked(s, a: str, b: str) -> bool:
    return bool(s.scalars(select(Block).where(or_((Block.blocker == a) & (Block.blocked == b), (Block.blocker == b) & (Block.blocked == a)))).first())


def _follows(s, viewer: str, owner: str) -> bool:
    f = s.get(Follow, (viewer, owner))
    return bool(f and f.accepted)


def can_see(s, viewer: str, post: Post) -> bool:
    if post.user_id == viewer:
        return True
    if post.status != "ok" or _blocked(s, viewer, post.user_id):
        return False
    owner = s.get(SocialProfile, post.user_id)
    if post.audience == "public" and owner and owner.public:
        return True
    return _follows(s, viewer, post.user_id)


def _card(p: SocialProfile | None) -> dict:
    return {"handle": p.handle, "name": p.name, "public": p.public} if p else {"handle": "", "name": "", "public": False}


def _post_out(s, viewer: str, post: Post, full: bool = False) -> dict:
    likes = s.scalar(select(func.count()).select_from(Like).where(Like.post_id == post.id)) or 0
    comments = s.scalar(select(func.count()).select_from(Comment).where(Comment.post_id == post.id)) or 0
    out = {"id": post.id, "by": _card(s.get(SocialProfile, post.user_id)), "mine": post.user_id == viewer, "look": post.look,
           "caption": post.caption, "place": post.place, "audience": post.audience, "status": post.status, "created": post.created,
           "likes": likes, "liked": bool(s.get(Like, (post.id, viewer))), "comments": comments, "restyleOf": None}
    if post.restyle_of:
        src = s.get(Post, post.restyle_of)
        out["restyleOf"] = {"id": src.id, "by": _card(s.get(SocialProfile, src.user_id))} if src and can_see(s, viewer, src) else {"id": None, "by": None}
    if full:
        blocked = {b.blocked for b in s.scalars(select(Block).where(Block.blocker == viewer))} | {b.blocker for b in s.scalars(select(Block).where(Block.blocked == viewer))}
        rows = s.scalars(select(Comment).where(Comment.post_id == post.id).order_by(Comment.created)).all()
        hidden = _hidden_comments(s, [c.id for c in rows])
        out["commentList"] = [{"id": c.id, "by": _card(s.get(SocialProfile, c.user_id)), "text": c.text, "created": c.created,
                               "mine": c.user_id == viewer, "canDelete": c.user_id == viewer or post.user_id == viewer}
                              for c in rows if c.user_id not in blocked and (c.id not in hidden or c.user_id == viewer)]
    return out


def _hidden_comments(s, ids: list[str]) -> set[str]:
    if not ids:
        return set()
    rows = s.execute(select(Report.target_id, func.count(func.distinct(Report.reporter))).where(Report.target == "comment", Report.target_id.in_(ids)).group_by(Report.target_id)).all()
    return {i for i, n in rows if n >= HIDE_AFTER}


def _visible_post(s, viewer: str, post_id: str) -> Post:
    p = s.get(Post, post_id)
    if not p or not can_see(s, viewer, p):
        raise HTTPException(404, "این پست پیدا نشد")
    return p


# ---------- profile ----------
class ProfileBody(BaseModel):
    handle: str | None = Field(default=None, max_length=24)
    name: str | None = Field(default=None, max_length=60)
    bio: str | None = Field(default=None, max_length=160)
    public: bool | None = None


@router.get("/me")
def me(uid: str = Depends(current_user)):
    with Session() as s:
        p = _profile(s, uid)
        s.commit()
        requests = s.scalar(select(func.count()).select_from(Follow).where(Follow.followee == uid, Follow.accepted == False)) or 0  # noqa: E712
        return {**_card(p), "bio": p.bio, "requests": requests, "moderator": uid in MODS}


@router.put("/me")
def update_me(body: ProfileBody, uid: str = Depends(current_user)):
    with Session() as s:
        p = _profile(s, uid)
        if body.handle is not None:
            h = body.handle.strip().lower()
            if not HANDLE.match(h):
                raise HTTPException(422, "نام کاربری ۳ تا ۲۴ حرف انگلیسی، عدد، نقطه یا _ باشد.")
            if h != p.handle and s.scalars(select(SocialProfile).where(SocialProfile.handle == h)).first():
                raise HTTPException(409, "این نام کاربری گرفته شده است.")
            p.handle = h
        if body.name is not None:
            p.name = clean_text(body.name) if body.name.strip() else ""
        if body.bio is not None:
            p.bio = clean_text(body.bio) if body.bio.strip() else ""
        if body.public is not None:
            p.public = body.public
            if body.public:  # going public accepts waiting requests
                for f in s.scalars(select(Follow).where(Follow.followee == uid, Follow.accepted == False)):  # noqa: E712
                    f.accepted = True
        s.commit()
        return {**_card(p), "bio": p.bio}


@router.get("/search")
def search(q: str, uid: str = Depends(current_user)):
    q = q.strip().lower().lstrip("@")
    if len(q) < 2:
        return {"people": []}
    with Session() as s:
        rows = s.scalars(select(SocialProfile).where(SocialProfile.user_id != uid, or_(
            SocialProfile.handle == q,  # private profiles are found only by their exact handle
            SocialProfile.public & (SocialProfile.handle.contains(q) | SocialProfile.name.contains(q))))
            .limit(20)).all()
        return {"people": [_card(p) for p in rows if not _blocked(s, uid, p.user_id)]}


@router.get("/u/{handle}")
def profile(handle: str, uid: str = Depends(current_user)):
    with Session() as s:
        p = _by_handle(s, handle)
        if p.user_id != uid and _blocked(s, uid, p.user_id):
            raise HTTPException(404, "این کاربر پیدا نشد")
        f = s.get(Follow, (uid, p.user_id))
        followers = s.scalar(select(func.count()).select_from(Follow).where(Follow.followee == p.user_id, Follow.accepted == True)) or 0  # noqa: E712
        following = s.scalar(select(func.count()).select_from(Follow).where(Follow.follower == p.user_id, Follow.accepted == True)) or 0  # noqa: E712
        posts = s.scalars(select(Post).where(Post.user_id == p.user_id).order_by(Post.created.desc()).limit(60)).all()
        visible = [_post_out(s, uid, x) for x in posts if can_see(s, uid, x)]
        return {**_card(p), "bio": p.bio, "me": p.user_id == uid, "follow": "none" if not f else ("following" if f.accepted else "requested"),
                "followsMe": _follows(s, p.user_id, uid), "followers": followers, "following": following, "posts": visible,
                "locked": p.user_id != uid and not p.public and not (f and f.accepted)}


# ---------- follows ----------
@router.post("/follow/{handle}")
def follow(handle: str, uid: str = Depends(current_user)):
    with Session() as s:
        p = _by_handle(s, handle)
        if p.user_id == uid or _blocked(s, uid, p.user_id):
            raise HTTPException(404, "این کاربر پیدا نشد")
        _profile(s, uid)
        f = s.get(Follow, (uid, p.user_id)) or Follow(follower=uid, followee=p.user_id)
        f.accepted = f.accepted or p.public
        s.merge(f)
        s.commit()
        return {"follow": "following" if f.accepted else "requested"}


@router.delete("/follow/{handle}")
def unfollow(handle: str, uid: str = Depends(current_user)):
    with Session() as s:
        p = _by_handle(s, handle)
        s.execute(delete(Follow).where(Follow.follower == uid, Follow.followee == p.user_id))
        s.commit()
        return {"follow": "none"}


@router.delete("/followers/{handle}")
def remove_follower(handle: str, uid: str = Depends(current_user)):
    with Session() as s:
        p = _by_handle(s, handle)
        s.execute(delete(Follow).where(Follow.follower == p.user_id, Follow.followee == uid))
        s.commit()
        return {"ok": True}


@router.get("/requests")
def requests(uid: str = Depends(current_user)):
    with Session() as s:
        rows = s.scalars(select(Follow).where(Follow.followee == uid, Follow.accepted == False).order_by(Follow.created.desc())).all()  # noqa: E712
        return {"requests": [_card(s.get(SocialProfile, f.follower)) for f in rows]}


@router.post("/requests/{handle}/{answer}")
def answer_request(handle: str, answer: str, uid: str = Depends(current_user)):
    if answer not in ("accept", "decline"):
        raise HTTPException(404)
    with Session() as s:
        p = _by_handle(s, handle)
        f = s.get(Follow, (p.user_id, uid))
        if not f:
            raise HTTPException(404, "درخواستی نیست")
        if answer == "accept":
            f.accepted = True
        else:
            s.delete(f)
        s.commit()
        return {"ok": True}


# ---------- posts ----------
class Piece(BaseModel):
    name: str = Field(max_length=60)
    category: str = Field(max_length=12)
    color: str = Field(max_length=16)
    image: str | None = Field(default=None, max_length=1_500_000)


class LookSnap(BaseModel):
    title: str = Field(max_length=80)
    occasion: str = Field(default="", max_length=12)
    pieces: list[Piece] = Field(min_length=1, max_length=8)


class PostBody(BaseModel):
    look: LookSnap
    caption: str = Field(default="", max_length=300)
    place: str = Field(default="", max_length=60)
    audience: str = Field(default="followers", pattern="^(followers|public)$")
    restyleOf: str | None = Field(default=None, max_length=32)


IMG = re.compile(r"^data:image/(jpeg|png|webp);base64,")


async def check_images(images: list[str]) -> str:
    """'ok' when the local safety checker passes every photo, 'review' when it flags one (it can be wrong: a moderator decides), 'pending' when it is not running."""
    if not images:
        return "ok"
    try:
        async with httpx.AsyncClient(timeout=120) as client:
            res = await client.post(f"{C.env('TRYON_URL', 'http://127.0.0.1:8100')}/check", json={"images": images})
            res.raise_for_status()
            return "review" if any(res.json()["flagged"]) else "ok"
    except (httpx.HTTPError, KeyError, ValueError):
        return "pending"


@router.post("/posts")
async def create_post(body: PostBody, uid: str = Depends(current_user)):
    images = [p.image for p in body.look.pieces if p.image]
    if any(not IMG.match(i) for i in images):
        raise HTTPException(422, "تصویر نامعتبر است")
    if sum(len(i) for i in images) > 6_000_000:
        raise HTTPException(413, "عکس‌ها بزرگ‌اند")
    caption = clean_text(body.caption) if body.caption.strip() else ""
    place = clean_text(body.place) if body.place.strip() else ""
    title = clean_text(body.look.title)
    with Session() as s:
        me_ = _profile(s, uid)
        if body.restyleOf:
            _visible_post(s, uid, body.restyleOf)
        s.commit()
        public = me_.public
    status = await check_images(images)
    with Session() as s:
        look = body.look.model_dump()
        look["title"] = title
        post = Post(user_id=uid, look=look, caption=caption, place=place, audience=body.audience if public else "followers",
                    restyle_of=body.restyleOf, status=status)
        s.add(post)
        s.commit()
        return _post_out(s, uid, post)


@router.delete("/posts/{post_id}")
def delete_post(post_id: str, uid: str = Depends(current_user)):
    with Session() as s:
        p = s.get(Post, post_id)
        if not p or p.user_id != uid:
            raise HTTPException(404, "این پست پیدا نشد")
        s.execute(delete(Comment).where(Comment.post_id == post_id))
        s.execute(delete(Like).where(Like.post_id == post_id))
        s.delete(p)
        s.commit()
        return {"ok": True}


@router.get("/posts/{post_id}")
def get_post(post_id: str, uid: str = Depends(current_user)):
    with Session() as s:
        return _post_out(s, uid, _visible_post(s, uid, post_id), full=True)


@router.get("/feed")
def feed(before: float | None = None, uid: str = Depends(current_user)):
    with Session() as s:
        ids = [f.followee for f in s.scalars(select(Follow).where(Follow.follower == uid, Follow.accepted == True))] + [uid]  # noqa: E712
        q = select(Post).where(Post.user_id.in_(ids)).order_by(Post.created.desc()).limit(30)
        if before:
            q = q.where(Post.created < before)
        return {"posts": [_post_out(s, uid, p) for p in s.scalars(q).all() if can_see(s, uid, p)]}


@router.get("/top")
def top(uid: str = Depends(current_user)):
    """The weekly Top 100: public looks from public profiles, ranked by likes in the last 7 days."""
    week = time.time() - 7 * 86400
    with Session() as s:
        n = func.count(Like.user_id).label("n")
        rows = s.execute(select(Post, n).join(Like, Like.post_id == Post.id).join(SocialProfile, SocialProfile.user_id == Post.user_id)
                         .where(Post.audience == "public", Post.status == "ok", SocialProfile.public == True, Like.created >= week)  # noqa: E712
                         .group_by(Post.id).order_by(n.desc(), Post.created.desc()).limit(100)).all()
        return {"posts": [{**_post_out(s, uid, p), "weekLikes": k} for p, k in rows if can_see(s, uid, p)]}


@router.post("/posts/{post_id}/like")
def like(post_id: str, uid: str = Depends(current_user)):
    with Session() as s:
        _visible_post(s, uid, post_id)
        if not s.get(Like, (post_id, uid)):
            s.add(Like(post_id=post_id, user_id=uid))
        s.commit()
        return {"liked": True}


@router.delete("/posts/{post_id}/like")
def unlike(post_id: str, uid: str = Depends(current_user)):
    with Session() as s:
        s.execute(delete(Like).where(Like.post_id == post_id, Like.user_id == uid))
        s.commit()
        return {"liked": False}


class CommentBody(BaseModel):
    text: str = Field(min_length=1, max_length=500)


@router.post("/posts/{post_id}/comments")
def comment(post_id: str, body: CommentBody, uid: str = Depends(current_user)):
    with Session() as s:
        _visible_post(s, uid, post_id)
        _profile(s, uid)
        s.add(Comment(post_id=post_id, user_id=uid, text=clean_text(body.text)))
        s.commit()
        return _post_out(s, uid, s.get(Post, post_id), full=True)


@router.delete("/comments/{comment_id}")
def delete_comment(comment_id: str, uid: str = Depends(current_user)):
    with Session() as s:
        c = s.get(Comment, comment_id)
        post = c and s.get(Post, c.post_id)
        if not c or (c.user_id != uid and post.user_id != uid):
            raise HTTPException(404, "این نظر پیدا نشد")
        s.delete(c)
        s.commit()
        return {"ok": True}


# ---------- safety ----------
@router.post("/block/{handle}")
def block(handle: str, uid: str = Depends(current_user)):
    with Session() as s:
        p = _by_handle(s, handle)
        if p.user_id == uid:
            raise HTTPException(422)
        if not s.get(Block, (uid, p.user_id)):
            s.add(Block(blocker=uid, blocked=p.user_id))
        s.execute(delete(Follow).where(or_((Follow.follower == uid) & (Follow.followee == p.user_id), (Follow.follower == p.user_id) & (Follow.followee == uid))))
        s.commit()
        return {"blocked": True}


@router.delete("/block/{handle}")
def unblock(handle: str, uid: str = Depends(current_user)):
    with Session() as s:
        p = _by_handle(s, handle)
        s.execute(delete(Block).where(Block.blocker == uid, Block.blocked == p.user_id))
        s.commit()
        return {"blocked": False}


@router.get("/blocks")
def blocks(uid: str = Depends(current_user)):
    with Session() as s:
        return {"people": [_card(s.get(SocialProfile, b.blocked)) for b in s.scalars(select(Block).where(Block.blocker == uid))]}


class ReportBody(BaseModel):
    target: str = Field(pattern="^(post|comment|user)$")
    id: str = Field(max_length=32)
    reason: str = Field(default="", max_length=200)


@router.post("/report")
def report(body: ReportBody, uid: str = Depends(current_user)):
    with Session() as s:
        if body.target == "post":
            _visible_post(s, uid, body.id)
        elif body.target == "comment":
            c = s.get(Comment, body.id)
            if not c:
                raise HTTPException(404)
            _visible_post(s, uid, c.post_id)
        else:
            body.id = _by_handle(s, body.id).user_id
        if not s.scalars(select(Report).where(Report.reporter == uid, Report.target == body.target, Report.target_id == body.id)).first():
            s.add(Report(reporter=uid, target=body.target, target_id=body.id, reason=body.reason[:200]))
        s.flush()
        if body.target == "post":
            n = s.scalar(select(func.count(func.distinct(Report.reporter))).where(Report.target == "post", Report.target_id == body.id)) or 0
            post = s.get(Post, body.id)
            if n >= HIDE_AFTER and post.status == "ok":
                post.status = "review"
        s.commit()
        return {"reported": True}


# ---------- moderation queue ----------
MODS = {m for m in C.env("MODERATORS", "").split(",") if m}  # user ids, server-side only


def _mod(uid: str = Depends(current_user)) -> str:
    if uid not in MODS:
        raise HTTPException(403, "فقط ناظر")
    return uid


@router.get("/mod/queue")
def mod_queue(uid: str = Depends(_mod)):
    with Session() as s:
        posts = s.scalars(select(Post).where(Post.status.in_(["pending", "review"])).order_by(Post.created)).all()
        out = []
        for p in posts:
            o = _post_out(s, uid, p)
            o["reports"] = [r.reason for r in s.scalars(select(Report).where(Report.target == "post", Report.target_id == p.id))]
            out.append(o)
        return {"posts": out}


@router.post("/mod/{post_id}/{verdict}")
def mod_verdict(post_id: str, verdict: str, uid: str = Depends(_mod)):
    if verdict not in ("ok", "hidden"):
        raise HTTPException(404)
    with Session() as s:
        p = s.get(Post, post_id)
        if not p:
            raise HTTPException(404)
        p.status = verdict
        if verdict == "ok":  # cleared: old reports no longer count
            s.execute(delete(Report).where(Report.target == "post", Report.target_id == post_id))
        s.commit()
        return {"status": verdict}


def delete_user_social(s, uid: str):
    """Account deletion: everything this person wrote or that points at them."""
    mine = [p.id for p in s.scalars(select(Post).where(Post.user_id == uid))]
    if mine:
        s.execute(delete(Comment).where(Comment.post_id.in_(mine)))
        s.execute(delete(Like).where(Like.post_id.in_(mine)))
    for t, cols in ((Comment, [Comment.user_id]), (Like, [Like.user_id]), (Post, [Post.user_id]), (Report, [Report.reporter]),
                    (Follow, [Follow.follower, Follow.followee]), (Block, [Block.blocker, Block.blocked]), (SocialProfile, [SocialProfile.user_id])):
        s.execute(delete(t).where(or_(*[c == uid for c in cols])))
