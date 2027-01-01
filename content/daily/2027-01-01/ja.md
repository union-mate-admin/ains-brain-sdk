---
title: "サロン予約アシスタントにおける共有メモリアクセスの監査"
description: "AINS Brain SDKを使用し、サロン予約アシスタントでユーザー間のメモリアクセスを許可し、その許可に基づいて行われたすべての呼び出しを検査する方法を学びます。"
slug: "audit-shared-memory-salon-booking"
lang: "ja"
date: "2027-01-01"
topic: "salon-booking-assistant-access"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {"qiita":{"url":"https://qiita.com/union_mate/items/6915422738022d85eb5e","at":"2027-01-01"},"bluesky":{"url":"https://bsky.app/profile/did:plc:y7ch2bqtrdt7p2j6p2jv524u/post/3n5ywj4356f2q","at":"2027-01-01"}}
---

顧客がサロンに電話して定期的なヘアスタイリングのセッションを手配します。2月に、その顧客は定期的な予約を火曜日の9amに登録しました。6か月後の8月に、定期予約は木曜日の2pmに変更されました。別の人物がその顧客の代理としてスケジュールを確認したり予約を変更したりするために電話をかけた際、ソフトウェアが古い枠を確認したり誤った顧客に対して予約を行ったりすると、混乱が容易に発生します。

## 共有サロンスケジュールにおける課題

忙しいサロン環境では、ある人物が別の家族や同僚の予約を調整することがよくあります。個人アシスタントが雇用主のためにスタイリングセッションを手配したり、配偶者がパートナーのために定期的なトリミングを予約したりすることがあります。2人の別々の人物がサロンシステムと対話すると、変更が失われる可能性があります。顧客の定期予約は移動したにもかかわらず、共有メモリを持たないアシスタントは依然として古い枠を案内してしまいます。

正確に調整を行うには、顧客の代理として行動するアシスタントがその顧客のメモリへの認可されたアクセス権を持つ必要があります。アシスタントが定期予約について尋ねた際、システムは同期がずれる孤立したメモを保持するのではなく、プライマリ顧客の保存された事実を読み取る必要があります。しかし、サロンの管理者や顧客も透明性を求めています。誰がスケジュールにアクセスしたか、いつアクセスしたか、そして委譲された権限のもとでどのようなアクションが実行されたかを知る必要があります。監査証跡がなければ、サロンも顧客も誰が予約をずらしたのか、あるいはプライベートな来店希望を閲覧したのかを確認できません。

## AINS Brainにおける委譲アクセスと監査証跡

AINS Brainは、付与（grant）によるエンドユーザー間の共有を通じてこのシナリオに対処します。エンドユーザーは、同一アカウントの別のエンドユーザーに対して、自身のメモリ全体へのreadまたはread_writeアクセスを、任意で特定の日時まで付与できます。付与のもとで行われたすべての呼び出しはオーナーのために記録されます。このフローの詳細は[salon booking assistant guide](https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant)で確認できます。

付与の動作には明確な境界があります。付与がアカウントをまたぐことはありません。never_true、deleteUser、exportUser、および付与の管理機能はオーナーの手元に残ります。付与はトピックではなくメモリ全体を対象とします。部分的なトピック共有は既知のギャップです。さらに、AINS-As-Userヘッダーは1人のエンドユーザーを指定します。空、空白、または複数回送信された場合、呼び出しは400で拒否されます。

付与されたユーザーがアクションを実行すると、サービスはそれらの呼び出しをメモリオーナーのために記録します。オーナーはアクセス一覧取得メソッドを通じて、ユーザーの付与のもとで他のユーザーが行ったすべての呼び出しを新しい順に一覧表示できます。権限を削除する必要がある場合、取り消しは即座に有効になり、それ以降のすべての呼び出しを直ちに停止します。

## TypeScriptでの付与とアクセス確認の実装

次の例は、ains-brainパッケージを使用して2人のエンドユーザー間で委譲アクセスを設定し、記録された操作を確認する方法を示しています。

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageSalonGrants() {
  const ownerUserId = "client_456";
  const delegateUserId = "assistant_789";

  // Grant read and write access to the assistant
  const grant = await brain.createGrant(ownerUserId, {
    to_user_id: delegateUserId,
    scope: "read_write",
  });

  // Inspect access records for the owner memory
  const accessLog = await brain.listAccess(ownerUserId, {
    limit: 10,
  });

  return { grant, accessLog };
}

manageSalonGrants();
```

createGrantの呼び出しは、created_at、expires_at、grant_id、live、revoked_at、scope、およびto_user_idを含むGrantオブジェクトを返します。listAccessの呼び出しは、オーナーの付与のもとで他のユーザーによって行われた記録済み操作を含むAccessRecordオブジェクトを返します。

## アシスタントでアクセスログを活用する方法

これをサロン予約フローに組み込む作業は、顧客がアシスタントに権限を委譲することから始まります。サロンシステムは、read_writeやreadなどの適切なスコープを指定して`createGrant`を開始します。有効化されると、アシスタントは定期的なヘア予約がいつであるかを問い合わせることができ、システムは廃止された火曜日の枠ではなく更新された木曜日の枠を取得します。

アシスタントがオーナーの代理としてrecallまたはretainアクションを実行するたびに、サービスはasUserIdを使用して呼び出しごとのリクエストオプションにアシスタントの識別子を渡します。サービスは、オーナーからその特定の代理人へのアクティブな付与が存在することを検証します。その付与のもとで実行されたすべての呼び出しは、オーナーのログに直接記録されます。

`listAccess`を呼び出すことで、プライマリ顧客に即座に監査ログが提供されます。予約が予期せず変更された場合でも、オーナーは付与のもとで他のユーザーが行ったすべての呼び出しを新しい順に確認できます。問題が発生した場合や関係が終了した場合は、`revokeGrant`を呼び出すことで委譲されたアクセスが直ちに対象となり、その付与に基づくそれ以降のアクションをすべて防止します。

## 試してみる

AINS Brainは東京リージョン（asia-northeast1）でパブリックベータとして稼働しています。無料のテストキーはカードなしで利用可能であり、本番キーはプリペイドクレジットを使用します。https://dev-brain.ai-no-te.io/?ref=blog-salon-booking-assistant-access にアクセスして、サロン予約アシスタントを設定してください。
