---
title: "Audit Shared Memory Access in a Salon Booking Assistant"
description: "Learn how to grant memory access between users and inspect every call made under those grants in a salon booking assistant using the AINS Brain SDK."
slug: "audit-shared-memory-salon-booking"
lang: "en"
date: "2027-01-01"
topic: "salon-booking-assistant-access"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"source article"}
published: {"bluesky":{"url":"https://bsky.app/profile/did:plc:wzn7i5cqfehguotoyy2rzh6f/post/3n5ywj3hcpq2b","at":"2027-01-01"},"mastodon":{"url":"https://mastodon.social/@union_mate_jp/117883723822978519","at":"2027-01-01"}}
---

A client calls a salon to arrange recurring hair styling sessions. In February, the client registered their regular appointment for Tuesdays at 9am. Six months later, in August, the regular appointment moved to Thursdays at 2pm. When another person calls to check the schedule or modify an appointment on that client's behalf, confusion easily happens if the software checks an outdated slot or books for the wrong client.

## The problem with shared salon schedules

In a busy salon environment, one person often coordinates appointments for another family member or colleague. A personal assistant might organize styling sessions for their employer, or a spouse might book a routine trim for their partner. When two separate people interact with the salon system, changes can get misplaced. The client's regular appointment moved, yet an assistant without shared memory still offers the old slot.

To coordinate correctly, the assistant acting on behalf of the customer needs authorized access to that customer's memory. When an assistant asks about recurring appointments, the system must read the primary client's stored facts rather than maintaining isolated notes that drift out of sync. But salon managers and clients also require transparency. They must know who accessed the schedule, when they accessed it, and what actions were carried out under delegated permissions. Without an audit trail, neither the salon nor the client can verify who shifted a booking or read private visit preferences.

## Delegated access and audit trails in AINS Brain

AINS Brain addresses this scenario through sharing between end users by grant. An end user can grant another end user of the same account read or read_write access to their whole memory, optionally until a date. Every call made under a grant is recorded for the owner. You can explore this flow in detail in the [salon booking assistant guide](https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant).

There are clear boundaries to how grants operate. Grants never cross accounts. The never_true, deleteUser, exportUser, and managing grants features stay with the owner. Grants cover the whole memory, not topics; partial topic sharing is a known gap. Furthermore, the AINS-As-User header names one end user: sent empty, blank, or more than once, the call is refused with 400.

When granted users perform actions, the service records those calls for the memory owner. The owner can list every call other users made under a user's grants, newest first, through the access listing method. If permission must be removed, revoking takes effect at once, stopping all subsequent calls immediately.

## Implementing grants and access review in TypeScript

The following example demonstrates how to set up delegated access between two end users and review the recorded operations using the ains-brain package.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageSalonGrants() {
  const ownerUserId = "client_456";
  const delegateUserId = "assistant_789";

  // Grant read and write access to the assistant
  const grant = await brain.createGrant(ownerUserId, {
    to_user_id: delegateUserId,
    scope: "read_write",
  });

  // Inspect access records for the owner memory
  const accessLog = await brain.listAccess(ownerUserId, {
    limit: 10,
  });

  return { grant, accessLog };
}

manageSalonGrants();
```

The createGrant call returns a Grant object containing created_at, expires_at, grant_id, live, revoked_at, scope, and to_user_id. The listAccess call returns an AccessRecord object containing the recorded operations made by other users under the owner's grants.

## How to use access logs in your assistant

Integrating this into your salon booking flow begins when a client delegates authority to an assistant. The salon system initiates `createGrant` with the appropriate scope, such as read_write or read. Once active, the assistant can query when the regular hair appointment is, and the system retrieves the updated Thursday slot instead of the obsolete Tuesday slot.

Whenever the assistant performs a recall or retain action on the owner's behalf, your service passes the assistant's identifier in the per-call request options using asUserId. The service validates that an active grant exists from the owner to that specific delegate. Every call executed under that grant is recorded directly into the owner's log.

Calling `listAccess` gives the primary client an immediate audit log. If an appointment is shifted unexpectedly, the owner can view every call other users made under their grants, newest first. If any issue arises or the relationship ends, calling `revokeGrant` terminates delegated access at once, preventing any further actions under that grant.

## Try it

AINS Brain is live in public beta in the Tokyo region (asia-northeast1). Free test keys are available with no card, and live keys use prepaid credit. Set up your salon booking assistant by visiting https://dev-brain.ai-no-te.io/?ref=blog-salon-booking-assistant-access
