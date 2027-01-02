---
title: "미용실 어시스턴트를 위한 과거 시점 기준 사실 조회"
description: "AINS Brain을 사용하여 날짜가 지정된 미용실 예약을 저장하고, 현재 유효한 내용과 함께 과거 특정 시점에 유효했던 내용을 조회합니다."
slug: "salon-booking-assistant-as-of"
lang: "ko"
date: "2027-01-02"
topic: "salon-booking-assistant-as-of"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

단골 고객이 미용실에 정기 예약을 잡습니다. 2월에 그녀는 어시스턴트에게 자신의 정기 헤어 예약이 화요일 오전 9시라고 말합니다. 6개월 후인 8월, 개인 일정이 변경되어 정기 헤어 예약이 목요일 오후 2시로 변경되었음을 미용실 직원에게 알립니다. 나중에 4월에 예약된 건에 대한 질문이 발생합니다. 최신 메시지만 기억하거나 시간 순서를 혼동하는 어시스턴트는 과거 예약을 현재 일정과 비교하여 평가하거나, 봄 동안 어떤 시간대가 유효했는지 혼란을 겪게 됩니다.

## The Memory Problem

고객이 일정을 변경할 때 단순한 키-값 저장소나 대화 기록은 실패하기 쉽습니다. 고객의 정기 예약이 이동되었습니다. 어시스턴트가 여전히 이전 시간대를 제안하거나, 새로운 시간대가 이전의 모든 대화에 걸쳐 항상 활성 선호도였다고 가정합니다. 미용실 직원이 지난 4월 화요일에 예약된 이유를 검토할 때, 현재 기록과 대조해 확인하면 그 4월 예약이 잘못된 것처럼 보입니다. 자동화된 서비스가 오늘 유효한 것은 무엇이든 항상 유효했다고 가정하면, 잘못된 고객에게 방문이 예약되었다고 결론지을 수 있습니다.

시간 인식 기능이 없으면 메모리 기록은 이전의 현실을 덮어쓰거나 서로 다른 기간 동안 유효했던 두 가지 사실을 혼합합니다. 대체된 사실을 버리면 이전 결정을 감사할 수 없습니다. 반면에 시간 경계 없이 모든 진술을 유지하면 데이터베이스에 상충되는 두 선호 사항이 나란히 나타날 때 혼란이 발생합니다.

## How as_of Works

이 라이프사이클을 관리하기 위해 AINS Brain은 날짜가 지정된 사실을 통해 이벤트가 발생한 시점을 추적합니다. `as_of` 기능은 미리 보기 상태입니다. 조회 쿼리에 `as_of`를 전달하면 API는 현재 알려진 바를 바탕으로 해당 과거 날짜에 유효했던 사실로 응답합니다. 이전 시간대는 이동 전에 나타나고, 새 시간대는 이동 후에 나타납니다. 사실이 아닌 것으로 밝혀진 사실은 절대 나타나지 않습니다. `as_of`를 생략하면 쿼리는 바로 지금 유효한 내용을 반환합니다.

조회 기능 자체도 미리 보기 상태입니다. 호출되면 일반 텍스트로 질문에 답변하는 사실을 가장 근접하게 일치하는 순서대로 반환하며, 각 사실에는 발언 시점, 출처에 대한 한 문장, 그리고 해당 메시지에 사실이 아닌 것으로 정정된 진술이 포함되어 있지 않은 한 원본 문장이 포함됩니다. 테스트 키에는 알려진 차이점이 있습니다. occurred_at이 적용되지 않으므로 as_of는 데모 사용자의 날짜로만 응답합니다.

이 시나리오에 대한 자세한 배경 정보는 [Salon booking assistant documentation](https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant)을 방문하십시오.

## TypeScript Implementation

다음 코드는 정확한 과거 날짜와 함께 연속된 두 개의 예약 업데이트를 저장하고, 4월에 유효했던 내용을 쿼리하며, 현재 유효한 내용을 쿼리하는 방법을 보여줍니다.

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageAppointments() {
  const userId = "client_482";

  // Store the original appointment set in February
  const firstRetain = await brain.retain({
    user_id: userId,
    text: "My regular hair appointment is on Tuesdays at 9am.",
    occurred_at: "2026-02-05T08:30:00Z",
  });

  if (isPending(firstRetain)) {
    console.log(firstRetain.message);
  } else {
    console.log(firstRetain.facts);
    console.log(firstRetain.units);
  }

  // Store the updated appointment moved in August
  const secondRetain = await brain.retain({
    user_id: userId,
    text: "My regular hair appointment moved to Thursdays at 2pm.",
    occurred_at: "2026-08-12T08:30:00Z",
  });

  if (isPending(secondRetain)) {
    console.log(secondRetain.message);
  } else {
    console.log(secondRetain.superseded);
    console.log(secondRetain.user_id);
  }

  // Recall facts as they stood in April
  const pastRecall = await brain.recall({
    user_id: userId,
    query: "When is my regular hair appointment?",
    as_of: "2026-04-01T00:00:00Z",
  });

  for (const item of pastRecall.facts) {
    console.log(item.fact);
    console.log(item.said_at);
    console.log(item.why);
    console.log(item.source_text);
  }

  // Recall facts as they stand currently
  const currentRecall = await brain.recall({
    user_id: userId,
    query: "When is my regular hair appointment?",
  });

  for (const item of currentRecall.facts) {
    console.log(item.fact);
    console.log(item.effective_from);
    console.log(item.recorded_at);
  }
}

manageAppointments();
```

`firstRetain` 호출은 `facts` 및 `units`와 같은 필드를 반환하며, `secondRetain`은 시간대를 업데이트할 때 `superseded` 및 `user_id`를 채웁니다. `pastRecall` 응답은 `said_at`, `why`, `source_text`와 같은 메타데이터와 함께 화요일 시간에 일치하는 `facts`를 반환하는 반면, `currentRecall`은 `effective_from` 및 `recorded_at` 값과 함께 업데이트된 목요일 시간대를 포함하는 `facts`를 반환합니다.

## Using Recalled Facts in an Assistant

AINS Brain은 사용자를 대신해 답변을 작성하지 않으며 사실을 반환합니다. 또한 최종 사용자가 접근 권한을 부여하지 않는 한 최종 사용자 간에 검색을 수행하지 않습니다. 수신되는 대화를 처리할 때 애플리케이션은 고객의 질문을 recall 엔드포인트로 전달합니다. 사용자가 다가오는 일정에 대해 질문하는 경우 현재 상태를 수신하기 위해 과거 시간을 지정하지 않고 조회를 수행합니다. 대화가 이전 날짜와 관련이 있거나 과거 일정 충돌을 확인해야 하는 경우 해당 특정 시간으로 설정된 `as_of`를 제공합니다.

사실이 전달되면 애플리케이션 로직은 이를 대화 핸들러에 전달합니다. 반환된 각 레코드는 세부 정보가 설정된 시점에 대해 검증 가능한 데이터를 제공하므로 어시스턴트는 잘못된 변경이나 대체된 일정에 따른 방문 예약을 방지합니다. 서비스는 `why` 및 `source_text`를 검사하여 캘린더 변경을 확인하기 전에 일정의 출처를 검증할 수 있습니다. 이는 고객의 과거 기록을 존중하면서 운영 연속성을 보호합니다.

## Try it

AINS Brain은 2026-12-07에 출시되었으며 Tokyo 리전(asia-northeast1)에서 공개 베타로 제공 중입니다. 카드 없이 무료 테스트 키를 사용할 수 있으며, 라이브 키는 선불 크레딧을 사용합니다. 개발자 콘솔을 살펴보고 https://dev-brain.ai-no-te.io/?ref=blog-salon-booking-assistant-as-of 에서 메모리 기능을 사용해 보세요.
