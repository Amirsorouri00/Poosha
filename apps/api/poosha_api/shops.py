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


_FA_DIGITS = str.maketrans("۰۱۲۳۴۵۶۷۸۹٠١٢٣٤٥٦٧٨٩", "01234567890123456789")
_FA_MONTHS = ["فروردین", "اردیبهشت", "خرداد", "تیر", "مرداد", "شهریور", "مهر", "آبان", "آذر", "دی", "بهمن", "اسفند"]


def _jalali(y: int, m: int, d: int) -> date:
    """Solar Hijri (Jalali) date to Gregorian; 1 Farvardin 1404 = 21 March 2025."""
    # Count days from 1 Farvardin 1404 (2025-03-21) using the 33-year leap rule, which holds for these years.
    start, n = date(2025, 3, 21), 0
    for k in range(min(y, 1404), max(y, 1404)):
        leap = k % 33 in (1, 5, 9, 13, 17, 22, 26, 30)
        n += (366 if leap else 365) * (1 if y > 1404 else -1)
    n += sum(31 if i < 6 else 30 for i in range(m - 1)) + d - 1
    return start + timedelta(days=n)


def _stamp(v) -> date:
    """ISO (2026-12-14) or Persian ('۲۳ آذر ۱۴۰۵', as earlier crawls wrote it)."""
    s = str(v or "").translate(_FA_DIGITS).strip()
    try:
        return date.fromisoformat(s[:10])
    except ValueError:
        parts = s.replace("،", " ").split()
        if len(parts) == 3 and parts[1] in _FA_MONTHS:
            return _jalali(int(parts[2]), _FA_MONTHS.index(parts[1]) + 1, int(parts[0]))
        raise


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
                    stamp = _stamp(p.get("collectedAt") or d.get("collectedAt"))
                except (ValueError, IndexError):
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
