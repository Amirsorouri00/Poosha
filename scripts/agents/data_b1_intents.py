"""B1 intent router data: Persian and English requests → intent + slots (BIO), synthetic + MASSIVE fa-IR.

Intents are Poosha's agents; slots are what those agents need. Synthetic sentences come from templates with fillers;
MASSIVE fa-IR (CC BY 4.0) adds real Persian phrasing for dates/times, weather questions and out-of-scope requests.
Output: ~/PooshaModels/datasets/b1/{train,val,test}.jsonl  with {text, intent, tokens, tags}.
"""
import json, random, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from common import DATA, log

R = random.Random(7)

INTENTS = ["style_request", "trip_plan", "add_item", "shop_search", "try_on", "wishlist_add", "log_wear", "laundry",
           "weather_query", "prettify", "rediscover", "help", "out_of_scope"]
SLOTS = ["occasion", "date", "time", "place", "color", "category", "budget", "season", "item", "exclude"]

F = {
    "occasion_fa": ["عروسی", "مهمونی", "مهمانی", "محل کار", "سر کار", "مصاحبه کاری", "جلسه", "کافه", "دانشگاه", "باشگاه", "تولد", "شام", "قرار",
                    "نامزدی", "مراسم ختم", "سفر کاری", "پیاده‌روی", "خرید", "دورهمی", "جشن فارغ‌التحصیلی", "یلدا", "عید دیدنی"],
    "occasion_en": ["a wedding", "work", "a job interview", "a meeting", "a party", "dinner", "a date", "the gym", "university", "a birthday", "brunch", "a funeral"],
    "date_fa": ["امروز", "فردا", "پس‌فردا", "پنجشنبه", "جمعه", "شنبه", "یکشنبه", "دوشنبه", "سه‌شنبه", "چهارشنبه", "آخر هفته", "هفته بعد", "پنجشنبه شب",
                "۲۵ دی", "اول بهمن", "۱۴ اسفند", "عید", "ماه بعد", "امشب", "فردا صبح", "جمعه عصر"],
    "date_en": ["today", "tomorrow", "Thursday", "Friday night", "this weekend", "next week", "Monday", "tonight", "next month"],
    "time_fa": ["ساعت ۸ صبح", "ساعت ۷ شب", "ظهر", "عصر", "شب", "صبح زود"],
    "time_en": ["at 8am", "at 7pm", "in the evening", "at noon"],
    "place_fa": ["شیراز", "اصفهان", "مشهد", "کیش", "تبریز", "رشت", "یزد", "استانبول", "دبی", "شمال", "تهران", "کاشان", "قشم", "ارمنستان"],
    "place_en": ["Shiraz", "Isfahan", "Kish", "Istanbul", "Dubai", "Paris", "the north", "Yazd"],
    "color_fa": ["سرمه‌ای", "مشکی", "سفید", "کرم", "بژ", "طوسی", "قهوه‌ای", "آبی", "سبز", "زیتونی", "زرشکی", "قرمز", "صورتی", "زرد", "نارنجی", "بنفش", "آبی جین"],
    "color_en": ["navy", "black", "white", "cream", "beige", "grey", "brown", "blue", "green", "olive", "burgundy", "red", "pink"],
    "category_fa": ["پیراهن", "تی‌شرت", "شلوار", "شلوار جین", "دامن", "کت", "کاپشن", "پالتو", "مانتو", "کفش", "کتونی", "بوت", "صندل", "کیف", "شال",
                    "روسری", "کمربند", "ساعت", "هودی", "ژاکت", "بلوز", "کت و شلوار", "پیراهن مجلسی", "جوراب"],
    "category_en": ["shirt", "t-shirt", "trousers", "jeans", "skirt", "jacket", "coat", "dress", "shoes", "sneakers", "boots", "bag", "scarf", "hoodie", "sweater", "blazer"],
    "budget_fa": ["زیر ۲ میلیون", "تا ۵۰۰ هزار تومن", "حداکثر ۳ میلیون", "ارزون", "زیر یک میلیون", "تا ۱٫۵ میلیون", "حدود ۸۰۰ تومن"],
    "budget_en": ["under 2 million", "below 500k", "cheap", "under 1 million toman", "up to 3 million"],
    "season_fa": ["تابستون", "تابستان", "زمستون", "زمستان", "بهار", "پاییز", "تابستونی", "زمستونی"],
    "season_en": ["summer", "winter", "spring", "autumn"],
}

T_FA = {
    "style_request": [
        "برای {occasion} چی بپوشم", "{date} {occasion} دارم چی بپوشم؟", "یه تیپ برای {occasion} {date} بهم پیشنهاد بده",
        "برای {occasion} یه ست با {item} بچین", "{date} {occasion} دعوتم، یه لباس مناسب بگو", "با {color} {category} چی ست کنم",
        "یه استایل {season} برای {occasion} می‌خوام", "برای {occasion} یه تیپ بده ولی {exclude} نباشه", "{item} رو حتما بذار، برای {occasion}",
        "امروز چی بپوشم", "یه تیپ راحت برای {date} بده", "برای {occasion} {time} چی بپوشم که شیک باشه", "از کمدم یه ست برای {occasion} درست کن",
        "تیپ {occasion} با {color}", "نمی‌دونم {date} چی بپوشم", "یه چیزی برای {occasion} بگو که با {item} جور باشه", "لباس {occasion} بدون {exclude}",
    ],
    "trip_plan": ["{date} میرم {place}، چی ببرم", "برای سفر {place} لیست وسایل بده", "سفر {place} دارم {date}، چمدونم رو ببند",
                  "چند روز میرم {place}، چه لباسایی بردارم", "برای {place} تو {season} چی ببرم", "یه برنامه لباس برای سفرم به {place} بچین"],
    "add_item": ["این لباس رو به کمدم اضافه کن", "یه {category} جدید خریدم اضافه‌اش کن", "می‌خوام لباسامو اسکن کنم", "عکس {category} {color}م رو اضافه کن",
                 "از رسید خریدم لباس اضافه کن", "کمدم رو اسکن کن", "این {category} رو ثبت کن"],
    "shop_search": ["یه {category} {color} {budget} پیدا کن", "{category} {season} {budget} می‌خوام", "کجا {category} {color} بخرم",
                    "دنبال {category} {color} برای {occasion} هستم", "یه {category} بهم معرفی کن که با کمدم بخونه", "{category} {budget}",
                    "حراج {category} داری؟", "یه {category} {color} {season} برای خرید پیشنهاد بده"],
    "try_on": ["این لباس رو روی من امتحان کن", "این ست رو تنم ببینم", "پرو کن ببینم بهم میاد", "{category} {color} رو روی آواتارم بپوشون", "ببینم این تیپ تنم چطوره"],
    "wishlist_add": ["این رو به علاقه‌مندی‌ها اضافه کن", "این {category} رو نشون کن برای بعد", "بذارش تو لیست خرید", "{category} {color} رو سیو کن بعدا بخرم"],
    "log_wear": ["امروز {item} پوشیدم", "این ست رو {date} پوشیدم ثبت کن", "امروز همینو پوشیدم", "ثبت کن دیروز {category} {color} تنم بود"],
    "laundry": ["{category} {color} رو دادم خشکشویی", "{item} تو لباسشوییه، پیشنهادش نده", "یادم بنداز {category} رو از خشکشویی بگیرم", "{category}م کثیفه"],
    "weather_query": ["هوای {date} چطوره", "{date} {place} بارون میاد؟", "هوا سرده؟", "دمای {date} چنده"],
    "prettify": ["عکس این لباس رو تمیز کن", "چروکای {category} رو صاف کن", "عکس رو خوشگل کن", "پس‌زمینه عکس {category} رو بردار"],
    "rediscover": ["چه لباسایی رو خیلی وقته نپوشیدم", "با {category} {color}م چیکار کنم", "لباسای استفاده نشده‌ام رو نشون بده", "یه راه جدید برای پوشیدن {item} بگو"],
    "help": ["چطور لباس اضافه کنم", "این برنامه چیکار می‌کنه", "کمک", "چطوری آواتار بسازم", "مشکل دارم با اپ", "اپ کار نمی‌کنه", "چطور {category} رو حذف کنم", "پشتیبانی", "راهنما", "چرا عکسم آپلود نمیشه", "حسابم رو چطور پاک کنم", "تنظیمات کجاست"],
}
T_EN = {
    "style_request": ["what should I wear to {occasion}", "outfit for {occasion} {date}", "style me for {occasion} with my {item}",
                      "what goes with my {color} {category}", "give me a {season} look for {occasion}", "outfit for {occasion} without {exclude}", "what to wear {date}"],
    "trip_plan": ["I'm going to {place} {date}, what should I pack", "packing list for {place}", "plan outfits for my trip to {place}"],
    "add_item": ["add this to my closet", "scan my clothes", "I bought a new {category}, add it", "import from my receipt"],
    "shop_search": ["find a {color} {category} {budget}", "I need a {season} {category} {budget}", "where can I buy a {color} {category}", "{category} on sale"],
    "try_on": ["try this on me", "show this look on my avatar", "how would this {category} look on me"],
    "wishlist_add": ["save this to my wishlist", "add this {category} to my wishlist"],
    "log_wear": ["I wore my {item} today", "log this outfit for {date}"],
    "laundry": ["my {color} {category} is at the dry cleaner", "{item} is in the wash"],
    "weather_query": ["what's the weather {date}", "will it rain in {place} {date}"],
    "prettify": ["clean up this photo", "remove the wrinkles from my {category}"],
    "rediscover": ["what haven't I worn in a while", "new ways to wear my {item}"],
    "help": ["how do I add clothes", "help", "how do I make an avatar"],
}
ITEM_FA = ["کت سرمه‌ای", "کفش مشکی", "شلوار جین", "مانتو کرم", "کتونی سفید", "پیراهن آبی", "شال زرشکی", "کیف قهوه‌ای", "پالتو طوسی"]
ITEM_EN = ["navy jacket", "black shoes", "white sneakers", "blue jeans", "cream coat"]
EXCL_FA = ["جین", "شلوار جین", "کتونی", "مشکی", "تی‌شرت", "دامن"]
EXCL_EN = ["jeans", "sneakers", "black", "t-shirts"]

TOKEN = re.compile(r"[\w‌؀-ۿ]+|[^\s\w]", re.UNICODE)


def tok(s):
    return TOKEN.findall(s)


def fill(template, lang):
    parts, tags = [], []
    for piece in re.split(r"(\{\w+\})", template):
        if not piece:
            continue
        m = re.fullmatch(r"\{(\w+)\}", piece)
        if not m:
            ts = tok(piece); parts += ts; tags += ["O"] * len(ts); continue
        slot = m.group(1)
        pool = (ITEM_FA if lang == "fa" else ITEM_EN) if slot == "item" else (EXCL_FA if lang == "fa" else EXCL_EN) if slot == "exclude" else F[f"{slot}_{lang}"]
        ts = tok(R.choice(pool)); parts += ts; tags += [f"B-{slot}"] + [f"I-{slot}"] * (len(ts) - 1)
    return parts, tags


def massive():
    MAP = {"weather_query": "weather_query", "calendar_set": "out_of_scope"}
    out = []
    for line in open(DATA / "massive/1.1/data/fa-IR.jsonl", encoding="utf-8"):
        r = json.loads(line)
        intent = MAP.get(r["intent"], "out_of_scope")
        parts, tags = [], []
        for piece in re.split(r"(\[[^\]]+\])", r["annot_utt"]):
            m = re.fullmatch(r"\[(\w+) : ([^\]]+)\]", piece.strip()) if piece.strip().startswith("[") else None
            if m:
                slot = {"date": "date", "time": "time", "place_name": "place", "weather_descriptor": "O"}.get(m.group(1), "O")
                ts = tok(m.group(2)); parts += ts
                tags += ["O"] * len(ts) if slot == "O" else [f"B-{slot}"] + [f"I-{slot}"] * (len(ts) - 1)
            else:
                ts = tok(piece); parts += ts; tags += ["O"] * len(ts)
        out.append(dict(text=r["utt"], intent=intent, tokens=parts, tags=tags, src="massive", part=r["partition"]))
    return out


def main():
    rows = []
    for lang, T, n in (("fa", T_FA, 40), ("en", T_EN, 20)):
        for intent, temps in T.items():
            for t in temps:
                for _ in range(n):
                    parts, tags = fill(t, lang)
                    rows.append(dict(text=" ".join(parts), intent=intent, tokens=parts, tags=tags, src=f"synthetic-{lang}"))
    # Unique sentences only, then split by template text so near-copies don't leak into the test set.
    seen = set(); uniq = []
    for r in rows:
        if r["text"] not in seen:
            seen.add(r["text"]); uniq.append(r)
    R.shuffle(uniq)
    m = massive()
    oos = [r for r in m if r["intent"] == "out_of_scope"]; R.shuffle(oos)
    weather = [r for r in m if r["intent"] == "weather_query"]; R.shuffle(weather)
    keep = weather[:150] + oos[: len(uniq) // 3]
    allr = uniq + keep
    R.shuffle(allr)
    n = len(allr); split = {"test": allr[: n // 10], "val": allr[n // 10: n // 10 + n // 20], "train": allr[n // 10 + n // 20:]}
    out = DATA / "b1"; out.mkdir(parents=True, exist_ok=True)
    for k, v in split.items():
        with open(out / f"{k}.jsonl", "w", encoding="utf-8") as f:
            for r in v:
                f.write(json.dumps(r, ensure_ascii=False) + "\n")
    meta = dict(intents=INTENTS, tags=["O"] + [f"{p}-{s}" for s in SLOTS for p in "BI"], sizes={k: len(v) for k, v in split.items()})
    (out / "meta.json").write_text(json.dumps(meta, ensure_ascii=False, indent=1))
    from collections import Counter
    log(f"b1 data {meta['sizes']} intents {Counter(r['intent'] for r in allr).most_common()}")


if __name__ == "__main__":
    main()
