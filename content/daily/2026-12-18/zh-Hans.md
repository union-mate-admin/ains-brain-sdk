---
title: "在 AI 伴侣应用中使用 as_of 检索事实"
description: "了解如何使用 AINS Brain recall 配合 as_of，对比检查 AI 伴侣在过去某个日期所了解的信息与当前的真实情况。"
slug: "ai-companion-recall-as-of"
lang: "zh-Hans"
date: "2026-12-18"
topic: "ai-companion-as-of"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"fail","gate":"pass"},"reasons":["back_translation: meaning did not match the source (score 0.95)"]}
back_translation: {"checked":true,"required":true,"pass":false,"score":0.95,"on":"2026-12-18","differences":["In the first section, the quote in SOURCE says \"I write in my journal every morning before work.\", whereas BACK translates it as \"I wake up early to write in my","In 'Storing and Querying by Date', SOURCE says 'facts true at that time, as known now', whereas BACK states 'facts valid at that time, reflecting what was known"]}
published: {}
---

## 日常习惯的转变

设想一个旨在关怀最终用户的 AI 伴侣或日记应用。在 1 月，用户写下一篇提及日常作息的内容：“我每天上班前早起写日记。”伴侣记下了这个习惯。安排日常提醒时，它知道早晨是写日记的时段。

八个月后，到了 9 月，生活发生了变化。用户记录了一条新内容：“我现在改为晚上睡前写日记了。”

如果应用询问当前的习惯，它需要的是当前的作息安排。用户已将写日记改到了晚上。如果应用未能追踪这一改变何时生效，它仍会在每天早晨提醒他们。但如果用户对 5 月撰写的一篇旧反思提出回顾性疑问呢？系统需要将当时的真实情况与现在的真实情况对照起来了解。

## 智能体为何会出错

典型的智能体架构往往难以应对随时间发生的变化。当新习惯出现时，简陋的系统要么同时保留两条有效记录，要么直接彻底覆盖旧记录。

如果两项记录在没有日期的情况下并存生效，智能体会产生混淆。它同时看到早晨写日记和晚上写日记，即使习惯已经改变，仍会在一天的早些时候提醒用户。反之，如果过去的信息被覆盖，系统就会丧失重构用户年初生活方式的能力。在回顾 5 月的反思时，它无法确定写日记曾经是在何时进行的。

## 按日期存储与查询

AINS Brain 是一个面向 AI 智能体的记忆 API，用于存储关于每个最终用户带日期标记的事实。该服务正在东京区域（asia-northeast1）处于公开测试阶段。它为正式密钥提供预付费额度，并提供无需绑定信用卡的免费测试密钥。

两项核心功能解决了这种转变：
- retain 在接收纯文字的同时接收一个 occurred_at 时间戳。
- recall 接收一个 as_of 时间戳，用于按过去某个日期当时的状态检查记忆。

recall 与 as_of 均处于预览阶段。当你发起 recall 请求时，POST /v1/recall 会返回回答纯文字提问的事实，按匹配度从高到低排序，每条均附带其源句子、表述时间以及说明其来源的语句。该调用不会代为你编写答案；它只返回事实。除非获得最终用户授权，否则它不会跨用户进行检索。尚未针对线上实时记忆服务进行端到端测试：此行为已针对替身完成测试。

当你设置 as_of 时，recall 会根据当时有效的事实进行应答，反映截至目前已知的情况：例如搬家前的旧地址与搬家后的新地址。被判定为从未属实的事实绝不会出现。请注意，使用测试密钥时，occurred_at 不生效，因此 as_of 仅根据演示人员的日期进行应答。

## TypeScript 实现

从 npm 安装软件包 ains-brain。以下代码保留两条记录，先在不加日期过滤的情况下发起提问以查看当前的真实情况，然后将 as_of 设置为 5 月发起提问。

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function run() {
  const user_id = "tutor";

  // Record the morning routine in January
  const first = await brain.retain({
    user_id,
    text: "I write in my journal every morning before work.",
    occurred_at: "2026-01-12T07:30:00Z",
  });

  // Record the evening shift in September
  const second = await brain.retain({
    user_id,
    text: "I now write in my journal in the evening, before bed.",
    occurred_at: "2026-09-08T21:00:00Z",
  });

  // Recall what is true now
  const now = await brain.recall({
    user_id,
    query: "When do I write in my journal?",
  });

  // Recall what was true back in May
  const earlier = await brain.recall({
    user_id,
    query: "When do I write in my journal?",
    as_of: "2026-05-01T00:00:00Z",
  });

  return { first, second, now, earlier };
}

run();
```

## 收益

不带 as_of 的调用返回一个 RecallResult，其中包含 source_text 匹配 "I now write in my journal in the evening, before bed." 且 said_at 设为 9 月的事实。相比之下，将 as_of 设为 5 月的调用返回的事实中，source_text 匹配 "I write in my journal every morning before work." 且 said_at 设为 1 月。facts 内的每个条目包含 id、fact、source_text、said_at、recorded_at、valid_from、valid_to、effective_from、status 以及 why，RecallResult 上还附带 units 与 user_id。

## 如何在智能体中使用它

当你的伴侣应用处理日常提醒时，运行不带 as_of 时间戳的 recall。这可确保你的应用仅检查当前有效的习惯。

当你的伴侣应用引导用户进行定期回顾、复盘或解答有关过去日记条目的疑问时，请为 as_of 提供过去的日期。伴侣应用便可参考当天实际存在的习惯，而不会被后来的变动所干扰。

## 立即体验

在 https://dev-brain.ai-no-te.io/?ref=blog-ai-companion-as-of 获取免费测试密钥立即开始。
