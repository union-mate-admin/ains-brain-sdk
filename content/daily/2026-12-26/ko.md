---
title: "AI 컴패니언 앱에서 재시도를 안전하게 처리하기"
description: "중복 과금이나 중복 저장된 데이터 없이 메모리 쓰기를 안전하게 재시도하기 위해 AINS Brain에서 멱등성 키를 사용하는 방법을 알아보세요."
slug: "handling-retries-safely-companion-app"
lang: "ko"
date: "2026-12-26"
topic: "ai-companion-retries"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"fail","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["code: retain() takes an object (RetainRequest)"]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

## 갑작스러운 연결 끊김

1월에 한 최종 사용자가 개인 저널링 앱에 간단한 일과를 공유했습니다: "나는 매일 아침 출근 전에 저널을 씁니다." 8개월 후인 9월에 사용자는 일상의 리듬을 조정하고 업데이트를 기록했습니다: "나는 이제 저녁에 잠들기 전에 저널을 씁니다."

사용자가 해당 저녁 일과를 제출한 바로 그 순간 일시적인 네트워크 오류로 인해 클라이언트 연결이 끊어졌습니다. 앱은 업데이트를 보냈지만 응답 패킷이 사라졌습니다.

## 네트워크 문제가 추가 요금으로 이어지는 이유

요청이 서버에 도달한 후 네트워크 연결이 끊어지면 클라이언트는 무슨 일이 일어났는지 알 수 없습니다. 소켓이 닫히기 전에 쓰기가 성공했는지, 아니면 들어오는 도중에 패킷이 손실되었는지 알 수 없습니다.

클라이언트가 식별자 없이 메모리 쓰기를 다시 보내면 표준 백엔드는 이를 완전히 별개의 항목으로 처리합니다. 첫 번째 쓰기가 실제로 도달했다면 두 번째 요청은 중복 작업을 트리거합니다. 더 나쁜 것은 모든 쓰기가 선불 크레딧을 소비하는 종량제 시스템에서 사용자와 개발자가 단일 문장에 대해 두 번 비용을 지불한다는 것입니다. 저널링 도우미에서는 이중 청구되거나 사용자의 사실 기록을 손상시키지 않으면서 불안정한 모바일 연결 전반에서 안정적인 전달이 필요합니다.

## 멱등성 키를 사용한 안전한 재시도

AINS Brain은 도쿄 리전(asia-northeast1)에서 퍼블릭 베타 상태입니다. 최종 사용자 애플리케이션을 위한 메모리 스토리지를 제공합니다. 프리뷰 상태인 retain 기능은 원시 텍스트에서 날짜가 지정된 사실을 저장합니다. POST /v1/memories는 한 최종 사용자의 텍스트를 사실로 저장하며, 각 사실에는 그것이 나온 문장과 그것이 언급된 시점이 포함됩니다. 동일한 대상에 대한 새로운 사실이 이전 사실을 대체하고, 이전 사실은 기록에 남아 있습니다. 파일, 이미지 또는 오디오를 저장하지 않습니다. 저장된 사실이 결코 사실이 아니었다고 자체적으로 결정하지 않습니다. 이 동작은 대역을 대상으로 테스트되었습니다.

중복 기록과 중복 과금을 방지하기 위해 AINS Brain은 멱등성 키를 통한 안전한 재시도를 지원합니다. Idempotency-Key를 보내고 재시도할 때 동일한 키를 보내면 쓰기가 한 번 저장되고 한 번 청구됩니다. 새 키는 새 요청입니다. 키는 이를 전송한 API 키에 속하며, 사용자의 다른 API 키가 해당 답변을 다시 재생하지 않습니다.

서버에서 쓰기가 성공했지만 클라이언트가 응답을 읽기 전에 연결이 끊어지면 클라이언트는 완전히 동일한 키로 재시도합니다. 서비스는 재사용된 키를 감지하고 작업을 다시 실행하는 대신 저장된 답변을 반환합니다.

## 재시도 루프로 사실 저장하기

TypeScript와 npm의 `ains-brain` 패키지를 사용하여 사용자의 저녁 저널 일과를 retain하는 방법은 다음과 같습니다. 쓰기에 안정적인 키를 할당하고 연결 실패가 발생하면 이를 재사용합니다.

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
    // 초기 쓰기 시도
    result = await brain.retain(payload, { idempotencyKey });
  } catch (error) {
    if (error instanceof ConnectionError) {
      // 동일한 키로 동일한 호출 재시도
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

작업이 완료되면 `brain.retain`은 `already_stored`, `facts`, `superseded`, `units`, `user_id`가 포함된 답변으로 확인됩니다. 재시도 시 완전히 동일한 키가 전송되었기 때문에 쓰기가 한 번 저장되고 한 번 청구되어 중복 과금 없이 저장된 사실과 단위를 반환합니다.

## 에이전트에서 사용하는 방법

앱에서 제출된 각 턴이나 저널 항목에 대해 결정론적 키를 생성하는 파이프라인으로 사용자 대화 수집을 래핑하세요.

최종 사용자가 저널 체크인을 제출할 때 내부 메시지 식별자에서 멱등성 문자열을 파생시킵니다. 호출별 옵션 내부에서 이 문자열을 `brain.retain`에 전달합니다. 백그라운드 워커나 모바일 클라이언트에 타임아웃이 발생하거나 연결이 끊어지거나 다시 시작되는 경우 해당 동일한 키로 루틴을 다시 시작하세요. AINS Brain은 이전 시도를 식별하고 재처리 없이 저장된 사실 데이터를 반환하며 중복 청구로부터 선불 크레딧을 보호합니다.

## 사용해 보기

카드 없이 무료 테스트 키를 사용할 수 있으며, 라이브 키는 선불 크레딧을 사용합니다.

https://dev-brain.ai-no-te.io/?ref=blog-ai-companion-retries 에서 시작하세요
