"""Template for another memory service. Copy to adapters/<your_service>.py, fill in the four methods, then run
    python3 run.py --service <your_service>

Rules that keep results comparable:
- Use the service's public API only, with its default settings.
- Read keys from environment variables; never write a key into a file.
- Pass said_at to the service as the time the statement was made, if it has such a field.
- If the service has no "as of" on recall, either compute it from dates the service returns (say so in a comment) or
  return what it returns now and let the earlier-date checks fail. Do not invent dates.
- If the service has no field for the time, leave said_at out; do not write the date into the text. Report the late_*
  groups as "not supported": without dates, an old statement that arrives last looks like a move back.
- If the service finally refuses a statement, add 1 to self.refused and return; do not raise.
- If you send a request again, add 1 to self.retries.
"""
import os

from .base import MemoryService


class Adapter(MemoryService):
    def __init__(self, env=os.environ):
        self.key = env.get("MY_SERVICE_API_KEY") or ""
        if not self.key:
            raise SystemExit("Set MY_SERVICE_API_KEY.")
        self.retries = 0

    def new_user(self):
        # Create (or name) a fresh, empty end user; return whatever the other methods need.
        raise NotImplementedError

    def store(self, user, text, said_at):
        # Store `text` as said by the user at `said_at` (RFC 3339, UTC).
        raise NotImplementedError

    def settle(self, user):
        # Optional: if the service ingests in the background, wait here until it is done. Called after every store.
        return None

    def ask(self, user, question, as_of=None):
        # Return the facts or text the service gives back, best first: a list of str, or of
        # {"text": str, "ended": bool} when the service marks facts that no longer hold.
        raise NotImplementedError

    def delete_user(self, user):
        # Remove everything stored for the user.
        raise NotImplementedError
