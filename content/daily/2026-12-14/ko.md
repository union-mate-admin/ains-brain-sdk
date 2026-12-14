---
title: "AINS Brain에서 영업 통화 기록 및 사용자 기억 삭제하기"
description: "AINS Brain에서 최종 사용자의 모든 사실, 기록, 부여 및 접근 내역을 삭제하고 삭제 영수증을 받는 방법을 알아보세요."
slug: "sales-call-notes-delete-user-memory"
lang: "ko"
date: "2026-12-14"
topic: "sales-call-notes-delete"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-14","differences":[]}
published: {}
---

영업 워크플로에서는 통화 전반에 걸쳐 정확한 기록을 유지하는 것이 매우 중요합니다. 영업 담당자가 시간에 따라 고객사 세부 정보를 메모하는 상황을 가정해 보겠습니다. 2월 영업 기록에는 해당 고객사의 주요 연락처가 IT 책임자인 Dana Lee로 기재되어 있습니다. 몇 달 후인 9월, 또 다른 영업 기록에는 주요 연락처가 IT 책임자인 Sam Ortiz로 변경되었다고 기록됩니다.

## 오래된 영업 기록의 문제점

영업 담당자가 다가오는 미팅을 준비할 때 과거의 비정형 텍스트를 조회하는 어시스턴트는 쉽게 혼란을 겪을 수 있습니다. 고객사의 주요 연락처가 변경되었습니다. 어시스턴트는 여전히 담당자에게 이전 담당자를 바탕으로 준비를 시킵니다. 날짜가 지정된 이해 없이 과거 텍스트 조각들이 나란히 존재한다면, 어시스턴트는 Sam Ortiz 대신 Dana Lee를 제시할 수 있습니다.

데이터 수명 주기 이벤트를 처리하는 것은 훨씬 더 중요합니다. 고객사나 최종 사용자가 자신의 정보를 완전히 삭제하도록 요청할 수도 있고, 거래가 성사되거나 계정이 해지된 후 리드 기록 전체를 영구 삭제해야 할 수도 있습니다. 대화 로그 조각들이 여러 테이블이나 비정형 아카이브에 흩어져 남아 있다면, 어시스턴트는 더 이상 존재해서는 안 되는 세부 정보를 계속 참조할 수 있습니다. 서로 다른 시스템 전반에 걸쳐 커스텀 삭제 루틴을 구현하면 연결이 끊긴 기록 항목, 불필요한 접근 권한 또는 불완전한 사용자 기록이 남는 경우가 많습니다.

## Memory API 접근 방식

AINS Brain은 각 최종 사용자에 대해 날짜가 지정된 사실을 저장하여 이 문제를 해결합니다. API를 통해 각 고객사의 데이터는 다른 모든 고객사의 데이터와 분리됩니다. 각 최종 사용자의 기억은 다른 최종 사용자들의 기억과 별도로 저장됩니다.

새로운 정보가 들어오면 이벤트가 발생한 시점에 따라 이전 사실이 자동으로 대체될 수 있습니다. 최종 사용자를 완전히 제거해야 할 때 AINS Brain은 깔끔한 메서드인 `deleteUser`를 제공합니다. 이 단 한 번의 호출로 해당 최종 사용자의 모든 사실, 내역, 부여 및 접근 기록이 삭제되고 영수증이 반환됩니다. 이는 무료이며 잔액 부족으로 인해 거부되지 않습니다.

AINS Brain은 현재 도쿄 리전(asia-northeast1)에서 퍼블릭 베타로 운영 중입니다. 카드 등록 없이 무료 테스트 키를 발급받을 수 있으며, 라이브 키는 선불 크레딧을 사용합니다.

## TypeScript 구현

`ains-brain` npm 패키지를 사용하여 통화 기록을 저장하고, 현재 연락처를 확인하며, 해당 최종 사용자의 모든 기록을 삭제하고 결과를 검증하는 방법은 다음과 같습니다.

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

## 결과 확인하기

두 번째 통화 기록이 저장된 직후 "Who is our main contact?"라는 쿼리로 `brain.recall`을 호출하면, Dana Lee에 대한 이전 항목을 대체하여 활성 연락처로 Sam Ortiz를 포함하는 `facts`가 담긴 `RecallResponse`가 반환됩니다.

`brain.deleteUser(userId)`가 실행되면 해당 최종 사용자와 연결된 모든 저장 상태를 영구 삭제하고 `deleted`, `deleted_at`, `note`, `receipt_id`, `user_id` 필드를 포함하는 `DeleteResponse`를 반환합니다. 이 응답에서 `deleted`는 true이며 `user_id`는 호출에 전달된 식별자와 일치합니다.

삭제 후 `brain.listFacts(userId)`를 호출하면 `facts` 배열이 완전히 비어 있는 `FactsResponse`가 반환됩니다. 이전에 해당 최종 사용자와 연결되어 있던 모든 사실, 이력 기록, 부여 및 접근 항목이 제거되었습니다.

## 에이전트에서 활용하는 방법

영업 어시스턴트에서 이 워크플로를 통합하면 사용자 수명 주기 경계를 준수하면서 미팅 준비 자료를 정확하게 유지할 수 있습니다:

1. 영업 상호작용 중 또는 후에 대화가 발생한 타임스탬프와 함께 통화 기록을 `brain.retain`으로 보냅니다. 이 서비스는 최종 사용자별로 사실을 격리하고 타임라인 순서를 추적합니다.
2. 영업 담당자가 다가오는 미팅을 준비할 때, `brain.recall`을 사용하여 해당 연락처에 대한 유효하고 활성화된 사실만 가져옵니다. 이를 통해 리더십이 변경되었을 때 어시스턴트가 담당자에게 오래된 연락처를 기반으로 준비시키는 것을 방지합니다.
3. 계정이 닫히거나 저장된 모든 기록의 삭제를 요청하면 `brain.deleteUser`를 호출합니다. 삭제가 수행되었음을 증명하기 위해 반환된 `receipt_id`를 애플리케이션 감사 로그에 보관합니다.
4. `deleteUser`는 무료이며 잔액 부족으로 거부되지 않으므로, 선불 크레딧에 영향을 주지 않고 모든 단계에서 계정 정리 작업을 안정적으로 실행할 수 있습니다.

이러한 호출을 통해 기억 작업을 중앙화함으로써, 어시스턴트는 영업 통화 중 오래된 가정에 의존하지 않으며 계정 수명 주기가 끝날 때 완전한 데이터 제거를 위한 예측 가능하고 깔끔한 경로를 제공합니다.

## 직접 사용해 보기

https://dev-brain.ai-no-te.io/?ref=blog-sales-call-notes-delete 에서 무료 테스트 키를 발급받아 영업 기록 및 사용자 기억 관리를 시작해 보세요.
