"""Offline-first sync: clients push changed records and pull everything newer than their cursor."""
import time
from typing import Literal

from fastapi import APIRouter, Depends
from pydantic import BaseModel, Field
from sqlalchemy import delete, select

from .auth import current_user
from .db import Item, Media, Session, User
from .storage import remove as remove_media

router = APIRouter(tags=["sync"])
Kind = Literal["garment", "look", "plan", "profile", "collection", "trip", "wish", "inspo"]


class Change(BaseModel):
    kind: Kind
    id: str = Field(max_length=64)
    data: dict | None = None
    deleted: bool = False
    updatedAt: float


class SyncBody(BaseModel):
    since: float = 0
    changes: list[Change] = Field(default_factory=list, max_length=2000)


@router.post("/sync")
def sync(body: SyncBody, uid: str = Depends(current_user)):
    with Session() as s:
        cursor = time.time()
        for c in body.changes:
            row = s.get(Item, (uid, c.kind, c.id))
            if row and row.client_updated > c.updatedAt:
                continue  # server copy is newer; client receives it in the pull below
            if not row:
                row = Item(user_id=uid, kind=c.kind, id=c.id)
                s.add(row)
            row.data, row.deleted, row.client_updated, row.server_seq = (None if c.deleted else c.data), c.deleted, c.updatedAt, cursor
        s.commit()
        pushed = {(c.kind, c.id) for c in body.changes}
        rows = s.scalars(select(Item).where(Item.user_id == uid, Item.server_seq > body.since)).all()
        out = [
            {"kind": r.kind, "id": r.id, "data": r.data, "deleted": r.deleted, "updatedAt": r.client_updated}
            for r in rows
            if (r.kind, r.id) not in pushed or r.server_seq < cursor  # don't echo what was just accepted
        ]
    return {"cursor": cursor, "changes": out}


@router.delete("/account")
def delete_account(uid: str = Depends(current_user)):
    with Session() as s:
        for m in s.scalars(select(Media).where(Media.user_id == uid)).all():
            remove_media(m.key)
        s.execute(delete(Media).where(Media.user_id == uid))
        s.execute(delete(Item).where(Item.user_id == uid))
        from .social import delete_user_social
        delete_user_social(s, uid)
        s.delete(s.get(User, uid))
        s.commit()
    return {"deleted": True}
