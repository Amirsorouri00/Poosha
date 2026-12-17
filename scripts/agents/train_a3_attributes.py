"""A3 attribute reader: garment crop → category, colour, season, style (+ fine type), each with a confidence.

Phone agent (T1+): EfficientNet-Lite0, 224 px, ~4.7M parameters, five heads. Trained on Fashion Product Images (44k
product photos on white, like Poosha's cut-outs). Labels are mapped to Poosha's own keys (scripts/agents/common.py).
Licence class "research": the dataset's licence is not confirmed (docs/agent-experts-plan.md, section 3).

Run:  ~/PooshaModels/agents-venv/bin/python -I scripts/agents/train_a3_attributes.py --epochs 6
"""
import argparse, glob, io, json, random, sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np
import pandas as pd
import timm
import torch
import torch.nn as nn
from PIL import Image
from torch.utils.data import DataLoader, Dataset
from torchvision import transforms as T

from common import thumb, AGENTS, CATEGORIES, COLORS, DATA, SEASONS, STYLES, WEIGHTS, device, log, write_card

LAYER = {"Blazers", "Jackets", "Nehru Jackets", "Rain Jacket", "Shrug", "Waistcoat"}
NOT_CLOTHING_SUB = {"Bath and Body", "Beauty Accessories", "Eyes", "Fragrance", "Hair", "Home Furnishing", "Lips", "Makeup",
                    "Nails", "Perfumes", "Skin", "Skin Care", "Sports Equipment", "Umbrellas", "Vouchers", "Water Bottle",
                    "Free Gifts", "Innerwear", "Shoe Accessories"}
ACCESSORY_SUB = {"Belts", "Cufflinks", "Eyewear", "Gloves", "Headwear", "Mufflers", "Scarves", "Socks", "Stoles", "Ties",
                 "Watches", "Wallets", "Accessories", "Sports Accessories", "Wristbands"}


def category(sub: str, art: str):
    if sub in NOT_CLOTHING_SUB:
        return "not_clothing"
    if sub == "Topwear":
        return "layer" if art in LAYER else "dress" if art in {"Dresses", "Rompers", "Lehenga Choli"} else "top"
    if sub in {"Bottomwear"}:
        return "bottom"
    if sub in {"Dress", "Saree"}:
        return "dress"
    if sub in {"Shoes", "Sandal", "Flip Flops"}:
        return "shoes"
    if sub == "Bags":
        return "accessory" if art == "Wallets" else "bag"
    if sub == "Jewellery":
        return "jewelry"
    if sub in ACCESSORY_SUB:
        return "accessory"
    if sub == "Loungewear and Nightwear":
        return "bottom" if "Pants" in art or "Shorts" in art else "top" if "Tshirts" in art else None
    return None  # apparel sets etc.: left out


COLOR_MAP = {
    "Black": "black", "White": "white", "Off White": "white", "Cream": "cream", "Beige": "beige", "Skin": "beige", "Nude": "beige",
    "Tan": "beige", "Khaki": "beige", "Taupe": "beige", "Mushroom Brown": "brown", "Grey": "grey", "Grey Melange": "grey",
    "Charcoal": "grey", "Silver": "grey", "Steel": "grey", "Metallic": "grey", "Navy Blue": "navy", "Brown": "brown",
    "Coffee Brown": "brown", "Bronze": "brown", "Copper": "orange", "Rust": "orange", "Blue": "blue", "Turquoise Blue": "blue",
    "Teal": "green", "Olive": "olive", "Maroon": "burgundy", "Burgundy": "burgundy", "Red": "red", "Pink": "pink", "Peach": "pink",
    "Rose": "pink", "Magenta": "purple", "Green": "green", "Sea Green": "green", "Lime Green": "green", "Fluorescent Green": "green",
    "Yellow": "yellow", "Mustard": "yellow", "Gold": "yellow", "Orange": "orange", "Purple": "purple", "Lavender": "purple", "Mauve": "purple",
}
SEASON_MAP = {"Spring": "spring", "Summer": "summer", "Fall": "autumn", "Winter": "winter"}
STYLE_MAP = {"Casual": "casual", "Smart Casual": "casual", "Travel": "casual", "Sports": "sport", "Formal": "formal", "Party": "formal", "Ethnic": "ethnic"}


def load_rows():
    # Images are written once to small files: data-loader workers then get paths, not 270 MB of bytes each.
    cache = DATA / "fpi-images"; cache.mkdir(exist_ok=True)
    files = sorted(glob.glob(str(DATA / "fashion-product-images-small/data/*.parquet")))
    rows = []
    for f in files:
      df = pd.read_parquet(f)
      for r in df.itertuples():
          cat = category(r.subCategory, r.articleType)
          if cat is None:
              continue
          col = COLOR_MAP.get(r.baseColour)
          if col == "blue" and r.articleType in {"Jeans", "Jeggings"}:
              col = "denim"
          path = cache / f"{r.id}.jpg"
          if not path.exists():
              path.write_bytes(r.image["bytes"])
          rows.append(dict(img=str(path), cat=CATEGORIES.index(cat), col=COLORS.index(col) if col else -1,
                           sea=SEASONS.index(SEASON_MAP[r.season]) if r.season in SEASON_MAP else -1,
                           sty=STYLES.index(STYLE_MAP[r.usage]) if r.usage in STYLE_MAP else -1, art=r.articleType))
      del df
    return rows


POLY = {"tops": "top", "bottoms": "bottom", "all-body": "dress", "outerwear": "layer", "shoes": "shoes", "bags": "bag",
        "jewellery": "jewelry", "sunglasses": "accessory", "accessories": "accessory", "hats": "accessory", "scarves": "accessory"}


def polyvore_rows(per_cat):
    """Polyvore product photos (varied studios, cut-outs, flat lays): category label only, other heads ignored."""
    cache = DATA / "polyvore-images"; cache.mkdir(exist_ok=True)
    rows, count = [], {}
    for f in sorted(glob.glob(str(DATA / "polyvore/data/*.parquet"))):
        df = pd.read_parquet(f, columns=["item_id", "image", "category"])
        for r in df.itertuples():
            cat = POLY.get(r.category)
            if cat is None or count.get(cat, 0) >= per_cat:
                continue
            count[cat] = count.get(cat, 0) + 1
            path = cache / f"{r.item_id}.jpg"
            if not path.exists():
                Image.open(io.BytesIO(r.image["bytes"] if isinstance(r.image, dict) else r.image)).convert("RGB").save(path, quality=90)
            rows.append(dict(img=str(path), cat=CATEGORIES.index(cat), col=-1, sea=-1, sty=-1, art="", src="polyvore"))
        del df
        if all(count.get(c, 0) >= per_cat for c in set(POLY.values())):
            break
    return rows


class DS(Dataset):
    def __init__(self, rows, arts, train):
        self.rows, self.arts = rows, arts
        # Phone photos are not studio shots: crop, tilt, light and a grey/beige background now and then.
        self.tf = T.Compose([T.RandomResizedCrop(224, scale=(0.6, 1.0), ratio=(0.7, 1.3)), T.RandomHorizontalFlip(),
                             T.RandomRotation(8, fill=255), T.ColorJitter(0.25, 0.2, 0.08, 0.0)]) if train else T.Compose([T.Resize(240), T.CenterCrop(224)])
        self.norm = T.Compose([T.ToTensor(), T.Normalize([0.5] * 3, [0.5] * 3)])
        self.train = train

    def __len__(self):
        return len(self.rows)

    def __getitem__(self, i):
        r = self.rows[i]
        im = thumb(Image.open(r["img"]).convert("RGB"))
        if self.train and random.random() < 0.3:  # swap the white background for a plain tint
            a = np.asarray(im).astype(np.int16); bg = (a.min(axis=2) > 235)
            tint = np.array(random.choice([(232, 228, 220), (210, 210, 210), (240, 235, 225), (200, 205, 215)]))
            a[bg] = tint; im = Image.fromarray(a.astype(np.uint8))
        x = self.norm(self.tf(im))
        art = self.arts.index(r["art"]) if r["art"] in self.arts else -1
        return x, torch.tensor([r["cat"], r["col"], r["sea"], r["sty"], art])


class Net(nn.Module):
    def __init__(self, n_art):
        super().__init__()
        self.body = timm.create_model("tf_efficientnet_lite0", pretrained=True, num_classes=0,
                                      pretrained_cfg_overlay=dict(file=str(next((WEIGHTS / "timm-tf_efficientnet_lite0.in1k").glob("*.safetensors")))))
        d = self.body.num_features
        self.heads = nn.ModuleList([nn.Linear(d, n) for n in (len(CATEGORIES), len(COLORS), len(SEASONS), len(STYLES), n_art)])

    def forward(self, x):
        f = self.body(x)
        return [h(f) for h in self.heads]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--epochs", type=int, default=6)
    ap.add_argument("--batch", type=int, default=64)
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--polyvore", type=int, default=0, help="Polyvore photos per category to add (category head only)")
    ap.add_argument("--init", default="", help="start from these weights (e.g. the previous model.pt)")
    ap.add_argument("--version", default="0.1")
    a = ap.parse_args()
    random.seed(7); torch.manual_seed(7)
    rows = load_rows()
    import gc; gc.collect()
    random.shuffle(rows)
    if a.limit:
        rows = rows[: a.limit]
    arts = [k for k, v in pd.Series([r["art"] for r in rows]).value_counts().items() if v >= 60]
    if a.init:  # keep the fine-type list of the model we start from
        arts = json.loads((AGENTS / "a3-attributes/labels.json").read_text())["type"]
    n = len(rows); test, val, train = rows[: n // 10], rows[n // 10: n // 10 + n // 20], rows[n // 10 + n // 20:]
    ptest = []
    if a.polyvore:
        pv = polyvore_rows(a.polyvore); random.shuffle(pv); k = len(pv) // 10
        ptest, train = pv[:k], train + pv[k:]
        log(f"polyvore {len(pv)}: train {len(pv) - k} test {k}")
    log(f"rows {n}: train {len(train)} val {len(val)} test {len(test)}; fine types {len(arts)}")
    dev = device()
    net = Net(len(arts))
    if a.init:
        net.load_state_dict(torch.load(a.init, map_location="cpu"))
    net = net.to(dev)
    dl = DataLoader(DS(train, arts, True), batch_size=a.batch, shuffle=True, num_workers=2, persistent_workers=True)
    opt = torch.optim.AdamW(net.parameters(), lr=1e-3, weight_decay=0.02)
    steps = a.epochs * len(dl); sched = torch.optim.lr_scheduler.OneCycleLR(opt, 1e-3, total_steps=steps, pct_start=0.1)
    ce = nn.CrossEntropyLoss(ignore_index=-1, label_smoothing=0.05)
    W = [1.0, 1.0, 0.4, 0.4, 0.5]
    for ep in range(a.epochs):
        net.train(); t0 = time.time(); tot = 0
        for x, y in dl:
            x, y = x.to(dev), y.to(dev)
            out = net(x)
            loss = sum(w * ce(o, y[:, k]) for k, (o, w) in enumerate(zip(out, W)))
            opt.zero_grad(); loss.backward(); opt.step(); sched.step(); tot += loss.item()
        acc = evaluate(net, val, arts, dev)
        log(f"epoch {ep + 1}/{a.epochs} loss {tot / len(dl):.3f} val {acc} {time.time() - t0:.0f}s")
    res = evaluate(net, test, arts, dev)
    if ptest:
        res["polyvore_category"] = evaluate(net, ptest, arts, dev)["category"]
    log(f"test {res}")
    out = AGENTS / "a3-attributes"; out.mkdir(parents=True, exist_ok=True)
    net.eval().cpu()
    torch.save(net.state_dict(), out / "model.pt")
    labels = dict(category=CATEGORIES, color=COLORS, season=SEASONS, style=STYLES, type=arts)
    (out / "labels.json").write_text(json.dumps(labels, ensure_ascii=False))
    # CPU speed for one 224 px crop (the phone figure is measured on the device later).
    x = torch.randn(1, 3, 224, 224)
    with torch.no_grad():
        for _ in range(3): net(x)
        t0 = time.time(); [net(x) for _ in range(20)]; cpu_ms = (time.time() - t0) / 20 * 1000
    params = sum(p.numel() for p in net.parameters())
    write_card("a3-attributes", version=a.version, task="garment crop → category, colour, season, style, fine type",
               base="tf_efficientnet_lite0 (Apache-2.0 code, ImageNet weights)", data="Fashion Product Images small (44k, Myntra)" + (f" + Polyvore {a.polyvore}/category (category only)" if a.polyvore else ""),
               licence="research", runs_on=["phone T1+", "laptop"], params=params, size_mb=round(params * 4 / 1e6, 1),
               laptop_cpu_ms=round(cpu_ms, 1), test=res, test_size=len(test), polyvore_test_size=len(ptest),
               preprocess="pad to 3:4 on white, shrink to 60x80, resize 240, centre crop 224, normalise to [-1, 1]",
               thresholds=dict(category=0.6, color=0.5), epochs=a.epochs)
    log(f"saved {out}")


@torch.no_grad()
def evaluate(net, rows, arts, dev):
    net.eval()
    dl = DataLoader(DS(rows, arts, False), batch_size=128, num_workers=2)
    hit = np.zeros(5); cnt = np.zeros(5)
    for x, y in dl:
        out = net(x.to(dev)); y = y.to(dev)
        for k, o in enumerate(out):
            m = y[:, k] >= 0
            hit[k] += (o.argmax(1)[m] == y[m, k]).sum().item(); cnt[k] += m.sum().item()
    return {k: round(h / max(c, 1), 3) for k, h, c in zip(["category", "color", "season", "style", "type"], hit, cnt)}


if __name__ == "__main__":
    main()
