---
title: "商談メモ: 日付付きで顧客アカウントの事実を保存・想起する"
description: "AINS Brainで日付付きの商談メモを保存し、原文を維持したまま平易な質問に対して事実を想起します。"
slug: "sales-call-notes-store-recall"
lang: "ja"
date: "2026-12-19"
topic: "sales-call-notes-store-recall"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-19","differences":[]}
published: {"bluesky":{"url":"https://bsky.app/profile/did:plc:y7ch2bqtrdt7p2j6p2jv524u/post/3n4y7xbxpqn23","at":"2026-12-19"}}
---

## 古くなった顧客アカウントの事実

営業担当者が、重要顧客アカウントとの次回のミーティングに向けて準備を進めています。年の初めの2月、定期レビューの場でアカウント担当者が発言し、主要な連絡先はIT部門責任者のDana Leeであると伝えました。数ヶ月が経過しました。年の後半である9月、別の電話対応の中で顧客から人事の更新情報が共有されました。現在の主要連絡先はIT部門責任者のSam Ortizである、という内容です。

フォローアップの会話の直前に、担当者が概要を把握しようと自動アシスタントに頼ると、アシスタントは以前のメモから古い詳細を引き出してしまいます。アカウントの主要連絡先は変更されました。それにもかかわらず、アシスタントは以前の担当者向けに営業担当者の準備を進めてしまいます。

この不具合は、通話メモや更新情報を日付のないナラティブの断片としてシステムが扱うときに発生します。個別の事実に直接紐付くタイムスタンプがなければ、ソフトウェアはどのメモが現在の実態を表し、どれが過去のものかを判別できません。担当者は誤った名前を準備した状態で議論に臨むことになります。

## APIのアイデア

AINS Brainは、各エンドユーザーに関する日付付きの事実を保存するAIエージェント向けメモリAPIを提供することで、この課題に対処します。東京リージョン（asia-northeast1）からパブリックベータで利用可能であり、時間の経過に伴う事実の保存と取得のために設計された個別メソッドを公開しています。`retain`機能はプレビュー段階であり、`recall`機能もプレビュー段階です。

POST /v1/memories は、1人のエンドユーザーに関するテキストを事実として保存し、それぞれに元の文と発言された日時を含めます。同じ対象に関する新しい事実は古い事実を置き換え、古い事実は履歴に残ります。ファイル、画像、音声は保存しません。保存された事実が一度も真実でなかったと自律的に判断することはありません。

POST /v1/recall は、平易な言葉による質問に回答する事実を、最も近い一致から順に返します。各事実にはソース文、発言日時、どこから得られたかの文が含まれます。回答文を作成するのではなく、事実を返します。アクセス権が付与されていない限り、エンドユーザーをまたいで検索することはありません。

システムがすべての観察記録のタイムラインを追跡するため、アプリケーションは現在何が真実であるかについて平易な質問を行ったり、`as_of`パラメータを使用して過去の任意の時点におけるアカウントの状態を確認したりできます。

## TypeScript実装

公式の`ains-brain` npmパッケージを使用してAPIと連携できます。クライアントの初期化には、APIキーとオプションの設定項目を指定します。この例では、2月に記録されたメモを保存し、9月に記録された更新メモを保存した後、2つのクエリを実行します。1つは現在の事実に対するクエリ、もう1つは5月時点の過去の事実に対するクエリです。

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

// 2月の通話からの初期メモを保存
const firstNote = await brain.retain({
  user_id: "sales",
  text: "Our main contact is Dana Lee, head of IT.",
  occurred_at: "2026-02-20T15:00:00Z",
});

// 9月の通話からの更新メモを保存
const secondNote = await brain.retain({
  user_id: "sales",
  text: "Our main contact is now Sam Ortiz, head of IT.",
  occurred_at: "2026-09-01T15:00:00Z",
});

// アカウントのアクティブな連絡先を想起
const currentRecall = await brain.recall({
  user_id: "sales",
  query: "Who is our main contact?",
});

// 5月時点の連絡先を想起
const pastRecall = await brain.recall({
  user_id: "sales",
  query: "Who is our main contact?",
  as_of: "2026-05-01T00:00:00Z",
});

console.log(secondNote);
console.log(currentRecall.facts[0].fact);
console.log(pastRecall.facts[0].fact);
```

## 効果

更新された記述を保存すると、2つ目のメモの呼び出しは`RetainResponse`を返します。その`facts`リストにはid `dbab98df-45ff-4e50-9595-018ceeebdbe7`および事実テキスト「Our main contact is now Sam Ortiz, head of IT.」を持つ新しい事実が含まれます。その`superseded`配列には、id `840a6d27-4e05-40ee-9cac-c01c6bf96f6d`および事実テキスト「Our main contact is Dana Lee, head of IT.」を持つ以前の記録が含まれます。

想起結果を確認すると、現在のクエリはアクティブな事実としてSam Ortizを返します。対照的に、`as_of`を5月の日付に設定して想起クエリを実行すると、その時点でアクティブな事実であったDana Leeが返されます。`facts`内部で返される各項目は`RecalledFact`インターフェースを実装しており、`fact`、`source_text`、`said_at`、`why`、`effective_from`、`recorded_at`、`status`、`valid_from`、`valid_to`を提供します。

## エージェントでのメモリ活用

このパターンをエージェントのパイプラインに組み込むには、顧客との通話や対話の文字起こしの後に毎回`brain.retain()`を呼び出します。会話テキスト、`user_id`下の顧客識別子、および会話が行われた正確なタイムスタンプを`occurred_at`下に渡します。

次回ミーティングの前にエージェントが営業担当者を支援する際は常に、インデックス化されていない会議ログに対する非構造化検索に頼らないでください。代わりに、担当者が知る必要のある内容（例: 「Who is our main contact?」）を`query`に設定し、`brain.recall()`を介してピンポイントの質問を送信します。

APIは、ソース文およびタイムラインのメタデータと直接ペアになった構造化された事実を返します。エージェントは返された`facts`配列から`fact`と`source_text`を読み取り、担当者向けの正確な準備メモを組み立てることができます。過去の四半期においてアカウントがどのような体制であったか担当者が把握する必要がある場合でも、`as_of`パラメータを指定することでその時点で真実であった状態を取得できます。

このアプローチにより、チームメンバーの役割が変わっても営業アカウント情報が正確に保たれ、エージェントが古い連絡先情報で担当者に事前説明を行う事態を防ぎます。

## 試してみる

カード登録不要で無料テストキーを利用可能です。本番キーは前払いクレジットを使用します。

https://dev-brain.ai-no-te.io/?ref=blog-sales-call-notes-store-recall で開始できます。
