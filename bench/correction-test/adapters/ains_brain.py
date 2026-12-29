"""AINS Brain through its public HTTPS API (openapi/v1.json in this repository).

    AINS_BRAIN_API_KEY    a live key (required; a test key reaches a sandbox that does not do real work, so it is refused)
    AINS_BRAIN_BASE_URL   default https://api-brain.ai-no-te.io

store  = POST /v1/memories {user_id, text, occurred_at}
ask    = POST /v1/recall   {user_id, query, limit, as_of}; every returned fact is one the service says holds (str)
delete = DELETE /v1/users/{user_id}
Every call sends an Idempotency-Key, reused when the call is sent again (429, 5xx, no answer, or "still running").
A write answered 202 (pending) is polled at GET /v1/requests/{request_id} until it is final, as the official client does.
"""
import http.client
import json
import os
import re
import time
import urllib.error
import urllib.request
import uuid

from .base import TOP, MemoryService

DEFAULT_BASE_URL = "https://api-brain.ai-no-te.io"
RETRIES = 2                 # sends after the first, per call (as the official client's default)
WAIT_S = 420.0              # how long a pending write is polled (as the official client's default)


class Adapter(MemoryService):
    def __init__(self, env=os.environ, sleep=time.sleep):
        self.key = env.get("AINS_BRAIN_API_KEY") or ""
        if not self.key:
            raise SystemExit("Set AINS_BRAIN_API_KEY to a live key (ainsb_live_...).")
        if self.key.startswith("ainsb_test_"):
            raise SystemExit("AINS_BRAIN_API_KEY is a test key: it reaches a sandbox that does not do real work, so this "
                             "test would measure nothing. Use a live key (ainsb_live_...).")
        self.base = (env.get("AINS_BRAIN_BASE_URL") or DEFAULT_BASE_URL).rstrip("/")
        self.sleep, self.retries, self.refused, self.unknown = sleep, 0, 0, 0

    def _send(self, method, path, body=None):
        """(status, json body). Retries 429, 5xx, no answer, and 409 "still running" with the same Idempotency-Key."""
        idem = f"ct_{uuid.uuid4()}"
        data = json.dumps(body).encode() if body is not None else None
        headers = {"Authorization": f"Bearer {self.key}", "Accept": "application/json", "Idempotency-Key": idem,
                   "User-Agent": "correction-test/1.0"}
        if data is not None:
            headers["Content-Type"] = "application/json"
        retry_after = None
        for attempt in range(RETRIES + 1):
            if attempt:
                self.retries += 1
                self.sleep(min(8.0, 0.5 * 2 ** (attempt - 1)) if retry_after is None else min(60.0, retry_after))
            req = urllib.request.Request(self.base + path, data=data, headers=headers, method=method)
            retry_after = None
            try:
                with urllib.request.urlopen(req, timeout=300) as r:
                    status, raw, env = r.status, r.read().decode("utf-8", "replace"), r.headers.get("AINS-Environment")
            except urllib.error.HTTPError as e:
                status, raw, env = e.code, (e.read() or b"").decode("utf-8", "replace"), e.headers.get("AINS-Environment")
                try:
                    retry_after = float(e.headers.get("Retry-After"))
                except (TypeError, ValueError):
                    retry_after = None
            except (urllib.error.URLError, OSError, http.client.HTTPException) as e:
                status, raw, env = 0, f"no answer: {type(e).__name__}", None
            if env == "sandbox":
                raise SystemExit("The API answered from its sandbox: use a live key.")
            raw = raw.replace(self.key, "<key>")
            if 200 <= status < 300:
                return status, (json.loads(raw) if raw.strip() else {})
            still_running = status == 409 and re.search(r"still running|is being created", raw, re.I)
            if not (status == 0 or status == 429 or status >= 500 or still_running) or attempt == RETRIES:
                raise RuntimeError(f"{method} {path} -> {status}: {raw[:300]}")

    def _wait(self, request_id):
        until = time.monotonic() + WAIT_S
        while True:
            try:
                _, st = self._send("GET", f"/v1/requests/{request_id}")
                if st.get("status") == "stored":
                    return
                if st.get("status") in ("not_stored", "review"):
                    if st["status"] == "not_stored":
                        self.refused += 1   # final: the service's answer, so the case is scored, not an error
                    else:
                        self.unknown += 1   # the service cannot tell; the case is scored on what it shows
                    return
            except RuntimeError as e:
                if " -> 404:" not in str(e):        # not known yet: keep polling until the deadline
                    raise
            if time.monotonic() >= until:
                raise TimeoutError(f"write {request_id} still pending after {WAIT_S:.0f} s")
            self.sleep(1.0)

    def new_user(self):
        return "ct-" + uuid.uuid4().hex[:20]

    def store(self, user, text, said_at):
        status, out = self._send("POST", "/v1/memories", {"user_id": user, "text": text, "occurred_at": said_at})
        if status == 202:
            self._wait(out["request_id"])

    def ask(self, user, question, as_of=None):
        body = {"user_id": user, "query": question, "limit": TOP}
        if as_of:
            body["as_of"] = as_of
        _, out = self._send("POST", "/v1/recall", body)
        return [f.get("fact") or "" for f in out.get("facts") or []]

    def delete_user(self, user):
        self._send("DELETE", f"/v1/users/{user}")
