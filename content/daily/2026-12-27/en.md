---
title: "Page Sales-Call Notes Consistently with iterFacts"
description: "Learn how to page through an end user's current sales facts using iterFacts and listFacts in AINS Brain without skipping or repeating records."
slug: "sales-call-notes-list"
lang: "en"
date: "2026-12-27"
topic: "sales-call-notes-list"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"source article"}
published: {"devto":{"url":"https://dev.to/union_mate/page-sales-call-notes-consistently-with-iterfacts-1h9j","at":"2026-12-27"},"bluesky":{"url":"https://bsky.app/profile/did:plc:wzn7i5cqfehguotoyy2rzh6f/post/3n5me4qgngh27","at":"2026-12-27"},"mastodon":{"url":"https://mastodon.social/@union_mate_jp/117855408319583285","at":"2026-12-27"}}
---

## Outdated contact notes

A sales representative opens an account record to prepare for an upcoming discussion. In February, the recorded note states that the main contact is Dana Lee, head of IT. Several months later, in September, another sales call takes place. The note recorded from that meeting states that the main contact is now Sam Ortiz, head of IT.

When software gathers records across multiple requests without an exact point in time, data shifts mid-read. The account's main contact changed. Your assistant still preps the rep for the old one, or reads duplicate entries when new notes land while iterating across pages. If an account contains many notes collected across several customer meetings, a tool that simply iterates across standard pages risks missing new facts that shift indices during traversal, or reading stale items that were superseded moments prior. To brief a sales representative accurately, your application needs to traverse the known facts as they stood at a specified instant.

## Pinned point-in-time reads

AINS Brain operates in public beta, providing memory storage for end user facts in the Tokyo region (asia-northeast1). Storing text through retain is in preview. When text arrives through `retain`, the service stores individual facts, each tied to the sentence it came from and when it was said. A newer fact about the same thing replaces the older one, and the older one stays in history. Retain does not store files, images, or audio, and it does not decide on its own that a stored fact was never true.

Reading what was true at a past date is also in preview. Supplying an `as_of` parameter to fact listings answers with the facts true at that time, as known now: the old address before a move, the new one after. A fact found never true never appears. On test keys, `occurred_at` is not applied, so `as_of` answers by the demo person's dates only.

When reading through all facts for an account, using `iterFacts` handles pagination behind an async generator while pinning the query to a consistent view. Because the read references that single moment, records added during iteration will not shift the result list. This prevents facts from being skipped or duplicated across page boundaries. When you need direct access to cursor metadata or fixed batches, `listFacts` returns individual pages with cursor tokens.

## Paging through facts with the TypeScript SDK

The following code stores the sales-call updates, pages through facts using `iterFacts` as of a specific date, and uses `listFacts` to inspect the cursor directly.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function syncSalesNotes() {
  const userId = "account-usr-401";

  // Store the initial note from February
  const initialRetain = await brain.retain({
    user_id: userId,
    text: "Our main contact is Dana Lee, head of IT.",
    occurred_at: "2026-02-20T15:00:00Z",
  });

  // Store the update from September
  const updatedRetain = await brain.retain({
    user_id: userId,
    text: "Our main contact is now Sam Ortiz, head of IT.",
    occurred_at: "2026-09-01T15:00:00Z",
  });

  // Stream facts as they stood in May using iterFacts
  const historicalFacts: string[] = [];
  for await (const fact of brain.iterFacts(userId, {
    as_of: "2026-05-01T00:00:00Z",
    limit: 10,
  })) {
    historicalFacts.push(fact.fact);
  }

  // Fetch the current page directly with listFacts
  const page = await brain.listFacts(userId, {
    limit: 1,
  });

  return {
    storedFacts: initialRetain,
    supersededFacts: updatedRetain,
    historicalFacts,
    firstCurrentFact: page.facts[0]?.fact,
    nextCursor: page.next_cursor,
  };
}
```

## The returned data

Calling `listFacts` returns a `FactsResponse` containing `as_of`, `facts`, `next_cursor`, and `user_id`. Each element inside `facts` contains `fact`, `id`, `recorded_at`, `valid_from`, and `valid_to`.

In our run, `listFacts` returned `next_cursor` as null, `user_id` as "account-usr-401", and an array containing a single current fact entry with `id` equal to "dbab98df-45ff-4e50-9595-018ceeebdbe7", `fact` equal to "Our main contact is now Sam Ortiz, head of IT.", and `recorded_at` equal to "2026-12-10T06:21:11Z". When iterating through facts with `as_of` set to "2026-05-01T00:00:00Z", `iterFacts` yields the historical record with `id` equal to "840a6d27-4e05-40ee-9cac-c01c6bf96f6d" and `fact` equal to "Our main contact is Dana Lee, head of IT."

## In an agent workflow

Before initiating an outreach call or customer briefing, the application queries facts using `iterFacts` to load all known context about the account. Paging sequentially ensures the workflow receives every detail without being affected by simultaneous updates. If new notes are stored mid-read, the async generator keeps its snapshot position without repeating facts across pages.

If the workflow requires checking agreements or contacts from earlier quarters, providing an `as_of` argument delivers the accurate state at that time instead of an unintended mix of past and present notes. Your sales assistant can reconstruct the exact account structure as it existed during past meetings, then compare it to the current list of facts to highlight changes for the representative.

## Try it

Free test keys are available with no card; live keys use prepaid credit. Set up your client and run `iterFacts` against your account records:

https://dev-brain.ai-no-te.io/?ref=blog-sales-call-notes-list
