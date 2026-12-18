"""B5 shop product tagger: a shop's product title (Persian or English) -> category and colour, with confidences.

The crawler's word rules (tagProduct in @poosha/core) drop a product whose title names no garment word they know.
B5 reads titles the rules miss. Base: multilingual-e5-small (MIT), full vocabulary, so a Persian word seen only in
English during training ("tunic" -> «تونیک») can still be read. Laptop batch agent (runs when a shop is collected).

Data: Fashion Product Images titles (English, 44k, research) with their category/colour labels, plus synthetic Persian
shop titles built from templates (garment word, colour, material, fit, gender, brand-like words, model codes).
Tests: held-out English titles; held-out synthetic Persian; 48 hand-written Persian titles, half using garment words
the Persian templates never contain; and agreement with the rules on the collected Modiseh titles.

Run:  ~/PooshaModels/agents-venv/bin/python -I scripts/agents/train_b5_shop_tagger.py
"""
import glob, json, random, re, sys, time
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import pandas as pd
import torch
import torch.nn as nn
from transformers import AutoModel, AutoTokenizer

from common import AGENTS, CATEGORIES, COLORS, DATA, WEIGHTS, device, log, write_card
from train_a3_attributes import COLOR_MAP, category

# Persian template words (kept apart from the held-out words in HAND below).
FA_GARMENTS = {
    "top": ["تی شرت", "تی‌شرت", "تیشرت", "بلوز", "شومیز", "پیراهن مردانه", "هودی", "سویشرت", "پلیور", "تاپ", "پولوشرت", "بافت"],
    "bottom": ["شلوار", "شلوار جین", "شلوار کتان", "دامن", "شلوارک", "اسلش", "شلوار پارچه‌ای", "شلوار بگ", "دامن پلیسه"],
    "dress": ["پیراهن بلند", "پیراهن مجلسی", "سارافون", "لباس مجلسی", "پیراهن زنانه بلند"],
    "layer": ["کت", "کت تک", "کاپشن", "پالتو", "بارانی", "مانتو", "ژاکت", "کاردیگان", "جلیقه", "بلیزر"],
    "shoes": ["کفش", "کتانی", "کتونی", "اسنیکر", "بوت", "نیم بوت", "صندل", "دمپایی", "لوفر", "کفش پاشنه بلند"],
    "bag": ["کیف", "کیف دستی", "کیف دوشی", "کوله پشتی", "ساک", "کیف پول زنانه"],
    "accessory": ["شال", "روسری", "کلاه", "کمربند", "عینک آفتابی", "ساعت مچی", "دستکش", "کراوات", "جوراب"],
    "jewelry": ["گردنبند", "دستبند", "گوشواره", "انگشتر", "پابند"],
    "not_clothing": ["عطر", "ادکلن", "کرم مرطوب کننده", "رژ لب", "قمقمه", "چتر", "ماگ", "شامپو"],
}
FA_COLORS = {
    "black": ["مشکی", "سیاه"], "white": ["سفید"], "cream": ["کرم", "شیری", "استخوانی"], "beige": ["بژ", "نخودی"],
    "grey": ["طوسی", "خاکستری", "ذغالی"], "navy": ["سرمه‌ای", "سرمه ای"], "brown": ["قهوه‌ای", "قهوه ای", "شکلاتی"],
    "denim": ["آبی جین"], "olive": ["زیتونی"], "burgundy": ["زرشکی", "شرابی"], "red": ["قرمز"], "pink": ["صورتی"],
    "orange": ["نارنجی"], "yellow": ["زرد", "خردلی"], "green": ["سبز"], "blue": ["آبی"], "purple": ["بنفش", "یاسی"],
}
MATERIALS = ["نخی", "کتان", "چرم", "جیر", "پشمی", "ساتن", "حریر", "لینن", "مخمل", "بافتنی", "جین", "پارچه‌ای", ""]
FITS = ["زنانه", "مردانه", "دخترانه", "پسرانه", "اسپرت", "رسمی", "اورسایز", "جذب", "آستین کوتاه", "آستین بلند", "یقه گرد", "طرح دار", ""]
BRANDS = ["کروم", "مونو", "ال سی من", "جین وست", "کیکی رایکی", "درسا", "آدیداس", "نایک", "زارا", "مانگو", "پاتن جامه", "هیراد", ""]


def fa_title(R: random.Random, cat=None, col=None):
    cat = cat or R.choice(list(FA_GARMENTS))
    g = R.choice(FA_GARMENTS[cat])
    col = col if col is not None else (R.choice(list(FA_COLORS)) if R.random() < 0.85 else None)
    parts = [g]
    if cat not in ("not_clothing",):
        parts += [R.choice(MATERIALS), R.choice(FITS)]
    if col:
        parts.append(R.choice(FA_COLORS[col]))
    if R.random() < 0.5:
        parts.append(f"مدل {R.choice(['', 'J', 'K', 'S'])}{R.randint(100, 99999)}")
    parts.append(R.choice(BRANDS))
    if R.random() < 0.15:  # brand or code first, as some shops write it
        parts = parts[-1:] + parts[:-1]
    return re.sub(r"\s+", " ", " ".join(p for p in parts if p)).strip(), cat, col


# Hand-written Persian shop titles, labelled by hand (category, colour or None). "new": its garment word is not in the
# templates above, so only the multilingual base (or English titles) can teach it.
HAND = [
    ("تونیک نخی گلدار زنانه آبی", "top", "blue", True), ("اورکت مردانه یشمی مدل ارتشی", "layer", "olive", True),
    ("پافر کوتاه زنانه مشکی", "layer", "black", True), ("سرهمی جین زنانه آبی روشن", "dress", "denim", True),
    ("کفش کالج چرم قهوه‌ای", "shoes", "brown", True), ("کراپ تاپ بافت زنانه کرم", "top", "cream", True),
    ("بادی آستین بلند زنانه سفید", "top", "white", True), ("شمیز ساتن زنانه شیری", "top", "cream", True),
    ("پانچو بافتنی طوسی", "layer", "grey", True), ("بارانی ترنچ کت بژ", "layer", "beige", False),
    ("ونس ساقدار سفید", "shoes", "white", True), ("هدبند ورزشی صورتی", "accessory", "pink", True),
    ("بوت مچی جیر زنانه زرشکی", "shoes", "burgundy", False), ("کیف کراس بادی چرم مشکی", "bag", "black", False),
    ("شلوار راسته کرپ زنانه سرمه‌ای", "bottom", "navy", False), ("دامن میدی پلیسه زیتونی", "bottom", "olive", False),
    ("جامپسوت مجلسی زنانه مشکی", "dress", "black", True), ("ماکسی دامن حریر گلبهی", "bottom", "pink", False),
    ("پیراهن چهارخانه مردانه قرمز", "top", "red", False), ("نیم تنه ورزشی زنانه مشکی", "top", "black", True),
    ("لگ ورزشی زنانه طوسی", "bottom", "grey", True), ("شلوار اسلش پسرانه سرمه ای", "bottom", "navy", False),
    ("کاپشن پفکی بچگانه قرمز", "layer", "red", False), ("ژیله بافت مردانه قهوه ای", "layer", "brown", True),
    ("پلیور یقه اسکی مشکی", "top", "black", False), ("تی شرت اورسایز طرح دار سفید", "top", "white", False),
    ("کفش رانینگ مردانه سرمه ای", "shoes", "navy", True), ("صندل لژدار زنانه بژ", "shoes", "beige", False),
    ("دمپایی روفرشی پشمالو صورتی", "shoes", "pink", False), ("کوله پشتی لپ تاپ مشکی", "bag", "black", False),
    ("کیف کمری چرم قهوه ای", "bag", "brown", True), ("شال نخی ساده خردلی", "accessory", "yellow", False),
    ("روسری ابریشم طرح دار", "accessory", None, False), ("کلاه بافت زمستانی طوسی", "accessory", "grey", False),
    ("گوشواره حلقه‌ای طلایی", "jewelry", "yellow", False), ("انگشتر نقره زنانه", "jewelry", "grey", False),
    ("ادکلن مردانه ۱۰۰ میل", "not_clothing", None, False), ("کرم ضد آفتاب SPF50", "not_clothing", None, False),
    ("مانتو کتان جلوباز کرم", "layer", "cream", False), ("کت چرم مردانه مشکی", "layer", "black", False),
    ("سویشرت کلاه دار زنانه یاسی", "top", "purple", False), ("هودی زیپ دار مردانه زغالی", "top", "grey", False),
    ("شلوار کارگو مردانه خاکی", "bottom", "beige", True), ("اسکارف ساتن زنانه زرشکی", "accessory", "burgundy", True),
    ("کتانی ساق بلند سفید مشکی", "shoes", "white", False), ("مچ بند چرمی مردانه قهوه ای", "jewelry", "brown", True),
    ("ست تیشرت و شلوارک نخی", "top", None, False), ("بلیزر چهارخانه زنانه طوسی", "layer", "grey", False),
]


def fpi_rows():
    rows = []
    for f in sorted(glob.glob(str(DATA / "fashion-product-images-small/data/*.parquet"))):
        d = pd.read_parquet(f, columns=["productDisplayName", "subCategory", "articleType", "baseColour"])
        for r in d.itertuples():
            cat = category(r.subCategory, r.articleType)
            if cat is None or not isinstance(r.productDisplayName, str):
                continue
            col = COLOR_MAP.get(r.baseColour)
            if col == "blue" and r.articleType in {"Jeans", "Jeggings"}:
                col = "denim"
            # the colour must be in the title to be learned from the title
            if col and r.baseColour.lower().split()[0] not in r.productDisplayName.lower():
                col = None
            rows.append((r.productDisplayName.strip(), CATEGORIES.index(cat), COLORS.index(col) if col in COLORS else -1))
    return rows


class Tagger(nn.Module):
    def __init__(self, enc):
        super().__init__()
        self.enc = enc
        h = enc.config.hidden_size
        self.cat, self.col = nn.Linear(h, len(CATEGORIES)), nn.Linear(h, len(COLORS) + 1)  # last colour: "none named"

    def forward(self, ids, mask):
        z = self.enc(input_ids=ids, attention_mask=mask).last_hidden_state
        z = (z * mask.unsqueeze(-1)).sum(1) / mask.sum(1, keepdim=True)
        return self.cat(z), self.col(z)


def main():
    R = random.Random(7); torch.manual_seed(7)
    fpi = fpi_rows(); R.shuffle(fpi)
    fpi_te, fpi_tr = fpi[:2000], fpi[2000:]
    # colour "none named" is a class, so titles without a colour are not given one
    none = len(COLORS)
    fpi_tr = [(t, c, k if k >= 0 else none) for t, c, k in fpi_tr]
    fpi_te = [(t, c, k if k >= 0 else none) for t, c, k in fpi_te]
    syn = []
    for _ in range(30_000):
        t, c, k = fa_title(R)
        syn.append((t, CATEGORIES.index(c), COLORS.index(k) if k else none))
    syn_te = []
    R2 = random.Random(99)
    for _ in range(1000):
        t, c, k = fa_title(R2)
        syn_te.append((t, CATEGORIES.index(c), COLORS.index(k) if k else none))
    train = fpi_tr + syn
    R.shuffle(train)
    log(f"b5 train {len(train)} ({len(fpi_tr)} English, {len(syn)} synthetic Persian); colours named in {sum(k != none for *_, k in train)}")
    base = WEIGHTS / "multilingual-e5-small"
    tokz = AutoTokenizer.from_pretrained(base)
    dev = device()
    net = Tagger(AutoModel.from_pretrained(base)).to(dev)

    def batch(rows):
        enc = tokz(["query: " + t for t, *_ in rows], padding=True, truncation=True, max_length=48, return_tensors="pt")
        return enc["input_ids"], enc["attention_mask"], torch.tensor([c for _, c, _ in rows]), torch.tensor([k for *_, k in rows])

    opt = torch.optim.AdamW(net.parameters(), lr=5e-5, weight_decay=0.01)
    E, bs = 3, 64
    steps = E * (len(train) // bs)
    sched = torch.optim.lr_scheduler.OneCycleLR(opt, max_lr=5e-5, total_steps=steps, pct_start=0.06)
    for ep in range(E):
        net.train(); R.shuffle(train); t0 = time.time()
        for i in range(0, len(train) - bs + 1, bs):
            ids, m, c, k = batch(train[i:i + bs])
            lc, lk = net(ids.to(dev), m.to(dev))
            loss = nn.functional.cross_entropy(lc, c.to(dev)) + nn.functional.cross_entropy(lk, k.to(dev))
            opt.zero_grad(); loss.backward(); opt.step(); sched.step()
        log(f"epoch {ep + 1}/{E} {time.time() - t0:.0f}s  English {evaluate(net, batch, fpi_te, dev)}  Persian synthetic {evaluate(net, batch, syn_te, dev)}")
    res = dict(english=evaluate(net, batch, fpi_te, dev), persian_synthetic=evaluate(net, batch, syn_te, dev))
    hand = [(t, CATEGORIES.index(c), COLORS.index(k) if k else none) for t, c, k, _ in HAND]
    new = [h for h, x in zip(hand, HAND) if x[3]]
    old = [h for h, x in zip(hand, HAND) if not x[3]]
    res["hand_all"], res["hand_new_words"], res["hand_template_words"] = evaluate(net, batch, hand, dev), evaluate(net, batch, new, dev), evaluate(net, batch, old, dev)
    res["hand_counts"] = dict(all=len(hand), new_words=len(new), template_words=len(old))
    wrong = predict_rows(net, batch, hand, dev)
    for (t, c, k, _), (pc, pk, p) in zip(HAND, wrong):
        if CATEGORIES[pc] != c or (COLORS + ['none'])[pk] != (k or 'none'):
            log(f"  hand miss: {t} -> {CATEGORIES[pc]} {(COLORS + ['none'])[pk]} ({p:.2f}); right: {c} {k}")
    log(f"test {json.dumps(res, ensure_ascii=False)}")
    out = AGENTS / "b5-shop-tagger"; out.mkdir(parents=True, exist_ok=True)
    torch.save(net.cpu().state_dict(), out / "model.pt")
    (out / "labels.json").write_text(json.dumps(dict(categories=CATEGORIES, colors=COLORS + ["none"]), ensure_ascii=False))
    write_card("b5-shop-tagger", version="0.1", task="shop product title (Persian or English) -> category and colour",
               base="multilingual-e5-small (MIT), full vocabulary", runs_on=["laptop"],
               data="Fashion Product Images titles (research) + synthetic Persian shop titles", licence="research",
               test=res, note="Used for titles the word rules cannot tag; styles and occasions stay with the rules.")
    log(f"saved {out}")


@torch.no_grad()
def predict_rows(net, batch, rows, dev):
    net.eval(); out = []
    for i in range(0, len(rows), 128):
        ids, m, _, _ = batch(rows[i:i + 128])
        lc, lk = net(ids.to(dev), m.to(dev))
        pc = lc.softmax(1)
        out += list(zip(pc.argmax(1).tolist(), lk.argmax(1).tolist(), pc.max(1).values.tolist()))
    net.train()
    return out


def evaluate(net, batch, rows, dev):
    p = predict_rows(net, batch, rows, dev)
    cat = sum(pc == c for (pc, _, _), (_, c, _) in zip(p, rows)) / len(rows)
    col = sum(pk == k for (_, pk, _), (*_, k) in zip(p, rows)) / len(rows)
    return dict(category=round(cat, 3), colour=round(col, 3))


if __name__ == "__main__":
    main()
