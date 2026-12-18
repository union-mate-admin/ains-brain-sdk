---
title: "AIコンパニオンアプリでas_ofを使用して事実を思い出す"
description: "AINS Brainのrecallとas_ofを使用して、現在真実であることと比較して、AIコンパニオンが過去の日付で何を知っていたかを確認する方法を学びます。"
slug: "ai-companion-recall-as-of"
lang: "ja"
date: "2026-12-18"
topic: "ai-companion-as-of"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-18","differences":[]}
published: {"qiita":{"url":"https://qiita.com/union_mate/items/44f3d5af802a3985cd82","at":"2026-12-18"},"bluesky":{"url":"https://bsky.app/profile/did:plc:y7ch2bqtrdt7p2j6p2jv524u/post/3n4vphcqlrv2b","at":"2026-12-18"}}
---

## 日常の習慣の変化

エンドユーザーの様子を確認するように設計されたAIコンパニオンまたはジャーナリングアプリを考えてみましょう。1月、ユーザーは自分のルーティンについて言及したエントリを書きます: 「I write in my journal every morning before work.」コンパニオンはこの習慣を記録します。チェックインをスケジュールする際、朝がジャーナルの時間帯であることを認識します。

8か月後の9月、生活に変化が生じます。ユーザーは新しいエントリを記録します: 「I now write in my journal in the evening, before bed.」

アプリケーションが現在の習慣について尋ねる場合、現在のルーティンが必要です。ユーザーはジャーナリングを夜に移動しました。変更が有効になった時期を追跡できない場合、アプリは毎朝ユーザーにリマインドを送り続けてしまいます。しかし、ユーザーが5月に書かれた過去の振り返りについて振り返りの質問をした場合はどうでしょうか。システムは、現在真実であることと並べて、当時何が真実であったかを知る必要があります。

## エージェントが間違える理由

一般的なエージェントのセットアップは、時間の経過に伴う変化への対処に苦労します。新しい習慣が現れると、単純なシステムは両方のエントリを一度に有効なままにするか、古いエントリを完全に上書きします。

日付なしで両方の記録が並んでアクティブなままである場合、エージェントは混乱します。朝のジャーナリングと夜のジャーナリングが同時に認識され、習慣が変わった後でも一日の早い時間にユーザーにリマインドを送ってしまいます。逆に過去が上書きされると、システムはユーザーがその年の初めにどのように生活していたかを再構築する能力を失います。5月の振り返りを確認する際、ジャーナリングが以前いつ行われていたかを判断できません。

## 日付による保存とクエリ

AINS Brainは、各エンドユーザーに関する日付付きの事実を保存するAIエージェント向けのメモリAPIです。このサービスは東京リージョン (asia-northeast1) でパブリックベータ版として提供されています。本番キー向けのプリペイドクレジットと、カード不要の無料テストキーを提供しています。

2つのコア機能がこの変化を解決します:
- retain は、プレーンな言葉とともに occurred_at タイムスタンプを受け入れます。
- recall は、過去の日付時点での状況としてメモリを検査するために as_of タイムスタンプを受け入れます。

recall と as_of はどちらもプレビュー中です。recall リクエストを発行すると、POST /v1/recall は、プレーンな言葉の質問に答える事実を、最も近い一致から順に返し、それぞれにそのソース文、発言された時期、およびそれがどこから来たかに関する文が含まれます。この呼び出しはあなたに代わって回答を作成するわけではありません。事実を返します。エンドユーザーがアクセスを許可しない限り、エンドユーザー間を検索することはありません。本番のメモリサービスに対してエンドツーエンドでまだテストされていません: この動作は代替環境に対してテストされています。

as_of を設定すると、recall は、現在把握されているとおり、その時点で真実であった事実で応答します: 引っ越し前の古い住所、引っ越し後の新しい住所。決して真実ではないと判明した事実は一切表示されません。テストキーでは occurred_at が適用されないため、as_of はデモユーザーの日付によってのみ応答することに注意してください。

## TypeScript 実装

npmからパッケージ ains-brain をインストールします。次のコードは、両方のエントリを retain し、日付フィルタなしで質問して現在何が真実であるかを確認し、次に as_of を5月に設定して質問します。

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function run() {
  const user_id = "tutor";

  // Record the morning routine in January
  const first = await brain.retain({
    user_id,
    text: "I write in my journal every morning before work.",
    occurred_at: "2026-01-12T07:30:00Z",
  });

  // Record the evening shift in September
  const second = await brain.retain({
    user_id,
    text: "I now write in my journal in the evening, before bed.",
    occurred_at: "2026-09-08T21:00:00Z",
  });

  // Recall what is true now
  const now = await brain.recall({
    user_id,
    query: "When do I write in my journal?",
  });

  // Recall what was true back in May
  const earlier = await brain.recall({
    user_id,
    query: "When do I write in my journal?",
    as_of: "2026-05-01T00:00:00Z",
  });

  return { first, second, now, earlier };
}

run();
```

## 得られる成果

as_of を指定しない呼び出しは、source_text が "I now write in my journal in the evening, before bed." に一致し、said_at が9月に設定されている facts を含む RecallResult を返します。対照的に、as_of を5月に設定した呼び出しは、source_text が "I write in my journal every morning before work." に一致し、said_at が1月に設定されている facts を返します。facts 内の各項目には、RecallResult 上の units および user_id とともに、id、fact、source_text、said_at、recorded_at、valid_from、valid_to、effective_from、status、および why が含まれます。

## エージェントでの使用方法

コンパニオンが日常のリマインドを処理するときは、as_of タイムスタンプなしで recall を実行します。これにより、アプリは現在有効な習慣のみを検査するようになります。

コンパニオンが定期的なレビュー、振り返りセッション、または過去のジャーナルエントリに関する質問を通じてユーザーをガイドするときは、その過去の日付を as_of に提供します。これにより、コンパニオンは後の変更に惑わされることなく、その日に存在していた習慣を参照できます。

## 試してみる

https://dev-brain.ai-no-te.io/?ref=blog-ai-companion-as-of で無料のテストキーを取得して開始してください。
