---
title: "iterFacts로 최종 사용자의 사실 페이징하기"
description: "AINS Brain에서 iterFacts를 사용하여 특정 시점 기준으로 최종 사용자의 현재 사실을 페이징하고 누락이나 중복 없이 확인하는 방법을 알아봅니다."
slug: "page-through-end-user-facts-with-iterfacts"
lang: "ko"
date: "2026-12-17"
topic: "support-agent-list"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-17","differences":[]}
published: {}
---

고객이 고객 지원 센터에 문의합니다. 2월에 고객은 초기 배송 지침을 공유합니다: "Please ship my orders to 12 Elm Street, Leeds." 7개월 후인 9월에 고객은 업데이트 사항을 다시 전달합니다: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on."

고객 업데이트를 추적하는 명시적 시스템이 없다면 지원 담당자는 문제에 직면합니다. 고객은 이사했습니다. 지원 담당자는 여전히 이전 주소로 배송합니다.

## The Memory Problem in Customer Support

여러 지원 상호작용에 걸쳐 고객 세부 정보가 변경될 때 담당자는 현재 유효한 정보에 대한 완전한 보기가 필요합니다. 자동화된 워크플로가 계정을 감사하는 동안에도 고객 지원 대화는 중단되지 않습니다. 지원 워크플로는 정기적으로 고객 프로필을 일괄 처리하거나 고객 선호 사항을 확인하거나 활성 레코드를 스캔하여 배송을 준비합니다.

새로운 레코드나 업데이트가 들어오는 동안 담당자가 사용자 사실을 루프 처리하면 표준 오프셋 기반 페이징이 읽기 작업 도중 틀어질 수 있습니다. 페이지 간에 삽입되거나 교체된 레코드로 인해 항목이 건너뛰어지거나 중복될 수 있습니다. 고객 지원에서 레코드 누락은 오래된 거리로 소포를 배송함을 의미하며 중복 레코드는 자동 확인 중 처리 주기를 낭비하게 만듭니다.

담당자는 저장된 레코드를 검토할 때 두 가지 핵심 보장이 필요합니다. 첫째, 수동 페이지 토큰을 관리하지 않고 알려진 모든 진술을 순서대로 순회할 수 있는 방법이 필요합니다. 둘째, 정확한 순간에 고정된 상태를 검사하여 실시간 쓰기 작업이 순회 도중 사실 시퀀스를 이동시키지 않도록 보장해야 합니다.

## Reading Facts as of One Moment

AINS Brain은 각 최종 사용자에 대해 날짜가 지정된 사실을 저장하는 담당자용 메모리 서비스로 작동합니다. 이 서비스는 Tokyo 지역 (asia-northeast1)에서 public beta 상태입니다. 무료 테스트 키는 카드 없이 제공되며 라이브 키는 선불 크레딧을 사용합니다. retain 메서드로 텍스트를 보내면 원본 문장 및 타임스탬프와 함께 사실을 저장합니다. 동일한 세부 정보에 대한 새로운 사실은 이전 사실을 대체하며 이전 항목은 기록에 유지됩니다. retain 기능은 preview 상태입니다.

저장된 모든 진술을 안전하게 확인하기 위해 SDK는 `listFacts`와 비동기 제너레이터인 `iterFacts`를 제공합니다. preview 상태인 `as_of` 기능을 사용하면 과거 날짜에 유효했던 내용을 쿼리하거나 반복을 정확한 시점으로 고정할 수 있습니다. `as_of`가 설정되면 `listFacts`와 `iterFacts`는 현재 알려진 바에 따라 해당 특정 순간에 유효한 사실을 반환합니다. `as_of` 값을 전달하면서 `iterFacts`로 페이징하면 처음부터 끝까지 안정적인 스냅샷이 순회되도록 보장합니다.

테스트 키는 `occurred_at`을 적용하지 않으므로 테스트 키를 사용할 때는 데모 인물의 날짜에 따라서만 `as_of`가 응답합니다. 라이브 키에서는 `occurred_at`에 전달된 타임스탬프가 사실의 연대기적 유효성을 관리합니다.

## TypeScript Implementation

고객의 진술을 저장하고 `listFacts`로 단일 페이지를 검사하며 `iterFacts`를 사용하여 모든 활성 사실을 스트리밍하는 방법은 다음과 같습니다.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function syncCustomerFacts(userId: string) {
  // Store the initial delivery address
  await brain.retain({
    user_id: userId,
    text: "Please ship my orders to 12 Elm Street, Leeds.",
    occurred_at: "2026-02-03T10:00:00Z",
  });

  // Store the updated delivery address
  await brain.retain({
    user_id: userId,
    text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on.",
    occurred_at: "2026-09-14T10:00:00Z",
  });

  // Check the initial page with listFacts
  const page = await brain.listFacts(userId, {
    limit: 10,
  });

  // Stream current facts as of a fixed point in time
  const snapshotTime = "2026-12-10T06:19:58Z";
  const activeFacts = [];

  for await (const record of brain.iterFacts(userId, { as_of: snapshotTime, limit: 10 })) {
    activeFacts.push({
      id: record.id,
      fact: record.fact,
      recorded_at: record.recorded_at,
      valid_from: record.valid_from,
      valid_to: record.valid_to,
    });
  }

  return {
    firstPageCount: page.facts.length,
    firstPageCursor: page.next_cursor,
    firstPageAsOf: page.as_of,
    firstPageUserId: page.user_id,
    items: activeFacts,
  };
}
```

## Returned Payoff

`listFacts` 호출은 `as_of`, `facts`, `next_cursor`, `user_id`를 포함하는 `FactsPage` 객체로 확인됩니다. `facts` 배열 내부의 각 항목은 `id`, `fact`, `recorded_at`, `valid_from`, `valid_to`를 포함하는 `Fact`입니다.

`iterFacts`로 반복할 때 제너레이터는 페이지 경계를 넘어 각 `Fact` 레코드를 개별적으로 생성합니다. 고객 이사 시나리오에서 12월 기준 레코드를 반복하면 id `c4433632-4f23-451d-b212-c98d7b38062b`를 갖는 단일 활성 사실이 생성되며 이는 사용자가 이사하여 이후 4 Harbour Road, Bristol로 주문 배송을 요청했음을 나타냅니다. id `a48f9863-1fea-4eb3-ac72-c96a27f3ac83`인 이전 Leeds 주소는 대체되었으므로 Bristol 주소가 적용되었을 때 해당 주소의 `valid_to` 타임스탬프가 종료되었습니다. `iterFacts`는 선택한 시점 기준으로 유효한 항목만 생성하므로 만료된 Leeds 레코드는 활성 스냅샷에 나타나지 않습니다.

## How to Use It in an Agent

고객 지원 세션 동안 담당자는 패키지를 예약하거나 계정 유지 관리를 실행하기 전에 배송 세부 정보를 확인해야 합니다. 비정형 채팅 로그를 검사하거나 동시 대화 턴 중 일관되지 않은 상태를 감수하는 대신 담당자는 고객에 대해 `iterFacts`를 호출합니다.

`as_of`를 설정하면 대화 도중 백그라운드 업데이트가 새로운 메모를 기록하더라도 담당자가 불변 스냅샷을 볼 수 있도록 보장합니다. 담당자는 커서 문자열을 추적하거나 페이징 루프를 수동으로 처리하지 않고도 제너레이터를 순회하며 현재의 모든 제약 조건을 수집합니다.

담당자에게 지난 5월에 주문이 어디로 발송되었는지 확인하는 것과 같은 과거 컨텍스트가 필요한 경우 해당 과거 날짜를 `as_of`에 전달하면 Leeds 주소가 대신 반환됩니다. 담당자는 잘못된 위치로 물품을 발송하지 않고 레코드를 건너뛰지 않으며 별도의 조정 코드가 필요하지 않습니다.

## Try it

https://dev-brain.ai-no-te.io/?ref=blog-support-agent-list 에서 고객 지원 상호작용을 위한 사실 색인을 시작해 보세요.
