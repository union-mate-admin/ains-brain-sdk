---
title: "Querying Past Game NPC Memory with as_of and Test Keys"
description: "Learn how to use AINS Brain test keys and the as_of recall parameter to inspect past character state for a game NPC."
slug: "game-npc-memory-as-of-test-key"
lang: "en"
date: "2026-12-20"
topic: "game-npc-memory-test-key"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"source article"}
published: {"bluesky":{"url":"https://bsky.app/profile/did:plc:wzn7i5cqfehguotoyy2rzh6f/post/3n52qexoos323","at":"2026-12-20"},"mastodon":{"url":"https://mastodon.social/@union_mate_jp/117815738466434376","at":"2026-12-20"}}
---

## When NPC Dialogue Desynchronizes

A player creates a character in March as a ranger. Months pass, quests conclude, and eight months later in October the player switches to a mage. When the player visits a town tavern, an NPC keeper greets them. The player switched class. Your NPC still talks to a ranger.

Without an explicit record of time, agents often latch onto whatever state was recorded first or mix up conflicting past statements. If the NPC needs to understand who the character was during an earlier chapter of the story, or simply understand what changed, static records fall short. The agent needs to recall facts as they were at a specific point in time, without confusing past roles with current ones.

When dialogue logic relies purely on raw text blobs without temporal boundaries, subtle errors emerge across long quest arcs. An NPC offering equipment might recommend bows instead of staves because an old statement lingers without an explicit end date. Alternatively, if a developer overwrites the profile entirely, the NPC completely forgets that the hero ever wielded archery skills in the old forest campaign. Preserving historical truth while accurately presenting the current situation requires a system that treats facts as evolving records over time.

## The Memory API Approach

AINS Brain operates as a memory service storing dated facts about each end user. It launched in public beta on 2026-12-07 in the Tokyo region (asia-northeast1). Live keys use prepaid credit, but free test keys are available with no card required.

A test key never touches real data and is never charged. Instead, it reads a canned demo person and writes to its own small scratch area. The `as_of` feature, currently in preview, allows you to query what was true at a past date. While live keys apply custom occurrence times, test keys answer `as_of` queries using the demo person's predefined dates. This lets you inspect how historical recall works before spending live credits.

Every answer returns an AINS-Environment header indicating whether the response comes from live or sandbox storage. This separation guarantees that experimentation during development cannot overwrite or corrupt real player records. The test sandbox acts as a stand-in for early development, letting you test dialogue flows against pre-configured player history without provisioning databases or entering payment details.

## Checking Character Class History

The following TypeScript example initializes the SDK using a test key and executes two recall requests: one querying current facts, and one using `as_of` to inspect character state as of June 2026.

```ts
import { AinsBrain } from "ains-brain";

// Initialize the client with an environment test key
const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function checkCharacterMemory() {
  const playerId = "player-1024";

  // Recall what is currently true
  const currentResult = await brain.recall({
    user_id: playerId,
    query: "What class is my character?",
  });

  for (const item of currentResult.facts) {
    console.log(item.id);
    console.log(item.fact);
  }

  // Recall what was true on 2026-06-01T00:00:00Z
  const historicalResult = await brain.recall({
    user_id: playerId,
    query: "What class is my character?",
    as_of: "2026-06-01T00:00:00Z",
  });

  for (const item of historicalResult.facts) {
    console.log(item.id);
    console.log(item.fact);
  }
}

checkCharacterMemory();
```

## What Recall Returns

The `recall` method returns an object containing `facts`, `units`, and `user_id`. Each recalled item inside `facts` includes the stored text alongside identifiers such as `id` and `fact`.

In the first call without `as_of`, the query returns the current state where `units` is 1, `user_id` matches the input, and `facts` contains an item whose `id` is `8f9f979e-c4da-43cb-b2b3-ff7c2d7f2576` and whose `fact` field states: "The user switched their character's class to mage."

In the second call where `as_of` is set to `2026-06-01T00:00:00Z`, the service answers with what was true at that earlier point in time. The returned `facts` array contains an item whose `id` is `b86e0fbf-e1ea-4abc-980a-ae96a976e7f4` and whose `fact` text states: "The user's character class is ranger."

By comparing these two responses, you can see that the earlier fact was superseded when the class switch occurred. The memory service preserves both states and resolves which one is relevant based on the specified point in time.

## Using Time-Aware Memory in an Agent

When a player engages with an NPC, the agent runs a recall query for relevant context. If the interaction depends on present circumstances, omitting `as_of` returns the active class: mage. The NPC greets the character with mage dialogue and offers spells.

When running a flashback sequence, resolving retrospective dialogue, or evaluating a quest completed back in June, the dialogue handler supplies `as_of` with that scene's date. The recall call returns the fact that the character was a ranger. The NPC can comment on the player's past archery deeds accurately without confusing them with their current spellcasting role.

Developers can also use this distinction to guard against hallucinated progression. If an NPC acts as an archivist or storyteller, it can query multiple points in time to recount the traveler's entire journey: how they started as a ranger in the spring and evolved into a spellcaster by the autumn. Because the test key returns these demo facts safely from a sandbox, you can build and verify your NPC dialogue logic completely before connecting live player data.

## Try it

Get a free test key without a credit card to inspect sandbox demo facts: https://dev-brain.ai-no-te.io/?ref=blog-game-npc-memory-test-key
