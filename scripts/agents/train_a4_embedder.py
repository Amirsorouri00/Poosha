"""A4 fashion embedder: garment photo -> 256 numbers; similar garments get similar vectors (cosine).

Used for "similar items", duplicate finding, closet <-> shop and inspiration -> closet. A phone-sized student
(MobileNetV4-conv-small, timm, Apache-2.0) learns from a teacher (SigLIP2-B/16, Apache-2.0) as the plan says: the teacher
embeds each clean photo once; the student sees phone-like versions (crop, tilt, light, tinted background) and learns to
give the teacher's vector, reduced from 768 to 256 numbers with PCA.

Data: Polyvore product photos (licence unclear, prototype only) and Fashion Product Images thumbnails (licence not
stated, prototype only); see docs/agent-experts-plan.md.

    agents-venv/bin/python -I scripts/agents/train_a4_embedder.py teacher     # once, ~20-40 min on MPS
    agents-venv/bin/python -I scripts/agents/train_a4_embedder.py train --epochs 8
"""
import argparse, glob, io, json, random, sys, time
from pathlib import Path

import numpy as np
import torch, torch.nn as nn, torch.nn.functional as F
import timm
from PIL import Image
from torchvision import transforms as T

sys.path.insert(0, str(Path(__file__).resolve().parent))
from common import DATA, WEIGHTS, AGENTS, device, log, write_card  # noqa: E402

TEACHER = WEIGHTS / "siglip2-base-patch16-224"
CACHE = DATA / "a4-teacher.npz"
POLY_DIR = DATA / "polyvore-images"
DIM, S = 256, 224
POLY_CAP = {"tops": 12000, "bottoms": 12000, "all-body": 12000, "outerwear": 12000, "shoes": 12000, "bags": 12000,
            "jewellery": 4000, "sunglasses": 4000, "accessories": 4000, "hats": 4000, "scarves": 4000}
MEAN, STD = (0.485, 0.456, 0.406), (0.229, 0.224, 0.225)


def square(im: Image.Image, size=S):
    """Pad to a square on white and resize: the same on the laptop and the phone."""
    w, h = im.size
    m = max(w, h)
    out = Image.new("RGB", (m, m), (255, 255, 255))
    out.paste(im, ((m - w) // 2, (m - h) // 2))
    return out.resize((size, size), Image.BICUBIC)


def rows():
    """[(path, source, label)] — label is 'articleType|colour' for Fashion Product Images, the category for Polyvore."""
    import pandas as pd
    out = []
    for f in sorted(glob.glob(str(DATA / "fashion-product-images-small/data/*.parquet"))):
        df = pd.read_parquet(f, columns=["id", "articleType", "baseColour"])
        for r in df.itertuples():
            p = DATA / "fpi-images" / f"{r.id}.jpg"
            if p.exists():
                out.append((str(p), "fpi", f"{r.articleType}|{r.baseColour}"))
    POLY_DIR.mkdir(exist_ok=True)
    count = {}
    for f in sorted(glob.glob(str(DATA / "polyvore/data/*.parquet"))):
        df = pd.read_parquet(f, columns=["item_id", "image", "category"])
        for r in df.itertuples():
            if r.category not in POLY_CAP or count.get(r.category, 0) >= POLY_CAP[r.category]:
                continue
            p = POLY_DIR / f"{r.item_id}.jpg"
            if not p.exists():
                try:
                    Image.open(io.BytesIO(r.image["bytes"] if isinstance(r.image, dict) else r.image)).convert("RGB").save(p, quality=90)
                except Exception:
                    continue
            count[r.category] = count.get(r.category, 0) + 1
            out.append((str(p), "polyvore", r.category))
        del df
    log(f"images: {sum(1 for r in out if r[1] == 'fpi')} FPI, {sum(1 for r in out if r[1] == 'polyvore')} Polyvore")
    return out


class Clean(torch.utils.data.Dataset):
    def __init__(self, paths, proc):
        self.paths, self.proc = paths, proc

    def __len__(self):
        return len(self.paths)

    def __getitem__(self, i):
        return self.proc(square(Image.open(self.paths[i]).convert("RGB")))


def teacher():
    from transformers import AutoModel
    dev = device()
    rs = rows()
    model = AutoModel.from_pretrained(TEACHER, torch_dtype=torch.float16 if dev == "mps" else torch.float32).to(dev).eval()
    proc = T.Compose([T.ToTensor(), T.Normalize([0.5] * 3, [0.5] * 3)])  # SigLIP2's own normalisation
    dl = torch.utils.data.DataLoader(Clean([r[0] for r in rs], proc), batch_size=64, num_workers=6)
    feats, t0 = [], time.time()
    with torch.no_grad():
        for n, x in enumerate(dl):
            f = model.get_image_features(pixel_values=x.to(dev, model.dtype))
            f = getattr(f, "pooler_output", f)
            feats.append(F.normalize(f.float(), dim=-1).cpu().numpy().astype(np.float16))
            if n % 100 == 0:
                done = (n + 1) * 64
                log(f"teacher {done}/{len(rs)} ({done / (time.time() - t0):.0f} img/s)")
    np.savez(CACHE, feats=np.concatenate(feats), paths=np.array([r[0] for r in rs]), src=np.array([r[1] for r in rs]),
             labels=np.array([r[2] for r in rs]))
    log(f"saved {CACHE}")


PHONE = T.Compose([  # what a phone photo of the same piece looks like
    T.RandomResizedCrop(S, scale=(0.55, 1.0), ratio=(0.75, 1.33)), T.RandomHorizontalFlip(),
    T.RandomRotation(10, fill=255), T.ColorJitter(0.3, 0.25, 0.1, 0.02)])
NORM = T.Compose([T.ToTensor(), T.Normalize(MEAN, STD)])


def tint(im):
    a = np.asarray(im).astype(np.int16)
    bg = a.min(axis=2) > 235
    a[bg] = random.choice([(232, 228, 220), (210, 210, 210), (240, 235, 225), (200, 205, 215), (225, 215, 200)])
    return Image.fromarray(a.astype(np.uint8))


class Pairs(torch.utils.data.Dataset):
    def __init__(self, paths, targets, train):
        self.paths, self.targets, self.train = paths, targets, train

    def __len__(self):
        return len(self.paths)

    def __getitem__(self, i):
        im = square(Image.open(self.paths[i]).convert("RGB"))
        if self.train:
            if random.random() < 0.3:
                im = tint(im)
            im = PHONE(im)
        return NORM(im), torch.from_numpy(self.targets[i].astype(np.float32))


class Student(nn.Module):
    def __init__(self, pretrained=True):
        super().__init__()
        kw = dict(pretrained_cfg_overlay=dict(file=str(WEIGHTS / "timm-mobilenetv4_conv_small.e2400_r224_in1k" / "model.safetensors"))) if pretrained else {}
        self.body = timm.create_model("mobilenetv4_conv_small", pretrained=pretrained, num_classes=0, **kw)
        with torch.no_grad():  # MobileNetV4's pooled width (1280) differs from num_features
            width = self.body.eval()(torch.zeros(1, 3, S, S)).shape[-1]
        self.head = nn.Sequential(nn.Linear(width, 512), nn.GELU(), nn.Linear(512, DIM))

    def forward(self, x):
        return F.normalize(self.head(self.body(x)), dim=-1)


def evaluate(emb_q, emb_g, labels_q, labels_g, k=10):
    """Precision@k: share of the k nearest gallery items with the query's label."""
    sim = emb_q @ emb_g.T
    idx = np.argsort(-sim, axis=1)[:, :k]
    return float(np.mean([np.mean(labels_g[row] == labels_q[i]) for i, row in enumerate(idx)]))


def embed(model, paths, dev, aug=False, seed=0):
    random.seed(seed); torch.manual_seed(seed)
    dl = torch.utils.data.DataLoader(Pairs(paths, np.zeros((len(paths), DIM), np.float16), aug), batch_size=128, num_workers=6)
    out = []
    with torch.no_grad():
        for x, _ in dl:
            out.append(model(x.to(dev)).cpu().numpy())
    return np.concatenate(out)


def train(a):
    dev = device()
    d = np.load(CACHE)
    feats, paths, src, labels = d["feats"].astype(np.float32), d["paths"], d["src"], d["labels"]
    rng = np.random.default_rng(0)
    order = rng.permutation(len(paths))
    test = order[:6000]; tr = order[6000:]
    if a.limit:
        tr = tr[: a.limit]
    # PCA 768 -> 256 fitted on training teacher vectors; the student learns these (normalised).
    mu = feats[tr].mean(0)
    _, _, vt = np.linalg.svd(feats[tr][:20000] - mu, full_matrices=False)
    P = vt[:DIM].T
    tgt = feats - mu
    tgt = (tgt @ P)
    tgt /= np.linalg.norm(tgt, axis=1, keepdims=True)
    tl = torch.utils.data.DataLoader(Pairs(paths[tr], tgt[tr], True), batch_size=a.batch, shuffle=True, num_workers=8, drop_last=True,
                                     persistent_workers=True)
    model = Student().to(dev)
    opt = torch.optim.AdamW(model.parameters(), lr=a.lr, weight_decay=1e-4)
    steps = a.epochs * len(tl)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=a.lr, total_steps=steps, pct_start=max(0.05, 3 / steps))
    out = AGENTS / "a4-embedder"; out.mkdir(parents=True, exist_ok=True)
    np.savez(out / "pca.npz", mean=mu, proj=P)
    # evaluation sets: FPI test items (labels: articleType|colour and articleType alone), and phone-style copies
    fq = test[src[test] == "fpi"][:2000]
    gal = test[:6000]
    teach = tgt[gal]
    best, step, t0 = -1.0, 0, time.time()
    for ep in range(a.epochs):
        model.train()
        for x, y in tl:
            x, y = x.to(dev), y.to(dev)
            z = model(x)
            loss_cos = (1 - (z * y).sum(-1)).mean()
            loss_rel = F.mse_loss(z @ z.T, y @ y.T)  # keep the teacher's neighbourhoods, not only each vector
            loss = loss_cos + 2.0 * loss_rel
            opt.zero_grad(set_to_none=True); loss.backward(); opt.step(); sched.step(); step += 1
            if step % 100 == 0:
                rate = step * a.batch / (time.time() - t0)
                log(f"ep {ep + 1} step {step}/{steps} loss {loss.item():.4f} (cos {loss_cos.item():.4f} rel {loss_rel.item():.5f}) "
                    f"{rate:.0f} img/s, ~{(steps - step) * a.batch / rate / 60:.0f} min left")
        model.eval()
        g = embed(model, paths[gal], dev)
        q = embed(model, paths[fq], dev)
        lab = labels.astype(str)
        art = np.array([s.split("|")[0] for s in lab])
        r = {
            "p10_type_colour_student": round(evaluate(q, g, lab[fq], lab[gal]), 3),
            "p10_type_colour_teacher": round(evaluate(tgt[fq], teach, lab[fq], lab[gal]), 3),
            "p10_type_student": round(evaluate(q, g, art[fq], art[gal]), 3),
            "p10_type_teacher": round(evaluate(tgt[fq], teach, art[fq], art[gal]), 3),
        }
        # same item from a phone-style copy: query = augmented photo, gallery = clean photos of the test set
        aq = embed(model, paths[gal[:1000]], dev, aug=True, seed=1)
        r["same_item_r1_student"] = round(float(np.mean(np.argmax(aq @ g.T, axis=1) == np.arange(1000))), 3)
        # agreement with the teacher's 10 nearest neighbours
        nn_s = np.argsort(-(g[:1000] @ g.T), axis=1)[:, 1:11]
        nn_t = np.argsort(-(teach[:1000] @ teach.T), axis=1)[:, 1:11]
        r["teacher_overlap_10"] = round(float(np.mean([len(set(a_) & set(b_)) / 10 for a_, b_ in zip(nn_s, nn_t)])), 3)
        log(f"epoch {ep + 1}: {r}")
        score = r["p10_type_student"] + r["same_item_r1_student"]
        if score > best:
            best = score
            torch.save(model.state_dict(), out / "model.pt")
            write_card("a4-embedder", version=a.version, base="mobilenetv4_conv_small (timm, Apache-2.0), distilled from SigLIP2-B/16 (Apache-2.0)",
                       licence="Polyvore and Fashion Product Images: licences unclear, prototype only", dim=DIM,
                       input=f"{S}x{S}, padded square on white, ImageNet mean/std", test={"test_images": len(gal), **r}, epochs=ep + 1,
                       train_images=len(tr),
                       note="p10_type: share of the 10 most similar test items with the same article type (Fashion Product Images). "
                            "same_item_r1: a phone-style copy (crop, tilt, light, tinted background) finds its original among 6,000.")
    log(f"done, best score {best:.3f}")


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("stage", choices=["teacher", "train"])
    ap.add_argument("--epochs", type=int, default=8)
    ap.add_argument("--batch", type=int, default=128)
    ap.add_argument("--lr", type=float, default=2e-3)
    ap.add_argument("--limit", type=int, default=0)
    ap.add_argument("--version", default="0.1")
    a = ap.parse_args()
    teacher() if a.stage == "teacher" else train(a)


if __name__ == "__main__":
    main()
