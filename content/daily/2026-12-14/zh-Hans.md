---
title: "在 AINS Brain 中删除销售通话记录与用户记忆"
description: "了解如何在 AINS Brain 中删除终端用户的全部事实、历史记录、授权及访问记录，并获取删除凭据。"
slug: "sales-call-notes-delete-user-memory"
lang: "zh-Hans"
date: "2026-12-14"
topic: "sales-call-notes-delete"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-14","differences":[]}
published: {}
---

在销售工作流程中，跨通话保持准确的记录至关重要。设想这样一种场景：销售代表随时间记录客户详情。在 2 月，一条销售记录注明该客户的主要联系人是 IT 负责人 Dana Lee。数月后的 9 月，另一条销售记录写明主要联系人变更为 IT 负责人 Sam Ortiz。

## 陈旧销售记录的问题

当销售代表为即将到来的沟通做准备时，查询过去非结构化文本的助手很容易产生混淆。客户的主要联系人已变更。你的助手却仍在让销售代表对接旧联系人。如果历史文本片段并排存放而缺乏带日期的理解，助手可能会提供 Dana Lee 而非 Sam Ortiz。

更关键的是处理数据生命周期事件。某个客户或终端用户可能要求完全移除其信息，或者在交易完成、账户注销后需要彻底清除整条销售线索记录。如果对话日志片段散落在不同数据表或非结构化归档中，助手可能会继续引用理应不复存在的信息。在分散的系统之间构建自定义清理流程，通常会遗留孤立的历史条目、残留的访问权限或部分用户记录。

## Memory API 方案

AINS Brain 通过为每个终端用户存储带日期事实来解决这个问题。通过 API 的强制规范，每个客户的数据都与其他客户相互隔离。每个终端用户的记忆也与其他终端用户分开存储。

当新信息到达时，系统可根据事件发生的时间自动取代较旧的事实。当需要彻底移除终端用户时，AINS Brain 提供了简洁的方法：`deleteUser`。这一单次调用即可删除该终端用户的每一条事实、历史、授权及访问记录，并返回凭据。此操作免费，且绝不会因余额不足被拒绝。

AINS Brain 目前在东京区域 (asia-northeast1) 进行公测。免费测试密钥无需卡片即可获取，而正式密钥则使用预付费额度。

## TypeScript 实现

以下是如何使用 `ains-brain` npm 软件包存储通话记录、核实当前联系人、删除该终端用户的全部记录并验证结果的方法。

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageSalesNotes() {
  const userId = "sales-lead-42";

  // 存储 2 月份的初始通话记录
  const firstNote = await brain.retain({
    user_id: userId,
    text: "Our main contact is Dana Lee, head of IT.",
    occurred_at: "2026-02-20T15:00:00Z",
  });
  console.log("First note facts:", firstNote.facts);

  // 存储 9 月份的更新通话记录
  const updateNote = await brain.retain({
    user_id: userId,
    text: "Our main contact is now Sam Ortiz, head of IT.",
    occurred_at: "2026-09-01T15:00:00Z",
  });
  console.log("Update note superseded:", updateNote.superseded);

  // 调取当前的实际主要联系人
  const currentContact = await brain.recall({
    user_id: userId,
    query: "Who is our main contact?",
  });
  console.log("Current contact:", currentContact.facts);

  // 删除该终端用户的全部内容
  const receipt = await brain.deleteUser(userId);
  console.log("Deletion confirmed:", receipt.deleted);

  // 确认事实已被清除
  const remainingFacts = await brain.listFacts(userId);
  console.log("Remaining facts count:", remainingFacts.facts.length);
}

manageSalesNotes();
```

## 检查结果

在保留第二条通话记录后，使用查询词 "Who is our main contact?" 调用 `brain.recall`，将返回一个 `RecallResponse`，其中 `facts` 包含作为有效联系人的 Sam Ortiz，取代了 Dana Lee 的旧条目。

当 `brain.deleteUser(userId)` 运行时，它会清除与该终端用户绑定的所有已存储状态，并返回一个包含 `deleted`、`deleted_at`、`note`、`receipt_id` 以及 `user_id` 字段的 `DeleteResponse`。在此响应中，`deleted` 为 true，且 `user_id` 与传入该调用的标识符一致。

在执行删除之后，调用 `brain.listFacts(userId)` 会返回一个 `FactsResponse`，其 `facts` 数组完全为空。先前与该终端用户绑定的每项事实、历史记录、授权和访问条目均已被移除。

## 如何在智能体中使用

在销售助手里集成此工作流程，可在遵循用户生命周期边界的同时确保准备资料的准确性：

1. 在销售沟通期间或之后，将通话记录连同对话发生的时间戳发送到 `brain.retain`。该服务按终端用户隔离事实并追踪时间线顺序。
2. 当为销售代表准备即将到来的会议时，使用 `brain.recall` 仅抓取关于联系人的有效活跃事实。这能避免管理层变动时助手让销售代表对接已过期的联系人。
3. 如果客户注销或要求清除所有存储的记录，请调用 `brain.deleteUser`。将返回的 `receipt_id` 保存在你的应用程序审计日志中，作为删除已执行的凭证。
4. 由于 `deleteUser` 免费且绝不会因余额不足被拒绝，因此账户维护操作可以在任何阶段可靠执行，不会影响你的预付费额度。

通过这些调用集中管理记忆操作，你的助手不仅能避免在销售通话中做出陈旧假设，还能在账户生命周期结束时为完整数据移除提供可预测的清晰路径。

## 立即体验

获取免费测试密钥以管理销售记录与用户记忆，访问：https://dev-brain.ai-no-te.io/?ref=blog-sales-call-notes-delete
