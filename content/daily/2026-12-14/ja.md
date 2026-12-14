---
title: "AINS Brainにおける商談メモとユーザー記憶の削除"
description: "AINS Brainでエンドユーザーの全事実、履歴、付与、アクセス記録を削除し、削除レシートを受け取る方法を解説します。"
slug: "sales-call-notes-delete-user-memory"
lang: "ja"
date: "2026-12-14"
topic: "sales-call-notes-delete"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-14","differences":[]}
published: {"bluesky":{"url":"https://bsky.app/profile/did:plc:y7ch2bqtrdt7p2j6p2jv524u/post/3n4lnqvodbq2t","at":"2026-12-14"}}
---

営業ワークフローにおいて、通話全体で正確な記録を維持することは不可欠です。営業担当者が時間の経過とともにアカウント詳細をメモしていくシナリオを考えてみましょう。2月に、あるアカウントの主幹担当者はIT部門責任者のDana Leeであると商談メモに記載されました。数か月後の9月、別の商談メモには主幹担当者がIT部門責任者のSam Ortizに変更されたと記録されます。

## 古い商談メモがもたらす問題

営業担当者が今後の打ち合わせに向けて準備を進める際、過去の非構造化テキストをクエリするアシスタントは容易に混乱する可能性があります。アカウントの主幹担当者は変わりました。アシスタントは依然として古い担当者に向けて営業担当者を準備させます。日付に基づいた理解がないまま過去のテキスト断片が並列して存在していると、アシスタントはSam OrtizではなくDana Leeを出力してしまう可能性があります。

さらに重要なのは、データライフサイクルイベントへの対処です。アカウントまたはエンドユーザーが自らの情報の完全な削除を要求したり、取引の成約やアカウントの解約に伴ってリードレコード全体をパージする必要が生じる場合があります。会話ログの断片が異なるテーブルや非構造化アーカイブに点在したままだと、アシスタントはもはや存在してはならない詳細を継続して参照する恐れがあります。異種システム間で独自のパージルーチンを構築すると、孤立した履歴エントリ、残存するアクセス権限、または不完全なユーザーレコードが取り残されがちです。

## Memory APIのアプローチ

AINS Brainは、各エンドユーザーに対して日付付きの事実を保存することでこれに対処します。各アカウントのデータはAPIによって他のすべてのアカウントから分離されて強制されます。各エンドユーザーの記憶は他のエンドユーザーから分離して保存されます。

新しい情報が届くと、イベントが発生した時期に基づいて古い事実を自動的に置き換えることができます。エンドユーザーを完全に削除するタイミングが来たら、AINS Brainは明確なメソッドを提供します: `deleteUser` です。この単一の呼び出しにより、そのエンドユーザーのすべての事実、履歴、付与、アクセス記録が削除され、レシートが返されます。これは無料で、残高が空であっても拒否されることはありません。

AINS Brainは現在、東京リージョン（asia-northeast1）でパブリックベータとして稼働しています。カード不要の無料テストキーが利用可能で、本番キーは前払いクレジットを使用します。

## TypeScriptによる実装

`ains-brain` npmパッケージを使用して、商談メモを保存し、現在の担当者を確認し、そのエンドユーザーの全記録を削除して、結果を確認する方法は以下の通りです。

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageSalesNotes() {
  const userId = "sales-lead-42";

  // Store the initial call note from February
  const firstNote = await brain.retain({
    user_id: userId,
    text: "Our main contact is Dana Lee, head of IT.",
    occurred_at: "2026-02-20T15:00:00Z",
  });
  console.log("First note facts:", firstNote.facts);

  // Store the updated call note from September
  const updateNote = await brain.retain({
    user_id: userId,
    text: "Our main contact is now Sam Ortiz, head of IT.",
    occurred_at: "2026-09-01T15:00:00Z",
  });
  console.log("Update note superseded:", updateNote.superseded);

  // Recall who the main contact is currently
  const currentContact = await brain.recall({
    user_id: userId,
    query: "Who is our main contact?",
  });
  console.log("Current contact:", currentContact.facts);

  // Delete everything for this end user
  const receipt = await brain.deleteUser(userId);
  console.log("Deletion confirmed:", receipt.deleted);

  // Confirm that facts are cleared
  const remainingFacts = await brain.listFacts(userId);
  console.log("Remaining facts count:", remainingFacts.facts.length);
}

manageSalesNotes();
```

## 結果の確認

2つ目の商談メモが保持された直後、クエリ「Who is our main contact?」を指定して `brain.recall` を呼び出すと、Dana Leeの古いエントリを置き換え、有効な担当者としてSam Ortizが `facts` に含まれる `RecallResponse` が返されます。

`brain.deleteUser(userId)` が実行されると、そのエンドユーザーに紐づくすべての保存状態がパージされ、フィールド `deleted`、`deleted_at`、`note`、`receipt_id`、`user_id` を含む `DeleteResponse` が返されます。このレスポンスでは、`deleted` は true であり、`user_id` は呼び出しに渡された識別子と一致します。

その削除に続いて `brain.listFacts(userId)` を呼び出すと、`facts` 配列が完全に空である `FactsResponse` が返されます。そのエンドユーザーに以前紐づいていたすべての事実、履歴レコード、付与、アクセスエントリが削除されています。

## エージェントでの活用方法

営業アシスタントにおいてこのワークフローを組み込むことで、ユーザーライフサイクルの境界を尊重しながら準備資料の正確性を維持できます:

1. 営業のやり取り中またはその後に、会話が発生したタイムスタンプとともに商談メモを `brain.retain` に送信します。サービスはエンドユーザーごとに事実を分離し、タイムラインの順序を追跡します。
2. 今後のミーティングに向けて営業担当者を準備させる際、`brain.recall` を使用して担当者に関する有効でアクティブな事実のみを取得します。これにより、リーダーシップが交代した際にアシスタントが古い担当者に向けて担当者を準備させる事態を防ぎます。
3. アカウントが解約された場合や、保存されているすべての記録の消去を求められた場合は、`brain.deleteUser` を呼び出します。削除が行われた証拠として、返された `receipt_id` をアプリケーションの監査ログに保持します。
4. `deleteUser` は無料であり、残高が空であっても拒否されないため、前払いクレジットに影響を与えることなく、アカウントの健全性維持オペレーションを任意の段階で確実に実行できます。

これらの呼び出しを通じて記憶操作を一元化することで、アシスタントは商談中の古い前提を回避し、アカウントライフサイクルが終了した際の完全なデータ削除に向けた予測可能でクリーンな経路を提供します。

## 試してみる

https://dev-brain.ai-no-te.io/?ref=blog-sales-call-notes-delete で無料のテストキーを取得し、商談メモとユーザー記憶の管理を開始してください。
