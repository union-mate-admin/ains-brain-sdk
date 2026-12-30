---
title: "サロン予約アシスタントにおける保留中の書き込みの処理"
description: "サロンの予約を保存する際に、AINS Brainで202の保留中の書き込みを処理し、その状態を待機する方法を学びます。"
slug: "handling-pending-salon-booking-writes"
lang: "ja"
date: "2026-12-30"
topic: "salon-booking-assistant-pending"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {"bluesky":{"url":"https://bsky.app/profile/did:plc:y7ch2bqtrdt7p2j6p2jv524u/post/3n5tvheoyug2b","at":"2026-12-30"}}
---

定期的な顧客がスケジュールを確認するためにサロンに連絡してきます。2月、その顧客は定期的なヘア予約が火曜日の午前9時であると伝えました。6か月後の8月、定期的なヘア予約が木曜日の午後2時に移動したため、顧客は再度連絡してきます。顧客が後で定期的なヘア予約がいつであるかを尋ねた際、適切な記憶処理を持たないアシスタントは変更の登録に失敗したり、古い枠を提案したりする可能性があります。

スケジュールの変更を追跡することは、[サロン予約アシスタント](https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant)にとって中心的なタスクです。ただし、実際のネットワーク呼び出しでは一時的な遅延が発生します。書き込み操作がすぐに確定せず、更新された木曜日の時間が正常に保存されたかどうか自動化されたアシスタントが確信を持てない状態になることがあります。推測したり、通知なく失敗したり、予約カレンダーを混乱させる可能性のある重複リクエストを送信したりする代わりに、アシスタントには非同期の結果を処理する明示的な方法が必要です。

## 書き込みが保留中になる理由

記憶の事実を保存する際、結果を時間内に確認できない場合、書き込みはリクエストIDを伴って202を返すことがあります。コードがすべての成功した呼び出しが保存された事実の確定リストを即座に返すと想定している場合、未確認の書き込みによってアプリケーションは何が起こったのか確信を持てなくなります。

冪等性キーなしでやみくもに再試行すると、二重登録が発生する可能性があります。Idempotency-Keyを送信し、再試行時に同じキーを送信した場合、書き込みは1回保存され、1回請求されます。キーはそれを送信したAPIキーに属します。別のAPIキーがその応答を再生することはありません。新しいキーは新しいリクエストです。さらに、未確認の書き込みが202応答を返した場合、それが確認中である間にその書き込みを再送信すると、キーの24時間が持続する間は202が返され続け、その経過後は最初のリクエストのstatus_urlとともに409 under_reviewが返されます。SDKはその409に対してUnderReviewErrorを発生させます。さらに、ステータスの読み取りは、結果が記録されるまでの間、202の後数分間404を返すことがあります。

## APIの考え方: リクエストステータスを待つ

202を返す書き込みを処理するために、AINS Brainは組み込みのメソッドとステータスエンドポイントを提供しています。このサービスはパブリックベータ版であり、東京リージョン（asia-northeast1）で運用されています。カードなしで無料のテストキーを利用でき、本番キーは前払いのクレジットを使用します。

`retain`への呼び出しが即時の完了ではなく保留中の結果を生成した場合、応答には`request_id`、`status`、`status_url`、および`message`が含まれます。`getRequest`を使用して結果を調査するか、`waitForRequest`を使用して操作が解決するまで待つことができます。どちらのメソッドも、バックグラウンドタスクが確定状態に達するまで確認します。ステータスの読み取りは、最終的に`stored`、`not_stored`、または`review`を報告します。

`isPending`をチェックすることでロジックが保護され、アプリケーションは確定した結果のフィールドを準備が整ったときにのみ読み取ることが保証されます。`isPending`がtrueの場合、コードは完了したretain操作のフィールドに直接アクセスしないことを認識し、結果が未確認のままである間の実行時エラーを回避します。

## 保留中のリクエストチェックの実装

以下は、サロンの予約更新を保持し、書き込みが保留中かどうかを検出し、SDKを使用してその最終ステータスを待つ方法を示すTypeScriptの例です。

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function recordSalonAppointment() {
  const userId = "user_salon_101";

  // 更新された予約枠を保持する
  const retainResult = await brain.retain(
    {
      user_id: userId,
      occurred_at: "2026-08-12T08:30:00Z",
      text: "My regular hair appointment moved to Thursdays at 2pm.",
    },
    {
      idempotencyKey: "salon-booking-move-2026-08-12",
    }
  );

  if (isPending(retainResult)) {
    // 書き込みの結果を時間内に確認できませんでした
    const pendingId = retainResult.request_id;

    // リクエストステータスが解決するのを待つ
    const finalStatus = await brain.waitForRequest(retainResult);
    const currentStatus = await brain.getRequest(pendingId);
    return finalStatus.status === "stored" ? currentStatus.status : finalStatus.status;
  } else {
    // 書き込みは即座に完了しました
    const factsCount = retainResult.facts.length;
    return factsCount > 0 ? "stored" : "not_stored";
  }
}
```

`retain`が直接完了すると、`already_stored`、`facts`、`superseded`、`units`、および`user_id`が返されます。202を返す場合、`retain`は`message`、`request_id`、`status`、および`status_url`を含む保留中オブジェクトを生成し、`waitForRequest`と`getRequest`は`at`、`charged`、`op`、`request_id`、および`status`を返します。

## アシスタントで保留中チェックを使用する

顧客に予約の更新を確認する前に、`retain`の戻り値を検査します。`isPending`がtrueと評価された場合、書き込みが破棄されたものとして扱わないでください。さらなる更新をスケジュールしたり、枠が確保されたことを顧客に伝えたりする前に、保留中の応答またはその`request_id`を`waitForRequest`に渡します。

`waitForRequest`が完了したら、`status`が`stored`であるかどうかを確認します。ステータスが`stored`の場合、顧客の新しい木曜日の枠が火曜日の枠を置き換えました。ステータスが`review`または`not_stored`の場合、アシスタントは二重予約をしたり、サロンの顧客に矛盾する情報を提供したりすることなく一時停止できます。即座の保存を想定するのではなくステータスを確認することで、サロンアシスタントはすべての会話にわたって予約記録の一貫性を保ちます。

## 試してみる

サロン予約ワークフローで保留中の書き込みを適切に処理します。登録して構築を開始してください: https://dev-brain.ai-no-te.io/?ref=blog-salon-booking-assistant-pending
