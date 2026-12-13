---
title: "AIコンパニオンアプリにおける共有メモリアクセスの監査"
description: "AINS Brainにおいて、エンドユーザー間でアクセス権を付与し、その権限に基づいて実行されたすべての呼び出しを監査する方法を解説します。"
slug: "auditing-shared-memory-access-companion-apps"
lang: "ja"
date: "2026-12-13"
topic: "ai-companion-access"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-13","differences":[]}
published: {"qiita":{"url":"https://qiita.com/union_mate/items/a82ba4a6b54b983f733a","at":"2026-12-13"},"bluesky":{"url":"https://bsky.app/profile/did:plc:y7ch2bqtrdt7p2j6p2jv524u/post/3n4j5cttik72q","at":"2026-12-13"}}
---

## AIコンパニオンアプリにおけるメモリの共有

AIコンパニオンや日記アプリ内で日課を記録しているエンドユーザーを考えてみます。2026-01-12T07:30:00Zに、ユーザーはシンプルなスケジュールを記録します。

> "I write in my journal every morning before work."

数ヶ月が経過します。2026-09-08T21:00:00Zに生活スタイルが変化し、記録を更新します。

> "I now write in my journal in the evening, before bed."

多くのコンパニオン体験や内省体験において、人々は協力します。ユーザーはパートナー、コーチ、または相互監視の仲間と繋がり、日々の習慣、ルーティン、気分チェックを共有することがあります。ユーザーが目標を共有するとき、パートナーはそれらの記録を確認できる必要があります。あるユーザーが別のユーザーに、保存された記録を読み取るアクセス権を付与します。しかし、個人的な振り返りを共有することは、信頼と透明性に対する不可欠なニーズを伴います。所有者は誰がメモリにアクセスしたか、どのアクションが発生したか、そしてそれがいつ行われたかを正確に確認できなければなりません。

## エージェントが共有を誤る理由

多くのシステムは、境界チェックや監査証跡なしに、生の会話ログや共有データベース行を複数のユーザー間でやり取りします。エージェントがパートナーの代わりに事実にアクセスする際、個別の記録を混ぜ合わせてしまうことがよくあります。一度共有されると、元の所有者はその権限の下でどの呼び出しが行われたか、アクションが昨日起きたのか数ヶ月前なのか、あるいはコンパニオンがすでに失効したメモリを取得したのかを記録として持ちません。

コンパニオンツールにおける一般的な失敗は時間的な混乱です。ユーザーは日記を書く時間を夜に変更しました。しかしアプリは毎朝通知を送り続けます。エージェントが変更を考慮せずに過去の時点をチェックしたり、パートナーが適切な時間フィルターなしにスケジュールを問い合わせたりすると、エージェントは時代遅れの習慣を返します。

明示的な監査ログがなければ、ユーザーはパートナーが夜の日記の習慣を確認したのか、それとも過去の朝のエントリが代わりに取得されたのかを検証できません。さらに、付与されたスコープを確認してアクティビティを監視する直接的な仕組みがない場合、権限は無期限に残る可能性があります。委任があいまいに処理されると、ユーザーは誰が自分のプライベートな日記を読んでいるかの制御を失います。

## APIのアイデア: 付与とアクセスログ

AINS Brainは東京リージョン (asia-northeast1) でパブリックベータとして稼働しています。各エンドユーザーの日付付きの事実を保存することにより、アプリケーション用のメモリを提供します。プライバシーを保護しながらコラボレーションをサポートするために、AINS Brainには付与によるエンドユーザー間の共有が含まれています。

エンドユーザーは、同じアカウントの別のエンドユーザーに対して、自身のメモリ全体へのreadまたはread_writeアクセスを、必要に応じて指定期日まで付与できます。付与は特定のトピックではなくメモリ全体を対象とし、アカウントをまたぐことはありません。取り消しは直ちに有効になります。never_true、delete、export、付与の管理などの機微な管理アクションは所有者にとどまります。

コラボレーターが所有者の事実を操作する際、呼び出しには呼び出しごとのオプションである `asUserId` を設定します。AINS-As-Userヘッダーは1人のエンドユーザーを指定します。空、空白、または複数回送信された場合、呼び出しは400で拒絶されます。呼び出しは、同一アカウント内のそれらのユーザー間に有効なアクティブな付与が存在する場合にのみ成功します。

重要な点として、付与の下で行われたすべての呼び出しは所有者のために記録されます。`listAccess` を呼び出すことで、所有者はユーザーの付与の下で他のユーザーが行ったすべての呼び出しを新しい順に一覧表示できます。これにより、記録に対して実行されたすべてのrecallまたはretain操作の完全な可視性が得られます。

## TypeScriptコードサンプル

パッケージ `ains-brain` を使用してSDKをインストールします。次の例では、付与を作成し、`asUserId` を使用して所有者の代理として事実をrecallし、生成されたアクセス記録を一覧表示する方法を示します。

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageSharing(ownerUserId: string, collaboratorUserId: string) {
  // Store the initial morning habit
  await brain.retain({
    user_id: ownerUserId,
    text: "I write in my journal every morning before work.",
    occurred_at: "2026-01-12T07:30:00Z",
  });

  // Record the evening habit shift
  await brain.retain({
    user_id: ownerUserId,
    text: "I now write in my journal in the evening, before bed.",
    occurred_at: "2026-09-08T21:00:00Z",
  });

  // Grant read access to the collaborator
  await brain.createGrant(ownerUserId, {
    to_user_id: collaboratorUserId,
    scope: "read",
  });

  // Collaborator reads the owner memory under the grant
  await brain.recall(
    {
      user_id: ownerUserId,
      query: "When do I write in my journal?",
    },
    {
      asUserId: collaboratorUserId,
    }
  );

  // List every call other users made under the user grants, newest first
  const accessLog = await brain.listAccess(ownerUserId, {
    limit: 10,
  });
}
```

## エージェントでの使用方法

コンパニオンまたは日記のアーキテクチャにおいて、ユーザーインタラクションが境界を越える場所にこのフローを組み込みます:

1. **委任の確立**: ユーザーがパートナーや友人と日記を共有することを選択した際、所有者の識別子に対して `createGrant` を実行します。必要な権限に応じて `read` または `read_write` を選択します。
2. **IDの明示的な引き渡し**: コンパニオンの代理としてクエリや更新を実行する際、リクエストオプションに委任先識別子を含む `asUserId` を指定します。ゲートウェイはアクティブな付与が存在することを確認し、呼び出しがアカウントをまたがないことを保証します。
3. **ヘッダーエラーの回避**: 委任先識別子の文字列が空または空白文字でないことを確認してください。空や空白のヘッダーを送信したり、複数の値を渡したりすると、400エラーになります。
4. **定期的なアクティビティ監査**: 日記アプリの設定またはプライバシーダッシュボード内で、所有者に対して `listAccess` を呼び出します。これにより、そのユーザーの付与の下で他のユーザーが行ったすべての呼び出しが新しい順に一覧表示され、誰がいつ日記を確認したかを簡単に示すことができます。
5. **直ちに取り消しを実行**: ユーザーがパートナーとの連携を解除した場合、`revokeGrant` を呼び出します。取り消しは直ちに反映され、`asUserId` を使用した以後の呼び出しは遮断されます。

## 試してみる

AINS Brainは東京リージョン (asia-northeast1) でパブリックベータとして稼働中です。カード不要の無料テストキーを利用可能で、本番キーは前払いクレジットを使用します。https://dev-brain.ai-no-te.io/?ref=blog-ai-companion-access で付与と監査ログをお試しください。
