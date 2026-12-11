"""Private beta launcher and offline operator commands. Python 3.10+."""
import argparse
import getpass
import json
import os
from pathlib import Path
import sqlite3
import sys
import tempfile
from contextlib import closing
import accounts
from serve import Handler, PrivateServer

PROJECT = Path(__file__).resolve().parents[1]
DEFAULT_DATA = Path.home()/".local"/"share"/"poosha-private-beta"


def snapshot(source, target):
    # Publish only a complete new file. Never replace a live or existing database.
    target=target.resolve()
    if not source.is_file() or target.is_relative_to(PROJECT.parent):
        raise ValueError("Use an existing source and a new destination outside the project")
    with tempfile.TemporaryDirectory(dir=target.parent) as temp:
        stage=Path(temp)/"snapshot.sqlite"
        with closing(sqlite3.connect(source.resolve().as_uri()+"?mode=ro",uri=True)) as src, closing(sqlite3.connect(stage)) as dst:
            src.backup(dst)
            if dst.execute("PRAGMA integrity_check").fetchone()!=("ok",):
                raise ValueError("Snapshot integrity check failed")
            dst.execute("SELECT name,snapshot,revision FROM users LIMIT 0")
            # Recovery copies retain account credentials but never reopen old sessions, reset links or shares.
            for table in ("sessions","resets","look_shares"):
                if dst.execute("SELECT 1 FROM sqlite_master WHERE type='table' AND name=?",(table,)).fetchone():
                    dst.execute("DELETE FROM "+table)
            dst.commit()
            dst.execute("VACUUM")
        stage.chmod(0o600)
        os.link(stage,target)


def main():
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--data",type=Path,default=DEFAULT_DATA)
    sub=parser.add_subparsers(dest="action")
    launch=sub.add_parser("launch")
    launch.add_argument("--port",type=int,default=48470)
    add=sub.add_parser("add-user");add.add_argument("name")
    for action in ("backup","restore"):
        cmd=sub.add_parser(action);cmd.add_argument("file",type=Path)
    sub.add_parser("score")
    args=parser.parse_args()
    os.umask(0o077)
    folder=args.data.resolve()
    if folder.is_relative_to(PROJECT.parent):
        parser.error("Keep private data outside the extracted project")
    folder.mkdir(mode=0o700,parents=True,exist_ok=True)
    if folder.stat().st_mode & 0o077 or folder.stat().st_uid!=os.getuid():
        parser.error("Use an owner-only data directory")
    db=folder/"accounts.sqlite"
    if db.is_symlink() or (db.exists() and (db.stat().st_mode & 0o077 or db.stat().st_uid!=os.getuid())):
        parser.error("Account database must be an owner-only regular file")
    for key in list(os.environ):
        if key.startswith(("POOSHA_","LITELLM_")):
            del os.environ[key]
    os.environ["POOSHA_ACCOUNT_DB"]=str(db)
    if (args.action=="add-user" or (args.action in (None,"launch") and not db.exists())) and not sys.stdin.isatty():
        parser.error("Provision the first account from an interactive operator terminal")
    if args.action=="add-user":
        accounts.provision(args.name,getpass.getpass("New password (12+ characters): "));return
    if args.action=="backup":
        snapshot(db,args.file);return
    if args.action=="restore":
        snapshot(args.file,db);return
    if args.action=="score":
        with closing(sqlite3.connect(db.as_uri()+"?mode=ro",uri=True)) as conn:
            exists=conn.execute("SELECT 1 FROM sqlite_master WHERE name='activation'").fetchone()
            result=conn.execute("SELECT count(*),count(CASE WHEN first_save-started<=604800 THEN 1 END) FROM activation WHERE started<=CAST(strftime('%s','now') AS INTEGER)-604800").fetchone() if exists else (0,0)
            print(json.dumps(dict(mature_accounts=result[0],activated_within_week=result[1])))
        return
    if not db.exists():
        name=input("First beta username: ").strip()
        accounts.provision(name,getpass.getpass("New password (12+ characters): "))
    with closing(sqlite3.connect(db.as_uri()+"?mode=rw",uri=True)) as conn:
        if not conn.execute("SELECT 1 FROM users LIMIT 1").fetchone():
            parser.error("Provision a user with add-user before launch")
    os.environ["POOSHA_BETA_SIGNALS"]="1"
    if (folder/"merchant.sqlite").is_file():
        os.environ["POOSHA_FEED_DB"]=str(folder/"merchant.sqlite")
    with PrivateServer(("127.0.0.1",getattr(args,"port",48470)),Handler) as server:
        server.beta=True
        print(f"Open http://127.0.0.1:{server.server_port}/account/",flush=True)
        server.serve_forever()


if __name__=="__main__":main()
