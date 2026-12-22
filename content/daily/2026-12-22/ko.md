---
title: "클리닉 예약 어시스턴트 메모리 부여 감사하기"
description: "클리닉 예약 어시스턴트 메모리에 대한 접근 권한을 부여하고 사용자의 부여 하에 다른 사용자가 수행한 모든 호출을 최신순으로 나열하는 방법을 알아봅니다."
slug: "clinic-booking-assistant-access-audit"
lang: "ko"
date: "2026-12-22"
topic: "clinic-booking-assistant-access"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"fail","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["facts: field name not in the API spec or SDK: delegate_user"]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-22","differences":[]}
published: {}
---

## 클리닉 어시스턴트에서 예약 변경하기

한 환자가 2월에 정기 일정(화요일 오전 9시에 정기 검진 진행)을 가지고 클리닉 예약 어시스턴트에 연락합니다. 6개월 후인 8월에 환자는 해당 반복 진료 일정을 목요일 오후 2시로 변경합니다.

클리닉 어시스턴트가 예약을 처리할 때, 다른 사람이 환자 일정과 상호작용하면 복잡한 문제가 발생합니다. 예를 들어, 가족 구성원이나 간병 코디네이터가 환자를 대신하여 예약 시간을 확인하거나 조정을 요청할 수 있습니다. 어시스턴트가 권한을 깔끔하게 처리하지 못하면 사용자 간에 데이터가 노출되거나 변경 타임라인에 혼선이 생길 위험이 있습니다. 환자의 정기 예약이 이동되었는데도 어시스턴트가 여전히 이전 시간대를 제안하거나 잘못된 환자에 대해 예약이 이루어지면 신뢰는 즉시 무너집니다. 더 심각한 점은 엄격한 감사 이력이 없으면 환자가 자신의 일정을 누가 확인했는지, 어떤 조회가 실행되었는지, 위임된 접근이 언제 발생했는지 검증할 수 없다는 것입니다.

## 접근 위임 및 호출 추적

AINS Brain은 각 최종 사용자에 대해 날짜가 지정된 팩트를 저장하여 어시스턴트에 메모리를 제공합니다. 또한 명시적 부여(grants)를 통해 사용자 간 가시성 문제를 해결합니다. 부여를 사용하면 최종 사용자가 동일한 계정의 다른 최종 사용자에게 전체 메모리에 대한 read 또는 read_write 접근 권한을 선택적으로 특정 날짜까지 부여할 수 있습니다. 부여는 주제별이 아니라 전체 메모리에 적용되며 계정을 절대 교차하지 않습니다. never_true, delete, export 및 부여 관리와 같은 민감한 작업은 소유자에게만 유지됩니다.

승인된 사용자가 소유자를 대신하여 작업을 수행할 때, 요청은 `asUserId`를 사용하는 요청 옵션을 통해 대리인을 지정합니다. 이 값은 기본 헤더에 매핑됩니다. 헤더가 비어 있거나 공백이거나 두 번 이상 전송되면 호출은 400으로 거부됩니다. 구성이 완료되면 부여 하에 이루어진 모든 호출이 소유자를 위해 기록됩니다. 소유자는 GET /v1/users/{user_id}/access에서 또는 SDK에서 `listAccess`를 호출하여 이 활동을 검사할 수 있습니다. 호출은 사용자 부여 하에 이루어진 호출 기록을 최신순으로 검색합니다. 취소는 즉시 적용되어 추가 위임 호출을 즉시 차단합니다.

## 부여 및 접근 검사 구현하기

다음 TypeScript 예제는 예약 팩트를 저장하고, 부여를 발급하고, 환자를 대신하여 일정을 조회하고, 접근 감사 기록을 검색하는 방법을 보여줍니다.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

// 2월의 최초 예약 팩트 저장
const initial = await brain.retain({
  user_id: "clinic",
  text: "My regular appointment is on Tuesdays at 9am.",
  occurred_at: "2026-02-05T08:30:00Z",
});

// 8개월 후인 8월에 변경 사항 저장
const updated = await brain.retain({
  user_id: "clinic",
  text: "My regular appointment moved to Thursdays at 2pm.",
  occurred_at: "2026-08-12T08:30:00Z",
});

// 동일 계정의 다른 사용자에게 read 부여 생성
const grant = await brain.createGrant("clinic", {
  to_user_id: "delegate_user",
  scope: "read",
});

// 소유자를 대신하여 현재 예약 조회
const recallResult = await brain.recall(
  {
    user_id: "clinic",
    query: "When is my regular appointment?",
  },
  {
    asUserId: "delegate_user",
  }
);

// 소유자 부여 하에 이루어진 모든 호출 검색
const accessHistory = await brain.listAccess("clinic", {
  limit: 10,
});

const grantId = grant.grant_id;
const facts = recallResult.facts;
const totalUnits = recallResult.units;
```

## 결과 기록

부여가 생성된 직후, `brain.createGrant`는 할당된 `grant_id`, `created_at`, `expires_at`, `live`, `revoked_at`, `scope`, `to_user_id`를 포함하는 `GrantInfo` 객체로 확인됩니다. 활성 상태로 설정되면 `live`는 true입니다.

대리인이 `asUserId`를 사용하여 예약을 recall하면, `brain.recall`은 `facts`, `units`, `user_id`를 포함하는 `RecallResponse`를 반환합니다. `facts`에서 각 `RecalledFact` 항목에는 `id`, `fact`, `valid_from`, `valid_to`, `effective_from`, `recorded_at`, `said_at`, `source_text`, `status`, `why`가 포함됩니다. 이 조회의 경우 반환된 팩트에는 id `5ac90f6d-6086-48cc-8142-f5d6ec6759ad`와 사용자의 정기 예약이 목요일 오후 2시로 이동했음을 명시하는 팩트 문자열이 포함됩니다. id `9019ebe8-2b9d-4c07-9b17-9fe37776119e`인 이전 팩트는 대체되었습니다.

마지막으로 `brain.listAccess` 호출은 `AccessRecord` 하에 감사 기록을 반환합니다. 이는 사용자의 부여 하에 다른 사용자가 수행한 모든 호출을 최신순으로 나열합니다. 이를 통해 대리인이 예약 데이터를 정확히 언제 recall했는지 확인합니다.

## 어시스턴트와 통합하기

메모리 부여를 클리닉 예약 어시스턴트 워크플로에 깔끔하게 통합하려면 다음 아키텍처 사례를 고려하십시오:

1. 명시적 부여 발급. 최종 사용자가 어시스턴트나 다른 사람에게 자신의 일정과 상호작용하도록 승인할 때 `read` 또는 `read_write`로 `brain.createGrant`를 호출합니다. 부여는 주제별이 아닌 전체 메모리에 적용되며 동일한 계정 내에 유지된다는 점을 기억하십시오.

2. 항상 대리인 식별. 소유자를 대신하여 작업을 수행할 때 요청 옵션에 `asUserId`를 제공합니다. 올바른 범위의 활성 부여가 존재해야 하며, 그렇지 않으면 호출이 실패합니다. 비어 있거나 공백이거나 중복된 헤더가 전송되면 서비스가 400으로 요청을 거부하므로 애플리케이션에서 비어 있거나 공백인 대리인 식별자를 전송하지 않도록 해야 합니다.

3. 소유자에게 투명성 제공. 환자에게 누가 자신의 기록에 접근했는지 보여주기 위해 `brain.listAccess`를 사용합니다. 호출이 최신순으로 나열되므로 소유자는 수신 조치 및 수정을 감사하여 예기치 않은 활동을 감지할 수 있습니다.

4. 예약 완료 시 접근 종료. 간병인이나 외부 어시스턴트가 작업을 완료하면 `brain.revokeGrant`를 호출합니다. 취소는 즉시 적용되어 환자 메모리가 더 이상의 위임된 읽기 또는 쓰기로부터 보호됩니다.

## 사용해 보기

AINS Brain은 Tokyo 지역(asia-northeast1)에서 퍼블릭 베타로 운영 중입니다. 카드 등록 없이 무료 테스트 키를 사용할 수 있으며, 라이브 키는 선불 크레딧을 사용합니다. 개발자 포털을 살펴보고 https://dev-brain.ai-no-te.io/?ref=blog-clinic-booking-assistant-access 에서 API 키를 받으십시오.
