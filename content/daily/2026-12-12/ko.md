---
title: "AINS Brain의 테스트 키로 과거 학생 진도 회상하기"
description: "테스트 키가 준비된 데모 인물이 있는 샌드박스에 접근하는 방식과 라이브 키를 사용하기 전에 과거 시점 기준의 날짜가 지정된 사실을 회상하는 방법을 알아봅니다."
slug: "recalling-student-progress-test-keys-as-of"
lang: "ko"
date: "2026-12-12"
topic: "ai-tutor-test-key"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":0.98,"on":"2026-12-12","differences":["Comments in the TypeScript code snippet are in Korean instead of English."]}
published: {}
---

## 주제 이동에 관한 수업

수학 교육과정을 통해 학생을 추적하는 자동화된 튜터를 가정해 보십시오. 연초인 2026-02-10T16:00:00Z에 학생은 "나의 현재 수학 주제는 분수입니다."라고 기록합니다. 몇 달이 지나 2026-10-20T16:00:00Z에 학생은 "나의 현재 수학 주제는 이제 소수입니다."라고 기록합니다. 나중에 튜터는 2026-04-01T00:00:00Z로 예정되었던 복습 과제를 평가해야 합니다.

시간에 대한 명확한 이해가 없으면 흔한 오류가 발생합니다. 학생은 소수로 넘어갔지만 튜터는 여전히 분수 연습 문제를 출제하거나, 반대로 봄 학기 동안에도 학생이 항상 소수를 공부했다고 튜터가 가정해 버립니다. 4월 학습 과정의 맥락에서 "내가 어떤 수학 주제를 공부하고 있나요?"라는 질문을 받았을 때 현재 주제로 답하는 것은 수업 계획의 연속성을 깨뜨립니다.

## 에이전트가 잘못 파악하는 이유

일반적인 에이전트 구성은 이전 기록을 덮어쓰는 정적 저장소나 기본 업데이트에 의존합니다. 에이전트가 새 상태를 기록하면 이전 세부 정보는 사라집니다. 이전 기간에 대해 질문을 받으면 에이전트는 시간 인식이 부족하여 저장소 맨 위에 있는 항목을 그대로 반환합니다.

과거 항목이 원시 기록으로 저장되어 있더라도, 기록 검색은 선택한 시점에 유효했던 상태 대신 더 새로운 진술을 가져오는 경우가 많습니다. 에이전트는 2026-04-01T00:00:00Z에 참이었던 내용과 2026-10-20T16:00:00Z에 참이 된 내용을 분리하지 못합니다.

## API 개념

AINS Brain은 AI 에이전트를 위한 메모리 API입니다. 앱의 각 최종 사용자에 대해 날짜가 지정된 사실을 저장합니다. 이 서비스는 퍼블릭 베타(도쿄 리전, asia-northeast1)로 운영 중입니다.

비용을 들이기 전에 테스트할 수 있도록 카드 없이 무료 테스트 키를 제공합니다. 라이브 키는 선불 크레딧을 사용합니다. 테스트 키는 실제 데이터에 접근하지 않으며 비용이 청구되지 않습니다. 준비된 데모 인물을 읽고 자체의 작은 임시 영역에 씁니다. 모든 응답은 AINS-Environment 헤더에 live 또는 sandbox를 표시합니다. 샌드박스는 임시 환경이며, 작고 키별로 제공되며 실제 메모리의 품질이 아닙니다.

이 서비스는 프리뷰 상태인 `as_of` 기능을 제공합니다. `recall`에 `as_of`를 설정하면 현재 알려진 바를 기준으로 해당 시점에 참이었던 사실로 응답합니다. 테스트 키의 경우 `occurred_at`이 적용되지 않으므로 `as_of`는 데모 인물의 날짜로만 응답합니다. 이를 통해 개발자는 라이브 사용자를 대상으로 지정하기 전에 에이전트가 타임라인 쿼리를 어떻게 처리하는지 검증할 수 있습니다.

## TypeScript 코드 샘플

npm의 `ains-brain` 패키지에서 클라이언트를 제공합니다. 다음 코드는 `as_of`와 함께 `recall`을 사용하는 방법을 보여줍니다.

```ts
import { AinsBrain } from "ains-brain";

// 클라이언트 초기화
const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function run() {
  // 과거 날짜에 참이었던 사실 회상
  const recallResponse = await brain.recall({
    user_id: "tutor",
    query: "Which maths topic am I on?",
    as_of: "2026-04-01T00:00:00Z",
  });

  for (const recalledFact of recallResponse.facts) {
    // 회상된 각 사실 출력
    console.log(recalledFact.fact);
  }
}

run();
```

## 에이전트에서 사용하는 방법

이를 에이전트 워크플로에 통합하려면 네 가지 간단한 단계가 필요합니다.

1. 2026-04-01T00:00:00Z 시점의 진도 평가와 같이 특정 날짜와 관련된 사용자 질문이나 검토 작업을 받습니다.
2. `user_id`, `query`, 그리고 대상 날짜를 `as_of`에 전달하여 `brain.recall`을 호출합니다.
3. `RecallResponse`에서 반환된 `facts` 배열을 읽습니다. 각 `RecalledFact` 항목에는 해당 요청 시점에 참이었던 내용을 나타내는 `fact`, `valid_from`, `valid_to`와 같은 필드가 포함되어 있습니다.
4. 검색된 사실을 에이전트의 로직에 제공하여 올바른 학습 자료를 선택합니다.

개발 중에는 테스트 키를 사용하여 비용 발생이나 실제 학생 기록 변경 없이 데모 인물로 호출을 라우팅합니다. 회상 동작이 확인되면 테스트 키를 라이브 키로 교체하여 실제 학생 계정에 정확히 동일한 로직을 적용할 수 있습니다.

## 사용해 보기

카드 없이 무료 테스트 키를 사용할 수 있습니다. https://dev-brain.ai-no-te.io/?ref=blog-ai-tutor-test-key 에서 샌드박스의 메모리 쿼리 테스트를 시작하십시오.
