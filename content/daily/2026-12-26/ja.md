---
title: "AIコンパニオンアプリで安全にリトライを処理する"
description: "AINS Brainで冪等性キーを使用し、重複課金やデータの多重保存を発生させずに安全にメモリ書き込みをリトライする方法を説明します。"
slug: "handling-retries-safely-companion-app"
lang: "ja"
date: "2026-12-26"
topic: "ai-companion-retries"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"fail","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["code: retain() takes an object (RetainRequest)"]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

## 突然の切断

1月、あるエンドユーザーが個人の日記アプリに「毎朝仕事の前に日記を書いています」というシンプルなルーチンを共有しました。8か月後の9月、そのユーザーは毎日のリズムを調整し、「今は夜、寝る前に日記を書いています」と更新を記録しました。

ユーザーがその夜のルーチンを送信したまさにその時、一時的なネットワークエラーによってクライアントの接続が切断されました。アプリは更新を送信したものの、応答パケットが消失してしまいました。

## ネットワークの不具合が追加課金につながる理由

リクエストがサーバーに到達した後にネットワーク接続が切断された場合、クライアントは何が起きたのかを知ることができません。ソケットが閉じる前に書き込みが成功したのか、それとも途中でパケットが失われたのか判断できません。

クライアントが識別子なしでメモリ書き込みを再送信すると、標準的なバックエンドはそれを完全に別のエントリとして処理します。最初の書き込みが到達していた場合、2回目のリクエストによって重複した処理が発生します。さらに悪いことに、すべての書き込みがプリペイドクレジットを消費する従量課金システムでは、ユーザーや開発者が1つの文に対して2回料金を支払うことになります。日記アシスタントでは、不安定なモバイル接続を介しても、重複課金を行ったりユーザーの事実記録を破損させたりすることなく、信頼性の高い配信を行う必要があります。

## 冪等性キーによる安全なリトライ

AINS Brainは東京リージョン（asia-northeast1）でパブリックベータ版として提供されています。エンドユーザーアプリケーション向けのメモリストレージを提供します。プレビュー版であるretain機能は、生のテキストから日付付きの事実を保存します。POST /v1/memories は、1人のエンドユーザーのテキストを事実として保存し、それぞれに元の文とそれが話された日時を付与します。同じ事柄に関する新しい事実は古い事実を置き換え、古い事実は履歴に残ります。ファイル、画像、音声は保存しません。保存された事実が一度も真実でなかったと自律的に判断することはありません。この挙動は代用環境に対してテストされています。

重複した記録や二重の課金計算を防ぐため、AINS Brainは冪等性キーによる安全なリトライをサポートしています。Idempotency-Keyを送信し、リトライ時にも同じものを送信します。書き込みは1回だけ保存され、課金も1回だけ行われます。新しいキーは新しいリクエストとなります。キーはそれを送信したAPIキーに帰属します。所有する別のAPIキーがその応答を再生することはありません。

サーバー側で書き込みが成功したものの、クライアントが応答を読み取る前に接続が切断された場合、クライアントは全く同じキーでリトライします。サービスは再利用されたキーを検出し、処理を再実行する代わりに保存済みの応答を返します。

## リトライループを用いた事実の保存

TypeScriptとnpm上の `ains-brain` パッケージを使用して、ユーザーの夜の日記ルーチンを保持する方法を以下に示します。書き込みに不変のキーを割り当て、接続障害が発生した場合にはそれを再利用します。

```ts
import { AinsBrain, ConnectionError } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function recordEveningRoutine() {
  const idempotencyKey = "journal-entry-user-42-routine-update";
  const payload = {
    occurred_at: "2026-09-08T21:00:00Z",
    text: "I now write in my journal in the evening, before bed.",
    user_id: "user-42",
  };

  let result;
  try {
    // 初回の書き込みを試行
    result = await brain.retain(payload, { idempotencyKey });
  } catch (error) {
    if (error instanceof ConnectionError) {
      // 同じキーで同一の呼び出しをリトライ
      result = await brain.retain(payload, { idempotencyKey });
    } else {
      throw error;
    }
  }

  if ("already_stored" in result) {
    console.log(result.user_id);
    console.log(result.already_stored);
    console.log(result.units);
    console.log(result.superseded);
    console.log(result.facts);
  }
}

recordEveningRoutine();
```

処理が完了すると、`brain.retain` は `already_stored`、`facts`、`superseded`、`units`、および `user_id` を含む応答を返します。リトライ時に全く同一のキーが送信されたため、書き込みは1回のみ保存され、1回のみ課金され、二重計算されることなく保存された事実とユニットが返されます。

## エージェント内での利用方法

アプリ内では、ユーザーの対話の取り込み処理を、送信された各ターンや日記エントリに対して確定的なキーを生成するパイプラインでラップします。

エンドユーザーが日記のチェックインを送信したら、内部のメッセージ識別子から冪等性文字列を導出します。この文字列を、呼び出しごとのオプション内で `brain.retain` に渡します。バックグラウンドワーカーやモバイルクライアントでタイムアウト、切断、または再起動が発生した場合は、その同一のキーでルーチンを再実行してください。AINS Brainは前回の試行を識別し、再処理を行うことなく保存済みの事実データを返し、プリペイドクレジットを重複課金から保護します。

## 試してみる

無料のテストキーはカード登録不要で利用可能です。本番キーはプリペイドクレジットを使用します。

https://dev-brain.ai-no-te.io/?ref=blog-ai-companion-retries から始めてください。
