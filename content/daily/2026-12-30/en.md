---
title: "Handling Pending Writes in a Salon Booking Assistant"
description: "Learn how to handle 202 pending writes with AINS Brain and wait for their status when storing salon appointments."
slug: "handling-pending-salon-booking-writes"
lang: "en"
date: "2026-12-30"
topic: "salon-booking-assistant-pending"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"source article"}
published: {"devto":{"url":"https://dev.to/union_mate/handling-pending-writes-in-a-salon-booking-assistant-31jk","at":"2026-12-30"},"bluesky":{"url":"https://bsky.app/profile/did:plc:wzn7i5cqfehguotoyy2rzh6f/post/3n5tvhdwr5n2n","at":"2026-12-30"}}
---

A regular client contacts your salon to check on their schedule. In February, the client stated that their regular hair appointment is on Tuesdays at 9am. Six months later, in August, the client reaches out again because their regular hair appointment moved to Thursdays at 2pm. When the client later asks when their regular hair appointment is, an assistant without proper memory handling can fail to register the change or offer the old slot.

Keeping track of schedule changes is the central task for a [salon booking assistant](https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant). However, real network calls face transient slowdowns. A write operation might not finalize immediately, leaving an automated assistant unsure whether the updated Thursday time was successfully saved. Instead of guessing, failing silently, or sending duplicate requests that could scramble the appointment calendar, an assistant needs an explicit way to handle asynchronous outcomes.

## Why writes become pending

When saving a memory fact, a write can answer 202 with a request id if the outcome cannot be confirmed in time. If your code assumes every successful call immediately returns a finalized list of stored facts, an unconfirmed write leaves your application uncertain about what happened.

Retrying blindly without an idempotency key can cause double entries. If you send an Idempotency-Key and send the same one when you retry, a write is stored once and charged once. A key belongs to the API key that sent it: another of your API keys never replays its answer. A new key is a new request. Furthermore, when an unconfirmed write returns a 202 response, resending that write while it is under review continues returning 202 while the key's 24 hours last, and 409 under_review with the first request's status_url after them. The SDKs raise UnderReviewError for that 409. Additionally, a status read can answer 404 for a few minutes after the 202, until the outcome is recorded.

## The API idea: wait for request status

To handle writes that answer 202, AINS Brain provides built-in methods and status endpoints. The service is in public beta, operating in the Tokyo region (asia-northeast1). Free test keys are available with no card, while live keys use prepaid credit.

When a call to `retain` yields a pending outcome instead of an immediate completion, the response includes a `request_id`, `status`, `status_url`, and `message`. You can inspect the outcome using `getRequest` or wait until the operation resolves using `waitForRequest`. Both methods check the background task until it reaches a settled state. The status read eventually reports `stored`, `not_stored`, or `review`.

Checking `isPending` guards your logic, ensuring that your application reads fields on finalized results only when they are ready. If `isPending` is true, your code knows not to access fields from a completed retain operation directly, avoiding runtime mistakes while the outcome remains unconfirmed.

## Implementing pending request checks

Below is a TypeScript example demonstrating how to retain a salon appointment update, detect if the write is pending, and wait for its final status using the SDK.

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function recordSalonAppointment() {
  const userId = "user_salon_101";

  // Retain the updated appointment slot
  const retainResult = await brain.retain(
    {
      user_id: userId,
      occurred_at: "2026-08-12T08:30:00Z",
      text: "My regular hair appointment moved to Thursdays at 2pm.",
    },
    {
      idempotencyKey: "salon-booking-move-2026-08-12",
    }
  );

  if (isPending(retainResult)) {
    // The write outcome could not be confirmed in time
    const pendingId = retainResult.request_id;

    // Wait for the request status to resolve
    const finalStatus = await brain.waitForRequest(retainResult);
    const currentStatus = await brain.getRequest(pendingId);
    return finalStatus.status === "stored" ? currentStatus.status : finalStatus.status;
  } else {
    // The write completed immediately
    const factsCount = retainResult.facts.length;
    return factsCount > 0 ? "stored" : "not_stored";
  }
}
```

When `retain` completes directly, it returns `already_stored`, `facts`, `superseded`, `units`, and `user_id`. When it returns 202, `retain` yields a pending object containing `message`, `request_id`, `status`, and `status_url`, while `waitForRequest` and `getRequest` return `at`, `charged`, `op`, `request_id`, and `status`.

## Using pending checks in an assistant

Before confirming an appointment update to a client, inspect the return value of `retain`. If `isPending` evaluates to true, do not treat the write as discarded. Pass the pending response or its `request_id` to `waitForRequest` before scheduling further updates or telling the client their slot is secured.

Once `waitForRequest` finishes, check whether `status` is `stored`. If the status is `stored`, the client's new Thursday slot has replaced the Tuesday slot. If the status is `review` or `not_stored`, your assistant can pause without double-booking or giving contradictory information to the salon client. By verifying the status rather than assuming an immediate save, your salon assistant keeps booking records consistent across every conversation.

## Try it

Handle pending writes cleanly in your salon booking workflows. Sign up and start building at https://dev-brain.ai-no-te.io/?ref=blog-salon-booking-assistant-pending
