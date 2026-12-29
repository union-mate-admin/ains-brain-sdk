---
title: "ファクト履歴を用いたゲームNPC記憶の修正"
description: "AINS Brain APIを使用して完全なファクト履歴を保持しながら、古くなったゲームキャラクターのファクトをupdate修正としてマークする方法を学びます。"
slug: "game-npc-memory-update"
lang: "ja"
date: "2026-12-29"
topic: "game-npc-memory-update"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {"qiita":{"url":"https://qiita.com/union_mate/items/1d179dc691bb53bfc9df","at":"2026-12-29"},"bluesky":{"url":"https://bsky.app/profile/did:plc:y7ch2bqtrdt7p2j6p2jv524u/post/3n5rf52y5du2n","at":"2026-12-29"}}
---

オープンワールドのロールプレイング冒険において、ゲーム内の仲間はプレイヤーキャラクターが時間をかけてどのように成長するかを認識するべきです。3月にレンジャーとして旅を始める冒険者を想像してください。彼らはフロンティアを探索し、野生の獣を追跡し、射撃の腕前を中心に確固たる評判を築きます。7か月が経過し、10月にプレイヤーはキャラクターのクラスをメイジに変更します。プレイヤーが地元の酒場を訪れて味方のクエストギバーと話すとき、気まずい食い違いが発生します。仲間は依然として彼らをレンジャーとして迎え、秘術のローブを認める代わりに弓の弦や野生動物追跡のヒントを提供してしまうのです。

## エージェントがクラス進行を取り違える理由

対話エージェントは、時間の経過に伴って状態が変化する場合にしばしば苦戦します。複数のゲームセッションにわたる対話メモのコレクションがエージェントに渡されると、過去の記述を現在の真実として扱うことがあります。プレイヤーは以前にレンジャーであると述べ、その後メイジに切り替えたとも述べています。以前のファクトは当時は真実であったものの現在はもはや真実ではないということをエージェントが理解していない場合、タイムラインが混同されてしまいます。明示的な状態管理がなければ、NPCは依然としてレンジャーに話しかけてしまいます。

過去のファクトを完全に消去することも解決策にはなりません。以前の記録を完全に削除してしまうと、エージェントはプレイヤーの歩んできた旅路を見失ってしまいます。豊かなNPCであれば、現在呪文を唱えていることを認識しつつ、かつてレンジャーであったことも把握しているべきです。真の[Game NPC memory](https://dev-brain.ai-no-te.io/docs/use-cases/game-npc-memory)を構築するには、何が真実であったか、何が変更されたか、そしてその理由を追跡し、ファクトがどのように進化するかを理解する記憶ストレージが必要です。

## APIのアイデア: update修正とファクト履歴

AINS Brainは、アプリの各エンドユーザーに関する日付付きファクトを保存する、AIエージェント向けの記憶APIです。現在、東京リージョン（asia-northeast1）からパブリックベータで稼働しており、履歴記録を損なうことなく状態遷移をクリーンに処理するための専用エンドポイントを提供しています。

すべての変更をプレーンテキストの上書きとして扱う代わりに、AINS Brainはプレビュー版の修正機能を提供します。既存のファクトの有効期限が切れた場合、`kind: "update"`を指定して修正を送信できます。update修正は、ファクトがかつて真実であり、現在はそうではないことを示し、ファクトの履歴内にそれを保持します。ファクトのテキスト自体は編集されません。新しい値はretainで保存します。対照的に、`never_true`種別は最初から正しくなかったファクトのために予約されており、過去のものも含めてすべてのビューからそれらを非表示にします。`never_true`オプションはエンドユーザー自身の修正向けであり、記憶の所有者のみが送信できます。

ある情報に時間の経過とともに何が起こったかを調べるには、同じくプレビュー版のファクトごとの履歴機能を呼び出すことができます。このエンドポイントは、1つのファクトに対するすべての変更を古い順に一覧表示します: recorded、superseded（それを置き換えたファクトを含む）、update、never_true、closed、メモ付き。他のエンドユーザーの履歴は表示されません。なお、新バージョンのリリース中に、4回のライブテスト実行における40件の修正のうち1件が失われたことを記載しておきます。

## TypeScriptでのキャラクター状態の更新

以下のTypeScriptコードは、初期ファクトのretain、アクティブな状態のrecall、クラス変更時のupdate修正の適用、新しいクラスのretain、そしてhistoryを使用した完全な監査証跡の確認を行う方法を示しています。

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function manageCharacterMemory() {
  const userId = "player-character-404";

  // 3月の初期クラス選択を保存
  const initialRetain = await brain.retain({
    user_id: userId,
    text: "My character's class is ranger.",
    occurred_at: "2026-03-02T19:00:00Z",
  });

  let rangerFactId = "";
  if (isPending(initialRetain)) {
    const done = await brain.waitForRequest(initialRetain);
    console.log("Pending retain finished:", done.status);
  } else {
    console.log("Stored units:", initialRetain.units);
    rangerFactId = initialRetain.facts[0]?.id ?? "";
  }

  // 変更前の現在の知識を呼び出し
  const beforeRecall = await brain.recall({
    user_id: userId,
    query: "What class is my character?",
  });
  console.log("Recalled fact before update:", beforeRecall.facts[0]?.fact);

  // 10月にレンジャーのファクトをもはや真実ではないとしてマーク
  if (rangerFactId) {
    const correctionResult = await brain.correct({
      user_id: userId,
      fact_id: rangerFactId,
      kind: "update",
      note: "Player transitioned to magic disciplines.",
    });

    if (isPending(correctionResult)) {
      const resolved = await brain.waitForRequest(correctionResult);
      console.log("Pending correction completed:", resolved.status);
    } else {
      console.log("Correction recorded at:", correctionResult.at);
      console.log("Correction kind:", correctionResult.kind);
    }
  }

  // 新たに選択されたクラスを保持
  const updatedRetain = await brain.retain({
    user_id: userId,
    text: "I switched my character's class to mage.",
    occurred_at: "2026-10-05T19:00:00Z",
  });

  if (!isPending(updatedRetain)) {
    console.log("Stored updated facts:", updatedRetain.facts.length);
    console.log("Superseded facts:", updatedRetain.superseded.length);
  }

  // 元のファクトのタイムラインを確認
  if (rangerFactId) {
    const factHistory = await brain.history(userId, rangerFactId);
    console.log("Fact text:", factHistory.fact);
    console.log("History change entries:", factHistory.changes.length);
  }
}

manageCharacterMemory();
```

`correct`の呼び出しは、`at`、`fact`、`fact_id`、`kind`、`note`、`user_id`を含むフィールドを返し、更新が登録されたことを確認します。一方、`history`は`changes`、`fact`、`user_id`を返し、アプリケーションがそのファクトに対して記録されたすべての変更にアクセスできるようにします。

## NPCエージェントでこれを活用する方法

NPCが会話に入るとき、現在の対話コンテキストで`recall`を呼び出します。以前のレンジャーのファクトは、アクティブな真実として暗黙的に保持されるのではなく更新されたため、`recall`は現在のメイジのアイデンティティを優先します。

エージェントが過去の冒険を振り返りたいときはいつでも、ファクトの履歴を調べることができます。NPCは過去の達成事項を認識しつつ、それらを現在の能力と混同することはありません。たとえば、対話システムは更新が発生したかどうかを確認し、以前の役割を確認して、その進行状況を自然に会話に組み込むことができます。これにより、過去のプレイヤーのマイルストーンを現在の現実と混同することなく、世界の歴史に深く根ざしたキャラクターを構築できます。

現在の真実と過去の出来事の両方を処理することで、ゲームの仲間に継続性がもたらされます。特定の道を探索することに何時間も費やしたプレイヤーは、NPCがその旅を忘れたり過去に囚われたりするのではなく、それを尊重してくれることを喜ぶはずです。

## 試してみる

無料のテストキーはクレジットカード不要で利用でき、ライブキーはプリペイドクレジットを使用します。パブリックベータでサービスを探索し、https://dev-brain.ai-no-te.io/?ref=blog-game-npc-memory-update にアクセスしてゲームへの記憶の組み込みを始めてください。
