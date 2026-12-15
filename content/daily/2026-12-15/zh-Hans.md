---
title: "处理游戏 NPC 记忆中的客户端错误"
description: "捕获来自 AINS Brain 的类型化错误，在余额耗尽或请求冲突时保持游戏 agent 的响应能力。"
slug: "game-npc-memory-errors"
lang: "zh-Hans"
date: "2026-12-15"
topic: "game-npc-memory-errors"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"fail","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["code: code block language not checked, so not allowed: \"json\" (use ts)"]}
back_translation: {"checked":true,"required":true,"pass":true,"score":0.98,"on":"2026-12-15","differences":[]}
published: {}
---

## 当 NPC 失去记忆线索时

想象一款在线角色扮演游戏，其中的非玩家角色能够记住每位冒险者的细节。在 3 月，一名玩家进入主城定居点并与一位资深公会会长交谈。在对话期间，玩家说明自己的角色职业是游侠。对话系统记录了这一陈述，从那时起，公会会长将该玩家认定为游侠，并提供专门的狩猎委托和弓箭。

八个月后，到了 10 月，玩家更换了职业并向公会会长宣布自己转成了法师。在正常运行条件下，游戏 agent 会立即存储这一新动态。agent 明白之前的身份已被新的职业选择所取代，因此 NPC 从提供射箭补给转变为探讨法术技艺。

现在考虑如果在该职业变更交互期间发生了意外情况会怎样。可能是预付费账户余额用尽，或者自动重试循环在短时间内连续发出了重复请求。如果游戏服务器未能处理由此引发的异常，客户端就会崩溃或静默丢失该更新。当玩家稍后返回并询问自己的角色是什么职业时，更新已不存在。NPC 仍将站在面前的巫师视作游侠。干净利落地处理记忆更新意味着要在游戏 agent 代码中直接预判这些故障。

## Memory API 方案

AINS Brain 已在东京区域（`asia-northeast1`）开启公开公测。正式密钥会消耗通过控制台充值的预付费额度，同时提供无需绑定卡片的免费测试密钥。当你构建与玩家实时交互的游戏 agent 时，记忆写入和查询直接发生在玩家行为的循环之中。如果账户余额过低或基础设施抖动引发冲突，游戏会话本身不应崩溃。

`ains-brain` 软件包为不同的运行时情况提供了类型化错误类。agent 无需解析状态码或检查含糊的错误字符串，而是直接检查类型化异常：

- `BalanceEmptyError`：当余额耗尽且未开启自动充值时抛出。在这种情况下，游戏 agent 可以记录一条运维通知，同时允许游戏循环继续运行而不中断对话树。
- `RateLimitError`：当客户端流量超出允许限制时抛出。agent 可以捕获此异常，安排异步退避，或回退到较早的缓存状态。
- `ConflictError` 或 `IdempotencyConflictError`：当写入请求与现有或并发操作发生冲突时抛出。使用幂等键的安全重试可确保重试的写入仅存储一次且仅计费一次，避免重复记录。

捕获这些错误使游戏服务器能够决定 agent 接下来的操作：回退到中立回复、使用现有认知继续执行，或安全地重试写入。

## 在 TypeScript 中处理类型化错误

以下实现演示了在保留职业变更和召回角色事实时如何捕获类型化错误。

```ts
import { AinsBrain } from "ains-brain";
import { BalanceEmptyError } from "ains-brain";
import { RateLimitError } from "ains-brain";
import { ConflictError } from "ains-brain";
import { IdempotencyConflictError } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function handlePlayerDialogue(playerId: string) {
  let storedFactId: string | null = null;

  try {
    // 玩家在 10 月更换了职业
    const retainResult = await brain.retain(
      {
        user_id: playerId,
        text: "I switched my character's class to mage.",
        occurred_at: "2026-10-05T19:00:00Z"
      },
      {
        idempotencyKey: "dialogue-class-change-1005"
      }
    );

    if ("facts" in retainResult && retainResult.facts.length > 0) {
      storedFactId = retainResult.facts[0].id;
      console.log(storedFactId);
    }
  } catch (error) {
    if (error instanceof BalanceEmptyError) {
      // 余额耗尽且未开启自动充值
      console.log("Prepaid balance is empty; skipping write.");
    } else if (error instanceof RateLimitError) {
      // 请求因速率限制被限流
      console.log("Rate limit hit; deferring write.");
    } else if (error instanceof ConflictError || error instanceof IdempotencyConflictError) {
      // 写入与现有请求冲突
      console.log("Conflict detected; write already in progress or completed.");
    } else {
      throw error;
    }
  }

  try {
    // 查询角色事实以辅助对话
    const recallResult = await brain.recall({
      user_id: playerId,
      query: "What class is my character?",
      limit: 1
    });

    for (const fact of recallResult.facts) {
      console.log(fact.fact);
      console.log(fact.status);
    }
  } catch (error) {
    if (error instanceof RateLimitError) {
      console.log("Recall throttled; using generic fallback dialogue.");
    } else {
      throw error;
    }
  }
}

handlePlayerDialogue("player-8812");
```

## 最终效果

当 `brain.retain` 成功时，它会返回一个包含 `user_id`、`facts`、`superseded`、`units` 和 `already_stored` 的 `RetainResult` 对象。在我们的游戏场景中，`facts` 包含新存储的记录，事实文本表明用户将其角色职业变更为法师，而 `superseded` 则包含较早的事实，表明用户的角色职业是游侠。

```json
{
  "user_id": "player-8812",
  "facts": [
    {
      "id": "8f9f979e-c4da-43cb-b2b3-ff7c2d7f2576",
      "fact": "The user switched their character's class to mage."
    }
  ],
  "superseded": [
    {
      "id": "b86e0fbf-e1ea-4abc-980a-ae96a976e7f4",
      "fact": "The user's character class is ranger."
    }
  ]
}
```

如果预付费余额耗尽且未开启自动充值，retain 调用将以 `BalanceEmptyError` 失败。因为 agent 捕获了这一特定错误，游戏对话得以继续而不会抛出未处理的异常。当 agent 接着调用 `brain.recall` 时，它会收到一个包含 `facts`、`units` 和 `user_id` 的 `RecallResult`。`facts` 中的每个条目均包含 `id`、`fact`、`status`、`said_at`、`valid_from` 和 `valid_to` 等属性。NPC 读取 `fact.fact` 和 `fact.status`，平稳获取最新的有效角色状态。

## 立即体验

访问 https://dev-brain.ai-no-te.io/?ref=blog-game-npc-memory-errors ，使用免费测试密钥探索类型化记忆错误的处理。
