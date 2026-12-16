---
title: "클리닉 예약 어시스턴트에서 202 대기 중인 쓰기 처리하기"
description: "AINS Brain을 사용하는 클리닉 예약 어시스턴트에서 202 대기 중인 쓰기 결과를 처리하고 재시도하기 전에 요청 상태를 확인합니다."
slug: "clinic-booking-assistant-pending-writes"
lang: "ko"
date: "2026-12-16"
topic: "clinic-booking-assistant-pending"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-16","differences":[]}
published: {}
---

## 예약 변경

환자가 2월에 클리닉 어시스턴트에 연락합니다. 대화 중에 환자는 다음과 같이 말합니다: "내 정기 예약은 화요일 오전 9시입니다." 어시스턴트는 메시지를 수락하고 사용자 스토리지에 기록합니다. 6개월 후인 8월에 환자가 업데이트와 함께 다시 연락합니다: "내 정기 예약이 목요일 오후 2시로 변경되었습니다."

시간에 따른 변경 사항을 추적하는 메모리 시스템이 없으면 클리닉이나 예약 어시스턴트에서 흔히 발생하는 실패가 일어납니다: 환자의 정기 예약이 변경되었지만 어시스턴트는 여전히 이전 시간대를 제안합니다. 예약 시스템은 과거 기록을 참조하여 연초의 예약 시간을 확인하고, 모순된 일정 슬롯을 제공하거나 화요일에 예약을 시도합니다. 이를 방지하려면 어시스턴트가 시간 순서에 따른 사실을 기록하여 후속 질문이 올바른 요일로 처리되도록 해야 합니다.

## 쓰기 작업이 202로 응답할 수 있는 이유

애플리케이션이 업데이트된 예약을 스토리지로 보낼 때 네트워크나 내부 처리가 클라이언트의 타임아웃 예산보다 오래 걸릴 수 있습니다. 연결을 무기한 유지하거나 설명 없이 실패하는 대신, API는 쓰기 결과를 제시간에 확인할 수 없을 때 request id와 함께 202로 응답합니다.

이런 일이 발생하면 개발자들은 초기 시도를 추적하지 않고 동일한 쓰기를 즉시 다시 실행하는 실수를 자주 범합니다. 맹목적인 재시도를 보내면 경쟁 상태나 불필요한 중복 작업이 발생할 수 있습니다. AINS Brain을 사용하면 쓰기 작업이 202를 반환할 때 GET /v1/requests/{request_id}가 stored, not_stored 또는 review를 반환합니다.

결과가 기록될 때까지 202 이후 몇 분 동안 상태 읽기가 404로 응답할 수 있습니다. 이러한 동작 때문에 `waitForRequest`로 폴링하거나 `getRequest`로 검사하면 코드가 요청이 완전히 처리될 때까지 대기할 수 있습니다. 또한 Idempotency-Key를 보내면 재시도 시 동일한 키를 보내더라도 쓰기가 한 번만 저장되고 한 번만 청구됩니다. Idempotency-Key는 이를 보낸 API 키에 속합니다: 다른 API 키는 그 응답을 재생하지 않습니다.

retain이 under review 상태가 되면 under review 상태에서의 재전송은 키의 24시간 동안 202를 다시 받고, 그 이후에는 첫 번째 요청의 status_url과 함께 409 under_review를 받습니다. SDK는 해당 409에 대해 UnderReviewError를 발생시킵니다.

## 요청 상태 대기하기

AINS Brain은 도쿄 리전(asia-northeast1)에서 퍼블릭 베타로 운영 중입니다. 카드 등록 없이 무료 테스트 키를 사용할 수 있으며, 라이브 키는 선불 크레딧을 사용합니다.

다음 TypeScript 코드는 새 예약 업데이트를 전송하고, 쓰기가 202로 응답하는지 감지하고, 해당 상태를 대기한 후, 최신 예약 시간을 검색하는 방법을 보여줍니다.

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

// 업데이트된 예약 시간 유지
const retainResponse = await brain.retain({
  occurred_at: "2026-08-12T08:30:00Z",
  text: "My regular appointment moved to Thursdays at 2pm.",
  user_id: "clinic",
});

if (isPending(retainResponse)) {
  // 쓰기가 202로 응답할 때 요청 상태 대기
  const requestStatus = await brain.waitForRequest(retainResponse);
  console.log(requestStatus.status);
  console.log(requestStatus.charged);
} else {
  console.log(retainResponse.facts);
}

// 현재 정기 예약 조회
const recallResponse = await brain.recall({
  query: "When is my regular appointment?",
  user_id: "clinic",
});

console.log(recallResponse.facts);
```

`retain`이 확인되지 않은 결과를 만나면 message, request_id, status, status_url 필드가 포함된 대기 응답 객체로 확인됩니다. 이 객체를 `brain.waitForRequest`에 전달하면 요청이 완료될 때까지 상태를 폴링하여 at, charged, op, request_id, status 필드가 포함된 요청 상태 응답으로 처리됩니다. 쓰기가 성공적으로 완료되면 status 필드는 stored를 반환합니다.

쓰기가 완료된 후 "When is my regular appointment?"라는 쿼리로 `brain.recall`을 호출하면 facts, units, user_id가 포함된 회상 응답이 반환됩니다. facts 배열에는 fact "The user's regular appointment moved to Thursdays at 2pm."이 포함된 회상된 사실이 들어가며, 2월의 이전 예약 사실은 대체됩니다.

## 어시스턴트에서 사용하는 방법

클리닉 예약 워크플로에서 대화는 환자의 요청을 수집하는 작업과 클리닉 데이터베이스에 대해 작업을 확인하는 작업 사이를 번갈아 진행합니다. 환자가 반복 일정의 변경을 언급할 때마다 해당 진술을 해당하는 타임스탬프 및 사용자 식별자와 함께 `brain.retain`으로 직접 전달하십시오.

항상 `isPending`을 사용하여 쓰기 작업이 즉각적인 결과를 반환했는지 대기 상태를 반환했는지 확인하십시오. `isPending`이 true를 반환하면 애플리케이션은 `brain.waitForRequest`를 호출하거나 나중에 `brain.getRequest`를 통해 상태를 검사할 수 있습니다. 이 단계는 어시스턴트가 환자에게 확인 메시지를 생성하기 전에 데이터베이스 상태가 확정되었음을 보장합니다.

어시스턴트가 4월에 어떤 예약 슬롯이 활성화되어 있었는지 확인하는 것처럼 과거 상태를 재구성해야 하는 경우, 4월과 같은 이전 날짜로 설정된 `as_of`를 `brain.recall`에 전달할 수 있습니다. 그 시나리오에서 메모리는 목요일이 아닌 화요일을 반영하여 해당 시점의 일정에 대한 역사적 현실과 일치합니다. 현재 이용 가능 여부를 조회할 때 메모리는 목요일을 반영합니다.

대기 중인 쓰기 작업이 처리되기를 기다리고 안전한 멱등성 키를 통해 재시도를 관리함으로써 어시스턴트는 일정 불일치를 제거하고 정기 예약을 정확하게 유지합니다.

## 사용해 보기

https://dev-brain.ai-no-te.io/?ref=blog-clinic-booking-assistant-pending 에서 대기 중인 쓰기 상태 확인과 날짜가 지정된 클리닉 메모리 테스트를 시작하십시오.
