"""Synthetic flat-lay photos for A1: single product photos (Polyvore, white background) are cut out and laid 1-4 at a
time on plain backgrounds (grey, beige, white, wood), overlapping like clothes laid on a bed or floor, with soft shadows.
Each piece's box is its visible part, so no hand labelling is needed. Fashionpedia (people wearing clothes) has no
flat-lays, so A1 merged a jacket and dress laid side by side and missed the sandals; this teaches that layout.

    python -I scripts/agents/flatlay.py cuts            # once: cut out ~17,500 products (a few minutes)
    python -I scripts/agents/flatlay.py preview 12      # writes a contact sheet to look at
"""
import glob, json, random, sys
from pathlib import Path

import numpy as np
from PIL import Image, ImageFilter
from scipy import ndimage

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import DATA, log  # noqa: E402

CLASSES = ["top", "bottom", "dress", "layer", "shoes", "bag", "accessory"]
POLY = {"tops": 0, "bottoms": 1, "all-body": 2, "outerwear": 3, "shoes": 4, "bags": 5,
        "jewellery": 6, "sunglasses": 6, "accessories": 6, "hats": 6, "scarves": 6}
BIG = {0, 1, 2, 3}
INDEX = DATA / "flatlay-index.json"
CUTS = DATA / "flatlay-cuts"          # product cut-outs made once (RGBA PNG), listed in CUT_INDEX
CUT_INDEX = DATA / "flatlay-cuts.json"
BACKGROUNDS = [(232, 232, 230), (226, 223, 216), (241, 239, 235), (214, 208, 198), (203, 204, 208), (236, 228, 220),
               (189, 168, 146), (247, 247, 247), (222, 214, 228), (210, 220, 214), (170, 150, 128), (60, 60, 64)]


def build_index():
    """[(image path, class)] for the cached Polyvore product photos."""
    import pandas as pd
    have = {Path(p).stem for p in glob.glob(str(DATA / "polyvore-images" / "*.jpg"))}
    out = []
    for f in sorted(glob.glob(str(DATA / "polyvore/data/*.parquet"))):
        df = pd.read_parquet(f, columns=["item_id", "category"])
        for r in df.itertuples():
            if str(r.item_id) in have and r.category in POLY:
                out.append((str(DATA / "polyvore-images" / f"{r.item_id}.jpg"), POLY[r.category]))
    INDEX.write_text(json.dumps(out))
    log(f"flat-lay index: {len(out)} product photos")
    return out


def load_index():
    return json.loads(INDEX.read_text()) if INDEX.exists() else build_index()


def cutout(path, size=260):
    """RGBA cut-out of a product photo on white, or None when the background is not plain white."""
    im = Image.open(path).convert("RGB")
    im.thumbnail((size, size))
    a = np.asarray(im).astype(np.int16)
    fg = (a.min(axis=2) < 232) | ((a.max(axis=2) - a.min(axis=2)) > 22)
    border = np.concatenate([fg[0], fg[-1], fg[:, 0], fg[:, -1]])
    if border.mean() > 0.12 or fg.mean() < 0.04:
        return None
    fg = ndimage.binary_closing(fg, iterations=2)
    fg = ndimage.binary_fill_holes(fg)
    lab, n = ndimage.label(fg)
    if n == 0:
        return None
    sizes = ndimage.sum(fg, lab, range(1, n + 1))
    keep = np.isin(lab, 1 + np.flatnonzero(sizes >= 0.03 * sizes.max()))
    ys, xs = np.nonzero(keep)
    y0, y1, x0, x1 = ys.min(), ys.max() + 1, xs.min(), xs.max() + 1
    alpha = Image.fromarray((keep[y0:y1, x0:x1] * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))
    rgba = im.crop((x0, y0, x1, y1)).convert("RGBA")
    rgba.putalpha(alpha)
    return rgba


def _cut_one(item):
    path, c = item
    try:
        cut = cutout(path)
    except Exception:
        return None
    if cut is None:
        return None
    out = CUTS / f"{Path(path).stem}.png"
    cut.save(out)
    return str(out), c


def build_cuts(per_class=2500, workers=8):
    """Cut out a balanced sample once: training then only loads small PNGs (cutting out on the fly was the bottleneck)."""
    from multiprocessing import Pool
    CUTS.mkdir(exist_ok=True)
    idx = load_index()
    rng = random.Random(0)
    rng.shuffle(idx)
    want = []
    count = {}
    for path, c in idx:  # extra candidates: about a third have non-white backgrounds and are skipped
        if count.get(c, 0) < per_class * 1.6:
            count[c] = count.get(c, 0) + 1
            want.append((path, c))
    with Pool(workers) as pool:
        got = [g for g in pool.imap_unordered(_cut_one, want, chunksize=32) if g]
    by = {}
    for g in got:
        by.setdefault(g[1], []).append(g)
    out = [g for c in by for g in by[c][:per_class]]
    CUT_INDEX.write_text(json.dumps(out))
    log(f"flat-lay cut-outs: {len(out)} ({ {CLASSES[c]: min(len(v), per_class) for c, v in sorted(by.items())} })")
    return out


def load_cuts():
    return json.loads(CUT_INDEX.read_text()) if CUT_INDEX.exists() else build_cuts()


SET_COLOURS = [(214, 200, 180), (236, 228, 212), (40, 40, 44), (38, 50, 82), (150, 150, 152), (238, 238, 236),
               (110, 112, 80), (120, 84, 60), (224, 176, 184), (170, 40, 50), (92, 130, 170)]


def dye(cut, colour, rng):
    """Re-colour a cut-out keeping its shading and texture: matching sets (same colour pieces) are common in shops."""
    a = np.asarray(cut).astype(np.float32)
    lum = a[..., :3] @ np.array([0.299, 0.587, 0.114], np.float32)
    m = lum[a[..., 3] > 128].mean() if (a[..., 3] > 128).any() else 128
    rel = (lum / max(m, 1))[..., None] ** rng.uniform(0.6, 1.0)  # keep folds and seams, a little softer
    rgb = np.clip(np.array(colour, np.float32) * rel + rng.uniform(-6, 6), 0, 255)
    return Image.fromarray(np.concatenate([rgb, a[..., 3:]], axis=2).astype(np.uint8), "RGBA")


def background(rng, W, H):
    base = np.array(rng.choice(BACKGROUNDS), np.float32) + rng.uniform(-8, 8)
    gy = np.linspace(-1, 1, H)[:, None, None] * rng.uniform(-14, 14)
    gx = np.linspace(-1, 1, W)[None, :, None] * rng.uniform(-10, 10)
    noise = np.random.default_rng(rng.randrange(1 << 30)).normal(0, rng.uniform(1, 4), (H, W, 1))
    bg = base + gy + gx + noise
    if rng.random() < 0.35:  # fabric or wood grain: blurred streaks
        streak = np.random.default_rng(rng.randrange(1 << 30)).normal(0, 6, (H, 1, 1)) if rng.random() < 0.5 else \
            np.random.default_rng(rng.randrange(1 << 30)).normal(0, 6, (1, W, 1))
        bg = bg + streak
    return Image.fromarray(bg.clip(0, 255).astype(np.uint8))


def compose(index, rng, masks=False):
    """One synthetic flat-lay: (PIL image, boxes as float array [x0, y0, x1, y1, class]). With masks, also the visible
    owner of every pixel (piece index, -1 for background) and the piece index of each box, for A2 cut-out training."""
    W = rng.randint(300, 420)  # A1 sees 320 px: a bigger canvas only costs time
    H = int(W * rng.choice([4 / 3, 4 / 3, 1.25, 1.0, 1.5]))
    canvas = background(rng, W, H)
    owner = np.full((H, W), -1, np.int16)  # which piece is visible at each pixel
    n = rng.choices([1, 2, 3, 4], [0.1, 0.35, 0.4, 0.15])[0]
    bigs = [x for x in index if x[1] in BIG]
    pieces = []
    for k in range(n):
        pool = bigs if (k == 0 or (k == 1 and rng.random() < 0.6)) else index
        path, c = rng.choice(pool)
        pieces.append((Image.open(path).convert("RGBA"), c))
    # big garments first (underneath), small pieces on top, as clothes are usually laid
    pieces.sort(key=lambda p: (p[1] not in BIG, rng.random()))
    if rng.random() < 0.35:  # a matching set: the garments share one colour, so only their shapes tell them apart
        colour = rng.choice(SET_COLOURS)
        pieces = [(dye(cut, colour, rng), c) if c in BIG else (cut, c) for cut, c in pieces]
    full_px = []
    for i, (cut, c) in enumerate(pieces):
        hfrac = rng.uniform(0.45, 0.88) if c in BIG else rng.uniform(0.12, 0.3)
        s = min(H * hfrac / cut.height, W * (0.8 if c in BIG else 0.4) / cut.width)
        cut = cut.resize((max(8, int(cut.width * s)), max(8, int(cut.height * s))), Image.BILINEAR)
        cut = cut.rotate(rng.uniform(-8, 8) if c in BIG else rng.uniform(-25, 25), expand=True, resample=Image.BILINEAR)
        w, h = cut.size
        x = rng.randint(int(-0.15 * w), max(int(-0.15 * w) + 1, W - int(0.85 * w)))
        y = rng.randint(int(-0.1 * h), max(int(-0.1 * h) + 1, H - int(0.9 * h)))
        a = np.asarray(cut.getchannel("A"))
        # soft shadow under the piece, blurred only around it
        r, dx, dy = rng.uniform(2, 5), rng.randint(2, 6), rng.randint(2, 6)
        pad = int(3 * r) + 1
        sh = Image.new("L", (w + 2 * pad, h + 2 * pad), 0)
        sh.paste(cut.getchannel("A"), (pad, pad))
        sh = sh.filter(ImageFilter.GaussianBlur(r)).point(lambda v, k=rng.uniform(0.12, 0.3): int(v * k))
        dark = Image.new("RGB", sh.size, (0, 0, 0))
        canvas.paste(dark, (x + dx - pad, y + dy - pad), sh)
        canvas.paste(cut, (x, y), cut)
        # visible-pixel bookkeeping
        X0, Y0, X1, Y1 = max(0, x), max(0, y), min(W, x + w), min(H, y + h)
        if X1 <= X0 or Y1 <= Y0:
            full_px.append(1)
            continue
        m = a[Y0 - y:Y1 - y, X0 - x:X1 - x] > 128
        owner[Y0:Y1, X0:X1][m] = i
        full_px.append(max(1, int((a > 128).sum())))
    boxes, ids = [], []
    for i, (_, c) in enumerate(pieces):
        ys, xs = np.nonzero(owner == i)
        if len(xs) < 0.3 * full_px[i] or len(xs) < 64:
            continue  # mostly hidden or off the photo
        x0, x1, y0, y1 = xs.min(), xs.max() + 1, ys.min(), ys.max() + 1
        if x1 - x0 < 8 or y1 - y0 < 8:
            continue
        boxes.append((x0, y0, x1, y1, c))
        ids.append(i)
    # camera: light, slight blur, JPEG
    arr = np.asarray(canvas, np.float32) * rng.uniform(0.85, 1.1) + rng.uniform(-8, 8)
    canvas = Image.fromarray(arr.clip(0, 255).astype(np.uint8))
    if rng.random() < 0.3:
        canvas = canvas.filter(ImageFilter.GaussianBlur(rng.uniform(0.3, 1.0)))
    import io
    b = io.BytesIO(); canvas.save(b, "JPEG", quality=rng.randint(60, 95)); canvas = Image.open(b).convert("RGB")
    if masks:
        return canvas, np.array(boxes, np.float32).reshape(-1, 5), owner, ids
    return canvas, np.array(boxes, np.float32).reshape(-1, 5)


def preview(n=12):
    from PIL import ImageDraw
    idx = load_cuts()
    rng = random.Random(1)
    tiles = []
    for _ in range(n):
        im, bx = compose(idx, rng)
        d = ImageDraw.Draw(im)
        for x0, y0, x1, y1, c in bx:
            d.rectangle([x0, y0, x1, y1], outline=(230, 0, 0), width=3)
            d.text((x0 + 4, y0 + 2), CLASSES[int(c)], fill=(230, 0, 0))
        im.thumbnail((240, 320)); tiles.append(im)
    sheet = Image.new("RGB", (250 * 6, 330 * ((n + 5) // 6)), "white")
    for i, t in enumerate(tiles):
        sheet.paste(t, ((i % 6) * 250 + 5, (i // 6) * 330 + 5))
    out = Path(sys.argv[3]) if len(sys.argv) > 3 else DATA / "flatlay-preview.jpg"
    sheet.save(out)
    log(f"wrote {out}")


if __name__ == "__main__":
    if sys.argv[1:2] == ["cuts"]:
        build_cuts()
    if sys.argv[1:2] == ["preview"]:
        preview(int(sys.argv[2]) if len(sys.argv) > 2 else 12)
