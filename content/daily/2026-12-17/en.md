---
title: "Page Through an End User's Facts with iterFacts"
description: "Learn how to page through an end user's current facts in AINS Brain with iterFacts, reading as of one moment so nothing is skipped or repeated."
slug: "page-through-end-user-facts-with-iterfacts"
lang: "en"
date: "2026-12-17"
topic: "support-agent-list"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"source article"}
published: {"bluesky":{"url":"https://bsky.app/profile/did:plc:wzn7i5cqfehguotoyy2rzh6f/post/3n4t6xw6cqd2d","at":"2026-12-17"}}
---

A customer reaches out to your customer support desk. In February, they share their initial delivery instructions: "Please ship my orders to 12 Elm Street, Leeds." Seven months later, in September, they write back with an update: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on."

Without an explicit system for tracking customer updates, a support agent encounters trouble. The customer moved. Your support agent still ships to the old address.

## The Memory Problem in Customer Support

When customer details change across several support interactions, agents need a complete view of what is currently true. Customer support conversations do not stop while an automated workflow audits an account. Support workflows regularly process customer profiles in batches, verify customer preferences, or scan through active records to prepare shipments.

If an agent loops over user facts while new records or updates arrive, standard offset-based paging can slide out from underneath the read operation. A record inserted or replaced between pages causes an item to be skipped or repeated. In customer support, missing a record means delivering a parcel to an outdated street, while duplicate records waste processing cycles during automated checks.

An agent requires two key guarantees when reviewing stored records. First, it needs an orderly way to traverse every known statement without managing manual page tokens. Second, it needs to inspect the state of the world frozen at an exact moment, ensuring that live writes do not shift the sequence of facts mid-traversal.

## Reading Facts as of One Moment

AINS Brain operates as a memory service for agents, storing dated facts for each end user. The service is in public beta in the Tokyo region (asia-northeast1). Free test keys are available with no card, while live keys use prepaid credit. When text is sent to the retain method, it stores facts with the source sentence and timestamps. A newer fact about the same detail replaces the older one, keeping the older entry in history. The retain feature is in preview.

To view all stored statements safely, the SDK provides `listFacts` and the asynchronous generator `iterFacts`. The `as_of` feature, which is in preview, allows you to query what was true at a past date or fix the iteration to an exact point in time. When `as_of` is set, `listFacts` and `iterFacts` return the facts true at that specific moment, as known now. Paging through with `iterFacts` while passing an `as_of` value guarantees that a steady snapshot is traversed from start to finish.

Test keys do not apply `occurred_at`, so `as_of` answers by the demo person's dates only when using test keys. On live keys, the timestamp passed to `occurred_at` governs the chronological validity of the fact.

## TypeScript Implementation

Here is how to store the customer's statements, inspect a single page with `listFacts`, and stream every active fact using `iterFacts`.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function syncCustomerFacts(userId: string) {
  // Store the initial delivery address
  await brain.retain({
    user_id: userId,
    text: "Please ship my orders to 12 Elm Street, Leeds.",
    occurred_at: "2026-02-03T10:00:00Z",
  });

  // Store the updated delivery address
  await brain.retain({
    user_id: userId,
    text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on.",
    occurred_at: "2026-09-14T10:00:00Z",
  });

  // Check the initial page with listFacts
  const page = await brain.listFacts(userId, {
    limit: 10,
  });

  // Stream current facts as of a fixed point in time
  const snapshotTime = "2026-12-10T06:19:58Z";
  const activeFacts = [];

  for await (const record of brain.iterFacts(userId, { as_of: snapshotTime, limit: 10 })) {
    activeFacts.push({
      id: record.id,
      fact: record.fact,
      recorded_at: record.recorded_at,
      valid_from: record.valid_from,
      valid_to: record.valid_to,
    });
  }

  return {
    firstPageCount: page.facts.length,
    firstPageCursor: page.next_cursor,
    firstPageAsOf: page.as_of,
    firstPageUserId: page.user_id,
    items: activeFacts,
  };
}
```

## Returned Payoff

Calling `listFacts` resolves to a `FactsPage` object containing `as_of`, `facts`, `next_cursor`, and `user_id`. Each item inside the `facts` array is a `Fact` containing `id`, `fact`, `recorded_at`, `valid_from`, and `valid_to`.

When iterated with `iterFacts`, the generator yields each `Fact` record individually across page boundaries. In the customer move scenario, iterating over the records as of December produces a single active fact with id `c4433632-4f23-451d-b212-c98d7b38062b`, stating that the user moved and requested orders be shipped to 4 Harbour Road, Bristol from now on. The earlier Leeds address with id `a48f9863-1fea-4eb3-ac72-c96a27f3ac83` was superseded, so its `valid_to` timestamp ended when the Bristol address took effect. Because `iterFacts` only yields what is valid as of the selected time, the obsolete Leeds record does not appear in the active snapshot.

## How to Use It in an Agent

During a customer support session, your agent needs to confirm shipping details before booking a package or running account maintenance. Rather than inspecting unstructured chat logs or risking inconsistent states during concurrent conversation turns, the agent invokes `iterFacts` for the customer.

Setting `as_of` ensures the agent sees an immutable snapshot even if incoming background updates write new notes mid-conversation. The agent iterates through the generator, collecting all current constraints without keeping track of cursor strings or handling pagination loops manually.

If the agent needs historical context, such as verifying where an order was dispatched back in May, passing that past date to `as_of` returns the Leeds address instead. The agent avoids dispatching goods to the wrong location, skips no records, and requires no custom reconciliation code.

## Try it

Start indexing facts for customer support interactions at https://dev-brain.ai-no-te.io/?ref=blog-support-agent-list
