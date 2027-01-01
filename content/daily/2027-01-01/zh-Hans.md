---
title: "在美发沙龙预约助手中审计共享内存访问"
description: "了解如何使用 AINS Brain SDK 在美发沙龙预约助手中实现用户之间的内存访问授权，并检查在这些授权下发起的每一次调用。"
slug: "audit-shared-memory-salon-booking"
lang: "zh-Hans"
date: "2027-01-01"
topic: "salon-booking-assistant-access"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"fail","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["banned: banned word: 一流"]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2027-01-01","differences":[]}
published: {}
---

一位客户致电美发沙龙安排定期的美发造型预约。在二月，该客户登记了每周二上午 9 点的常规预约。六个月后，到了八月，常规预约改到了每周四下午 2 点。当另一个人代表该客户致电查询日程或修改预约时，如果软件查询了过期的时段或为错误的客户预约，就很容易产生混乱。

## 共享沙龙日程存在的问题

在繁忙的沙龙环境中，一个人经常会为家庭成员或同事协调预约。个人助理可能会为雇主安排造型，配偶也可能会为伴侣预约常规修剪。当两个不同的人与沙龙系统交互时，变更可能会发生遗漏。客户的常规预约已经调整，但缺乏共享内存的助手仍然提供旧的时段。

为了正确协调，代表客户行事的助手需要获得访问该客户内存的授权。当助手询问定期预约时，系统必须读取主客户存储的事实，而不是维护容易脱节的独立记录。但沙龙管理者和客户也需要透明度。他们必须知道是谁访问了日程安排、何时访问的，以及在委托权限下执行了哪些操作。如果没有审计记录，沙龙和客户都无法核实是谁更改了预约或读取了私密的到访偏好。

## AINS Brain 中的委托访问与审计记录

AINS Brain 通过 grant 在终端用户之间实现共享来解决这种情况。终端用户可以向同一账户下的另一个终端用户授予对其全部内存的 read 或 read_write 访问权限，还可以选择指定有效日期。在 grant 下发起的每次调用都会为所有者记录下来。您可以在[沙龙预约助手指南](https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant)中详细探索这一流程。

grant 的运作方式有着明确的界限。grant 绝不跨账户。never_true、deleteUser、exportUser 以及管理 grant 的功能始终保留给所有者。grant 覆盖全部内存，而不是特定主题；部分主题共享是已知的功能缺口。此外，AINS-As-User 标头指定一个终端用户：如果留空、传空字符串或发送多次，调用将被拒绝并返回 400。

当获得授权的用户执行操作时，服务会为内存所有者记录这些调用。所有者可以通过访问列表方法列出其他用户在某个用户的 grant 下发起的每次调用，按时间倒序排列。如果需要移除权限，撤销操作会立即生效，即刻终止后续的所有调用。

## 在 TypeScript 中实现授权与访问审查

以下示例展示了如何使用 ains-brain 包在两个终端用户之间设置委托访问并审查记录的操作。

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageSalonGrants() {
  const ownerUserId = "client_456";
  const delegateUserId = "assistant_789";

  // Grant read and write access to the assistant
  const grant = await brain.createGrant(ownerUserId, {
    to_user_id: delegateUserId,
    scope: "read_write",
  });

  // Inspect access records for the owner memory
  const accessLog = await brain.listAccess(ownerUserId, {
    limit: 10,
  });

  return { grant, accessLog };
}

manageSalonGrants();
```

createGrant 调用返回包含 created_at、expires_at、grant_id、live、revoked_at、scope 和 to_user_id 的 Grant 对象。listAccess 调用返回包含其他用户在所有者的 grant 下执行的操作记录的 AccessRecord 对象。

## 如何在您的助手中使用访问日志

将其集成到您的沙龙预约流程中始于客户向助手委托权限。沙龙系统调用 `createGrant` 并指定适当的范围，例如 read_write 或 read。激活后，助手便可以查询定期美发预约的时间，系统会检索更新后的周四时段，而不是废弃的周二时段。

每当助手代表所有者执行 recall 或 retain 操作时，您的服务都会通过 asUserId 在单次调用的请求选项中传递该助手的标识符。服务会验证是否存在从所有者指向该特定被委托人的有效 grant。在该 grant 下执行的每次调用都会直接记录到所有者的日志中。

调用 `listAccess` 为主客户提供了即时的审计日志。如果预约被意外改动，所有者可以查看其他用户在其 grant 下发起的每次调用，最新的排在最前。如果出现任何问题或委托关系终止，调用 `revokeGrant` 会立即终止委托访问，阻止在该 grant 下进行任何进一步的操作。

## 立即体验

AINS Brain 现已在东京区域 (asia-northeast1) 开启公开测试。无需绑定卡即可获取免费测试密钥，正式密钥采用预付费额度。访问 https://dev-brain.ai-no-te.io/?ref=blog-salon-booking-assistant-access 配置您的美发沙龙预约助手。
