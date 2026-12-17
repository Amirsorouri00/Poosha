"""Agent quality report from the laptop's agent_log table (filled by the app while you test).

For each agent: calls, where they ran (phone/laptop/rules), fallbacks, median latency by tier, and how users treated the
answers: kept / edited / deleted / regenerated. "Kept rate" is the closest thing to real accuracy we have; edits show
which field was wrong and what the right value was.

Run:  POOSHA_DB_URL=postgresql+psycopg://poosha:poosha@127.0.0.1:5432/poosha apps/api/.venv/bin/python scripts/agents/report.py [--agent a3-attributes] [--days 7]
"""
import argparse, collections, os, statistics, time

from sqlalchemy import create_engine, text

ap = argparse.ArgumentParser()
ap.add_argument("--agent")
ap.add_argument("--days", type=float, default=30)
a = ap.parse_args()
eng = create_engine(os.environ.get("POOSHA_DB_URL", "postgresql+psycopg://poosha:poosha@127.0.0.1:5432/poosha"))
since = time.time() - a.days * 86400
with eng.connect() as c:
    rows = c.execute(text("select * from agent_log where ts > :t" + (" and agent = :a" if a.agent else "") + " order by ts"),
                     dict(t=since, a=a.agent)).mappings().all()

calls = {r["call_id"]: r for r in rows if r["kind"] == "call"}
outcomes = collections.defaultdict(list)
for r in rows:
    if r["kind"] == "outcome":
        outcomes[r["call_id"]].append(r)

by_agent = collections.defaultdict(list)
for r in calls.values():
    by_agent[r["agent"]].append(r)

print(f"Agent log, last {a.days:g} days: {len(calls)} calls, {sum(len(v) for v in outcomes.values())} outcomes\n")
for agent, rs in sorted(by_agent.items()):
    ran = collections.Counter(r["ran_on"] for r in rs)
    fb = sum(1 for r in rs if r["fallback_from"])
    lat = collections.defaultdict(list)
    for r in rs:
        lat[(r["ran_on"], r["tier"])].append(r["ms"])
    oc = collections.Counter(outcomes[r["call_id"]][-1]["outcome"] for r in rs if outcomes[r["call_id"]])
    judged = sum(oc.values())
    print(f"== {agent}  ({len(rs)} calls; models: {', '.join(sorted({r['model'] for r in rs}))})")
    print(f"   ran on: {dict(ran)}   fallbacks: {fb}   mean confidence: {statistics.mean(r['confidence'] for r in rs):.2f}")
    print("   latency (median ms): " + ", ".join(f"{k[0]}/{k[1]} {statistics.median(v):.0f}" for k, v in sorted(lat.items())))
    if judged:
        print(f"   user outcome: {dict(oc)}   kept rate: {oc['kept'] / judged:.0%} of {judged} judged")
    edits = collections.Counter()
    for r in rs:
        for o in outcomes[r["call_id"]]:
            for field, (said, now) in (o["edit"] or {}).items():
                edits[(field, str(said), str(now))] += 1
    for (field, said, now), n in edits.most_common(8):
        print(f"   corrected {field}: {said} → {now}  ×{n}")
    worst = sorted((r for r in rs if outcomes[r["call_id"]] and outcomes[r["call_id"]][-1]["outcome"] != "kept"), key=lambda r: -r["confidence"])[:3]
    for r in worst:
        print(f"   confident miss: conf {r['confidence']:.2f} said {str(r['output'])[:120]}")
    print()
