---
title: "미용실 예약 어시스턴트에서 대기 중인 쓰기 처리하기"
description: "AINS Brain을 사용하여 202 대기 중인 쓰기를 처리하고 미용실 예약을 저장할 때 상태를 기다리는 방법을 알아봅니다."
slug: "handling-pending-salon-booking-writes"
lang: "ko"
date: "2026-12-30"
topic: "salon-booking-assistant-pending"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

단골 고객이 일정을 확인하기 위해 미용실에 문의합니다. 2월에 고객은 정기 헤어 예약이 화요일 오전 9시라고 밝혔습니다. 6개월 후인 8월에 고객은 정기 헤어 예약이 목요일 오후 2시로 변경되었다고 다시 연락합니다. 나중에 고객이 정기 헤어 예약이 언제인지 물어볼 때, 적절한 기억 처리가 없는 어시스턴트는 변경 사항을 등록하지 못하거나 이전 시간대를 제시할 수 있습니다.

일정 변경 사항을 추적하는 것은 [미용실 예약 어시스턴트](https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant)의 핵심 작업입니다. 그러나 실제 네트워크 호출은 일시적인 지연을 겪습니다. 쓰기 작업이 즉시 완료되지 않아 자동화된 어시스턴트는 업데이트된 목요일 시간이 성공적으로 저장되었는지 확신하지 못할 수 있습니다. 추측하거나, 오류를 묵인하거나, 예약 캘린더를 엉망으로 만들 수 있는 중복 요청을 보내는 대신, 어시스턴트는 비동기 결과를 처리할 명시적인 방법이 필요합니다.

## 쓰기가 대기 상태가 되는 이유

기억 사실을 저장할 때 결과를 제시간에 확인할 수 없는 경우 쓰기 작업은 요청 ID와 함께 202로 응답할 수 있습니다. 코드에서 모든 성공적인 호출이 저장된 사실의 확정된 목록을 즉시 반환한다고 가정하면, 확인되지 않은 쓰기로 인해 애플리케이션은 무슨 일이 일어났는지 불확실한 상태로 남게 됩니다.

멱등성 키 없이 맹목적으로 재시도하면 중복 항목이 발생할 수 있습니다. Idempotency-Key를 전송하고 재시도 시 동일한 키를 전송하면 쓰기는 한 번 저장되고 한 번 청구됩니다. 키는 이를 전송한 API 키에 속합니다. 즉, 다른 API 키는 그 응답을 재생하지 않습니다. 새 키는 새 요청입니다. 또한 확인되지 않은 쓰기가 202 응답을 반환할 때 검토 중인 동안 해당 쓰기를 다시 전송하면 키의 24시간 동안 계속 202를 반환하고, 그 후에는 첫 번째 요청의 status_url과 함께 409 under_review를 반환합니다. SDK는 해당 409에 대해 UnderReviewError를 발생시킵니다. 또한 상태 읽기는 결과가 기록될 때까지 202 이후 몇 분 동안 404로 응답할 수 있습니다.

## API 개념: 요청 상태 대기

202로 응답하는 쓰기를 처리하기 위해 AINS Brain은 내장 메서드와 상태 엔드포인트를 제공합니다. 이 서비스는 도쿄 리전(asia-northeast1)에서 운영되는 퍼블릭 베타 상태입니다. 카드 없이 무료 테스트 키를 사용할 수 있으며, 라이브 키는 선불 크레딧을 사용합니다.

`retain` 호출이 즉각적인 완료 대신 대기 중인 결과를 생성하는 경우 응답에는 `request_id`, `status`, `status_url` 및 `message`가 포함됩니다. `getRequest`를 사용하여 결과를 검사하거나 `waitForRequest`를 사용하여 작업이 해결될 때까지 기다릴 수 있습니다. 두 메서드 모두 백그라운드 작업이 정착된 상태에 도달할 때까지 확인합니다. 상태 읽기는 최종적으로 `stored`, `not_stored` 또는 `review`를 보고합니다.

`isPending`을 확인하면 로직이 보호되어 애플리케이션이 확정된 결과의 필드가 준비되었을 때만 이를 읽도록 보장합니다. `isPending`이 true이면 코드는 완료된 retain 작업의 필드에 직접 접근하지 않아야 함을 알게 되어 결과가 확인되지 않은 상태에서 런타임 실수를 방지합니다.

## 대기 중인 요청 확인 구현

다음은 SDK를 사용하여 미용실 예약 업데이트를 유지하고, 쓰기가 대기 중인지 감지하며, 최종 상태를 기다리는 방법을 보여주는 TypeScript 예제입니다.

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function recordSalonAppointment() {
  const userId = "user_salon_101";

  // Retain the updated appointment slot
  const retainResult = await brain.retain(
    {
      user_id: userId,
      occurred_at: "2026-08-12T08:30:00Z",
      text: "My regular hair appointment moved to Thursdays at 2pm.",
    },
    {
      idempotencyKey: "salon-booking-move-2026-08-12",
    }
  );

  if (isPending(retainResult)) {
    // The write outcome could not be confirmed in time
    const pendingId = retainResult.request_id;

    // Wait for the request status to resolve
    const finalStatus = await brain.waitForRequest(retainResult);
    const currentStatus = await brain.getRequest(pendingId);
    return finalStatus.status === "stored" ? currentStatus.status : finalStatus.status;
  } else {
    // The write completed immediately
    const factsCount = retainResult.facts.length;
    return factsCount > 0 ? "stored" : "not_stored";
  }
}
```

`retain`이 직접 완료되면 `already_stored`, `facts`, `superseded`, `units`, `user_id`를 반환합니다. 202를 반환하면 `retain`은 `message`, `request_id`, `status`, `status_url`이 포함된 대기 객체를 생성하며, `waitForRequest`와 `getRequest`는 `at`, `charged`, `op`, `request_id`, `status`를 반환합니다.

## 어시스턴트에서 대기 확인 사용하기

고객에게 예약 업데이트를 확인하기 전에 `retain`의 반환 값을 검사하세요. `isPending`이 true로 평가되면 쓰기가 취소된 것으로 처리하지 마세요. 추가 업데이트 일정을 잡거나 고객에게 예약 시간이 확보되었다고 알리기 전에 대기 중인 응답이나 해당 `request_id`를 `waitForRequest`에 전달하세요.

`waitForRequest`가 완료되면 `status`가 `stored`인지 확인하세요. 상태가 `stored`인 경우 고객의 새로운 목요일 시간대가 화요일 시간대를 대체한 것입니다. 상태가 `review` 또는 `not_stored`인 경우 어시스턴트는 미용실 고객에게 이중 예약을 하거나 모순된 정보를 제공하지 않고 일시 중지할 수 있습니다. 즉시 저장을 가정하기보다 상태를 확인함으로써 미용실 어시스턴트는 모든 대화에서 예약 기록을 일관되게 유지합니다.

## 직접 사용해 보기

미용실 예약 워크플로에서 대기 중인 쓰기를 깔끔하게 처리하세요. https://dev-brain.ai-no-te.io/?ref=blog-salon-booking-assistant-pending 에서 등록하고 빌드를 시작하세요.
