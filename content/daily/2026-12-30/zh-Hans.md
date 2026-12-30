---
title: "在美发沙龙预订助手中处理待决写入"
description: "了解如何使用 AINS Brain 处理 202 待决写入，并在存储沙龙预约时等待它们的状态。"
slug: "handling-pending-salon-booking-writes"
lang: "zh-Hans"
date: "2026-12-30"
topic: "salon-booking-assistant-pending"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-30","differences":[]}
published: {}
---

一位常客联系您的沙龙查询他们的日程安排。在二月，该客户表示他们定期的美发预约是在周二上午 9 点。六个月后，即八月，该客户再次联系，因为他们定期的美发预约改到了周四下午 2 点。当该客户后来询问他们定期的美发预约是什么时间时，没有妥善内存处理的助手可能会无法登记该变更或提供旧的时段。

跟踪日程变更是一个[美发沙龙预订助手](https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant)的核心任务。然而，实际的网络调用会遇到暂时性的放缓。写入操作可能不会立即完成，从而使自动化助手不确定更新后的周四时间是否已成功保存。与其猜测、静默失败或发送可能扰乱预约日历的重复请求，助手需要一种明确的方式来处理异步结果。

## 为什么写入会进入待决状态

在保存内存事实时，如果无法及时确认结果，写入操作可能会返回带有 request id 的 202。如果您的代码假定每次成功的调用都会立即返回已确定的已存储事实列表，那么未确认的写入将使您的应用程序对其发生的情况产生不确定性。

在没有幂等键的情况下盲目重试可能会导致重复条目。如果您发送一个 Idempotency-Key 并在重试时发送相同的键，则写入仅存储一次且仅计费一次。一个键属于发送它的 API key：您的另一个 API key 绝不会重放其答复。一个新的键就是一个新的请求。此外，当未确认的写入返回 202 响应时，在该键的 24 小时存续期间重新发送该处于审查中的写入会继续返回 202，而在 24 小时之后则返回带有第一个请求的 status_url 的 409 under_review。SDK 会针对该 409 引发 UnderReviewError。此外，在 202 之后的几分钟内，状态读取可能会返回 404，直到结果被记录下来。

## API 思路：等待请求状态

为了处理返回 202 的写入，AINS Brain 提供了内置方法和状态端点。该服务处于公开测试阶段，在东京区域（asia-northeast1）运行。无需卡即可获取免费测试密钥，而正式密钥则使用预付费点数。

当调用 `retain` 产生待决结果而不是立即完成时，响应包含 `request_id`、`status`、`status_url` 和 `message`。您可以使用 `getRequest` 查看结果，或使用 `waitForRequest` 等待操作解决。这两种方法都会检查后台任务，直到它达到稳定状态。状态读取最终会报告 `stored`、`not_stored` 或 `review`。

检查 `isPending` 可以守护您的逻辑，确保您的应用程序仅在已确定的结果准备就绪时才读取其字段。如果 `isPending` 为 true，您的代码就知道不要直接访问已完成 retain 操作的字段，从而避免在结果仍未确认时出现运行时错误。

## 实现待决请求检查

下面是一个 TypeScript 示例，演示如何使用 SDK 保留沙龙预约更新、检测写入是否处于待决状态，并等待其最终状态。

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function recordSalonAppointment() {
  const userId = "user_salon_101";

  // Retain the updated appointment slot
  const retainResult = await brain.retain(
    {
      user_id: userId,
      occurred_at: "2026-08-12T08:30:00Z",
      text: "My regular hair appointment moved to Thursdays at 2pm.",
    },
    {
      idempotencyKey: "salon-booking-move-2026-08-12",
    }
  );

  if (isPending(retainResult)) {
    // The write outcome could not be confirmed in time
    const pendingId = retainResult.request_id;

    // Wait for the request status to resolve
    const finalStatus = await brain.waitForRequest(retainResult);
    const currentStatus = await brain.getRequest(pendingId);
    return finalStatus.status === "stored" ? currentStatus.status : finalStatus.status;
  } else {
    // The write completed immediately
    const factsCount = retainResult.facts.length;
    return factsCount > 0 ? "stored" : "not_stored";
  }
}
```

当 `retain` 直接完成时，它返回 `already_stored`、`facts`、`superseded`、`units` 和 `user_id`。当它返回 202 时，`retain` 产生一个包含 `message`、`request_id`、`status` 和 `status_url` 的待决对象，而 `waitForRequest` 和 `getRequest` 则返回 `at`、`charged`、`op`、`request_id` 和 `status`。

## 在助手中使用待决检查

在向客户确认预约更新之前，检查 `retain` 的返回值。如果 `isPending` 评估为 true，切勿将写入视为已丢弃。在安排进一步更新或告知客户其时段已锁定之前，将待决响应或其 `request_id` 传递给 `waitForRequest`。

一旦 `waitForRequest` 结束，检查 `status` 是否为 `stored`。如果状态为 `stored`，则客户新的周四时段已替换周二时段。如果状态为 `review` 或 `not_stored`，您的助手可以暂停处理，而不会造成重复预订或向沙龙客户提供相互矛盾的信息。通过验证状态而不是假定立即保存，您的沙龙助手可以在每次对话中保持预订记录的一致性。

## 立即尝试

在您的沙龙预订工作流中利落地处理待决写入。在 https://dev-brain.ai-no-te.io/?ref=blog-salon-booking-assistant-pending 注册并开始构建
