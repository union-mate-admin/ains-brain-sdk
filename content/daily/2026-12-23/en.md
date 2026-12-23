---
title: "Delegating Customer Support Access with Grants in AINS Brain"
description: "Learn how to use AINS Brain grants to let one user recall another user's delivery address and revoke access immediately."
slug: "support-agent-grants"
lang: "en"
date: "2026-12-23"
topic: "support-agent-grants"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"source article"}
published: {"bluesky":{"url":"https://bsky.app/profile/did:plc:wzn7i5cqfehguotoyy2rzh6f/post/3n5cbr4lwxs23","at":"2026-12-23"},"mastodon":{"url":"https://mastodon.social/@union_mate_jp/117832724054989080","at":"2026-12-23"}}
---

## A Delivery Dilemma Across Accounts

A customer support agent faces a familiar issue: an end user wants a partner or family member to check deliveries on their behalf. In February, a customer informs support: "Please ship my orders to 12 Elm Street, Leeds." Seven months later, in September, the customer changes their location: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on."

Now suppose the customer's partner contacts your customer support agent to check where pending shipments are heading. The customer moved, but your support agent still ships to the old address if it relies on stale copies, or it fails to find any address at all when checking the partner's account directly. Without structured delegation between records, a support agent either blocks legitimate inquiries or depends on manual data duplication across multiple customer profiles.

## Why Agents Get Sharing Wrong

Handling multi-user delegation inside custom application logic often introduces security loopholes and stale data states. Developers sometimes copy delivery details between user records or share raw identifiers across sessions. When the primary customer changes their address or decides to revoke permission, copied data remains unchanged in the partner's profile. As a result, the support agent continues shipping packages to the previous address.

Another failure happens when agents mix up user contexts. The primary customer never meant to share administrative control or export rights, yet ad-hoc permissions often grant broad visibility across the system. If the customer revokes permission, cached tokens or replicated records mean the agent continues retrieving sensitive address details after permission ended.

Furthermore, custom sharing logic frequently misses access auditing. When a support agent reads an address for a secondary user, the account owner has no clear log of who accessed their details, when the query took place, or whether the authorization was still active. Building custom authorization checks for every single agent action increases development overhead and introduces points of failure where access checks might be skipped entirely.

## The Memory API Approach

AINS Brain provides memory for AI agents, storing dated facts for each end user. With the sharing feature, an end user can grant another end user of the same account read or read_write access to their whole memory, optionally until a date.

Grants never cross accounts. Sensitive operations like never_true, delete, export, and managing grants stay strictly with the owner. In addition, grants cover the whole memory, not topics. The AINS-As-User header names one end user: sent empty, blank, or more than once, the call is refused with 400. Revoking takes effect at once. When an authorized user performs an action on behalf of the owner, your code supplies the assistant's user identity through request options, and every call made under a grant is recorded for the owner.

## TypeScript Implementation

The following code demonstrates how an owner stores address facts, grants read access to a secondary user, recalls the address under that grant, and finally revokes the grant.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function manageSupportSharing() {
  const ownerId = "user-owner-123";
  const assistantUserId = "user-assistant-456";

  // Store the initial address
  const initialRetain = await brain.retain({
    user_id: ownerId,
    text: "Please ship my orders to 12 Elm Street, Leeds.",
    occurred_at: "2026-02-03T10:00:00Z",
  });

  // Store the updated address
  const updatedRetain = await brain.retain({
    user_id: ownerId,
    text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on.",
    occurred_at: "2026-09-14T10:00:00Z",
  });

  // Owner grants read access to another user
  const grant = await brain.createGrant(ownerId, {
    to_user_id: assistantUserId,
    scope: "read",
  });

  // The assistant recalls the current shipping address under the grant
  const recallResult = await brain.recall(
    {
      user_id: ownerId,
      query: "Where should my orders ship?",
    },
    {
      asUserId: assistantUserId,
    }
  );

  // Revoke the grant immediately
  const revoked = await brain.revokeGrant(ownerId, grant.grant_id);

  return {
    initialRetain,
    updatedRetain,
    grant,
    recallResult,
    revoked,
  };
}
```

## The Payoff

When executing `createGrant`, the call returns a `Grant` object containing the assigned `grant_id`, the recipient `to_user_id`, the granted `scope` set to `"read"`, and `live` set to `true`. This establishes authorization without duplicating any underlying memory entries.

When `brain.recall` runs with `asUserId` pointing to the authorized user, it accesses the owner's current facts and returns a `RecallResult` containing the updated Bristol location. The result includes `user_id` set to `user-owner-123`, `units` indicating the billed query cost, and a `facts` list featuring the single active fact: "The user moved and requested orders be shipped to 4 Harbour Road, Bristol from now on." The earlier Leeds address is superseded automatically.

Calling `brain.revokeGrant` immediately returns a `Grant` object where `live` is `false` and `revoked_at` contains the timestamp of cancellation. Once revoked, any subsequent recall attempts with that `asUserId` fail immediately, ensuring that access cuts off cleanly without leftover permissions.

## Using Grants in a Support Agent

When a customer support agent receives an inquiry from a user asking about another person's delivery, the agent checks if an active grant exists. By passing `asUserId` in the request options, the agent operates entirely within the boundaries set by the account owner.

Because grants cover the whole memory rather than individual topics, the authorized user can recall relevant dated context without the agent needing to duplicate records across profiles. The account owner maintains full oversight: every operation performed using `asUserId` is recorded under the owner's access log, visible via `brain.listAccess`.

If a customer contacts support to revoke sharing, invoking `revokeGrant` terminates that access instantly across your entire customer support platform. This design prevents common support pitfalls where a revoked user continues to view private addresses or where stale destination details persist inside secondary accounts.

## Try it

AINS Brain is live in public beta in the Tokyo region (asia-northeast1). Free test keys are available with no card, and live keys use prepaid credit. Explore the developer documentation and test grants today: https://dev-brain.ai-no-te.io/?ref=blog-support-agent-grants
