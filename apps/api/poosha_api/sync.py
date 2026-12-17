"""Offline-first sync: clients push changed records and pull everything newer than their cursor."""
import time
from typing import Literal

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import delete, select

from .auth import current_user
from .db import Item, Media, Session, User
from .storage import remove as remove_media

router = APIRouter(tags=["sync"])
Kind = Literal["garment", "look", "plan", "profile", "collection", "trip", "wish", "inspo"]


class Change(BaseModel):
    kind: Kind
    id: str = Field(min_length=1, max_length=64)
    data: dict | None = None
    deleted: bool = False
    updatedAt: float = Field(ge=0, allow_inf_nan=False)


class SyncBody(BaseModel):
    since: float = Field(default=0, ge=0, allow_inf_nan=False)
    changes: list[Change] = Field(default_factory=list, max_length=2000)


@router.post("/sync")
def sync(body: SyncBody, uid: str = Depends(current_user)):
    seen = set()
    for c in body.changes:
        if (c.kind, c.id) in seen:
            raise HTTPException(422, "Duplicate record")
        seen.add((c.kind, c.id))
        if not c.deleted and (c.data is None or c.data.get("id", c.id) != c.id):
            raise HTTPException(422, "Invalid record")
    with Session() as s:
        # Serialize exchanges for a given account on Postgres.
        s.scalar(select(User).where(User.id == uid).with_for_update())
        cursor = time.time()
        conflicts = []
        for c in body.changes:
            row = s.get(Item, (uid, c.kind, c.id))
            if row and row.client_updated > c.updatedAt:
                conflicts.append(row)
                continue
            if not row:
                row = Item(user_id=uid, kind=c.kind, id=c.id)
                s.add(row)
            row.data, row.deleted, row.client_updated, row.server_seq = (None if c.deleted else c.data), c.deleted, c.updatedAt, cursor
        s.commit()
        rows = s.scalars(select(Item).where(Item.user_id == uid, Item.server_seq > body.since)).all()
        out = [
            {"kind": r.kind, "id": r.id, "data": r.data, "deleted": r.deleted, "updatedAt": r.client_updated}
            for r in [*conflicts, *(r for r in rows if (r.kind, r.id) not in seen)]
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
