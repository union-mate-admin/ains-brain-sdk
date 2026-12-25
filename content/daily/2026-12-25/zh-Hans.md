---
title: "在 AI 导师中使用 AINS Brain 导出学生记忆"
description: "即使预付费余额为空，也能使用 AINS Brain 将完整的学生历史记录导出为 JSON。"
slug: "export-ai-tutor-student-memory"
lang: "zh-Hans"
date: "2026-12-25"
topic: "ai-tutor-export"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"fail","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["facts: field name not in the API spec or SDK: user_1"]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-25","differences":[]}
published: {}
---

## 当 AI 导师丢失学生学习进度时

一名学生登录了一个 AI 导师应用。在 2 月，学生告诉助手他们当前的数学课题是分数。导师记录下这一条内容，并开始提供分数练习。八个月后，到了 10 月，学生返回并说明他们当前的数学课题现在变成了小数。

如果没有一种结构化的方式来为每位学生存储带日期的事实，代理就会出现差错。学生已经进入小数阶段。你的导师却依然在布置分数练习。它无法做出调整，因为聊天历史要么被截断，要么缺乏明确的时间顺序边界。当家长、教师或学生要求提供所有已记录学习里程碑的完整记录时，应用程序很难从零碎的对话日志中整理出一份清晰的摘要。

更糟糕的是，在许多自动化配置中，一旦账户用尽预付费额度，管理实用程序就会发生意外故障。如果学生或管理员在计费余额耗尽时请求导出存储记录的归档，平台可能会将他们拒之门外。应用程序需要一种按日期存储清晰事实、保持学生彼此隔离并在任何时候均允许完整数据下载且不受计费中断影响的途径。

## 持久的学生记忆与导出

AINS Brain 是一个面向 AI 代理的记忆 API，用于存储关于应用中每个终端用户的带日期事实。该服务已在东京区域（asia-northeast1）公开公测。它在 API 层面执行隔离：每个账户的数据均与所有其他账户的数据相互分离。每个终端用户的记忆与其它终端用户的记忆也是分开存储的。在同一个账户的各终端用户之间，API 信任你的服务器发送的 user_id：该账户的任何密钥都可以代表其任何终端用户执行操作。

为了管理随时间变化的记录，API 提供了用于摄取、回溯和数据提取的专用操作。导出功能允许你在一次调用中获取整个历史归档。具体而言，GET /v1/users/{user_id}/export 会将为该终端用户存储的所有内容以 JSON 形式返回。它绝不会因余额为空而被拒绝。即使某个账户已耗尽其预付费额度且无法保留新记忆，你的应用程序依然可以检索为任何学生存储的全部内容。

## 使用 TypeScript SDK 导出学生数据

你可以使用 npm 上的官方 `ains-brain` 软件包与 API 进行交互。无需绑定卡片即可获取免费测试密钥；正式密钥使用预付费额度。

以下 TypeScript 示例初始化了客户端，记录了学生在 2 月的初始状态，记录了 10 月的课题过渡，然后调用 `exportUser` 来检索为该学生存储的所有内容：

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

## 收益

运行此程序后，应用程序会立即从每次调用中收到结构化的确认。

在调用 `retain` 时，API 会返回包含 `already_stored`、`facts`、`superseded`、`units` 和 `user_id` 字段的响应。`facts` 内的每个条目包含 `fact`、`id`、`recorded_at`、`valid_from` 和 `valid_to`。当 10 月的语句传入时，返回的 `superseded` 数组包含先前分数事实的标识符，从而确认学生已经取得了进展。

调用 `exportUser` 会立即生成包含该终端用户存储的全部内容的完整 JSON 负载。导出的数据包含沿时间线记录的所有历史事实。由于导出调用绝不会因余额为空而被拒绝，你的应用程序始终可以检查并检索存储的学生数据，即使在计费中断或管理审查期间也是如此。

## 在代理中使用导出

在生产级 AI 导师中，你可以将此导出工作流整合到多项常规后端职责中：

首先，将课题摄取作为常规对话流程的一部分。当学生解释他们正在学习什么时，将该陈述及其发生的准确日期传递给 `brain.retain`。该服务会维护时间顺序并识别被取代的知识。

其次，支持管理报表和学生下载。当教育工作者需要完整的课程审核或学生下载其学习档案时，触发 `brain.exportUser`。由于该调用将为该终端用户存储的所有内容以 JSON 形式返回，因此你的服务器不需要爬取对话记录或拼接部分会话日志。

第三，确保连续的运行安全。由于导出端点绝不会因余额为空而被拒绝，用户数据请求和安全备份绝不会由于预付费额度耗尽而失败。你可以在任何需要的时候可靠地提取终端用户状态。

## 尝试一下

要开始在你的应用程序中构建持久的学生记忆，请查阅文档并在 https://dev-brain.ai-no-te.io/?ref=blog-ai-tutor-export 创建密钥
