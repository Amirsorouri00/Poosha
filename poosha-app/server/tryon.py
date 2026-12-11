"""Optional in-process engine: render(garment_jpeg: bytes, person_jpeg: bytes) -> image bytes."""
import base64
import io
import json
import os
import importlib


def configured_engine():
    name=os.environ.get("POOSHA_TRYON_MODULE")
    if not name or os.environ.get("POOSHA_TRYON_APPROVED")!="1":
        return None
    return getattr(importlib.import_module(name),"render")


def jpeg(raw):
    from PIL import Image
    if not isinstance(raw,bytes) or not 0<len(raw)<=6_000_000:
        raise ValueError()
    with Image.open(io.BytesIO(raw)) as im:
        if im.format not in ("JPEG","PNG","WEBP") or im.width*im.height>16_000_000:
            raise ValueError()
        im.thumbnail((1600,1600))
        out=io.BytesIO()
        im.convert("RGB").save(out,"JPEG",quality=86)
        return out.getvalue()


def decode(data):
    prefix,sep,encoded=data.partition(",")
    if prefix not in ("data:image/jpeg;base64","data:image/png;base64","data:image/webp;base64") or not sep:
        raise ValueError()
    return jpeg(base64.b64decode(encoded,validate=True))


def handle(h,db,owner,payload,reply):
    engine=getattr(h.server,"tryon_engine",None)
    if h.command=="GET":
        return reply(h,200,{"enabled":callable(engine)})
    if payload.get("consent") is not True:
        return reply(h,403,{})
    if not callable(engine):
        return reply(h,503,{})
    if set(payload)!={"person","garmentId","consent","revision"} or not isinstance(payload["person"],str):
        return reply(h,400,{})
    snapshot,revision=db.execute("SELECT snapshot,revision FROM users WHERE name=?",(owner,)).fetchone()
    if not snapshot or payload["revision"]!=revision:
        return reply(h,409,{})
    item=next((g for g in json.loads(snapshot)["wardrobe"] if g["id"]==payload["garmentId"]),None)
    if not item or not item.get("image","").startswith("data:image/"):
        return reply(h,400,{})
    try:
        garment=decode(item["image"])
        person=decode(payload["person"])
    except Exception:
        return reply(h,400,{})
    try:
        rendered=jpeg(engine(garment,person))
    except Exception:
        return reply(h,502,{})
    return reply(h,200,{"image":"data:image/jpeg;base64,"+base64.b64encode(rendered).decode()})
