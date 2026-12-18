"""B10 style profile 0.1: a garment's A4 vector -> how casual / sporty / formal / ethnic it is (Fashion Product Images'
"usage" label), as a tiny linear head the phone runs in JavaScript (no model file). The closet's profile is the mean
over its photos; the app shows the sporty and formal shares as «اسپرت» and «رسمی», adds «مینیمال» / «رنگی» from colours,
and leaves «کلاسیک» and «خیابانی» to the user (no labels for them yet; FashionStyle14 would add some, not downloaded).

The head lives in A4's vector space: it is retrained whenever A4 is (the card keeps A4's version/trained stamp).
Run:  ~/PooshaModels/agents-venv/bin/python -I scripts/agents/train_b10_style.py
"""
import json, random, sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import numpy as np
import torch
import torch.nn as nn
from PIL import Image

from common import AGENTS, DATA, STYLES, device, log, write_card
from train_a3_attributes import load_rows
from train_a4_embedder import NORM, Student, square


@torch.no_grad()
def vectors(paths, dev, bs=128):
    m = Student(pretrained=False)
    m.load_state_dict(torch.load(AGENTS / "a4-embedder/model.pt", map_location="cpu"))
    m = m.eval().to(dev)
    out = []
    for i in range(0, len(paths), bs):
        x = torch.stack([NORM(square(Image.open(p).convert("RGB"))) for p in paths[i:i + bs]]).to(dev)
        out.append(m(x).cpu().numpy())
        if i % (bs * 40) == 0:
            log(f"  vectors {i}/{len(paths)}")
    return np.concatenate(out)


def main():
    random.seed(7); torch.manual_seed(7)
    a4 = json.loads((AGENTS / "a4-embedder/card.json").read_text())
    space = f"{a4['version']}/{a4['trained']}"
    rows = [r for r in load_rows() if r["sty"] >= 0]
    cache = DATA / f"b10-vectors-{space.replace('/', '_').replace(' ', '_').replace(':', '')}.npz"
    if cache.exists():
        d = np.load(cache); X, y = d["X"], d["y"]
    else:
        t0 = time.time()
        X = vectors([r["img"] for r in rows], device()); y = np.array([r["sty"] for r in rows])
        np.savez(cache, X=X, y=y)
        log(f"vectors for {len(X)} photos in {time.time() - t0:.0f}s")
    idx = np.random.RandomState(7).permutation(len(X))
    te, tr = idx[: len(X) // 7], idx[len(X) // 7:]
    counts = np.bincount(y[tr], minlength=len(STYLES))
    log(f"b10 train {len(tr)} test {len(te)}; per style {dict(zip(STYLES, counts.tolist()))}")
    Xt, yt = torch.tensor(X[tr]), torch.tensor(y[tr])
    head = nn.Linear(X.shape[1], len(STYLES))
    w = torch.tensor((counts.sum() / np.maximum(counts, 1)) ** 0.5, dtype=torch.float32)  # rare styles count more
    opt = torch.optim.AdamW(head.parameters(), lr=3e-3, weight_decay=1e-3)
    for ep in range(300):
        loss = nn.functional.cross_entropy(head(Xt), yt, weight=w)
        opt.zero_grad(); loss.backward(); opt.step()
    with torch.no_grad():
        p = head(torch.tensor(X[te])).argmax(1).numpy()
    yte = y[te]
    per = {s: round(float((p[yte == k] == k).mean()), 3) for k, s in enumerate(STYLES) if (yte == k).any()}
    res = dict(accuracy=round(float((p == yte).mean()), 3), balanced=round(float(np.mean(list(per.values()))), 3),
               recall=per, majority_baseline=round(float((yte == np.bincount(y[tr]).argmax()).mean()), 3), test=len(te))
    log(f"test {res}")
    out = AGENTS / "b10-style-profile"; out.mkdir(parents=True, exist_ok=True)
    (out / "head.json").write_text(json.dumps(dict(labels=STYLES, space=space, W=[[round(float(v), 5) for v in r] for r in head.weight.data],
                                                   b=[round(float(v), 5) for v in head.bias.data])))
    write_card("b10-style-profile", version="0.1", task="garment A4 vector -> casual / sport / formal / ethnic; closet profile = mean",
               base=f"linear head on A4 {space}", data="Fashion Product Images usage labels (research)", licence="research",
               runs_on=["phone (JavaScript)", "laptop"], a4_space=space, test=res,
               note="Covers sporty and formal; minimal/colourful come from colours; classic and street are left to the user.")
    log(f"saved {out}")


if __name__ == "__main__":
    main()
