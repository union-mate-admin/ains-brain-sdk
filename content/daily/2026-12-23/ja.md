---
title: "AINS BrainのGrant機能によるカスタマーサポートアクセスの委任"
description: "AINS Brainのgrantを使用して、あるエンドユーザーが別のエンドユーザーの配送先住所をrecallし、即座にアクセス権を取り消す方法を学びます。"
slug: "support-agent-grants"
lang: "ja"
date: "2026-12-23"
topic: "support-agent-grants"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-23","differences":[]}
published: {"qiita":{"url":"https://qiita.com/union_mate/items/717eaa0afa4025600a60","at":"2026-12-23"},"bluesky":{"url":"https://bsky.app/profile/did:plc:y7ch2bqtrdt7p2j6p2jv524u/post/3n5cbr5732e2c","at":"2026-12-23"}}
---

## アカウント間にまたがる配送のジレンマ

カスタマーサポートのエージェントは、よくある課題に直面します。エンドユーザーが、パートナーや家族に自分の代わりに配送状況を確認させたいと望むケースです。2月、ある顧客がサポートに伝えます。「注文はLeedsの12 Elm Streetに発送してください。」7か月後の9月、その顧客は場所を変更します。「引っ越しました。これからはBristolの4 Harbour Roadに注文を発送してください。」

ここで、その顧客のパートナーがカスタマーサポートのエージェントに連絡し、配送待ちの荷物がどこへ向かっているかを確認しようとしたとします。顧客は引っ越しましたが、古いコピー情報に依存しているとサポートエージェントは以前の住所に発送してしまったり、パートナーのアカウントを直接確認した際には住所がまったく見つからなかったりします。レコード間の構造化された委任が存在しない場合、サポートエージェントは正当な問い合わせを拒絶するか、複数の顧客プロファイル間で手動のデータ複製を行うことになります。

## エージェントが共有で失敗する理由

カスタムのアプリケーションロジック内でマルチユーザーの委任を処理すると、セキュリティ上の抜け穴や古いデータ状態がしばしば発生します。開発者はユーザーレコード間で配送の詳細をコピーしたり、セッションを越えて生の識別子を共有したりすることがあります。プライマリ顧客が住所を変更したり権限を取り消そうとしたりしても、コピーされたデータはパートナーのプロファイル内にそのまま残ります。結果として、サポートエージェントは以前の住所に荷物を発送し続けます。

もう1つの失敗は、エージェントがユーザーコンテキストを取り違えたときに発生します。プライマリ顧客は管理権限やエクスポート権限を共有する意図は一切ありませんでしたが、アドホックな権限設定によってシステム全体にわたる広範な可視性が付与されてしまうことがよくあります。顧客が権限を取り消した場合でも、キャッシュされたトークンや複製されたレコードが存在すると、権限終了後もエージェントが機密性の高い住所情報を取得し続けることになります。

さらに、カスタムの共有ロジックではアクセス監査が見落とされがちです。サポートエージェントがセカンダリユーザーのために住所を読み取った際、アカウント所有者には、誰が詳細にアクセスしたのか、いつ照会が行われたのか、その認可がまだ有効であったのかについての明確なログが残りません。エージェントのアクションごとに個別の認可チェックを構築することは開発オーバーヘッドを増大させ、アクセスチェックが完全にスキップされる恐れのある障害点を生み出します。

## Memory APIのアプローチ

AINS BrainはAIエージェント向けにmemoryを提供し、各エンドユーザーの日付付きの事実を保存します。共有機能を使用すると、エンドユーザーは同一アカウントの別のエンドユーザーに対し、自身のmemory全体へのreadまたはread_writeアクセスを、オプションで指定日までの期限付きで付与（grant）できます。

Grantがアカウントをまたぐことはありません。never_true、delete、export、grantの管理といった機微な操作は、厳密に所有者にとどまります。加えて、grantはトピック単位ではなくmemory全体を対象とします。AINS-As-Userヘッダーは1人のエンドユーザーを指定します。空、空白、または複数回送信された場合、呼び出しは400で拒否されます。取り消しは即座に反映されます。認可されたユーザーが所有者の代理でアクションを実行する場合、コードはリクエストオプションを介してアシスタントのユーザーIDを提供し、grantのもとで行われたすべての呼び出しは所有者のために記録されます。

## TypeScriptによる実装

以下のコードは、所有者が住所の事実を保存し、セカンダリユーザーに読み取りアクセスをgrantし、そのgrantのもとで住所をrecallし、最後にgrantを取り消す手順を示しています。

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function manageSupportSharing() {
  const ownerId = "user-owner-123";
  const assistantUserId = "user-assistant-456";

  // Store the initial address
  const initialRetain = await brain.retain({
    user_id: ownerId,
    text: "Please ship my orders to 12 Elm Street, Leeds.",
    occurred_at: "2026-02-03T10:00:00Z",
  });

  // Store the updated address
  const updatedRetain = await brain.retain({
    user_id: ownerId,
    text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on.",
    occurred_at: "2026-09-14T10:00:00Z",
  });

  // Owner grants read access to another user
  const grant = await brain.createGrant(ownerId, {
    to_user_id: assistantUserId,
    scope: "read",
  });

  // The assistant recalls the current shipping address under the grant
  const recallResult = await brain.recall(
    {
      user_id: ownerId,
      query: "Where should my orders ship?",
    },
    {
      asUserId: assistantUserId,
    }
  );

  // Revoke the grant immediately
  const revoked = await brain.revokeGrant(ownerId, grant.grant_id);

  return {
    initialRetain,
    updatedRetain,
    grant,
    recallResult,
    revoked,
  };
}
```

## その効果

`createGrant`を実行すると、呼び出し側には割り当てられた`grant_id`、受取人の`to_user_id`、`"read"`に設定された付与`scope`、および`true`に設定された`live`を含む`Grant`オブジェクトが返されます。これにより、基盤となるmemoryエントリを複製することなく認可が確立されます。

認可されたユーザーを指す`asUserId`を指定して`brain.recall`を実行すると、所有者の最新の事実にアクセスし、更新されたBristolの場所を含む`RecallResult`を返します。この結果には、`user-owner-123`に設定された`user_id`、請求対象のクエリコストを示す`units`、そして単一のアクティブな事実「The user moved and requested orders be shipped to 4 Harbour Road, Bristol from now on.」を含む`facts`リストが含まれます。以前のLeedsの住所は自動的に置き換えられます。

`brain.revokeGrant`を呼び出すと、直ちに`live`が`false`になり、取り消しタイムスタンプを含む`revoked_at`を持った`Grant`オブジェクトが返されます。一度取り消されると、その`asUserId`を使用したそれ以降のrecall試行は即座に失敗し、不要な権限を残すことなくアクセスが綺麗に遮断されます。

## サポートエージェントでのGrantの活用

カスタマーサポートエージェントが、別の人物の配送について問い合わせるユーザーから連絡を受けた際、エージェントは有効なgrantが存在するかどうかを確認します。リクエストオプションで`asUserId`を渡すことで、エージェントはアカウント所有者が設定した境界線内でのみ完全に動作します。

Grantは個別のトピックではなくmemory全体を対象とするため、認可されたユーザーは、エージェントがプロファイル間でレコードを複製することなく、関連する日付付きコンテキストをrecallできます。アカウント所有者は完全な監視を維持できます。`asUserId`を使用して実行されたすべての操作は所有者のアクセスログの下に記録され、`brain.listAccess`を介して確認できます。

顧客が共有の取り消しを求めてサポートに連絡した場合、`revokeGrant`を呼び出すことで、カスタマーサポートプラットフォーム全体でそのアクセス権が即時に終了します。この設計により、取り消されたユーザーが非公開の住所を引き続き閲覧してしまったり、古い配送先情報がセカンダリアカウント内に残り続けたりするという、サポートにおける共通の落とし穴を防ぐことができます。

## 試してみる

AINS Brainは東京リージョン（asia-northeast1）にてパブリックベータで稼働中です。カード不要の無料テストキーが利用可能で、本番キーは前払いクレジットを使用します。開発者向けドキュメントを確認し、今すぐgrantをお試しください: https://dev-brain.ai-no-te.io/?ref=blog-support-agent-grants
