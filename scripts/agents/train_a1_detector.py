"""A1 garment detector: photo -> boxes of top / bottom / dress / layer / shoes / bag / accessory.

Model: MobileNetV4-conv-small (timm, Apache-2.0) + a small CenterNet-style head (stride 8): a heatmap per category, box
size and centre offset. Convolutions and a 3x3 max-pool only, so the whole network runs on the phone's XNNPACK delegate;
the phone only reads the peaks (no NMS needed). The plan named D-FINE-N, but its deformable sampling (grid_sample) is not
delegated by ExecuTorch's XNNPACK backend, so it would run slowly on phones.

Data: Fashionpedia (CC BY 4.0), 45,623 training and 1,158 validation photos; its 27 garment classes are mapped to Poosha's
categories and garment parts (sleeve, pocket, collar...) are ignored.

    agents-venv/bin/python -I scripts/agents/train_a1_detector.py --epochs 10
"""
import argparse, json, math, random, sys, time
from pathlib import Path

import numpy as np
import torch, torch.nn as nn, torch.nn.functional as F
import timm
from PIL import Image

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import DATA, WEIGHTS, AGENTS, device, log, write_card  # noqa: E402

FP = DATA / "fashionpedia"
CLASSES = ["top", "bottom", "dress", "layer", "shoes", "bag", "accessory"]
# Fashionpedia category id -> index in CLASSES (garment parts 27+ and legwear 20-22 are left out)
MAP = {0: 0, 1: 0, 2: 0, 6: 1, 7: 1, 8: 1, 10: 2, 11: 2, 3: 3, 4: 3, 5: 3, 9: 3, 12: 3, 23: 4, 24: 5,
       13: 6, 14: 6, 15: 6, 16: 6, 17: 6, 18: 6, 19: 6, 25: 6, 26: 6}
S, STRIDE = 320, 8
G = S // STRIDE
MEAN = np.array([0.485, 0.456, 0.406], np.float32) * 255
STD = np.array([0.229, 0.224, 0.225], np.float32) * 255


def letterbox(im: Image.Image, size=S):
    """Fit into size x size on white, keeping the aspect ratio. Returns the image, scale and padding (same on the phone)."""
    w, h = im.size
    r = size / max(w, h)
    nw, nh = max(1, round(w * r)), max(1, round(h * r))
    out = Image.new("RGB", (size, size), (255, 255, 255))
    px, py = (size - nw) // 2, (size - nh) // 2
    out.paste(im.resize((nw, nh), Image.BILINEAR), (px, py))
    return out, r, px, py


def to_tensor(im: Image.Image):
    a = (np.asarray(im, np.float32) - MEAN) / STD
    return torch.from_numpy(a.transpose(2, 0, 1).copy())


def find_dir(name):
    for d in [FP / "images" / name, FP / "images" / f"{name}2020", FP / name]:
        if d.exists():
            return d
    raise SystemExit(f"Fashionpedia images not found for {name}; unzip train2020.zip / val_test2020.zip into {FP / 'images'}")


def load_split(ann_file, img_dir):
    d = json.loads(Path(ann_file).read_text())
    boxes = {}
    for a in d["annotations"]:
        c = MAP.get(a["category_id"])
        if c is None or a.get("iscrowd"):
            continue
        x, y, w, h = a["bbox"]
        if w < 4 or h < 4:
            continue
        boxes.setdefault(a["image_id"], []).append((x, y, x + w, y + h, c))
    imgs = [(i["id"], img_dir / i["file_name"], i["width"], i["height"]) for i in d["images"] if (img_dir / i["file_name"]).exists()]
    return imgs, boxes


class DS(torch.utils.data.Dataset):
    def __init__(self, imgs, boxes, train):
        self.imgs, self.boxes, self.train = imgs, boxes, train

    def __len__(self):
        return len(self.imgs)

    def __getitem__(self, i):
        iid, path, W, H = self.imgs[i]
        im = Image.open(path)
        im.draft("RGB", (S * 2, S * 2))  # fast JPEG decode at reduced size
        im = im.convert("RGB")
        sx, sy = im.width / W, im.height / H
        bx = np.array([(x0 * sx, y0 * sy, x1 * sx, y1 * sy, c) for x0, y0, x1, y1, c in self.boxes.get(iid, [])], np.float32).reshape(-1, 5)
        if self.train:
            if random.random() < 0.5:  # flip
                im = im.transpose(Image.FLIP_LEFT_RIGHT)
                bx[:, [0, 2]] = im.width - bx[:, [2, 0]]
            if random.random() < 0.5:  # random crop keeping >= 70% of each side
                cw, ch = im.width * random.uniform(0.7, 1), im.height * random.uniform(0.7, 1)
                ox, oy = random.uniform(0, im.width - cw), random.uniform(0, im.height - ch)
                im = im.crop((round(ox), round(oy), round(ox + cw), round(oy + ch)))
                bx[:, [0, 2]] = (bx[:, [0, 2]] - round(ox)).clip(0, im.width)
                bx[:, [1, 3]] = (bx[:, [1, 3]] - round(oy)).clip(0, im.height)
                bx = bx[((bx[:, 2] - bx[:, 0]) > 4) & ((bx[:, 3] - bx[:, 1]) > 4)]
        return encode(im, bx, iid)


def encode(im, bx, iid):
    """Photo + boxes (photo pixels) -> network input and CenterNet targets (shared by Fashionpedia and flat-lays)."""
    lb, r, px, py = letterbox(im)
    bx[:, :4] *= r
    bx[:, [0, 2]] += px
    bx[:, [1, 3]] += py
    heat = np.zeros((len(CLASSES), G, G), np.float32)
    size = np.zeros((2, G, G), np.float32)
    off = np.zeros((2, G, G), np.float32)
    mask = np.zeros((G, G), np.float32)
    ys, xs = np.mgrid[0:G, 0:G].astype(np.float32)
    # bigger boxes first, so a small box on top of a big one keeps its centre
    for x0, y0, x1, y1, c in sorted(bx.tolist(), key=lambda b: -(b[2] - b[0]) * (b[3] - b[1])):
        w, h = (x1 - x0) / STRIDE, (y1 - y0) / STRIDE
        cx, cy = (x0 + x1) / 2 / STRIDE, (y0 + y1) / 2 / STRIDE
        ix, iy = min(G - 1, int(cx)), min(G - 1, int(cy))
        sxg, syg = max(0.54 * w / 6, 0.5), max(0.54 * h / 6, 0.5)  # TTFNet-style elliptical gaussian
        g = np.exp(-((xs - ix) ** 2 / (2 * sxg ** 2) + (ys - iy) ** 2 / (2 * syg ** 2)))
        heat[int(c)] = np.maximum(heat[int(c)], g)
        size[:, iy, ix] = (math.log(max(w, 0.25)), math.log(max(h, 0.25)))
        off[:, iy, ix] = (cx - ix, cy - iy)
        mask[iy, ix] = 1
    return to_tensor(lb), torch.from_numpy(heat), torch.from_numpy(size), torch.from_numpy(off), torch.from_numpy(mask), \
        torch.tensor([iid, r, px, py], dtype=torch.float64)


class FlatDS(torch.utils.data.Dataset):
    """Synthetic flat-lays (flatlay.py). fixed=True gives the same photos every time (validation), ids from id0."""
    def __init__(self, n, fixed=False, id0=10_000_000):
        import flatlay
        self.index, self.n, self.fixed, self.id0 = flatlay.load_cuts(), n, fixed, id0

    def __len__(self):
        return self.n

    def __getitem__(self, i):
        import flatlay  # imported here: data-loader workers cannot be handed a module
        rng = random.Random(self.id0 + i) if self.fixed else random.Random()
        im, bx = flatlay.compose(self.index, rng)
        if not self.fixed and random.random() < 0.5:
            im = im.transpose(Image.FLIP_LEFT_RIGHT)
            bx[:, [0, 2]] = im.width - bx[:, [2, 0]]
        return encode(im, bx, self.id0 + i)


def flat_val(n=600):
    """A fixed set of synthetic flat-lays and its ground truth in Fashionpedia ids (so evaluate()'s MAP applies)."""
    rep_id = {0: 0, 1: 6, 2: 10, 3: 3, 4: 23, 5: 24, 6: 13}
    ds = FlatDS(n, fixed=True)
    ann_file = DATA / "flatlay-val.json"
    if not ann_file.exists():
        import flatlay
        imgs, anns = [], []
        for i in range(n):
            im, bx = flatlay.compose(ds.index, random.Random(ds.id0 + i))
            imgs.append({"id": ds.id0 + i, "width": im.width, "height": im.height, "file_name": ""})
            for x0, y0, x1, y1, c in bx.tolist():
                anns.append({"id": len(anns) + 1, "image_id": ds.id0 + i, "category_id": rep_id[int(c)], "bbox": [x0, y0, x1 - x0, y1 - y0],
                             "area": (x1 - x0) * (y1 - y0), "iscrowd": 0})
        ann_file.write_text(json.dumps({"images": imgs, "annotations": anns}))
    return ds, ann_file


def probe(model, path, dev):
    """Boxes on one local test photo, for the log only (the photo is not saved or sent anywhere)."""
    im = Image.open(path).convert("RGB")
    lb, r, px, py = letterbox(im)
    with torch.no_grad():
        res = decode(*[t.cpu() for t in PhoneDetector(model).eval()(to_tensor(lb).unsqueeze(0).to(dev))], k=20, thresh=0.25)[0]
    return [(CLASSES[c], round(s, 2), [round((x0 - px) / r / im.width, 2), round((y0 - py) / r / im.height, 2),
                                         round((x1 - px) / r / im.width, 2), round((y1 - py) / r / im.height, 2)]) for x0, y0, x1, y1, s, c in res]


class Detector(nn.Module):
    def __init__(self, pretrained=True):
        super().__init__()
        kw = dict(pretrained_cfg_overlay=dict(file=str(WEIGHTS / "timm-mobilenetv4_conv_small.e2400_r224_in1k" / "model.safetensors"))) if pretrained else {}
        self.body = timm.create_model("mobilenetv4_conv_small", pretrained=pretrained, features_only=True, out_indices=(2, 3, 4), **kw)
        ch = self.body.feature_info.channels()
        self.lat = nn.ModuleList(nn.Conv2d(c, 96, 1) for c in ch)
        self.fuse = nn.Sequential(nn.Conv2d(96, 96, 3, padding=1, bias=False), nn.BatchNorm2d(96), nn.ReLU(inplace=True))
        head = lambda n: nn.Sequential(nn.Conv2d(96, 96, 3, padding=1), nn.ReLU(inplace=True), nn.Conv2d(96, n, 1))
        self.heat, self.size, self.off = head(len(CLASSES)), head(2), head(2)
        nn.init.constant_(self.heat[-1].bias, -2.19)

    def forward(self, x):
        f8, f16, f32 = self.body(x)
        p = self.lat[2](f32)
        p = self.lat[1](f16) + F.interpolate(p, scale_factor=2.0, mode="nearest")
        p = self.lat[0](f8) + F.interpolate(p, scale_factor=2.0, mode="nearest")
        p = self.fuse(p)
        return self.heat(p), self.size(p), self.off(p)


class PhoneDetector(nn.Module):
    """What the phone runs: sigmoid heatmap with non-peaks zeroed, box size in pixels of the 320 input, and offset."""
    def __init__(self, m):
        super().__init__()
        self.m = m

    def forward(self, x):
        h, s, o = self.m(x)
        h = torch.sigmoid(h)
        peaks = h * (F.max_pool2d(h, 3, 1, 1) == h).float()
        return peaks, torch.exp(s) * STRIDE, o


def focal(pred, gt):
    p = torch.sigmoid(pred).clamp(1e-4, 1 - 1e-4)
    pos = gt.eq(1).float()
    neg = 1 - pos
    pl = torch.log(p) * (1 - p) ** 2 * pos
    nl = torch.log(1 - p) * p ** 2 * (1 - gt) ** 4 * neg
    n = pos.sum().clamp(min=1)
    return -(pl.sum() + nl.sum()) / n


def decode(peaks, size, off, k=100, thresh=0.05):
    """Batch of PhoneDetector outputs -> list of (x0, y0, x1, y1, score, class) in 320-input pixels."""
    B, C, _, _ = peaks.shape
    sc, idx = peaks.view(B, -1).topk(k)
    out = []
    for b in range(B):
        res = []
        for s, i in zip(sc[b].tolist(), idx[b].tolist()):
            if s < thresh:
                break
            c, r = divmod(i, G * G)
            y, x = divmod(r, G)
            cx, cy = (x + off[b, 0, y, x].item()) * STRIDE, (y + off[b, 1, y, x].item()) * STRIDE
            w, h = size[b, 0, y, x].item(), size[b, 1, y, x].item()
            res.append((cx - w / 2, cy - h / 2, cx + w / 2, cy + h / 2, s, c))
        out.append(res)
    return out


def evaluate(model, loader, ann_file, dev, limit=None):
    from pycocotools.coco import COCO
    from pycocotools.cocoeval import COCOeval
    import contextlib, io
    phone = PhoneDetector(model).eval()
    dets, ids = [], []
    with torch.no_grad():
        for n, (x, *_, meta) in enumerate(loader):
            if limit and n >= limit:
                break
            res = decode(*[t.cpu() for t in phone(x.to(dev))])
            for (iid, r, px, py), boxes in zip(meta.tolist(), res):
                ids.append(int(iid))
                for x0, y0, x1, y1, s, c in boxes:
                    X0, Y0, X1, Y1 = (x0 - px) / r, (y0 - py) / r, (x1 - px) / r, (y1 - py) / r
                    dets.append({"image_id": int(iid), "category_id": c, "bbox": [X0, Y0, X1 - X0, Y1 - Y0], "score": s})
    # ground truth with Poosha's categories
    d = json.loads(Path(ann_file).read_text())
    gt = {"images": [i for i in d["images"] if i["id"] in set(ids)], "categories": [{"id": i, "name": c} for i, c in enumerate(CLASSES)],
          "annotations": [{**a, "category_id": MAP[a["category_id"]], "iscrowd": 0} for a in d["annotations"]
                          if a["category_id"] in MAP and a["image_id"] in set(ids) and a["bbox"][2] >= 4 and a["bbox"][3] >= 4]}
    with contextlib.redirect_stdout(io.StringIO()):
        cg = COCO(); cg.dataset = gt; cg.createIndex()
        cd = cg.loadRes(dets) if dets else None
        if cd is None:
            return {"map": 0, "ap50": 0, "per_class_ap50": {}}
        e = COCOeval(cg, cd, "bbox"); e.evaluate(); e.accumulate(); e.summarize()
    prec = e.eval["precision"]  # [T, R, K, A, M]
    per = {}
    for k, c in enumerate(CLASSES):
        p = prec[0, :, k, 0, -1]
        per[c] = round(float(p[p > -1].mean()) if (p > -1).any() else 0.0, 3)
    return {"map": round(float(e.stats[0]), 3), "ap50": round(float(e.stats[1]), 3), "per_class_ap50": per}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--epochs", type=int, default=10)
    ap.add_argument("--batch", type=int, default=32)
    ap.add_argument("--lr", type=float, default=2e-3)
    ap.add_argument("--limit", type=int, default=0, help="use only N training photos (smoke test)")
    ap.add_argument("--version", default="0.1")
    ap.add_argument("--init", default="", help="start from these weights (fine-tune)")
    ap.add_argument("--flatlay", type=int, default=0, help="add N synthetic flat-lays per epoch and score them too")
    ap.add_argument("--fp-per-epoch", type=int, default=0, help="sample N Fashionpedia photos per epoch (0 = all)")
    ap.add_argument("--probe", default="", help="a local photo whose boxes are logged after each epoch")
    a = ap.parse_args()
    dev = device()
    tr_imgs, tr_boxes = load_split(FP / "instances_attributes_train2020.json", find_dir("train"))
    va_imgs, va_boxes = load_split(FP / "instances_attributes_val2020.json", find_dir("test"))
    if a.limit:
        random.seed(0); random.shuffle(tr_imgs); tr_imgs = tr_imgs[: a.limit]
    log(f"train {len(tr_imgs)} photos, val {len(va_imgs)} photos, device {dev}")
    train_ds = DS(tr_imgs, tr_boxes, True)
    if a.flatlay or a.fp_per_epoch:
        n_fp = a.fp_per_epoch or len(tr_imgs)
        both = torch.utils.data.ConcatDataset([train_ds, FlatDS(max(1, a.flatlay))])
        w = torch.cat([torch.full((len(tr_imgs),), n_fp / len(tr_imgs)), torch.full((max(1, a.flatlay),), 1.0 if a.flatlay else 0.0)])
        sampler = torch.utils.data.WeightedRandomSampler(w, num_samples=n_fp + a.flatlay, replacement=True)
        tl = torch.utils.data.DataLoader(both, batch_size=a.batch, sampler=sampler, num_workers=8, drop_last=True, persistent_workers=True)
        log(f"per epoch: {n_fp} Fashionpedia + {a.flatlay} synthetic flat-lays")
    else:
        tl = torch.utils.data.DataLoader(train_ds, batch_size=a.batch, shuffle=True, num_workers=8, drop_last=True, persistent_workers=True)
    fv = flat_val() if a.flatlay else None
    fl = torch.utils.data.DataLoader(fv[0], batch_size=32, num_workers=6) if fv else None
    vl = torch.utils.data.DataLoader(DS(va_imgs, va_boxes, False), batch_size=32, num_workers=6)
    model = Detector(pretrained=not a.init)
    if a.init:
        model.load_state_dict(torch.load(a.init, map_location="cpu"))
        log(f"fine-tuning from {a.init}")
    model = model.to(dev)
    opt = torch.optim.AdamW(model.parameters(), lr=a.lr, weight_decay=1e-4)
    steps = a.epochs * len(tl)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=a.lr, total_steps=steps, pct_start=max(0.05, 3 / steps))
    out = AGENTS / "a1-detector"; out.mkdir(parents=True, exist_ok=True)
    best, step, t0 = -1.0, 0, time.time()
    for ep in range(a.epochs):
        model.train()
        for x, heat, size, off, mask, _ in tl:
            x, heat, size, off, mask = x.to(dev), heat.to(dev), size.to(dev), off.to(dev), mask.to(dev)
            ph, ps, po = model(x)
            m = mask.unsqueeze(1)
            n = mask.sum().clamp(min=1)
            loss_h = focal(ph, heat)
            loss_s = (F.l1_loss(ps, size, reduction="none") * m).sum() / n
            loss_o = (F.l1_loss(po, off, reduction="none") * m).sum() / n
            loss = loss_h + 1.0 * loss_s + 1.0 * loss_o
            opt.zero_grad(set_to_none=True); loss.backward()
            nn.utils.clip_grad_norm_(model.parameters(), 10)
            opt.step(); sched.step(); step += 1
            if step % 100 == 0:
                rate = step * a.batch / (time.time() - t0)
                log(f"ep {ep + 1} step {step}/{steps} loss {loss.item():.3f} (heat {loss_h.item():.3f} size {loss_s.item():.3f} "
                    f"off {loss_o.item():.3f}) {rate:.0f} img/s, ~{(steps - step) * a.batch / rate / 60:.0f} min left")
        model.eval()
        r = evaluate(model, vl, FP / "instances_attributes_val2020.json", dev)
        log(f"epoch {ep + 1}: val mAP {r['map']} AP50 {r['ap50']} per class {r['per_class_ap50']}")
        score = r["ap50"]
        if fl:
            f = evaluate(model, fl, fv[1], dev)
            log(f"epoch {ep + 1}: flat-lay val mAP {f['map']} AP50 {f['ap50']} per class {f['per_class_ap50']}")
            score = (r["ap50"] + f["ap50"]) / 2  # both photo kinds count
            r = {**r, "flat_ap50": f["ap50"], "flat_map": f["map"]}
        if a.probe:
            log(f"epoch {ep + 1}: probe {probe(model, a.probe, dev)}")
        if score > best:
            best = score
            torch.save(model.state_dict(), out / "model.pt")
            write_card("a1-detector", version=a.version, base="mobilenetv4_conv_small (timm, Apache-2.0) + CenterNet-style head",
                       licence="Fashionpedia CC BY 4.0 (reported); backbone Apache-2.0", classes=CLASSES, input=f"{S}x{S} letterbox on white",
                       test={"val_photos": len(va_imgs), "map": r["map"], "ap50": r["ap50"], **{f"ap50_{k}": v for k, v in r["per_class_ap50"].items()},
                             **({"flatlay_val_photos": len(fv[0]), "flatlay_ap50": r["flat_ap50"], "flatlay_map": r["flat_map"]} if fv else {})},
                       epochs=ep + 1, train_photos=len(tr_imgs),
                       note=("Fine-tuned with synthetic flat-lays (Polyvore cut-outs on plain backgrounds; licence unclear, prototype only)."
                             if a.flatlay else "Fashionpedia is mostly people wearing clothes (street, runway); flat-lays and hanger photos are less familiar."))
    log(f"done, best score {best}")


if __name__ == "__main__":
    main()
