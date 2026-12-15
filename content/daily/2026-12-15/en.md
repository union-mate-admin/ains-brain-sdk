---
title: "Handling Client Errors in Game NPC Memory"
description: "Catch typed errors from AINS Brain to keep your game agent responsive when balance drops or requests conflict."
slug: "game-npc-memory-errors"
lang: "en"
date: "2026-12-15"
topic: "game-npc-memory-errors"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"fail","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["code: code block language not checked, so not allowed: \"json\" (use ts)"]}
back_translation: {"checked":false,"required":false,"reason":"source article"}
published: {}
---

## When an NPC Loses the Thread

Imagine an online role-playing game where non-player characters remember details about each adventurer. In March, a player enters the main settlement and speaks with a veteran guild master. During the conversation, the player explains that their character class is ranger. The dialogue system records this statement, and from that point onward, the guild master acknowledges the player as a ranger, offering specialized hunting contracts and bows.

Eight months later, in October, the player switches classes and announces to the guild master that they switched to mage. Under normal operational conditions, the game agent stores this new development immediately. The agent understands that the previous role is superseded by the new class choice, so the NPC shifts from handing out archery supplies to discussing spellcraft.

Now consider what happens when something unexpected occurs during that class change interaction. Perhaps the prepaid account balance is empty, or duplicate requests arrive in rapid succession from an automated retry loop. If the game server fails to handle the resulting exception, the client crashes or silently drops the update. When the player returns later and asks what class their character is, the update is missing. The NPC continues to treat the wizard standing before them as a ranger. Handling memory updates cleanly means anticipating these failures directly in your game agent code.

## The Memory API Approach

AINS Brain is live in public beta in the Tokyo region (`asia-northeast1`). Live keys consume prepaid credit added through the console, while free test keys are available with no card. When you build game agents that interact with players in real time, memory writes and queries happen directly in the loop of player actions. If an account balance runs low or an infrastructure glitch causes a conflict, the game session itself should not crash.

The `ains-brain` package provides typed error classes for distinct runtime conditions. Instead of parsing status codes or inspecting ambiguous error strings, an agent inspects typed exceptions directly:

- `BalanceEmptyError`: Raised when the balance is empty and auto top-up is not on. In this situation, the game agent can log an operational notice while allowing the game loop to proceed without breaking the dialogue tree.
- `RateLimitError`: Raised when client traffic exceeds allowed limits. The agent can catch this, schedule an asynchronous back-off, or fall back to an earlier cached state.
- `ConflictError` or `IdempotencyConflictError`: Raised when a write request conflicts with an existing or concurrent operation. Safe retries using an idempotency key ensure that retried writes are stored once and charged once, avoiding duplicate records.

Catching these errors allows the game server to decide what the agent does next: fall back to a neutral response, proceed using existing knowledge, or retry the write safely.

## Handling Typed Errors in TypeScript

The following implementation demonstrates how to catch typed errors when retaining a class change and recalling character facts.

```ts
import { AinsBrain } from "ains-brain";
import { BalanceEmptyError } from "ains-brain";
import { RateLimitError } from "ains-brain";
import { ConflictError } from "ains-brain";
import { IdempotencyConflictError } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function handlePlayerDialogue(playerId: string) {
  let storedFactId: string | null = null;

  try {
    // The player switched their class in October
    const retainResult = await brain.retain(
      {
        user_id: playerId,
        text: "I switched my character's class to mage.",
        occurred_at: "2026-10-05T19:00:00Z"
      },
      {
        idempotencyKey: "dialogue-class-change-1005"
      }
    );

    if ("facts" in retainResult && retainResult.facts.length > 0) {
      storedFactId = retainResult.facts[0].id;
      console.log(storedFactId);
    }
  } catch (error) {
    if (error instanceof BalanceEmptyError) {
      // The balance is empty and auto top-up is not on
      console.log("Prepaid balance is empty; skipping write.");
    } else if (error instanceof RateLimitError) {
      // Request throttled due to rate limits
      console.log("Rate limit hit; deferring write.");
    } else if (error instanceof ConflictError || error instanceof IdempotencyConflictError) {
      // Write collided with an existing request
      console.log("Conflict detected; write already in progress or completed.");
    } else {
      throw error;
    }
  }

  try {
    // Query character facts to inform dialogue
    const recallResult = await brain.recall({
      user_id: playerId,
      query: "What class is my character?",
      limit: 1
    });

    for (const fact of recallResult.facts) {
      console.log(fact.fact);
      console.log(fact.status);
    }
  } catch (error) {
    if (error instanceof RateLimitError) {
      console.log("Recall throttled; using generic fallback dialogue.");
    } else {
      throw error;
    }
  }
}

handlePlayerDialogue("player-8812");
```

## The Payoff

When `brain.retain` succeeds, it returns a `RetainResult` object containing `user_id`, `facts`, `superseded`, `units`, and `already_stored`. In our game scenario, `facts` contains the newly stored record with fact text stating that the user switched their character's class to mage, while `superseded` contains the earlier fact stating that the user's character class is ranger.

```json
{
  "user_id": "player-8812",
  "facts": [
    {
      "id": "8f9f979e-c4da-43cb-b2b3-ff7c2d7f2576",
      "fact": "The user switched their character's class to mage."
    }
  ],
  "superseded": [
    {
      "id": "b86e0fbf-e1ea-4abc-980a-ae96a976e7f4",
      "fact": "The user's character class is ranger."
    }
  ]
}
```

If the prepaid balance is depleted and auto top-up is not on, the retain call fails with `BalanceEmptyError`. Because the agent catches this specific error, the game dialogue continues without throwing an unhandled exception. When the agent proceeds to call `brain.recall`, it receives a `RecallResult` containing `facts`, `units`, and `user_id`. Each entry inside `facts` includes properties such as `id`, `fact`, `status`, `said_at`, `valid_from`, and `valid_to`. The NPC reads `fact.fact` and `fact.status`, smoothly picking up the latest valid character state.

## Try it

Explore handling typed memory errors with free test keys at https://dev-brain.ai-no-te.io/?ref=blog-game-npc-memory-errors
