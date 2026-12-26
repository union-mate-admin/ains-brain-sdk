---
title: "在 AI 伴侣应用中安全处理重试"
description: "了解如何结合 AINS Brain 使用幂等键安全地重试记忆写入，避免重复计费或存储重复数据。"
slug: "handling-retries-safely-companion-app"
lang: "zh-Hans"
date: "2026-12-26"
topic: "ai-companion-retries"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"fail","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["code: retain() takes an object (RetainRequest)"]}
back_translation: {"checked":true,"required":true,"pass":true,"score":0.98,"on":"2026-12-26","differences":[]}
published: {}
---

## 突发断连

一月，一位终端用户在个人日记应用中记录了一段简单的日常习惯：“我每天早上上班前都会写日记。”八个月后，到了九月，该用户调整了日常生活节奏并记录了一次更新：“我现在改为晚上睡前写日记了。”

就在用户提交该晚间习惯的瞬间，一次瞬时网络错误中断了客户端连接。应用发送了更新，但响应数据包丢失了。

## 为什么网络故障会导致额外扣费

当请求到达服务器后网络连接断开时，客户端无法得知具体发生了什么。写入是在套接字关闭前成功了，还是数据包在传入途中丢失了？

如果客户端在没有标识符的情况下重新发送记忆写入，标准后端会将其视为一条全新的条目。如果第一次写入确实已经到达，第二次请求就会引发重复处理。更糟糕的是，在每次写入都消耗预付费额度的计量系统中，用户或开发者会为单单一句话支付两次费用。在日记助手中，你需要在不稳定的移动网络连接下实现可靠交付，同时避免重复计费或损坏用户的事实记录。

## 使用幂等键实现安全重试

AINS Brain 正在东京区域 (asia-northeast1) 进行公测。它为终端用户应用提供记忆存储。其处于预览阶段的 retain 功能可从原始文本中存储带日期标记的事实。POST /v1/memories 将单个终端用户的文本存储为事实，每项事实都附带其来源句子及陈述时间。针对同一事项的较新事实会替代较旧的事实，而较旧的事实仍保留在历史记录中。它不存储文件、图像或音频。它不会自行认定已存储的事实从未属实。此行为已针对替代物完成测试。

为了防止重复记录和双重计量，AINS Brain 支持通过幂等键进行安全重试。发送一个 Idempotency-Key 并在重试时发送相同的一个：写入仅存储一次且仅扣费一次。新的键代表新的请求。键归属于发送它的 API 密钥：你的另一个 API 密钥绝不会重放其答复。

当写入在服务器端成功但在客户端读取回复前连接断开时，客户端会使用完全相同的键进行重试。该服务会检测到复用的键，并返回已存储的答复，而不是重新执行操作。

## 通过重试循环存储事实

以下是在 TypeScript 中使用 npm 上的 `ains-brain` 软件包来保留用户晚间日记习惯的方法。我们为写入分配一个稳定的键，并在发生连接故障时复用它。

```ts
import { AinsBrain, ConnectionError } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function recordEveningRoutine() {
  const idempotencyKey = "journal-entry-user-42-routine-update";
  const payload = {
    occurred_at: "2026-09-08T21:00:00Z",
    text: "I now write in my journal in the evening, before bed.",
    user_id: "user-42",
  };

  let result;
  try {
    // Attempt the initial write
    result = await brain.retain(payload, { idempotencyKey });
  } catch (error) {
    if (error instanceof ConnectionError) {
      // Retry the identical call with the same key
      result = await brain.retain(payload, { idempotencyKey });
    } else {
      throw error;
    }
  }

  if ("already_stored" in result) {
    console.log(result.user_id);
    console.log(result.already_stored);
    console.log(result.units);
    console.log(result.superseded);
    console.log(result.facts);
  }
}

recordEveningRoutine();
```

当操作完成时，`brain.retain` 会解析为一个包含 `already_stored`、`facts`、`superseded`、`units` 和 `user_id` 的答复。因为重试时发送了完全相同的键，该写入仅存储了一次并仅计费一次，返回已保存的事实和单位，而不会产生双重计量。

## 如何在代理中使用它

在你的应用中，将用户对话摄取封装在一条流水线中，该流水线为每个提交的轮次或日记条目生成确定性的键。

当终端用户提交日记签到时，从你的内部消息标识符派生出一个幂等字符串。在单次调用选项中将此字符串传入 `brain.retain`。如果你的后台工作程序或移动客户端遇到超时、断开连接或重启，请使用该完全相同的键重新运行该流程。AINS Brain 会识别先前的尝试，在不重新处理的情况下返回存储的事实数据，并保护你的预付费额度免遭重复扣费。

## 立即体验

免费测试密钥无需绑定卡片即可获取；正式密钥使用预付费额度。

访问 https://dev-brain.ai-no-te.io/?ref=blog-ai-companion-retries 开始使用
