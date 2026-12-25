---
title: "Exporting Student Memory in an AI Tutor with AINS Brain"
description: "Export complete student history as JSON with AINS Brain, even when your prepaid balance is empty."
slug: "export-ai-tutor-student-memory"
lang: "en"
date: "2026-12-25"
topic: "ai-tutor-export"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"fail","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["facts: field name not in the API spec or SDK: user_1"]}
back_translation: {"checked":false,"required":false,"reason":"source article"}
published: {}
---

## When an AI tutor loses track of student progress

A student logs into an AI tutor app. In February, the student tells the assistant that their current maths topic is fractions. The tutor records this note and starts providing fraction drills. Eight months later, in October, the student returns and announces that their current maths topic is now decimals.

Without a structured way to store dated facts for each student, an agent gets it wrong. The student moved on to decimals. Your tutor still sets fraction exercises. It fails to adjust because chat history either gets truncated or lacks clear chronological boundaries. When a parent, a teacher, or a student requests a full record of all recorded study milestones, the application struggles to assemble a clean summary from fragmented dialogue logs.

Even worse, in many automated setups, administrative utilities fail unexpectedly if an account runs out of prepaid credit. If a student or an administrator requests an archive of stored records while the billing balance is depleted, the platform might lock them out. An application needs a way to store clean facts by date, keep students isolated, and allow full data downloads at any time without billing interruptions.

## Durable student memory and export

AINS Brain is a memory API for AI agents that stores dated facts about each end user of an app. The service is live in public beta in the Tokyo region (asia-northeast1). It enforces isolation at the API level: each account's data is separate from every other account's. Each end user's memory is stored separately from other end users'. Between the end users of one account, the API trusts the user_id your server sends: any key of the account can act for any of its end users.

To manage records over time, the API provides dedicated operations for ingestion, recall, and data extraction. The export feature lets you fetch an entire historical archive in one call. Specifically, GET /v1/users/{user_id}/export returns everything stored for that end user as JSON. It is never refused for an empty balance. Even when an account has exhausted its prepaid credits and cannot retain new memories, your application can still retrieve everything stored for any student.

## Exporting student data with the TypeScript SDK

You can interact with the API using the official `ains-brain` package on npm. Free test keys are available with no card; live keys use prepaid credit.

The following TypeScript example initializes the client, records the student's initial status in February, records the topic transition in October, and then calls `exportUser` to retrieve everything stored for the student:

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function main() {
  const userId = "user_1";

  // Retain the topic studied in February
  const firstRetain = await brain.retain({
    occurred_at: "2026-02-10T16:00:00Z",
    text: "My current maths topic is fractions.",
    user_id: userId,
  });

  // Retain the topic studied in October
  const secondRetain = await brain.retain({
    occurred_at: "2026-10-20T16:00:00Z",
    text: "My current maths topic is now decimals.",
    user_id: userId,
  });

  // Export everything stored for this end user
  const exportedData = await brain.exportUser(userId);

  console.log(firstRetain.user_id);
  console.log(secondRetain.units);
  console.log(secondRetain.superseded);
  console.log(exportedData);
}

main();
```

## The payoff

Right after running this routine, the application receives structured confirmation from each call.

When calling `retain`, the API returns a response containing the fields `already_stored`, `facts`, `superseded`, `units`, and `user_id`. Each entry inside `facts` includes `fact`, `id`, `recorded_at`, `valid_from`, and `valid_to`. When the October statement arrives, the returned `superseded` array contains the identifier of the previous fraction fact, confirming that the student has progressed.

Calling `exportUser` immediately yields the complete JSON payload containing everything stored for that end user. The exported data contains all historical facts recorded across the timeline. Because the export call is never refused for an empty balance, your application can always inspect and retrieve stored student data, even during billing interruptions or administrative reviews.

## Using the export in an agent

In a production AI tutor, you can integrate this export workflow into several standard backend responsibilities:

First, make topic ingestion part of the normal conversational flow. When a student explains what they are studying, pass the statement to `brain.retain` along with the exact date it occurred. The service maintains the chronology and identifies superseded knowledge.

Second, support administrative reporting and student downloads. When an educator wants a full curriculum audit or a student downloads their learning portfolio, trigger `brain.exportUser`. Because the call returns everything stored for that end user as JSON, your server does not need to crawl conversational transcripts or stitch together partial session logs.

Third, ensure continuous operational safety. Because the export endpoint is never refused for an empty balance, user data requests and safety backups will never fail due to depleted prepaid credits. You can reliably extract end user state whenever required.

## Try it

To begin building persistent student memory into your application, explore the documentation and create a key at https://dev-brain.ai-no-te.io/?ref=blog-ai-tutor-export
