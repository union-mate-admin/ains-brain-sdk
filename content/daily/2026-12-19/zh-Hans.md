---
title: "销售通话记录：带有日期存储并检索客户事实"
description: "使用 AINS Brain 存储带日期的销售笔记，并针对直白提问检索事实且保留原始句子。"
slug: "sales-call-notes-store-recall"
lang: "zh-Hans"
date: "2026-12-19"
topic: "sales-call-notes-store-recall"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-19","differences":[]}
published: {}
---

## 过期的客户事实

一位销售代表正在为即将与重要客户进行的沟通做准备。今年早些时候，在二月份的一次预定复盘中，客户代表发言并表示他们的主要联系人是 IT 负责人 Dana Lee。几个月过去了。随后在九月份，客户在另一次电话交流中分享了人员更新：他们现在的主要联系人是 IT 负责人 Sam Ortiz。

当销售代表在跟进交流前向自动化助手寻求简报时，该助手提取了早期笔记中陈旧的细节。客户的主要联系人已经变更。您的助手却仍在为销售代表准备旧的人选信息。

当系统将通话记录和更新视为无日期的叙述片段时，就会出现这种故障。如果没有直接绑定到离散事实的时间戳，软件就无法判断哪个记录代表当前的现实，哪个记录属于过去。销售代表带着错误的名字步入讨论。

## API 设计理念

AINS Brain 通过为智能体提供记忆 API 来解决这一挑战，该 API 可以存储关于每个终端用户的带日期事实。该服务在东京区域 (asia-northeast1) 开启公测，公开了专为随时间存储和检索事实而设计的不同方法。`retain` 功能处于预览阶段，`recall` 功能同样处于预览阶段。

POST /v1/memories 将一个终端用户的文本存储为事实，每个事实都带有其来源句子以及陈述时间。关于同一事物较新的事实会替换较旧的事实，而较旧的事实会保留在历史记录中。它不存储文件、图像或音频。它不会自行判定某个已存储的事实从未属实。

POST /v1/recall 返回能够回答直白提问的事实，最接近的匹配优先，每个事实都带有其原始句子、陈述时间以及说明其来源的句子。它不会为您编写答案；它只返回事实。除非获得访问授权，否则它不会跨终端用户进行检索。

由于系统跟踪每个观察的时间线，应用程序可以针对今天的事实提出直白问题，或者使用 `as_of` 参数检查过去任何时刻的客户状态。

## TypeScript 实现

您可以使用官方的 `ains-brain` npm 包与 API 进行交互。客户端初始化需要传入 API 密钥和可选配置项。在此示例中，我们存储在二月份记录的笔记，存储在九月份记录的替换笔记，然后执行两次查询：一次针对当前事实，另一次针对截至五月份的历史事实。

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

// Store the initial note from the call in February
const firstNote = await brain.retain({
  user_id: "sales",
  text: "Our main contact is Dana Lee, head of IT.",
  occurred_at: "2026-02-20T15:00:00Z",
});

// Store the replacement note from the call in September
const secondNote = await brain.retain({
  user_id: "sales",
  text: "Our main contact is now Sam Ortiz, head of IT.",
  occurred_at: "2026-09-01T15:00:00Z",
});

// Recall the active contact for the account
const currentRecall = await brain.recall({
  user_id: "sales",
  query: "Who is our main contact?",
});

// Recall the contact as of May
const pastRecall = await brain.recall({
  user_id: "sales",
  query: "Who is our main contact?",
  as_of: "2026-05-01T00:00:00Z",
});

console.log(secondNote);
console.log(currentRecall.facts[0].fact);
console.log(pastRecall.facts[0].fact);
```

## 效果

存储更新后的陈述时，第二个笔记返回一个 `RetainResponse`，其中的 `facts` 列表包含新事实，id 为 `dbab98df-45ff-4e50-9595-018ceeebdbe7`，事实文本为 "Our main contact is now Sam Ortiz, head of IT."。其 `superseded` 数组包含较早的记录，id 为 `840a6d27-4e05-40ee-9cac-c01c6bf96f6d`，事实文本为 "Our main contact is Dana Lee, head of IT."。

检查检索结果时，当前的查询将 Sam Ortiz 作为活跃事实返回。相比之下，将 `as_of` 设置为五月份的日期运行检索查询，则会返回 Dana Lee 作为当时时间点的活跃事实。`facts` 内返回的每个条目都实现了 `RecalledFact` 接口，提供 `fact`、`source_text`、`said_at`、`why`、`effective_from`、`recorded_at`、`status`、`valid_from` 和 `valid_to`。

## 在智能体中使用记忆

若要将此模式纳入您的智能体流程中，请在每次客户通话或交互记录生成后调用 `brain.retain()`。在 `user_id` 下传入对话文本、客户标识符，并在 `occurred_at` 下传入对话发生的确切时间戳。

每当智能体在即将举行的会议前协助销售代表时，不要依赖跨未索引会议日志的非结构化搜索。相反，通过 `brain.recall()` 发送针对性问题，并将 `query` 设置为代表需要了解的内容，例如 "Who is our main contact?"。

API 返回结构化事实，并直接与其原始句子和时间线元数据配对。您的智能体可以从返回的 `facts` 数组中读取 `fact` 和 `source_text`，为代表整理准确的准备笔记。如果代表需要了解某个客户在过去季度的结构情况，指定 `as_of` 参数即可获得在当时属实的状态。

这种方法在团队成员更换角色时保持销售客户信息准确，防止您的智能体使用过期的联系人向代表汇报。

## 立即体验

无需绑定卡即可获取免费测试密钥；正式密钥使用预付费积分。

立即开始体验：https://dev-brain.ai-no-te.io/?ref=blog-sales-call-notes-store-recall
