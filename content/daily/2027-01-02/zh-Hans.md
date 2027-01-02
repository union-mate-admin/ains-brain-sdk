---
title: "为美发沙龙助手回溯历史日期的事实"
description: "使用 AINS Brain 存储带日期的美发沙龙预约，并在回溯当前有效事实的同时查验过去某一时间点的事实。"
slug: "salon-booking-assistant-as-of"
lang: "zh-Hans"
date: "2027-01-02"
topic: "salon-booking-assistant-as-of"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":0.98,"on":"2027-01-02","differences":[]}
published: {}
---

常客在美发沙龙预约了固定时段。2月，她告知助手她常规的做头发预约是在周二上午9点。6个月后，也就是8月，她的个人日程发生变动，并告知沙龙工作人员她常规的做头发预约改到了周四下午2点。之后，针对4月预约的情况出现了疑问。只记住最新消息或搞混时间顺序的助手，会对照当前的安排去评估过去的预约，或者对春季期间哪个时段有效感到困惑。

## 记忆问题

当客户改变习惯时，简单的键值存储或聊天记录往往会失效。客户的常规预约时间改动了。您的助手可能仍在提供旧时段，或者认定新时段在之前的所有对话中始终是处于激活状态的偏好。如果沙龙工作人员回顾4月份为什么会在周二预约，参照当前记录进行核对会让那笔4月份的预约显得不正确。当自动化服务假定今天成立的事情一直都成立时，它可能会得出预约错客户的结论。

如果没有时间感知，记忆记录要么会覆盖过去的实际情况，要么会把在不同时间段内成立的两件事实混为一谈。丢弃被替代的事实意味着您无法审查早期的决定。另一方面，在没有时间边界的情况下保留每一条陈述，当两个相互矛盾的偏好并排出现在数据库中时，就会引起混乱。

## as_of 的工作方式

为了管理这一生命周期，AINS Brain 通过带有日期的事实来追踪事件发生的时间。`as_of` 特性目前处于预览阶段。当您在回溯查询中传入 `as_of` 时，API 会根据当前已知情况，返回在过去的该日期成立的事实。旧时段出现在改动之前，新时段出现在改动之后。从未成立过的事实绝不会出现。当您省略 `as_of` 时，查询将返回此时此刻成立的事实。

回溯功能本身也处于预览阶段。被调用时，它会以直白文字返回回答问题的相关事实，匹配程度更近的排在最前面，每一项都附有陈述时间、说明来源的句子以及来源原句，除非该消息中包含已被修正为不属实的陈述。测试密钥存在一个已知限制：不应用 occurred_at，因此 as_of 仅按演示人员的日期作答。

有关该场景的更多背景，请访问 [Salon booking assistant documentation](https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant)。

## TypeScript 实现

以下代码演示了存储两条带有确切历史日期的连续预约更新、查询4月份成立的事实，以及查询当前成立的事实。

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageAppointments() {
  const userId = "client_482";

  // Store the original appointment set in February
  const firstRetain = await brain.retain({
    user_id: userId,
    text: "My regular hair appointment is on Tuesdays at 9am.",
    occurred_at: "2026-02-05T08:30:00Z",
  });

  if (isPending(firstRetain)) {
    console.log(firstRetain.message);
  } else {
    console.log(firstRetain.facts);
    console.log(firstRetain.units);
  }

  // Store the updated appointment moved in August
  const secondRetain = await brain.retain({
    user_id: userId,
    text: "My regular hair appointment moved to Thursdays at 2pm.",
    occurred_at: "2026-08-12T08:30:00Z",
  });

  if (isPending(secondRetain)) {
    console.log(secondRetain.message);
  } else {
    console.log(secondRetain.superseded);
    console.log(secondRetain.user_id);
  }

  // Recall facts as they stood in April
  const pastRecall = await brain.recall({
    user_id: userId,
    query: "When is my regular hair appointment?",
    as_of: "2026-04-01T00:00:00Z",
  });

  for (const item of pastRecall.facts) {
    console.log(item.fact);
    console.log(item.said_at);
    console.log(item.why);
    console.log(item.source_text);
  }

  // Recall facts as they stand currently
  const currentRecall = await brain.recall({
    user_id: userId,
    query: "When is my regular hair appointment?",
  });

  for (const item of currentRecall.facts) {
    console.log(item.fact);
    console.log(item.effective_from);
    console.log(item.recorded_at);
  }
}

manageAppointments();
```

`firstRetain` 调用返回诸如 `facts` 和 `units` 等字段，而更新时段时，`secondRetain` 会填充 `superseded` 和 `user_id`。`pastRecall` 响应返回匹配周二时间段的 `facts` 以及诸如 `said_at`、`why` 和 `source_text` 等元数据，而 `currentRecall` 返回包含更新后的周四时段的 `facts` 及其 `effective_from` 和 `recorded_at` 的值。

## 在助手中使用回溯的事实

AINS Brain 不会替您编写回复；它返回的是事实。除非获得最终用户授权，否则它也不会跨最终用户进行搜索。处理收到的对话时，您的应用程序将客户的问题传递给回溯端点。如果用户询问未来的预约，执行不指定过去时间的回溯以获取当前状态。如果对话涉及较早的日期或需要核验过去的时间冲突，请提供设为该具体时间的 `as_of`。

事实返回后，您的应用程序逻辑会将其呈现给对话处理器。由于每条返回的记录都提供了关于某项细节确立时间的可核验数据，因此助手可以避免发生差错或根据被替代的安排去排定日程。通过检查 `why` 和 `source_text`，您的服务可以在确认更改日程之前验证安排的来源。这既保障了业务运作的连续性，又尊重了客户的历史记录。

## 尝试使用

AINS Brain 于 2026-12-07 发布，目前在东京区域 (asia-northeast1) 进行公测。免费测试密钥无需绑定卡片即可获取，正式密钥使用预付费额度。请访问开发者控制台并在 https://dev-brain.ai-no-te.io/?ref=blog-salon-booking-assistant-as-of 体验记忆特性
