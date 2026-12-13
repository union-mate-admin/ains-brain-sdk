---
title: "Auditing Shared Memory Access in AI Companion Apps"
description: "Learn how to grant access between end users and audit every call made under those grants in AINS Brain."
slug: "auditing-shared-memory-access-companion-apps"
lang: "en"
date: "2026-12-13"
topic: "ai-companion-access"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"source article"}
published: {"bluesky":{"url":"https://bsky.app/profile/did:plc:wzn7i5cqfehguotoyy2rzh6f/post/3n4j5ctlcdd2f","at":"2026-12-13"},"mastodon":{"url":"https://mastodon.social/@union_mate_jp/117776116143988570","at":"2026-12-13"}}
---

## Sharing Memory in an AI Companion App

Consider an end user tracking daily routines inside an AI companion or journaling app. On 2026-01-12T07:30:00Z, the user records a simple schedule:

> "I write in my journal every morning before work."

Several months pass. On 2026-09-08T21:00:00Z, their lifestyle shifts, and they update their record:

> "I now write in my journal in the evening, before bed."

In many companion or reflection experiences, people collaborate. A user might connect with a partner, coach, or peer accountability buddy to share daily habits, routines, or mood check-ins. When users share goals, an accountability partner might need visibility into those reflections. One user grants another user access to read their stored records. However, sharing personal reflections brings a core need for trust and transparency: the owner must see exactly who accessed their memory, what actions occurred, and when it happened.

## Why Agents Get Sharing Wrong

Many systems pass raw transcripts or shared database rows across multiple users without boundary checks or audit trails. When an agent accesses facts on behalf of a partner, it often blends separate records together. Once shared, the original owner has no record of which calls were made under that permission, whether an action happened yesterday or months ago, or whether the companion retrieved memories that had already expired.

A common failure in companion tools is temporal confusion: the user moved journaling to the evening. Your app still nudges them every morning. If an agent checks an older point in time without accounting for changes, or if an accountability partner queries the schedule without proper temporal filters, the agent returns outdated habits.

Without an explicit audit log, the user cannot verify if their partner checked their evening journaling habit, or if an older morning entry was retrieved instead. Moreover, permissions can linger indefinitely if there is no direct mechanism to review granted scopes and see live activity. When delegation is handled implicitly, users lose control over who reads their private journals.

## The API Idea: Grants and Access Logs

AINS Brain operates in public beta in the Tokyo region (asia-northeast1). It provides memory for applications by storing dated facts for each end user. To support collaboration while protecting privacy, AINS Brain includes sharing between end users by grant.

An end user can grant another end user of the same account read or read_write access to their whole memory, optionally until a date. Grants cover the whole memory, not topics, and grants never cross accounts. Revoking takes effect at once. Sensitive administrative actions like never_true, delete, export, and managing grants stay with the owner.

When a collaborator interacts with the owner's facts, the call sets the per-call option `asUserId`. The AINS-As-User header names one end user: sent empty, blank or more than once, the call is refused with 400. The call succeeds only if there is an active, valid grant between those users within the same account.

Crucially, every call made under a grant is recorded for the owner. By calling `listAccess`, the owner can list every call other users made under a user's grants, newest first. This provides full visibility into every recall or retain operation performed on their records.

## TypeScript Code Sample

Install the SDK using the package `ains-brain`. The following example demonstrates creating a grant, recalling facts on behalf of the owner using `asUserId`, and listing the resulting access records.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageSharing(ownerUserId: string, collaboratorUserId: string) {
  // Store the initial morning habit
  await brain.retain({
    user_id: ownerUserId,
    text: "I write in my journal every morning before work.",
    occurred_at: "2026-01-12T07:30:00Z",
  });

  // Record the evening habit shift
  await brain.retain({
    user_id: ownerUserId,
    text: "I now write in my journal in the evening, before bed.",
    occurred_at: "2026-09-08T21:00:00Z",
  });

  // Grant read access to the collaborator
  await brain.createGrant(ownerUserId, {
    to_user_id: collaboratorUserId,
    scope: "read",
  });

  // Collaborator reads the owner memory under the grant
  await brain.recall(
    {
      user_id: ownerUserId,
      query: "When do I write in my journal?",
    },
    {
      asUserId: collaboratorUserId,
    }
  );

  // List every call other users made under the user grants, newest first
  const accessLog = await brain.listAccess(ownerUserId, {
    limit: 10,
  });
}
```

## How to Use It in an Agent

In your companion or journaling architecture, integrate this flow wherever user interaction crosses boundaries:

1. **Establish Delegation**: When a user opts to share their journal with an accountability partner or friend, execute `createGrant` on the owner's identifier. Choose either `read` or `read_write` according to the required permissions.
2. **Pass Identity Explicitly**: When running queries or updates on behalf of the companion, provide `asUserId` containing the delegate identifier in the request options. The gateway verifies that a live grant exists and ensures the call does not cross accounts.
3. **Avoid Header Errors**: Ensure the delegate identifier string is not blank or whitespace. Sending an empty or blank header, or passing multiple values, results in a 400 error.
4. **Audit Activity Regularly**: Inside the settings or privacy dashboard of your journaling app, call `listAccess` for the owner. This lists every call other users made under that user's grants, newest first, making it simple to show who checked their journal and when.
5. **Revoke Grants Immediately**: If a user disconnects an accountability partner, call `revokeGrant`. Revoking takes effect at once, blocking any further calls made using `asUserId`.

## Try it

AINS Brain is live in public beta in the Tokyo region (asia-northeast1). Free test keys available with no card; live keys use prepaid credit. Explore grants and audit logs at https://dev-brain.ai-no-te.io/?ref=blog-ai-companion-access
