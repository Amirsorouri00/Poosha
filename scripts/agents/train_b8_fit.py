"""B8 size and fit advisor: body (height, weight, age, body type) + garment (category, size) → small / fit / large.

Laptop agent (small gradient-boosted trees, scikit-learn, also small enough for the phone later). Data: RentTheRunway + ModCloth fit
reviews (Misra et al., UCSD; research data → "research"). The app asks it for each size and suggests the one most
likely to "fit".

Run:  ~/PooshaModels/agents-venv/bin/python -I scripts/agents/train_b8_fit.py
"""
import gzip, json, pickle, re, sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
from sklearn.ensemble import HistGradientBoostingClassifier
import numpy as np
import pandas as pd

from common import AGENTS, DATA, log, write_card

FIT = {"small": 0, "fit": 1, "large": 2}
CAT = {"dress": "dress", "gown": "dress", "sheath": "dress", "shift": "dress", "jumpsuit": "dress", "romper": "dress", "maxi": "dress",
       "top": "top", "blouse": "top", "shirt": "top", "sweater": "top", "tee": "top", "jacket": "layer", "coat": "layer", "blazer": "layer",
       "pants": "bottom", "skirt": "bottom", "jeans": "bottom", "leggings": "bottom", "shorts": "bottom", "trousers": "bottom"}


def height_cm(s):
    m = re.match(r"(\d)' ?(\d+)", str(s))
    return int(m.group(1)) * 30.48 + int(m.group(2)) * 2.54 if m else np.nan


def load():
    rows = []
    for line in gzip.open(DATA / "fit/renttherunway.json.gz", "rt"):
        r = json.loads(line)
        if r.get("fit") not in FIT:
            continue
        w = re.match(r"(\d+)lbs", str(r.get("weight", "")))
        rows.append(dict(height=height_cm(r.get("height")), weight=int(w.group(1)) * 0.4536 if w else np.nan,
                         age=float(r["age"]) if r.get("age") else np.nan, body=r.get("body type") or "unknown",
                         cat=CAT.get(r.get("category", ""), "other"), size=float(r.get("size", np.nan)), y=FIT[r["fit"]]))
    return pd.DataFrame(rows)


def main():
    df = load()
    df["body"] = df["body"].astype("category"); df["cat"] = df["cat"].astype("category")
    X, y = df[["height", "weight", "age", "body", "cat", "size"]], df["y"]
    rng = np.random.RandomState(7); idx = rng.permutation(len(df)); n = len(df)
    te, tr = idx[: n // 10], idx[n // 10:]
    log(f"b8 rows {n}: {df.y.value_counts().to_dict()}")
    m = HistGradientBoostingClassifier(max_iter=400, learning_rate=0.05, max_leaf_nodes=63, 
                                       categorical_features="from_dtype", random_state=7)
    m.fit(X.iloc[tr], y.iloc[tr])
    from sklearn.metrics import roc_auc_score
    pr = m.predict_proba(X.iloc[te]); p = pr.argmax(1); yt = y.iloc[te].values
    auc = {k: round(float(roc_auc_score(yt == v, pr[:, v])), 3) for k, v in FIT.items()}
    acc = float((p == yt).mean())
    per = {k: round(float((p[yt == v] == v).mean()), 3) for k, v in FIT.items()}
    base = float((yt == 1).mean())
    log(f"test acc {acc:.3f} (always 'fit' would be {base:.3f}); recall by class {per}; AUC by class {auc}")
    out = AGENTS / "b8-fit"; out.mkdir(parents=True, exist_ok=True)
    pickle.dump(dict(model=m, body=list(df["body"].cat.categories), cat=list(df["cat"].cat.categories)), open(out / "model.pkl", "wb"))
    write_card("b8-fit", version="0.1", task="body + garment size → small / fit / large", base="scikit-learn HistGradientBoosting (BSD)",
               data="RentTheRunway fit reviews (UCSD research data)", licence="research", runs_on=["laptop"],
               test=dict(acc=round(acc, 3), always_fit_baseline=round(base, 3), recall=per, auc=auc), test_size=len(te),
               note="Weak (AUC 0.58-0.67): body measurements alone barely predict fit. Needs the user's own kept/returned sizes and a size chart per brand. Demo only; US numeric sizes.")
    log(f"saved {out}")


if __name__ == "__main__":
    main()
