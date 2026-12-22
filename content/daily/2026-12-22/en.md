---
title: "Auditing Clinic Booking Assistant Memory Grants"
description: "Learn how to grant access to clinic booking assistant memory and list every call other users made under a user's grants, newest first."
slug: "clinic-booking-assistant-access-audit"
lang: "en"
date: "2026-12-22"
topic: "clinic-booking-assistant-access"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"fail","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["facts: field name not in the API spec or SDK: delegate_user"]}
back_translation: {"checked":false,"required":false,"reason":"source article"}
published: {}
---

## Moving appointments in a clinic assistant

A patient contacts a clinic booking assistant in February with an ongoing schedule: regular checkups occur on Tuesdays at 9am. Six months later, in August, the patient reschedules that recurring visit to Thursdays at 2pm.

When a clinic assistant handles bookings, complications arise if another person interacts with the patient schedule. For instance, a family member or care coordinator might check appointment times or request an adjustment on behalf of the patient. If an assistant fails to handle permissions cleanly, it risks exposing data across users or confusing the timeline of changes. If the patient regular appointment moved and your assistant still offers the old slot, or if the booking is made for the wrong patient, trust breaks down immediately. Even worse, without a strict audit history, the patient cannot verify who examined their schedule, which queries were run, or when delegated access occurred.

## Delegating access and tracking calls

AINS Brain provides memory for an assistant by storing dated facts for each end user. It also solves cross-user visibility through explicit grants. With grants, an end user can grant another end user of the same account read or read_write access to their whole memory, optionally until a date. Grants cover the whole memory, not topics, and grants never cross accounts. Sensitive actions such as never_true, delete, export, and managing grants stay with the owner.

When an authorized user performs an operation on behalf of the owner, the request specifies the delegate via the request options using `asUserId`. This value maps to the underlying header. If the header is sent empty, blank, or more than once, the call is refused with 400. Once configured, every call made under a grant is recorded for the owner. The owner can inspect this activity at GET /v1/users/{user_id}/access, or by invoking `listAccess` in the SDK. The call retrieves the record of calls made under the user grants, ordered newest first. Revoking takes effect at once, immediately stopping further delegated calls.

## Implementing grants and access inspection

The following TypeScript example shows how to store appointment facts, issue a grant, query the schedule on behalf of the patient, and retrieve the audit record of accesses.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

// Store the initial appointment fact in February
const initial = await brain.retain({
  user_id: "clinic",
  text: "My regular appointment is on Tuesdays at 9am.",
  occurred_at: "2026-02-05T08:30:00Z",
});

// Store the change eight months later in August
const updated = await brain.retain({
  user_id: "clinic",
  text: "My regular appointment moved to Thursdays at 2pm.",
  occurred_at: "2026-08-12T08:30:00Z",
});

// Create a read grant for another user of the same account
const grant = await brain.createGrant("clinic", {
  to_user_id: "delegate_user",
  scope: "read",
});

// Query the current appointment on behalf of the owner
const recallResult = await brain.recall(
  {
    user_id: "clinic",
    query: "When is my regular appointment?",
  },
  {
    asUserId: "delegate_user",
  }
);

// Retrieve every call made under the owner grants
const accessHistory = await brain.listAccess("clinic", {
  limit: 10,
});

const grantId = grant.grant_id;
const facts = recallResult.facts;
const totalUnits = recallResult.units;
```

## The resulting records

Right after the grant is created, `brain.createGrant` resolves to a `GrantInfo` object containing the assigned `grant_id`, `created_at`, `expires_at`, `live`, `revoked_at`, `scope`, and `to_user_id`. When set to active, `live` is true.

When the delegate recalls the appointment using `asUserId`, `brain.recall` returns a `RecallResponse` containing `facts`, `units`, and `user_id`. In `facts`, each `RecalledFact` entry includes `id`, `fact`, `valid_from`, `valid_to`, `effective_from`, `recorded_at`, `said_at`, `source_text`, `status`, and `why`. For this query, the returned fact contains id `5ac90f6d-6086-48cc-8142-f5d6ec6759ad` with the fact string stating that the user's regular appointment moved to Thursdays at 2pm. The prior fact with id `9019ebe8-2b9d-4c07-9b17-9fe37776119e` was superseded.

Finally, the call to `brain.listAccess` returns the audit records under `AccessRecord`. It lists every call other users made under a user's grants, newest first. This confirms exactly when the delegate recalled the appointment data.

## Integrating with an assistant

To integrate memory grants cleanly into a clinic booking assistant workflow, consider these architectural practices:

1. Issue explicit grants. When an end user authorizes an assistant or another person to interact with their schedule, call `brain.createGrant` with either `read` or `read_write`. Remember that grants cover the whole memory, not topics, and stay within the same account.

2. Always identify delegates. When an action is taken on behalf of the owner, supply `asUserId` in the request options. A live grant of the right scope must exist, or the call fails. Ensure your application never sends an empty or blank delegate identifier, because any empty, blank, or repeated header causes the service to refuse the request with 400.

3. Provide transparency to the owner. Use `brain.listAccess` to show the patient who accessed their records. Because calls are listed newest first, owners can audit incoming queries and modifications to detect any unexpected activity.

4. Terminate access when appointments finish. When a caregiver or external assistant completes their task, call `brain.revokeGrant`. The revocation takes effect at once, protecting the patient memory from any further delegated reads or writes.

## Try it

AINS Brain is live in public beta in the Tokyo region (asia-northeast1). Free test keys are available with no card, and live keys use prepaid credit. Explore the developer portal and get your API key at https://dev-brain.ai-no-te.io/?ref=blog-clinic-booking-assistant-access
