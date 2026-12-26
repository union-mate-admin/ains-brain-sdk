---
title: "Handling Retries Safely in an AI Companion App"
description: "Learn how to use an idempotency key with AINS Brain to safely retry memory writes without duplicate charges or stored data."
slug: "handling-retries-safely-companion-app"
lang: "en"
date: "2026-12-26"
topic: "ai-companion-retries"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"fail","links":"pass","length":"fail","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["code: retain() takes an object (RetainRequest)","length: too short: 598 words of text (600 at least)"]}
back_translation: {"checked":false,"required":false,"reason":"source article"}
published: {}
---

## A Sudden Disconnection

In January, an end user shared a simple routine with a personal journaling app: "I write in my journal every morning before work." Eight months later, in September, the user adjusted their daily rhythm and recorded an update: "I now write in my journal in the evening, before bed."

Right when the user submitted that evening routine, a transient network error dropped the client connection. The app sent the update, but the response packet vanished.

## Why Network Glitches Lead to Extra Charges

When a network connection drops after a request reaches a server, the client cannot know what happened. Did the write succeed before the socket closed, or was the packet lost on the way in?

If the client resends the memory write with no identifier, a standard backend treats it as an entirely separate entry. If the first write did land, the second request triggers duplicate work. Worse, in metered systems where every write consumes prepaid credit, the user or developer pays twice for a single sentence. In a journaling assistant, you need reliable delivery across flaky mobile connections without double-charging or corrupting the user's factual record.

## Safe Retries with Idempotency Keys

AINS Brain is in public beta in the Tokyo region (asia-northeast1). It offers memory storage for end user applications. Its retain feature, which is in preview, stores dated facts from raw text. POST /v1/memories stores text for one end user as facts, each with the sentence it came from and when it was said. A newer fact about the same thing replaces the older one, and the older one stays in history. It does not store files, images or audio. It does not decide on its own that a stored fact was never true. This behaviour is tested against a stand-in.

To prevent duplicate records and double metering, AINS Brain supports safe retries via an idempotency key. Send an Idempotency-Key and send the same one when you retry: a write is stored once and charged once. A new key is a new request. A key belongs to the API key that sent it: another of your API keys never replays its answer.

When a write succeeds on the server but the connection drops before the client reads the reply, the client retries with the exact same key. The service detects the reused key and returns the stored answer instead of re-executing the operation.

## Storing the Fact with a Retry Loop

Here is how to retain a user's evening journal routine using TypeScript and the `ains-brain` package on npm. We assign a stable key to the write and reuse it if a connection failure occurs.

```ts
import { AinsBrain, ConnectionError } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function recordEveningRoutine() {
  const idempotencyKey = "journal-entry-user-42-routine-update";
  const payload = {
    occurred_at: "2026-09-08T21:00:00Z",
    text: "I now write in my journal in the evening, before bed.",
    user_id: "user-42",
  };

  let result;
  try {
    // Attempt the initial write
    result = await brain.retain(payload, { idempotencyKey });
  } catch (error) {
    if (error instanceof ConnectionError) {
      // Retry the identical call with the same key
      result = await brain.retain(payload, { idempotencyKey });
    } else {
      throw error;
    }
  }

  if ("already_stored" in result) {
    console.log(result.user_id);
    console.log(result.already_stored);
    console.log(result.units);
    console.log(result.superseded);
    console.log(result.facts);
  }
}

recordEveningRoutine();
```

When the operation completes, `brain.retain` resolves to an answer containing `already_stored`, `facts`, `superseded`, `units`, and `user_id`. Because the exact same key was sent on the retry, the write was stored once and charged once, returning the saved facts and units without double metering.

## How to Use It in an Agent

In your app, wrap user dialogue ingestion in a pipeline that generates a deterministic key for each submitted turn or journal entry.

When the end user submits a journal check-in, derive an idempotency string from your internal message identifier. Pass this string into `brain.retain` inside the per-call options. If your background worker or mobile client experiences a timeout, disconnects, or restarts, restart the routine with that identical key. AINS Brain identifies the prior attempt, returns the stored fact data without re-processing, and protects your prepaid credit from duplicate charges.

## Try it

Free test keys are available with no card; live keys use prepaid credit.

Get started at https://dev-brain.ai-no-te.io/?ref=blog-ai-companion-retries
