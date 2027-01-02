---
title: "サロンアシスタント向けに過去日時点の事実を想起する"
description: "AINS Brainを使用して、日付付きのサロン予約を保存し、現在正しいことと並行して過去の一時点で正しかったことを想起します。"
slug: "salon-booking-assistant-as-of"
lang: "ja"
date: "2027-01-02"
topic: "salon-booking-assistant-as-of"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {"bluesky":{"url":"https://bsky.app/profile/did:plc:y7ch2bqtrdt7p2j6p2jv524u/post/3n63w6mohwf2q","at":"2027-01-02"}}
---

常連客がサロンで定期的な予約を入れます。2月、彼女はアシスタントに、定期的なヘアカットの予約は火曜日の午前9時であると伝えます。6か月後の8月、彼女の個人的な予定が変わり、定期的な予約が木曜日の午後2時に移動したことをサロンスタッフに知らせます。その後、4月に予約された予約に関して質問が生じます。最新のメッセージのみを記憶しているか、時系列を混同しているアシスタントは、過去の予約を現在の取り決めに照らし合わせて評価したり、春の間にどの枠が有効であったかについて混乱したりします。

## The Memory Problem

顧客がルーチンを変更すると、単純なキー・バリューストアやチャット履歴は破綻しがちです。顧客の定期予約は移動しました。アシスタントは依然として古い枠を案内するか、あるいは過去のすべての会話において新しい枠が常にアクティブな希望であったとみなします。サロンスタッフが4月に予約が火曜日に入れられた理由を振り返る際、現在の記録と照合するとその4月の予約が誤っているように見えます。自動化されたサービスが、今日正しいことは常に正しかったと仮定すると、訪問が別の顧客向けに予約されたと判断してしまう可能性があります。

時間的な認識がない場合、記憶の記録は以前の現実を上書きするか、別々の期間にアクティブであった2つの異なる事実を混同します。更新されて無効になった事実を破棄すると、以前の決定を監査できなくなります。一方で、時間的な境界なしにすべての発言を保持すると、データベース内で2つの矛盾する希望が並んで現れたときに混乱が生じます。

## How as_of Works

このライフサイクルを管理するために、AINS Brainは日付付きの事実を通じてイベントがいつ発生したかを追跡します。`as_of`機能はプレビュー段階です。想起クエリに`as_of`を渡すと、APIは現在知られている情報に基づき、その過去の日付時点で正しかった事実を回答します。変更前には古い枠が現れ、変更後には新しい枠が現れます。一度も真実でなかったと判明した事実は一切現れません。`as_of`を省略すると、クエリは現在正しいことを返します。

想起機能自体もプレビュー段階です。呼び出されると、平易な言葉で質問に答える事実を最も近い一致から順に返し、それぞれに発言された日時、その出所に関する説明文、そしてそのメッセージに誤りとして修正された発言が含まれていない限りそのソース文が付属します。テストキーには既知の制約が存在します。occurred_atは適用されないため、as_ofはデモ人物の日付でのみ回答します。

このシナリオの背景情報の詳細については、[Salon booking assistant documentation](https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant)をご覧ください。

## TypeScript Implementation

以下のコードは、正確な過去の日付とともに2つの連続する予約更新を保存し、4月に正しかったことを照会し、現在正しかったことを照会する例を示しています。

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageAppointments() {
  const userId = "client_482";

  // Store the original appointment set in February
  const firstRetain = await brain.retain({
    user_id: userId,
    text: "My regular hair appointment is on Tuesdays at 9am.",
    occurred_at: "2026-02-05T08:30:00Z",
  });

  if (isPending(firstRetain)) {
    console.log(firstRetain.message);
  } else {
    console.log(firstRetain.facts);
    console.log(firstRetain.units);
  }

  // Store the updated appointment moved in August
  const secondRetain = await brain.retain({
    user_id: userId,
    text: "My regular hair appointment moved to Thursdays at 2pm.",
    occurred_at: "2026-08-12T08:30:00Z",
  });

  if (isPending(secondRetain)) {
    console.log(secondRetain.message);
  } else {
    console.log(secondRetain.superseded);
    console.log(secondRetain.user_id);
  }

  // Recall facts as they stood in April
  const pastRecall = await brain.recall({
    user_id: userId,
    query: "When is my regular hair appointment?",
    as_of: "2026-04-01T00:00:00Z",
  });

  for (const item of pastRecall.facts) {
    console.log(item.fact);
    console.log(item.said_at);
    console.log(item.why);
    console.log(item.source_text);
  }

  // Recall facts as they stand currently
  const currentRecall = await brain.recall({
    user_id: userId,
    query: "When is my regular hair appointment?",
  });

  for (const item of currentRecall.facts) {
    console.log(item.fact);
    console.log(item.effective_from);
    console.log(item.recorded_at);
  }
}

manageAppointments();
```

枠を更新する際、`firstRetain`の呼び出しは`facts`や`units`などのフィールドを返し、`secondRetain`は`superseded`および`user_id`を設定します。`pastRecall`の応答は、`said_at`、`why`、`source_text`などのメタデータとともに火曜日の時間帯に一致する`facts`を返し、一方で`currentRecall`は更新された木曜日の枠を含む`facts`を、その`effective_from`および`recorded_at`の値とともに返します。

## Using Recalled Facts in an Assistant

AINS Brainは回答を作成するのではなく、事実を返します。また、アクセス権を付与されていない限り、エンドユーザー間をまたいで検索することもありません。着信した会話を処理する際、アプリケーションは顧客の質問を想起エンドポイントに渡します。ユーザーが今後のセッションについて尋ねた場合は、現在の状態を受け取るために過去の時間を指定せずに想起を実行します。対話が以前の日付に関するものである場合や、過去のスケジュールの競合を確認する必要がある場合は、その特定の時間に設定された`as_of`を指定します。

事実が届いたら、アプリケーションロジックはそれらを会話ハンドラーに渡します。返された各レコードには詳細がいつ確立されたかに関する検証可能なデータが含まれているため、アシスタントは誤った変更や無効化された取り決めに基づいた訪問のスケジュールを回避できます。`why`と`source_text`を検査することにより、サービスはカレンダーの変更を確認する前に取り決めの出所を検証できます。これにより、顧客の過去の履歴を尊重しながら、業務の継続性を保護します。

## Try it

AINS Brainは2026-12-07に開始され、東京リージョン（asia-northeast1）でパブリックベータとして稼働しています。無料のテストキーはカードなしで利用可能であり、本番キーはプリペイドクレジットを使用します。開発者コンソールを探索し、https://dev-brain.ai-no-te.io/?ref=blog-salon-booking-assistant-as-of で記憶機能をお試しください。
