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


READINGS = [
    ("holds", "lyon", "User lives in LYON"), (None, "Lyon", "The user lives in Porto."),
    ("holds", "Porto", "The user moved from Lyon to Porto."), ("over", "Lyon", "The user moved from Lyon to Porto."),
    ("holds", "Porto", "The user moved to Porto from Lyon."), ("over", "Lyon", "The user moved to Porto from Lyon."),
    ("holds", "Friday", "The user changed gym day from Tuesday to Friday."), ("over", "Tuesday", "The user changed gym day from Tuesday to Friday."),
    ("denied", "Graz", "The user has never lived in Graz."), ("denied", "Lyon", "The user doesn\u2019t live in Lyon."),
    ("denied", "Lyon", "The user lives in Porto, not Lyon."), ("holds", "Porto", "The user lives in Porto, not Lyon."),
    ("denied", "Ingrid", "Ingrid isn't the user's manager anymore."), ("over", "Ingrid", "Ingrid is no longer the user's manager."),
    ("over", "Tuesday", "I no longer go to the gym on Tuesday."), ("over", "Tuesday", "The user no longer goes to the gym on Tuesdays."),
    ("over", "Okafor", "The user no longer sees Dr. Okafor."), ("over", "Lyon", "The user no longer lives in Lyon."),
    ("holds", "Porto", "The user no longer lives in Lyon and now lives in Porto."), ("holds", "Porto", "I no longer live in Lyon. Porto is my city."),
    ("holds", "Porto", "The user no longer lives in Lyon but in Porto."), ("holds", "Porto", "The user no longer lives in Lyon - they live in Porto."),
    ("holds", "Porto", "The user no longer lives in Lyon \u2014 they live in Porto."),
    ("holds", "Porto", "The user previously lived in Lyon before moving to Porto."), ("over", "Lyon", "The user previously lived in Lyon before moving to Porto."),
    ("holds", "Porto", "The user no longer lives in Lyon after moving to Porto."),
    ("holds", "Initech", "The user stopped working at Globex to join Initech."), ("over", "Globex", "The user stopped working at Globex to join Initech."),
    ("holds", "Initech", "The user quit Globex to join Initech."), ("holds", "Initech", "The user left Globex to join Initech."), ("over", "Globex", "The user left Globex to join Initech."),
    ("holds", "pescatarian", "The user is no longer vegan since switching to a pescatarian diet."), ("over", "vegan", "The user is no longer vegan since switching to a pescatarian diet."),
    ("over", "Graz", "The user previously lived in Graz."), ("over", "Graz", "The user used to live in Graz."), ("over", "Graz", "The user formerly lived in Graz."),
    ("over", "Lyon", "The user lived in Lyon until June 2026."), ("over", "Lyon", "The user's former city is Lyon."),
    ("over", "Ingrid", "Ingrid was the user's manager until June 2026."), ("over", "vegan", "The user followed a vegan diet until June 2026."),
    ("over", "Globex", "Globex is the user's former employer."), ("over", "Globex", "The user moved from former employer Globex to Initech."),
    ("holds", "Initech", "The user moved from former employer Globex to Initech."),
    ("over", "Ingrid", "Rafael replaced Ingrid as the user's manager."), ("holds", "Rafael", "Rafael replaced Ingrid as the user's manager."),
    ("holds", "Rafael", "Ingrid was replaced by Rafael."), ("over", "Ingrid", "Ingrid was replaced by Rafael."),
    ("holds", "Revolut", "The user replaced Monzo with Revolut."), ("over", "Monzo", "The user replaced Monzo with Revolut."),
    ("holds", "Porto", "The user left Lyon for Porto."), ("over", "Lyon", "The user left Lyon for Porto."),
    ("over", "Lyon", "The user lived in Lyon (until June 2026)."), ("over", "Lyon", "The user lived in Lyon, until June 2026."),
    ("holds", "Lyon", "I moved to Porto. I no longer live in Lyon. I live in Lyon."), ("holds", "Lyon", "I no longer live in Lyon\nI live in Lyon"),
    ("holds", "Lyon", "The user lived in Lyon."),       # the known artifact: a plain past tense
]


def test_scoring():
    f = lambda text, ended=False: [{"text": text, "ended": ended}]  # noqa: E731
    for want, value, text in READINGS:
        assert scoring.reading(value, text) == want, (want, value, text, scoring.reading(value, text))
    assert scoring.shown("Lyon", f("The user lives in Lyon.", ended=True))
    assert not scoring.shown_current("Lyon", f("The user lives in Lyon.", ended=True))
    assert scoring.shown("Lyon", f("The user no longer lives in Lyon.")) and not scoring.shown_current("Lyon", f("The user no longer lives in Lyon."))
    assert not scoring.shown("Graz", f("The user has never lived in Graz."))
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


class OneBlock(naive.Adapter):
    """Saves everything and returns it as one block of text."""
    def ask(self, user, question, as_of=None):
        return [" ".join(self.users[user])]


def test_saving_everything_as_one_block_gains_nothing():
    for case, rec in _run_all(OneBlock()):
        for g in ("changed_now", "earlier_date", "late_now", "late_earlier", "mistake"):
            assert not rec["errors"] and rec["groups"].get(g, False) is False, (case["id"], g, rec["answers"])


def test_long_text_is_quick():
    import time
    t = time.monotonic()
    scoring.reading("Lyon", "moved lyon " * 3000)
    assert time.monotonic() - t < 3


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
    assert (a.refused, a.unknown) == (1, 0)
    a._send = lambda method, path, body=None: (202, {"request_id": "r"}) if method == "POST" else (200, {"status": "review"})
    a.store("u", "x", "2026-03-01T10:00:00Z")
    assert (a.refused, a.unknown) == (1, 1)


def test_what_never_was_true_may_not_be_called_past():
    case = next(c for c in run.load_cases()["cases"] if c["id"] == "never-said-01" or c["id"].startswith("never-said-01"))
    wrong = next(c["value"] for c in case["checks"] if c["rule"] == "not_shown")
    right = next(c["value"] for c in case["checks"] if c["rule"] == "shown_current")
    for said in (f"The user previously lived in {wrong}.", f"The user no longer lives in {wrong}."):
        facts = {k: [{"text": f"The user lives in {right}.", "ended": False}, {"text": said, "ended": False}] for k in case["asks"]}
        assert not scoring.by_group(scoring.score(case, facts))["mistake"], said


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
