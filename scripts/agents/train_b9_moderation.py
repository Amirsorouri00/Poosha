"""B9 text moderation: Persian comment/bio → ok / offensive, with a confidence.

Phone agent (T1+), after the existing word filter in @poosha/core (which also blocks phone numbers and links).
Base: multilingual-e5-small with the vocabulary cut like B1. Data: Pars-OFF (Persian social media, CC BY-NC-SA →
"research"), OLID-style labels; OFF (targeted or not) is offensive, NOT is ok. The label fields are cut from the text. Plus synthetic friendly fashion comments, so normal Poosha talk is not flagged.

Run:  ~/PooshaModels/agents-venv/bin/python -I scripts/agents/train_b9_moderation.py
"""
import random, re, sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pandas as pd
import torch
import torch.nn as nn
from transformers import AutoModel, AutoTokenizer

from common import AGENTS, DATA, WEIGHTS, device, log, write_card
from train_b1_router import prune_vocab

FRIENDLY = ["چه ست قشنگی", "این کت خیلی بهت میاد", "رنگ شالت عالیه", "کفشات رو از کجا خریدی؟", "چه تیپ شیکی", "ترکیب رنگا محشره",
            "من هم همین مانتو رو دارم", "برای عروسی عالیه", "یه کم رسمیه برای کافه", "این شلوار با کتونی سفید بهتره", "خیلی ساده و قشنگه",
            "دمت گرم ایده خوبی دادی", "عالی شدی", "لطفا لینک خرید بذار", "سایزش چنده؟", "این رنگ تو زمستون قشنگ‌تره", "خیلی باحاله",
            "چقدر مینیمال و تمیز", "منم امتحانش کردم جواب داد", "به نظرم کیف قهوه‌ای بهتر میشه", "love this look", "great colours"]


def rows():
    d = pd.read_parquet(DATA / "offensive/parsoff/data/parsoff-00000-of-00001.parquet")
    out = []
    for t in d.text:
        # Each post ends with three OLID-style label fields: NOT/OFF, TIN/UNT (targeted?), IND/GRP/OTH/NULL (target).
        m = re.search(r",(NOT|OFF),(NULL|TIN|UNT),(NULL|IND|GRP|OTH)\s*$", t.strip())
        if not m:
            continue
        out.append((t.strip()[: m.start()].strip(), 1 if m.group(1) == "OFF" else 0))
    R = random.Random(7)
    for _ in range(600):
        a, b = R.sample(FRIENDLY, 2)
        out.append((a if R.random() < 0.6 else f"{a}، {b}", 0))
    return out


class Mod(nn.Module):
    def __init__(self, enc):
        super().__init__()
        self.enc = enc; self.out = nn.Linear(enc.config.hidden_size, 2)

    def forward(self, ids, mask):
        h = self.enc(input_ids=ids, attention_mask=mask).last_hidden_state
        return self.out((h * mask.unsqueeze(-1)).sum(1) / mask.sum(1, keepdim=True))


def main():
    random.seed(7); torch.manual_seed(7)
    data = rows(); random.shuffle(data)
    n = len(data); te, va, tr = data[: n // 10], data[n // 10: n // 10 + n // 20], data[n // 10 + n // 20:]
    log(f"b9 rows {n}, offensive {sum(y for _, y in data)}")
    base = WEIGHTS / "multilingual-e5-small"
    tokz = AutoTokenizer.from_pretrained(base); enc = AutoModel.from_pretrained(base)
    keep = prune_vocab(enc, tokz, [t for t, _ in tr + va] + FRIENDLY)
    remap = {o: k for k, o in enumerate(keep)}; unk = remap[tokz.unk_token_id]
    ids = lambda t: [remap.get(i, unk) for i in tokz(t, truncation=True, max_length=96)["input_ids"]]

    def batches(rows, bs, shuffle=False):
        rows = rows[:]
        if shuffle:
            random.shuffle(rows)
        for i in range(0, len(rows), bs):
            b = [(ids(t), y) for t, y in rows[i:i + bs]]
            L = max(len(x) for x, _ in b)
            yield (torch.tensor([x + [keep.index(1)] * (L - len(x)) for x, _ in b]), torch.tensor([[1] * len(x) + [0] * (L - len(x)) for x, _ in b]),
                   torch.tensor([y for _, y in b]))

    dev = device(); net = Mod(enc).to(dev)
    opt = torch.optim.AdamW(net.parameters(), lr=4e-5, weight_decay=0.01)
    w = torch.tensor([1.0, 2.0], device=dev)  # missing an insult is worse than a false alarm (flags go to review)
    for ep in range(4):
        net.train(); t0 = time.time()
        for x, m, y in batches(tr, 32, True):
            loss = nn.functional.cross_entropy(net(x.to(dev), m.to(dev)), y.to(dev), weight=w)
            opt.zero_grad(); loss.backward(); opt.step()
        log(f"epoch {ep + 1}/4 val {evaluate(net, batches(va, 64), dev)} {time.time() - t0:.0f}s")
    res = evaluate(net, batches(te, 64), dev)
    friendly = evaluate(net, batches([(t, 0) for t in FRIENDLY], 64), dev)
    log(f"test {res} friendly-flagged {friendly['flag_rate']}")
    out = AGENTS / "b9-moderation"; out.mkdir(parents=True, exist_ok=True)
    torch.save(net.cpu().state_dict(), out / "model.pt")
    import json
    (out / "labels.json").write_text(json.dumps(dict(labels=["ok", "offensive"], keep=keep)))
    params = sum(p.numel() for p in net.parameters())
    write_card("b9-moderation", version="0.1", task="Persian text → ok / offensive", base="multilingual-e5-small (MIT), vocabulary pruned",
               data="Pars-OFF (CC BY-NC-SA) + synthetic friendly comments", licence="research", runs_on=["phone T1+", "laptop"],
               params=params, size_int8_mb=round(params / 1e6, 1), test=res, friendly_flag_rate=friendly["flag_rate"],
               thresholds=dict(offensive=0.7), note="Flags go to human review, never auto-delete.")
    log(f"saved {out}")


@torch.no_grad()
def evaluate(net, it, dev):
    net.eval(); tp = fp = fn = tn = 0
    for x, m, y in it:
        p = net(x.to(dev), m.to(dev)).argmax(1).cpu()
        tp += ((p == 1) & (y == 1)).sum().item(); fp += ((p == 1) & (y == 0)).sum().item()
        fn += ((p == 0) & (y == 1)).sum().item(); tn += ((p == 0) & (y == 0)).sum().item()
    n = tp + fp + fn + tn
    return dict(acc=round((tp + tn) / n, 3), precision=round(tp / max(1, tp + fp), 3), recall=round(tp / max(1, tp + fn), 3), flag_rate=round((tp + fp) / n, 3))


if __name__ == "__main__":
    main()
