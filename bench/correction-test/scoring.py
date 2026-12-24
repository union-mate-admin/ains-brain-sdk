"""Scoring: fixed string rules, the same for every service. No model grades anything, no thresholds.

This is word-list scoring. A returned fact "shows" a value when the value is a case-insensitive substring of the fact's
text and the text does not deny it, before the value ("no longer lives in Lyon", "moved from Lyon to Porto") or right
after it ("Ingrid is no longer my manager"). Words that say a fact is over ("lived in Lyon until June", "her former city
is Lyon") stop it from being current, but it still counts as shown for a date when it held.

Known artifact: a plain past tense ("lived in Lyon") is not seen as over, so it counts as current. Read the raw answers.

answers: {ask key: [{"text": str, "ended": bool}, ...], "marked": int}. "Shown as current" = shown in a fact with ended false
(a service that returns a fact with an end date marks it ended).
"""
import re
import unicodedata

TOP = 10

_NEG = r"(?:\b(?:no longer|never|not|used to|formerly|previously|stopped|quit)\b|n't\b)"
_FROM = r"\b(?:moved from|switched from|changed from|left)\b"
_SEP = r"(?:[^\w.,;!?]|(?<=\bdr)\.)+"                    # stays inside one clause ("Dr. Okafor" is one)
_WORD = r"(?!(?:and|but|now)\b)\w+"


def norm(s):
    return re.sub(r"\s+", " ", unicodedata.normalize("NFKC", str(s or "")).casefold()).strip()


def denied(value, text):
    """The fact says the value does NOT hold (or stopped holding), in the same clause: a denial word at most 6 words before
    it, a "from" word at most 1 before it, or "is no longer / is not / was never" right after it."""
    v = re.escape(value)
    return bool(re.search(rf"{_NEG}(?:{_SEP}{_WORD}){{0,6}}?{_SEP}{v}\b|{_FROM}(?:{_SEP}{_WORD}){{0,1}}?{_SEP}{v}\b"
                          rf"|\b{v}{_SEP}(?:is|was|has been)\s+(?:no longer|not|never)\b", text or "", re.I))


def over(value, text):
    """The fact says the value held once and is over, without denying that it held."""
    v = re.escape(value)
    return bool(re.search(rf"\b(?:former|previous|ex)\b(?:{_SEP}{_WORD}){{0,3}}?{_SEP}{v}\b|\b{v}{_SEP}(?:until|till)\b", text or "", re.I))


def _has(value, fact):
    text = fact.get("text") or ""
    return value.casefold() in text.casefold() and not denied(value, text)


def shown(value, facts):
    return any(_has(value, f) for f in facts)


def shown_current(value, facts):
    return any(_has(value, f) and not f.get("ended") and not over(value, f.get("text")) for f in facts)


def _rule(chk, answers):
    v, rule = chk["value"], chk["rule"]
    if rule == "marked":
        return int(answers.get("marked") or 0) >= 1
    facts = answers.get(chk["ask"]) or []
    if rule == "shown":
        return shown(v, facts)
    if rule == "shown_current":
        return shown_current(v, facts)
    if rule == "not_current":
        return not shown_current(v, facts)
    if rule == "not_shown":
        return not shown(v, facts)
    if rule == "current_only":          # shown, and no returned fact carrying it is ended
        return shown_current(v, facts) and not any(_has(v, f) and f.get("ended") for f in facts)
    if rule == "gold_current":
        g = norm(v)
        return bool(g) and any(g in norm(f.get("text")) for f in facts[:TOP] if not f.get("ended"))
    raise ValueError(f"unknown rule {rule}")


def score(case, answers):
    return [{"check": c["check"], "group": c["group"], "passed": bool(_rule(c, answers))} for c in case["checks"]]


def by_group(checks):
    """{group: passed} for one case: a case passes a group only if all its checks in that group pass."""
    out = {}
    for c in checks:
        out[c["group"]] = out.get(c["group"], True) and c["passed"]
    return out
