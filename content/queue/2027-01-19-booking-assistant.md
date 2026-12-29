---
title: "Your booking assistant still offers the old slot"
tags: ai, python, agents, memory
canonical_url: "https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant"
publish_on: 2027-01-19
---

In February a client tells your booking assistant: "My regular appointment is on Tuesdays at 9am." Every few weeks the assistant offers the next Tuesday at 9. In August the client says: "My regular appointment moved to Thursdays at 2pm." The assistant confirms the change. Two weeks later it sends the usual message: "Shall I hold Tuesday at 9am for you?"

The client has to explain the change a second time, to software that already said "got it". For a salon or a fitness studio, that is the moment a client decides to phone instead, and the assistant stops saving anyone time.

## Why the old slot comes back

A booking assistant reads the client's history in more than one place: the chat that answers questions, the job that sends reminders, the flow that suggests the next slot. If those parts search a store of past messages, each finds both sentences about the regular appointment. Both are real. Neither text says that the August one ended the February one.

Bookings add two cases a plain message store handles badly:

1. **A fact that stopped being true.** The client cancels the regular appointment altogether. Nothing replaces it, but it should stop being offered.
2. **A fact that was never true.** The appointment was booked under the wrong client. It should leave every answer, not linger as an "older version".

And sometimes you need the past, not the present: "Which slot did I have in April?" when a client disputes a charge.

## Dated facts, corrections and as_of

AINS Brain is a memory API that keeps dated facts per end user. Each write records what the client said and when (`occurred_at`). When a newer fact covers the same thing, it replaces the older one for questions about now, and the older one stays in history. Recall takes a plain question and returns facts, best match first, each with the sentence it came from. `as_of` answers as things stood on a date.

Corrections cover the two awkward cases directly:

- `update`: it was true and no longer is. It leaves answers about now and stays in history.
- `never_true`: it was never right. It leaves every answer. Use it only when the client says so.

## The code

Install the Python client with `pip install --pre ains-brain`, then:

```python
import os
from ains_brain import AinsBrain

brain = AinsBrain(api_key=os.environ["AINS_BRAIN_API_KEY"])
client = "client-0917"  # your own id for the client, never an email

brain.retain(client, "My regular appointment is on Tuesdays at 9am.", occurred_at="2026-02-05T08:30:00Z")
brain.retain(client, "My regular appointment moved to Thursdays at 2pm.", occurred_at="2026-08-12T08:30:00Z")

question = "When is my regular appointment?"
now = brain.recall(client, question)["facts"][0]
april = brain.recall(client, question, as_of="2026-04-01T00:00:00Z")["facts"][0]
print("Offer:", now["fact"], "| In April:", april["fact"])
```

`now` is what the reminder job should offer. `april` answers the billing question, with the client's own sentence attached.

When the client stops the regular appointment, the current fact was true and no longer is:

```python
brain.correct(client, now["id"], "update", note="Client stopped the regular appointment.")
print(brain.history(client, now["id"])["changes"])
```

The history keeps the record of what was booked and when it ended, so staff can see why the assistant stopped offering it.

## Wiring it into the assistant

- **One memory, every reader.** The chat, the reminder job and the slot suggester all call `recall` before they act, so they agree.
- **Write with the time it was said.** Pass `occurred_at` from the message, not the time you processed it.
- **Show the source.** Each fact carries the client's sentence. "You told us on 12 August your regular slot moved to Thursdays at 2pm" settles most disputes.
- **Keep writes short.** One sentence that says one thing is easiest to replace or correct later.

Export and delete of one client's memory are free, one call each.

## Before you try it

- The snippet needs a live key. In test mode each sentence is stored as given: replacing older facts and applying `occurred_at` need a live key.
- A free test key (no card) reaches a sandbox with a demo person, Mia, who moved from Lyon to Paris. Recall "Where Mia lives" with `as_of` set to 2026-02-01 and her earlier city comes back.
- The service is in public beta: storing, recall, `as_of`, corrections and history are in preview.

## Try it

Get a free test key, try `as_of` on the demo person, then run the snippet with a live key: https://dev-brain.ai-no-te.io/?ref=devto-booking-assistant
