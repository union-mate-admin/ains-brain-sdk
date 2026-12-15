---
title: "ゲームNPCメモリにおけるクライアントエラーの処理"
description: "残高不足やリクエスト競合が発生した際にもゲームエージェントの応答性を維持するため、AINS Brainからの型付きエラーを捕捉します。"
slug: "game-npc-memory-errors"
lang: "ja"
date: "2026-12-15"
topic: "game-npc-memory-errors"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"fail","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["code: code block language not checked, so not allowed: \"json\" (use ts)"]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-15","differences":[]}
published: {}
---

## NPCが文脈を見失うとき

ノンプレイヤーキャラクターが各冒険者の詳細を記憶するオンラインロールプレイングゲームを想定してください。3月、プレイヤーはメインの集落に入り、ベテランのギルドマスターに話しかけます。会話の中で、プレイヤーは自身のキャラクタークラスがレンジャーであると伝えます。対話システムはこの発言を記録し、その時点以降、ギルドマスターはプレイヤーをレンジャーとして認識し、専用の狩猟依頼や弓を提供します。

8か月後の10月、プレイヤーはクラスを変更し、ギルドマスターにメイジへ変更したことを告げます。通常の運用条件下では、ゲームエージェントはこの新たな展開を即座に保存します。エージェントは以前のロールが新しいクラス選択によって置き換えられたことを理解するため、NPCは弓術用品の提供から呪文技術の議論へと切り替えます。

ここで、そのクラス変更の対話中に予期せぬ事象が発生した場合を考えてみてください。前払いアカウント残高が不足しているか、自動再試行ループから重複したリクエストが連続して到達した可能性があります。ゲームサーバーが結果として生じる例外の処理に失敗すると、クライアントがクラッシュするか、更新が暗黙的に破棄されます。後からプレイヤーが戻り、自身のキャラクターがどのクラスかを尋ねたとき、その更新は失われています。NPCは目の前に立つ魔法使いを依然としてレンジャーとして扱い続けます。メモリ更新を整然と処理するということは、ゲームエージェントのコード内でこれらの失敗を直接想定しておくことを意味します。

## メモリAPIのアプローチ

AINS Brainは東京リージョン（`asia-northeast1`）でパブリックベータとして稼働中です。本番キーはコンソール経由で追加された前払いクレジットを消費し、カード不要で無料のテストキーも利用できます。リアルタイムでプレイヤーと対話するゲームエージェントを構築する場合、メモリの書き込みと問い合わせはプレイヤーアクションのループ内で直接行われます。アカウント残高が低下したり、インフラの不具合により競合が発生したりしても、ゲームセッション自体がクラッシュしてはなりません。

`ains-brain`パッケージは、異なる実行時条件に対応する型付きエラークラスを提供します。ステータスコードをパースしたり曖昧なエラー文字列を調べたりする代わりに、エージェントは型付き例外を直接検査します：

- `BalanceEmptyError`: 残高が不足しており、自動チャージが有効でない場合に発生します。この状況では、ゲームエージェントは対話ツリーを壊すことなくゲームループの進行を許可しつつ、運用上の通知を記録できます。
- `RateLimitError`: クライアントトラフィックが許可された制限を超えた場合に発生します。エージェントはこれを捕捉し、非同期バックオフをスケジュールするか、以前のキャッシュされた状態へとフォールバックできます。
- `ConflictError` または `IdempotencyConflictError`: 書き込みリクエストが既存または並行する操作と競合した際に発生します。冪等性キーを使用した安全な再試行により、再試行された書き込みは一度だけ保存され、一度だけ課金され、重複レコードを回避します。

これらのエラーを捕捉することで、ゲームサーバーはエージェントが次に行う処理を決定できます：ニュートラルな応答へのフォールバック、既存の知識を利用した継続、または書き込みの安全な再試行です。

## TypeScriptでの型付きエラーの処理

以下の実装は、クラス変更の保持およびキャラクターファクトの想起を行う際に型付きエラーを捕捉する方法を示しています。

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
    // The player switched their class in October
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
      // The balance is empty and auto top-up is not on
      console.log("Prepaid balance is empty; skipping write.");
    } else if (error instanceof RateLimitError) {
      // Request throttled due to rate limits
      console.log("Rate limit hit; deferring write.");
    } else if (error instanceof ConflictError || error instanceof IdempotencyConflictError) {
      // Write collided with an existing request
      console.log("Conflict detected; write already in progress or completed.");
    } else {
      throw error;
    }
  }

  try {
    // Query character facts to inform dialogue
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

## 成果

`brain.retain`が成功すると、`user_id`、`facts`、`superseded`、`units`、および`already_stored`を含む`RetainResult`オブジェクトが返されます。今回のゲームシナリオでは、`facts`にはユーザーがキャラクターのクラスをメイジに変更したことを示すファクトテキストを含む新規保存レコードが含まれ、`superseded`にはユーザーのキャラクタークラスがレンジャーであることを示す以前のファクトが含まれます。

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

前払い残高が枯渇し、自動チャージが有効でない場合、retainの呼び出しは`BalanceEmptyError`で失敗します。エージェントがこの特定のエラーを捕捉するため、未処理の例外をスローすることなくゲームの対話が継続します。エージェントが続いて`brain.recall`を呼び出すと、`facts`、`units`、および`user_id`を含む`RecallResult`を受け取ります。`facts`内の各エントリには、`id`、`fact`、`status`、`said_at`、`valid_from`、`valid_to`などのプロパティが含まれます。NPCは`fact.fact`と`fact.status`を読み取り、妥当な最新のキャラクター状態を円滑に取得します。

## 試してみる

https://dev-brain.ai-no-te.io/?ref=blog-game-npc-memory-errors で無料のテストキーを使用し、型付きメモリエラーの処理をお試しください
