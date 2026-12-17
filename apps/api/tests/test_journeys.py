"""Run as a standalone unittest module. No network, production DB, or delivery."""
import json
import os
import secrets
import tempfile
import unittest
from datetime import date, timedelta
from pathlib import Path
from unittest.mock import patch

from fastapi.testclient import TestClient


class Journeys(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        tmp = tempfile.TemporaryDirectory()
        cls.addClassCleanup(tmp.cleanup)
        cls.root = Path(tmp.name)
        env = patch.dict(os.environ, {
            "POOSHA_DB_URL": "sqlite:///" + str(cls.root / "accounts.db"),
            "POOSHA_MEDIA_DIR": str(cls.root / "photos"),
            "POOSHA_CATALOG_DIR": str(cls.root),
            "POOSHA_DEV": "1", "POOSHA_JWT_SECRET": secrets.token_hex(32),
            "POOSHA_S3_ENDPOINT": "", "POOSHA_SMTP_HOST": "",
        })
        env.start()
        cls.addClassCleanup(env.stop)
        from poosha_api.main import app
        cls.http = TestClient(app)

    def login(self, target):
        with patch("poosha_api.auth.deliver"):
            code = self.http.post("/auth/otp/request", json={"target": target}).json()["devCode"]
        r = self.http.post("/auth/otp/verify", json={"target": target, "code": code})
        return {"Authorization": "Bearer " + r.json()["access"]}

    def test_isolation_tombstones_and_conflict(self):
        a, b = [self.login(f"{k}@example.invalid") for k in ("first", "second")]
        def sync(headers, changes=(), since=0):
            return self.http.post("/sync", headers=headers, json={"since": since, "changes": changes})
        changes = [{"id": k, "kind": k, "updatedAt": 3, "data": {"id": k}} for k in
                   ("garment", "wish", "collection", "trip", "look", "plan")]
        self.assertEqual(sync(a, changes).json()["changes"], [])
        self.assertEqual(sync(b).json()["changes"], [])
        self.assertEqual(len(sync(a).json()["changes"]), 6)
        cursor = sync(a).json()["cursor"]
        conflict = sync(a, [dict(changes[0], updatedAt=1)], cursor).json()
        self.assertEqual(conflict["changes"][0]["updatedAt"], 3)
        self.assertEqual(sync(a, changes * 2).status_code, 422)
        self.assertEqual(sync(a, [dict(changes[0], data={"id": "other"})]).status_code, 422)
        sync(a, [dict(changes[1], deleted=True, updatedAt=4)])
        self.assertTrue(sync(a, since=cursor).json()["changes"][0]["deleted"])
        self.assertEqual(sync(b).json()["changes"], [])
        self.assertEqual(sync({}).status_code, 401)

    def test_shop_never_returns_stale_or_unavailable(self):
        current = dict(title="کفش", shop="store", color="navy", category="shoes",
                       collectedAt=date.today().isoformat(), available=True, brand="الف",
                       brandSlug="brand", url="https://example.invalid/item", id="a")
        stale = (date.today() - timedelta(days=8)).isoformat()
        file = self.root / "feed.json"
        file.write_text(json.dumps({"products": [current, dict(current, id="b", collectedAt=stale),
            dict(current, id="c", available=False), dict(current, id="d", collectedAt="")]}))
        get = lambda: self.http.get("/shops/products", params={"q": "الف"}).json()["products"]
        self.assertEqual([x["id"] for x in get()], ["a"])
        file.unlink()
        self.assertEqual(get(), [])


if __name__ == "__main__":
    unittest.main()
