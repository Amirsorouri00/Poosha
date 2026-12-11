# Poosha M1 v2: monochrome, product-photo-first UI benchmarked on Alta's public screens (layout and flow),
# with Poosha's own wordmark, Persian RTL copy, icons and illustrations.
import json, os, sys
from datetime import datetime, timezone
from gen import SIL, IC, G

ROOT = os.path.join(os.path.dirname(__file__), "project")
WHITE, PANEL, INK, MUTED, LINE, SOFT = "#FFFFFF", "#F3F3F2", "#111111", "#6F6F6F", "#E7E7E5", "#F7F7F6"
BLUE = "#2F5BEA"  # selection ticks only
W, H = 390, 844
FONT = "Vazirmatn, Tahoma, sans-serif"

IC.update({
    "help": "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM9.5 9a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.6V14M12 17h.01",
    "pencil": "M4 20h4L19 9l-4-4L4 16zM14 6l4 4",
    "share": "M21 3 10 14M21 3l-7 18-4-7-7-4z",
    "more": "M5 12h.01M12 12h.01M19 12h.01",
    "image": "M4 5h16v14H4zM4 16l5-5 4 4 3-3 4 4M15 9h.01",
    "shirt2": "M8 4 4 6v4h3v10h10V10h3V6l-4-2c-1 2-7 2-8 0z",
    "chev": "m6 9 6 6 6-6", "left": "m15 5-7 7 7 7", "right": "m9 5 7 7-7 7",
    "grid": "M4 4h7v7H4zM13 4h7v7h-7zM4 13h7v7H4zM13 13h7v7h-7z",
    "select": "M4 4h16v16H4zM8 12l3 3 5-6",
    "video": "M3 6h12v12H3zM15 10l6-3v10l-6-3",
    "sun": "M12 16a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.3-1.3M17.7 6.3l1.4-1.4",
    "upload": "M12 16V4M7 9l5-5 5 5M4 20h16",
})


def icon(n, s=22, sw=1.5, color=None):
    c = f' style="color: {color}"' if color else ""
    return f'<svg viewBox="0 0 24 24" width="{s}" height="{s}" fill="none" stroke="currentColor" stroke-width="{sw}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"{c}><path d="{IC[n]}"></path></svg>'


def cut(key, size, shadow=True):
    """Product cut-out (what Prettify outputs): garment on transparent ground."""
    name, sil, fill = G[key]
    light = fill.upper() in ("#F4F2EC", "#F2F0EA", "#E8DCC4")
    st = ' stroke="#0000002E" stroke-width="0.35"' if light else ""
    sh = f'<ellipse cx="12" cy="23" rx="7" ry="0.8" fill="#00000012"></ellipse>' if shadow else ""
    return f'<svg viewBox="0 0 24 24" width="{size}" height="{size}" role="img" aria-label="{name}">{sh}<path d="{SIL[sil]}" fill="{fill}"{st}></path></svg>'


def tile(key, w, h=None, bg=PANEL, radius=0, label=None, check=False):
    h = h or round(w * 1.2)
    lab = ""
    if label:
        brand, nm = label
        lab = f'<div style="padding: 6px 2px 0; line-height: 1.35"><b style="display: block; font-size: 11.5px; font-weight: 700">{brand}</b><span style="font-size: 11px; color: {MUTED}">{nm}</span></div>'
    ck = f'<span style="position: absolute; top: 6px; right: 6px; width: 18px; height: 18px; border-radius: 9px; background: {BLUE}; color: #fff; display: flex; align-items: center; justify-content: center">{icon("check", 12, 2.5)}</span>' if check else ""
    return (f'<div style="min-width: 0"><div style="position: relative; width: {w}px; height: {h}px; background: {bg}; border-radius: {radius}px; display: flex; align-items: center; justify-content: center">'
            f'{cut(key, round(min(w, h) * 0.74))}{ck}</div>{lab}</div>')


def figure(top, bottom, shoes, layer=None, w=36, faded=False):
    """Small full-length avatar used in the week strip and calendar."""
    op = ' opacity="0.22"' if faded else ""
    skin = "#C9A58A"
    lay = f'<path d="M14 21h20l3 30H11z" fill="{layer}"></path>' if layer else ""
    return (f'<svg viewBox="0 0 48 110" width="{w}" height="{round(w*110/48)}" aria-hidden="true"{op}>'
            f'<circle cx="24" cy="10" r="7" fill="{skin}"></circle>'
            f'<path d="M15 20h18l3 30H12z" fill="{top}"></path>{lay}'
            f'<path d="M12 22 8 48h4l4-20zM36 22l4 26h-4l-4-20z" fill="{layer or top}"></path>'
            f'<path d="M14 50h20l-2 50h-7l-1-36-1 36h-7z" fill="{bottom}"></path>'
            f'<path d="M15 100h9v5h-11c0-3 1-5 2-5zM25 100h9c1 0 2 2 2 5H25z" fill="{shoes}"></path></svg>')


def pill(text, kind="black", ic=None, grow=False, href=None, h=48, small=False):
    st = {"black": f"background: {INK}; color: #fff; border: 0",
          "white": f"background: #fff; color: {INK}; border: 0",
          "outline": f"background: #fff; color: {INK}; border: 1px solid {LINE}",
          "ghostdark": "background: transparent; color: #fff; border: 1px solid #FFFFFF",
          "grey": f"background: {PANEL}; color: {INK}; border: 0"}[kind]
    fs = 13 if small else 15
    base = f'{"flex: 1;" if grow else ""} height: {h}px; padding: 0 {14 if small else 22}px; border-radius: {h//2}px; {st}; font-family: {FONT}; font-size: {fs}px; font-weight: 600; display: inline-flex; align-items: center; justify-content: center; gap: 6px; text-decoration: none; box-sizing: border-box; white-space: nowrap'
    inner = f'{icon(ic, 16 if small else 18) if ic else ""}{text}'
    return f'<a href="{href}" style="{base}">{inner}</a>' if href else f'<button style="{base}">{inner}</button>'


def ib(n, label, size=36, bg="transparent", color=INK, border=False, href=None):
    b = f"border: 1px solid {LINE};" if border else "border: 0;"
    base = f'width: {size}px; height: {size}px; border-radius: {size//2}px; {b} background: {bg}; color: {color}; display: inline-flex; align-items: center; justify-content: center; padding: 0; flex: none'
    return f'<a href="{href}" aria-label="{label}" style="{base}">{icon(n, 20)}</a>' if href else f'<button aria-label="{label}" style="{base}">{icon(n, 20)}</button>'


def chip(text, on=False, x=False, count=None):
    st = f"background: {INK}; color: #fff" if on else f"background: {PANEL}; color: {INK}"
    c = f'<span style="color: {"#ffffffB3" if on else MUTED}; font-size: 11px">{count}</span>' if count else ""
    xx = f'<span aria-hidden="true" style="color: {MUTED}">×</span>' if x else ""
    return f'<button style="flex: none; height: 32px; padding: 0 13px; border-radius: 16px; border: 0; {st}; font-family: {FONT}; font-size: 13px; display: inline-flex; align-items: center; gap: 5px">{text}{c}{xx}</button>'


def hscroll(*items, pad=16, gap=6):
    return f'<div style="display: flex; gap: {gap}px; overflow-x: auto; padding: 0 {pad}px; scrollbar-width: none">' + "".join(items) + "</div>"


def tabbar(active):
    tabs = [("home", "خانه", "Today"), ("shirt2", "کمد", "Closet"), ("spark", "استایلیست", "Stylist"), ("compass", "کشف", "Discover"), ("user", "من", "Profile")]
    out = []
    for i, (ic, label, href) in enumerate(tabs):
        on = i == active
        out.append(f'<a href="{href}.dc.html" style="flex: 1; display: flex; flex-direction: column; align-items: center; gap: 2px; color: {INK if on else "#9A9A9A"}; text-decoration: none; font-size: 10.5px; font-weight: {700 if on else 500}">{icon(ic, 24, 1.9 if on else 1.5)}{label}</a>')
    return f'<nav style="position: absolute; left: 0; right: 0; bottom: 0; height: 82px; background: #fff; border-top: 1px solid {LINE}; display: flex; padding: 8px 6px 0; box-sizing: border-box">' + "".join(out) + "</nav>"


def topbar(left, right, title='<span style="font-size: 22px; font-weight: 900; letter-spacing: -0.5px">پوشا</span>'):
    return f'<header style="height: 52px; margin-top: 44px; padding: 0 12px; display: flex; align-items: center; justify-content: space-between; position: relative"><div style="display: flex; gap: 2px; min-width: 100px">{left}</div><div style="position: absolute; left: 0; right: 0; text-align: center; pointer-events: none">{title}</div><div style="display: flex; gap: 2px; min-width: 100px; justify-content: flex-end">{right}</div></header>'


def wizard_head(step, total=4, close=True):
    dots = "".join(f'<span style="width: {14 if i == step else 5}px; height: 5px; border-radius: 3px; background: {INK if i <= step else "#CFCFCF"}"></span>' for i in range(total))
    return f'<div style="margin-top: 50px; padding: 0 14px; display: flex; align-items: center; justify-content: space-between">{ib("right", "قبلی", 36, "#fff", border=True)}<div style="display: flex; gap: 4px">{dots}</div>{ib("x", "بستن", 36, "#fff", border=True) if close else "<span style=\"width: 36px\"></span>"}</div>'


def page(title, body, tab=None, bg=WHITE):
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
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Vazirmatn:wght@400;500;600;700;800;900&amp;display=swap">
<style>
body{{margin:0}}
a{{color:{INK}}}a:hover{{color:#000}}
h1,h2,h3,p{{margin:0}}
</style>
</helmet>
<div dir="rtl" style="position: relative; width: {W}px; height: {H}px; overflow: hidden; background: {bg}; color: {INK}; font-family: {FONT}; font-size: 15px; line-height: 1.55; box-sizing: border-box">
{body}
{tb}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{W},"height":{H}}}}}'>
class Component extends DCLogic {{
renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
'''


S = {}


def screen(path, title, tab=None, bg=WHITE):
    def d(f):
        S[path] = (title, f, tab, bg)
        return f
    return d


def outfit_panel(keys, h=300, idx="۱/۳"):
    # flat-lay like a product shoot: 2 columns, sizes vary by item
    cols = [keys[0::2], keys[1::2]]
    col_html = ""
    for col in cols:
        col_html += '<div style="display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 10px; flex: 1">' + "".join(cut(k, 118 if G[k][1] in ("layer", "bottom", "dress") else 86 if G[k][1] in ("top", "shirt") else 64) for k in col) + "</div>"
    return (f'<div style="position: relative; background: {PANEL}; height: {h}px; display: flex; padding: 14px 26px; box-sizing: border-box">{col_html}'
            f'<span style="position: absolute; top: 10px; left: 12px; font-size: 10.5px; color: {MUTED}; background: #fff; border-radius: 8px; padding: 0 7px">{idx}</span></div>')


def outfit_actions(cta="ساخت آواتار", href="Avatar.dc.html"):
    return (f'<div style="display: flex; align-items: center; justify-content: space-between; padding: 10px 14px">'
            f'<div style="display: flex; gap: 4px">{ib("heart", "پسندیدن", 34)}{ib("pencil", "ویرایش استایل", 34)}{ib("down", "نپسندیدم", 34)}{ib("share", "ارسال", 34)}</div>'
            f'{pill(cta, h=36, small=True, href=href)}</div>')


# ======================= ENTRY =======================
@screen("Main.dc.html", "خوش‌آمد", bg="#000000")
def welcome():
    figs = "".join(f'<div style="flex: none">{figure(*c, w=52)}</div>' for c in [("#F4F2EC", "#2A2724", "#1E1C1A", "#22304F"), ("#E8DCC4", "#3D5A80", "#F2F0EA", None), ("#6B6B3A", "#CDB590", "#6F4E37", None), ("#26221F", "#8C8A86", "#1E1C1A", "#7B1E2B"), ("#F4F2EC", "#2E5D4B", "#6F4E37", "#CDB590")])
    return f'''
<header style="position: absolute; top: 52px; right: 16px; left: 16px; height: 48px; border-radius: 24px; background: #FFFFFF1A; display: flex; align-items: center; justify-content: space-between; padding: 0 18px"><span style="color: #fff; font-size: 22px; font-weight: 900">پوشا</span><a href="SignIn.dc.html" style="color: #fff; font-size: 13px; background: #FFFFFF1F; border-radius: 14px; padding: 4px 12px; text-decoration: none">ورود</a></header>
<div style="position: absolute; top: 170px; right: 24px; left: 24px; text-align: center; color: #fff">
<h1 style="font-size: 46px; font-weight: 700; line-height: 1.15; letter-spacing: -1px">با اطمینان<br>بپوش</h1>
<p style="margin-top: 14px; font-size: 16px; color: #BDBDBD">استایلیست شخصیِ تو که واقعاً می‌شناسدت</p>
</div>
<div style="position: absolute; top: 400px; right: 0; left: 0; display: flex; justify-content: center; gap: 18px; align-items: flex-end">{figs}</div>
<div style="position: absolute; bottom: 48px; right: 24px; left: 24px; display: flex; flex-direction: column; align-items: center; gap: 12px">
{pill("شروع کنیم", "white", h=56, href="Quiz.dc.html", grow=False).replace("padding: 0 22px", "padding: 0 44px")}
{pill("ورود", "ghostdark", h=52, href="SignIn.dc.html")}
</div>'''


@screen("Quiz.dc.html", "سؤال‌های شروع", bg=SOFT)
def quiz():
    opts = [("برنامه‌ریزی بهتر لباس‌ها", True), ("حرفه‌ای به نظر رسیدن در کار", True), ("گسترش کمد لباس", False), ("تکامل سبکم", False), ("بیشتر پوشیدن لباس‌هایم", True)]
    rows = "".join(f'<button style="display: flex; align-items: center; justify-content: space-between; height: 52px; padding: 0 18px; border: 0; background: transparent; font-family: {FONT}; font-size: 15px; color: {INK}; {"border-top: 1px solid " + LINE if i else ""}"><span>{t}</span><span style="width: 20px; height: 20px; border-radius: 10px; {"background: " + INK + "; color: #fff" if on else "border: 1.5px solid #C8C8C8"}; display: flex; align-items: center; justify-content: center">{icon("check", 12, 2.5) if on else ""}</span></button>' for i, (t, on) in enumerate(opts))
    return f'''
{wizard_head(1, 5)}
<div style="text-align: center; padding: 26px 32px 0"><h1 style="font-size: 22px; font-weight: 700">به چه چیزی بیشتر اهمیت می‌دهی؟</h1><p style="font-size: 13.5px; color: {MUTED}; margin-top: 6px">هر چند تا که دوست داری انتخاب کن. پوشا پیشنهادهایش را بر همین اساس می‌چیند.</p></div>
<div style="display: flex; justify-content: center; margin: 22px 0">{figure("#F4F2EC", "#2A2724", "#1E1C1A", w=54, layer="#22304F")}</div>
<div style="margin: 0 16px; background: #fff; border-radius: 18px; box-shadow: 0 8px 30px #0000000F; display: flex; flex-direction: column">{rows}</div>
<div style="position: absolute; bottom: 34px; right: 16px; left: 16px; display: flex">{pill("بعدی", grow=True, href="SignIn.dc.html")}</div>'''


@screen("SignIn.dc.html", "ورود")
def signin():
    return f'''
<div style="padding: 120px 28px 0; text-align: center">
<span style="font-size: 40px; font-weight: 900; letter-spacing: -1px">پوشا</span>
<p style="font-size: 15px; color: {MUTED}; margin-top: 6px">کمد و استایلیست شخصی تو</p>
</div>
<div style="position: absolute; bottom: 60px; right: 24px; left: 24px; display: flex; flex-direction: column; gap: 10px">
{pill("ادامه با شماره موبایل", h=52, href="Today.dc.html")}
{pill("ادامه با گوگل", "outline", h=52)}
{pill("ادامه با اپل", "outline", h=52)}
{pill("ادامه با ایمیل", "outline", h=52)}
<button style="border: 0; background: transparent; font-family: {FONT}; font-size: 13px; color: {MUTED}; height: 40px">گزینه‌های بیشتر</button>
<p style="font-size: 11.5px; color: {MUTED}; text-align: center">با ادامه، <a href="#">شرایط استفاده</a> و <a href="#">سیاست حریم خصوصی</a> را می‌پذیری.</p>
</div>'''


# ======================= HOME =======================
WEEK = [("ش", "۱۵", ("#F4F2EC", "#2A2724", "#1E1C1A", "#22304F")), ("ی", "۱۶", ("#26221F", "#8C8A86", "#1E1C1A", None)), ("د", "۱۷", ("#E8DCC4", "#3D5A80", "#F2F0EA", None)),
        ("س", "۱۸", ("#F4F2EC", "#CDB590", "#6F4E37", "#CDB590")), ("چ", "۱۹", ("#6B6B3A", "#2A2724", "#1E1C1A", None)), ("پ", "۲۰", ("#F4F2EC", "#2A2724", "#1E1C1A", "#22304F")), ("ج", "۲۱", ("#E8DCC4", "#8C8A86", "#6F4E37", None))]


def week_strip(today_idx=5):
    cells = []
    for i, (d, n, c) in enumerate(WEEK):
        on = i == today_idx
        cells.append(f'<div style="flex: 1; display: flex; flex-direction: column; align-items: center; gap: 2px"><span style="font-size: 10px; color: {INK if on else MUTED}; font-weight: {800 if on else 500}">{d}</span><span style="font-size: 11px; font-weight: {800 if on else 500}">{n}</span>{figure(*c, w=30, faded=i > today_idx)}</div>')
    return f'<div style="display: flex; padding: 4px 8px 0">{"".join(cells)}</div>'


@screen("Today.dc.html", "خانه", tab=0)
def today():
    return f'''
{topbar(ib("cal", "تقویم", href="Calendar.dc.html"), ib("help", "راهنما") + ib("bell", "اعلان‌ها") + ib("search", "جستجو"))}
{week_strip()}
<div style="display: flex; justify-content: space-between; align-items: center; padding: 14px 18px 4px"><h1 style="font-size: 19px; font-weight: 600">صبح بخیر، نیلوفر</h1><div style="display: flex; align-items: center; gap: 6px">{icon("sun", 22, 1.6, "#E0A100")}<div style="line-height: 1.2"><b style="font-size: 14px">۹°</b><p style="font-size: 10.5px; color: {MUTED}">بیشینه ۱۲° · کمینه ۳°</p></div></div></div>
<div style="display: flex; align-items: center; gap: 10px; padding: 6px 18px; color: {MUTED}; font-size: 11.5px"><span style="flex: 1; height: 1px; background: {LINE}"></span>پیشنهادهای امروز<span style="flex: 1; height: 1px; background: {LINE}"></span></div>
<div style="display: flex; justify-content: space-between; align-items: center; padding: 4px 18px 8px"><b style="font-size: 15px; font-weight: 600">جلسه‌ی کاری</b>{ib("more", "بیشتر", 30)}</div>
{outfit_panel(["jacket", "shirt", "trousers", "oxford"], 300)}
<div style="display: flex; justify-content: center; gap: 3px; padding-top: 8px"><span style="width: 3px; height: 10px; background: {INK}; border-radius: 2px"></span><span style="width: 3px; height: 10px; background: #CFCFCF; border-radius: 2px"></span><span style="width: 3px; height: 10px; background: #CFCFCF; border-radius: 2px"></span></div>
{outfit_actions()}
<div style="display: flex; justify-content: space-between; align-items: center; padding: 2px 18px 8px"><b style="font-size: 15px; font-weight: 600">قدم زدن در پارک</b>{ib("more", "بیشتر", 30)}</div>
<div style="background: {PANEL}; height: 120px"></div>'''


# ======================= STYLIST =======================
def composer(text="", placeholder="می‌خواهم حرفه‌ای و شیک باشم برای…"):
    val = f'<p style="font-size: 14px">{text}</p>' if text else f'<p style="font-size: 14px; color: #A3A3A3">{placeholder}</p>'
    return (f'<div style="margin: 0 12px; background: #fff; border-radius: 22px; box-shadow: 0 6px 28px #00000014, 0 0 0 1px {LINE}; padding: 12px 12px 10px">{val}'
            f'<div style="display: flex; align-items: center; gap: 6px; margin-top: 10px">{ib("image", "افزودن عکس", 34, PANEL)}{ib("shirt2", "انتخاب از کمد", 34, PANEL)}'
            f'<button style="height: 34px; padding: 0 12px; border-radius: 17px; border: 0; background: {PANEL}; font-family: {FONT}; font-size: 12.5px; display: inline-flex; align-items: center; gap: 4px">حالت کمد{icon("chev", 14)}</button>'
            f'<span style="flex: 1"></span>{ib("mic", "گفتن", 34)}{ib("left", "بفرست", 34, INK, "#fff")}</div></div>')


@screen("Stylist.dc.html", "استایلیست", tab=2)
def stylist():
    sugg = "".join(chip(t) for t in ["مهمانی عروسی پاییزی", "قرار کافه", "مصاحبه‌ی کاری", "سفر سه‌روزه"])
    return f'''
<div style="position: absolute; inset: 0 0 auto 0; height: 360px; background: linear-gradient(180deg, #EEF0E6 0%, #FFFFFF 100%)"></div>
<div style="position: relative; padding-top: 190px; text-align: center"><h1 style="font-size: 23px; font-weight: 600; line-height: 1.45">صبح بخیر، نیلوفر<br>چطور استایلت کنم؟</h1></div>
<div style="position: absolute; bottom: 196px; right: 0; left: 0">{hscroll(sugg.replace("background: " + PANEL, "background: #fff; box-shadow: 0 0 0 1px " + LINE))}</div>
<div style="position: absolute; bottom: 96px; right: 0; left: 0">{composer()}</div>'''


@screen("StylistResult.dc.html", "پاسخ استایلیست", tab=2)
def stylist_result():
    lock = "".join(f'<span style="display: inline-flex; align-items: center; gap: 4px; font-size: 11.5px; padding: 2px 9px; border-radius: 10px; background: {PANEL}">{icon(i, 12)}{t}</span>' for i, t in [("lock", "کت سرمه‌ای"), ("lock", "کفش چرم مشکی"), ("x", "بدون جین")])
    return f'''
{topbar(ib("right", "بازگشت", href="Stylist.dc.html"), ib("more", "بیشتر"), '<span style="font-size: 15px; font-weight: 600">استایلیست</span>')}
<div style="display: flex; justify-content: flex-start; padding: 6px 16px"><div style="max-width: 270px; background: {PANEL}; border-radius: 18px; padding: 10px 14px; font-size: 14px">برای جلسه‌ی فردا، کت سرمه‌ای و کفش مشکی حتماً باشد. جین نه.</div></div>
<div style="padding: 8px 16px 4px; display: flex; flex-wrap: wrap; gap: 4px">{lock}</div>
<p style="padding: 4px 16px 10px; font-size: 14px">سه ترکیب از کمد خودت ساختم؛ برای ۹ درجه‌ی فردا این یکی از همه بهتر است.</p>
<div style="display: flex; justify-content: space-between; align-items: center; padding: 0 16px 6px"><b style="font-size: 14.5px; font-weight: 600">حرفه‌ای و گرم</b><span style="font-size: 11px; color: {MUTED}">فقط از کمد تو</span></div>
{outfit_panel(["jacket", "shirt", "black", "oxford"], 270)}
{outfit_actions()}
<div style="position: absolute; bottom: 96px; right: 0; left: 0">{composer(placeholder="ادامه بده یا چیزی را عوض کن…")}</div>'''


# ======================= CLOSET =======================
CLOSET = [("trench", "مانگو", "بارانی بژ"), ("tee", "زارا", "تی‌شرت مشکی"), ("black", "ال‌سی‌وایکیکی", "شلوار مشکی"), ("knit", "دست‌باف", "بافت کرم"), ("shirt", "کوتون", "پیراهن سفید"), ("jeans", "لیوایز", "جین راسته"),
          ("jacket", "زارا", "کت سرمه‌ای"), ("loafer", "ونس", "لوفر قهوه‌ای"), ("bag", "چرم مشهد", "کیف دوشی"), ("blouse", "مانگو", "شومیز زیتونی"), ("oxford", "ملی", "کفش چرم مشکی"), ("scarf", "روسری‌سرا", "شال زرشکی")]


def closet_head(active=0):
    tabs = "".join(f'<a href="{h}.dc.html" style="flex: 1; text-align: center; padding: 10px 0; font-size: 15px; text-decoration: none; {"color: " + INK + "; font-weight: 700; border-bottom: 2px solid " + INK if i == active else "color: #9A9A9A; border-bottom: 1px solid " + LINE}">{t}</a>' for i, (t, h) in enumerate([("کمد", "Closet"), ("علاقه‌مندی‌ها", "Wishlist")]))
    return f'<div style="margin-top: 46px; display: flex; padding: 0 16px">{tabs}</div>'


@screen("Closet.dc.html", "کمد", tab=1)
def closet():
    grid = "".join(tile(k, 117, 140, label=(b, n)) for k, b, n in CLOSET[:9])
    chips = "".join(chip(t, count=c) for t, c in [("بالاتنه", "۱۸۲"), ("پیراهن بلند", "۲۴"), ("پایین‌تنه", "۹۶"), ("رویه", "۵۸"), ("کفش", "۷۲"), ("کیف", "۳۱")])
    return f'''
{closet_head(0)}
<div style="padding: 14px 16px 0">{pill("افزودن به کمد", ic="plus", h=46, href="AddToCloset.dc.html").replace("display: inline-flex", "display: flex")}</div>
<div style="display: flex; justify-content: space-between; align-items: center; padding: 14px 16px 8px"><div><button style="border: 0; background: transparent; padding: 0; font-family: {FONT}; font-size: 14.5px; font-weight: 600; display: inline-flex; align-items: center; gap: 2px">جدیدترین{icon("chev", 16)}</button><p style="font-size: 11.5px; color: {MUTED}">۵۱۲ لباس</p></div><div style="display: flex">{ib("search", "جستجو")}{ib("select", "انتخاب")}{ib("filter", "فیلتر")}</div></div>
{hscroll(chips)}
<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px 4px; padding: 12px 8px 0">{grid}</div>'''


@screen("AddToCloset.dc.html", "افزودن به کمد", tab=1)
def add_to_closet():
    sources = "".join(f'<button style="flex: 1; display: flex; flex-direction: column; align-items: center; gap: 6px; border: 0; background: #FFFFFF14; color: #fff; border-radius: 14px; padding: 12px 0; font-family: {FONT}; font-size: 11.5px">{icon(i, 22)}{t}</button>' for i, t in [("camera", "عکس"), ("video", "اسکن ویدیویی"), ("selfie", "سلفی"), ("link", "لینک"), ("receipt", "رسید")])
    photos = "".join(f'<div style="position: relative; height: 116px; background: {c}; display: flex; align-items: flex-end; justify-content: center; overflow: hidden">{figure(*f_, w=58)}{"<span style=\"position: absolute; top: 6px; right: 6px; width: 20px; height: 20px; border-radius: 10px; background: #fff; color: #111; display: flex; align-items: center; justify-content: center\">" + icon("check", 12, 2.5) + "</span>" if sel else ""}</div>'
                     for c, f_, sel in [("#3A3632", ("#26221F", "#2A2724", "#1E1C1A", "#3A3A3A"), True), ("#5B4B3F", ("#E8DCC4", "#3D5A80", "#F2F0EA", None), True), ("#2F2C29", ("#F4F2EC", "#2A2724", "#1E1C1A", "#22304F"), False), ("#4A4540", ("#6B6B3A", "#CDB590", "#6F4E37", None), False), ("#38332F", ("#F4F2EC", "#2E5D4B", "#6F4E37", None), True), ("#504840", ("#7B1E2B", "#2A2724", "#1E1C1A", None), False)])
    return f'''
{closet_head(0)}
<div style="position: absolute; inset: 0; background: #00000066"></div>
<div style="position: absolute; top: 150px; right: 0; left: 0; bottom: 0; background: #1C1B1A; border-radius: 26px 26px 0 0; padding: 8px 14px 0; color: #fff">
<div style="width: 38px; height: 5px; border-radius: 3px; background: #FFFFFF40; margin: 0 auto 10px"></div>
<div style="display: flex; justify-content: space-between; align-items: center"><span style="width: 36px"></span><b style="font-size: 18px; font-weight: 700">افزودن به کمد</b><a href="Review.dc.html" aria-label="تأیید" style="width: 36px; height: 36px; border-radius: 18px; background: #FFFFFF2B; color: #fff; display: flex; align-items: center; justify-content: center">{icon("check", 18, 2)}</a></div>
<div style="display: flex; gap: 6px; margin-top: 14px">{sources}</div>
<p style="font-size: 12px; color: #FFFFFFA6; margin: 14px 2px 8px">از عکس‌های خودت انتخاب کن؛ پوشا هر لباس را جدا می‌کند و تمیز می‌کند. ۳ انتخاب شده</p>
<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 2px; border-radius: 10px; overflow: hidden">{photos}</div>
</div>'''


@screen("Scan.dc.html", "اسکن ویدیویی کمد", bg="#141312")
def scan():
    thumbs = "".join(f'<div style="width: 50px; height: 60px; border-radius: 10px; background: #fff; display: flex; align-items: center; justify-content: center; flex: none">{cut(k, 40, False)}</div>' for k in ["shirt", "jeans", "knit", "loafer", "scarf", "tee"])
    return f'''
<div style="position: absolute; inset: 0; background: radial-gradient(ellipse at 50% 40%, #3B3732 0%, #151413 75%)"></div>
<div style="position: absolute; top: 52px; right: 14px; left: 14px; display: flex; justify-content: space-between; align-items: center; color: #fff">{ib("x", "بستن", 40, "#FFFFFF1F", "#fff")}<div style="text-align: center; line-height: 1.3"><b style="font-size: 17px">۲۷ لباس</b><p style="font-size: 11.5px; color: #FFFFFFA6">در حال اسکن · ۳:۱۲</p></div><span style="width: 40px"></span></div>
<div style="position: absolute; top: 190px; right: 70px; width: 250px; height: 300px; border-radius: 26px; box-shadow: 0 0 0 2px #FFFFFF; display: flex; align-items: center; justify-content: center">{cut("blouse", 200, False)}</div>
<span style="position: absolute; top: 504px; right: 0; left: 0; text-align: center; color: #fff; font-size: 13px">شومیز زیتونی · بالاتنه ثبت شد</span>
<p style="position: absolute; top: 540px; right: 40px; left: 40px; text-align: center; color: #FFFFFFB3; font-size: 13px">لباس‌ها را یکی‌یکی جلوی دوربین بگیر. پس‌زمینه خودکار حذف می‌شود.</p>
<div style="position: absolute; bottom: 150px; right: 0; left: 0">{hscroll(thumbs, gap=6)}</div>
<div style="position: absolute; bottom: 46px; right: 0; left: 0; display: flex; justify-content: center"><a href="Review.dc.html" aria-label="پایان اسکن" style="width: 74px; height: 74px; border-radius: 37px; box-shadow: 0 0 0 4px #fff; display: flex; align-items: center; justify-content: center"><span style="width: 26px; height: 26px; border-radius: 6px; background: #E5484D"></span></a></div>'''


@screen("Review.dc.html", "تأیید لباس‌های جدید")
def review():
    items = [("shirt", "پیراهن سفید", "بالاتنه · سفید · همه فصل · اداری", False), ("jeans", "جین راسته", "پایین‌تنه · آبی جین · همه فصل · روزمره", False), ("knit", "بافت کرم", "بالاتنه · کرم · زمستان", True), ("loafer", "لوفر قهوه‌ای", "کفش · قهوه‌ای · همه فصل", False)]
    rows = "".join(f'<div style="display: flex; gap: 12px; align-items: center; padding: 10px 0; border-bottom: 1px solid {LINE}">{tile(k, 70, 84)}<div style="flex: 1; min-width: 0"><b style="font-size: 14.5px; font-weight: 600">{n}</b><p style="font-size: 12px; color: {MUTED}">{t}</p>{"<p style=\"font-size: 11.5px; color: #B54708; margin-top: 2px\">فصل را بررسی کن</p>" if w else ""}</div>{ib("pencil", "ویرایش", 34, PANEL)}</div>' for k, n, t, w in items)
    return f'''
{topbar(ib("right", "بازگشت"), "", '<span style="font-size: 15px; font-weight: 600">لباس‌های جدید</span>')}
<div style="padding: 4px 18px 0"><h1 style="font-size: 22px; font-weight: 700">۲۷ لباس آماده است</h1><p style="font-size: 13px; color: {MUTED}; margin-top: 2px">پس‌زمینه حذف شد، دسته، رنگ، فصل و مناسبت خودکار پر شد. فقط موارد مشکوک را نگاه کن.</p></div>
<div style="padding: 6px 18px">{rows}</div>
<div style="position: absolute; bottom: 34px; right: 16px; left: 16px; display: flex">{pill("افزودن ۲۷ لباس به کمد", grow=True, h=52, href="Closet.dc.html")}</div>'''


@screen("Item.dc.html", "جزئیات لباس")
def item():
    rows = "".join(f'<div style="display: flex; justify-content: space-between; padding: 11px 0; border-bottom: 1px solid {LINE}; font-size: 14px"><span style="color: {MUTED}">{a}</span><span>{b}</span></div>' for a, b in [("دسته", "رویه · کت"), ("رنگ", "سرمه‌ای"), ("فصل", "پاییز، زمستان"), ("مناسبت", "کار، رسمی، مهمانی"), ("قیمت خرید", "۲٬۵۰۰٬۰۰۰ تومان")])
    return f'''
<div style="position: relative; height: 380px; background: {PANEL}; display: flex; align-items: center; justify-content: center">{cut("jacket", 260)}
<div style="position: absolute; top: 50px; right: 12px; left: 12px; display: flex; justify-content: space-between">{ib("right", "بازگشت", 38, "#fff")}<div style="display: flex; gap: 6px">{ib("share", "ارسال", 38, "#fff")}{ib("more", "بیشتر", 38, "#fff")}</div></div></div>
<div style="padding: 14px 18px 0">
<p style="font-size: 12.5px; font-weight: 700">زارا</p><h1 style="font-size: 20px; font-weight: 600">کت سرمه‌ای</h1>
<p style="font-size: 12.5px; color: {MUTED}; margin-top: 2px">۱۲ بار پوشیده · آخرین بار ۴ روز پیش · ۲۰۸ هزار تومان هر بار</p>
<div style="margin-top: 6px">{rows}</div>
</div>
<div style="position: absolute; bottom: 30px; right: 16px; left: 16px; display: flex; gap: 8px">{pill("استایل با این", ic="spark", grow=True, h=50, href="StylistResult.dc.html")}{pill("پرو", "outline", ic="body", h=50, href="Avatar.dc.html")}</div>'''


@screen("Avatar.dc.html", "پرو روی آواتار", bg=PANEL)
def avatar():
    rail = "".join(f'<div style="flex: none">{tile(k, 64, 74, "#fff", 12)}</div>' for k in ["jacket", "shirt", "black", "oxford", "bag"])
    return f'''
<div style="position: absolute; top: 50px; right: 12px; left: 12px; display: flex; justify-content: space-between">{ib("right", "بازگشت", 38, "#fff")}<b style="font-size: 15px; font-weight: 600; align-self: center">آواتار من</b>{ib("share", "ارسال", 38, "#fff")}</div>
<div style="position: absolute; top: 108px; right: 0; left: 0; display: flex; justify-content: center">{figure("#F4F2EC", "#2A2724", "#1E1C1A", w=186, layer="#22304F")}</div>
<div style="position: absolute; top: 540px; right: 0; left: 0; display: flex; justify-content: center; gap: 6px">{chip("ایستاده", True)}{chip("راه رفتن")}{chip("نشسته")}</div>
<div style="position: absolute; bottom: 0; right: 0; left: 0; height: 238px; background: #fff; border-radius: 24px 24px 0 0; padding: 16px 0 0">
<div style="display: flex; justify-content: space-between; padding: 0 16px 10px"><b style="font-size: 15px; font-weight: 600">جلسه‌ی کاری</b><span style="font-size: 12px; color: {MUTED}">برای عوض کردن، روی تکه بزن</span></div>
{hscroll(rail)}
<div style="display: flex; gap: 8px; padding: 16px 16px 0">{pill("ذخیره", grow=True, h=48)}{pill("افزودن به تقویم", "outline", ic="cal", h=48, href="Calendar.dc.html")}</div>
</div>'''


@screen("Calendar.dc.html", "تقویم استایل")
def calendar():
    fa = lambda n: "".join("۰۱۲۳۴۵۶۷۸۹"[int(c)] for c in str(n))
    head = "".join(f'<span style="text-align: center; font-size: 11px; color: {MUTED}">{d}</span>' for d in "شیدسچپج")
    looks = {2: WEEK[0][2], 3: WEEK[1][2], 5: WEEK[2][2], 6: WEEK[3][2], 9: WEEK[4][2], 10: WEEK[0][2], 12: WEEK[6][2], 15: WEEK[0][2], 16: WEEK[1][2], 17: WEEK[2][2], 18: WEEK[3][2], 19: WEEK[4][2], 20: WEEK[5][2], 23: WEEK[6][2], 26: WEEK[3][2]}
    cells = ""
    for d in range(1, 31):
        c = looks.get(d)
        t = d == 20
        cells += f'<div style="height: 76px; border-radius: 10px; background: {"#fff" if not t else INK}; color: {"#fff" if t else INK}; display: flex; flex-direction: column; align-items: center; padding-top: 3px; box-sizing: border-box; overflow: hidden"><span style="font-size: 11px; font-weight: {800 if t else 500}">{fa(d)}</span>{figure(*c, w=22, faded=d > 20) if c else ""}</div>'
    return f'''
{topbar(ib("right", "بازگشت", href="Today.dc.html"), ib("plus", "ثبت پوشش"), '<span style="font-size: 15px; font-weight: 600">آذر ۱۴۰۵</span>')}
<div style="margin: 0 10px; background: {PANEL}; border-radius: 18px; padding: 10px 6px">
<div style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px; margin-bottom: 6px">{head}</div>
<div style="display: grid; grid-template-columns: repeat(7, minmax(0, 1fr)); gap: 4px">{cells}</div></div>
<div style="display: flex; gap: 8px; margin: 12px 10px 0">
<div style="flex: 1; display: flex; gap: 8px; align-items: center; border: 1px solid {LINE}; border-radius: 14px; padding: 8px">{tile("jacket", 40, 48, radius=8)}<div style="line-height: 1.35"><span style="font-size: 11px; color: {MUTED}">پرپوش‌ترین ماه</span><b style="display: block; font-size: 12.5px; font-weight: 600">کت سرمه‌ای · ۶ بار</b></div></div>
<div style="flex: 1; display: flex; gap: 8px; align-items: center; border: 1px solid {LINE}; border-radius: 14px; padding: 8px">{tile("blouse", 40, 48, radius=8)}<div style="line-height: 1.35"><span style="font-size: 11px; color: {MUTED}">کم‌پوش‌ترین</span><b style="display: block; font-size: 12.5px; font-weight: 600">شومیز زیتونی · ۰</b></div></div>
</div>'''


# ======================= TRIP =======================
PLANE = '<svg viewBox="0 0 160 70" width="170" height="74" aria-hidden="true" fill="none" stroke="#9A9A9A" stroke-width="1.1" stroke-linecap="round" stroke-linejoin="round"><path d="M10 44c30-6 90-18 130-26 8-2 14 2 10 6-6 4-40 14-72 22L40 54c-10 2-26 0-30-10z"></path><path d="M70 34 52 12h10l26 18M62 48l-8 16h9l18-20M130 20l8-14h6l-4 16"></path><path d="M30 46h4M40 44h4M50 42h4M60 40h4M70 38h4M80 36h4M90 34h4M100 32h4"></path></svg>'
UMBRELLA = '<svg viewBox="0 0 120 120" width="120" height="120" aria-hidden="true" fill="none" stroke="#9A9A9A" stroke-width="1.1" stroke-linecap="round"><path d="M10 50c10-30 90-30 100 0zM60 20v90M35 48l25-28 25 28M22 50l13-2M85 48l13 2"></path><path d="M40 110l10-34h40l8 34M50 90h40"></path></svg>'


@screen("TripNew.dc.html", "سفر جدید · مقصد", bg=SOFT)
def trip_new():
    return f'''
{wizard_head(0, 3)}
<div style="text-align: center; padding: 26px 40px 0"><h1 style="font-size: 20px; font-weight: 600">سفر بعدی‌ات</h1><p style="font-size: 13px; color: {MUTED}; margin-top: 4px">مقصدها و تاریخ شروع و پایان سفرت را مشخص کن</p></div>
<div style="display: flex; justify-content: center; margin: 50px 0">{PLANE}</div>
<div style="margin: 0 18px; background: #fff; border-radius: 18px; box-shadow: 0 10px 34px #00000014">
<div style="display: flex; justify-content: space-between; align-items: center; padding: 16px 18px; border-bottom: 1px solid {LINE}"><span>استانبول</span>{icon("search", 18)}</div>
<div style="display: flex; justify-content: space-between; align-items: center; padding: 16px 18px"><span>۲۷ آذر ۱۴۰۵ – ۲ دی ۱۴۰۵</span>{icon("cal", 18)}</div></div>
<p style="text-align: center; margin-top: 14px; font-size: 13px">+ افزودن مقصد دیگر</p>
<div style="position: absolute; bottom: 34px; right: 16px; left: 16px; display: flex">{pill("بعدی", grow=True, href="TripBag.dc.html")}</div>'''


@screen("TripBag.dc.html", "سفر جدید · چمدان", bg=SOFT)
def trip_bag():
    opts = [("کوله یا چمدان دستی", False), ("چمدان تحویلی", False), ("هر دو", True)]
    rows = "".join(f'<div style="display: flex; justify-content: space-between; align-items: center; padding: 15px 18px; {"border-top: 1px solid " + LINE if i else ""}"><span>{t}</span><span style="width: 20px; height: 20px; border-radius: 10px; {"background: " + INK + "; color: #fff" if on else "border: 1.5px solid #C8C8C8"}; display: flex; align-items: center; justify-content: center">{icon("check", 12, 2.5) if on else ""}</span></div>' for i, (t, on) in enumerate(opts))
    return f'''
{wizard_head(1, 3)}
<div style="text-align: center; padding: 26px 40px 0"><h1 style="font-size: 20px; font-weight: 600">چمدانت را ببند</h1><p style="font-size: 13px; color: {MUTED}; margin-top: 4px">بگو چه چمدانی می‌بری تا پوشا با فضایش هماهنگ شود</p></div>
<div style="margin: 30px 18px 0; background: #fff; border-radius: 18px; box-shadow: 0 10px 34px #00000014">{rows}</div>
<div style="text-align: center; margin-top: 44px"><h2 style="font-size: 17px; font-weight: 600">فهرست ضروری‌ها</h2><p style="font-size: 13px; color: {MUTED}; margin: 4px 40px 14px">لباس‌هایی که حتماً می‌خواهی ببری را انتخاب کن؛ پوشا بقیه را پیشنهاد می‌دهد</p>{pill("از کمد", ic="plus", h=38, small=True)}</div>
<div style="position: absolute; bottom: 34px; right: 16px; left: 16px; display: flex">{pill("بعدی", grow=True, href="TripActivities.dc.html")}</div>'''


@screen("TripActivities.dc.html", "سفر جدید · برنامه‌ها", bg=SOFT)
def trip_acts():
    acts = "".join(chip(t, x=True).replace("background: " + PANEL, "background: " + PANEL) for t in ["پرواز تهران ← استانبول", "شام در کاراکوی", "موزه‌ی ایاصوفیه", "قایق‌سواری بسفر", "بالن کاپادوکیه در طلوع", "خرید در بازار بزرگ"])
    return f'''
{wizard_head(2, 3)}
<div style="text-align: center; padding: 26px 40px 0"><h1 style="font-size: 20px; font-weight: 600">برنامه‌هایت را اضافه کن</h1><p style="font-size: 13px; color: {MUTED}; margin-top: 4px">برای هر برنامه، استایل مناسب همان لحظه و هوا را می‌گیری</p><p style="font-size: 11px; color: {MUTED}; margin-top: 10px">اختیاری</p></div>
<div style="display: flex; justify-content: center; margin: 10px 0 24px">{UMBRELLA}</div>
<div style="margin: 0 18px; background: #fff; border-radius: 18px; box-shadow: 0 10px 34px #00000014; padding: 14px; display: flex; flex-wrap: wrap; gap: 6px">{acts}<button style="height: 32px; border: 0; background: transparent; font-family: {FONT}; font-size: 13px">+ افزودن برنامه</button></div>
<div style="position: absolute; bottom: 34px; right: 16px; left: 16px; display: flex">{pill("ساخت فهرست و استایل‌ها", grow=True, href="TripPacking.dc.html")}</div>'''


@screen("TripPacking.dc.html", "فهرست چمدان")
def trip_packing():
    keys = [("trench", "مانگو", "بارانی بژ"), ("shirt", "کوتون", "پیراهن سفید"), ("knit", "دست‌باف", "بافت کرم"), ("jeans", "لیوایز", "جین راسته"), ("black", "ال‌سی‌وایکیکی", "شلوار مشکی"), ("sneaker", "نایکی", "کتانی سفید")]
    grid = "".join(tile(k, 116, 128, label=(b, n), check=i in (1, 3)) for i, (k, b, n) in enumerate(keys))
    tabs = "".join(f'<span style="flex: 1; text-align: center; padding: 9px 0; font-size: 14px; {"font-weight: 700; border-bottom: 2px solid " + INK if i == 0 else "color: #9A9A9A; border-bottom: 1px solid " + LINE}">{t} <small style="color: {MUTED}">{c}</small></span>' for i, (t, c) in enumerate([("فهرست چمدان", "۲۹"), ("استایل‌ها", "۰")]))
    sugg = "".join(chip(t).replace("background: " + PANEL, "background: #FFFFFF1A").replace("color: " + INK, "color: #fff") for t in ["شام در کاراکوی", "بالن در طلوع", "روز پرواز"])
    return f'''
<div style="margin-top: 50px; padding: 0 12px; display: flex; justify-content: space-between">{ib("right", "بازگشت", 36, "#fff", border=True)}<div style="display: flex; gap: 6px">{ib("upload", "اشتراک", 36, "#fff", border=True)}{ib("more", "بیشتر", 36, "#fff", border=True)}</div></div>
<div style="padding: 10px 16px 6px"><h1 style="font-size: 18px; font-weight: 700">استانبول و کاپادوکیه</h1><p style="font-size: 12px; color: {MUTED}">۲۷ آذر – ۲ دی ۱۴۰۵ · ۶ روز · ۲° تا ۱۳°</p></div>
<div style="display: flex; padding: 0 16px">{tabs}</div>
<div style="display: flex; align-items: center; gap: 6px; padding: 10px 16px">{chip("بالاتنه", count="۹")}{chip("پایین‌تنه", count="۵")}{chip("کفش", count="۴")}<span style="flex: 1"></span>{ib("pencil", "ویرایش", 32, INK, "#fff")}</div>
<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px 4px; padding: 0 8px">{grid}</div>
<div style="position: absolute; bottom: 0; right: 0; left: 0; height: 236px; background: #1C1B1A; border-radius: 24px 24px 0 0; color: #fff; padding: 8px 0 0; text-align: center">
<div style="width: 38px; height: 5px; border-radius: 3px; background: #FFFFFF40; margin: 0 auto 14px"></div>
{icon("spark", 26, 1.4)}
<h2 style="font-size: 19px; font-weight: 600; margin: 6px 0 12px">چطور استایلت کنم؟</h2>
{hscroll(sugg)}
<div style="margin: 12px 16px 0; height: 46px; border-radius: 23px; background: #FFFFFF14; display: flex; align-items: center; padding: 0 6px 0 16px"><span style="flex: 1; text-align: right; font-size: 13.5px; color: #FFFFFF80">برای کدام برنامه استایل بسازم؟</span>{ib("left", "بفرست", 34, "#FFFFFF", INK)}</div>
</div>'''


# ======================= DISCOVER / WISHLIST / PROFILE =======================
@screen("Discover.dc.html", "کشف", tab=3)
def discover():
    tabs = "".join(f'<span style="flex: none; padding: 8px 2px; font-size: 14.5px; {"font-weight: 700; border-bottom: 2px solid " + INK if i == 0 else "color: #9A9A9A"}">{t}</span>' for i, t in enumerate(["برای تو", "دوستان", "۱۰۰ برتر هفته", "الهام‌های من"]))
    def card(name, k1, k2, title, likes):
        return (f'<div style="min-width: 0"><div style="position: relative; background: {PANEL}; height: 232px; display: flex; align-items: flex-end; justify-content: center; border-radius: 4px">{figure(*k1, w=96, layer=k2)}'
                f'<span style="position: absolute; bottom: 8px; left: 8px; width: 30px; height: 30px; border-radius: 15px; background: #fff; display: flex; align-items: center; justify-content: center">{icon("body", 16)}</span></div>'
                f'<div style="display: flex; justify-content: space-between; align-items: center; padding: 6px 2px 0"><div style="line-height: 1.3"><b style="font-size: 12.5px; font-weight: 600">{title}</b><p style="font-size: 11px; color: {MUTED}">{name}</p></div><span style="font-size: 11px; display: inline-flex; align-items: center; gap: 2px">{icon("heart", 14)}{likes}</span></div></div>')
    return f'''
{topbar(ib("camera", "افزودن الهام"), ib("search", "جستجو") + ib("bell", "اعلان‌ها"))}
<div style="display: flex; gap: 18px; padding: 0 16px; border-bottom: 1px solid {LINE}">{tabs}</div>
<div style="display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 14px 6px; padding: 12px 8px">
{card("سارا · اصفهان", ("#E8DCC4", "#3D5A80", "#6F4E37"), "#CDB590", "کافه‌ی یکشنبه", "۲۱۴")}
{card("مهسا · تهران", ("#2E5D4B", "#2E5D4B", "#1E1C1A"), None, "مهمانی تولد", "۹۸۰")}
{card("نیما · شیراز", ("#F4F2EC", "#8C8A86", "#1E1C1A"), "#22304F", "اولین روز کار", "۱۲۷")}
{card("رها · رشت", ("#26221F", "#2A2724", "#F2F0EA"), "#7B1E2B", "گردش شبانه", "۳۴۵")}
</div>'''


@screen("Wishlist.dc.html", "علاقه‌مندی‌ها", tab=1)
def wishlist():
    items = [("trench", "فروشگاه نمونه", "بارانی کوتاه شنی", "۳٬۲۰۰٬۰۰۰", "۳٬۸۰۰٬۰۰۰"), ("loafer", "فروشگاه نمونه", "لوفر جیر", "۲٬۱۵۰٬۰۰۰", None), ("scarf", "فروشگاه نمونه", "شال پشمی", "۸۹۰٬۰۰۰", None),
             ("bag", "فروشگاه نمونه", "کیف دوشی", "۴٬۴۰۰٬۰۰۰", "۴٬۹۰۰٬۰۰۰"), ("dress", "فروشگاه نمونه", "پیراهن بلند سبز", "۳٬۶۰۰٬۰۰۰", None), ("sneaker", "فروشگاه نمونه", "کتانی چرم", "۲٬۹۰۰٬۰۰۰", None)]
    grid = "".join(
        f'<div style="min-width: 0"><div style="position: relative">{tile(k, 117, 140)}{"<span style=\"position: absolute; top: 6px; right: 6px; font-size: 10px; background: " + INK + "; color: #fff; border-radius: 8px; padding: 0 6px\">کاهش قیمت</span>" if old else ""}</div>'
        f'<div style="padding: 6px 2px 0; line-height: 1.35"><b style="display: block; font-size: 11.5px; font-weight: 700">{b}</b><span style="font-size: 11px; color: {MUTED}">{n}</span><p style="font-size: 11.5px">{p} {"<s style=\"color: " + MUTED + "\">" + old + "</s>" if old else ""}</p></div></div>'
        for k, b, n, p, old in items)
    return f'''
{closet_head(1)}
<div style="margin: 14px 16px 0; height: 46px; border-radius: 23px; background: {PANEL}; display: flex; align-items: center; gap: 8px; padding: 0 16px">{icon("spark", 18)}<span style="font-size: 13.5px; color: {MUTED}">کت گرم برای عروسی پاییزی، زیر ۵ میلیون…</span></div>
<div style="display: flex; justify-content: space-between; align-items: center; padding: 12px 16px 6px"><div><b style="font-size: 14.5px; font-weight: 600">۱۲ مورد</b><p style="font-size: 11.5px; color: {MUTED}">قیمت‌ها نمونه‌اند؛ فقط از فروشگاه‌های مجاز</p></div><div style="display: flex">{ib("bell", "هشدار قیمت")}{ib("filter", "فیلتر")}</div></div>
<div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 4px; padding: 4px 8px 0">{grid}</div>'''


@screen("Profile.dc.html", "من", tab=4)
def profile():
    books = "".join(f'<div style="flex: none; width: 112px"><div style="height: 136px; background: {PANEL}; display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); align-items: center; justify-items: center; padding: 8px; box-sizing: border-box">{"".join(cut(k, 44) for k in ks)}</div><b style="display: block; font-size: 12.5px; font-weight: 600; margin-top: 5px">{t}</b><span style="font-size: 11px; color: {MUTED}">{n}</span></div>'
                    for t, n, ks in [("کپسول زمستان", "۱۲ استایل", ["knit", "trench", "jeans", "loafer"]), ("کار", "۹ استایل", ["jacket", "shirt", "trousers", "oxford"]), ("سفر استانبول", "۸ استایل", ["trench", "knit", "jeans", "sneaker"]), ("مهمانی", "۶ استایل", ["dress", "scarf", "cross", "oxford"])])
    stats = "".join(f'<div style="flex: 1; text-align: center"><b style="display: block; font-size: 17px; font-weight: 700">{a}</b><span style="font-size: 11.5px; color: {MUTED}">{b}</span></div>' for a, b in [("۵۱۲", "لباس"), ("۸۴", "استایل"), ("۴۲", "دنبال‌کننده"), ("۳۸", "دنبال‌شده")])
    return f'''
{topbar(ib("plane", "سفرها", href="TripNew.dc.html"), ib("gear", "تنظیمات"), '<span style="font-size: 15px; font-weight: 600">niloofar.style</span>')}
<div style="display: flex; flex-direction: column; align-items: center; gap: 6px; padding-top: 4px">
<div style="width: 96px; height: 130px; background: {PANEL}; border-radius: 16px; display: flex; align-items: flex-end; justify-content: center; overflow: hidden">{figure("#F4F2EC", "#2A2724", "#1E1C1A", w=60, layer="#22304F")}</div>
<b style="font-size: 17px; font-weight: 700">نیلوفر</b>
<div style="display: flex; gap: 8px">{pill("ویرایش نمایه", "grey", h=34, small=True)}{pill("آواتار من", "grey", h=34, small=True, href="Avatar.dc.html")}</div>
</div>
<div style="display: flex; padding: 16px 10px 4px">{stats}</div>
<div style="display: flex; justify-content: space-between; align-items: center; padding: 14px 16px 8px"><b style="font-size: 15px; font-weight: 600">لوک‌بوک‌ها</b>{ib("plus", "لوک‌بوک جدید", 32)}</div>
{hscroll(books, gap=8)}
<div style="display: flex; justify-content: space-between; align-items: center; padding: 16px 16px 8px"><b style="font-size: 15px; font-weight: 600">سفرها</b><a href="TripNew.dc.html" style="font-size: 13px">+ سفر جدید</a></div>
<a href="TripPacking.dc.html" style="margin: 0 16px; display: flex; align-items: center; gap: 12px; border: 1px solid {LINE}; border-radius: 14px; padding: 10px; text-decoration: none; color: {INK}"><span style="width: 44px; height: 44px; border-radius: 10px; background: {PANEL}; display: flex; align-items: center; justify-content: center">{icon("plane", 20)}</span><div style="flex: 1; line-height: 1.35"><b style="font-size: 13.5px; font-weight: 600">استانبول و کاپادوکیه</b><p style="font-size: 11.5px; color: {MUTED}">۷ روز دیگر · ۲۹ تکه · ۶ استایل</p></div>{icon("left", 18)}</a>'''


ROWS = [
    ("r1", "Entry", ["Main.dc.html", "Quiz.dc.html", "SignIn.dc.html"]),
    ("r2", "Home & stylist", ["Today.dc.html", "Stylist.dc.html", "StylistResult.dc.html", "Avatar.dc.html", "Calendar.dc.html"]),
    ("r3", "Closet", ["Closet.dc.html", "AddToCloset.dc.html", "Scan.dc.html", "Review.dc.html", "Item.dc.html", "Wishlist.dc.html"]),
    ("r4", "Trips", ["TripNew.dc.html", "TripBag.dc.html", "TripActivities.dc.html", "TripPacking.dc.html"]),
    ("r5", "Discover & me", ["Discover.dc.html", "Profile.dc.html"]),
]


def build(which):
    for p in which:
        title, f, tab, bg = S[p]
        open(os.path.join(ROOT, p), "w").write(page(title, f(), tab, bg))
        print(p)


def canvas(old_path):
    old = json.load(open(old_path))
    boards, order, notes = {}, [], {}
    y = 0
    for nid, label, files in ROWS:
        notes[nid] = {"x": 0, "y": y - 260, "text": label, "kind": "title1", "maxW": 6 * 470 - 80}
        for i, fn in enumerate(files):
            boards[fn] = {"x": i * 470, "y": y, "w": W, "h": H, "title": S[fn][0], "radius": 36}
            order.append(fn)
        y += H + 420
    notes["look"] = {"x": 2900, "y": 0, "w": 420, "fill": "gray",
                     "text": "v2, benchmarked on Alta's public screens: white UI, black pill buttons, product cut-outs on light-grey panels, centred wordmark top bar with week strip of avatar outfits, outfit cards with like / edit / dislike / share + black CTA, chat-first stylist with a closet-mode composer, and a 3-step trip wizard leading to a packing list. Poosha keeps its own wordmark, Persian copy, icons and illustrations."}
    old.update({"boards": boards, "order": order, "notes": notes})
    return old


if __name__ == "__main__":
    which = sys.argv[1:] or list(S)
    build(which)
    if not sys.argv[1:]:
        c = canvas(os.path.join(ROOT, "canvas.json"))
        json.dump(c, open(os.path.join(ROOT, "canvas.json"), "w"), ensure_ascii=False, indent=1)
