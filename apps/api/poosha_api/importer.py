"""Product-link import for the web app (browsers cannot read other sites' pages).

Fetches only what the signed-in user pasted: one public product page, then its product image.
Guards: http(s) only, every address the host resolves to must be public (no loopback, private,
link-local or metadata ranges), redirects are followed by hand and re-checked, size and time limits,
no cookies. Parsing happens in the client (@poosha/core/product); prices and stock are never read.
"""
import asyncio
import base64
import ipaddress
import socket
from urllib.parse import urljoin, urlsplit

import httpx
from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel, Field

from . import config as C
from .auth import current_user

router = APIRouter(prefix="/import")
UA = "Mozilla/5.0 (compatible; PooshaImport/0.1; product-link import requested by a user)"
PAGE_MAX = 1_500_000
IMAGE_MAX = 8_000_000
IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp", "image/avif", "image/gif"}
# Dev-only escape hatch for testing against a local synthetic shop; ignored unless POOSHA_DEV is on.
ALLOW_PRIVATE = C.DEV and C.env("IMPORT_ALLOW_PRIVATE") == "1"


class LinkBody(BaseModel):
    url: str = Field(min_length=8, max_length=2000)


def _public(ip: str) -> bool:
    a = ipaddress.ip_address(ip.split("%")[0])
    if isinstance(a, ipaddress.IPv6Address) and a.ipv4_mapped:
        a = a.ipv4_mapped
    return a.is_global and not a.is_multicast


async def check_url(url: str) -> str:
    """Returns the URL when it is http(s) on a host whose every address is public; raises 400 otherwise."""
    parts = urlsplit(url.strip())
    if parts.scheme not in ("http", "https") or not parts.hostname or parts.username or parts.password:
        raise HTTPException(400, "لینک باید با http یا https شروع شود.")
    port = parts.port or (443 if parts.scheme == "https" else 80)
    if port not in (80, 443, 8080, 8443):
        raise HTTPException(400, "این لینک پشتیبانی نمی‌شود.")
    try:
        infos = await asyncio.get_running_loop().getaddrinfo(parts.hostname, port, type=socket.SOCK_STREAM)
    except socket.gaierror:
        raise HTTPException(400, "این نشانی پیدا نشد.")
    if not infos or (not ALLOW_PRIVATE and not all(_public(i[4][0]) for i in infos)):
        raise HTTPException(400, "این نشانی در دسترس عمومی نیست.")
    return parts.geturl()


async def guarded_get(url: str, limit: int, kinds: tuple[str, ...]) -> tuple[bytes, str, str]:
    """GET with re-checked manual redirects; returns (body, content type, final URL)."""
    async with httpx.AsyncClient(follow_redirects=False, timeout=httpx.Timeout(10.0), headers={"User-Agent": UA, "Accept-Language": "fa,en;q=0.8"}) as client:
        for _ in range(5):
            url = await check_url(url)
            async with client.stream("GET", url) as r:
                if r.status_code in (301, 302, 303, 307, 308) and "location" in r.headers:
                    url = urljoin(url, r.headers["location"])
                    continue
                if r.status_code != 200:
                    raise HTTPException(502, f"فروشگاه پاسخ نداد ({r.status_code}).")
                ctype = r.headers.get("content-type", "").split(";")[0].strip().lower()
                if not ctype.startswith(kinds):
                    raise HTTPException(415, "این لینک صفحه‌ی محصول نیست." if kinds[0].startswith("text") else "عکس محصول قابل خواندن نیست.")
                body = bytearray()
                async for chunk in r.aiter_bytes():
                    body += chunk
                    if len(body) > limit:
                        if kinds[0].startswith("text"):
                            break  # the product data is in the head; a truncated page is fine
                        raise HTTPException(413, "عکس محصول خیلی بزرگ است.")
                return bytes(body[:limit]), ctype, url
        raise HTTPException(502, "تغییر مسیرهای این لینک زیاد است.")


@router.post("/page")
async def page(body: LinkBody, _: str = Depends(current_user)):
    try:
        data, ctype, final = await guarded_get(body.url, PAGE_MAX, ("text/html", "application/xhtml"))
    except httpx.HTTPError:
        raise HTTPException(502, "صفحه باز نشد. لینک را بررسی کن.")
    return {"url": final, "html": data.decode("utf-8", errors="replace")}


@router.post("/image")
async def image(body: LinkBody, _: str = Depends(current_user)):
    try:
        data, ctype, _final = await guarded_get(body.url, IMAGE_MAX, tuple(IMAGE_TYPES))
    except httpx.HTTPError:
        raise HTTPException(502, "عکس محصول باز نشد.")
    return {"dataUrl": f"data:{ctype};base64,{base64.b64encode(data).decode()}"}
