---
title: "Recalling Facts with as_of in an AI Companion App"
description: "Learn how to use AINS Brain recall with as_of to check what an AI companion knew on a past date compared to what is true now."
slug: "ai-companion-recall-as-of"
lang: "en"
date: "2026-12-18"
topic: "ai-companion-as-of"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"source article"}
published: {"devto":{"url":"https://dev.to/union_mate/recalling-facts-with-asof-in-an-ai-companion-app-n0l","at":"2026-12-18"},"bluesky":{"url":"https://bsky.app/profile/did:plc:wzn7i5cqfehguotoyy2rzh6f/post/3n4vphc7ale2n","at":"2026-12-18"},"mastodon":{"url":"https://mastodon.social/@union_mate_jp/117804414195031877","at":"2026-12-18"}}
---

## A Shift in Daily Habits

Consider an AI companion or journaling app designed to check in on an end user. In January, the user writes an entry mentioning their routine: "I write in my journal every morning before work." The companion notes this habit. When scheduling check-ins, it knows mornings are the journal window.

Eight months later, in September, life changes. The user records a new entry: "I now write in my journal in the evening, before bed."

If the application asks about current habits, it needs the current routine. The user moved journaling to the evening. Your app still nudges them every morning if it fails to track when the change took effect. But what if the user asks a retrospective question about an old reflection written in May? The system needs to know what was true then, next to what is true now.

## Why an Agent Gets It Wrong

A typical agent setup struggles with changes over time. When a new habit appears, naive systems either keep both entries active at once or overwrite the old one entirely.

If both records remain active side by side without dates, the agent gets confused. It sees morning journaling and evening journaling simultaneously, nudging the user early in the day even after the habit changed. Alternatively, if the past is overwritten, the system loses the ability to reconstruct how the user lived earlier in the year. When reviewing May reflections, it cannot tell when journaling used to happen.

## Storing and Querying by Date

AINS Brain is a memory API for AI agents that stores dated facts about each end user. The service is in public beta in the Tokyo region (asia-northeast1). It offers prepaid credit for live keys and free test keys with no card required.

Two core capabilities solve this shift:
- retain accepts an occurred_at timestamp along with the plain words.
- recall accepts an as_of timestamp to inspect memory as things stood on a past date.

Both recall and as_of are in preview. When you issue a recall request, POST /v1/recall returns the facts that answer a plain-words question, closest match first, each with its source sentence, when it was said, and a sentence on where it came from. The call does not write an answer for you; it returns facts. It does not search across end users unless one granted access. Not yet tested end to end against the live memory service: this behaviour is tested against a stand-in.

When you set as_of, recall answers with the facts true at that time, as known now: the old address before a move, the new one after. A fact found never true never appears. Note that with test keys, occurred_at is not applied, so as_of answers by the demo person's dates only.

## TypeScript Implementation

Install the package ains-brain from npm. The following code retains both entries, asks the question without a date filter to see what is true now, and then asks with as_of set to May.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function run() {
  const user_id = "tutor";

  // Record the morning routine in January
  const first = await brain.retain({
    user_id,
    text: "I write in my journal every morning before work.",
    occurred_at: "2026-01-12T07:30:00Z",
  });

  // Record the evening shift in September
  const second = await brain.retain({
    user_id,
    text: "I now write in my journal in the evening, before bed.",
    occurred_at: "2026-09-08T21:00:00Z",
  });

  // Recall what is true now
  const now = await brain.recall({
    user_id,
    query: "When do I write in my journal?",
  });

  // Recall what was true back in May
  const earlier = await brain.recall({
    user_id,
    query: "When do I write in my journal?",
    as_of: "2026-05-01T00:00:00Z",
  });

  return { first, second, now, earlier };
}

run();
```

## Payoff

The call without as_of returns a RecallResult containing facts where source_text matches "I now write in my journal in the evening, before bed." with said_at set to September. In contrast, the call with as_of set to May returns facts where source_text matches "I write in my journal every morning before work." with said_at set to January. Each item inside facts contains id, fact, source_text, said_at, recorded_at, valid_from, valid_to, effective_from, status, and why, alongside units and user_id on the RecallResult.

## How to Use It in an Agent

When your companion handles everyday nudges, run recall without an as_of timestamp. This ensures your app inspects only the habits currently valid.

When your companion guides the user through periodic reviews, retro sessions, or questions regarding past journal entries, supply that past date to as_of. The companion can then reference habits as they existed on that day without getting confused by later changes.

## Try it

Get started with a free test key at https://dev-brain.ai-no-te.io/?ref=blog-ai-companion-as-of
