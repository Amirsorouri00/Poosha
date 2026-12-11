"""Exercise only disposable owners in a temporary private SQLite database."""
import json
import os
from pathlib import Path
import secrets
import sqlite3
import tempfile
import account_http as http
import accounts

with tempfile.TemporaryDirectory() as tmp:
    database=Path(tmp)/"test.sqlite"
    os.environ.update(POOSHA_ACCOUNT_DB=str(database),POOSHA_BETA_SIGNALS="1")
    passwords={n:secrets.token_urlsafe(24) for n in ("alpha","bravo")}
    for name,p in passwords.items():accounts.provision(name,p)
    http.port=0
    proc,http.port=http.start()
    try:
        a,ak=http.login("alpha",passwords["alpha"])
        a2,ak2=http.login("alpha",passwords["alpha"])
        b,bk=http.login("bravo",passwords["bravo"])
        states={n:http.snapshot(n) for n in passwords}
        for name,(cookie,key) in {"alpha":(a,ak),"bravo":(b,bk)}.items():
            assert http.request("/account/state",dict(state=states[name],expected=None),cookie,key)[0]==200
        def share(name,recipient,cookie,key):
            url="/account/sharing?look="+states[name]["saved"][0]["id"]
            code,body,_=http.request(url,dict(recipient=recipient,revision=1),cookie,key)
            assert code==201
            return json.loads(body)["path"]
        link=share("alpha","bravo",a,ak)
        incoming=share("bravo","alpha",b,bk)
        accounts.issue_reset("alpha",Path(tmp)/"one-time-code")
        for name,(cookie,key) in {"alpha":(a,ak),"bravo":(b,bk)}.items():
            status,body,_=http.request("/account/export",None,cookie,key)
            export=json.loads(body)
            assert status==200 and export["username"]==name and export["snapshot"]==states[name]
            assert len(export["authoredShares"])==1 and export["activation"]["firstSave"]
            assert set(export)=={"format","username","snapshot","authoredShares","activation"}
            assert all(s not in body for s in (cookie,key,passwords[name],link,incoming))
        phrase="حذف حساب"
        deletion=dict(password=passwords["alpha"],confirmation=phrase)
        assert http.request("/account/export")[0]==401
        assert http.request("/account/export",None,b,ak)[0]==401
        assert http.request("/account/delete",deletion)[0]==401
        assert http.request("/account/delete",dict(deletion,password="incorrect"),a,ak)[0]==403
        assert http.request("/account/delete",dict(deletion,confirmation=""),a,ak)[0]==400
        assert http.request("/account/delete",dict(deletion,name="bravo"),a,ak)[0]==400
        assert http.request(link,None,b)[0]==200
        assert http.request("/account/delete",deletion,a,ak)[0]==200
        for cookie,key in ((a,ak),(a2,ak2)):
            assert http.request("/account/state",None,cookie,key)[0]==401
            assert http.request("/account/export",None,cookie,key)[0]==401
        assert http.request("/account/login",dict(name="alpha",password=passwords["alpha"]))[0]==401
        assert http.request(link,None,b)[0]==404
        assert json.loads(http.request("/account/export",None,b,bk)[1])["snapshot"]==states["bravo"]
        with sqlite3.connect(database) as db:
            for table in ("users","sessions","activation","resets"):
                assert not db.execute("SELECT 1 FROM "+table+" WHERE name='alpha'").fetchone()
            assert not db.execute("SELECT 1 FROM look_shares WHERE owner='alpha' OR recipient='alpha'").fetchone()
        print("PASS owner exports, reauthentication, Persian confirmation, two sessions revoked, shares and reset removed, second closet preserved")
    finally:
        proc.terminate();proc.wait()
