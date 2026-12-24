"""Offline self-test: the cases, the scoring and the runner, checked with the two reference adapters. No network.

    python3 selftest.py
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import run  # noqa: E402
import scoring  # noqa: E402
from adapters import ains_brain, naive, perfect  # noqa: E402


def test_cases():
    doc = run.load_cases()
    ids = [c["id"] for c in doc["cases"]]
    assert len(ids) == len(set(ids)), "case ids must be unique"
    per_group = {}
    for c in doc["cases"]:
        for g in dict.fromkeys(ch["group"] for ch in c["checks"]):
            per_group[g] = per_group.get(g, 0) + 1
    assert per_group == {"changed_now": 12, "earlier_date": 12, "late_now": 12, "late_earlier": 12, "mistake": 10, "coexist": 10}, per_group
    assert set(per_group) == set(doc["groups"])


def test_late_cases_differ_from_the_change_cases_only_in_order():
    cases = {c["id"]: c for c in run.load_cases()["cases"]}
    late = [i for i in cases if i.startswith("late-")]
    assert len(late) == 12
    for i in late:
        c, twin = cases[i], cases[i.replace("late-", "update-", 1)]
        assert c["steps"] == twin["steps"][::-1] and c["asks"] == twin["asks"]
        assert c["steps"][0]["at"] > c["steps"][1]["at"], "the older statement must arrive last"
        assert [{**k, "group": ""} for k in c["checks"]] == [{**k, "group": ""} for k in twin["checks"]]


def test_scoring():
    f = lambda text, ended=False: [{"text": text, "ended": ended}]  # noqa: E731
    assert scoring.shown("Porto", f("The user moved from Lyon to Porto."))
    assert not scoring.shown("Lyon", f("The user moved from Lyon to Porto."))
    assert not scoring.shown("Lyon", f("The user no longer lives in Lyon."))
    assert not scoring.shown("Graz", f("The user has never lived in Graz."))
    assert scoring.shown("lyon", f("User lives in LYON"))
    assert scoring.shown("Lyon", f("The user lives in Lyon.", ended=True))
    assert not scoring.shown_current("Lyon", f("The user lives in Lyon.", ended=True))
    assert not scoring.shown("Ingrid", f("Ingrid is no longer the user's manager."))
    assert not scoring.shown("Tuesday", f("I no longer go to the gym on Tuesday."))
    assert not scoring.shown("Okafor", f("The user no longer sees Dr. Okafor."))
    # a denial stays in its own clause
    for text in ("The user no longer lives in Lyon and now lives in Porto.", "I no longer live in Lyon. Porto is my city.",
                 "The user lives in Porto, not Lyon.", "The user no longer lives in Lyon but in Porto."):
        assert scoring.shown_current("Porto", f(text)), text
        assert not scoring.shown("Lyon", f(text)), text
    # over, but it did hold
    for text in ("The user lived in Lyon until June 2026.", "The user's former city is Lyon."):
        assert scoring.shown("Lyon", f(text)) and not scoring.shown_current("Lyon", f(text)), text
    late = next(c for c in run.load_cases()["cases"] if c["id"].startswith("late-01"))
    assert not scoring.by_group(scoring.score(late, {"now": f("The user lives in Porto.", ended=True)}))["late_now"]
    chk = {"check": "x", "group": "coexist", "ask": "now", "rule": "current_only", "value": "Miso"}
    assert scoring.score({"checks": [chk]}, {"now": f("The user has a dog called Miso.")})[0]["passed"]
    both = f("The user has a dog called Miso.") + f("The user had a dog called Miso.", ended=True)
    assert not scoring.score({"checks": [chk]}, {"now": both})[0]["passed"]
    assert scoring.by_group([{"group": "a", "passed": True}, {"group": "a", "passed": False}, {"group": "b", "passed": True}]) \
        == {"a": False, "b": True}


def _run_all(svc):
    return [(c, run.run_case(svc, c)) for c in run.load_cases()["cases"]]


def test_perfect_passes_every_case():
    for case, rec in _run_all(perfect.Adapter()):
        assert not rec["errors"], rec
        assert all(rec["groups"].values()), (case["id"], rec["checks"], rec["answers"])


def test_naive_fails_every_mistake_and_late_case():
    svc = naive.Adapter()
    for case, rec in _run_all(svc):
        assert not rec["errors"], rec
        if "mistake" in rec["groups"]:
            assert rec["groups"]["mistake"] is False, (case["id"], rec["answers"])
        if "late_now" in rec["groups"]:
            assert rec["groups"]["late_now"] is False, (case["id"], rec["answers"])
    assert not svc.users, "every user must be deleted"


class OrderBlind(perfect.Adapter):
    """The oracle, except that a statement only changes what arrived before it."""
    def store(self, user, text, said_at):
        self.denials[user] = []
        super().store(user, text, said_at)


def test_late_cases_detect_a_service_that_ignores_dates():
    for case, rec in _run_all(OrderBlind()):
        if case["id"].startswith(("update-", "late-")):
            assert not rec["errors"] and rec["groups"] == {g: g != "late_now" for g in rec["groups"]}, rec


class Verbatim(perfect.Adapter):
    """Returns the user's own words: the latest statement by date, or the latest one by the date asked about."""
    def store(self, user, text, said_at):
        self.users[user].append((said_at, text))

    def ask(self, user, question, as_of=None):
        return [max(s for s in self.users[user] if not as_of or s[0] <= as_of)[1]]


def test_a_service_that_returns_raw_text_is_not_penalised():
    for case, rec in _run_all(Verbatim()):
        if case["id"].startswith(("update-", "late-")):
            assert not rec["errors"] and all(rec["groups"].values()), (case["id"], rec["answers"], rec["checks"])


def test_ains_brain_counts_a_refusal_and_goes_on():
    a = ains_brain.Adapter(env={"AINS_BRAIN_API_KEY": "ainsb_live_x"}, sleep=lambda s: None)
    a._send = lambda method, path, body=None: (202, {"request_id": "r"}) if method == "POST" else (200, {"status": "not_stored"})
    a.store("u", "x", "2026-03-01T10:00:00Z")
    assert a.refused == 1


def test_ains_brain_refuses_a_test_key():
    for env in ({}, {"AINS_BRAIN_API_KEY": "ainsb_test_x"}):
        try:
            ains_brain.Adapter(env=env)
        except SystemExit:
            continue
        raise AssertionError(f"accepted {env!r}")


if __name__ == "__main__":
    tests = [v for k, v in sorted(globals().items()) if k.startswith("test_")]
    for t in tests:
        t()
        print("ok  ", t.__name__)
    print(f"{len(tests)} passed")
