---
title: "使用 iterFacts 一致地分页销售拜访记录"
description: "了解如何使用 AINS Brain 中的 iterFacts 和 listFacts 对终端用户的当前销售事实进行分页，避免遗漏或重复记录。"
slug: "sales-call-notes-list"
lang: "zh-Hans"
date: "2026-12-27"
topic: "sales-call-notes-list"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-27","differences":[]}
published: {}
---

## 过期的联系人记录

销售代表打开客户档案准备即将到来的沟通。2 月记录的笔记表明主要联系人是 IT 主管 Dana Lee。数月后的 9 月进行了另一次销售拜访。那次会议记录的笔记表明主要联系人现已变更为 IT 主管 Sam Ortiz。

当软件跨多次请求获取记录而缺乏确切时间点时，数据会在读取过程中发生偏移。客户的主要联系人已变更。您的助手可能仍在让销售代表对接旧联系人，或者在跨页遍历时新笔记写入导致读取到重复条目。如果一个客户档案包含跨多次客户会议收集的大量笔记，简单遍历标准页面的工具有可能因遍历期间索引偏移而遗漏新事实，或读取到片刻前已被替换的陈旧条目。为了准确地向销售代表提供简报，您的应用程序需要按照指定瞬间的状态遍历已知事实。

## 固定时间点的读取

AINS Brain 处于公开测试阶段，在东京区域（asia-northeast1）为终端用户事实提供记忆存储。通过 retain 存储文本处于预览阶段。当文本通过 `retain` 传入时，该服务会存储独立事实，每个事实都与其来源句子以及陈述时间绑定。关于同一事物的新事实会替换旧事实，旧事实仍保留在历史中。Retain 不存储文件、图像或音频，也不会自行判定某个已存储事实从未真实存在过。

读取过去某一日期真实存在的内容也处于预览阶段。为事实列表提供 `as_of` 参数会返回按当前已知在该时间点属实的事实：搬家前的旧地址，搬家后的新地址。被发现从未真实存在的事实绝不会出现。在测试密钥上，`occurred_at` 不生效，因此 `as_of` 仅依据演示人员的日期做出响应。

在读取某一客户的所有事实时，使用 `iterFacts` 可以借助异步生成器处理分页，同时将查询固定在一致的视图中。由于读取引用的是该单一时刻，遍历期间添加的记录不会改变结果列表。这避免了跨页边界遗漏或重复事实。当您需要直接访问游标元数据或固定批次时，`listFacts` 会返回带有游标令牌的单个页面。

## 使用 TypeScript SDK 进行事实分页

以下代码存储销售拜访更新，使用 `iterFacts` 截至特定日期对事实进行分页，并使用 `listFacts` 直接检查游标。

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function syncSalesNotes() {
  const userId = "account-usr-401";

  // Store the initial note from February
  const initialRetain = await brain.retain({
    user_id: userId,
    text: "Our main contact is Dana Lee, head of IT.",
    occurred_at: "2026-02-20T15:00:00Z",
  });

  // Store the update from September
  const updatedRetain = await brain.retain({
    user_id: userId,
    text: "Our main contact is now Sam Ortiz, head of IT.",
    occurred_at: "2026-09-01T15:00:00Z",
  });

  // Stream facts as they stood in May using iterFacts
  const historicalFacts: string[] = [];
  for await (const fact of brain.iterFacts(userId, {
    as_of: "2026-05-01T00:00:00Z",
    limit: 10,
  })) {
    historicalFacts.push(fact.fact);
  }

  // Fetch the current page directly with listFacts
  const page = await brain.listFacts(userId, {
    limit: 1,
  });

  return {
    storedFacts: initialRetain,
    supersededFacts: updatedRetain,
    historicalFacts,
    firstCurrentFact: page.facts[0]?.fact,
    nextCursor: page.next_cursor,
  };
}
```

## 返回的数据

调用 `listFacts` 返回包含 `as_of`、`facts`、`next_cursor` 和 `user_id` 的 `FactsResponse`。`facts` 内的每个元素包含 `fact`、`id`、`recorded_at`、`valid_from` 和 `valid_to`。

在我们的运行中，`listFacts` 返回的 `next_cursor` 为 null，`user_id` 为 "account-usr-401"，数组包含一个单独的当前事实条目，其 `id` 等于 "dbab98df-45ff-4e50-9595-018ceeebdbe7"，`fact` 等于 "Our main contact is now Sam Ortiz, head of IT."，`recorded_at` 等于 "2026-12-10T06:21:11Z"。当将 `as_of` 设置为 "2026-05-01T00:00:00Z" 遍历事实时，`iterFacts` 生成历史记录，其 `id` 等于 "840a6d27-4e05-40ee-9cac-c01c6bf96f6d"，`fact` 等于 "Our main contact is Dana Lee, head of IT."

## 在代理工作流中

在发起外呼或客户简报之前，应用程序使用 `iterFacts` 查询事实以加载有关客户档案的所有已知上下文。顺序分页可确保工作流获取每个细节，而不受并发更新的影响。如果在读取过程中存储了新笔记，异步生成器会保持其快照位置，而不会跨页面重复事实。

如果工作流需要检查早期季度的协议或联系人，提供 `as_of` 参数可返回当时的准确状态，而不是过去和现在笔记的意外混合。您的销售助手可以重构过去会议期间存在的确切客户结构，然后将其与当前事实列表进行比对，为代表标出变化。

## 立即体验

无需绑定信用卡即可获得免费测试密钥；正式密钥使用预付费额度。设置您的客户端并针对您的客户记录运行 `iterFacts`：

https://dev-brain.ai-no-te.io/?ref=blog-sales-call-notes-list
