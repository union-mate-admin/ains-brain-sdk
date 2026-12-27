---
title: "iterFactsで営業通話メモを一貫してページングする"
description: "AINS BrainでiterFactsとlistFactsを使用し、レコードのスキップや重複なしにエンドユーザーの現在の営業ファクトをページングする方法を説明します。"
slug: "sales-call-notes-list"
lang: "ja"
date: "2026-12-27"
topic: "sales-call-notes-list"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {"qiita":{"url":"https://qiita.com/union_mate/items/305694576bb553f2cf44","at":"2026-12-27"},"bluesky":{"url":"https://bsky.app/profile/did:plc:y7ch2bqtrdt7p2j6p2jv524u/post/3n5me4qwves2n","at":"2026-12-27"}}
---

## 古くなった連絡先メモ

営業担当者が今後の打ち合わせの準備をするためにアカウントレコードを開きます。2月には、主な連絡先はIT部門責任者のDana Leeであるとメモが記録されています。数か月後の9月に、別の営業通話が行われます。その会議から記録されたメモには、現在の主な連絡先はIT部門責任者のSam Ortizであると記載されています。

ソフトウェアが明確な時点の指定なしに複数のリクエストにわたってレコードを収集すると、読み取りの途中でデータが変化します。アカウントの主な連絡先が変更されました。アシスタントが担当者に古い連絡先の準備をさせたり、ページ間の反復処理中に新しいメモが追加されて重複したエントリを読み取ったりする可能性があります。複数の顧客ミーティングで収集された多くのメモがアカウントに含まれている場合、標準的なページを単に反復処理するツールでは、トラバーサル中にインデックスがずれて新しいファクトを見逃したり、直前に置き換えられた古い項目を読み取ったりするリスクがあります。営業担当者に正確に状況を伝えるには、アプリケーションが指定された瞬間の既知のファクトをトラバースする必要があります。

## 固定された時点での読み取り

AINS Brainはパブリックベータで動作し、東京リージョン（asia-northeast1）でエンドユーザーファクトのメモリストレージを提供します。retainを介したテキストの保存はプレビュー段階です。`retain`を通じてテキストが届くと、サービスは個別のファクトを保存し、それぞれが元の文と発言された日時に紐付けられます。同じ対象に関する新しいファクトは古いファクトを置き換え、古いファクトは履歴に残ります。Retainはファイル、画像、音声は保存せず、保存されたファクトが決して真実ではなかったと独自に判断することもありません。

過去の時点で何が真実であったかを読み取る機能もプレビュー段階です。ファクトリストに`as_of`パラメータを指定すると、現在把握されている情報に基づき、その時点で真実であったファクトが返されます。これには引っ越し前の古い住所や引っ越し後の新しい住所が含まれます。決して真実でなかったと判明したファクトは一切現れません。テストキーでは`occurred_at`が適用されないため、`as_of`はデモ人物の日付のみで応答します。

アカウントのすべてのファクトを読み取る際、`iterFacts`を使用すると、クエリを一貫したビューに固定しながら、非同期ジェネレータの背後でページネーションを処理します。読み取りがその単一の瞬間を参照するため、反復処理中に追加されたレコードによって結果リストがずれることはありません。これにより、ページの境界をまたいでファクトがスキップされたり重複したりするのを防ぎます。カーソルのメタデータや固定されたバッチへの直接アクセスが必要な場合、`listFacts`はカーソルトークンを含む個々のページを返します。

## TypeScript SDKによるファクトのページング

以下のコードは、営業通話の更新を保存し、特定の日付時点の`iterFacts`を使用してファクトをページングし、`listFacts`を使用してカーソルを直接検査します。

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function syncSalesNotes() {
  const userId = "account-usr-401";

  // Store the initial note from February
  const initialRetain = await brain.retain({
    user_id: userId,
    text: "Our main contact is Dana Lee, head of IT.",
    occurred_at: "2026-02-20T15:00:00Z",
  });

  // Store the update from September
  const updatedRetain = await brain.retain({
    user_id: userId,
    text: "Our main contact is now Sam Ortiz, head of IT.",
    occurred_at: "2026-09-01T15:00:00Z",
  });

  // Stream facts as they stood in May using iterFacts
  const historicalFacts: string[] = [];
  for await (const fact of brain.iterFacts(userId, {
    as_of: "2026-05-01T00:00:00Z",
    limit: 10,
  })) {
    historicalFacts.push(fact.fact);
  }

  // Fetch the current page directly with listFacts
  const page = await brain.listFacts(userId, {
    limit: 1,
  });

  return {
    storedFacts: initialRetain,
    supersededFacts: updatedRetain,
    historicalFacts,
    firstCurrentFact: page.facts[0]?.fact,
    nextCursor: page.next_cursor,
  };
}
```

## 返されるデータ

`listFacts`を呼び出すと、`as_of`、`facts`、`next_cursor`、`user_id`を含む`FactsResponse`が返されます。`facts`内の各要素には、`fact`、`id`、`recorded_at`、`valid_from`、`valid_to`が含まれます。

私たちの実行では、`listFacts`は`next_cursor`をnull、`user_id`を"account-usr-401"として返し、`id`が"dbab98df-45ff-4e50-9595-018ceeebdbe7"、`fact`が"Our main contact is now Sam Ortiz, head of IT."、`recorded_at`が"2026-12-10T06:21:11Z"である単一の現在のファクトエントリを含む配列を返しました。`as_of`を"2026-05-01T00:00:00Z"に設定してファクトを反復処理すると、`iterFacts`は`id`が"840a6d27-4e05-40ee-9cac-c01c6bf96f6d"、`fact`が"Our main contact is Dana Lee, head of IT."である履歴レコードを出力します。

## エージェントワークフロー内での利用

アウトリーチ通話や顧客ブリーフィングを開始する前に、アプリケーションは`iterFacts`を使用してファクトをクエリし、アカウントに関するすべての既知のコンテキストをロードします。順次ページングを行うことで、ワークフローは同時更新の影響を受けることなくすべての詳細を受け取ることができます。読み取りの途中で新しいメモが保存された場合でも、非同期ジェネレータはスナップショットの位置を維持し、ページ間でファクトが重複することはありません。

ワークフローで以前の四半期の合意事項や連絡先を確認する必要がある場合、`as_of`引数を指定すると、過去と現在のメモが意図せず混ざることなく、その時点の正確な状態が提供されます。営業アシスタントは、過去の会議中に存在していた正確なアカウント構造を再構築し、それを現在のファクトリストと比較して、担当者に向けて変更点を強調表示できます。

## 試してみる

無料のテストキーはカード不要で利用可能です。ライブキーはプリペイドクレジットを使用します。クライアントをセットアップし、アカウントレコードに対して`iterFacts`を実行してください：

https://dev-brain.ai-no-te.io/?ref=blog-sales-call-notes-list
