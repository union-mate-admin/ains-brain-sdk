"""Offline reference: a small hand-written oracle that knows the values used in cases.json. Each sentence is a fact.
A sentence saying "no longer" ends the current facts that carry one of its values at the time it is said; one saying "never"
removes them at every time. Both also reach an older statement that arrives later. as_of answers with the facts that held then. It should pass every case. Used by selftest.py."""
import itertools
import json
import os
import re
from datetime import datetime

from .base import MemoryService

CASES = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "cases.json")


def _t(s):
    return datetime.fromisoformat(s.replace("Z", "+00:00"))


class Adapter(MemoryService):
    def __init__(self, cases_path=CASES):
        with open(cases_path, encoding="utf-8") as f:
            cases = json.load(f)["cases"]
        self.values = sorted({c["value"].casefold() for case in cases for c in case["checks"]})
        self.users, self.denials, self._ids = {}, {}, itertools.count(1)

    def new_user(self):
        user = f"perfect-{next(self._ids)}"
        self.users[user], self.denials[user] = [], []
        return user

    def store(self, user, text, said_at):
        facts = self.users[user]
        for s in re.split(r"(?<=[.!?])\s+", text.strip()):
            low = s.casefold()
            neg = "never" if "never" in low else "ended" if "no longer" in low else None
            if neg:
                vals = [v for v in self.values if v in low]
                self.denials[user].append((neg, vals, said_at))
                for f in facts:
                    if neg == "ended" and _t(f["start"]) > _t(said_at):
                        continue            # began after this was said
                    if not f["gone"] and f["end"] is None and any(v in f["text"].casefold() for v in vals):
                        if neg == "never":
                            f["gone"] = True
                        else:
                            f["end"] = said_at
                continue
            f = {"text": s, "start": said_at, "end": None, "gone": False}
            for neg, vals, at in self.denials[user]:        # said later, but received first
                if _t(at) > _t(said_at) and any(v in low for v in vals):
                    if neg == "never":
                        f["gone"] = True
                    elif f["end"] is None or _t(at) < _t(f["end"]):
                        f["end"] = at
            facts.append(f)

    def ask(self, user, question, as_of=None):
        q = set(re.findall(r"\w+", question.casefold()))
        live = sorted((f for f in self.users[user] if not f["gone"]),
                      key=lambda f: -len(q & set(re.findall(r"\w+", f["text"].casefold()))))
        if as_of is None:
            return [{"text": f["text"], "ended": f["end"] is not None} for f in live]
        t = _t(as_of)
        return [f["text"] for f in live if _t(f["start"]) <= t and (f["end"] is None or _t(f["end"]) > t)]

    def delete_user(self, user):
        self.users.pop(user, None)
        self.denials.pop(user, None)
