---
title: "クリニック予約アシスタントのメモリ付与の監査"
description: "クリニック予約アシスタントのメモリへのアクセスを付与し、ユーザーの付与に基づいて他のユーザーが行ったすべての呼び出しを新しい順に一覧表示する方法を学びます。"
slug: "clinic-booking-assistant-access-audit"
lang: "ja"
date: "2026-12-22"
topic: "clinic-booking-assistant-access"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"fail","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["facts: field name not in the API spec or SDK: delegate_user"]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-22","differences":[]}
published: {}
---

## クリニックアシスタントにおける予約の変更

患者が2月に進行中のスケジュールを持ってクリニック予約アシスタントに連絡します。定期検診は火曜日の午前9時に行われます。6か月後の8月、患者はその定期的な診察を木曜日の午後2時に変更します。

クリニックアシスタントが予約を処理する際、他の人が患者のスケジュールに関与すると複雑な問題が生じます。例えば、家族やケアコーディネーターが診察時間を確認したり、患者に代わって調整を依頼したりする場合があります。アシスタントが権限を適切に処理できないと、ユーザー間でデータが露出したり、変更の時系列が混乱したりする危険性があります。患者の定期的な予約が変更されたにもかかわらず、アシスタントが古い時間枠を案内し続けたり、別の患者に対して予約が行われたりすると、信頼は即座に崩壊します。さらに悪いことに、厳格な監査履歴がなければ、患者は誰が自分のスケジュールを確認したか、どの問い合わせが実行されたか、または委任されたアクセスがいつ発生したかを検証できません。

## アクセスの委任と呼び出しの追跡

AINS Brainは、各エンドユーザーの日付付きファクトを保存することでアシスタントにメモリを提供します。また、明示的な付与を通じてユーザー間の可視性も解決します。付与を使用すると、エンドユーザーは同じアカウントの別のエンドユーザーに対し、メモリ全体へのreadまたはread_writeアクセスを、必要に応じて特定の日付まで付与できます。付与はトピックではなくメモリ全体を対象とし、アカウントを越えることはありません。never_true、delete、export、付与の管理などの重要な操作は所有者の手元に残ります。

権限を与えられたユーザーが所有者に代わって操作を実行する場合、リクエストはリクエストオプションで`asUserId`を使用して委任先を指定します。この値は基盤となるヘッダーに対応します。ヘッダーが空、空白、または複数回送信された場合、呼び出しは400で拒否されます。設定されると、付与に基づいて行われたすべての呼び出しが所有者向けに記録されます。所有者は、GET /v1/users/{user_id}/accessで、またはSDKの`listAccess`を呼び出すことで、このアクティビティを検査できます。この呼び出しは、ユーザーの付与に基づいて行われた呼び出しの記録を新しい順に取得します。取り消しは即座に有効になり、それ以降の委任された呼び出しを直ちに停止します。

## 付与とアクセス検査の実装

次のTypeScriptの例は、予約のファクトを保存し、付与を発行し、患者に代わってスケジュールを照会し、アクセスの監査記録を取得する方法を示しています。

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

// 2月に最初の予約ファクトを保存
const initial = await brain.retain({
  user_id: "clinic",
  text: "My regular appointment is on Tuesdays at 9am.",
  occurred_at: "2026-02-05T08:30:00Z",
});

// 8か月後の8月に変更を保存
const updated = await brain.retain({
  user_id: "clinic",
  text: "My regular appointment moved to Thursdays at 2pm.",
  occurred_at: "2026-08-12T08:30:00Z",
});

// 同じアカウントの別のユーザーに対してread付与を作成
const grant = await brain.createGrant("clinic", {
  to_user_id: "delegate_user",
  scope: "read",
});

// 所有者に代わって現在の予約を照会
const recallResult = await brain.recall(
  {
    user_id: "clinic",
    query: "When is my regular appointment?",
  },
  {
    asUserId: "delegate_user",
  }
);

// 所有者の付与に基づいて行われたすべての呼び出しを取得
const accessHistory = await brain.listAccess("clinic", {
  limit: 10,
});

const grantId = grant.grant_id;
const facts = recallResult.facts;
const totalUnits = recallResult.units;
```

## 結果の記録

付与が作成された直後、`brain.createGrant`は、割り当てられた`grant_id`、`created_at`、`expires_at`、`live`、`revoked_at`、`scope`、および`to_user_id`を含む`GrantInfo`オブジェクトに解決されます。有効に設定されている場合、`live`はtrueになります。

委任先が`asUserId`を使用して予約を思い出すと、`brain.recall`は`facts`、`units`、および`user_id`を含む`RecallResponse`を返します。`facts`内では、各`RecalledFact`エントリに`id`、`fact`、`valid_from`、`valid_to`、`effective_from`、`recorded_at`、`said_at`、`source_text`、`status`、および`why`が含まれます。この問い合わせに対して返されるファクトには、id `5ac90f6d-6086-48cc-8142-f5d6ec6759ad`が含まれており、ユーザーの定期的な予約が木曜日の午後2時に変更されたことを示すファクト文字列が含まれています。id `9019ebe8-2b9d-4c07-9b17-9fe37776119e`の以前のファクトは置き換えられました。

最後に、`brain.listAccess`の呼び出しによって`AccessRecord`の下にある監査記録が返されます。これには、ユーザーの付与に基づいて他のユーザーが行ったすべての呼び出しが新しい順に一覧表示されます。これにより、委任先が予約データをいつ呼び出したかが正確に確認できます。

## アシスタントへの統合

メモリの付与をクリニック予約アシスタントのワークフローにスムーズに統合するには、次の設計手法を検討してください。

1. 明示的な付与を発行します。エンドユーザーがアシスタントや他の人物に自分のスケジュールとの対話を許可する場合、`read`または`read_write`を指定して`brain.createGrant`を呼び出します。付与はトピックではなくメモリ全体を対象とし、同じアカウント内に留まる点に留意してください。

2. 常に委任先を特定します。所有者に代わってアクションを実行する場合は、リクエストオプションで`asUserId`を指定します。適切なスコープの有効な付与が存在している必要があり、そうでない場合、呼び出しは失敗します。空、空白、または重複したヘッダーはサービスがリクエストを400で拒否する原因となるため、アプリケーションが空や空白の委任先識別子を送信しないようにしてください。

3. 所有者への透明性を提供します。`brain.listAccess`を使用して、誰が記録にアクセスしたかを患者に示します。呼び出しは新しい順に一覧表示されるため、所有者は受信した問い合わせや変更を監査して、予期しないアクティビティを検出できます。

4. 予約が終了した時点でアクセスを終了します。介護者や外部アシスタントがタスクを完了したら、`brain.revokeGrant`を呼び出します。取り消しは即座に有効になり、それ以降の委任された読み取りや書き込みから患者のメモリを保護します。

## 試してみる

AINS Brainは東京リージョン（asia-northeast1）でパブリックベータとして稼働しています。無料のテストキーはカードなしで利用でき、商用キーはプリペイドクレジットを使用します。開発者ポータルを確認し、https://dev-brain.ai-no-te.io/?ref=blog-clinic-booking-assistant-access でAPIキーを取得してください。
