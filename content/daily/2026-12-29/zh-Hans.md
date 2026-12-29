---
title: "使用事实历史修正游戏 NPC 记忆"
description: "了解如何使用 AINS Brain API 将过时的游戏角色事实标记为更新修正，同时保留完整的事实历史。"
slug: "game-npc-memory-update"
lang: "zh-Hans"
date: "2026-12-29"
topic: "game-npc-memory-update"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-29","differences":[]}
published: {}
---

在开放世界角色扮演冒险中，游戏内的同伴应当能够察觉玩家角色随时间的成长。设想一位冒险者在 3 月以游侠身份开启旅程。他们探索边境、追踪荒野巨兽，并凭借精湛箭术建立声誉。7 个月过去了，到了 10 月，玩家将角色职业切换为法师。当玩家造访当地酒馆与盟友任务委托人交谈时，出现了一场令人尴尬的脱节：同伴仍将其作为游侠问候，递上弓弦并提供荒野追踪建议，而没有留意其身着的奥术长袍。

## 为何智能体会在职业进阶上出现偏差

当状态随时间变化时，对话智能体常常难以应对。当智能体获取了跨多个游戏会话的对话记录集合时，它可能会将过去的陈述当作当下的事实。玩家早先确实陈述过他们是游侠，随后也陈述过已转为法师。如果智能体不理解较早的事实在当时属实但现在已不再成立，它就会混淆时间线。缺少显式的状态管理，你的 NPC 依然会对着游侠说话。

完全抹去过去的事实也并非解决之道。如果直接删除较早的记录，智能体便失去了对玩家个人旅程的追踪。一个层次丰富的 NPC 应当知道你曾经是游侠，同时确认你如今施展法术。要构建真实的 [Game NPC memory](https://dev-brain.ai-no-te.io/docs/use-cases/game-npc-memory)，你需要懂得事实如何演变、追踪何曾为真、改变了什么以及为何改变的记忆存储。

## API 核心思路：更新修正与事实历史

AINS Brain 是一款面向 AI 智能体的记忆 API，用于存储应用程序各终端用户带有日期的事实。目前正在东京区域（asia-northeast1）公开公测，它提供了专用端点，可在不破坏历史记录的前提下利落地处理状态转换。

AINS Brain 没有将每次修改都视作纯文本覆盖，而是提供了处于预览阶段的修正特性。当现有事实到达有效期限时，你可以发送带有 `kind: "update"` 的修正。更新修正表明某项事实曾经属实但当下已不再成立，并将其保留在事实历史之内。它不会编辑事实的文本；通过 retain 存储新值即可。相比之下，`never_true` 类型则保留给从一开始就从未正确过的事实，将其对包括过去在内的所有视图隐藏。`never_true` 选项供终端用户自行修正使用，且仅限该记忆的所有者发送。

要检查某条信息随时间发生的变化，你可以调用同样处于预览阶段的单事实历史特性。该端点按由旧至新的顺序列出单个事实的每次变更：recorded、superseded（附带替代它的事实）、update、never_true、closed，并附带注释。它不会展示其他终端用户的历史记录。需要说明的是，在 4 次线上测试运行中，有 40 次修正里的 1 次在我们发布新版本期间发生丢失。

## 在 TypeScript 中更新角色状态

以下 TypeScript 代码演示了如何 retain 初始事实、recall 活跃状态、在职业变更时应用更新修正、retain 新职业，并使用 history 检查完整的审计轨迹。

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

`correct` 调用返回包含 `at`、`fact`、`fact_id`、`kind`、`note` 和 `user_id` 的字段，以确认该更新已被注册；而 `history` 返回 `changes`、`fact` 和 `user_id`，使你的应用程序能够访问为该事实记录的每次变更。

## 如何在你的 NPC 智能体中使用此功能

当你的 NPC 进入对话时，使用当前对话上下文调用 `recall`。因为较早的游侠事实已被更新而非静默保留为活跃真相，`recall` 会优先选择当前的法师身份。

每当智能体想要回忆往昔冒险时，它都可以检查该事实的历史记录。NPC 可以确认过去的成就，而不会将其误认为是当前的能力。例如，对话系统可以检查更新是否发生、查看先前的角色，并将这种演进自然地融入对话之中。这使你构建出的角色能深度根植于你的世界历史，同时不会将玩家过去的里程碑与当前现实相混淆。

同时兼顾当前真相与过往事件赋予了游戏同伴连贯性。花费数小时探索特定路线的玩家会很欣喜地发现，NPC 尊重这段历程，而不是遗忘它或困在过去中。

## 体验一下

无需信用卡即可获取免费测试密钥，而线上密钥采用预付费额度。访问 https://dev-brain.ai-no-te.io/?ref=blog-game-npc-memory-update 探索公测服务并开始在你的游戏中构建记忆
