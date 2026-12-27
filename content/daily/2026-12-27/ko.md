---
title: "iterFacts로 영업 통화 노트를 일관되게 페이징하기"
description: "AINS Brain에서 레코드 건너뛰기나 중복 없이 iterFacts와 listFacts를 사용하여 최종 사용자의 현재 영업 사실들을 페이징하는 방법을 알아보세요."
slug: "sales-call-notes-list"
lang: "ko"
date: "2026-12-27"
topic: "sales-call-notes-list"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

## 오래된 연락처 노트

영업 담당자가 다가오는 미팅을 준비하기 위해 어카운트 레코드를 엽니다. 2월에 기록된 노트에는 주 담당자가 IT 책임자인 Dana Lee라고 명시되어 있습니다. 몇 달 후인 9월에 또 다른 영업 통화가 진행됩니다. 해당 미팅에서 기록된 노트에는 이제 주 담당자가 IT 책임자인 Sam Ortiz라고 명시되어 있습니다.

소프트웨어가 정확한 시점 기준 없이 여러 요청에 걸쳐 레코드를 수집하면, 조회 도중에 데이터가 변경됩니다. 어카운트의 주 담당자가 바뀌었습니다. 지원 도구는 여전히 담당자에게 이전 담당자를 준비시키거나, 페이지를 순회하는 동안 새 노트가 추가되어 중복 항목을 읽게 됩니다. 어카운트에 여러 고객 미팅에 걸쳐 수집된 많은 노트가 포함되어 있다면, 표준 페이지만을 단순히 순회하는 도구는 순회 도중 인덱스를 변경시키는 새로운 사실들을 누락하거나 직전에 대체된 오래된 항목을 읽을 위험이 있습니다. 영업 담당자에게 정확하게 브리핑하려면, 애플리케이션이 지정된 시점에 존재했던 알려진 사실들을 순회해야 합니다.

## 고정된 시점 읽기

AINS Brain은 도쿄 리전(asia-northeast1)에서 최종 사용자 사실들을 위한 메모리 저장소를 제공하며 퍼블릭 베타로 운영됩니다. retain을 통한 텍스트 저장은 프리뷰 상태입니다. `retain`을 통해 텍스트가 전달되면, 서비스는 개별 사실들을 해당 사실이 비롯된 문장 및 발언된 시점과 연결하여 저장합니다. 동일한 대상에 대한 더 새로운 사실이 이전 사실을 대체하며, 이전 사실은 이력에 유지됩니다. Retain은 파일, 이미지 또는 오디오를 저장하지 않으며, 저장된 사실이 처음부터 사실이 아니었다고 자체적으로 판단하지 않습니다.

과거 시점에 사실이었던 내용을 읽는 기능 또한 프리뷰 상태입니다. 사실 목록 조회 시 `as_of` 매개변수를 제공하면 현재 알려진 바를 바탕으로 해당 시점에 사실이었던 내용으로 응답합니다: 이사 전의 이전 주소, 이사 후의 새 주소 등입니다. 사실이 아닌 것으로 밝혀진 사실은 결코 나타나지 않습니다. 테스트 키에서는 `occurred_at`이 적용되지 않으므로 `as_of`는 데모 사용자의 날짜 기준으로만 응답합니다.

어카운트의 모든 사실들을 읽을 때 `iterFacts`를 사용하면 쿼리를 일관된 뷰에 고정하면서 비동기 제너레이터 뒤에서 페이징을 처리합니다. 읽기 작업이 해당 단일 시점을 참조하므로, 순회 중에 추가된 레코드가 결과 목록을 변동시키지 않습니다. 이는 페이지 경계에서 사실이 누락되거나 중복되는 것을 방지합니다. 커서 메타데이터나 고정된 배치에 직접 접근해야 하는 경우, `listFacts`는 커서 토큰과 함께 개별 페이지를 반환합니다.

## TypeScript SDK로 사실 페이징하기

다음 코드는 영업 통화 업데이트를 저장하고, 특정 날짜 기준의 `iterFacts`를 사용하여 사실들을 페이징하며, `listFacts`를 사용하여 커서를 직접 검사합니다.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function syncSalesNotes() {
  const userId = "account-usr-401";

  // Store the initial note from February
  const initialRetain = await brain.retain({
    user_id: userId,
    text: "Our main contact is Dana Lee, head of IT.",
    occurred_at: "2026-02-20T15:00:00Z",
  });

  // Store the update from September
  const updatedRetain = await brain.retain({
    user_id: userId,
    text: "Our main contact is now Sam Ortiz, head of IT.",
    occurred_at: "2026-09-01T15:00:00Z",
  });

  // Stream facts as they stood in May using iterFacts
  const historicalFacts: string[] = [];
  for await (const fact of brain.iterFacts(userId, {
    as_of: "2026-05-01T00:00:00Z",
    limit: 10,
  })) {
    historicalFacts.push(fact.fact);
  }

  // Fetch the current page directly with listFacts
  const page = await brain.listFacts(userId, {
    limit: 1,
  });

  return {
    storedFacts: initialRetain,
    supersededFacts: updatedRetain,
    historicalFacts,
    firstCurrentFact: page.facts[0]?.fact,
    nextCursor: page.next_cursor,
  };
}
```

## 반환된 데이터

`listFacts`를 호출하면 `as_of`, `facts`, `next_cursor`, `user_id`를 포함하는 `FactsResponse`가 반환됩니다. `facts` 내부의 각 요소는 `fact`, `id`, `recorded_at`, `valid_from`, `valid_to`를 포함합니다.

해당 실행에서 `listFacts`는 `next_cursor`를 null로, `user_id`를 "account-usr-401"로, 그리고 `id`가 "dbab98df-45ff-4e50-9595-018ceeebdbe7"이고 `fact`가 "Our main contact is now Sam Ortiz, head of IT."이며 `recorded_at`이 "2026-12-10T06:21:11Z"인 단일 현재 사실 항목을 포함하는 배열을 반환했습니다. `as_of`를 "2026-05-01T00:00:00Z"로 설정하여 사실들을 순회할 때, `iterFacts`는 `id`가 "840a6d27-4e05-40ee-9cac-c01c6bf96f6d"이고 `fact`가 "Our main contact is Dana Lee, head of IT."인 과거 레코드를 생성합니다.

## 에이전트 워크플로에서

외부 연락 전화나 고객 브리핑을 시작하기 전에, 애플리케이션은 `iterFacts`를 사용하여 어카운트에 대해 알려진 모든 컨텍스트를 로드하기 위해 사실들을 쿼리합니다. 순차적으로 페이징하면 동시 업데이트에 영향을 받지 않고 워크플로가 모든 세부 정보를 수신할 수 있습니다. 읽기 도중에 새 노트가 저장되더라도 비동기 제너레이터는 페이지 전반에 걸쳐 사실을 반복하지 않고 스냅샷 위치를 유지합니다.

워크플로에서 이전 분기의 계약이나 연락처를 확인해야 하는 경우, `as_of` 인수를 제공하면 과거와 현재 노트가 의도치 않게 혼합되는 대신 해당 시점의 정확한 상태를 전달합니다. 영업 지원 도구는 과거 미팅 당시 존재했던 정확한 어카운트 구조를 재구성한 다음, 이를 현재 사실 목록과 비교하여 담당자에게 변경 사항을 강조해 보여줄 수 있습니다.

## 사용해 보기

카드 없이 무료 테스트 키를 사용할 수 있으며, 라이브 키는 선불 크레딧을 사용합니다. 클라이언트를 설정하고 어카운트 레코드에 대해 `iterFacts`를 실행해 보세요:

https://dev-brain.ai-no-te.io/?ref=blog-sales-call-notes-list
