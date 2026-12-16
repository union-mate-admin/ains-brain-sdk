---
title: "Handling 202 Pending Writes in a Clinic Booking Assistant"
description: "Handle 202 pending write outcomes and verify request status before retrying in a clinic booking assistant using AINS Brain."
slug: "clinic-booking-assistant-pending-writes"
lang: "en"
date: "2026-12-16"
topic: "clinic-booking-assistant-pending"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"source article"}
published: {"bluesky":{"url":"https://bsky.app/profile/did:plc:wzn7i5cqfehguotoyy2rzh6f/post/3n4qomvsivv26","at":"2026-12-16"},"mastodon":{"url":"https://mastodon.social/@union_mate_jp/117793097160253259","at":"2026-12-16"}}
---

## Moving an appointment

A patient contacts your clinic assistant in February. During the discussion, the patient states: "My regular appointment is on Tuesdays at 9am." Your assistant accepts the message and records it into user storage. Six months later, in August, the patient reaches out again with an update: "My regular appointment moved to Thursdays at 2pm."

Without a memory system that tracks changes over time, a common failure occurs in a clinic or booking assistant: the patient's regular appointment moved, but your assistant still offers the old slot. The booking system consults past notes, sees an appointment time from earlier in the year, and provides contradictory schedule openings or attempts to book visits on Tuesdays. To avoid this, your assistant needs to record chronological facts so that subsequent questions resolve to the correct day.

## Why a write can answer 202

When your application sends an updated appointment to storage, the network or internal processing might take longer than the client's timeout budget. Instead of keeping the connection hanging indefinitely or failing without an explanation, the API answers 202 with a request id when the outcome of a write cannot be confirmed in time.

When this happens, developers often make the mistake of immediately firing an identical write without tracking the initial attempt. Sending a blind retry can create race conditions or unnecessary duplicate operations. With AINS Brain, when a write operation returns 202, GET /v1/requests/{request_id} then says stored, not_stored or review. 

A status read can answer 404 for a few minutes after the 202, until the outcome is recorded. Because of this behavior, polling with `waitForRequest` or inspecting with `getRequest` allows your code to wait for the request to settle cleanly. Furthermore, sending an Idempotency-Key ensures that even if you send the same one when you retry, a write is stored once and charged once. An Idempotency-Key belongs to the API key that sent it: another of your API keys never replays its answer.

If a retain ends up under review, a resend under review gets its 202 back while the key's 24 hours last, and 409 under_review with the first request's status_url after them; the SDKs raise UnderReviewError for that 409.

## Waiting for request status

AINS Brain is live in public beta in the Tokyo region (asia-northeast1). Free test keys are available with no card, while live keys use prepaid credit.

The following TypeScript code demonstrates sending a new appointment update, detecting if the write answers 202, waiting for its status, and retrieving the latest appointment time.

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

// Retain the updated appointment time
const retainResponse = await brain.retain({
  occurred_at: "2026-08-12T08:30:00Z",
  text: "My regular appointment moved to Thursdays at 2pm.",
  user_id: "clinic",
});

if (isPending(retainResponse)) {
  // Wait for the request status when the write answers 202
  const requestStatus = await brain.waitForRequest(retainResponse);
  console.log(requestStatus.status);
  console.log(requestStatus.charged);
} else {
  console.log(retainResponse.facts);
}

// Query the current regular appointment
const recallResponse = await brain.recall({
  query: "When is my regular appointment?",
  user_id: "clinic",
});

console.log(recallResponse.facts);
```

When `retain` encounters an unconfirmed outcome, it resolves with a pending response object containing fields message, request_id, status, and status_url. Passing this object into `brain.waitForRequest` polls the request status until it settles, resolving to a request status response with fields at, charged, op, request_id, and status. When the write completes successfully, the status field returns stored.

After the write settles, calling `brain.recall` with the query "When is my regular appointment?" returns a recall response with facts, units, and user_id. The facts array contains a recalled fact with fact "The user's regular appointment moved to Thursdays at 2pm.", while the previous appointment fact from February is superseded.

## How to use it in an assistant

In a clinic booking workflow, conversations alternate between gathering patient requests and confirming actions against clinic databases. Whenever a patient states a change in recurring dates, pass that statement directly to `brain.retain` with the corresponding timestamp and user identifier.

Always check whether the write returned an immediate result or a pending status using `isPending`. If `isPending` returns true, your application can invoke `brain.waitForRequest` or inspect the status later via `brain.getRequest`. This step guarantees that the database state has settled before your assistant generates a confirmation message to the patient.

If your assistant needs to reconstruct past states—such as verifying what appointment slot was active in April—you can pass `as_of` set to an earlier date like April to `brain.recall`. In that scenario, the memory reflects Tuesday rather than Thursday, matching the historical reality of the schedule at that point in time. When queried for current availability, the memory reflects Thursday.

By waiting for pending writes to settle and managing retries through safe idempotency keys, your assistant eliminates scheduling drift and keeps regular bookings accurate.

## Try it

Start testing pending write status checks and dated clinic memory at https://dev-brain.ai-no-te.io/?ref=blog-clinic-booking-assistant-pending
