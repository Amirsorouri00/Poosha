"""B3 outfit compatibility: a set of 2–8 pieces → how well they go together (0–1).

Phone agent (T1+): a 2-layer transformer (~0.5M parameters) over per-piece tokens. A piece token is
  A3's image features (1280-d, from the same EfficientNet that already runs on the phone) projected to 128-d
  + a Poosha category embedding + a Poosha colour embedding.
Pieces without a photo use category + colour only (image part masked), so the closet's text-only items still count.

Data: Polyvore Outfits, disjoint split (real outfits vs. random swaps; licence unclear → "research").
Step 1 caches A3 features and A3's colour guess for every Polyvore item (~250k images, once).

Run:  ~/PooshaModels/agents-venv/bin/python -I scripts/agents/train_b3_compat.py
"""
import glob, io, json, random, sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np
import pandas as pd
import torch
import torch.nn as nn
from PIL import Image
from torchvision import transforms as T

from common import AGENTS, CATEGORIES, COLORS, DATA, device, log, write_card

POLY_CAT = {"tops": "top", "bottoms": "bottom", "all-body": "dress", "outerwear": "layer", "shoes": "shoes", "bags": "bag",
            "jewellery": "jewelry", "sunglasses": "accessory", "accessories": "accessory", "hats": "accessory", "scarves": "accessory"}
CACHE = DATA / "polyvore-a3.npz"


def a3():
    from train_a3_attributes import Net
    labels = json.loads((AGENTS / "a3-attributes/labels.json").read_text())
    net = Net(len(labels["type"]))
    net.load_state_dict(torch.load(AGENTS / "a3-attributes/model.pt", map_location="cpu"))
    return net.eval(), labels


@torch.no_grad()
def cache_features():
    if CACHE.exists():
        z = np.load(CACHE, allow_pickle=True)
        return dict(zip(z["ids"], range(len(z["ids"])))), z["feat"], z["cat"], z["col"]
    dev = device(); net, labels = a3(); net.to(dev)
    from common import thumb
    tf = T.Compose([T.Lambda(thumb), T.Resize(240), T.CenterCrop(224), T.ToTensor(), T.Normalize([0.5] * 3, [0.5] * 3)])
    need = needed_items()
    log(f"items in outfits: {len(need)}")
    ids, feats, cats, cols = [], [], [], []
    for f in sorted(glob.glob(str(DATA / "polyvore/data/*.parquet"))):
        df = pd.read_parquet(f, columns=["item_id", "image", "category"])
        df = df[df.item_id.isin(need)]
        for i in range(0, len(df), 128):
            part = df.iloc[i:i + 128]
            x = torch.stack([tf(Image.open(io.BytesIO(r["bytes"] if isinstance(r, dict) else r)).convert("RGB")) for r in part.image]).to(dev)
            fe = net.body(x)
            col = net.heads[1](fe).argmax(1)
            ids += part.item_id.tolist(); feats.append(fe.half().cpu().numpy()); cols += col.cpu().tolist()
            cats += [CATEGORIES.index(POLY_CAT.get(c, "accessory")) for c in part.category]
        log(f"features {len(ids)}")
        del df
    feat = np.concatenate(feats)
    np.savez(CACHE, ids=np.array(ids), feat=feat, cat=np.array(cats, dtype=np.int16), col=np.array(cols, dtype=np.int16))
    return dict(zip(ids, range(len(ids)))), feat, np.array(cats), np.array(cols)


def needed_items():
    base = DATA / "polyvore-outfits"
    need = set()
    for split in ("train", "valid", "test"):
        for o in json.load(open(base / f"disjoint_default/{split}.json")):
            need.update(it["item_id"] for it in o["items"])
    return need


def outfits(split, index):
    base = DATA / "polyvore-outfits"
    sets = {s["set_id"]: {it["index"]: it["item_id"] for it in s["items"]} for s in json.load(open(base / f"disjoint_default/{split}.json"))}
    out = []
    for ex in json.load(open(base / f"disjoint_compatibility/{split}.json")):
        ids = []
        for it in ex["items"]:
            if "_" not in it:  # some negatives have empty slots
                continue
            sid, k = it.rsplit("_", 1)
            iid = sets.get(sid, {}).get(int(k))
            if iid in index:
                ids.append(index[iid])
        if 2 <= len(ids) <= 8:
            out.append((ids, int(ex["label"])))
    return out


class Compat(nn.Module):
    def __init__(self, d=128):
        super().__init__()
        self.img = nn.Linear(1280, d)
        self.cat = nn.Embedding(len(CATEGORIES), d)
        self.col = nn.Embedding(len(COLORS), d)
        self.cls = nn.Parameter(torch.zeros(1, 1, d))
        layer = nn.TransformerEncoderLayer(d, 4, 256, 0.1, batch_first=True)
        self.tf = nn.TransformerEncoder(layer, 2, enable_nested_tensor=False)
        self.out = nn.Linear(d, 1)

    def forward(self, feat, has_img, cat, col, mask):
        tok = self.img(feat) * has_img.unsqueeze(-1) + self.cat(cat) + self.col(col)
        tok = torch.cat([self.cls.expand(len(tok), -1, -1), tok], 1)
        m = torch.cat([torch.ones(len(mask), 1, dtype=torch.bool, device=mask.device), mask], 1)
        h = self.tf(tok, src_key_padding_mask=~m)
        return self.out(h[:, 0]).squeeze(-1)


def batch(rows, F, C, L, dev, drop_img=0.0):
    n = max(len(r[0]) for r in rows)
    feat = torch.zeros(len(rows), n, 1280); has = torch.zeros(len(rows), n); cat = torch.zeros(len(rows), n, dtype=torch.long)
    col = torch.zeros(len(rows), n, dtype=torch.long); mask = torch.zeros(len(rows), n, dtype=torch.bool); y = torch.zeros(len(rows))
    for b, (ids, lab) in enumerate(rows):
        for j, i in enumerate(ids):
            feat[b, j] = torch.from_numpy(F[i].astype(np.float32)); has[b, j] = 0.0 if random.random() < drop_img else 1.0
            cat[b, j] = int(C[i]); col[b, j] = int(L[i]); mask[b, j] = True
        y[b] = lab
    return [t.to(dev) for t in (feat, has, cat, col, mask, y)]


@torch.no_grad()
def auc(net, data, F, C, L, dev, text_only=False):
    net.eval(); s, y = [], []
    for i in range(0, len(data), 256):
        f, h, c, l, m, yy = batch(data[i:i + 256], F, C, L, dev)
        if text_only:
            h = torch.zeros_like(h)
        s += net(f, h, c, l, m).sigmoid().cpu().tolist(); y += yy.cpu().tolist()
    s, y = np.array(s), np.array(y)
    pos, neg = s[y == 1], s[y == 0]
    return round(float((pos[:, None] > neg[None, :]).mean()), 3)


def main():
    random.seed(7); torch.manual_seed(7)
    index, F, C, L = cache_features()
    tr, va, te = outfits("train", index), outfits("valid", index), outfits("test", index)
    log(f"outfits train {len(tr)} valid {len(va)} test {len(te)}")
    dev = device(); net = Compat().to(dev)
    opt = torch.optim.AdamW(net.parameters(), lr=3e-4, weight_decay=0.01); bce = nn.BCEWithLogitsLoss()
    for ep in range(12):
        net.train(); random.shuffle(tr); t0 = time.time(); tot = 0
        for i in range(0, len(tr), 128):
            f, h, c, l, m, y = batch(tr[i:i + 128], F, C, L, dev, drop_img=0.25)
            loss = bce(net(f, h, c, l, m), y); opt.zero_grad(); loss.backward(); opt.step(); tot += loss.item()
        log(f"epoch {ep + 1}/12 loss {tot / (len(tr) / 128):.3f} valid AUC {auc(net, va, F, C, L, dev)} {time.time() - t0:.0f}s")
    res = dict(auc=auc(net, te, F, C, L, dev), auc_text_only=auc(net, te, F, C, L, dev, text_only=True))
    log(f"test {res}")
    out = AGENTS / "b3-compat"; out.mkdir(parents=True, exist_ok=True)
    torch.save(net.cpu().state_dict(), out / "model.pt")
    params = sum(p.numel() for p in net.parameters())
    write_card("b3-compat", version="0.1", task="2–8 pieces (A3 features + category + colour) → compatibility 0–1",
               base="2-layer transformer from scratch", data="Polyvore Outfits, disjoint compatibility split", licence="research",
               runs_on=["phone T1+", "laptop"], params=params, size_mb=round(params * 4 / 1e6, 2), test=res, test_size=len(te),
               note="AUC: chance is 0.5. text_only = pieces without photos (category + colour only).")
    log(f"saved {out}")


if __name__ == "__main__":
    main()
