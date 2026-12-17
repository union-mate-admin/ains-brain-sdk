---
title: "iterFactsでエンドユーザーの事実をページネーションする"
description: "AINS BrainのiterFactsを使用してエンドユーザーの現在の事実をページネーションし、スキップや重複が生じないよう特定の一時点として読み取る方法を学びます。"
slug: "page-through-end-user-facts-with-iterfacts"
lang: "ja"
date: "2026-12-17"
topic: "support-agent-list"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-17","differences":[]}
published: {"bluesky":{"url":"https://bsky.app/profile/did:plc:y7ch2bqtrdt7p2j6p2jv524u/post/3n4t6xwkfbb2b","at":"2026-12-17"}}
---

顧客がカスタマーサポートデスクに連絡してきます。2月に、最初の配送指示が共有されます。「今後の注文は 12 Elm Street, Leeds に発送してください。」7か月後の9月、更新の連絡が届きます。「引っ越しました。これからは 4 Harbour Road, Bristol に発送してください。」

顧客の更新を追跡する明示的な仕組みがない場合、サポートエージェントは困難に直面します。顧客は引っ越しました。サポートエージェントは依然として古い住所に発送してしまいます。

## カスタマーサポートにおける記憶の課題

複数のサポートのやり取りを通じて顧客情報が変化する場合、エージェントは何が現在正しいかについての完全な視点を必要とします。自動化されたワークフローがアカウントを監査している間も、カスタマーサポートの会話が止まることはありません。サポートワークフローは定期的に顧客プロファイルをバッチ処理したり、顧客の設定を確認したり、発送準備のために有効なレコードを走査したりします。

新しいレコードや更新が届いている間にエージェントがユーザーの事実をループ処理すると、通常のオフセットベースのページネーションでは読み取り処理の足元がずれてしまうことがあります。ページ間でレコードが挿入または置換されると、項目がスキップされたり重複したりします。カスタマーサポートにおいて、レコードの見落としは荷物を古い住所に配送することを意味し、レコードの重複は自動チェック中の処理サイクルを浪費します。

保存されたレコードを確認する際、エージェントには2つの主要な保証が必要です。1つ目は、手動でページトークンを管理することなく、把握済みのすべての記述を整然と走査できる手段です。2つ目は、走査の途中でライブ書き込みによって事実の順序が変動しないよう、正確な瞬間に固定された状態を検査できる手段です。

## 特定の一時点として事実を読み取る

AINS Brainはエージェント向けのメモリサービスとして機能し、エンドユーザーごとに日付付きの事実を保存します。このサービスは東京リージョン（asia-northeast1）でパブリックベータ版として提供されています。無料のテストキーはカードなしで利用可能で、ライブキーは前払いクレジットを使用します。retainメソッドにテキストが送信されると、元の文とタイムスタンプを伴って事実が保存されます。同じ詳細に関する新しい事実は古い事実を置き換え、古いエントリーは履歴に残されます。retain機能はプレビュー段階です。

保存されたすべての記述を安全に表示するために、SDKは`listFacts`および非同期ジェネレーターの`iterFacts`を提供します。プレビュー機能である`as_of`を使用すると、過去の日付で何が真実であったかを問い合わせたり、反復処理を正確な一時点に固定したりできます。`as_of`が設定されている場合、`listFacts`と`iterFacts`は、現在把握されている内容に基づき、その特定の瞬間に真実であった事実を返します。`as_of`の値を渡しながら`iterFacts`でページネーションを行うことで、開始から終了まで安定したスナップショットが走査されることが保証されます。

テストキーは`occurred_at`を適用しないため、テストキーを使用している場合、`as_of`はデモ人物の日付によってのみ応答します。ライブキーでは、`occurred_at`に渡されたタイムスタンプが事実の時系列的な有効性を制御します。

## TypeScript 実装

顧客の記述を保存し、`listFacts`で単一ページを検査し、`iterFacts`を使用してすべてのアクティブな事実をストリーミングする方法は以下のとおりです。

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function syncCustomerFacts(userId: string) {
  // Store the initial delivery address
  await brain.retain({
    user_id: userId,
    text: "Please ship my orders to 12 Elm Street, Leeds.",
    occurred_at: "2026-02-03T10:00:00Z",
  });

  // Store the updated delivery address
  await brain.retain({
    user_id: userId,
    text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on.",
    occurred_at: "2026-09-14T10:00:00Z",
  });

  // Check the initial page with listFacts
  const page = await brain.listFacts(userId, {
    limit: 10,
  });

  // Stream current facts as of a fixed point in time
  const snapshotTime = "2026-12-10T06:19:58Z";
  const activeFacts = [];

  for await (const record of brain.iterFacts(userId, { as_of: snapshotTime, limit: 10 })) {
    activeFacts.push({
      id: record.id,
      fact: record.fact,
      recorded_at: record.recorded_at,
      valid_from: record.valid_from,
      valid_to: record.valid_to,
    });
  }

  return {
    firstPageCount: page.facts.length,
    firstPageCursor: page.next_cursor,
    firstPageAsOf: page.as_of,
    firstPageUserId: page.user_id,
    items: activeFacts,
  };
}
```

## 返される成果物

`listFacts`を呼び出すと、`as_of`、`facts`、`next_cursor`、`user_id`を含む`FactsPage`オブジェクトに解決されます。`facts`配列内の各項目は、`id`、`fact`、`recorded_at`、`valid_from`、`valid_to`を含む`Fact`です。

`iterFacts`で反復処理すると、ジェネレーターはページの境界を越えて各`Fact`レコードを個別に生成します。顧客の引っ越しシナリオでは、12月時点のレコードを反復処理すると、ユーザーが引っ越して今後の注文を 4 Harbour Road, Bristol に発送するよう要求したことを示す、id `c4433632-4f23-451d-b212-c98d7b38062b` の単一のアクティブな事実が生成されます。id `a48f9863-1fea-4eb3-ac72-c96a27f3ac83` の以前のリーズの住所は置き換えられたため、その`valid_to`タイムスタンプはブリストルの住所が有効になった時点で終了しました。`iterFacts`は選択された時点で有効なものだけを生成するため、古いリーズのレコードはアクティブなスナップショットには表示されません。

## エージェントでの活用方法

カスタマーサポートセッション中、エージェントは荷物の手配やアカウントのメンテナンスを実行する前に発送の詳細を確認する必要があります。構造化されていないチャットログを検査したり、同時並行の会話ターン中に一貫性のない状態に陥るリスクを冒したりする代わりに、エージェントは顧客に対して`iterFacts`を呼び出します。

`as_of`を設定することで、バックグラウンドでの受信更新が会話の途中で新しいメモを書き込んだとしても、エージェントは不変のスナップショットを参照できます。エージェントはカーソル文字列を追跡したりページネーションループを手動で処理したりすることなく、ジェネレーターを反復処理して現在のすべての制約を収集します。

5月に遡って注文がどこに発送されたかを確認するなど、エージェントが過去のコンテキストを必要とする場合、その過去の日付を`as_of`に渡すと代わりにリーズの住所が返されます。エージェントは誤った場所への商品の発送を回避し、レコードをスキップせず、カスタムの照合コードも必要としません。

## 試してみる

カスタマーサポートのやり取りにおける事実のインデックス作成は、https://dev-brain.ai-no-te.io/?ref=blog-support-agent-list で開始できます。
