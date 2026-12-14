---
title: "Deleting Sales-Call Notes and User Memory in AINS Brain"
description: "Learn how to delete all facts, history, grants, and access records for an end user in AINS Brain and receive a deletion receipt."
slug: "sales-call-notes-delete-user-memory"
lang: "en"
date: "2026-12-14"
topic: "sales-call-notes-delete"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"source article"}
published: {"devto":{"url":"https://dev.to/union_mate/deleting-sales-call-notes-and-user-memory-in-ains-brain-3b2o","at":"2026-12-14"},"bluesky":{"url":"https://bsky.app/profile/did:plc:wzn7i5cqfehguotoyy2rzh6f/post/3n4lnqviccn26","at":"2026-12-14"}}
---

In sales workflows, keeping accurate records across calls is critical. Consider a scenario where a sales representative notes down account details over time. In February, a sales note states that the main contact for an account is Dana Lee, head of IT. Several months later, in September, another sales note records that the main contact changed to Sam Ortiz, head of IT.

## The Problem with Stale Sales Notes

When a sales representative prepares for an upcoming discussion, an assistant querying past unstructured text can easily become confused. The account's main contact changed. Your assistant still preps the rep for the old one. If historical text snippets sit side by side without dated understanding, the assistant can surface Dana Lee instead of Sam Ortiz.

Even more critical is handling data lifecycle events. An account or end user might request complete removal of their information, or an entire lead record might need to be purged after a deal closes or an account cancels. If pieces of conversation logs linger across different tables or unstructured archives, an assistant might continue referencing details that should no longer exist. Building custom purging routines across disparate systems often leaves orphaned history entries, stray access permissions, or partial user records behind.

## The Memory API Approach

AINS Brain addresses this by storing dated facts for each end user. Each account's data is separate from every other account's, enforced by the API. Each end user's memory is stored separately from other end users'.

When new information arrives, older facts can be superseded automatically based on when the events occurred. When it is time to remove an end user entirely, AINS Brain provides a clean method: `deleteUser`. This single call deletes every fact, history, grant and access record of that end user, and returns a receipt. It is free and never refused for an empty balance.

AINS Brain is currently live in public beta in the Tokyo region (asia-northeast1). Free test keys are available with no card, while live keys use prepaid credit.

## TypeScript Implementation

Here is how to store call notes, verify the current contact, delete all records for that end user, and verify the result using the `ains-brain` npm package.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageSalesNotes() {
  const userId = "sales-lead-42";

  // Store the initial call note from February
  const firstNote = await brain.retain({
    user_id: userId,
    text: "Our main contact is Dana Lee, head of IT.",
    occurred_at: "2026-02-20T15:00:00Z",
  });
  console.log("First note facts:", firstNote.facts);

  // Store the updated call note from September
  const updateNote = await brain.retain({
    user_id: userId,
    text: "Our main contact is now Sam Ortiz, head of IT.",
    occurred_at: "2026-09-01T15:00:00Z",
  });
  console.log("Update note superseded:", updateNote.superseded);

  // Recall who the main contact is currently
  const currentContact = await brain.recall({
    user_id: userId,
    query: "Who is our main contact?",
  });
  console.log("Current contact:", currentContact.facts);

  // Delete everything for this end user
  const receipt = await brain.deleteUser(userId);
  console.log("Deletion confirmed:", receipt.deleted);

  // Confirm that facts are cleared
  const remainingFacts = await brain.listFacts(userId);
  console.log("Remaining facts count:", remainingFacts.facts.length);
}

manageSalesNotes();
```

## Inspecting the Results

Right after the second call note is retained, calling `brain.recall` with the query "Who is our main contact?" returns a `RecallResponse` where `facts` contains Sam Ortiz as the active contact, superseding the older entry for Dana Lee.

When `brain.deleteUser(userId)` runs, it purges all stored state tied to that end user and returns a `DeleteResponse` containing the fields `deleted`, `deleted_at`, `note`, `receipt_id`, and `user_id`. In this response, `deleted` is true and `user_id` matches the identifier passed to the call.

Following that deletion, calling `brain.listFacts(userId)` returns a `FactsResponse` where the `facts` array is completely empty. Every fact, history record, grant, and access entry previously tied to that end user has been removed.

## How to Use It in an Agent

In a sales assistant, integrating this workflow keeps prep materials accurate while respecting user lifecycle boundaries:

1. During or after a sales interaction, send call notes to `brain.retain` along with the timestamp of when the conversation occurred. The service isolates facts by end user and tracks timeline order.
2. When preparing a sales rep for an upcoming meeting, use `brain.recall` to fetch only the active, valid facts about the contact. This prevents the assistant from prepping the rep for an outdated contact when leadership changes.
3. If an account is closed or asks to have all stored records cleared, invoke `brain.deleteUser`. Keep the returned `receipt_id` in your application audit logs as proof that the deletion took place.
4. Because `deleteUser` is free and never refused for an empty balance, account hygiene operations can run reliably at any stage without impacting your prepaid credit.

By centralizing memory operations through these calls, your assistant avoids stale assumptions during sales calls and provides a predictable, clean path for complete data removal when an account lifecycle ends.

## Try it

Get started with a free test key to manage sales notes and user memory at https://dev-brain.ai-no-te.io/?ref=blog-sales-call-notes-delete
