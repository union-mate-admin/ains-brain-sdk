---
title: "使用 iterFacts 分页遍历终端用户的事实"
description: "了解如何使用 AINS Brain 中的 iterFacts 分页遍历终端用户的当前事实，并读取某个时间点的数据，确保不遗漏也不重复。"
slug: "page-through-end-user-facts-with-iterfacts"
lang: "zh-Hans"
date: "2026-12-17"
topic: "support-agent-list"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":0.98,"on":"2026-12-17","differences":[]}
published: {}
---

一位客户联系了您的客户支持台。2 月，他们提供了初始配送说明：“请将我的订单寄送到利兹市榆树街 12 号（12 Elm Street, Leeds）。”七个月后，即 9 月，他们发来了更新：“我搬家了。今后请将我的订单寄送到布里斯托尔海港路 4 号（4 Harbour Road, Bristol）。”

如果缺乏明确的客户更新跟踪体系，支持代理就会遇到麻烦。客户已经搬家，而您的支持代理仍然发货到旧地址。

## 客户支持中的记忆问题

当客户信息在多次支持交互中发生变化时，代理需要全面了解当前的真实情况。在自动化工作流审计账户时，客户支持对话并不会暂停。支持工作流会定期批量处理客户档案、验证客户偏好，或扫描有效记录以准备发货。

如果代理在循环遍历用户事实的同时有新记录或更新到达，标准基于偏移量的分页可能会在读取操作进行时发生错位。在各页之间插入或替换记录会导致条目被遗漏或重复出现。在客户支持中，遗漏记录意味着将包裹投递到过时的街道，而重复记录则会在自动化检查期间浪费处理周期。

代理在审查存储的记录时需要两项关键保障。首先，它需要一种有序的方式来遍历每条已知陈述，而无需手动管理分页令牌。其次，它需要检查在特定时刻冻结的世界状态，以确保实时写入不会在遍历过程中改变事实序列。

## 读取某一时刻的事实

AINS Brain 作为代理的记忆服务运行，为每个终端用户存储带有日期的事实。该服务在东京区域（asia-northeast1）公开公测。免费测试密钥无需信用卡即可获取，而正式密钥使用预付费额度。当文本发送到 retain 方法时，它会连同源句子和时间戳一起存储事实。关于同一细节的新事实会替换旧事实，并在历史记录中保留旧条目。retain 功能目前处于预览阶段。

为了安全地查看所有存储的陈述，SDK 提供了 `listFacts` 和异步生成器 `iterFacts`。处于预览阶段的 `as_of` 功能允许您查询过去某个日期真实存在的内容，或者将迭代固定在特定时间点。设置 `as_of` 时，`listFacts` 和 `iterFacts` 会返回在该特定时刻根据当前已知信息判定为真实的事实。在传递 `as_of` 值的配合下使用 `iterFacts` 进行分页，可确保从头到尾遍历一个稳定的快照。

测试密钥不会应用 `occurred_at`，因此在使用测试密钥时，`as_of` 仅依据演示人员的日期进行响应。在正式密钥上，传递给 `occurred_at` 的时间戳决定了事实在时间轴上的有效性。

## TypeScript 实现

以下是存储客户陈述、使用 `listFacts` 检查单页以及使用 `iterFacts` 流式传输每个有效事实的方法。

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function syncCustomerFacts(userId: string) {
  // 存储初始配送地址
  await brain.retain({
    user_id: userId,
    text: "Please ship my orders to 12 Elm Street, Leeds.",
    occurred_at: "2026-02-03T10:00:00Z",
  });

  // 存储更新后的配送地址
  await brain.retain({
    user_id: userId,
    text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on.",
    occurred_at: "2026-09-14T10:00:00Z",
  });

  // 使用 listFacts 检查初始页面
  const page = await brain.listFacts(userId, {
    limit: 10,
  });

  // 流式传输截至固定时间点的当前事实
  const snapshotTime = "2026-12-10T06:19:58Z";
  const activeFacts = [];

  for await (const record of brain.iterFacts(userId, { as_of: snapshotTime, limit: 10 })) {
    activeFacts.push({
      id: record.id,
      fact: record.fact,
      recorded_at: record.recorded_at,
      valid_from: record.valid_from,
      valid_to: record.valid_to,
    });
  }

  return {
    firstPageCount: page.facts.length,
    firstPageCursor: page.next_cursor,
    firstPageAsOf: page.as_of,
    firstPageUserId: page.user_id,
    items: activeFacts,
  };
}
```

## 返回结果

调用 `listFacts` 会解析为一个包含 `as_of`、`facts`、`next_cursor` 和 `user_id` 的 `FactsPage` 对象。`facts` 数组内的每个条目都是一个包含 `id`、`fact`、`recorded_at`、`valid_from` 和 `valid_to` 的 `Fact`。

当使用 `iterFacts` 进行迭代时，生成器会跨页面边界逐一产出每个 `Fact` 记录。在客户搬家的场景中，遍历截至 12 月的记录会产生单个有效事实，其 id 为 `c4433632-4f23-451d-b212-c98d7b38062b`，说明用户已经搬家，并要求从今以后将订单寄送到布里斯托尔海港路 4 号。较早的利兹地址（id 为 `a48f9863-1fea-4eb3-ac72-c96a27f3ac83`）已被替代，因此其 `valid_to` 时间戳在布里斯托尔地址生效时结束。因为 `iterFacts` 仅产出截至选定时间有效的内容，所以废弃的利兹记录不会出现在有效快照中。

## 如何在代理中使用它

在客户支持会话期间，您的代理需要在预约包裹寄送或运行账户维护之前确认配送详情。代理无需检查非结构化聊天记录，也不用在并发对话轮次中承担状态不一致的风险，只需为该客户调用 `iterFacts`。

设置 `as_of` 可以确保代理查看到不可变的快照，即使有传入的后台更新在对话中途写入新备注也是如此。代理通过生成器进行迭代，收集所有当前约束，无需记录游标字符串或手动处理分页循环。

如果代理需要历史背景信息，例如验证 5 月份某个订单派送到了何处，将该过去的日期传递给 `as_of` 便会返回利兹地址。代理避免了将货物派送到错误地点，不遗漏任何记录，并且无需编写自定义对账代码。

## 立即体验

立即在 https://dev-brain.ai-no-te.io/?ref=blog-support-agent-list 开始为客户支持交互建立事实索引
