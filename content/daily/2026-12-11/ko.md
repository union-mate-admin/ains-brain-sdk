---
title: "고객 지원 메모리: 날짜가 지정된 사실 보존 및 회상"
description: "TypeScript 환경에서 AINS Brain SDK를 사용하여 최종 사용자가 말한 내용을 타임스탬프와 함께 저장하고 질문에 답하는 사실을 회상합니다."
slug: "customer-support-store-and-recall-facts"
lang: "ko"
date: "2026-12-11"
topic: "support-agent-store-recall"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-11","differences":[]}
published: {}
---

## 배송지 주소 문제

한 고객이 2월에 지원 채팅을 통해 간단한 요청을 전달합니다: "Please ship my orders to 12 Elm Street, Leeds." 지원 시스템은 해당 메시지를 기록합니다. 몇 달 동안 문제 없이 모든 작업이 진행되며 패키지는 요청된 장소로 도착합니다. 그 해 9월, 고객은 변경 사항을 알리기 위해 지원 채팅으로 돌아옵니다: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on." 해당 업데이트 직후 주문이 접수됩니다.

그러나 시스템은 패키지를 12 Elm Street, Leeds로 발송합니다.

고객은 명시적인 지침을 전달했음에도 이전 주소로 배송된 사실에 실망하며 지원팀에 다시 문의합니다. 이러한 시나리오는 자동화된 고객 서비스에서 흔히 발생하는 오류를 보여줍니다.

## 에이전트가 잘못 처리하는 이유

고객은 이사했습니다. 여러분의 지원 에이전트는 여전히 이전 주소로 배송합니다. 대화 기록이 수개월 또는 수년에 걸쳐 축적되면, 자동화 시스템은 기록 내에서 상충하는 여러 진술을 마주하게 됩니다. 두 주소 모두 과거 채팅 기록 안에 존재합니다.

각 진술이 발생한 시점과 새로운 진술이 이전 진술을 어떻게 수정하는지 추적하지 않으면, 에이전트는 두 문장을 모두 유효한 사실로 취급합니다. 단순히 더 일찍 기록되었다는 이유로 이전 기록을 먼저 찾거나 두 진술을 동일한 비중으로 다룰 수 있습니다. 어떤 진술이 고객의 현재 상태를 반영하는지 스스로 구분할 수 없습니다. 9월의 진술이 2월의 진술을 대체한다는 점을 인식하지 못합니다.

## API 개념

AINS Brain은 AI 에이전트를 위한 메모리 API입니다. 이 서비스는 퍼블릭 베타 상태입니다(도쿄 리전, asia-northeast1). 앱의 각 최종 사용자에 대해 날짜가 지정된 사실을 저장합니다.

두 가지 핵심 작업이 이 상황을 해결합니다: retain 및 recall입니다. 두 기능 모두 프리뷰 상태입니다.

retain 작업(`POST /v1/memories`)은 한 최종 사용자에 대한 텍스트를 사실 형태로 저장하며, 각각 출처 문장 및 발언 시점을 포함합니다. 동일한 대상에 대한 새로운 사실은 이전 사실을 대체하며, 이전 사실은 기록에 유지됩니다. 파일, 이미지 또는 오디오는 저장하지 않습니다. 저장된 사실이 애초에 사실이 아니었다고 스스로 판단하지 않습니다.

recall 작업(`POST /v1/recall`)은 일반 텍스트 질문에 답하는 사실들을 가장 일치하는 순서대로 반환하며, 각 사실의 출처 문장, 발언 시점, 출처에 대한 설명을 함께 제공합니다. 답변 문장을 직접 작성하지 않으며 사실을 반환합니다. 접근 권한을 부여하지 않는 한 최종 사용자 간 교차 검색을 수행하지 않습니다.

사실에 날짜를 부여하고 원본 출처 문장에 연결함으로써, API는 이전 사실을 이력에 보존하면서 현재 참인 상태에 대한 정확한 그림을 유지합니다.

## TypeScript 코드 샘플

`ains-brain` npm 패키지는 서비스에 직접 연결됩니다. 클라이언트를 초기화하고, 두 사용자 진술을 보존하며, 주문 배송지에 답하는 사실을 회상하는 방법은 다음과 같습니다:

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

// Store the initial delivery address from February
await brain.retain({
  user_id: "user-123",
  text: "Please ship my orders to 12 Elm Street, Leeds.",
  occurred_at: "2026-02-03T10:00:00Z"
});

// Store the updated delivery address from September
await brain.retain({
  user_id: "user-123",
  text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on.",
  occurred_at: "2026-09-14T10:00:00Z"
});

// Recall the active facts answering where orders should ship
const response = await brain.recall({
  user_id: "user-123",
  query: "Where should my orders ship?"
});

for (const item of response.facts) {
  // Print the recalled fact text and the sentence it originated from
  console.log(item.fact);
  console.log(item.source_text);
}
```

## 에이전트에서 사용하는 방법

이를 에이전트 워크플로에 통합하는 과정은 두 단계로 구성됩니다: 채팅 상호작용 중 수신 메시지를 저장하고, 작업을 수행하기 전에 사실을 회상하는 것입니다.

지원 채팅 상호작용이 발생하면 최종 사용자 텍스트를 `occurred_at` 타임스탬프와 함께 `brain.retain`으로 직접 전달합니다. 본 예시에서 첫 번째 호출은 다음 사실을 저장합니다: "The user wants their orders shipped to 12 Elm Street, Leeds." 고객이 9월에 변경 사항을 전달하면, `text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on."` 및 `occurred_at: "2026-09-14T10:00:00Z"`를 사용하여 `brain.retain`을 다시 호출합니다. retain 메서드는 새로운 사실을 저장합니다: "The user moved and requested orders be shipped to 4 Harbour Road, Bristol from now on." 반환된 `superseded` 배열 아래에 이전 사실이 나열되어 2월 주소가 대체되었음을 확인해 줍니다.

주문 발송이나 고객 문의 응답과 같이 조치에 고객 세부 정보가 필요한 경우, "Where should my orders ship?"과 같은 질문과 함께 `brain.recall`을 호출합니다. API는 해당 사용자에 대해 저장된 사실을 검사합니다. 만료된 데이터를 반환하는 대신, `brain.recall`은 4 Harbour Road, Bristol을 가리키는 유효한 사실을 산출합니다. `response.facts`에 반환된 각 항목은 `fact`, `source_text`, `said_at`, `effective_from`, `why`를 포함한 구조화된 속성을 제공합니다. `why` 속성은 해당 사실이 어디에서 유래했는지 설명하는 문장을 제공하여 에이전트가 특정 주소가 선택된 이유를 감사할 수 있도록 합니다.

애플리케이션이 과거 특정 시점에 유효했던 정보를 파악해야 하는 경우, `brain.recall`은 `as_of` 타임스탬프도 허용합니다. 예를 들어 `as_of: "2026-05-01T00:00:00Z"`로 `brain.recall`을 호출하면 이전 사실이 나타납니다: "The user wants their orders shipped to 12 Elm Street, Leeds." 이 기능을 통해 지원 기록을 시간 경과에 따라 온전히 추적할 수 있으며 현재 작업에서의 배송 오류 위험을 방지할 수 있습니다.

## 사용해 보기

AINS Brain은 퍼블릭 베타로 운영 중입니다(도쿄 리전, asia-northeast1). 카드 없이 무료 테스트 키를 사용할 수 있으며, 라이브 키는 선불 크레딧을 사용합니다. 자세한 내용을 확인하고 시작하려면 https://dev-brain.ai-no-te.io/?ref=blog-support-agent-store-recall 방문하세요.
