---
title: "在 AINS Brain 中使用 Grants 委托客户支持访问权限"
description: "了解如何使用 AINS Brain grants 允许一个用户检索另一个用户的收货地址并立即撤销访问权限。"
slug: "support-agent-grants"
lang: "zh-Hans"
date: "2026-12-23"
topic: "support-agent-grants"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-23","differences":[]}
published: {}
---

## 跨账户的配送困境

客户支持代理常常遇到类似问题：终端用户希望伴侣或家庭成员代表他们查询配送情况。在 2 月，一位客户通知支持团队："Please ship my orders to 12 Elm Street, Leeds." 七个月后，在 9 月，客户变更了地点："I moved. Ship my orders to 4 Harbour Road, Bristol from now on."

现在假设该客户的伴侣联系您的客户支持代理，查询待发货物正运往何处。客户已经搬家，但如果依赖过时副本，支持代理仍会将货物发往旧地址；或者在直接检查该伴侣的账户时完全找不到任何地址。如果记录之间缺乏结构化的委托机制，支持代理要么会阻断合法查询，要么不得不依赖跨多个客户资料的人工数据复制。

## 为什么代理会搞错共享逻辑

在自定义应用程序逻辑内处理多用户委托往往会引入安全漏洞和陈旧的数据状态。开发者有时会在用户记录之间复制配送详情，或者跨会话共享原始标识符。当主要客户更改其地址或决定撤销权限时，复制的数据在伴侣的资料中依然保持不变。结果是，支持代理继续将包裹发往先前的地址。

另一种失败情况发生在代理混淆了用户上下文时。主要客户从未打算共享管理控制权或导出权限，但临时的权限设置往往会在系统各处赋予宽泛的可见性。如果客户撤销权限，缓存的令牌或复制的记录意味着代理在权限终止后仍会继续检索敏感地址详情。

此外，自定义共享逻辑经常遗漏访问审计。当支持代理为次要用户读取地址时，账户所有者无法获取清晰的日志来了解谁访问了其详情、查询何时发生，或者该授权当时是否仍有效。为每个代理操作构建自定义授权检查会增加开发开销，并引入可能完全跳过访问检查的故障点。

## Memory API 方案

AINS Brain 为 AI 代理提供记忆能力，为每个终端用户存储带日期的事实。借助共享功能，终端用户可以向同一账户下的另一位终端用户授予对其全部记忆的 read 或 read_write 访问权限，且可选择指定截止日期。

Grants 从不跨账户生效。像 never_true、delete、export 以及管理 grants 等敏感操作严格保留给所有者。此外，grants 涵盖整个记忆，而非特定主题。AINS-As-User 标头指定一个终端用户：如果留空、传空白内容或发送多次，调用将被拒绝并返回 400。撤销会立即生效。当授权用户代表所有者执行操作时，您的代码通过请求选项提供助手的用户身份，并且在 grant 下发起的每次调用都会为所有者记录。

## TypeScript 实现

以下代码演示了所有者如何存储地址事实、向次要用户授予读取访问权限、在该 grant 下检索地址，并最终撤销该 grant。

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function manageSupportSharing() {
  const ownerId = "user-owner-123";
  const assistantUserId = "user-assistant-456";

  // Store the initial address
  const initialRetain = await brain.retain({
    user_id: ownerId,
    text: "Please ship my orders to 12 Elm Street, Leeds.",
    occurred_at: "2026-02-03T10:00:00Z",
  });

  // Store the updated address
  const updatedRetain = await brain.retain({
    user_id: ownerId,
    text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on.",
    occurred_at: "2026-09-14T10:00:00Z",
  });

  // Owner grants read access to another user
  const grant = await brain.createGrant(ownerId, {
    to_user_id: assistantUserId,
    scope: "read",
  });

  // The assistant recalls the current shipping address under the grant
  const recallResult = await brain.recall(
    {
      user_id: ownerId,
      query: "Where should my orders ship?",
    },
    {
      asUserId: assistantUserId,
    }
  );

  // Revoke the grant immediately
  const revoked = await brain.revokeGrant(ownerId, grant.grant_id);

  return {
    initialRetain,
    updatedRetain,
    grant,
    recallResult,
    revoked,
  };
}
```

## 收益分析

执行 `createGrant` 时，调用会返回一个包含所分配 `grant_id`、接收方 `to_user_id`、设为 `"read"` 的被授予 `scope` 以及设为 `true` 的 `live` 属性的 `Grant` 对象。这样就在无需复制任何底层记忆条目的情况下建立了授权。

当 `brain.recall` 在运行时将 `asUserId` 指向授权用户时，它会访问所有者的当前事实，并返回包含更新后 Bristol 地点的 `RecallResult`。该结果包含设为 `user-owner-123` 的 `user_id`、指明计费查询成本的 `units`，以及包含单条有效事实的 `facts` 列表："The user moved and requested orders be shipped to 4 Harbour Road, Bristol from now on." 较早的 Leeds 地址会自动被取代。

调用 `brain.revokeGrant` 会立即返回一个 `live` 为 `false` 且 `revoked_at` 包含取消时间戳的 `Grant` 对象。一旦撤销，使用该 `asUserId` 进行的任何后续检索尝试都会立即失败，确保完全切断访问权限且无残留权限。

## 在支持代理中使用 Grants

当客户支持代理收到用户关于他人配送情况的询问时，代理会检查是否存在有效的 grant。通过在请求选项中传递 `asUserId`，代理完全在账户所有者设定的界限内运行。

由于 grants 覆盖整个记忆而非单个主题，授权用户可以检索相关的带日期上下文，而无需代理跨资料复制记录。账户所有者保持全面的监管：使用 `asUserId` 执行的每项操作都会记录在所有者的访问日志下，可通过 `brain.listAccess` 查看。

如果客户联系支持团队撤销共享，调用 `revokeGrant` 即可在您的整个客户支持平台中瞬间终止该访问权限。这种设计避免了常见的支持陷阱，即被撤销的用户继续查看私密地址，或过时的目的地详情滞留在次要账户中。

## 立即体验

AINS Brain 已在东京区域 (asia-northeast1) 开启公开测试。提供无需绑卡的免费测试密钥，生产密钥采用预付费额度。立即查阅开发者文档并测试 grants：https://dev-brain.ai-no-te.io/?ref=blog-support-agent-grants
