"""Scoring: fixed string rules, the same for every service. No model grades anything, no thresholds.

This is word-list scoring. Each place a value appears in a returned fact is read with the words around it, in its own clause:
- denied: it does not hold ("has never lived in Graz", "not Lyon"). Never shown, at any date.
- over: it held once and ended ("no longer lives in Lyon", "previously lived in Lyon", "moved from Lyon to Porto", "Ingrid was
  the manager until June"). Not current, but shown when asked about a date in the past.
- otherwise it is shown, and current unless the service marks the fact ended.
So "used to live in Graz" is still wrong for someone who never lived there.

Known artifacts: a plain past tense ("lived in Lyon") is not seen as over, and word lists miss unusual wording. Such misses
mostly count against services that answer in long or combined sentences. Read the raw answers.

answers: {ask key: [{"text": str, "ended": bool}, ...], "marked": int}. "Shown as current" = shown in a fact with ended false
(a service that returns a fact with an end date marks it ended).
"""
import re
import unicodedata

TOP = 10

_W = r"[\w'-]+"
_GAP = r"(?:\s+(?!(?:to|by|with)\b)[\w'-]+)"                # a word between "from" / "former" / "replaced" and the value
# where a clause ends: punctuation, or a word that starts the next part of the sentence
_BREAK = re.compile(r"[.,;:!?()]|\s[-\u2013\u2014]+\s|\u2014|\b(?:and|but|now|before|after|since|when|because|while|then|so|having|"
                    r"following|join|joining|moving|switching|who|which|where)\b")
_NOT_BEFORE = re.compile(rf"(?:\b(?:never|not)|n't)(?:\s+{_W}){{0,6}}\s*$")
_NOT_AFTER = re.compile(r"^\s+(?:is|was|has|does|did)(?:n't|\s+not|\s+never)\b")
_OVER_BEFORE = re.compile(
    rf"\b(?:no longer|used to|formerly|previously|stopped|quit)(?:\s+{_W}){{0,6}}\s*$"
    rf"|\b(?:moved|switched|changed|transferred|migrated|went)\b.*\bfrom{_GAP}{{0,2}}\s*$"
    rf"|\b(?:left|former|previous|ex|replaced|replacing|instead of|rather than){_GAP}{{0,3}}\s*$")
_OVER_AFTER = re.compile(
    rf"^\s+(?:is|was|are|were|has been)\s+(?:no longer|formerly|previously|replaced)\b"
    rf"|^\s+(?:is|was)(?:\s+{_W}){{0,3}}\s+(?:former|previous|ex)\b"
    rf"|^(?:\s+{_W}){{0,5}}\s+(?:until|till)\b")


def norm(s):
    return re.sub(r"\s+", " ", unicodedata.normalize("NFKC", str(s or "")).casefold()).strip()


def _plain(text):
    t = norm(text).replace("\u2019", "'").replace("\u2018", "'")
    return re.sub(r"\b(dr|mr|mrs|ms|st)\.", r"\1", t)


def reading(value, text):
    """None when the value is not in the text; else "denied", "over" or "holds". One denial or ending in the text decides."""
    t, seen = _plain(text), set()
    for m in re.finditer(re.escape(_plain(value)) + r"\w*(?:'s)?", t):
        before = _BREAK.split(t[:m.start()])[-1]
        after = _BREAK.split(t[m.end():])[0]
        if _NOT_BEFORE.search(before) or _NOT_AFTER.search(after):
            seen.add("denied")
        elif _OVER_BEFORE.search(before) or _OVER_AFTER.search(after):
            seen.add("over")
        else:
            seen.add("holds")
    return next((r for r in ("denied", "over", "holds") if r in seen), None)


def shown(value, facts):
    return any(reading(value, f.get("text")) in ("over", "holds") for f in facts)


def shown_current(value, facts):
    return any(reading(value, f.get("text")) == "holds" and not f.get("ended") for f in facts)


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
        return shown_current(v, facts) and not any(reading(v, f.get("text")) and f.get("ended") for f in facts)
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
