---
title: "在 AI 伴侣应用中审计共享记忆访问"
description: "了解如何在 AINS Brain 中向终端用户授予访问权限，并审计在这些授权下发起的每一次调用。"
slug: "auditing-shared-memory-access-companion-apps"
lang: "zh-Hans"
date: "2026-12-13"
topic: "ai-companion-access"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-13","differences":[]}
published: {}
---

## 在 AI 伴侣应用中共享记忆

考虑一个终端用户在 AI 伴侣或日记应用中记录日常习惯的场景。在 2026-01-12T07:30:00Z，该用户记录了一条简单的日常日程：

> "I write in my journal every morning before work."

几个月过去了。在 2026-09-08T21:00:00Z，他们的生活习惯发生了改变，并更新了记录：

> "I now write in my journal in the evening, before bed."

在许多伴侣或反思体验中，人们会进行协作。用户可能会与伴侣、教练或同伴监督伙伴建立联系，以分享日常习惯、日程或心情打卡。当用户共享目标时，监督伙伴可能需要查看这些反思内容。一个用户授予另一个用户读取其存储记录的权限。然而，分享个人反思带来了一个核心的信任和透明度需求：所有者必须确切看到谁访问了他们的记忆、发生了什么操作以及具体时间。

## 为什么代理会搞错共享逻辑

许多系统在多个用户之间传递原始记录或共享数据库行，而没有边界检查或审计跟踪。当代理代表伙伴访问事实时，往往会将不同的记录混在一起。一旦共享，原始所有者无法查明在该权限下发起了哪些调用、操作发生在昨天还是几个月前，或者伴侣是否检索了已经过期的记忆。

伴侣工具中一个常见的故障是时间混乱：用户已将写日记改到了晚上。您的应用依然在每天早晨发出提醒。如果代理在未考虑变更的情况下检查较早的时间点，或者监督伙伴在没有适当时间过滤器的情况下查询日程，代理就会返回过时的习惯。

没有明确的审计日志，用户就无法验证其伙伴是检查了晚间写日记的习惯，还是检索到了较早的早晨记录。此外，如果没有直接的机制来检查授予的范围并查看实时活动，权限可能会无限期存留。当委托被隐式处理时，用户将失去对谁在阅读其私人日记的控制权。

## API 理念：授权与访问日志

AINS Brain 在 Tokyo 区域 (asia-northeast1) 开启公开测试。它通过为每个终端用户存储带有日期的事实来为应用程序提供记忆。为了在保护隐私的同时支持协作，AINS Brain 提供了通过授权在终端用户之间进行共享的功能。

终端用户可以向同一账户下的另一个终端用户授予对其全部记忆的 read 或 read_write 访问权限，可选择设置截止日期。授权覆盖全部记忆，而不是特定主题，且授权绝不能跨账户。撤销操作会立即生效。诸如 never_true、delete、export 以及管理授权等敏感的管理操作仍归所有者所有。

当协作者与所有者的事实进行交互时，调用会设置单次调用选项 `asUserId`。AINS-As-User 标头指定一个终端用户：如果发送的内容为空、空白或出现多次，调用将被拒绝并返回 400。仅当同一账户内的这些用户之间存在有效且处于激活状态的授权时，调用才会成功。

至关重要的是，在授权下发起的每一次调用都会为所有者记录下来。通过调用 `listAccess`，所有者可以列出其他用户在某个用户的授权下发起的每一次调用，最新的排在最前。这为针对其记录执行的每一次 recall 或 retain 操作提供了完整的可见性。

## TypeScript 代码示例

使用软件包 `ains-brain` 安装 SDK。以下示例演示了创建授权、使用 `asUserId` 代表所有者 recall 事实，并列出生成的访问记录。

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageSharing(ownerUserId: string, collaboratorUserId: string) {
  // 存储初始早晨习惯
  await brain.retain({
    user_id: ownerUserId,
    text: "I write in my journal every morning before work.",
    occurred_at: "2026-01-12T07:30:00Z",
  });

  // 记录晚间习惯转变
  await brain.retain({
    user_id: ownerUserId,
    text: "I now write in my journal in the evening, before bed.",
    occurred_at: "2026-09-08T21:00:00Z",
  });

  // 向协作者授予读取权限
  await brain.createGrant(ownerUserId, {
    to_user_id: collaboratorUserId,
    scope: "read",
  });

  // 协作者在授权下读取所有者记忆
  await brain.recall(
    {
      user_id: ownerUserId,
      query: "When do I write in my journal?",
    },
    {
      asUserId: collaboratorUserId,
    }
  );

  // 列出其他用户在用户授权下发起的每一次调用，最新的排在最前
  const accessLog = await brain.listAccess(ownerUserId, {
    limit: 10,
  });
}
```

## 如何在代理中使用它

在您的伴侣或日记架构中，凡是用户交互跨越边界的地方均可集成该流程：

1. **建立委托**：当用户选择与监督伙伴或朋友共享日记时，对所有者的标识符执行 `createGrant`。根据所需权限选择 `read` 或 `read_write`。
2. **明确传递身份**：代表伴侣运行查询或更新时，在请求选项中提供包含被委托人标识符的 `asUserId`。网关会验证是否存在有效的授权，并确保调用不会跨账户。
3. **避免标头错误**：确保被委托人标识符字符串不是空值或空白字符。发送空标头、空白标头或传递多个值将导致 400 错误。
4. **定期审计活动**：在日记设置或隐私控制面板中，为所有者调用 `listAccess`。这将列出其他用户在该用户的授权下发起的每一次调用，最新的排在最前，从而可以清晰展示谁在何时查看了他们的日记。
5. **立即撤销授权**：如果用户解除了监督伙伴的关联，调用 `revokeGrant`。撤销操作会立即生效，阻止后续使用 `asUserId` 发起的任何调用。

## 尝试使用

AINS Brain 已在 Tokyo 区域 (asia-northeast1) 开启公开测试。提供无需绑卡的免费测试密钥；正式密钥使用预付费额度。在 https://dev-brain.ai-no-te.io/?ref=blog-ai-companion-access 探索授权与审计日志。
