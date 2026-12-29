"""The interface a memory service implements for this test. Each adapter module defines a class named `Adapter`.

    new_user() -> user                        a fresh, empty end user (any value the adapter needs later)
    store(user, text, said_at)                 store what the user said; said_at is an RFC 3339 time in UTC
    settle(user)                               optional: wait until stored text can be recalled (async services);
                                               called after every store, so statements are taken in the order sent
    ask(user, question, as_of=None) -> list    what the service returns for the question, best first;
                                               as_of: answer as things stood at that time (RFC 3339)
    delete_user(user)                          remove everything stored for the user

ask() returns a list of facts. Each is a str (a fact the service says holds), or a dict {"text": str, "ended": bool} when the
service returns facts with an end date (ended true: the service says it no longer holds). Only the first TOP are scored.

`retries`: count every request the adapter sent again; the runner prints the total (no hidden retries).
`refused`: count every statement the service gave a final "not stored" for. The case is still scored on what it kept: a
refusal is the service's answer, not an error. `unknown`: the same, when the service itself cannot say what became of it.
"""

TOP = 10


class MemoryService:
    retries = 0
    refused = 0
    unknown = 0

    def new_user(self):
        raise NotImplementedError

    def store(self, user, text, said_at):
        raise NotImplementedError

    def settle(self, user):
        return None

    def ask(self, user, question, as_of=None):
        raise NotImplementedError

    def delete_user(self, user):
        raise NotImplementedError
