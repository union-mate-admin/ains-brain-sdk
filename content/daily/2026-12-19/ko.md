---
title: "영업 통화 메모: 날짜와 함께 고객사 팩트 저장 및 회상하기"
description: "AINS Brain을 통해 날짜가 포함된 영업 메모를 저장하고, 원본 문장을 온전히 유지한 채 일반 질문에 대한 팩트를 회상하세요."
slug: "sales-call-notes-store-recall"
lang: "ko"
date: "2026-12-19"
topic: "sales-call-notes-store-recall"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-19","differences":[]}
published: {}
---

## 오래된 고객사 팩트

영업 담당자가 중요 고객사와의 예정된 후속 미팅을 준비합니다. 올해 초인 2월 정기 리뷰 통화에서 고객사 담당자는 주요 연락처가 IT 총괄인 Dana Lee라고 밝혔습니다. 몇 달이 흘렀습니다. 올해 후반인 9월, 고객은 다른 전화 통화에서 인사 변경 사항을 공유했습니다. 현재 주요 연락처는 IT 총괄인 Sam Ortiz라는 내용이었습니다.

후속 대화 직전 브리핑을 받기 위해 담당자가 자동화된 어시스턴트를 확인할 때, 어시스턴트는 이전 메모에서 가져온 오래된 세부 정보를 제시합니다. 고객사의 주요 연락처가 바뀌었습니다. 어시스턴트는 여전히 담당자에게 이전 담당자를 바탕으로 준비를 시킵니다.

이러한 실패는 시스템이 통화 메모와 업데이트를 날짜가 없는 서술형 조각으로 다룰 때 발생합니다. 개별 팩트에 직접 연결된 타임스탬프가 없으면, 소프트웨어는 어떤 메모가 현재의 현실을 나타내고 어떤 메모가 과거에 속하는지 구별할 수 없습니다. 담당자는 잘못된 이름을 준비한 채 대화에 들어갑니다.

## API 개념

AINS Brain은 각 최종 사용자에 대한 날짜별 팩트를 저장하는 AI 에이전트용 메모리 API를 제공하여 이 문제를 해결합니다. 도쿄 리전(asia-northeast1)에서 퍼블릭 베타로 제공되는 이 서비스는 시간에 따른 팩트의 저장 및 조회를 위해 설계된 고유한 메서드를 제공합니다. `retain` 기능은 프리뷰 상태이며, `recall` 기능 또한 프리뷰 상태입니다.

POST /v1/memories는 한 명의 최종 사용자에 대한 텍스트를 팩트로 저장하며, 각 팩트에는 유래된 원본 문장과 발화된 시점이 포함됩니다. 동일한 대상에 대한 새로운 팩트는 이전 팩트를 대체하고, 이전 팩트는 히스토리에 유지됩니다. 파일, 이미지 또는 오디오는 저장하지 않습니다. 저장된 팩트가 처음부터 사실이 아니었다고 자체적으로 판단하지 않습니다.

POST /v1/recall은 일반 텍스트 질문에 답변하는 팩트를 가장 일치하는 항목부터 순서대로 반환하며, 각 항목에는 원본 문장, 발화된 시점, 그리고 출처에 대한 문장이 포함됩니다. 질문에 대한 답변을 직접 작성하지 않으며 팩트만을 반환합니다. 접근 권한을 부여하지 않는 한 여러 최종 사용자 간 교차 검색을 수행하지 않습니다.

시스템이 모든 관찰의 타임라인을 추적하므로, 애플리케이션은 현재 사실인 내용에 대해 일반 질문을 던지거나 `as_of` 매개변수를 사용하여 이전 특정 시점의 고객사 상태를 살펴볼 수 있습니다.

## TypeScript 구현

공식 `ains-brain` npm 패키지를 사용하여 API와 상호 작용할 수 있습니다. 클라이언트 초기화에는 API 키와 선택적 구성 설정이 사용됩니다. 이 예제에서는 2월에 기록된 메모를 저장하고, 9월에 기록된 대체 메모를 저장한 후, 현재 팩트에 대한 쿼리와 5월 기준의 과거 팩트에 대한 쿼리 두 가지를 수행합니다.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

// 2월 통화에서 나온 초기 메모 저장
const firstNote = await brain.retain({
  user_id: "sales",
  text: "Our main contact is Dana Lee, head of IT.",
  occurred_at: "2026-02-20T15:00:00Z",
});

// 9월 통화에서 나온 대체 메모 저장
const secondNote = await brain.retain({
  user_id: "sales",
  text: "Our main contact is now Sam Ortiz, head of IT.",
  occurred_at: "2026-09-01T15:00:00Z",
});

// 계정의 활성 연락처 회상
const currentRecall = await brain.recall({
  user_id: "sales",
  query: "Who is our main contact?",
});

// 5월 기준 연락처 회상
const pastRecall = await brain.recall({
  user_id: "sales",
  query: "Who is our main contact?",
  as_of: "2026-05-01T00:00:00Z",
});

console.log(secondNote);
console.log(currentRecall.facts[0].fact);
console.log(pastRecall.facts[0].fact);
```

## 결과

업데이트된 내용을 저장할 때, 두 번째 메모 호출 결과는 `facts` 목록에 ID `dbab98df-45ff-4e50-9595-018ceeebdbe7` 및 팩트 텍스트 "Our main contact is now Sam Ortiz, head of IT."를 가진 새 팩트가 포함된 `RetainResponse`를 반환합니다. `superseded` 배열에는 ID `840a6d27-4e05-40ee-9cac-c01c6bf96f6d` 및 팩트 텍스트 "Our main contact is Dana Lee, head of IT."를 가진 이전 레코드가 포함됩니다.

회상 결과를 확인할 때 현재 쿼리는 활성 팩트로 Sam Ortiz를 반환합니다. 반면, `as_of`를 5월의 특정 날짜로 설정하여 회상 쿼리를 실행하면 해당 시점의 활성 팩트였던 Dana Lee가 반환됩니다. `facts` 내부에 반환되는 모든 항목은 `RecalledFact` 인터페이스를 구현하며, `fact`, `source_text`, `said_at`, `why`, `effective_from`, `recorded_at`, `status`, `valid_from`, 그리고 `valid_to`를 제공합니다.

## 에이전트에서 메모리 활용하기

이 패턴을 에이전트 파이프라인의 일부로 활용하려면, 고객 통화나 대화 기록이 생성될 때마다 `brain.retain()`을 호출하세요. 대화 텍스트, `user_id` 아래의 고객 식별자, `occurred_at` 아래의 대화가 발생한 정확한 타임스탬프를 전달합니다.

예정된 미팅 전에 에이전트가 영업 담당자를 지원할 때마다 색인되지 않은 회의 로그에 대한 비정형 검색에 의존하지 마세요. 대신, "Who is our main contact?"와 같이 담당자가 알아야 할 내용으로 `query`를 설정하여 `brain.recall()`을 통해 맞춤형 질문을 전송하세요.

API는 소스 문장 및 타임라인 메타데이터와 직접 연결된 정형 팩트를 반환합니다. 에이전트는 반환된 `facts` 배열에서 `fact`와 `source_text`를 읽어 담당자를 위한 정확한 준비 메모를 작성할 수 있습니다. 담당자가 과거 분기 동안 고객사가 어떻게 구성되었는지 파악해야 하는 경우, `as_of` 매개변수를 지정하면 당시 사실이었던 상태를 가져옵니다.

이러한 방식은 팀 구성원의 역할이 변경되어도 영업 고객사 정보를 정확하게 유지하므로, 에이전트가 만료된 연락처로 담당자에게 브리핑하는 상황을 방지합니다.

## 시작하기

카드 등록 없이 무료 테스트 키를 사용할 수 있으며, 라이브 키는 선불 크레딧을 사용합니다.

https://dev-brain.ai-no-te.io/?ref=blog-sales-call-notes-store-recall 에서 시작하세요.
