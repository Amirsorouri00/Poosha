"""Shops and brands: serves products collected by scripts/crawl-*.mjs (apps/api/catalog/*.json, git-ignored shop data).

Only pages that the shop's robots.txt allows are collected. Each product keeps its shop, link, listed price and the
collection date; nothing is invented. Clients compute recommendations against the user's closet themselves.
"""
import json, os
from pathlib import Path

from fastapi import APIRouter, HTTPException

router = APIRouter(prefix="/shops", tags=["shops"])
DIR = Path(os.environ.get("POOSHA_CATALOG_DIR", Path(__file__).resolve().parent.parent / "catalog"))
_cache: dict = {"mtime": 0.0, "shops": [], "products": []}


def _load() -> dict:
    files = sorted(DIR.glob("*.json")) if DIR.exists() else []
    mtime = max((f.stat().st_mtime for f in files), default=0.0)
    if mtime != _cache["mtime"]:
        shops, products = [], []
        for f in files:
            try:
                d = json.loads(f.read_text(encoding="utf-8"))
            except (OSError, ValueError):
                continue
            items = [p for p in d.get("products", []) if p.get("title") and p.get("category") and p.get("color")]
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
    if limit > 500:
        raise HTTPException(422, "حداکثر ۵۰۰")
    items = _load()["products"]
    qq = (q or "").strip().lower()
    sel = [p for p in items if (not shop or p["shop"] == shop) and (not brand or p["brandSlug"] == brand) and (not category or p["category"] == category)
           and (not style or style in p.get("styles", [])) and (not available or p.get("available", True)) and (not qq or qq in p["title"].lower())]
    return {"total": len(sel), "products": sel[offset:offset + limit]}
