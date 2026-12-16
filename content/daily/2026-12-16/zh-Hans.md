---
title: "在诊所预约助手中处理 202 待处理写入"
description: "使用 AINS Brain 在诊所预约助手中处理 202 待处理写入结果，并在重试前验证请求状态。"
slug: "clinic-booking-assistant-pending-writes"
lang: "zh-Hans"
date: "2026-12-16"
topic: "clinic-booking-assistant-pending"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-16","differences":[]}
published: {}
---

## 调整预约

一位患者在 2 月份联系了您的诊所助手。在沟通过程中，患者表示：“我常规的预约时间是周二上午 9 点。”您的助手接收了该消息并将其记录到用户存储中。六个月后，即 8 月份，该患者再次联系并更新：“我常规的预约时间改到了周四下午 2 点。”

如果缺少追踪随时间变化的记忆系统，诊所或预约助手中常会出现一个故障：患者的常规预约已更改，但您的助手仍提供旧的时间段。预约系统查阅过去的记录，看到今年早些时候的预约时间，从而提供相互矛盾的日程空档，或尝试在周二预约就诊。为避免这种情况，您的助手需要按时间顺序记录事实，以便后续提问能够解析到正确的日期。

## 为什么写入会返回 202

当您的应用程序向存储发送更新后的预约时，网络或内部处理所需的时间可能会超出客户端的超时预算。API 没有无限期地保持连接挂起或在没有解释的情况下直接报错，而是在无法及时确认写入结果时返回带有 request id 的 202。

发生这种情况时，开发者常犯的错误是在没有跟踪初始尝试的情况下立即发起完全相同的写入。盲目重试可能会造成竞态条件或不必要的重复操作。使用 AINS Brain，当写入操作返回 202 时，GET /v1/requests/{request_id} 随后会显示 stored、not_stored 或 review。

在返回 202 后的几分钟内，状态读取可能会返回 404，直到记录下处理结果。由于这种机制，通过 `waitForRequest` 进行轮询或使用 `getRequest` 检查可以让您的代码等待请求平稳完成。此外，发送 Idempotency-Key 可以确保即使您在重试时发送相同的键，写入也只会被存储一次并计费一次。Idempotency-Key 归属于发送它的 API key：您的另一个 API key 绝不会重放其响应。

如果一次 retain 最终处于 review 状态，在 key 的 24 小时有效期内，重新发送 under review 会再次收到 202，而在 24 小时后则会收到带有第一个请求 status_url 的 409 under_review；SDK 会针对该 409 抛出 UnderReviewError。

## 等待请求状态

AINS Brain 已在东京区域 (asia-northeast1) 开启公开公测。无需绑定卡即可获取免费测试密钥，正式密钥则采用预付费额度。

以下 TypeScript 代码展示了如何发送新的预约更新、检测写入是否返回 202、等待其状态，并检索最新的预约时间。

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

// Retain the updated appointment time
const retainResponse = await brain.retain({
  occurred_at: "2026-08-12T08:30:00Z",
  text: "My regular appointment moved to Thursdays at 2pm.",
  user_id: "clinic",
});

if (isPending(retainResponse)) {
  // Wait for the request status when the write answers 202
  const requestStatus = await brain.waitForRequest(retainResponse);
  console.log(requestStatus.status);
  console.log(requestStatus.charged);
} else {
  console.log(retainResponse.facts);
}

// Query the current regular appointment
const recallResponse = await brain.recall({
  query: "When is my regular appointment?",
  user_id: "clinic",
});

console.log(recallResponse.facts);
```

当 `retain` 遇到未确认的结果时，它会返回一个 pending 响应对象，其中包含字段 message、request_id、status 和 status_url。将此对象传入 `brain.waitForRequest` 会轮询请求状态直至其稳定，解析为一个包含字段 at、charged、op、request_id 和 status 的请求状态响应。当写入成功完成时，status 字段返回 stored。

在写入确认完成后，使用查询 "When is my regular appointment?" 调用 `brain.recall` 会返回一个包含 facts、units 和 user_id 的 recall 响应。facts 数组包含一个召回的事实，其 fact 为 "The user's regular appointment moved to Thursdays at 2pm."，而 2 月份的前一个预约事实已被取代。

## 如何在助手中使用它

在诊所预约工作流程中，对话在收集患者需求与对照诊所数据库确认操作之间交替进行。每当患者声明更改周期性日期时，将该陈述连同相应的时间戳和用户标识符直接传递给 `brain.retain`。

务必使用 `isPending` 检查写入是返回了即时结果还是待处理状态。如果 `isPending` 返回 true，您的应用程序可以调用 `brain.waitForRequest` 或稍后通过 `brain.getRequest` 检查状态。此步骤可确保在助手向患者生成确认消息之前，数据库状态已经稳定。

如果您的助手需要重构过去的状态——例如验证 4 月份哪个预约时段有效——您可以在调用 `brain.recall` 时将 `as_of` 设置为较早的日期（如 4 月）。在该情况下，记忆体现的是周二而非周四，符合该时间点日程的历史实际情况。当查询当前可用性时，记忆则体现为周四。

通过等待待处理的写入确认完成并通过安全的幂等键管理重试，您的助手能够消除排程偏差并保持常规预约的准确性。

## 立即体验

在 https://dev-brain.ai-no-te.io/?ref=blog-clinic-booking-assistant-pending 开始测试待处理写入状态检查和带日期的诊所记忆
