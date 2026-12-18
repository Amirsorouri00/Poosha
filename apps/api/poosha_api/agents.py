"""Expert agents (docs/agent-experts-plan.md): the laptop side of the phone → laptop → rules ladder, and the quality log.

- GET  /agents          which laptop agents are loaded, with model versions (from the agents service on port 8110).
- POST /agents/{id}     runs one laptop agent through the agents service. Same envelope on every device.
- POST /agents/log      the app sends what each agent call returned and what the user did next (kept, edited, deleted,
                        regenerated). No photos: inputs are a fingerprint and size only. Tied to an anonymous device id.

The log is read by scripts/agent-report.mjs to measure each agent after real use.
"""
import threading
import time

import httpx
from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from sqlalchemy import JSON, Float, Index, String
from sqlalchemy.orm import Mapped, mapped_column

from . import config as C
from .db import Base, Session, new_id, now

router = APIRouter(prefix="/agents", tags=["agents"])
URL = lambda: C.env("AGENTS_URL", "http://127.0.0.1:8110").rstrip("/")


class AgentLog(Base):
    __tablename__ = "agent_log"
    id: Mapped[str] = mapped_column(String(32), primary_key=True, default=new_id)
    ts: Mapped[float] = mapped_column(Float, default=now)
    kind: Mapped[str] = mapped_column(String(10))               # call | outcome
    call_id: Mapped[str] = mapped_column(String(40), index=True)
    device: Mapped[str] = mapped_column(String(40), default="")  # anonymous, made on the phone
    agent: Mapped[str] = mapped_column(String(40), default="")
    model: Mapped[str] = mapped_column(String(80), default="")
    ran_on: Mapped[str] = mapped_column(String(10), default="")  # phone | laptop | server | rules
    tier: Mapped[str] = mapped_column(String(4), default="")     # T1 | T2 | T3 | web
    fallback_from: Mapped[str] = mapped_column(String(10), default="")
    input_fp: Mapped[str] = mapped_column(String(80), default="")
    output: Mapped[dict] = mapped_column(JSON, default=dict)
    confidence: Mapped[float] = mapped_column(Float, default=0)
    ms: Mapped[float] = mapped_column(Float, default=0)
    outcome: Mapped[str] = mapped_column(String(12), default="")  # kept | edited | deleted | regenerated | error
    edit: Mapped[dict] = mapped_column(JSON, default=dict)        # {field: [from, to]}
    app: Mapped[str] = mapped_column(String(20), default="")

    __table_args__ = (Index("agent_log_agent_ts", "agent", "ts"),)


class LogEvent(BaseModel):
    kind: str = Field(pattern="^(call|outcome)$")
    call_id: str = Field(max_length=40)
    device: str = Field("", max_length=40)
    agent: str = Field("", max_length=40)
    model: str = Field("", max_length=160)
    ran_on: str = Field("", max_length=10)
    tier: str = Field("", max_length=4)
    fallback_from: str = Field("", max_length=10)
    input_fp: str = Field("", max_length=80)
    output: dict = Field(default_factory=dict)
    confidence: float = 0
    ms: float = 0
    outcome: str = Field("", max_length=12)
    edit: dict = Field(default_factory=dict)
    app: str = Field("", max_length=20)
    ts: float | None = None


class LogBatch(BaseModel):
    events: list[LogEvent] = Field(max_length=200)


_log_lock = threading.Lock()


@router.post("/log")
def log(body: LogBatch):
    # Outputs are small JSON (labels, ids, boxes); a big one means someone sent a photo. Cut it.
    # A phone resends its queue when a reply is lost, so an event already stored is skipped.
    key = lambda kind, call_id, device, outcome: (kind, call_id, device, outcome if kind == "outcome" else "")
    # One batch at a time: two copies of the same batch arriving together (a resend, or a dev reload's second log
    # module) would each check before the other stored, and both be kept.
    with _log_lock, Session() as s:
        ids = {e.call_id for e in body.events}
        seen = {key(*r) for r in s.query(AgentLog.kind, AgentLog.call_id, AgentLog.device, AgentLog.outcome)
                .filter(AgentLog.call_id.in_(ids))} if ids else set()
        added = 0
        for e in body.events:
            k = key(e.kind, e.call_id, e.device, e.outcome)
            if k in seen:
                continue
            seen.add(k)
            added += 1
            d = e.model_dump()
            if len(str(d["output"])) > 4000:
                d["output"] = {"_truncated": True}
            d["ts"] = d["ts"] or time.time()
            d["model"] = d["model"][:80]  # the column holds 80; the agent@version part comes first
            s.add(AgentLog(**d))
        s.commit()
    return {"ok": True, "n": added}


@router.get("")
async def list_agents():
    try:
        async with httpx.AsyncClient(timeout=5) as client:
            return (await client.get(f"{URL()}/agents")).json()
    except httpx.HTTPError:
        return {"agents": [], "note": "agents service is not running"}


@router.get("/{agent_id}/files/{name}")
@router.get("/{agent_id}/files/{version}/{name}")
async def phone_file(agent_id: str, name: str, version: str = ""):
    """Model files for on-device agents (development build), streamed from the laptop's agents service. With a version
    the agents service refuses a file that is not that version (409)."""
    from fastapi.responses import StreamingResponse
    if name not in {"phone.pte", "labels.json", "tokenizer.json", "tokenizer_config.json", "head.json"}:
        raise HTTPException(404, "فایل پیدا نشد")
    # Streamed, not read whole: the phone stylist's file is ~470 MB and a hotspot can take minutes.
    client = httpx.AsyncClient(timeout=httpx.Timeout(30, read=600))
    try:
        res = await client.send(client.build_request("GET", f"{URL()}/agents/{agent_id}/files/" + (f"{version}/" if version else "") + name), stream=True)
    except httpx.HTTPError:
        await client.aclose()
        raise HTTPException(503, "سرویس عامل‌ها روی لپ‌تاپ روشن نیست")
    if res.status_code != 200:
        code = res.status_code
        await res.aclose(); await client.aclose()
        raise HTTPException(code, "فایل پیدا نشد")

    async def body():
        try:
            async for chunk in res.aiter_bytes(1 << 20):
                yield chunk
        finally:
            await res.aclose(); await client.aclose()

    headers = {"content-length": res.headers["content-length"]} if "content-length" in res.headers else {}
    return StreamingResponse(body(), media_type=res.headers.get("content-type", "application/octet-stream"), headers=headers)


class Run(BaseModel):
    input: dict
    version: str = ""
    locale: str = "fa"


@router.post("/{agent_id}")
async def run(agent_id: str, body: Run):
    if len(str(body.input)) > 12_000_000:
        raise HTTPException(413, "ورودی خیلی بزرگ است")
    try:
        async with httpx.AsyncClient(timeout=120) as client:
            res = await client.post(f"{URL()}/agents/{agent_id}", json=body.model_dump())
    except httpx.HTTPError:
        raise HTTPException(503, "سرویس عامل‌ها روی لپ‌تاپ روشن نیست")
    if res.status_code != 200:
        raise HTTPException(res.status_code, res.json().get("detail", "خطا") if res.headers.get("content-type", "").startswith("application/json") else "خطا")
    return res.json()
