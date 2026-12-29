---
title: "Correcting Game NPC Memory with Fact History"
description: "Learn how to mark outdated game character facts as an update correction while preserving full fact history using the AINS Brain API."
slug: "game-npc-memory-update"
lang: "en"
date: "2026-12-29"
topic: "game-npc-memory-update"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"source article"}
published: {"bluesky":{"url":"https://bsky.app/profile/did:plc:wzn7i5cqfehguotoyy2rzh6f/post/3n5rf52c5cq2b","at":"2026-12-29"},"mastodon":{"url":"https://mastodon.social/@union_mate_jp/117866738427445229","at":"2026-12-29"}}
---

In an open-world role-playing adventure, an in-game companion should recognize how a player character grows over time. Imagine an adventurer who begins their journey as a ranger in March. They explore the frontier, track wilderness beasts, and build an entire reputation around marksmanship. Seven months pass, and in October, the player switches their character class to mage. When the player visits the local tavern to speak with an allied quest giver, an awkward disconnect happens: the companion still greets them as a ranger, offering bowstrings and wilderness tracking tips instead of acknowledging their arcane robes.

## Why agents get class progression wrong

Conversational agents often struggle when state changes over time. When an agent is handed a collection of dialogue notes across multiple game sessions, it may treat past statements as present truths. The player did state earlier that they were a ranger, and they also stated later that they switched to mage. If the agent does not understand that the earlier fact was true then but is no longer true now, it will mix up the timeline. Without explicit state management, your NPC still talks to a ranger.

Simply wiping out past facts completely is not the answer either. If you delete the earlier record outright, the agent loses track of the player's personal journey. A rich NPC should know that you used to be a ranger while acknowledging that you cast spells today. To build genuine [Game NPC memory](https://dev-brain.ai-no-te.io/docs/use-cases/game-npc-memory), you need memory storage that understands how facts evolve, keeping track of what was true, what changed, and why.

## The API idea: update corrections and fact history

AINS Brain is a memory API for AI agents that stores dated facts about each end user of an app. Currently operating in public beta from the Tokyo region (asia-northeast1), it provides dedicated endpoints for handling state transitions cleanly without corrupting the historical record.

Instead of treating every modification as a plain text overwrite, AINS Brain provides a corrections feature, which is in preview. When an existing fact reaches the end of its validity, you can send a correction with `kind: "update"`. An update correction says a fact was true and no longer is, preserving it inside the fact's history. It does not edit a fact's text; store the new value with retain. In contrast, the `never_true` kind is reserved for facts that were never right in the first place, hiding them from every view, past ones included. The `never_true` option is for the end user's own correction, and only the memory's owner may send it.

To inspect what happened to a piece of information over time, you can invoke the per-fact history feature, which is also in preview. This endpoint lists every change to one fact, oldest first: recorded, superseded (with the fact that replaced it), update, never_true, closed, with notes. It does not show other end users' history. We should note that one of 40 corrections in four live test runs was lost while we were releasing a new version.

## Updating character state in TypeScript

The following TypeScript code demonstrates how to retain an initial fact, recall the active state, apply an update correction when the class changes, retain the new class, and inspect the complete audit trail using history.

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function manageCharacterMemory() {
  const userId = "player-character-404";

  // Store the initial class selection in March
  const initialRetain = await brain.retain({
    user_id: userId,
    text: "My character's class is ranger.",
    occurred_at: "2026-03-02T19:00:00Z",
  });

  let rangerFactId = "";
  if (isPending(initialRetain)) {
    const done = await brain.waitForRequest(initialRetain);
    console.log("Pending retain finished:", done.status);
  } else {
    console.log("Stored units:", initialRetain.units);
    rangerFactId = initialRetain.facts[0]?.id ?? "";
  }

  // Recall current knowledge before the change
  const beforeRecall = await brain.recall({
    user_id: userId,
    query: "What class is my character?",
  });
  console.log("Recalled fact before update:", beforeRecall.facts[0]?.fact);

  // Mark the ranger fact as no longer true in October
  if (rangerFactId) {
    const correctionResult = await brain.correct({
      user_id: userId,
      fact_id: rangerFactId,
      kind: "update",
      note: "Player transitioned to magic disciplines.",
    });

    if (isPending(correctionResult)) {
      const resolved = await brain.waitForRequest(correctionResult);
      console.log("Pending correction completed:", resolved.status);
    } else {
      console.log("Correction recorded at:", correctionResult.at);
      console.log("Correction kind:", correctionResult.kind);
    }
  }

  // Retain the newly chosen class
  const updatedRetain = await brain.retain({
    user_id: userId,
    text: "I switched my character's class to mage.",
    occurred_at: "2026-10-05T19:00:00Z",
  });

  if (!isPending(updatedRetain)) {
    console.log("Stored updated facts:", updatedRetain.facts.length);
    console.log("Superseded facts:", updatedRetain.superseded.length);
  }

  // Inspect the timeline of the original fact
  if (rangerFactId) {
    const factHistory = await brain.history(userId, rangerFactId);
    console.log("Fact text:", factHistory.fact);
    console.log("History change entries:", factHistory.changes.length);
  }
}

manageCharacterMemory();
```

The `correct` call returns fields containing `at`, `fact`, `fact_id`, `kind`, `note`, and `user_id`, confirming that the update was registered, while `history` returns `changes`, `fact`, and `user_id`, giving your application access to every change recorded for that fact.

## How to use this in your NPC agent

When your NPC enters a conversation, call `recall` with the current dialogue context. Because the earlier ranger fact was updated rather than silently retained as active truth, `recall` prioritizes the current mage identity.

Whenever your agent wants to reminisce about old adventures, it can inspect the fact's history. The NPC can acknowledge past accomplishments without mistaking them for current abilities. For instance, the dialogue system can check whether an update occurred, see the previous role, and incorporate that progression naturally into conversation. This allows you to build characters that feel deeply grounded in your world's history without confusing past player milestones with current reality.

Handling both current truth and past events gives your game companion continuity. A player who spends hours exploring a specific path will appreciate when an NPC respects that journey instead of either forgetting it or getting stuck in the past.

## Try it

Free test keys are available with no credit card required, while live keys use prepaid credit. Explore the service in public beta and start building memory into your game by visiting https://dev-brain.ai-no-te.io/?ref=blog-game-npc-memory-update
