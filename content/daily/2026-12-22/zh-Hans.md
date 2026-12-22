---
title: "审计诊所预约助手记忆授权"
description: "了解如何向诊所预约助手记忆授予访问权限，并按时间倒序（最新优先）列出其他用户在某用户授权下进行的所有调用。"
slug: "clinic-booking-assistant-access-audit"
lang: "zh-Hans"
date: "2026-12-22"
topic: "clinic-booking-assistant-access"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"fail","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["facts: field name not in the API spec or SDK: delegate_user"]}
back_translation: {"checked":true,"required":true,"pass":true,"score":0.95,"on":"2026-12-22","differences":[]}
published: {}
---

## 在诊所助手中调整预约

一位病人在 2 月联系了诊所预约助手，安排了持续的日程：定期检查定在每周二上午 9 点。六个月后，即 8 月，病人将该重复就诊时间调整为每周四下午 2 点。

当诊所助手处理预约时，如果有其他人与病人的日程产生交互，情况就会变得复杂。例如，家属或护理协调员可能会代表病人查询预约时间或申请调整。如果助手无法清晰地处理权限，就存在向其他用户暴露数据或混淆变更时间线的风险。如果病人的定期预约已经调整，而你的助手仍然提供旧时段，或者预约记录在了错误的病人名下，信任度会立刻瓦解。更严重的是，如果没有严格的审计记录，病人便无法核实是谁查看了其日程、执行了哪些查询，或者委托访问发生在何时。

## 委托访问与跟踪调用

AINS Brain 通过为每个最终用户存储带日期的事实，为助手提供记忆功能。它还通过显式授权解决了跨用户的可见性问题。通过授权，最终用户可以向同一账户下的另一个最终用户授予对其全部记忆的 read 或 read_write 访问权限，并可选择设置有效截止日期。授权覆盖全部记忆而非特定主题，且授权绝不跨账户。敏感操作（如 never_true、delete、export 以及管理授权）始终保留在所有者手中。

当被授权的用户代表所有者执行操作时，请求会通过请求选项中的 `asUserId` 指定委托人。该值映射到底层请求头。如果发送的请求头为空、空白或出现多次，调用将被拒绝并返回 400。配置完成后，在授权下进行的每一次调用都会为所有者记录下来。所有者可以通过 GET /v1/users/{user_id}/access 或在 SDK 中调用 `listAccess` 来查看这些活动。该调用会检索在用户授权下进行的调用记录，并按最新优先排序。撤销操作会立即生效，立刻阻止后续的委托调用。

## 实现授权与访问检查

以下 TypeScript 示例演示了如何存储预约事实、签发授权、代表病人查询日程，以及检索访问的审计记录。

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

// 存储 2 月的初始预约事实
const initial = await brain.retain({
  user_id: "clinic",
  text: "My regular appointment is on Tuesdays at 9am.",
  occurred_at: "2026-02-05T08:30:00Z",
});

// 八个月后的 8 月存储变更记录
const updated = await brain.retain({
  user_id: "clinic",
  text: "My regular appointment moved to Thursdays at 2pm.",
  occurred_at: "2026-08-12T08:30:00Z",
});

// 为同一账户下的另一个用户创建 read 授权
const grant = await brain.createGrant("clinic", {
  to_user_id: "delegate_user",
  scope: "read",
});

// 代表所有者查询当前预约
const recallResult = await brain.recall(
  {
    user_id: "clinic",
    query: "When is my regular appointment?",
  },
  {
    asUserId: "delegate_user",
  }
);

// 检索在所有者授权下进行的每一次调用
const accessHistory = await brain.listAccess("clinic", {
  limit: 10,
});

const grantId = grant.grant_id;
const facts = recallResult.facts;
const totalUnits = recallResult.units;
```

## 返回记录详解

在创建授权后，`brain.createGrant` 解析为一个 `GrantInfo` 对象，其中包含分配的 `grant_id`、`created_at`、`expires_at`、`live`、`revoked_at`、`scope` 和 `to_user_id`。当处于活动状态时，`live` 为 true。

当委托人使用 `asUserId` 召回预约时，`brain.recall` 返回一个包含 `facts`、`units` 和 `user_id` 的 `RecallResponse`。在 `facts` 中，每个 `RecalledFact` 条目包括 `id`、`fact`、`valid_from`、`valid_to`、`effective_from`、`recorded_at`、`said_at`、`source_text`、`status` 和 `why`。对于此查询，返回的事实包含 id `5ac90f6d-6086-48cc-8142-f5d6ec6759ad`，其事实字符串说明该用户的定期预约已改至周四下午 2 点。之前 id 为 `9019ebe8-2b9d-4c07-9b17-9fe37776119e` 的事实已被取代。

最后，对 `brain.listAccess` 的调用返回 `AccessRecord` 下的审计记录。它按最新优先列出了其他用户在某用户授权下进行的所有调用。这明确确认了委托人检索预约数据的具体时间。

## 与助手集成

为了将记忆授权清晰地集成到诊所预约助手工作流中，请参考以下架构实践：

1. 签发明确授权。当最终用户授权助手或其他人与其日程进行交互时，使用 `read` 或 `read_write` 调用 `brain.createGrant`。请牢记，授权覆盖全部记忆而非特定主题，且严格限制在同一账户内。

2. 始终识别委托人。在代表所有者执行操作时，在请求选项中提供 `asUserId`。必须存在一个具备正确 scope 的有效授权，否则调用会失败。确保你的应用程序绝不发送空或空白的委托人标识符，因为任何空、空白或重复的请求头都会导致服务拒绝请求并返回 400。

3. 为所有者提供透明度。使用 `brain.listAccess` 向病人展示谁访问了他们的记录。由于调用按最新优先列出，所有者可以审计传入的查询和修改，以发现任何异常活动。

4. 预约完成时终止访问。当护理人员或外部助手完成任务后，调用 `brain.revokeGrant`。撤销立即生效，保护病人的记忆免受任何进一步的委托读取或写入。

## 立即体验

AINS Brain 已在东京区域（asia-northeast1）开启公开测试。无需信用卡即可获取免费测试密钥，生产环境密钥使用预付费额度。访问开发者门户并获取你的 API 密钥：https://dev-brain.ai-no-te.io/?ref=blog-clinic-booking-assistant-access
