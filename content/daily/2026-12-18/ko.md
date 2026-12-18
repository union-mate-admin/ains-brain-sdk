---
title: "AI 동반자 앱에서 as_of로 사실 회상하기"
description: "AINS Brain의 recall을 as_of와 함께 사용하여 현재 사실과 비교해 과거 특정 시점에 AI 동반자가 알고 있던 내용을 확인하는 방법을 알아보세요."
slug: "ai-companion-recall-as-of"
lang: "ko"
date: "2026-12-18"
topic: "ai-companion-as-of"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-18","differences":[]}
published: {}
---

## 일상 습관의 변화

최종 사용자를 확인하도록 설계된 AI 동반자 또는 일기 앱을 고려해 보세요. 1월에 사용자는 자신의 일과를 언급하는 항목을 작성합니다: "I write in my journal every morning before work." 동반자는 이 습관을 기록합니다. 확인 일정을 잡을 때 아침이 일기를 쓰는 시간대임을 파악합니다.

8개월 후인 9월에 변화가 생깁니다. 사용자는 새로운 항목을 기록합니다: "I now write in my journal in the evening, before bed."

애플리케이션이 현재 습관에 대해 묻는다면 현재의 일과가 필요합니다. 사용자는 일기 쓰기를 저녁으로 옮겼습니다. 변경 사항이 언제 적용되었는지 추적하지 못하면 앱은 여전히 매일 아침에 알림을 보냅니다. 그러나 사용자가 5월에 작성된 이전 성찰에 대해 회고적인 질문을 한다면 어떻게 될까요? 시스템은 현재 사실과 나란히 당시에 무엇이 사실이었는지 알아야 합니다.

## 에이전트가 잘못 파악하는 이유

일반적인 에이전트 구성은 시간에 따른 변화를 처리하는 데 어려움을 겪습니다. 새로운 습관이 나타나면 단순한 시스템은 두 항목을 동시에 활성 상태로 유지하거나 이전 항목을 완전히 덮어씁니다.

두 기록이 날짜 없이 나란히 활성 상태로 남아 있으면 에이전트는 혼란에 빠집니다. 아침 일기 쓰기와 저녁 일기 쓰기를 동시에 보게 되어 습관이 변경된 후에도 이른 시간에 사용자에게 알림을 보냅니다. 반대로 과거가 덮어씌워지면 시스템은 연초에 사용자가 어떻게 생활했는지 재구성할 수 있는 능력을 잃습니다. 5월의 성찰을 검토할 때 이전에 일기를 언제 썼는지 구분할 수 없습니다.

## 날짜별 저장 및 조회

AINS Brain은 각 최종 사용자에 대한 날짜가 지정된 사실을 저장하는 AI 에이전트용 메모리 API입니다. 이 서비스는 도쿄 리전(asia-northeast1)에서 퍼블릭 베타로 제공됩니다. 라이브 키를 위한 선불 크레딧과 카드 등록이 필요 없는 무료 테스트 키를 제공합니다.

두 가지 핵심 기능이 이러한 변화를 해결합니다:
- retain은 일반 텍스트와 함께 occurred_at 타임스탬프를 허용합니다.
- recall은 과거 특정 날짜 시점의 메모리를 검사하기 위해 as_of 타임스탬프를 허용합니다.

recall과 as_of는 모두 프리뷰 상태입니다. recall 요청을 실행하면 POST /v1/recall은 일반 텍스트 질문에 답하는 사실을 가장 일치하는 항목부터 순서대로 반환하며, 각 항목에는 원본 문장, 발화 시점, 출처에 대한 문장이 포함됩니다. 이 호출은 답변을 직접 작성하지 않고 사실만을 반환합니다. 접근 권한을 부여하지 않은 한 최종 사용자 간의 검색을 수행하지 않습니다. 라이브 메모리 서비스에 대해 종단 간 테스트가 아직 완료되지 않았으며, 이 동작은 대체 대상을 기준으로 테스트되었습니다.

as_of를 설정하면 recall은 현재 알려진 내용을 바탕으로 당시에 유효했던 사실로 답변합니다: 이사 전의 이전 주소, 이사 후의 새 주소 등입니다. 사실이 아닌 것으로 확인된 내용은 표시되지 않습니다. 테스트 키를 사용할 경우 occurred_at이 적용되지 않으므로 as_of는 데모 인물의 날짜를 기준으로만 답변한다는 점에 유의하세요.

## TypeScript 구현

npm에서 ains-brain 패키지를 설치합니다. 다음 코드는 두 항목을 모두 retain하고, 현재 사실을 확인하기 위해 날짜 필터 없이 질문한 다음, as_of를 5월로 설정하여 질문합니다.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function run() {
  const user_id = "tutor";

  // Record the morning routine in January
  const first = await brain.retain({
    user_id,
    text: "I write in my journal every morning before work.",
    occurred_at: "2026-01-12T07:30:00Z",
  });

  // Record the evening shift in September
  const second = await brain.retain({
    user_id,
    text: "I now write in my journal in the evening, before bed.",
    occurred_at: "2026-09-08T21:00:00Z",
  });

  // Recall what is true now
  const now = await brain.recall({
    user_id,
    query: "When do I write in my journal?",
  });

  // Recall what was true back in May
  const earlier = await brain.recall({
    user_id,
    query: "When do I write in my journal?",
    as_of: "2026-05-01T00:00:00Z",
  });

  return { first, second, now, earlier };
}

run();
```

## 결과

as_of가 없는 호출은 source_text가 "I now write in my journal in the evening, before bed."와 일치하고 said_at이 9월로 설정된 사실이 포함된 RecallResult를 반환합니다. 반면 as_of를 5월로 설정한 호출은 source_text가 "I write in my journal every morning before work."와 일치하고 said_at이 1월로 설정된 사실을 반환합니다. facts 내부의 각 항목에는 RecallResult의 units 및 user_id와 함께 id, fact, source_text, said_at, recorded_at, valid_from, valid_to, effective_from, status, why가 포함됩니다.

## 에이전트에서 활용하는 방법

동반자가 일상적인 알림을 처리할 때는 as_of 타임스탬프 없이 recall을 실행하세요. 이렇게 하면 앱이 현재 유효한 습관만 검사하도록 보장할 수 있습니다.

동반자가 정기적인 검토, 회고 세션 또는 과거 일기 항목에 대한 질문을 통해 사용자를 안내할 때는 해당 과거 날짜를 as_of에 전달하세요. 그러면 동반자는 이후의 변경 사항에 혼란을 겪지 않고 해당 날짜에 존재했던 습관을 참조할 수 있습니다.

## 사용해 보기

https://dev-brain.ai-no-te.io/?ref=blog-ai-companion-as-of 에서 무료 테스트 키로 시작해 보세요.
