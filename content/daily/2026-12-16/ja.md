---
title: "クリニック予約アシスタントにおける202保留中書き込みの処理"
description: "AINS Brainを使用したクリニック予約アシスタントで、202保留中書き込みの結果を処理し、再試行前にリクエスト状況を確認します。"
slug: "clinic-booking-assistant-pending-writes"
lang: "ja"
date: "2026-12-16"
topic: "clinic-booking-assistant-pending"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-16","differences":[]}
published: {"qiita":{"url":"https://qiita.com/union_mate/items/0bea2708e7006584aa10","at":"2026-12-16"},"bluesky":{"url":"https://bsky.app/profile/did:plc:y7ch2bqtrdt7p2j6p2jv524u/post/3n4qomwbbnl24","at":"2026-12-16"}}
---

## 予約の変更

患者が2月にクリニックアシスタントへ連絡します。会話の中で患者は「定期的な予約は火曜日の午前9時です」と伝えます。アシスタントはそのメッセージを受け入れ、ユーザーのストレージに記録します。6か月後の8月、患者は「定期的な予約が木曜日の午後2時に変更になりました」と更新情報を伝えて再び連絡します。

時間の経過に伴う変化を追跡するメモリシステムがない場合、クリニックや予約アシスタントではよくある障害が発生します。患者の定期的な予約が変更されたにもかかわらず、アシスタントが古い枠を案内し続けてしまうことです。予約システムは過去のメモを参照し、年初の予約時間を確認して、矛盾した空き枠を案内したり、火曜日に予約を入れようとしたりします。これを防ぐために、アシスタントは後続の質問が正しい曜日に解決されるよう、時系列に沿った事実を記録する必要があります。

## 書き込みが202を返す理由

アプリケーションが更新された予約情報をストレージに送信する際、ネットワークや内部処理がクライアントのタイムアウト制限よりも長くなる場合があります。接続を無期限に維持したり、説明なしに失敗させたりする代わりに、書き込みの結果を時間内に確認できない場合、APIはrequest_idとともに202を返します。

これが発生した際、開発者は最初の試行を追跡せずに、同一の書き込みを直ちに再実行してしまうミスを犯しがちです。むやみに再試行を送信すると、競合状態や不要な重複操作が生じる可能性があります。AINS Brainでは、書き込み操作が202を返した場合、GET /v1/requests/{request_id} がstored、not_stored、またはreviewを返します。

ステータスの読み取りは、結果が記録されるまで、202が返された後の数分間404を返すことがあります。この動作のため、`waitForRequest` でポーリングするか `getRequest` で検査することで、コードはリクエストが正常に確定するのを待つことができます。さらに、Idempotency-Keyを送信することで、再試行時に同じキーを送信した場合でも、書き込みが一度だけ保存され、一度だけ課金されることが保証されます。Idempotency-Keyはそれを送信したAPIキーに紐づいており、別のAPIキーがその応答を再利用することはありません。

retainがreview扱いになった場合、キーの24時間が継続している間はreview中の再送信に対して202が返され、その後は最初のリクエストのstatus_urlとともに409 under_reviewが返されます。SDKはその409に対してUnderReviewErrorを発生させます。

## リクエストステータスの待機

AINS Brainは東京リージョン (asia-northeast1) でパブリックベータとして稼働しています。カード不要の無料テストキーが利用可能で、ライブキーは前払いクレジットを使用します。

以下のTypeScriptコードは、新しい予約更新の送信、書き込みが202を返したかどうかの検出、そのステータスの待機、および最新の予約日時の取得を示しています。

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

// Retain the updated appointment time
const retainResponse = await brain.retain({
  occurred_at: "2026-08-12T08:30:00Z",
  text: "My regular appointment moved to Thursdays at 2pm.",
  user_id: "clinic",
});

if (isPending(retainResponse)) {
  // Wait for the request status when the write answers 202
  const requestStatus = await brain.waitForRequest(retainResponse);
  console.log(requestStatus.status);
  console.log(requestStatus.charged);
} else {
  console.log(retainResponse.facts);
}

// Query the current regular appointment
const recallResponse = await brain.recall({
  query: "When is my regular appointment?",
  user_id: "clinic",
});

console.log(recallResponse.facts);
```

`retain` が未確認の結果に遭遇すると、message、request_id、status、およびstatus_urlフィールドを含む保留中レスポンスオブジェクトを返します。このオブジェクトを `brain.waitForRequest` に渡すと、確定するまでリクエストステータスがポーリングされ、at、charged、op、request_id、およびstatusフィールドを持つリクエストステータスレスポンスへと解決されます。書き込みが正常に完了すると、statusフィールドはstoredを返します。

書き込みが確定した後、「When is my regular appointment?」というクエリで `brain.recall` を呼び出すと、facts、units、およびuser_idを含むrecallレスポンスが返されます。facts配列には、fact「The user's regular appointment moved to Thursdays at 2pm.」を持つ想起された事実が含まれ、2月からの以前の予約の事実は上書きされます。

## アシスタントでの活用方法

クリニックの予約ワークフローでは、会話は患者のリクエストの収集とクリニックデータベースに対するアクションの確認が交互に行われます。患者が定期的な日時の変更を伝えたときはいつでも、対応するタイムスタンプとユーザー識別子とともに、その内容を直接 `brain.retain` に渡してください。

書き込みが即時結果を返したか、それとも保留ステータスを返したかを、常に `isPending` を使用して確認してください。`isPending` がtrueを返す場合、アプリケーションは `brain.waitForRequest` を呼び出すか、後で `brain.getRequest` 経由でステータスを検査できます。この手順により、アシスタントが患者への確認メッセージを生成する前に、データベースの状態が確定していることが保証されます。

アシスタントが過去の状態を再構築する必要がある場合（たとえば4月にどの予約枠が有効だったかを確認する場合など）、4月のような過去の日付に設定した `as_of` を `brain.recall` に渡すことができます。その状況では、メモリは木曜日ではなく火曜日を反映し、その時点のスケジュールの過去の実態と一致します。現在の空き状況を問い合わせた場合、メモリは木曜日を反映します。

保留中の書き込みが確定するのを待ち、安全なべき等性キーを通じて再試行を管理することで、アシスタントはスケジュールのズレを排除し、定期的な予約の正確さを保ちます。

## 試してみる

https://dev-brain.ai-no-te.io/?ref=blog-clinic-booking-assistant-pending で保留中の書き込みステータス確認と日付付きクリニックメモリのテストを開始してください。
