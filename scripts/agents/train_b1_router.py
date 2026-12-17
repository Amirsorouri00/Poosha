"""B1 intent router: Persian/English request → intent + slots (occasion, date, time, place, colour, category, budget,
season, item, exclude). One small encoder with two heads; the same model serves B6 (shopping search parsing).

Base: intfloat/multilingual-e5-small (MIT). Its 250k-token vocabulary is ~96M of its 118M parameters, so the vocabulary
is cut to the pieces Persian/English requests use (plus every single character), leaving a phone-sized model.
Tests: the template test split, and a hand-written set of natural requests that no template produced (NATURAL below).

Run:  ~/PooshaModels/agents-venv/bin/python -I scripts/agents/train_b1_router.py
"""
import json, random, sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import torch
import torch.nn as nn
from transformers import AutoModel, AutoTokenizer

from common import AGENTS, DATA, WEIGHTS, device, log, write_card

BASE = WEIGHTS / "multilingual-e5-small"

# Written by hand, not from the templates: how people actually ask. (intent, text)
NATURAL = [
    ("style_request", "پنجشنبه عروسی دخترخالمه، یه چیز شیک ولی نه خیلی رسمی می‌خوام"), ("style_request", "فردا اولین روز کارمه، چی تنم کنم خوب باشه"),
    ("style_request", "یه تیپ بده که کت سرمه‌ای و کفش مشکیم توش باشه ولی جین نه"), ("style_request", "امشب با دوستام می‌ریم کافه"),
    ("style_request", "outfit ideas for a rainy monday at the office"), ("style_request", "هوا سرده، برای دانشگاه چی بپوشم"),
    ("trip_plan", "آخر ماه با خانواده میریم مشهد سه روز، چمدون رو چطور ببندم"), ("trip_plan", "packing for a week in Istanbul in March"),
    ("trip_plan", "عید میریم کیش، لباس چی بردارم"), ("shop_search", "یه کاپشن گرم مشکی می‌خوام که زیر دو میلیون باشه"),
    ("shop_search", "کتونی سفید خوب سراغ داری؟"), ("shop_search", "looking for a beige trench coat under 3 million"),
    ("shop_search", "مانتو تابستونی نخی کرم"), ("add_item", "امروز یه ژاکت خریدم، چطور بذارمش تو کمد"), ("add_item", "می‌خوام همه لباسامو یکجا وارد کنم"),
    ("try_on", "دوست دارم ببینم این پیراهن تنم چه شکلی میشه"), ("try_on", "can I see this dress on me"), ("wishlist_add", "این کیف رو نگه دار بعدا شاید بخرم"),
    ("log_wear", "دیروز همون ست طوسی رو پوشیدم"), ("laundry", "کت مشکیم خشکشوییه تا شنبه"), ("weather_query", "فردا تهران بارونیه؟"),
    ("weather_query", "is it going to be cold tomorrow"), ("prettify", "عکس شلوارم خیلی چروکه، درستش کن"), ("rediscover", "یه عالمه لباس دارم که هیچوقت نمی‌پوشم"),
    ("help", "چطوری پروفایلم رو عوض کنم"), ("out_of_scope", "یه جوک بگو"), ("out_of_scope", "ساعت چنده"), ("out_of_scope", "آهنگ شاد پخش کن"),
    ("out_of_scope", "what's the capital of France"), ("out_of_scope", "برام یه پیتزا سفارش بده"),
]


class Router(nn.Module):
    def __init__(self, enc, n_int, n_tag):
        super().__init__()
        self.enc = enc
        d = enc.config.hidden_size
        self.intent = nn.Linear(d, n_int)
        self.tag = nn.Linear(d, n_tag)
        self.drop = nn.Dropout(0.1)

    def forward(self, ids, mask):
        h = self.enc(input_ids=ids, attention_mask=mask).last_hidden_state
        pooled = (h * mask.unsqueeze(-1)).sum(1) / mask.sum(1, keepdim=True)
        return self.intent(self.drop(pooled)), self.tag(self.drop(h))


def read(split):
    return [json.loads(l) for l in open(DATA / f"b1/{split}.jsonl", encoding="utf-8")]


def encode(tokz, rows, meta, maxlen=40):
    """Word-level BIO tags → first sub-token of each word gets the tag, the rest are ignored (-100)."""
    out = []
    for r in rows:
        enc = tokz(r["tokens"], is_split_into_words=True, truncation=True, max_length=maxlen)
        tags, prev = [], None
        for w in enc.word_ids():
            tags.append(-100 if w is None or w == prev else meta["tags"].index(r["tags"][w]))
            prev = w
        out.append((enc["input_ids"], tags, meta["intents"].index(r["intent"])))
    return out


def batches(data, bs, shuffle):
    idx = list(range(len(data)))
    if shuffle:
        random.shuffle(idx)
    for i in range(0, len(idx), bs):
        b = [data[j] for j in idx[i:i + bs]]
        L = max(len(x[0]) for x in b)
        ids = torch.tensor([x[0] + [1] * (L - len(x[0])) for x in b])  # 1 = <pad> in XLM-R vocab
        mask = torch.tensor([[1] * len(x[0]) + [0] * (L - len(x[0])) for x in b])
        tags = torch.tensor([x[1] + [-100] * (L - len(x[1])) for x in b])
        yield ids, mask, tags, torch.tensor([x[2] for x in b])


def prune_vocab(model, tokz, texts):
    """Keep only the vocabulary pieces our texts use, every 1-character piece and the specials; remap the embedding."""
    used = set(tokz.all_special_ids)
    for t in texts:
        used.update(tokz(t)["input_ids"])
    vocab = tokz.get_vocab()
    for piece, i in vocab.items():
        if len(piece.replace("▁", "")) <= 1:
            used.add(i)
    keep = sorted(used)
    old = model.embeddings.word_embeddings.weight.data
    new = nn.Embedding(len(keep), old.shape[1], padding_idx=keep.index(1))
    new.weight.data = old[keep].clone()
    model.embeddings.word_embeddings = new
    model.config.vocab_size = len(keep)
    return keep  # new id k ↔ old id keep[k]


def main():
    random.seed(7); torch.manual_seed(7)
    meta = json.loads((DATA / "b1/meta.json").read_text())
    tokz = AutoTokenizer.from_pretrained(BASE)
    enc = AutoModel.from_pretrained(BASE)
    train, val, test = read("train"), read("val"), read("test")
    # Vocabulary: our data + all of MASSIVE fa-IR (broad everyday Persian) + the natural set's words never seen... no:
    # the natural set is a test, so it is NOT used for pruning; unseen words fall back to characters/short pieces.
    massive = [json.loads(l)["utt"] for l in open(DATA / "massive/1.1/data/fa-IR.jsonl", encoding="utf-8")]
    en = [json.loads(l)["utt"] for l in open(DATA / "massive/1.1/data/en-US.jsonl", encoding="utf-8")]
    keep = prune_vocab(enc, tokz, [r["text"] for r in train + val] + massive + en)
    remap = {o: n for n, o in enumerate(keep)}
    unk = remap[tokz.unk_token_id]
    log(f"vocabulary {len(tokz)} → {len(keep)} pieces")

    def tok_ids(data):
        return [([remap.get(i, unk) for i in ids], tags, it) for ids, tags, it in data]

    dtr, dva, dte = (tok_ids(encode(tokz, x, meta)) for x in (train, val, test))
    dev = device()
    net = Router(enc, len(meta["intents"]), len(meta["tags"])).to(dev)
    opt = torch.optim.AdamW(net.parameters(), lr=5e-5, weight_decay=0.01)
    ce = nn.CrossEntropyLoss(ignore_index=-100)
    epochs = 16
    for ep in range(epochs):
        net.train(); t0 = time.time(); tot = 0; n = 0
        for ids, mask, tags, it in batches(dtr, 32, True):
            ids, mask, tags, it = ids.to(dev), mask.to(dev), tags.to(dev), it.to(dev)
            li, lt = net(ids, mask)
            loss = ce(li, it) + ce(lt.reshape(-1, lt.shape[-1]), tags.reshape(-1))
            opt.zero_grad(); loss.backward(); opt.step(); tot += loss.item(); n += 1
        log(f"epoch {ep + 1}/{epochs} loss {tot / n:.3f} val {score(net, dva, dev)} {time.time() - t0:.0f}s")
    res = score(net, dte, dev)
    nat = [dict(text=t, intent=i, tokens=t.split(), tags=["O"] * len(t.split())) for i, t in NATURAL]
    nat_res = score(net, tok_ids(encode(tokz, nat, meta)), dev, intents_only=True, meta=meta, rows=nat)
    log(f"test {res} natural {nat_res['intent_acc']} misses {nat_res['misses']}")
    out = AGENTS / "b1-router"; out.mkdir(parents=True, exist_ok=True)
    net.eval().cpu()
    torch.save(net.state_dict(), out / "model.pt")
    (out / "labels.json").write_text(json.dumps(dict(intents=meta["intents"], tags=meta["tags"], keep=keep), ensure_ascii=False))
    params = sum(p.numel() for p in net.parameters())
    x = torch.tensor([dtr[0][0]]); m = torch.ones_like(x)
    with torch.no_grad():
        net(x, m); t0 = time.time(); [net(x, m) for _ in range(20)]; cpu_ms = (time.time() - t0) / 20 * 1000
    write_card("b1-router", version="0.1", task="request text → intent + slots (fa/en)", base="multilingual-e5-small (MIT), vocabulary pruned",
               data="synthetic Poosha templates (fa/en) + MASSIVE fa-IR (CC BY 4.0)", licence="product-safe (check MASSIVE licence file)",
               runs_on=["phone T1+", "laptop"], params=params, size_mb=round(params * 4 / 1e6, 1), size_int8_mb=round(params / 1e6, 1),
               laptop_cpu_ms=round(cpu_ms, 1), test=res, natural=nat_res, thresholds=dict(intent=0.55))
    log(f"saved {out}")


@torch.no_grad()
def score(net, data, dev, intents_only=False, meta=None, rows=None):
    net.eval(); ok = 0; n = 0; tp = fp = fn = 0; misses = []
    for k, (ids, mask, tags, it) in enumerate(batches(data, 64, False)):
        li, lt = net(ids.to(dev), mask.to(dev))
        pi = li.argmax(1).cpu()
        ok += (pi == it).sum().item(); n += len(it)
        if intents_only and rows:
            for j, (p, t) in enumerate(zip(pi.tolist(), it.tolist())):
                if p != t:
                    misses.append([rows[k * 64 + j]["text"], meta["intents"][t], meta["intents"][p]])
        pt = lt.argmax(-1).cpu(); m = tags != -100
        gold, pred = tags[m], pt[m]
        tp += ((gold == pred) & (gold != 0)).sum().item(); fp += ((pred != 0) & (gold != pred)).sum().item(); fn += ((gold != 0) & (gold != pred)).sum().item()
    res = {"intent_acc": round(ok / n, 3)}
    if intents_only:
        res["misses"] = misses
    else:
        res["slot_f1"] = round(2 * tp / max(1, 2 * tp + fp + fn), 3)
    return res


if __name__ == "__main__":
    main()
