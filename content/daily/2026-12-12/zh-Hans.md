---
title: "在 AINS Brain 中使用测试密钥检索过往的学生进度"
description: "了解测试密钥如何连接带有预置演示人物的沙盒，以及在启用正式密钥之前如何检索过去某个时间点的事实。"
slug: "recalling-student-progress-test-keys-as-of"
lang: "zh-Hans"
date: "2026-12-12"
topic: "ai-tutor-test-key"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":0.95,"on":"2026-12-12","differences":["Comments in the TypeScript code block were translated into Chinese in BACK instead of remaining in English."]}
published: {}
---

## 课题变动带来的启发

设想一个自动化导师跟踪学生完成数学教学大纲的过程。在年初的 2026-02-10T16:00:00Z，学生提到：“我当前的数学课题是分数。”数月过去，在 2026-10-20T16:00:00Z，学生提到：“我现在的数学课题是小数。”随后，导师需要评估一项定在 2026-04-01T00:00:00Z 的复习作业。

如果没有对时间的清晰认知，就会出现常见的故障：学生已经学习小数，但导师仍在布置分数练习；或者导师误以为该学生即使在春季学期也一直在学习小数。在四月份课程的背景下询问“我正在学习哪个数学课题？”时，如果回答当前的课题，就会破坏教案的连续性。

## 智能体为何会判断错误

典型的智能体架构依赖于静态存储或直接覆盖早期记录的基础更新。当智能体记录新状态时，早期的细节就会消失。当询问更早的时段时，智能体缺乏时间感知，只会返回处于存储顶部的内容。

即使将历史条目作为原始记录保存，针对记录的搜索往往也会检索到较新的表述，而不是在指定时间有效的状态。智能体无法将 2026-04-01T00:00:00Z 成立的内容与 2026-10-20T16:00:00Z 变为真实的内容隔离开来。

## API 思路

AINS Brain 是面向智能体的记忆 API：它存储关于应用各个终端用户且带有日期标记的事实。该服务已在公开公测阶段上线（东京区域，asia-northeast1）。

为了在投入资金前进行测试，无需信用卡即可获取免费测试密钥。正式密钥使用预付费额度。测试密钥绝不触碰真实数据且绝不会产生费用：它们读取预置的演示人物并写入各自微小的暂存空间。每次返回都会在 AINS-Environment 标头中标注 live 或 sandbox。沙盒是一个替代品：规模小、按密钥分配，并非真实记忆的品质。

该服务提供了处于预览状态的 `as_of` 特性。在 `recall` 上设置 `as_of` 会根据目前已知的信息，返回在该时间成立的事实。使用测试密钥时，`occurred_at` 不生效，因此 `as_of` 仅根据演示人物的日期进行响应。这使开发者能够在接入真实用户之前，验证其智能体如何处理时间线查询。

## TypeScript 代码示例

npm 上的 `ains-brain` 软件包提供了客户端。以下代码演示了将 `recall` 与 `as_of` 结合使用：

```ts
import { AinsBrain } from "ains-brain";

// 初始化客户端
const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function run() {
  // 检索过去某个日期成立的事实
  const recallResponse = await brain.recall({
    user_id: "tutor",
    query: "Which maths topic am I on?",
    as_of: "2026-04-01T00:00:00Z",
  });

  for (const recalledFact of recallResponse.facts) {
    // 打印每个检索出的事实
    console.log(recalledFact.fact);
  }
}

run();
```

## 如何在智能体中使用它

将其集成到智能体工作流中只需四个简单的步骤：

1. 接收涉及特定日期的传入用户疑问或复习任务，例如评估 2026-04-01T00:00:00Z 时的进度。
2. 调用 `brain.recall`，传入 `user_id`、`query` 以及 `as_of` 中的目标日期。
3. 从 `RecallResponse` 读取返回的 `facts` 数组。每个 `RecalledFact` 条目都包含 `fact`、`valid_from` 和 `valid_to` 等字段，代表在所请求的时间成立的内容。
4. 将检索到的事实提供给智能体的逻辑，以选择正确的学习材料。

在开发期间，使用测试密钥会将调用路由到演示人物，而不会产生费用或更改真实学生的历史记录。一旦验证了召回行为，将测试密钥替换为正式密钥便可将完全相同的逻辑应用到实际学生账户。

## 立即体验

无需信用卡即可获取免费测试密钥。请在 https://dev-brain.ai-no-te.io/?ref=blog-ai-tutor-test-key 的沙盒中开始测试记忆查询
