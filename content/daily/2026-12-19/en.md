---
title: "Sales-Call Notes: Store and Recall Account Facts with Dates"
description: "Store dated sales notes with AINS Brain and recall facts for plain questions with source sentences intact."
slug: "sales-call-notes-store-recall"
lang: "en"
date: "2026-12-19"
topic: "sales-call-notes-store-recall"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"source article"}
published: {"bluesky":{"url":"https://bsky.app/profile/did:plc:wzn7i5cqfehguotoyy2rzh6f/post/3n4yjqsbuno2d","at":"2026-12-19"}}
---

## Outdated account facts

A sales representative prepares for an upcoming catch-up with an important customer account. Earlier in the year, in February, the account representative spoke during a scheduled review and stated that their primary contact was Dana Lee, head of IT. Several months passed. Later in the year, in September, the customer shared a personnel update on another phone conversation: their main contact is now Sam Ortiz, head of IT.

When the representative turns to an automated assistant for a briefing right before a follow-up conversation, the assistant pulls up the stale detail from earlier notes. The account's main contact changed. Your assistant still preps the rep for the old one.

This breakdown occurs when systems treat call notes and updates as undated narrative fragments. Without timestamps tied directly to discrete facts, the software cannot tell which note represents current reality and which one belongs to the past. The representative walks into the discussion prepared with the wrong name.

## The API idea

AINS Brain addresses this challenge by providing a memory API for AI agents that stores dated facts about each end user. Live in public beta from the Tokyo region (asia-northeast1), the service exposes distinct methods designed for storing and retrieving facts over time. The `retain` feature is in preview, and the `recall` feature is also in preview.

POST /v1/memories stores text for one end user as facts, each with the sentence it came from and when it was said. A newer fact about the same thing replaces the older one, and the older one stays in history. It does not store files, images or audio. It does not decide on its own that a stored fact was never true.

POST /v1/recall returns the facts that answer a plain-words question, closest match first, each with its source sentence, when it was said, and a sentence on where it came from. It does not write an answer for you; it returns facts. It does not search across end users unless one granted access.

Because the system tracks the timeline of every observation, an application can ask plain questions about what is true today or inspect the state of an account at any previous moment using the `as_of` parameter.

## TypeScript implementation

You can interact with the API using the official `ains-brain` npm package. The client initialization takes an API key and optional configuration settings. In this example, we store the note recorded in February, store the replacement note recorded in September, and then perform two queries: one for current facts and one for historical facts as of May.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

// Store the initial note from the call in February
const firstNote = await brain.retain({
  user_id: "sales",
  text: "Our main contact is Dana Lee, head of IT.",
  occurred_at: "2026-02-20T15:00:00Z",
});

// Store the replacement note from the call in September
const secondNote = await brain.retain({
  user_id: "sales",
  text: "Our main contact is now Sam Ortiz, head of IT.",
  occurred_at: "2026-09-01T15:00:00Z",
});

// Recall the active contact for the account
const currentRecall = await brain.recall({
  user_id: "sales",
  query: "Who is our main contact?",
});

// Recall the contact as of May
const pastRecall = await brain.recall({
  user_id: "sales",
  query: "Who is our main contact?",
  as_of: "2026-05-01T00:00:00Z",
});

console.log(secondNote);
console.log(currentRecall.facts[0].fact);
console.log(pastRecall.facts[0].fact);
```

## Payoff

When storing the updated statement, `secondNote` returns a `RetainResponse` where the `facts` list contains the new fact with id `dbab98df-45ff-4e50-9595-018ceeebdbe7` and fact text "Our main contact is now Sam Ortiz, head of IT." Its `superseded` array contains the earlier record with id `840a6d27-4e05-40ee-9cac-c01c6bf96f6d` and fact text "Our main contact is Dana Lee, head of IT."

When checking the recall results, the current query returns Sam Ortiz as the active fact. In contrast, running the recall query with `as_of` set to a date in May returns Dana Lee as the active fact at that point in time. Every item returned inside `facts` implements the `RecalledFact` interface, supplying `fact`, `source_text`, `said_at`, `why`, `effective_from`, `recorded_at`, `status`, `valid_from`, and `valid_to`.

## Using memory in an agent

To make this pattern part of your agent pipeline, call `brain.retain()` after every customer call or interaction transcript. Pass the conversation text, the customer identifier under `user_id`, and the exact timestamp when the conversation took place under `occurred_at`.

Whenever the agent assists a sales representative before an upcoming meeting, do not rely on an unstructured search across unindexed meeting logs. Instead, send a targeted question through `brain.recall()` with `query` set to what the representative needs to know, such as "Who is our main contact?".

The API returns structured facts paired directly with their source sentence and timeline metadata. Your agent can read `fact` and `source_text` from the returned `facts` array to assemble accurate prep notes for the representative. If a representative ever needs to understand how an account was structured during a past quarter, specifying the `as_of` parameter yields the state that was true at that time.

This approach keeps sales account information accurate as team members change roles, preventing your agent from briefing representatives with outdated contacts.

## Try it

Free test keys available with no card; live keys use prepaid credit.

Get started at https://dev-brain.ai-no-te.io/?ref=blog-sales-call-notes-store-recall
