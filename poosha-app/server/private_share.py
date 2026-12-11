"""Recipient-bound snapshots of one saved look. Only title and garment names are copied."""
from html import escape
import json
import secrets
import time
from urllib.parse import parse_qs, urlsplit

SCHEMA = """CREATE TABLE IF NOT EXISTS look_shares(
 token TEXT PRIMARY KEY, owner TEXT NOT NULL, recipient TEXT NOT NULL,
 content TEXT NOT NULL, expires INTEGER NOT NULL)"""


def page(title, body):
    return ('<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8">'
            '<meta name="viewport" content="width=device-width,initial-scale=1">'
            '<meta name="referrer" content="no-referrer"><title>'+title+'</title>'
            '<link rel="stylesheet" href="/src/style.css"><main class="page"><h1>'+title+'</h1>'+body+'</main></html>')


def preview(content):
    return '<h2>'+escape(content['title'])+'</h2><ul>'+''.join(
        '<li>'+escape(name)+'</li>' for name in content['items'])+'</ul>'


def handle(h, db, session, payload, reply):
    route=urlsplit(h.path)
    if not session:
        return reply(h,401,page('ورود لازم است','<a href="/account/">ورود به حساب</a><p>پس از ورود، پیوند را دوباره باز کنید.</p>'),html=True)
    owner,binding=session
    db.execute(SCHEMA)
    now=int(time.time())
    if h.command=='GET' and route.path.startswith('/account/shared/'):
        token=route.path.removeprefix('/account/shared/')
        row=db.execute("SELECT content FROM look_shares WHERE token=? AND recipient=? AND expires>?",
                       (token,owner,now)).fetchone()
        if not row:
            return reply(h,404,page('پیوند در دسترس نیست',''),html=True)
        return reply(h,200,page('استایل دریافتی',preview(json.loads(row[0]))),html=True)
    if route.path!='/account/sharing':
        return reply(h,404,{})
    if h.command=='POST' and h.headers.get('X-Poosha-Session')!=binding:
        return reply(h,401,{})
    if h.command=='POST' and set(payload)=={'revoke'} and isinstance(payload['revoke'],str):
        changed=db.execute("DELETE FROM look_shares WHERE owner=? AND token=?",(owner,payload['revoke']))
        db.commit()
        return reply(h,200 if changed.rowcount else 404,{})
    raw=db.execute("SELECT snapshot FROM users WHERE name=?",(owner,)).fetchone()[0]
    state=json.loads(raw) if raw else {}
    look_id=parse_qs(route.query).get('look',[''])[0]
    look=next((item for item in state.get('saved',[]) if item['id']==look_id),None)
    clothes={g['id']:g['name'] for g in state.get('wardrobe',[])}
    content=None
    if look and look['ids'] and all(i in clothes for i in look['ids']):
        content={'title':look['title'],'items':[clothes[i] for i in look['ids']]}
    if h.command=='POST':
        recipient=payload.get('recipient')
        if (not content or set(payload)!={'recipient','revision'} or payload['revision']!=state.get('_revision')
                or not isinstance(recipient,str) or recipient==owner or
                not db.execute('SELECT 1 FROM users WHERE name=?',(recipient,)).fetchone()):
            return reply(h,400,{})
        token=secrets.token_urlsafe(32)
        db.execute('INSERT INTO look_shares VALUES(?,?,?,?,?)',
                   (token,owner,recipient,json.dumps(content,ensure_ascii=False),now+86400))
        db.commit()
        return reply(h,201,{'path':'/account/shared/'+token})
    body='<a href="/account/">بازگشت به پوشا</a>'
    if content:
        body+='<p>گیرنده فقط عنوان و نام این لباس‌ها را تا ۲۴ ساعت می‌بیند.</p>'+preview(content)
        body+='<form><label>نام کاربری گیرنده <input name="recipient" required></label><button>ساخت پیوند خصوصی</button></form>'
    body+='<h2>پیوندهای فعال من</h2>'
    for token,recipient,stored in db.execute('SELECT token,recipient,content FROM look_shares WHERE owner=? AND expires>? ORDER BY expires DESC',(owner,now)):
        body+=('<section><p>'+escape(json.loads(stored)['title'])+' · '+escape(recipient)+'</p>'
               '<label>پیوند برای گیرنده <input readonly dir="ltr" data-link="'+token+'"></label> '
               '<button data-revoke="'+token+'">لغو دسترسی</button></section>')
    body+='<p role="alert"></p><script>const binding="'+binding+'";const revision='+str(int(state.get('_revision',0)))+';</script><script src="/src/private-share.js"></script>'
    return reply(h,200,page('اشتراک خصوصی استایل',body),html=True)
