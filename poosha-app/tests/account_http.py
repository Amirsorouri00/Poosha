"""Focused private account journey with two synthetic wardrobes and a real server restart."""
import http.client
import json
import os
import re
import secrets
import subprocess
import sys
import tempfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"server"))
import accounts


def start():
    # Bind atomically to a free loopback port; restart on exactly the same origin.
    code = ("import sys;sys.path.insert(0,'server');from serve import Handler,PrivateServer;"
            "s=PrivateServer(('127.0.0.1',int(sys.argv[1])),Handler);"
            "print(s.server_port,flush=True);s.serve_forever()")
    proc = subprocess.Popen([sys.executable,"-c",code,str(port)],cwd=ROOT,stdout=subprocess.PIPE,text=True)
    return proc,int(proc.stdout.readline())


def request(path, data=None, cookie="", binding=""):
    conn=http.client.HTTPConnection("127.0.0.1",port,timeout=5)
    headers={"Cookie":cookie,"X-Poosha-Session":binding,"Content-Type":"application/json",
             "Origin":f"http://127.0.0.1:{port}"}
    try:
        conn.request("POST" if data is not None else "GET",path,
                     json.dumps(data) if data is not None else None,headers)
        res=conn.getresponse()
        return res.status,res.read().decode(),res.getheader("Set-Cookie","")
    finally:
        conn.close()


def login(name,password):
    status,_,cookie=request("/account/login",dict(name=name,password=password))
    assert status==200
    cookie=cookie.split(";")[0]
    status,page,_=request("/account/",cookie=cookie)
    assert status==200 and "src/account-storage.js" in page and "src/storage.js" not in page
    binding=re.search('name="account-binding" content="([0-9a-f]{64})"',page)[1]
    return cookie,binding


def snapshot(name):
    code="""
const M=require('./src/model'),s=M.seed(true);
s.wardrobe=['top','bottom','shoes'].map((category,i)=>({id:process.argv[1]+i,name:process.argv[1]+i,category,color:'',occasions:[],image:'',brand:'',season:'',sample:false,source:'product-text'}));
s.look=M.suggest(s.wardrobe,'daily',s.prefs);
const snapshot={...M.saveLook(s,s.look),_revision:1};require('./src/recovery').validate(snapshot);console.log(JSON.stringify(snapshot));
"""
    state=json.loads(subprocess.check_output(["node","-e",code,name],cwd=ROOT))
    assert len(state["saved"])==1 and set(state["saved"][0]["ids"])=={g["id"] for g in state["wardrobe"]}
    return state


if __name__=='__main__':
    with tempfile.TemporaryDirectory() as tmp:
        os.environ.update(POOSHA_ACCOUNT_DB=str(Path(tmp)/"beta.db"),POOSHA_ENABLE_AI="0",POOSHA_ENABLE_VISION="0")
        passwords={n:secrets.token_urlsafe(24) for n in ("alpha","bravo")}
        for n,p in passwords.items(): accounts.provision(n,p)
        port=0
        proc,port=start()
        try:
            assert "src/storage.js" in request("/")[1] and 'type="password"' in request("/account/")[1]
            assert request("/account/login",dict(name="alpha",password="wrong"))[0]==401
            assert request("/account/state")[0]==401
            sessions={n:login(n,p) for n,p in passwords.items()}
            states={n:snapshot(n) for n in passwords}
            for n,(cookie,key) in sessions.items():
                assert request("/account/state",None,cookie,key)[:2]==(200,"null")
                assert request("/account/state",dict(state=states[n],expected=None),cookie,key)[0]==200
            a,ak=sessions["alpha"];b,bk=sessions["bravo"]
            assert request("/account/api/tryon")[0]==401
            assert json.loads(request("/account/api/tryon",None,a,ak)[1])=={"enabled":False}
            assert request("/account/api/tryon",{"consent":False},a,ak)[0]==403
            assert request("/account/api/tryon",{"consent":True},a,ak)[0]==503
            # Start at the owner's private preview and follow the issued recipient link.
            from urllib.parse import quote
            from html import escape
            look=states["alpha"]["saved"][0]
            share="/account/sharing?look="+quote(look["id"],safe="")
            preview_status,preview_page,_=request(share,None,a)
            assert preview_status==200 and 'ساخت پیوند خصوصی' in preview_page
            content=accounts.private_share.preview(dict(title=look["title"],items=[
                next(g["name"] for g in states["alpha"]["wardrobe"] if g["id"]==i) for i in look["ids"]]))
            assert content in preview_page
            grant=dict(recipient="bravo",revision=1)
            assert request(share,dict(grant,revision=0),a,ak)[0]==400
            def issue():
                status,body,_=request(share,grant,a,ak)
                assert status==201
                return json.loads(body)["path"]
            link=issue()
            status,body,_=request(link,None,b)
            assert status==200 and body==accounts.private_share.page('استایل دریافتی',content)
            assert request(link)[0]==401
            third_password=secrets.token_urlsafe(24)
            accounts.provision("charlie",third_password)
            c,ck=login("charlie",third_password)
            assert request(link,None,c)[0]==404
            revoke=dict(revoke=link.split("/")[-1])
            assert request(share,revoke,b,bk)[0]==404
            assert request("/account/logout",{},b,bk)[0]==200
            assert request(link,None,b)[0]==401
            b,bk=login("bravo",passwords["bravo"])
            assert request(link,None,b)[0]==200
            assert request(share,revoke,a,ak)[0]==200 and request(link,None,b)[0]==404
            link=issue()
            with accounts.sqlite3.connect(accounts.db_path()) as db:
                db.execute("UPDATE look_shares SET expires=0 WHERE token=?",(link.split("/")[-1],))
            assert request(link,None,b)[0]==404
            print("PASS: selected look preview, recipient-only HTML, logout, owner revocation and expiry")
            assert request("/account/state",None,a,bk)[0]==401
            assert request("/account/state?name=bravo",None,a,ak)[0]==404
            assert request("/account/state",dict(state=states["alpha"],expected=None),a,ak)[0]==409
            assert 'name="token"' in request("/account/reset")[1]
            handoff=Path(tmp)/"first-code"
            accounts.issue_reset("alpha",handoff)
            assert handoff.stat().st_mode & 0o777 == 0o600
            new_password=secrets.token_urlsafe(24)
            payload=dict(token=handoff.read_text().strip(),password=new_password)
            with accounts.sqlite3.connect(accounts.db_path()) as db:
                db.execute("UPDATE resets SET expires=0 WHERE name='alpha'")
            assert request("/account/reset",payload)[0]==400
            assert request("/account/state",None,a,ak)[0]==200
            other_cookie,other_key=login("alpha",passwords["alpha"])
            handoff=Path(tmp)/"second-code"
            accounts.issue_reset("alpha",handoff)
            payload["token"]=handoff.read_text().strip()
            assert request("/account/reset",payload)[0]==200
            assert request("/account/reset",payload)[0]==400
            for cookie,key in [(a,ak),(other_cookie,other_key)]:
                assert request("/account/state",None,cookie,key)[0]==401
            assert request("/account/login",dict(name="alpha",password=passwords["alpha"]))[0]==401
            passwords["alpha"]=new_password
            assert json.loads(request("/account/state",None,b,bk)[1])==states["bravo"]
            assert request("/account/logout",{},b,bk)[0]==200
            proc.terminate();proc.wait();proc,port=start()
            for n,p in passwords.items():
                cookie,key=login(n,p)
                status,body,_=request("/account/state",None,cookie,key)
                assert status==200 and json.loads(body)==states[n]
                assert request("/account/logout",{},cookie,key)[0]==200
            print("PASS: two isolated closets and owned outfits, session binding, stale write, logout, restart and reopen")
        finally:
            proc.terminate();proc.wait()
