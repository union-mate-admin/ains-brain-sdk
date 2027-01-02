---
title: "Recall Facts As of Past Dates for a Salon Assistant"
description: "Store dated salon appointments and recall what was true at a past point in time alongside what is true now using AINS Brain."
slug: "salon-booking-assistant-as-of"
lang: "en"
date: "2027-01-02"
topic: "salon-booking-assistant-as-of"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"source article"}
published: {"bluesky":{"url":"https://bsky.app/profile/did:plc:wzn7i5cqfehguotoyy2rzh6f/post/3n63w6m6bzm2d","at":"2027-01-02"}}
---

A regular client books a standing appointment at a salon. In February, she tells the assistant that her regular hair appointment is on Tuesdays at 9am. Six months later, in August, her personal schedule shifts, and she lets the salon staff know that her regular hair appointment moved to Thursdays at 2pm. Later on, a question arises regarding an appointment booked in April. An assistant that only remembers the latest message or confuses chronology will evaluate past bookings against current arrangements, or get confused about what slot was valid during the spring.

## The Memory Problem

When a client changes a routine, simple key-value stores or chat histories tend to fail. The client's regular appointment moved. Your assistant still offers the old slot, or it assumes the new slot was always the active preference across all previous conversations. If salon staff review why an appointment was booked on a Tuesday back in April, checking against current records makes that April booking look incorrect. When an automated service assumes that whatever holds true today was always true, it might conclude that a visit was booked for the wrong client.

Without temporal awareness, memory records either overwrite the previous reality or conflate two different truths that were active during separate intervals. Discarding superseded facts means you cannot audit earlier decisions. On the other hand, keeping every statement without time boundaries causes confusion when two contradictory preferences appear side by side in the database.

## How as_of Works

To manage this lifecycle, AINS Brain tracks when events took place via dated facts. The `as_of` feature is in preview. When you pass `as_of` to a recall query, the API answers with the facts that were true at that past date, as known now. The old slot appears before the move, and the new slot appears after it. A fact found never true never appears. When you omit `as_of`, the query returns what is true right now.

The recall feature itself is also in preview. When called, it returns facts that answer a question in plain words, closest match first, each with when it was said, a sentence on where it came from, and its source sentence unless that message also held a statement since corrected as untrue. A known gap exists for test keys: occurred_at is not applied, so as_of answers by the demo person's dates only.

For more background on this scenario, visit the [Salon booking assistant documentation](https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant).

## TypeScript Implementation

The following code demonstrates storing two consecutive booking updates with their exact historical dates, querying what was true in April, and querying what is true at present.

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageAppointments() {
  const userId = "client_482";

  // Store the original appointment set in February
  const firstRetain = await brain.retain({
    user_id: userId,
    text: "My regular hair appointment is on Tuesdays at 9am.",
    occurred_at: "2026-02-05T08:30:00Z",
  });

  if (isPending(firstRetain)) {
    console.log(firstRetain.message);
  } else {
    console.log(firstRetain.facts);
    console.log(firstRetain.units);
  }

  // Store the updated appointment moved in August
  const secondRetain = await brain.retain({
    user_id: userId,
    text: "My regular hair appointment moved to Thursdays at 2pm.",
    occurred_at: "2026-08-12T08:30:00Z",
  });

  if (isPending(secondRetain)) {
    console.log(secondRetain.message);
  } else {
    console.log(secondRetain.superseded);
    console.log(secondRetain.user_id);
  }

  // Recall facts as they stood in April
  const pastRecall = await brain.recall({
    user_id: userId,
    query: "When is my regular hair appointment?",
    as_of: "2026-04-01T00:00:00Z",
  });

  for (const item of pastRecall.facts) {
    console.log(item.fact);
    console.log(item.said_at);
    console.log(item.why);
    console.log(item.source_text);
  }

  // Recall facts as they stand currently
  const currentRecall = await brain.recall({
    user_id: userId,
    query: "When is my regular hair appointment?",
  });

  for (const item of currentRecall.facts) {
    console.log(item.fact);
    console.log(item.effective_from);
    console.log(item.recorded_at);
  }
}

manageAppointments();
```

The `firstRetain` call returns fields like `facts` and `units`, while `secondRetain` populates `superseded` and `user_id` when updating the slot. The `pastRecall` response returns `facts` matching the Tuesday time alongside metadata like `said_at`, `why`, and `source_text`, whereas `currentRecall` returns `facts` containing the updated Thursday slot alongside its `effective_from` and `recorded_at` values.

## Using Recalled Facts in an Assistant

AINS Brain does not write an answer for you; it returns facts. It also does not search across end users unless one granted access. When handling an incoming conversation, your application passes the client's question to the recall endpoint. If the user asks about an upcoming session, perform a recall without specifying a past time to receive current state. If the dialog concerns an earlier date or requires verifying a past schedule conflict, supply `as_of` set to that specific time.

Once the facts arrive, your application logic presents them to the conversation handler. Because each returned record provides verifiable data about when a detail was established, the assistant avoids mistaken shifts or scheduling visits against superseded arrangements. By inspecting `why` and `source_text`, your service can verify the origin of an arrangement before confirming a calendar alteration. This protects operational continuity while honoring the client's past history.

## Try it

AINS Brain launched on 2026-12-07 and is live in public beta in the Tokyo region (asia-northeast1). Free test keys are available with no card, and live keys use prepaid credit. Explore the developer console and try memory features at https://dev-brain.ai-no-te.io/?ref=blog-salon-booking-assistant-as-of
