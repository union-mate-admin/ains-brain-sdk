---
title: "as_ofとテストキーを使用した過去のゲームNPC記憶のクエリ"
description: "AINS Brainのテストキーとas_of想起パラメータを使用して、ゲームNPCの過去のキャラクター状態を確認する方法を学びます。"
slug: "game-npc-memory-as-of-test-key"
lang: "ja"
date: "2026-12-20"
topic: "game-npc-memory-test-key"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-20","differences":[]}
published: {"qiita":{"url":"https://qiita.com/union_mate/items/ba98703c09e619d7c516","at":"2026-12-20"},"bluesky":{"url":"https://bsky.app/profile/did:plc:y7ch2bqtrdt7p2j6p2jv524u/post/3n52qeyazkc23","at":"2026-12-20"}}
---

## NPCの会話が非同期になるとき

プレイヤーは3月にレンジャーとしてキャラクターを作成します。数か月が経過し、クエストが完了し、8か月後の10月にプレイヤーはメイジへと切り替えます。プレイヤーが町の酒場を訪れると、NPCの店主が出迎えます。プレイヤーはクラスを変更しました。しかしNPCは依然としてレンジャーに対して話しかけています。

明示的な時間の記録がない場合、エージェントは最初に記録された状態に依存したり、競合する過去の発言を混同したりしがちです。物語の以前の章でそのキャラクターが誰であったかをNPCが理解する必要がある場合や、単に何が変わったかを把握する必要がある場合、静的な記録では不十分です。エージェントは、過去の役割と現在の役割を混同することなく、特定の時点に存在していた事実を想起する必要があります。

会話ロジックが時間的な境界のない生テキストのみに依存していると、長いクエスト進行を通じて微妙なエラーが発生します。装備を提供するNPCは、明示的な終了日なしに古い発言が残っているため、杖ではなく弓を勧めてしまうかもしれません。あるいは、開発者がプロファイルを完全に上書きした場合、NPCはその英雄がかつて古い森の遠征で弓術のスキルを振るっていたことを完全に忘れてしまいます。歴史的な事実を保持しながら現在の状況を正確に表現するには、事実を経時的に進化する記録として扱うシステムが必要です。

## Memory APIのアプローチ

AINS Brainは、各エンドユーザーに関する日付付きの事実を保存するメモリサービスとして動作します。2026-12-07に東京リージョン（asia-northeast1）でパブリックベータが開始されました。実稼働キーはプリペイドクレジットを使用しますが、カード登録不要の無料テストキーを利用できます。

テストキーが実際のデータに触れることはなく、課金されることもありません。代わりに、用意されたデモ人物を読み取り、専用の小さな作業領域に書き込みます。現在プレビュー中の`as_of`機能を使用すると、過去の日付において何が真実であったかをクエリできます。実稼働キーではカスタムの発生時刻が適用されますが、テストキーはデモ人物の事前定義された日付を使用して`as_of`クエリに応答します。これにより、実際のクレジットを消費する前に、過去の想起がどのように機能するかを確認できます。

すべての応答には、実稼働ストレージまたはサンドボックスストレージのどちらからの応答かを示すAINS-Environmentヘッダーが返されます。この分離により、開発中の実験が実際のプレイヤー記録を上書きしたり破損したりすることはありません。テストサンドボックスは初期開発の代替手段として機能し、データベースのプロビジョニングや支払い情報の入力をすることなく、事前設定されたプレイヤー履歴に対して会話フローをテストできます。

## キャラクタークラス履歴の確認

次のTypeScriptの例では、テストキーを使用してSDKを初期化し、現在の事実をクエリするリクエストと、2026年6月時点のキャラクター状態を検査するために`as_of`を使用するリクエストの2つの想起リクエストを実行します。

```ts
import { AinsBrain } from "ains-brain";

// Initialize the client with an environment test key
const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function checkCharacterMemory() {
  const playerId = "player-1024";

  // Recall what is currently true
  const currentResult = await brain.recall({
    user_id: playerId,
    query: "What class is my character?",
  });

  for (const item of currentResult.facts) {
    console.log(item.id);
    console.log(item.fact);
  }

  // Recall what was true on 2026-06-01T00:00:00Z
  const historicalResult = await brain.recall({
    user_id: playerId,
    query: "What class is my character?",
    as_of: "2026-06-01T00:00:00Z",
  });

  for (const item of historicalResult.facts) {
    console.log(item.id);
    console.log(item.fact);
  }
}

checkCharacterMemory();
```

## 想起が返す内容

`recall`メソッドは、`facts`、`units`、および`user_id`を含むオブジェクトを返します。`facts`内の想起された各項目には、`id`や`fact`などの識別子とともに保存されたテキストが含まれます。

`as_of`のない最初の呼び出しでは、クエリは現在の状態を返し、`units`は1、`user_id`は入力と一致し、`facts`には`id`が`8f9f979e-c4da-43cb-b2b3-ff7c2d7f2576`で、`fact`フィールドに「The user switched their character's class to mage.」と記載された項目が含まれます。

`as_of`が`2026-06-01T00:00:00Z`に設定された2回目の呼び出しでは、サービスはその以前の時点で何が真実であったかを回答します。返された`facts`配列には、`id`が`b86e0fbf-e1ea-4abc-980a-ae96a976e7f4`で、`fact`テキストに「The user's character class is ranger.」と記載された項目が含まれます。

これら2つの応答を比較することで、クラスの切り替えが発生した際に以前の事実が置き換えられたことがわかります。メモリサービスは両方の状態を保持し、指定された時点に基づいて関連するものを解決します。

## エージェントでの時間認識型メモリの使用

プレイヤーがNPCと対話するとき、エージェントは関連するコンテキストに対して想起クエリを実行します。対話が現在の状況に依存する場合、`as_of`を省略するとアクティブなクラスであるメイジが返されます。NPCはメイジ向けの会話でキャラクターを迎え、呪文を提案します。

回想シーンを実行したり、過去を振り返る会話を処理したり、6月に完了したクエストを評価したりする場合、対話ハンドラーはそのシーンの日付を`as_of`に指定します。想起の呼び出しにより、キャラクターがレンジャーであったという事実が返されます。NPCは、現在の呪文詠唱の役割と混同することなく、プレイヤーの過去の弓術の活躍について正確に言及できます。

開発者はこの区別を利用して、架空の進行の発生を防ぐこともできます。NPCが記録係や語り部として機能する場合、複数の時点をクエリして、春にレンジャーとして始まり秋までに呪文の使い手へと進化した旅人の全旅路を語り直すことができます。テストキーはサンドボックスからこれらのデモ事実を安全に返すため、実際のプレイヤーデータを接続する前にNPCの会話ロジックを完全に構築し検証できます。

## 試してみる

サンドボックスのデモ事実を確認するためのクレジットカード不要の無料テストキーを取得してください: https://dev-brain.ai-no-te.io/?ref=blog-game-npc-memory-test-key
