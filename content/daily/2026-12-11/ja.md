---
title: "カスタマーサポートの記憶：日時の付いた事実の保持と想起"
description: "TypeScriptのAINS Brain SDKを使用して、エンドユーザーの発言をタイムスタンプとともに保存し、回答となる事実を想起します。"
slug: "customer-support-store-and-recall-facts"
lang: "ja"
date: "2026-12-11"
topic: "support-agent-store-recall"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-11","differences":[]}
published: {}
---

## 配送先住所の問題

ある顧客が2月にサポートチャットへ「Please ship my orders to 12 Elm Street, Leeds.」という簡単な指示を送ってきます。サポートシステムはそのメッセージを記録します。数か月間は何事もなく進み、荷物は希望通りの場所に届きます。その年の後半の9月、顧客は更新を伝えるためにサポートチャットに戻ってきます。「I moved. Ship my orders to 4 Harbour Road, Bristol from now on.」その更新の直後に注文が行われます。

それにもかかわらず、システムは12 Elm Street, Leedsへ荷物を発送します。

明確な指示を出したにもかかわらず荷物が古い住所に送られたことに不満を抱き、顧客は再びサポートに連絡します。このシナリオは、自動化されたカスタマーサービスにおける典型的な障害を示しています。

## なぜエージェントは間違えるのか

顧客は引っ越しました。それなのにサポートエージェントは依然として古い住所へ発送します。会話ログが数か月または数年にわたって蓄積されると、自動化されたシステムはその記録内で矛盾する複数の記述に直面します。過去のチャットログには両方の住所が存在しています。

各記述がいつ発生したか、新しい記述が以前のものをどのように変更するかを追跡しない場合、エージェントは両方の文を現在有効な事実として扱います。単に先に記録されたという理由で以前の記録を先に見つけてしまう可能性や、両方の記述を同等の重みで扱う可能性があります。顧客の現在の状態をどちらの記述が反映しているかを自力で区別することはできません。9月の記述が2月の記述を置き換えるものであることを認識できないのです。

## APIのアイデア

AINS BrainはAIエージェント向けのメモリAPIです。このサービスはパブリックベータ（東京リージョン、asia-northeast1）で提供されています。アプリの各エンドユーザーに関する日時の付いた事実を保存します。

この状況には、retainとrecallという2つの主要な操作が対応します。どちらの機能もプレビュー版です。

retain操作（`POST /v1/memories`）は、1人のエンドユーザーのテキストを、元となった文言および発言された日時とともに事実として保存します。同じ事柄に関するより新しい事実は古い事実を置き換え、古い事実は履歴に残ります。ファイル、画像、音声は保存しません。保存された事実が最初から真実でなかったと自ら判断することはありません。

recall操作（`POST /v1/recall`）は、平易な言葉による質問に回答する事実を、一致度が高い順に、元の文、発言日時、およびその由来を説明する文とともに返します。回答の文章を作成するわけではなく、事実を返します。アクセスが許可されていない限り、エンドユーザー間をまたいで検索することはありません。

事実に日付を付与し、元のソース文言と紐付けることで、このAPIは過去の事実を履歴に残しながら、現時点で何が真実であるかの正確な状況を維持します。

## TypeScriptのコード例

`ains-brain` npmパッケージはサービスに直接接続します。クライアントを初期化し、ユーザーの両方の記述を保持し、注文の発送先を回答する事実を想起する方法は以下のとおりです。

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

// Store the initial delivery address from February
await brain.retain({
  user_id: "user-123",
  text: "Please ship my orders to 12 Elm Street, Leeds.",
  occurred_at: "2026-02-03T10:00:00Z"
});

// Store the updated delivery address from September
await brain.retain({
  user_id: "user-123",
  text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on.",
  occurred_at: "2026-09-14T10:00:00Z"
});

// Recall the active facts answering where orders should ship
const response = await brain.recall({
  user_id: "user-123",
  query: "Where should my orders ship?"
});

for (const item of response.facts) {
  // Print the recalled fact text and the sentence it originated from
  console.log(item.fact);
  console.log(item.source_text);
}
```

## エージェント内での使い方

これをエージェントのワークフローに組み込むには、チャットの対話中に入力メッセージを保存することと、タスクを実行する前に事実を想起することの2つのステップが必要です。

サポートチャットのやり取りが発生した際、エンドユーザーのテキストをタイムスタンプの`occurred_at`とともに`brain.retain`へ直接渡します。この例では、最初の呼び出しで次の事実が保存されます：「The user wants their orders shipped to 12 Elm Street, Leeds.」。顧客が9月に変更内容を送信したとき、`text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on."`および`occurred_at: "2026-09-14T10:00:00Z"`を指定して再び`brain.retain`を呼び出します。retainメソッドは新しい事実を保存します：「The user moved and requested orders be shipped to 4 Harbour Road, Bristol from now on.」。返される`superseded`配列の下には古い事実がリストされ、2月の住所が置き換えられたことが確認できます。

注文の発送や顧客からの問い合わせへの回答など、顧客の詳細情報を必要とするアクションを実行する際は、「Where should my orders ship?」のような質問とともに`brain.recall`を呼び出します。APIはそのユーザーに保存されている事実を検査します。古いデータを返す代わりに、`brain.recall`は4 Harbour Road, Bristolを指す有効な事実を出力します。`response.facts`内の返される各項目には、`fact`、`source_text`、`said_at`、`effective_from`、`why`を含む構造化されたプロパティが提供されます。`why`プロパティはその事実がどこから生じたかを説明する文を提供し、エージェントが特定の住所が選ばれた理由を監査できるようにします。

過去の特定の時点で何が有効であったかを知る必要がある場合、`brain.recall`は`as_of`タイムスタンプも受け入れます。例えば、`as_of: "2026-05-01T00:00:00Z"`を指定して`brain.recall`を呼び出すと、以前の事実である「The user wants their orders shipped to 12 Elm Street, Leeds.」が現れます。この機能により、現在の運用で発送ミスを起こすリスクを冒すことなく、サポート記録を時系列に沿って完全に追跡可能な状態に維持できます。

## 試してみる

AINS Brainはパブリックベータ（東京リージョン、asia-northeast1）で稼働中です。クレジットカード不要の無料テストキーが利用可能で、本番キーはプリペイドクレジットを使用します。詳細の確認と利用開始はこちら：https://dev-brain.ai-no-te.io/?ref=blog-support-agent-store-recall
