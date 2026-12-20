---
title: "使用 as_of 与测试密钥查询过去的游戏 NPC 记忆"
description: "了解如何使用 AINS Brain 测试密钥以及 as_of 召回参数来检查游戏 NPC 过去的角色状态。"
slug: "game-npc-memory-as-of-test-key"
lang: "zh-Hans"
date: "2026-12-20"
topic: "game-npc-memory-test-key"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-20","differences":[]}
published: {}
---

## 当 NPC 对话失去同步时

一名玩家在 3 月创建了一个游侠角色。数月过去，任务相继结束，八个月后的 10 月，玩家转职为法师。当玩家来到城镇酒馆时，一位 NPC 酒馆老板向他们打招呼。玩家已经转职。你的 NPC 却依然在对一名游侠说话。

如果没有明确的时间记录，智能体往往会执着于最初记录的任何状态，或者混淆相互冲突的历史陈述。如果 NPC 需要了解角色在故事前几章中是谁，或者仅仅是想搞清楚发生了什么变化，静态记录就显得无能为力了。智能体需要召回特定时间点上的事实，而不会将过去的角色与当前的角色混淆。

当对话逻辑完全依赖于没有时间边界的原始文本块时，在漫长的任务线中就会出现细微的差错。由于旧陈述缺乏明确的结束日期而一直残留，提供装备的 NPC 可能会推荐弓箭而不是法杖。相反，如果开发者完全覆盖了档案，NPC 就会彻底遗忘这位英雄曾经在过去的森林战役中施展过箭术技能。既要保留历史事实，又要准确展现当前现状，就需要一个将事实视为随时间演变之记录的系统。

## Memory API 方案

AINS Brain 作为一个记忆服务运行，存储有关每个最终用户的带有日期的事实。它于 2026-12-07 在东京区域 (asia-northeast1) 开启公开测试。正式密钥使用预付费额度，但提供无需信用卡的免费测试密钥。

测试密钥绝不接触真实数据，也绝不产生费用。相反，它读取预设的演示人物，并写入自身小巧的临时区域。当前处于预览状态的 `as_of` 功能允许你查询在过去的某个日期哪些是真实的。正式密钥会应用自定义的发生时间，而测试密钥则使用演示人物的预定义日期来响应 `as_of` 查询。这使你能够在消耗正式额度之前，检查历史召回是如何工作的。

每一次响应都会返回一个 AINS-Environment 标头，标明该响应来自正式存储还是沙盒存储。这种隔离确保了开发过程中的实验操作绝不会覆盖或损坏真实的玩家记录。测试沙盒充当了早期开发的替代方案，让你能够针对预先配置的玩家历史测试对话流程，而无需配置数据库或输入支付信息。

## 检查角色职业历史

下面的 TypeScript 示例使用测试密钥初始化 SDK，并执行两次召回请求：一次查询当前事实，另一次使用 `as_of` 检查截至 2026 年 6 月的角色状态。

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

## 召回返回的内容

`recall` 方法返回一个包含 `facts`、`units` 和 `user_id` 的对象。`facts` 内部召回的每一项都包含已存储的文本以及诸如 `id` 和 `fact` 之类的标识符。

在没有 `as_of` 的第一次调用中，查询返回当前状态，其中 `units` 为 1，`user_id` 与输入匹配，且 `facts` 包含一个项，其 `id` 为 `8f9f979e-c4da-43cb-b2b3-ff7c2d7f2576`，其 `fact` 字段说明："The user switched their character's class to mage."

在将 `as_of` 设置为 `2026-06-01T00:00:00Z` 的第二次调用中，服务响应了在更早时间点上真实存在的内容。返回的 `facts` 数组包含一个项，其 `id` 为 `b86e0fbf-e1ea-4abc-980a-ae96a976e7f4`，其 `fact` 文本说明："The user's character class is ranger."

通过比对这两个响应，你可以看到当转职发生时，较早的事实已被取代。记忆服务同时保留了这两种状态，并根据指定的时间点解析哪一个状态是相关的。

## 在智能体中使用感知时间的记忆

当玩家与 NPC 互动时，智能体会针对相关上下文运行召回查询。如果互动取决于现状，省略 `as_of` 就会返回当前活跃的职业：法师。NPC 会用法师对话向角色致意，并提供法术。

当运行倒叙桥段、处理回顾性对话或评估早在 6 月份完成的任务时，对话处理器会提供包含该场景日期的 `as_of`。召回调用返回该角色曾是一名游侠的事实。NPC 能够准确谈论玩家过去的箭术事迹，而不会将其与当前的施法者身份混淆。

开发者还可以利用这种区分来防止产生虚构的游戏进度。如果 NPC 充当档案管理员或讲故事的角色，它可以查询多个时间点来叙述旅行者的完整旅程：他们在春天如何以游侠身份启程，又在秋天如何演变为施法者。由于测试密钥安全地从沙盒中返回这些演示事实，你可以在接入真实玩家数据之前，彻底构建并验证你的 NPC 对话逻辑。

## 立即尝试

无需信用卡即可获取免费测试密钥以检查沙盒演示事实：https://dev-brain.ai-no-te.io/?ref=blog-game-npc-memory-test-key
