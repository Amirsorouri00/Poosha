"""Shops and brands: serves products collected by scripts/crawl-*.mjs (apps/api/catalog/*.json, git-ignored shop data).

Only pages that the shop's robots.txt allows are collected. Each product keeps its shop, link, listed price and the
collection date; nothing is invented. Clients compute recommendations against the user's closet themselves.
"""
import json, os
from pathlib import Path
from datetime import date, timedelta

from fastapi import APIRouter, HTTPException

router = APIRouter(prefix="/shops", tags=["shops"])
DIR = Path(os.environ.get("POOSHA_CATALOG_DIR", Path(__file__).resolve().parent.parent / "catalog"))
_cache: dict = {"mtime": 0.0, "shops": [], "products": []}


def _load() -> dict:
    files = sorted(DIR.glob("*.json")) if DIR.exists() else []
    today = date.today()
    mtime = (today, tuple((f.name, f.stat().st_mtime_ns) for f in files))
    if mtime != _cache["mtime"]:
        shops, products = [], []
        for f in files:
            try:
                d = json.loads(f.read_text(encoding="utf-8"))
            except (OSError, ValueError):
                continue
            if not isinstance(d, dict) or not isinstance(d.get("products"), list):
                continue
            items = []
            for p in d.get("products", []):
                if not isinstance(p, dict) or not all(p.get(k) for k in ("id", "shop", "title", "category", "color", "brandSlug")):
                    continue
                try:
                    stamp = date.fromisoformat(str(p.get("collectedAt") or d.get("collectedAt"))[:10])
                except ValueError:
                    continue
                if not today - timedelta(days=7) <= stamp <= today or not p.get("available"):
                    continue
                if not str(p.get("url")).startswith(("http://", "https://")):
                    continue
                if p["category"] not in {"top", "bottom", "dress", "layer", "shoes", "bag", "accessory"}:
                    continue
                if len(f"shop:{p['shop']}:{p['id']}") > 64:
                    continue
                items.append({**p, "collectedAt": stamp.isoformat(), "shopLabel": p.get("shopLabel") or d.get("label") or p["shop"],
                              "brand": p.get("brand") or "بدون برند", "styles": p.get("styles") or [],
                              "occasions": p.get("occasions") or ["daily"]})
            shops.append({"id": d.get("shop", f.stem), "label": d.get("label", f.stem), "collectedAt": d.get("collectedAt", ""),
                          "source": d.get("source", ""), "count": len(items)})
            products += items
        _cache.update(mtime=mtime, shops=shops, products=products)
    return _cache


@router.get("")
def shops():
    return {"shops": _load()["shops"]}


@router.get("/brands")
def brands(shop: str | None = None):
    agg: dict[str, dict] = {}
    for p in _load()["products"]:
        if shop and p["shop"] != shop:
            continue
        k = p["shop"] + ":" + p["brandSlug"]
        b = agg.setdefault(k, {"slug": p["brandSlug"], "name": p["brand"], "shop": p["shop"], "shopLabel": p["shopLabel"], "count": 0, "image": p.get("image"),
                               "categories": {}})
        b["count"] += 1
        b["categories"][p["category"]] = b["categories"].get(p["category"], 0) + 1
    out = sorted(agg.values(), key=lambda b: (b["slug"] == "none", -b["count"]))
    return {"brands": out}


@router.get("/products")
def products(shop: str | None = None, brand: str | None = None, category: str | None = None, style: str | None = None,
             q: str | None = None, available: bool = True, limit: int = 60, offset: int = 0):
    if not 1 <= limit <= 500 or offset < 0:
        raise HTTPException(422, "حداکثر ۵۰۰")
    items = _load()["products"]
    qq = (q or "").strip().lower()
    sel = [p for p in items if (not shop or p["shop"] == shop) and (not brand or p["brandSlug"] == brand) and (not category or p["category"] == category)
           and (not style or style in p.get("styles", [])) and (not available or p.get("available", True)) and (not qq or qq in (p["title"] + " " + p.get("brand", "")).lower())]
    return {"total": len(sel), "products": sel[offset:offset + limit]}
