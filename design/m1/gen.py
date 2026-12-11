# Generates the Poosha M1 design canvas: one .dc.html artboard per screen plus canvas.json.
import json, os, sys
from datetime import datetime, timezone

ROOT = os.path.join(os.path.dirname(__file__), "project")
BG, CARD, INK, MUTED, LINE = "#F5F0E8", "#FFFDF8", "#1A1612", "#6B6258", "#E6DED2"
TEAL, TEAL_SOFT, SAFF, SAFF_SOFT = "#1F4B4A", "#DCE7E5", "#A85512", "#F6E5D2"
W, H = 390, 844

# ---------- garments ----------
SIL = {
    "top": "M8 3 3 6l-2 5 5 2 2-3v11h8V10l2 3 5-2-2-5-5-3c-1 3-7 3-8 0z",
    "shirt": "M8 3 3 6l-2 5 5 2 2-3v11h8V10l2 3 5-2-2-5-5-3-2 4-2-4z",
    "bottom": "M6 2h12l1 20h-5l-2-12-2 12H5z",
    "dress": "M9 2h6l-1 5 5 15H5l5-15z",
    "layer": "M8 2 2 6v16h6V9l4 4 4-4v13h6V6l-6-4-4 4z",
    "shoes": "M2 15c3 0 5-3 6-7h4c0 3 2 5 6 5 2 0 4 1 4 4v2H2z",
    "bag": "M4 8h16l1 13H3zM8 8V5a4 4 0 0 1 8 0v3",
    "scarf": "M6 3h12l-2 6 3 12h-4l-2-9-2 9H7l3-12z",
}
G = {  # name, silhouette, fill
    "jacket": ("کت سرمه‌ای", "layer", "#22304F"),
    "trench": ("بارانی بژ", "layer", "#CDB590"),
    "shirt": ("پیراهن سفید", "shirt", "#F4F2EC"),
    "knit": ("بافت کرم", "top", "#E8DCC4"),
    "blouse": ("شومیز زیتونی", "top", "#6B6B3A"),
    "tee": ("تی‌شرت مشکی", "top", "#26221F"),
    "trousers": ("شلوار طوسی", "bottom", "#8C8A86"),
    "jeans": ("جین راسته", "bottom", "#3D5A80"),
    "black": ("شلوار مشکی", "bottom", "#2A2724"),
    "loafer": ("لوفر قهوه‌ای", "shoes", "#6F4E37"),
    "oxford": ("کفش چرم مشکی", "shoes", "#1E1C1A"),
    "sneaker": ("کتانی سفید", "shoes", "#F2F0EA"),
    "bag": ("کیف دوشی چرم", "bag", "#7A5236"),
    "cross": ("کیف کراس مشکی", "bag", "#2B2826"),
    "scarf": ("شال زرشکی", "scarf", "#7B1E2B"),
    "dress": ("پیراهن بلند سبز", "dress", "#2E5D4B"),
}
TINT = {"#F4F2EC": "#E9E4DA", "#F2F0EA": "#E9E4DA", "#E8DCC4": "#EFE7DA"}


def tile(key, w, h=None, label=False, badge="", radius=14):
    name, sil, fill = G[key]
    h = h or round(w * 4 / 3)
    bg = TINT.get(fill, "#EFE8DE")
    stroke = ' stroke="#00000026" stroke-width="0.4"' if fill in TINT else ""
    b = f'<span style="position: absolute; top: 6px; right: 6px; font-size: 10px; background: {CARD}; color: {INK}; border-radius: 6px; padding: 1px 6px">{badge}</span>' if badge else ""
    lab = f'<span style="font-size: 12px; color: {INK}; white-space: nowrap; overflow: hidden; text-overflow: ellipsis">{name}</span>' if label else ""
    return (f'<div style="display: flex; flex-direction: column; gap: 5px; min-width: 0">'
            f'<div style="position: relative; width: {w}px; height: {h}px; border-radius: {radius}px; background: {bg}; display: flex; align-items: center; justify-content: center">'
            f'<svg viewBox="0 0 24 24" width="{round(w*0.58)}" height="{round(w*0.58)}" role="img" aria-label="{name}"><path d="{SIL[sil]}" fill="{fill}"{stroke}></path></svg>{b}</div>{lab}</div>')


# ---------- icons (stroke) ----------
IC = {
    "home": "M3 10.5 12 3l9 7.5V21h-6v-7H9v7H3z",
    "hanger": "M12 7a2 2 0 1 1 2-2M12 7v2L3 16h18l-9-7",
    "spark": "M12 3l1.8 4.6L18.5 9l-4.7 1.4L12 15l-1.8-4.6L5.5 9l4.7-1.4zM19 15l.9 2.1L22 18l-2.1.9L19 21l-.9-2.1L16 18l2.1-.9z",
    "compass": "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15.5 8.5l-2 5-5 2 2-5z",
    "user": "M12 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM4 21v-1a8 8 0 0 1 16 0v1",
    "plus": "M12 5v14M5 12h14", "x": "M6 6l12 12M18 6 6 18", "back": "m9 5 7 7-7 7",
    "camera": "M3 7h4l2-3h6l2 3h4v14H3zM12 17a4 4 0 1 0 0-8 4 4 0 0 0 0 8",
    "search": "M10.5 18a7.5 7.5 0 1 0 0-15 7.5 7.5 0 0 0 0 15zm5.5-2 5 5",
    "heart": "M12 20 4 12a5 5 0 0 1 8-6 5 5 0 0 1 8 6z",
    "up": "M7 11v9H4v-9zm0 0 4-8c2 0 3 1 2 4l-1 3h6a2 2 0 0 1 2 2l-2 7a2 2 0 0 1-2 1H7",
    "down": "M17 13V4h3v9zm0 0-4 8c-2 0-3-1-2-4l1-3H6a2 2 0 0 1-2-2l2-7a2 2 0 0 1 2-1h9",
    "cloud": "M7 18h10a4 4 0 0 0 0-8 6 6 0 0 0-11.5 1.5A3.5 3.5 0 0 0 7 18z",
    "cal": "M4 5h16v16H4zM8 3v4m8-4v4M4 10h16", "plane": "m2 13 9 2 3 7 2-1-1-8 6-7c2-3 0-5-3-3l-7 6-8-1z",
    "bag": "M4 8h16l1 13H3zM8 8V5a4 4 0 0 1 8 0v3", "lock": "M6 11h12v10H6zM8 11V8a4 4 0 0 1 8 0v3",
    "send": "M20 4 3 11l7 3 3 7z", "mic": "M12 15a3 3 0 0 0 3-3V6a3 3 0 0 0-6 0v6a3 3 0 0 0 3 3zM6 11a6 6 0 0 0 12 0M12 17v4",
    "body": "M12 6a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 22l1-9-3-1 2-5h8l2 5-3 1 1 9",
    "gear": "M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM19 12l2-1-2-4-2 1-2-2V4h-4v2L9 7 7 6 5 10l2 1v2l-2 1 2 4 2-1 2 1v2h4v-2l2-1 2 1 2-4-2-1z",
    "check": "m5 12 5 5 9-10", "swap": "M4 7h15l-3-3M20 17H5l3 3", "tag": "M3 12V3h9l9 9-9 9zM8 8h.01",
    "receipt": "M5 3h14v18l-3-2-2 2-2-2-2 2-2-2-3 2zM9 8h6M9 12h6", "link": "M10 14a4 4 0 0 0 6 0l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6 0l-3 3a4 4 0 0 0 6 6l1-1",
    "selfie": "M7 3h10v18H7zM12 9a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM9 14c1-2 5-2 6 0",
    "bell": "M6 16V11a6 6 0 0 1 12 0v5l2 2H4zM10 21h4", "pin": "M12 21s7-6 7-12a7 7 0 0 0-14 0c0 6 7 12 7 12zM12 11a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
    "trophy": "M8 4h8v5a4 4 0 0 1-8 0zM8 6H4c0 3 2 5 4 5M16 6h4c0 3-2 5-4 5M12 13v4M8 21h8M9 17h6",
    "chat": "M4 5h16v11H9l-5 4z", "drop": "M12 3 6 13a6 6 0 0 0 12 0z", "filter": "M4 6h16M7 12h10M10 18h4",
}


def icon(n, s=22, color=None, sw=1.6):
    c = f' style="color: {color}"' if color else ""
    return f'<svg viewBox="0 0 24 24" width="{s}" height="{s}" fill="none" stroke="currentColor" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"{c}><path d="{IC[n]}"></path></svg>'


def tabbar(active):
    tabs = [("home", "امروز"), ("hanger", "کمد"), ("spark", "استایلیست"), ("compass", "کشف"), ("user", "من")]
    items = []
    for i, (ic, label) in enumerate(tabs):
        on = i == active
        if i == 2:
            items.append(f'<a href="Stylist.dc.html" aria-label="{label}" style="width: 54px; height: 54px; margin-top: -18px; border-radius: 27px; background: {INK}; color: {SAFF_SOFT}; display: flex; align-items: center; justify-content: center; box-shadow: 0 8px 20px #1A161240">{icon(ic, 24)}</a>')
            continue
        col = INK if on else "#8A8178"
        items.append(f'<a href="{["Today","Closet","","Discover","Profile"][i]}.dc.html" style="display: flex; flex-direction: column; align-items: center; gap: 3px; color: {col}; text-decoration: none; font-size: 11px; font-weight: {700 if on else 500}; width: 56px">{icon(ic, 22)}{label}</a>')
    return (f'<nav style="position: absolute; left: 0; right: 0; bottom: 0; height: 84px; background: {CARD}; border-top: 1px solid {LINE}; display: flex; justify-content: space-around; align-items: flex-start; padding-top: 10px; box-sizing: border-box">'
            + "".join(items) + "</nav>")


def chip(text, on=False, ic=None):
    st = f"background: {INK}; color: {BG}; border-color: {INK}" if on else f"background: {CARD}; color: {INK}; border-color: {LINE}"
    return f'<button style="flex: none; display: inline-flex; align-items: center; gap: 6px; height: 36px; padding: 0 14px; border-radius: 18px; border: 1px solid; {st}; font: inherit; font-size: 13.5px">{icon(ic, 16) if ic else ""}{text}</button>'


def btn(text, kind="primary", ic=None, grow=False, href=None):
    st = {"primary": f"background: {TEAL}; color: #fff; border: 0",
          "ink": f"background: {INK}; color: {BG}; border: 0",
          "ghost": f"background: #ECE5DA; color: {INK}; border: 0",
          "line": f"background: transparent; color: {INK}; border: 1px solid {LINE}"}[kind]
    g = "flex: 1;" if grow else ""
    inner = f'{icon(ic, 18) if ic else ""}{text}'
    base = f'{g} height: 48px; padding: 0 18px; border-radius: 14px; {st}; font: inherit; font-size: 15px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; gap: 8px; text-decoration: none; box-sizing: border-box'
    return f'<a href="{href}" style="{base}">{inner}</a>' if href else f'<button style="{base}">{inner}</button>'


def iconbtn(n, label, bg=CARD, color=INK, size=40):
    return f'<button aria-label="{label}" style="width: {size}px; height: {size}px; border-radius: {size//2}px; border: 1px solid {LINE}; background: {bg}; color: {color}; display: inline-flex; align-items: center; justify-content: center; padding: 0">{icon(n, 20)}</button>'


def page(title, body, tab=None, w=W, h=H, bg=BG):
    tb = tabbar(tab) if tab is not None else ""
    return f'''<!doctype html>
<html lang="fa" dir="rtl">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;500;600;700;800;900&amp;display=swap">
<style>
body{{margin:0}}
a{{color:{TEAL}}}a:hover{{color:{INK}}}
h1,h2,h3,p{{margin:0}}
</style>
</helmet>
<div dir="rtl" style="position: relative; width: {w}px; height: {h}px; overflow: hidden; background: {bg}; color: {INK}; font-family: Vazirmatn, Tahoma, sans-serif; font-size: 15px; line-height: 1.6; box-sizing: border-box">
{body}
{tb}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''


def header(title, sub=None, right=""):
    s = f'<p style="font-size: 13px; color: {MUTED}">{sub}</p>' if sub else ""
    return f'<header style="display: flex; align-items: flex-end; justify-content: space-between; padding: 54px 20px 12px"><div><h1 style="font-size: 30px; font-weight: 900; letter-spacing: -0.5px; line-height: 1.15">{title}</h1>{s}</div><div style="display: flex; gap: 8px">{right}</div></header>'


def row(*items, gap=8, style=""):
    return f'<div style="display: flex; gap: {gap}px; align-items: center; {style}">' + "".join(items) + "</div>"


def scroller(*items, pad=20, gap=8):
    return f'<div style="display: flex; gap: {gap}px; overflow-x: auto; padding: 0 {pad}px; scrollbar-width: none">' + "".join(items) + "</div>"


SCREENS = {}


def screen(path, title):
    def deco(f):
        SCREENS[path] = (title, f)
        return f
    return deco


# ================= ONBOARDING =================
@screen("Main.dc.html", "خوش‌آمد")
def welcome():
    collage = [("jacket", 112, -6, 30), ("shirt", 96, 128, 10), ("trousers", 96, 236, 46), ("loafer", 92, 40, 196), ("scarf", 80, 150, 172), ("bag", 92, 252, 210)]
    tiles = "".join(f'<div style="position: absolute; right: {x}px; top: {y}px; transform: rotate({[-4,3,-2,5,-6,2][i]}deg); box-shadow: 0 10px 24px #1A161218; border-radius: 16px">{tile(k, w_, radius=16)}</div>' for i, (k, w_, x, y) in enumerate(collage))
    body = f'''
<div style="position: absolute; inset: 0 0 auto 0; height: 420px; background: {SAFF_SOFT}"></div>
<div style="position: absolute; top: 58px; right: 24px; left: 24px; display: flex; justify-content: space-between; align-items: center">
<span style="font-size: 28px; font-weight: 900; letter-spacing: -1px">پوشا</span>
<a href="SignIn.dc.html" style="font-size: 14px; font-weight: 600; color: {INK}; text-decoration: none">ورود</a>
</div>
<div style="position: absolute; top: 120px; right: 10px; width: 370px; height: 330px">{tiles}</div>
<div style="position: absolute; top: 478px; right: 24px; left: 24px; display: flex; flex-direction: column; gap: 14px">
<h1 style="font-size: 34px; font-weight: 900; line-height: 1.2; letter-spacing: -0.8px">از لباس‌هایی که داری، بیشتر بپوش.</h1>
<p style="font-size: 16px; color: {MUTED}">کمدت را دیجیتال کن، هر روز استایل تازه بگیر و سفرهایت را بی‌دغدغه ببند. همه با هوش مصنوعی رایگان و فارسی.</p>
</div>
<div style="position: absolute; bottom: 40px; right: 24px; left: 24px; display: flex; flex-direction: column; gap: 10px">
{btn("شروع کنیم — ۲ دقیقه", "ink", href="Quiz.dc.html")}
<p style="text-align: center; font-size: 12px; color: {MUTED}">با ادامه، <a href="#" style="color: {INK}">شرایط</a> و <a href="#" style="color: {INK}">حریم خصوصی</a> را می‌پذیری.</p>
</div>'''
    return body


@screen("Quiz.dc.html", "سؤال‌های شروع")
def quiz():
    opts = [("cal", "برنامه‌ریزی بهتر لباس‌ها", True), ("bag", "حرفه‌ای‌تر در محل کار", True), ("hanger", "بیشتر پوشیدن لباس‌هایی که دارم", True), ("spark", "پیدا کردن سبک تازه", False), ("tag", "خرید آگاهانه‌تر", False), ("plane", "بستن چمدان سفر", False)]
    cards = "".join(
        f'<button style="display: flex; align-items: center; gap: 12px; height: 60px; padding: 0 16px; border-radius: 16px; font: inherit; font-size: 15px; text-align: right; {"background: " + INK + "; color: " + BG + "; border: 0" if on else "background: " + CARD + "; color: " + INK + "; border: 1px solid " + LINE}">'
        f'{icon(ic, 22)}<span style="flex: 1">{t}</span>{icon("check", 20) if on else ""}</button>' for ic, t, on in opts)
    steps = "".join(f'<span style="flex: 1; height: 4px; border-radius: 2px; background: {INK if i < 2 else LINE}"></span>' for i in range(6))
    return f'''
<div style="padding: 56px 24px 0; display: flex; flex-direction: column; gap: 18px">
<div style="display: flex; align-items: center; gap: 12px">{iconbtn("back", "قبلی")}<div style="flex: 1; display: flex; gap: 4px">{steps}</div><span style="font-size: 13px; color: {MUTED}">۲ از ۶</span></div>
<div><h1 style="font-size: 28px; font-weight: 900; line-height: 1.25">پوشا قرار است در چه چیزی کمکت کند؟</h1><p style="color: {MUTED}; margin-top: 6px">هر چند تا که می‌خواهی انتخاب کن. بعداً در نمایه عوضش می‌کنی.</p></div>
<div style="display: flex; flex-direction: column; gap: 10px">{cards}</div>
</div>
<div style="position: absolute; bottom: 36px; right: 24px; left: 24px; display: flex; gap: 10px">{btn("ادامه", "ink", grow=True, href="SignIn.dc.html")}{btn("رد کن", "line")}</div>'''


@screen("SignIn.dc.html", "ورود")
def signin():
    boxes = "".join(f'<div style="width: 46px; height: 56px; border-radius: 12px; background: {CARD}; border: {"2px solid " + TEAL if i == 3 else "1px solid " + LINE}; display: flex; align-items: center; justify-content: center; font-size: 24px; font-weight: 700">{d}</div>' for i, d in enumerate("۴۸۲   "))
    return f'''
<div style="padding: 56px 24px 0; display: flex; flex-direction: column; gap: 22px">
{iconbtn("back", "قبلی")}
<div><h1 style="font-size: 28px; font-weight: 900; line-height: 1.25">کمدت را امن نگه داریم</h1><p style="color: {MUTED}; margin-top: 6px">با شماره موبایل یا ایمیل وارد شو تا کمدت روی همه‌ی دستگاه‌ها باشد.</p></div>
<label style="display: flex; flex-direction: column; gap: 6px"><span style="font-size: 13px; color: {MUTED}">شماره موبایل</span>
<div style="display: flex; align-items: center; height: 56px; border-radius: 14px; background: {CARD}; border: 1px solid {LINE}; padding: 0 14px; gap: 10px" dir="ltr"><span style="color: {MUTED}">+98</span><input value="912 345 6789" aria-label="شماره موبایل" style="flex: 1; border: 0; background: transparent; font: inherit; font-size: 17px; outline: none"></div></label>
<div style="display: flex; flex-direction: column; gap: 8px"><span style="font-size: 13px; color: {MUTED}">کد ۶ رقمی پیامک‌شده</span><div dir="ltr" style="display: flex; gap: 8px; justify-content: center">{boxes}</div>
<p style="font-size: 13px; color: {MUTED}; text-align: center">ارسال دوباره تا ۰:۴۲</p></div>
{btn("ورود", "ink", href="Today.dc.html")}
<div style="display: flex; align-items: center; gap: 12px; color: {MUTED}; font-size: 13px"><span style="flex: 1; height: 1px; background: {LINE}"></span>یا<span style="flex: 1; height: 1px; background: {LINE}"></span></div>
<div style="display: flex; flex-direction: column; gap: 10px">{btn("ادامه با گوگل", "line")}{btn("ادامه با اپل", "line")}{btn("ادامه با ایمیل", "line")}</div>
<p style="font-size: 12px; color: {MUTED}; text-align: center">بدون حساب هم می‌توانی شروع کنی؛ همه‌چیز روی همین گوشی می‌ماند.</p>
</div>'''


# ================= DAILY =================
@screen("Today.dc.html", "امروز")
def today():
    friends = [("س", "سارا", SAFF_SOFT), ("م", "مهسا", TEAL_SOFT), ("ن", "نیما", "#EADFF0"), ("ر", "رها", "#E3EBD8"), ("آ", "آرین", SAFF_SOFT)]
    fr = "".join(f'<div style="display: flex; flex-direction: column; align-items: center; gap: 4px; flex: none; width: 58px"><div style="width: 54px; height: 54px; border-radius: 27px; padding: 2px; border: 2px solid {SAFF}; box-sizing: border-box"><div style="width: 100%; height: 100%; border-radius: 50%; background: {c}; display: flex; align-items: center; justify-content: center; font-weight: 800">{a}</div></div><span style="font-size: 11px; color: {MUTED}">{n}</span></div>' for a, n, c in friends)
    look = f'''
<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px">
<div style="grid-row: span 2">{tile("jacket", 108, 236)}</div>{tile("shirt", 108, 114)}{tile("trousers", 108, 114)}{tile("oxford", 108, 114)}{tile("bag", 108, 114)}
</div>'''
    return f'''
<div style="padding: 52px 20px 0; display: flex; justify-content: space-between; align-items: center">
<div><p style="font-size: 13px; color: {MUTED}">پنجشنبه ۲۰ آذر</p><h1 style="font-size: 26px; font-weight: 900; line-height: 1.2">صبح بخیر، نیلوفر</h1></div>
<div style="display: flex; align-items: center; gap: 6px; height: 36px; padding: 0 12px; border-radius: 18px; background: {CARD}; border: 1px solid {LINE}; font-size: 13px">{icon("cloud", 18)} تهران ۹° · ابری</div>
</div>
<div style="margin-top: 14px">{scroller(fr, gap=6)}</div>
<section style="margin: 14px 16px 0; background: {CARD}; border-radius: 24px; padding: 16px; box-shadow: 0 1px 2px #1A16120D, 0 10px 30px #1A16120F">
<div style="display: flex; justify-content: space-between; align-items: center; margin-bottom: 12px">
<div><p style="font-size: 12px; color: {SAFF}; font-weight: 700">استایل امروز · جلسه‌ی ساعت ۱۰</p><h2 style="font-size: 19px; font-weight: 800">یک روز حرفه‌ای و گرم</h2></div>
<span style="font-size: 11px; background: {TEAL_SOFT}; color: {TEAL}; border-radius: 10px; padding: 2px 8px">هوش مصنوعی</span></div>
{look}
<p style="font-size: 13.5px; color: {MUTED}; margin-top: 10px">کت سرمه‌ای روی پیراهن سفید برای هوای ابری؛ کیف قهوه‌ای گرمای ترکیب را بالا می‌برد.</p>
<div style="display: flex; gap: 8px; margin-top: 12px">{btn("پوشیدمش", "primary", ic="check", grow=True)}{iconbtn("body", "روی آواتار", size=48)}{iconbtn("up", "پسندیدم", size=48)}{iconbtn("down", "نپسندیدم", size=48)}</div>
</section>
<div style="display: flex; justify-content: center; gap: 6px; margin-top: 12px"><span style="width: 18px; height: 6px; border-radius: 3px; background: {INK}"></span><span style="width: 6px; height: 6px; border-radius: 3px; background: {LINE}"></span><span style="width: 6px; height: 6px; border-radius: 3px; background: {LINE}"></span></div>'''


@screen("Closet.dc.html", "کمد")
def closet():
    keys = [("jacket", "۱۲"), ("trench", "۴"), ("shirt", "۲۱"), ("knit", "۹"), ("blouse", "۰"), ("tee", "۳۰"), ("trousers", "۱۵"), ("jeans", "۲۶"), ("loafer", "۸")]
    grid = "".join(tile(k, 110, 138, label=True, badge=f"{n} بار") for k, n in keys)
    seg = "".join(f'<button style="flex: 1; height: 36px; border-radius: 10px; border: 0; font: inherit; font-size: 14px; {"background: " + CARD + "; font-weight: 700; box-shadow: 0 1px 3px #1A161214" if i == 0 else "background: transparent; color: " + MUTED}">{t}</button>' for i, t in enumerate(["لباس‌ها", "استایل‌ها", "لوک‌بوک‌ها"]))
    return f'''
{header("کمد", "۸۶ لباس · ۲۴ استایل", iconbtn("search", "جستجو") + iconbtn("filter", "مرتب‌سازی"))}
<div style="margin: 0 20px; display: flex; background: #ECE5DA; border-radius: 12px; padding: 3px">{seg}</div>
<div style="margin-top: 12px">{scroller(chip("همه ۸۶", True), chip("بالاتنه ۲۸"), chip("پایین‌تنه ۱۶"), chip("رویه ۹"), chip("کفش ۱۲"), chip("کیف ۸"))}</div>
<div style="display: flex; justify-content: space-between; align-items: center; margin: 10px 20px 8px; font-size: 13px"><span style="color: {MUTED}">مرتب: پرپوش‌ترین</span><a href="#" style="font-weight: 600">انتخاب چندتایی</a></div>
<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 10px; padding: 0 20px">{grid}</div>
<a href="Scan.dc.html" aria-label="افزودن لباس" style="position: absolute; left: 20px; bottom: 100px; width: 60px; height: 60px; border-radius: 30px; background: {TEAL}; color: #fff; display: flex; align-items: center; justify-content: center; box-shadow: 0 10px 24px #1F4B4A55">{icon("plus", 28)}</a>'''


@screen("Item.dc.html", "جزئیات لباس")
def item():
    tags = "".join(f'<span style="font-size: 13px; padding: 4px 12px; border-radius: 14px; background: {CARD}; border: 1px solid {LINE}">{t}</span>' for t in ["رویه", "سرمه‌ای", "پاییز و زمستان", "رسمی", "اداری", "مهمانی"])
    stats = "".join(f'<div style="flex: 1; background: {CARD}; border-radius: 16px; padding: 12px; text-align: center"><b style="display: block; font-size: 20px; font-weight: 800">{a}</b><span style="font-size: 12px; color: {MUTED}">{b}</span></div>' for a, b in [("۱۲", "بار پوشیده"), ("۴ روز", "از آخرین بار"), ("۲۰۸ هزار", "تومان هر بار")])
    pairs = "".join(tile(k, 76) for k in ["shirt", "trousers", "oxford", "knit"])
    return f'''
<div style="position: relative; height: 330px; background: #E9E1D5; display: flex; align-items: center; justify-content: center">
<svg viewBox="0 0 24 24" width="200" height="200" role="img" aria-label="کت سرمه‌ای"><path d="{SIL["layer"]}" fill="#22304F"></path></svg>
<div style="position: absolute; top: 52px; right: 16px; left: 16px; display: flex; justify-content: space-between">{iconbtn("back", "بازگشت")}<div style="display: flex; gap: 8px">{iconbtn("heart", "علاقه‌مندی")}{iconbtn("gear", "ویرایش")}</div></div>
<span style="position: absolute; bottom: 14px; right: 16px; font-size: 11px; background: {CARD}; border-radius: 8px; padding: 2px 8px">عکس تمیزشده با هوش مصنوعی</span>
</div>
<div style="padding: 16px 20px; display: flex; flex-direction: column; gap: 14px">
<div><h1 style="font-size: 24px; font-weight: 900">کت سرمه‌ای</h1><p style="font-size: 13px; color: {MUTED}">زارا · خرید ۱۴۰۳ · ۲٬۵۰۰٬۰۰۰ تومان</p></div>
<div style="display: flex; flex-wrap: wrap; gap: 6px">{tags}</div>
<div style="display: flex; gap: 8px">{stats}</div>
<div><p style="font-size: 13px; color: {MUTED}; margin-bottom: 8px">بیشتر با این‌ها پوشیده‌ای</p><div style="display: flex; gap: 8px">{pairs}</div></div>
<div style="display: flex; gap: 8px">{btn("استایل با این", "ink", ic="spark", grow=True, href="Stylist.dc.html")}{btn("روی آواتار", "line", ic="body")}</div>
</div>'''


@screen("Scan.dc.html", "اسکن کمد")
def scan():
    modes = "".join(f'<span style="font-size: 13px; padding: 6px 12px; border-radius: 14px; {"background: #fff; color: " + INK + "; font-weight: 700" if i == 0 else "color: #F5F0E8B3"}">{t}</span>' for i, t in enumerate(["اسکن زنده", "عکس", "سلفی", "لینک", "رسید"]))
    thumbs = "".join(f'<div style="position: relative">{tile(k, 52, 64, radius=10)}{"" if i < 3 else f"<span style=\"position: absolute; inset: 0; border-radius: 10px; background: #1A161299; color: #fff; font-size: 10px; display: flex; align-items: center; justify-content: center\">در حال تمیزکاری</span>"}</div>' for i, k in enumerate(["shirt", "jeans", "knit", "loafer", "scarf"]))
    return f'''
<div style="position: absolute; inset: 0; background: linear-gradient(180deg, #2B2622 0%, #3A332D 55%, #241F1B 100%)"></div>
<div style="position: absolute; top: 210px; right: 70px; width: 250px; height: 300px; display: flex; align-items: center; justify-content: center; opacity: .9"><svg viewBox="0 0 24 24" width="210" height="210" aria-hidden="true"><path d="{SIL["top"]}" fill="#6B6B3A"></path></svg></div>
<div style="position: absolute; top: 190px; right: 60px; width: 270px; height: 330px; border: 3px solid {SAFF_SOFT}; border-radius: 28px"></div>
<span style="position: absolute; top: 176px; right: 150px; background: {SAFF_SOFT}; color: {INK}; font-size: 12px; font-weight: 700; padding: 3px 10px; border-radius: 10px">شومیز زیتونی · بالاتنه</span>
<div style="position: absolute; top: 52px; right: 16px; left: 16px; display: flex; justify-content: space-between; align-items: center; color: #fff">
{iconbtn("x", "بستن", bg="#FFFFFF1F", color="#fff")}
<div style="text-align: center"><b style="font-size: 22px; font-weight: 900">۲۷</b><p style="font-size: 12px; opacity: .8">لباس اسکن شد · ۳:۱۲</p></div>
{iconbtn("check", "پایان", bg=SAFF_SOFT, color=INK)}
</div>
<p style="position: absolute; top: 540px; right: 30px; left: 30px; text-align: center; color: #F5F0E8; font-size: 15px">لباس بعدی را جلوی دوربین بگیر؛ خودکار ثبت می‌شود.</p>
<div style="position: absolute; bottom: 150px; right: 20px; left: 20px; display: flex; gap: 8px">{thumbs}</div>
<div style="position: absolute; bottom: 40px; right: 0; left: 0; display: flex; flex-direction: column; align-items: center; gap: 18px">
<div style="display: flex; gap: 4px">{modes}</div>
<a href="Review.dc.html" aria-label="توقف اسکن" style="width: 72px; height: 72px; border-radius: 36px; border: 4px solid #fff; display: flex; align-items: center; justify-content: center"><span style="width: 28px; height: 28px; border-radius: 6px; background: #E0563B"></span></a>
</div>'''


@screen("Review.dc.html", "تأیید لباس‌ها")
def review():
    rows = []
    for k, cat, color, season, warn in [("shirt", "بالاتنه", "سفید", "همه فصل", False), ("jeans", "پایین‌تنه", "آبی جین", "همه فصل", False), ("knit", "بالاتنه", "کرم", "زمستان", True), ("loafer", "کفش", "قهوه‌ای", "همه فصل", False)]:
        name = G[k][0]
        w = f'<span style="font-size: 11px; color: {SAFF}; font-weight: 700">مطمئن نیستیم — بررسی کن</span>' if warn else ""
        chips = "".join(f'<span style="font-size: 12px; padding: 2px 10px; border-radius: 10px; background: {BG}; border: 1px solid {LINE}">{t}</span>' for t in [cat, color, season])
        rows.append(f'<div style="display: flex; gap: 12px; align-items: center; background: {CARD}; border-radius: 18px; padding: 10px; {"outline: 2px solid " + SAFF_SOFT if warn else ""}">{tile(k, 76, 92)}<div style="flex: 1; display: flex; flex-direction: column; gap: 6px; min-width: 0"><b style="font-size: 15px">{name}</b><div style="display: flex; flex-wrap: wrap; gap: 4px">{chips}</div>{w}</div>{iconbtn("gear", "ویرایش", size=36)}</div>')
    return f'''
{header("۲۷ لباس آماده‌اند", "پس‌زمینه حذف و برچسب‌ها خودکار زده شد. یک نگاه بینداز.", "")}
<div style="padding: 0 20px; display: flex; flex-direction: column; gap: 10px">
<div style="display: flex; gap: 10px; align-items: center; background: {TEAL_SOFT}; border-radius: 16px; padding: 10px 12px; font-size: 13px; color: {TEAL}">{icon("spark", 18)}<span style="flex: 1">۲۴ مورد آماده · ۳ مورد نیاز به بررسی</span><a href="#" style="font-weight: 700">فقط این‌ها</a></div>
{"".join(rows)}
</div>
<div style="position: absolute; bottom: 30px; right: 20px; left: 20px; display: flex; gap: 10px">{btn("ذخیره‌ی همه در کمد", "ink", grow=True, href="Closet.dc.html")}</div>'''


# ================= STYLE =================
@screen("Stylist.dc.html", "استایلیست")
def stylist():
    look = "".join(tile(k, 66) for k in ["jacket", "shirt", "black", "oxford"])
    locked = "".join(f'<span style="display: inline-flex; align-items: center; gap: 4px; font-size: 12px; padding: 3px 10px; border-radius: 12px; background: {c}">{icon(i, 14)}{t}</span>' for i, t, c in [("lock", "کت سرمه‌ای", TEAL_SOFT), ("lock", "کفش چرم مشکی", TEAL_SOFT), ("x", "بدون جین", "#F3DDD8")])
    seg = "".join(f'<button style="flex: 1; height: 34px; border-radius: 10px; border: 0; font: inherit; font-size: 13.5px; {"background: " + CARD + "; font-weight: 700" if i == 0 else "background: transparent; color: " + MUTED}">{t}</button>' for i, t in enumerate(["از کمد من", "خرید"]))
    return f'''
<div style="padding: 52px 20px 10px; display: flex; justify-content: space-between; align-items: center"><h1 style="font-size: 26px; font-weight: 900">استایلیست</h1><div style="width: 170px; display: flex; background: #ECE5DA; border-radius: 12px; padding: 3px">{seg}</div></div>
<div style="padding: 0 16px; display: flex; flex-direction: column; gap: 12px">
<div style="align-self: flex-start; max-width: 270px; background: {INK}; color: {BG}; padding: 10px 14px; border-radius: 18px 18px 18px 4px; font-size: 14.5px">برای جلسه‌ی فردا یه چیز جدی ولی گرم. کت سرمه‌ای و کفش مشکی حتماً باشه، جین نه.</div>
<div style="align-self: flex-end; width: 330px; background: {CARD}; border-radius: 18px 18px 4px 18px; padding: 12px; box-shadow: 0 1px 2px #1A16120D">
<div style="display: flex; flex-wrap: wrap; gap: 6px; margin-bottom: 10px">{locked}</div>
<p style="font-size: 14px; margin-bottom: 10px">سه پیشنهاد از کمد خودت ساختم. این یکی برای هوای ۹ درجه‌ی فردا بهترین است:</p>
<div style="display: flex; gap: 6px">{look}</div>
<p style="font-size: 13px; color: {MUTED}; margin-top: 8px">شلوار مشکی خط کت را بلندتر نشان می‌دهد؛ پیراهن سفید ترکیب را روشن نگه می‌دارد.</p>
<div style="display: flex; gap: 6px; margin-top: 10px">{btn("ذخیره", "ink", grow=True)}{btn("آواتار", "line", ic="body", href="Avatar.dc.html")}{btn("بعدی ۲/۳", "ghost")}</div>
</div>
</div>
<div style="position: absolute; bottom: 96px; right: 0; left: 0; display: flex; flex-direction: column; gap: 8px">
{scroller(chip("مهمانی عروسی پاییزی"), chip("کافه با دوستان"), chip("سفر کاری ۳ روزه"), chip("با بارانی بژ"))}
<div style="margin: 0 16px; display: flex; align-items: center; gap: 8px; height: 54px; background: {CARD}; border: 1px solid {LINE}; border-radius: 27px; padding: 0 6px 0 16px"><input aria-label="پیام به استایلیست" placeholder="از استایلیست بپرس…" style="flex: 1; border: 0; background: transparent; font: inherit; outline: none"><button aria-label="صدا" style="border: 0; background: transparent; color: {MUTED}; padding: 6px">{icon("mic", 22)}</button><button aria-label="بفرست" style="width: 42px; height: 42px; border-radius: 21px; border: 0; background: {TEAL}; color: #fff; display: flex; align-items: center; justify-content: center">{icon("send", 20)}</button></div>
</div>'''


@screen("Avatar.dc.html", "پرو روی آواتار")
def avatar():
    # simple illustrated avatar wearing the look
    fig = f'''<svg viewBox="0 0 200 420" width="210" height="440" role="img" aria-label="آواتار با کت سرمه‌ای، پیراهن سفید، شلوار مشکی و کفش مشکی">
<ellipse cx="100" cy="410" rx="70" ry="8" fill="#1A161214"></ellipse>
<circle cx="100" cy="46" r="26" fill="#D9A982"></circle><path d="M74 42c2-22 50-26 52 2-8-8-20-12-52-2z" fill="#3A2A20"></path>
<rect x="92" y="68" width="16" height="12" fill="#D9A982"></rect>
<path d="M66 84h68l10 112H56z" fill="#F4F2EC" stroke="#00000020"></path>
<path d="M62 82l30-4 8 40 8-40 30 4 12 128h-36l-14-60-14 60H50z" fill="#22304F"></path>
<path d="M58 92 40 200h14l14-90zM142 92l18 108h-14l-14-90z" fill="#22304F"></path>
<circle cx="47" cy="206" r="8" fill="#D9A982"></circle><circle cx="153" cy="206" r="8" fill="#D9A982"></circle>
<path d="M66 208h68l-4 182h-24l-6-150-6 150H70z" fill="#2A2724"></path>
<path d="M62 390h40v12H56c0-6 2-10 6-12zM98 390h40c4 2 6 6 6 12H98z" fill="#1E1C1A"></path>
</svg>'''
    rail = "".join(f'<div style="display: flex; flex-direction: column; align-items: center; gap: 4px">{tile(k, 62, 72, radius=12)}<span style="font-size: 11px; color: {MUTED}">{t}</span></div>' for k, t in [("jacket", "رویه"), ("shirt", "بالاتنه"), ("black", "پایین‌تنه"), ("oxford", "کفش")])
    poses = "".join(f'<span style="font-size: 12px; padding: 4px 12px; border-radius: 12px; {"background: " + INK + "; color: " + BG if i == 0 else "background: " + CARD}">{t}</span>' for i, t in enumerate(["ایستاده", "در حال راه رفتن", "نشسته"]))
    return f'''
<div style="position: absolute; inset: 0 0 auto 0; height: 560px; background: linear-gradient(180deg, #EFE6DA 0%, #E5D9C8 100%)"></div>
<div style="position: absolute; top: 52px; right: 16px; left: 16px; display: flex; justify-content: space-between; align-items: center">{iconbtn("back", "بازگشت")}<b style="font-size: 16px">پرو روی آواتار</b>{iconbtn("gear", "تنظیم آواتار")}</div>
<div style="position: absolute; top: 106px; right: 0; left: 0; display: flex; justify-content: center">{fig}</div>
<div style="position: absolute; top: 520px; right: 0; left: 0; display: flex; justify-content: center; gap: 6px">{poses}</div>
<div style="position: absolute; top: 572px; right: 0; left: 0; bottom: 0; background: {CARD}; border-radius: 26px 26px 0 0; padding: 16px 20px; display: flex; flex-direction: column; gap: 12px; box-shadow: 0 -6px 20px #1A16120F">
<div style="display: flex; justify-content: space-between; align-items: center"><b style="font-size: 16px">یک روز حرفه‌ای</b><span style="font-size: 12px; color: {MUTED}">برای تعویض، روی هر تکه بزن {icon("swap", 14)}</span></div>
<div style="display: flex; gap: 10px">{rail}</div>
<div style="display: flex; gap: 8px">{btn("ذخیره در استایل‌ها", "ink", grow=True)}{btn("برنامه‌ی فردا", "line", ic="cal")}</div>
</div>'''


@screen("Calendar.dc.html", "تقویم")
def calendar():
    days = ["ش", "ی", "د", "س", "چ", "پ", "ج"]
    head = "".join(f'<span style="text-align: center; font-size: 12px; color: {MUTED}">{d}</span>' for d in days)
    fa = lambda n: "".join("۰۱۲۳۴۵۶۷۸۹"[int(c)] for c in str(n))
    worn = {2: "#22304F", 3: "#3D5A80", 5: "#6B6B3A", 6: "#26221F", 9: "#22304F", 10: "#7B1E2B", 12: "#CDB590", 13: "#3D5A80", 16: "#2E5D4B", 17: "#22304F", 19: "#26221F"}
    planned = {21: "#22304F", 23: "#CDB590", 26: "#7B1E2B"}
    cells = []
    for i in range(30):
        d = i + 1
        today = d == 20
        dot = worn.get(d) or planned.get(d)
        mark = f'<span style="width: 26px; height: 20px; border-radius: 6px; background: {dot}; {"opacity: .35; border: 1px dashed " + INK if d in planned else ""}"></span>' if dot else '<span style="height: 20px"></span>'
        cells.append(f'<div style="display: flex; flex-direction: column; align-items: center; gap: 3px; padding: 5px 0; border-radius: 12px; {"background: " + INK + "; color: " + BG if today else ""}"><span style="font-size: 13px; font-weight: {800 if today else 500}">{fa(d)}</span>{mark}</div>')
    grid = "".join(cells)
    insights = "".join(f'<div style="flex: 1; background: {CARD}; border-radius: 16px; padding: 10px; display: flex; gap: 8px; align-items: center">{tile(k, 40, 48, radius=8)}<div><span style="font-size: 11px; color: {MUTED}">{t}</span><b style="display: block; font-size: 13px">{G[k][0]}</b><span style="font-size: 11px; color: {MUTED}">{n}</span></div></div>' for k, t, n in [("jacket", "پرپوش‌ترین", "۵ بار"), ("blouse", "نپوشیده", "۹۰ روز")])
    return f'''
{header("تقویم", "آذر ۱۴۰۵ · ۱۱ روز ثبت‌شده", iconbtn("plane", "سفرها") + iconbtn("plus", "ثبت پوشش"))}
<div style="margin: 0 16px; background: {CARD}; border-radius: 22px; padding: 12px">
<div style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 2px; margin-bottom: 4px">{head}</div>
<div style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 2px">{grid}</div>
<div style="display: flex; gap: 14px; font-size: 11px; color: {MUTED}; margin-top: 8px"><span>■ پوشیده شد</span><span style="opacity: .6">▢ برنامه‌ریزی‌شده</span></div>
</div>
<div style="margin: 12px 16px 0; display: flex; gap: 8px">{insights}</div>
<div style="margin: 12px 16px 0; background: {CARD}; border-radius: 18px; padding: 12px; display: flex; gap: 10px; align-items: center">
<div style="text-align: center; width: 46px"><b style="font-size: 20px; display: block">۲۱</b><span style="font-size: 11px; color: {MUTED}">جمعه</span></div>
<div style="flex: 1"><b style="font-size: 14px">ناهار خانوادگی</b><p style="font-size: 12px; color: {MUTED}">برنامه‌ریزی‌شده · ۱۲° آفتابی</p></div>
<div style="display: flex; gap: 4px">{tile("knit", 34, 42, radius=8)}{tile("trousers", 34, 42, radius=8)}{tile("loafer", 34, 42, radius=8)}</div>
</div>'''


@screen("Trip.dc.html", "سفر")
def trip():
    events = [("پنجشنبه ۲۷ آذر", "پرواز تهران ← استانبول", "plane", "۱۱°", ["knit", "jeans", "sneaker"]),
              ("پنجشنبه عصر", "شام در کاراکوی", "pin", "۸° · باران", ["jacket", "black", "oxford"]),
              ("جمعه صبح", "موزه و پیاده‌روی", "pin", "۱۰°", ["trench", "shirt", "sneaker"]),
              ("شنبه", "بالن کاپادوکیه · طلوع", "cloud", "۲°", ["knit", "trousers", "loafer"])]
    rows = "".join(
        f'<div style="display: flex; gap: 12px"><div style="display: flex; flex-direction: column; align-items: center"><span style="width: 32px; height: 32px; border-radius: 16px; background: {SAFF_SOFT}; color: {SAFF}; display: flex; align-items: center; justify-content: center">{icon(ic, 16)}</span><span style="flex: 1; width: 2px; background: {LINE}"></span></div>'
        f'<div style="flex: 1; padding-bottom: 14px"><p style="font-size: 11.5px; color: {MUTED}">{when} · {wx}</p><b style="font-size: 14.5px">{t}</b><div style="display: flex; gap: 5px; margin-top: 6px">{"".join(tile(k, 44, 52, radius=8) for k in ks)}</div></div></div>'
        for when, t, ic, wx, ks in events)
    return f'''
<div style="position: absolute; inset: 0 0 auto 0; height: 230px; background: {TEAL}"></div>
<div style="position: relative; padding: 52px 20px 0; color: #fff">
<div style="display: flex; justify-content: space-between">{iconbtn("back", "بازگشت", bg="#FFFFFF22", color="#fff")}{iconbtn("gear", "ویرایش سفر", bg="#FFFFFF22", color="#fff")}</div>
<h1 style="font-size: 28px; font-weight: 900; margin-top: 14px">استانبول و کاپادوکیه</h1>
<p style="font-size: 13px; opacity: .85">۲۷ آذر تا ۲ دی · ۶ روز · ۹ برنامه</p>
<div style="display: flex; gap: 8px; margin-top: 14px">
<div style="flex: 1; background: #FFFFFF1F; border-radius: 14px; padding: 8px 12px"><span style="font-size: 11px; opacity: .8">چمدان</span><b style="display: block">۱۴ از ۱۸ تکه</b></div>
<div style="flex: 1; background: #FFFFFF1F; border-radius: 14px; padding: 8px 12px"><span style="font-size: 11px; opacity: .8">هوا</span><b style="display: block">۲° تا ۱۳°</b></div>
</div></div>
<div style="margin: 20px 16px 0; background: {CARD}; border-radius: 22px; padding: 16px 14px 2px">
<div style="display: flex; justify-content: space-between; margin-bottom: 12px"><b>برنامه و استایل‌ها</b><a href="#" style="font-size: 13px; font-weight: 600">فهرست چمدان</a></div>
{rows}
</div>'''


# ================= DISCOVER / SHOP / ME =================
@screen("Discover.dc.html", "کشف")
def discover():
    tabs_ = "".join(f'<button style="flex: none; height: 34px; padding: 0 4px; border: 0; background: transparent; font: inherit; font-size: 15px; {"font-weight: 800; border-bottom: 2px solid " + INK if i == 0 else "color: " + MUTED}">{t}</button>' for i, t in enumerate(["برای تو", "دوستان", "۱۰۰ برتر هفته", "الهام‌های من"]))
    def card(who, title, keys, match, h1=150):
        tiles = "".join(tile(k, 76, 92, radius=10) for k in keys)
        return (f'<div style="background: {CARD}; border-radius: 20px; padding: 12px; display: flex; flex-direction: column; gap: 8px">'
                f'<div style="display: flex; align-items: center; gap: 8px"><span style="width: 30px; height: 30px; border-radius: 15px; background: {SAFF_SOFT}; display: flex; align-items: center; justify-content: center; font-weight: 800; font-size: 13px">{who[0]}</span><div style="flex: 1"><b style="font-size: 13.5px">{who}</b><p style="font-size: 11.5px; color: {MUTED}">{title}</p></div>{iconbtn("heart", "پسندیدن", size=34)}</div>'
                f'<div style="display: flex; gap: 6px">{tiles}</div>'
                f'<div style="display: flex; align-items: center; gap: 8px; background: {TEAL_SOFT}; color: {TEAL}; border-radius: 12px; padding: 8px 10px; font-size: 12.5px">{icon("hanger", 16)}<span style="flex: 1">{match}</span><a href="#" style="font-weight: 700">بساز</a></div></div>')
    return f'''
{header("کشف", None, iconbtn("camera", "افزودن الهام") + iconbtn("search", "جستجو"))}
<div style="display: flex; gap: 18px; padding: 0 20px; border-bottom: 1px solid {LINE}">{tabs_}</div>
<div style="padding: 12px 16px; display: flex; flex-direction: column; gap: 12px">
{card("سارا", "کافه‌ی یکشنبه · اصفهان", ["trench", "knit", "jeans", "loafer"], "۳ از ۴ تکه در کمد تو هست؛ لوفر جایگزین دارد")}
{card("مهسا", "مهمانی تولد · تهران", ["dress", "scarf", "cross", "oxford"], "۲ از ۴ در کمدت · ۲ پیشنهاد خرید نمونه")}
</div>'''


@screen("Wishlist.dc.html", "خرید و علاقه‌مندی")
def wishlist():
    items = [("trench", "بارانی کوتاه شنی", "۳٬۲۰۰٬۰۰۰", "۳٬۸۰۰٬۰۰۰", "۶ استایل با کمدت"), ("loafer", "لوفر جیر", "۲٬۱۵۰٬۰۰۰", None, "۹ استایل با کمدت"), ("scarf", "شال پشمی", "۸۹۰٬۰۰۰", None, "۴ استایل با کمدت")]
    rows = "".join(
        f'<div style="display: flex; gap: 12px; background: {CARD}; border-radius: 18px; padding: 10px; align-items: center">{tile(k, 84, 100)}<div style="flex: 1; display: flex; flex-direction: column; gap: 4px; min-width: 0"><b style="font-size: 14.5px">{n}</b><span style="font-size: 11.5px; color: {MUTED}">فروشگاه نمونه · داده‌ی آزمایشی</span>'
        f'<div style="display: flex; align-items: baseline; gap: 8px"><b style="font-size: 14px">{p} تومان</b>{f"<s style=\"font-size: 12px; color: {MUTED}\">{old}</s><span style=\"font-size: 11px; color: #fff; background: {SAFF}; border-radius: 8px; padding: 0 6px\">کاهش قیمت</span>" if old else ""}</div>'
        f'<span style="font-size: 12px; color: {TEAL}; font-weight: 600">{m}</span></div>{iconbtn("body", "پرو", size=38)}</div>'
        for k, n, p, old, m in items)
    return f'''
{header("خرید", "علاقه‌مندی‌ها و جستجوی هوشمند", iconbtn("bell", "هشدار قیمت"))}
<div style="margin: 0 16px; display: flex; align-items: center; gap: 8px; height: 50px; background: {CARD}; border: 1px solid {LINE}; border-radius: 16px; padding: 0 14px">{icon("spark", 20, SAFF)}<input aria-label="جستجوی خرید" placeholder="یک کت گرم برای عروسی پاییزی، زیر ۵ میلیون" style="flex: 1; border: 0; background: transparent; font: inherit; font-size: 14px; outline: none"></div>
<div style="margin-top: 10px">{scroller(chip("علاقه‌مندی‌ها ۱۲", True), chip("کاهش قیمت ۲"), chip("پیشنهاد برای کمدت"), chip("دست‌دوم"))}</div>
<div style="padding: 12px 16px; display: flex; flex-direction: column; gap: 10px">{rows}</div>
<p style="margin: 0 20px; font-size: 12px; color: {MUTED}">قیمت و موجودی فقط از فروشگاه‌های مجاز نمایش داده می‌شود؛ این‌ها نمونه‌اند.</p>'''


@screen("Profile.dc.html", "من")
def profile():
    books = "".join(f'<div style="flex: none; width: 120px"><div style="height: 120px; border-radius: 16px; background: {bg}; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 4px; padding: 8px; box-sizing: border-box">{"".join(tile(k, 48, 48, radius=8) for k in ks)}</div><b style="font-size: 13px; display: block; margin-top: 6px">{t}</b><span style="font-size: 11px; color: {MUTED}">{n}</span></div>'
                    for t, n, bg, ks in [("کپسول زمستان", "۱۲ استایل", SAFF_SOFT, ["knit", "trench", "jeans", "loafer"]), ("کار", "۹ استایل", TEAL_SOFT, ["jacket", "shirt", "trousers", "oxford"]), ("مهمانی", "۶ استایل", "#EADFF0", ["dress", "scarf", "cross", "oxford"])])
    settings = "".join(f'<a href="#" style="display: flex; align-items: center; gap: 12px; height: 52px; color: {INK}; text-decoration: none; border-bottom: 1px solid {LINE}">{icon(ic, 20)}<span style="flex: 1">{t}</span><span style="font-size: 12px; color: {MUTED}">{v}</span>{icon("back", 16)}</a>'
                       for ic, t, v in [("user", "درباره‌ی من و فعالیت‌ها", "کارمند، کوهنوردی"), ("spark", "سلیقه و دوست‌نداشتنی‌ها", "مینیمال"), ("tag", "برندها و بودجه", "متوسط"), ("body", "آواتار من", "آماده"), ("lock", "حریم خصوصی", "فقط دوستان")])
    return f'''
<div style="padding: 52px 20px 0; display: flex; align-items: center; gap: 14px">
<div style="width: 72px; height: 72px; border-radius: 36px; background: {SAFF_SOFT}; display: flex; align-items: center; justify-content: center; font-size: 28px; font-weight: 900">ن</div>
<div style="flex: 1"><h1 style="font-size: 22px; font-weight: 900">نیلوفر</h1><p style="font-size: 13px; color: {MUTED}">۸۶ لباس · ۴۲ دنبال‌کننده · ۳۸ دنبال‌شده</p></div>
{iconbtn("gear", "تنظیمات")}
</div>
<div style="margin: 16px 20px 0; display: flex; gap: 8px">
<div style="flex: 1; background: {CARD}; border-radius: 16px; padding: 10px; text-align: center"><b style="font-size: 20px; display: block">۷۸٪</b><span style="font-size: 11.5px; color: {MUTED}">کمد پوشیده‌شده در ۹۰ روز</span></div>
<div style="flex: 1; background: {CARD}; border-radius: 16px; padding: 10px; text-align: center"><b style="font-size: 20px; display: block">۳۱</b><span style="font-size: 11.5px; color: {MUTED}">استایل پوشیده این ماه</span></div>
</div>
<div style="display: flex; justify-content: space-between; margin: 18px 20px 8px"><b style="font-size: 16px">لوک‌بوک‌ها</b><a href="#" style="font-size: 13px">همه</a></div>
{scroller(books, gap=10)}
<div style="margin: 16px 20px 0">{settings}</div>'''


def main():
    which = sys.argv[1:] or list(SCREENS)
    for p in which:
        title, f = SCREENS[p]
        tab = {"Today.dc.html": 0, "Closet.dc.html": 1, "Discover.dc.html": 3, "Wishlist.dc.html": 3, "Profile.dc.html": 4, "Calendar.dc.html": 4}.get(p)
        html = page(title, f(), tab)
        open(os.path.join(ROOT, p), "w").write(html)
        print(p, len(html))


ROWS = [
    ("onb", "ورود و شروع", ["Main.dc.html", "Quiz.dc.html", "SignIn.dc.html"]),
    ("daily", "کمد و روزانه", ["Today.dc.html", "Closet.dc.html", "Item.dc.html", "Scan.dc.html", "Review.dc.html"]),
    ("style", "استایل و برنامه", ["Stylist.dc.html", "Avatar.dc.html", "Calendar.dc.html", "Trip.dc.html"]),
    ("social", "کشف، خرید و نمایه", ["Discover.dc.html", "Wishlist.dc.html", "Profile.dc.html"]),
]


def canvas():
    boards, order, notes = {}, [], {}
    y = 0
    for nid, label, files in ROWS:
        notes[nid] = {"x": 0, "y": y - 260, "text": label, "kind": "title1", "maxW": 5 * 470 - 80}
        for i, f in enumerate(files):
            boards[f] = {"x": i * 470, "y": y, "w": W, "h": H, "title": SCREENS[f][0], "radius": 36}
            order.append(f)
        y += H + 420
    notes["look"] = {"x": 2440, "y": -260, "text": "Look: ivory ground #F5F0E8, ink #1A1612, deep teal #1F4B4A for actions, saffron #A85512 accent. Vazirmatn 400–900, heavy tight headlines. Garments shown as product-style tiles on tinted grounds (Prettify output). Tab bar: Today · Closet · Stylist (centre) · Discover · Me. Every screen is RTL Persian at 390×844. Calendar, Trips and Wishlist live under Me/Discover; links between screens work in Play.", "w": 420, "fill": "teal"}
    c = {"v": 3, "createdOnFiles": {"v": 1, "at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")}, "title": "Poosha app design (M1)",
         "launch": {"view": "canvas"}, "pages": [], "boards": boards, "order": order, "notes": notes, "designSystems": []}
    open(os.path.join(ROOT, "canvas.json"), "w").write(json.dumps(c, ensure_ascii=False, indent=1))


if __name__ == "__main__":
    canvas()
    main()
