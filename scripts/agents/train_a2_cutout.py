"""A2 garment cut-out: a crop around one piece (from A1's box) -> a mask of THAT piece only.

Apple's subject lift and the rules cut-out return every subject in a crop, so a jacket's crop keeps the dress it touches.
A2 learns "the piece this box is about" from two sources with exact masks:
  - synthetic flat-lays (flatlay.py): every pixel's owner is known, matching sets included;
  - Fashionpedia (people wearing clothes): the polygon of one garment.
Crops are jittered like A1's boxes (loose, tight, shifted). Model: MobileNetV4-small + a small FPN decoder, 256 x 256 in,
mask logits at 1/4 out (the phone upsamples). Usage:
  python train_a2_cutout.py smoke
  python train_a2_cutout.py train --epochs 6 --probe /path/photo.jpg   (probe boxes: A1 on the laptop)
"""
import argparse, json, random, sys, time
from pathlib import Path

import numpy as np
import timm
import torch
import torch.nn as nn
import torch.nn.functional as F
from PIL import Image, ImageDraw

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import AGENTS, WEIGHTS, device, log, write_card  # noqa: E402
from train_a1_detector import FP, MAP, MEAN, STD, find_dir  # noqa: E402

S = 256  # input size (the crop is stretched to a square, the mask stretched back: same on the phone)


def jitter_box(x0, y0, x1, y1, W, H, rng):
    """A1-like box around a piece: up to 15% loose, up to 8% tight, shifted a little."""
    w, h = x1 - x0, y1 - y0
    g = lambda: rng.uniform(-0.08, 0.15)
    x0, x1 = x0 - g() * w, x1 + g() * w
    y0, y1 = y0 - g() * h, y1 + g() * h
    dx, dy = rng.uniform(-0.06, 0.06) * w, rng.uniform(-0.06, 0.06) * h
    x0, x1, y0, y1 = x0 + dx, x1 + dx, y0 + dy, y1 + dy
    x0, y0 = max(0, int(x0)), max(0, int(y0))
    x1, y1 = min(W, int(np.ceil(x1))), min(H, int(np.ceil(y1)))
    return x0, y0, max(x0 + 8, x1), max(y0 + 8, y1)


def encode(crop: Image.Image, mask: np.ndarray):
    x = (np.asarray(crop.convert("RGB").resize((S, S), Image.BILINEAR), np.float32) - MEAN) / STD
    m = np.asarray(Image.fromarray((mask * 255).astype(np.uint8)).resize((S // 4, S // 4), Image.BILINEAR), np.float32) / 255
    return torch.from_numpy(x.transpose(2, 0, 1).copy()), torch.from_numpy(m[None].copy())


class Flat(torch.utils.data.Dataset):
    """Crops of synthetic flat-lays. fixed: sample i is always the same (validation)."""
    def __init__(self, n, fixed=False, seed0=0):
        import flatlay
        self.n, self.fixed, self.seed0 = n, fixed, seed0
        self.cuts = flatlay.load_cuts()

    def __len__(self):
        return self.n

    def __getitem__(self, i):
        import flatlay
        rng = random.Random(self.seed0 + i) if self.fixed else random.Random()
        while True:
            im, boxes, owner, ids = flatlay.compose(self.cuts, rng, masks=True)
            if len(ids):
                break
        k = rng.randrange(len(ids))
        x0, y0, x1, y1, _ = boxes[k]
        W, H = im.size
        b = jitter_box(x0, y0, x1, y1, W, H, rng)
        crop = im.crop(b)
        mask = (owner[b[1]:b[3], b[0]:b[2]] == ids[k]).astype(np.float32)
        if not self.fixed and rng.random() < 0.5:
            crop, mask = crop.transpose(Image.FLIP_LEFT_RIGHT), mask[:, ::-1]
        return encode(crop, mask)


def load_fp(ann_file, img_dir, limit=None):
    """(path, w, h, [(bbox, segmentation)]) for Fashionpedia images with whole garments of 2%+ of the photo."""
    d = json.loads(Path(ann_file).read_text())
    anns = {}
    for a in d["annotations"]:
        if a["category_id"] not in MAP or a.get("iscrowd") or not isinstance(a.get("segmentation"), list):
            continue
        anns.setdefault(a["image_id"], []).append((a["bbox"], a["segmentation"]))
    out = []
    for i in d["images"]:
        p = img_dir / i["file_name"]
        keep = [x for x in anns.get(i["id"], []) if x[0][2] * x[0][3] >= 0.02 * i["width"] * i["height"]]
        if keep and p.exists():
            out.append((str(p), i["width"], i["height"], keep))
    random.Random(0).shuffle(out)
    return out[:limit] if limit else out


class FPCrops(torch.utils.data.Dataset):
    def __init__(self, items, n, fixed=False):
        self.items, self.n, self.fixed = items, n, fixed

    def __len__(self):
        return self.n

    def __getitem__(self, i):
        rng = random.Random(i) if self.fixed else random.Random()
        path, W, H, anns = self.items[(i if self.fixed else rng.randrange(len(self.items))) % len(self.items)]
        (bx, by, bw, bh), seg = anns[rng.randrange(len(anns))]
        im = Image.open(path).convert("RGB")
        if im.size != (W, H):
            W, H = im.size
        mk = Image.new("L", (W, H), 0)
        dr = ImageDraw.Draw(mk)
        for poly in seg:
            if len(poly) >= 6:
                dr.polygon([(poly[j], poly[j + 1]) for j in range(0, len(poly), 2)], fill=1)
        b = jitter_box(bx, by, bx + bw, by + bh, W, H, rng)
        crop, mask = im.crop(b), np.asarray(mk.crop(b), np.float32)
        if not self.fixed and rng.random() < 0.5:
            crop, mask = crop.transpose(Image.FLIP_LEFT_RIGHT), mask[:, ::-1]
        return encode(crop, mask)


class Cutter(nn.Module):
    def __init__(self, pretrained=True):
        super().__init__()
        kw = dict(pretrained_cfg_overlay=dict(file=str(WEIGHTS / "timm-mobilenetv4_conv_small.e2400_r224_in1k" / "model.safetensors"))) if pretrained else {}
        self.body = timm.create_model("mobilenetv4_conv_small", pretrained=pretrained, features_only=True, out_indices=(1, 2, 3, 4), **kw)
        ch = self.body.feature_info.channels()
        self.lat = nn.ModuleList(nn.Conv2d(c, 64, 1) for c in ch)
        self.head = nn.Sequential(nn.Conv2d(64, 64, 3, padding=1, bias=False), nn.BatchNorm2d(64), nn.ReLU(inplace=True),
                                  nn.Conv2d(64, 32, 3, padding=1), nn.ReLU(inplace=True), nn.Conv2d(32, 1, 1))

    def forward(self, x):  # logits at 1/4 of the input
        f4, f8, f16, f32 = self.body(x)
        p = self.lat[3](f32)
        p = self.lat[2](f16) + F.interpolate(p, scale_factor=2.0, mode="nearest")
        p = self.lat[1](f8) + F.interpolate(p, scale_factor=2.0, mode="nearest")
        p = self.lat[0](f4) + F.interpolate(p, scale_factor=2.0, mode="nearest")
        return self.head(p)


class PhoneCutter(nn.Module):
    """What the phone runs: mask probabilities at 64 x 64."""
    def __init__(self, m):
        super().__init__()
        self.m = m

    def forward(self, x):
        return torch.sigmoid(self.m(x))


def loss_fn(logits, target):
    p = torch.sigmoid(logits)
    inter = (p * target).sum((1, 2, 3))
    dice = 1 - (2 * inter + 1) / (p.sum((1, 2, 3)) + target.sum((1, 2, 3)) + 1)
    return F.binary_cross_entropy_with_logits(logits, target) + dice.mean()


@torch.no_grad()
def evaluate(model, ds, dev, bs=32, baseline=False):
    """Mean mask IoU. baseline: the IoU of keeping the whole box (what a crop without a cut-out gives)."""
    if model is not None:
        model.eval()
    ious = []
    for x, m in torch.utils.data.DataLoader(ds, batch_size=bs, num_workers=4):
        t = (m > 0.5).float()
        p = torch.ones_like(t) if baseline else (torch.sigmoid(model(x.to(dev))) > 0.5).float().cpu()
        inter, union = (p * t).sum((1, 2, 3)), ((p + t) > 0).float().sum((1, 2, 3))
        ious += (inter / union.clamp(min=1)).tolist()
    if model is not None:
        model.train()
    return round(float(np.mean(ious)), 4)


@torch.no_grad()
def probe(model, path, dev, out):
    """Cut out each piece A1 (laptop) finds in a local photo; writes a contact sheet on pink. Nothing is uploaded."""
    import base64, io, urllib.request
    im = Image.open(path).convert("RGB")
    W, H = im.size
    b = io.BytesIO(); im.save(b, "JPEG", quality=92)
    body = json.dumps({"input": {"image": "data:image/jpeg;base64," + base64.b64encode(b.getvalue()).decode(), "thresh": 0.28}}).encode()
    try:
        boxes = json.load(urllib.request.urlopen(urllib.request.Request("http://127.0.0.1:8110/agents/a1-detector", body, {"content-type": "application/json"}), timeout=30))["output"]["boxes"]
    except Exception as e:  # noqa: BLE001
        log(f"probe: A1 not reachable ({e})"); return
    keep = []
    for bx in sorted(boxes, key=lambda z: -z["p"]):
        r = (bx["x"] * W, bx["y"] * H, (bx["x"] + bx["w"]) * W, (bx["y"] + bx["h"]) * H)
        if all(max(0, min(r[2], k[2]) - max(r[0], k[0])) * max(0, min(r[3], k[3]) - max(r[1], k[1])) < 0.6 * (r[2] - r[0]) * (r[3] - r[1]) for k in keep):
            keep.append(r)
    model.eval()
    tiles = []
    for r in keep[:4]:
        crop = im.crop(tuple(int(v) for v in r))
        x, _ = encode(crop, np.zeros((8, 8), np.float32))
        m = torch.sigmoid(F.interpolate(model(x[None].to(dev)), size=(crop.height, crop.width), mode="bilinear")).cpu()[0, 0].numpy()
        rgba = crop.convert("RGBA"); rgba.putalpha(Image.fromarray((m > 0.5).astype(np.uint8) * 255))
        t = Image.new("RGB", crop.size, (255, 105, 180)); t.paste(rgba, (0, 0), rgba); t.thumbnail((200, 260)); tiles.append(t)
    model.train()
    if tiles:
        sheet = Image.new("RGB", (210 * len(tiles), 270), "white")
        for i, t in enumerate(tiles):
            sheet.paste(t, (i * 210 + 5, 5))
        sheet.save(out)
        log(f"probe: {len(tiles)} pieces -> {out}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("mode", choices=["smoke", "train"])
    ap.add_argument("--epochs", type=int, default=6)
    ap.add_argument("--per-epoch", type=int, default=24_000)
    ap.add_argument("--fp-share", type=float, default=0.35)
    ap.add_argument("--bs", type=int, default=32)
    ap.add_argument("--lr", type=float, default=2e-3)
    ap.add_argument("--version", default="0.1")
    ap.add_argument("--probe")
    ap.add_argument("--probe-out", default=str(AGENTS / "a2-probe.png"))
    a = ap.parse_args()
    dev = device()
    smoke = a.mode == "smoke"
    fp_train = load_fp(FP / "instances_attributes_train2020.json", find_dir("train"), limit=2000 if smoke else 30_000)
    fp_val = load_fp(FP / "instances_attributes_val2020.json", find_dir("test"))
    n = 256 if smoke else a.per_epoch
    nfp = int(n * a.fp_share)
    train = torch.utils.data.ConcatDataset([Flat(n - nfp), FPCrops(fp_train, nfp)])
    val_flat, val_fp = Flat(64 if smoke else 800, fixed=True, seed0=7_000_000), FPCrops(fp_val, 64 if smoke else 800, fixed=True)
    log(f"per epoch: {n - nfp} flat-lay crops + {nfp} Fashionpedia crops; val {len(val_flat)} + {len(val_fp)}")
    base = (evaluate(None, val_flat, dev, baseline=True), evaluate(None, val_fp, dev, baseline=True))
    log(f"whole-box baseline IoU: flat-lays {base[0]}, people {base[1]}")
    model = Cutter().to(dev)
    opt = torch.optim.AdamW(model.parameters(), lr=a.lr, weight_decay=1e-4)
    epochs = 1 if smoke else a.epochs
    steps = epochs * (n // a.bs)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=a.lr, total_steps=steps, pct_start=0.1)
    best, t0 = -1.0, time.time()
    out = AGENTS / "a2-cutout"
    out.mkdir(parents=True, exist_ok=True)
    for ep in range(1, epochs + 1):
        dl = torch.utils.data.DataLoader(train, batch_size=a.bs, shuffle=True, num_workers=6, drop_last=True, persistent_workers=False)
        for k, (x, m) in enumerate(dl, 1):
            loss = loss_fn(model(x.to(dev)), m.to(dev))
            opt.zero_grad(); loss.backward(); opt.step(); sched.step()
            if k % 100 == 0 or smoke:
                rate = k * a.bs / (time.time() - t0)
                left = (steps - ((ep - 1) * (n // a.bs) + k)) * a.bs / max(rate, 1e-6) / 60
                log(f"ep {ep} step {k}/{n // a.bs} loss {loss.item():.3f} {rate:.0f} img/s, ~{left:.0f} min left")
                if smoke and k >= 3:
                    break
        t0 = time.time()
        fi, pi = evaluate(model, val_flat, dev), evaluate(model, val_fp, dev)
        log(f"epoch {ep}: mask IoU flat-lays {fi}, people {pi}")
        if a.probe:
            probe(model, a.probe, dev, a.probe_out)
        score = (fi + pi) / 2
        if score > best and not smoke:
            best = score
            torch.save(model.state_dict(), out / "model.pt")
            write_card("a2-cutout", version=a.version, task="crop around one piece (A1 box) -> mask of that piece",
                       licence="Fashionpedia CC BY 4.0 (reported); Polyvore cut-outs for synthetic flat-lays (research); backbone Apache-2.0",
                       runs_on=["phone", "laptop"], epochs=ep, input=f"{S}x{S} RGB, ImageNet mean/std, crop stretched",
                       output=f"mask probabilities {S // 4}x{S // 4}",
                       test={"flatlay_crops": len(val_flat), "flatlay_iou": fi, "people_crops": len(val_fp), "people_iou": pi,
                             "whole_box_iou": {"flatlay": base[0], "people": base[1]}},
                       size_mb=round((out / "model.pt").stat().st_size / 1e6, 1),
                       note="Learns the piece the box is about, not every subject: a neighbour reaching into the box is left out.")
    log(f"done, best score {best:.3f}")


if __name__ == "__main__":
    main()
