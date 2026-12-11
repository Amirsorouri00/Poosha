"""Publish one authorized merchant snapshot from a local file; never fetch merchant data."""
import argparse
from contextlib import closing
from datetime import datetime, timezone
from html import escape
import json
import os
from pathlib import Path
import sqlite3
import subprocess
from urllib.parse import urlsplit, unquote

ROOT=Path(__file__).resolve().parents[1]
SCHEMA="CREATE TABLE IF NOT EXISTS feed(merchant TEXT PRIMARY KEY,stamp REAL,body TEXT,history TEXT)"


def stamp(value):
    dt=datetime.fromisoformat(value.replace("Z","+00:00"))
    if dt.tzinfo is None:
        raise ValueError("Snapshot requires a timezone")
    return dt.timestamp()


def refresh(filename, merchant, host):
    if filename.stat().st_size>4_000_000:
        raise ValueError("Feed too large")
    feed=json.loads(filename.read_text())
    if set(feed)!={"asOf","products"} or not isinstance(feed["products"],list) or len(feed["products"])>5000:
        raise ValueError("Expected a complete snapshot")
    version=stamp(feed["asOf"])
    if version>datetime.now(timezone.utc).timestamp():
        raise ValueError("Future snapshot")
    products=[];links={}
    for source in feed["products"]:
        row=dict(source)
        link=row.pop("listing",None)
        if row["merchantId"]!=merchant or stamp(row["observedAt"])>version:
            raise ValueError("Unexpected merchant or observation date")
        if link is not None:
            u=urlsplit(link)
            if (u.scheme!="https" or u.netloc!=host or u.username or u.password or
                    any(c.isspace() or ord(c)<32 or c==chr(92) for c in link)):
                raise ValueError("Listing outside approved HTTPS host")
        elif row.get("sample") is not True:
            raise ValueError("Seller listing required")
        products.append(row)
        links[row["productId"]]=link
    with closing(sqlite3.connect(os.environ["POOSHA_FEED_DB"])) as db,db:
        db.execute(SCHEMA)
        db.execute("BEGIN IMMEDIATE")
        old=db.execute("SELECT stamp,body,history FROM feed WHERE merchant=?",(merchant,)).fetchone()
        if old and version<old[0]:
            raise ValueError("Older snapshot")
        history=json.loads(old[2]) if old else {}
        normalizer="""const C=require('./src/catalog');const [rows,old]=JSON.parse(require('fs').readFileSync(0,'utf8'));
if(!rows.length){console.log('[]')}else{const checked=C.parse(JSON.stringify(rows),'json',old);
if(checked.some(r=>r.error))process.exit(2);console.log(JSON.stringify(checked.map(r=>r.product)))}"""
        normalized=json.loads(subprocess.check_output(["node","-e",normalizer],cwd=ROOT,input=json.dumps([products,list(history.values())]).encode()))
        body=json.dumps({"products":normalized,"links":links},sort_keys=True)
        if old and old[0]==version and json.loads(old[1])!=json.loads(body):
            raise ValueError("Conflicting snapshot at same timestamp")
        history.update({p["id"]:p for p in normalized})
        db.execute("INSERT OR REPLACE INTO feed VALUES(?,?,?,?)",(merchant,version,body,json.dumps(history)))


def lookup(link):
    """Exact comparison against published listings; never dereference the input."""
    if not isinstance(link,str) or len(link)>4096 or not link.startswith("https://"):
        return {"status":"unknown"}
    config=os.getenv("POOSHA_FEED_DB")
    if not config or not Path(config).is_file():
        return {"status":"unknown"}
    matches=[]
    with closing(sqlite3.connect(Path(config).resolve().as_uri()+"?mode=ro",uri=True)) as db:
        for (body,) in db.execute("SELECT body FROM feed"):
            data=json.loads(body)
            matches.extend(p for p in data["products"] if data["links"].get(p["productId"])==link)
    if len(matches)!=1:
        return {"status":"ambiguous" if matches else "unknown"}
    product=matches[0]
    now=datetime.now(timezone.utc).timestamp()
    if not stamp(product["observedAt"])<=now<stamp(product["expiresAt"]) or product["stock"]!="in_stock":
        return {"status":"unavailable"}
    return {"status":"matched","product":product}


def serve(h,path):
    config=os.getenv("POOSHA_FEED_DB")
    records=[]
    if config and Path(config).is_file():
        with closing(sqlite3.connect(Path(config).resolve().as_uri()+"?mode=ro",uri=True)) as db:
            records=db.execute("SELECT merchant,body FROM feed").fetchall()
    merchants=[];offers=[]
    now=datetime.now(timezone.utc).timestamp()
    for merchant,body in records:
        merchants.append(merchant)
        data=json.loads(body)
        for p in data["products"]:
            if p["stock"]!="in_stock" or not stamp(p["observedAt"])<=now<stamp(p["expiresAt"]):
                continue
            offers.append(p)
            if path!="/api/merchant-listing/"+p["id"]:
                continue
            link=data["links"][p["productId"]]
            if link and not p["sample"]:
                h.send_response(302);h.send_header("Location",link);h.send_header("Cache-Control","no-store");h.send_header("Referrer-Policy","no-referrer");h.end_headers()
            else:
                html=('<!doctype html><html lang="fa" dir="rtl"><meta charset="utf-8"><title>آگهی نمونه</title><h1>'+escape(p["name"])+'</h1><p>آگهی آزمایشی · خرید غیرفعال</p><p>'+escape(p["price"]+' '+p["currency"]+' · '+p["source"])+'</p>').encode()
                h.send_response(200);h.send_header("Content-Type","text/html; charset=utf-8");h.send_header("Cache-Control","no-store");h.end_headers();h.wfile.write(html)
            return
    if path=="/api/merchant-feed":
        return h.json(200,{"merchants":merchants,"products":offers})
    return h.json(410,{"error":"Listing unavailable"})


if __name__=="__main__":
    parser=argparse.ArgumentParser()
    parser.add_argument("file",type=Path)
    parser.add_argument("--merchant",required=True)
    parser.add_argument("--listing-host",required=True)
    args=parser.parse_args()
    refresh(args.file,args.merchant,args.listing_host)
