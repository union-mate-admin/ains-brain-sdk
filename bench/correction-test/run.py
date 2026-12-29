"""Run the correction test against one memory service.

    python3 run.py --service naive
    python3 run.py --service ains_brain --groups mistake --limit 3 --out my-run.json

Each case runs on a fresh user, which is deleted at the end of the case (also after an error). Writes every raw answer and
every check to JSON, then prints one table. A case that hit an error is counted as errored, not as failed.
"""
import argparse
import importlib
import json
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import scoring  # noqa: E402
from adapters.base import TOP  # noqa: E402

NOT_SERVICES = {"__init__", "base", "template"}


def services():
    return sorted(f[:-3] for f in os.listdir(os.path.join(HERE, "adapters")) if f.endswith(".py") and f[:-3] not in NOT_SERVICES)


def load_cases(path=os.path.join(HERE, "cases.json")):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def _facts(out):
    """The adapter's answer as [{"text", "ended"}], first TOP only."""
    facts = []
    for f in list(out or [])[:TOP]:
        facts.append({"text": f, "ended": False} if isinstance(f, str) else {"text": f.get("text") or "", "ended": bool(f.get("ended"))})
    return facts


def run_case(svc, case):
    t0, answers, errors, user = time.monotonic(), {}, [], None
    retries0, refused0, unknown0 = (getattr(svc, k, 0) for k in ("retries", "refused", "unknown"))
    try:
        user = svc.new_user()
        for step in case["steps"]:
            svc.store(user, step["say"], step["at"])
            svc.settle(user)        # after every statement, so they are taken in the order they are sent
        for key, a in case["asks"].items():
            answers[key] = _facts(svc.ask(user, a["query"], a.get("as_of")))
    except Exception as e:  # noqa: BLE001 - recorded; the case counts as errored
        errors.append(f"{type(e).__name__}: {str(e)[:400]}")
    finally:
        if user is not None:
            try:
                svc.delete_user(user)
            except Exception as e:  # noqa: BLE001
                errors.append(f"delete_user: {type(e).__name__}: {str(e)[:300]}")
    checks = None if errors else scoring.score(case, answers)
    return {"id": case["id"], "answers": answers, "checks": checks,
            "groups": None if errors else scoring.by_group(checks), "errors": errors,
            "retries": getattr(svc, "retries", 0) - retries0, "refused": getattr(svc, "refused", 0) - refused0,
            "unknown": getattr(svc, "unknown", 0) - unknown0, "seconds": round(time.monotonic() - t0, 2)}


def table(records, groups, echo=print):
    rows = {}
    for case, rec in records:
        for g in dict.fromkeys(c["group"] for c in case["checks"]):
            if g not in groups:
                continue
            r = rows.setdefault(g, {"cases": 0, "passed": 0, "errored": 0})
            r["cases"] += 1
            if rec["errors"]:
                r["errored"] += 1
            elif rec["groups"][g]:
                r["passed"] += 1
    echo(f"{'group':14} {'cases':>6} {'passed':>7} {'errored':>8}")
    for g in groups:
        if g in rows:
            echo(f"{g:14} {rows[g]['cases']:6} {rows[g]['passed']:7} {rows[g]['errored']:8}")
    return rows


def main(argv=None):
    doc = load_cases()
    all_groups = list(doc["groups"])
    p = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    p.add_argument("--service", required=True, help=f"an adapter in adapters/: {', '.join(services())}")
    p.add_argument("--groups", default=",".join(all_groups), help=f"comma-separated, from: {', '.join(all_groups)}")
    p.add_argument("--limit", type=int, help="run only the first N selected cases")
    p.add_argument("--out", help="JSON file for raw answers and verdicts (default: <service>-results.json)")
    o = p.parse_args(argv)
    if o.service not in services():
        p.error(f"unknown service {o.service!r}; known: {', '.join(services())}")
    groups = [g.strip() for g in o.groups.split(",") if g.strip()]
    bad = [g for g in groups if g not in all_groups]
    if bad:
        p.error(f"unknown group(s) {', '.join(bad)}; known: {', '.join(all_groups)}")
    cases = [c for c in doc["cases"] if any(ch["group"] in groups for ch in c["checks"])][:o.limit]
    out = o.out or f"{o.service}-results.json"

    svc = importlib.import_module(f"adapters.{o.service}").Adapter()
    started = time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime())
    records = []
    for case in cases:
        rec = run_case(svc, case)
        records.append((case, rec))
        if rec["errors"]:
            verdict = "ERROR " + "; ".join(rec["errors"])[:120]
        else:
            verdict = " ".join(g + (":pass" if v else ":FAIL") for g, v in rec["groups"].items())
        print(f"{rec['id']:34} {verdict}  {rec['seconds']}s", flush=True)
        with open(out, "w", encoding="utf-8") as f:
            json.dump({"service": o.service, "started_utc": started, "groups": groups, "cases": [r for _, r in records]},
                      f, indent=1, ensure_ascii=False)
    print()
    summary = table(records, groups)
    print(f"retries sent: {sum(r['retries'] for _, r in records)}   statements the service refused: {sum(r['refused'] for _, r in records)}   outcome unknown: {sum(r['unknown'] for _, r in records)}   raw answers: {out}")
    with open(out, "w", encoding="utf-8") as f:
        json.dump({"service": o.service, "started_utc": started, "groups": groups, "summary": summary,
                   "cases": [r for _, r in records]}, f, indent=1, ensure_ascii=False)
    return 0


if __name__ == "__main__":
    sys.exit(main())
