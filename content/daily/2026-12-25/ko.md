---
title: "AINS Brain을 활용한 AI 튜터의 학생 기억 내보내기"
description: "선불 잔액이 비어 있어도 AINS Brain을 통해 전체 학생 이력을 JSON 형태로 내보낼 수 있습니다."
slug: "export-ai-tutor-student-memory"
lang: "ko"
date: "2026-12-25"
topic: "ai-tutor-export"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"fail","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["facts: field name not in the API spec or SDK: user_1"]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

## AI 튜터가 학생의 진도를 놓치는 상황

학생이 AI 튜터 앱에 로그인합니다. 2월에 학생은 보조자에게 현재 수학 학습 주제가 분수라고 이야기합니다. 튜터는 이 내용을 기록하고 분수 연습 문제를 제공하기 시작합니다. 8개월 후인 10월에 학생이 다시 방문하여 현재 수학 학습 주제가 이제 소수라고 알립니다.

각 학생에 대해 날짜가 지정된 사실을 저장하는 구조화된 방식이 없으면 에이전트는 잘못 판단합니다. 학생은 소수로 넘어갔습니다. 여러분의 튜터는 여전히 분수 문제를 출제합니다. 대화 이력이 잘려 나가거나 명확한 시간순 경계가 부족하기 때문에 적응하지 못합니다. 학부모, 교사, 또는 학생이 기록된 모든 학습 마일스톤에 대한 전체 기록을 요청할 때 애플리케이션은 분절된 대화 로그로부터 정돈된 요약을 취합하는 데 어려움을 겪습니다.

더 나쁜 점은 많은 자동화 환경에서 계정의 선불 크레딧이 소진되면 관리 유틸리티가 예상치 못하게 작동을 멈춘다는 것입니다. 청구 잔액이 고갈된 상태에서 학생이나 관리자가 저장된 기록의 아카이브를 요청하면 플랫폼이 접근을 차단할 수 있습니다. 애플리케이션에는 날짜별로 정돈된 사실을 저장하고, 학생들을 격리 상태로 유지하며, 청구 중단 없이 언제든지 전체 데이터 다운로드를 허용하는 방법이 필요합니다.

## 지속 가능한 학생 기억 및 내보내기

AINS Brain은 앱의 각 최종 사용자에 대해 날짜가 지정된 사실을 저장하는 AI 에이전트용 기억 API입니다. 이 서비스는 도쿄 리전(asia-northeast1)에서 퍼블릭 베타로 운영 중입니다. API 수준에서 격리를 적용합니다. 각 계정의 데이터는 다른 모든 계정의 데이터와 분리됩니다. 각 최종 사용자의 기억은 다른 최종 사용자의 기억과 분리되어 저장됩니다. 단일 계정의 최종 사용자들 사이에서 API는 서버가 전송하는 user_id를 신뢰합니다. 계정의 모든 키는 해당 계정의 모든 최종 사용자를 대신하여 동작할 수 있습니다.

시간 경과에 따른 기록을 관리하기 위해 API는 수집, 호출, 데이터 추출을 위한 전용 작업을 제공합니다. 내보내기 기능을 사용하면 한 번의 호출로 전체 히스토리 아카이브를 가져올 수 있습니다. 구체적으로 GET /v1/users/{user_id}/export 는 해당 최종 사용자에 대해 저장된 모든 항목을 JSON 형태로 반환합니다. 잔액 부족을 이유로 절대 거부되지 않습니다. 계정의 선불 크레딧이 소진되어 새로운 기억을 보존할 수 없는 경우에도 애플리케이션은 모든 학생에 대해 저장된 모든 데이터를 검색할 수 있습니다.

## TypeScript SDK로 학생 데이터 내보내기

npm의 공식 `ains-brain` 패키지를 사용하여 API와 상호작용할 수 있습니다. 카드 없이 무료 테스트 키를 사용할 수 있으며, 라이브 키는 선불 크레딧을 사용합니다.

다음 TypeScript 예제는 클라이언트를 초기화하고, 2월의 학생 초기 상태를 기록하고, 10월의 주제 변경을 기록한 다음, `exportUser`를 호출하여 해당 학생에 대해 저장된 모든 데이터를 가져옵니다:

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function main() {
  const userId = "user_1";

  // 2월에 학습한 주제 보존
  const firstRetain = await brain.retain({
    occurred_at: "2026-02-10T16:00:00Z",
    text: "My current maths topic is fractions.",
    user_id: userId,
  });

  // 10월에 학습한 주제 보존
  const secondRetain = await brain.retain({
    occurred_at: "2026-10-20T16:00:00Z",
    text: "My current maths topic is now decimals.",
    user_id: userId,
  });

  // 이 최종 사용자를 위해 저장된 모든 데이터 내보내기
  const exportedData = await brain.exportUser(userId);

  console.log(firstRetain.user_id);
  console.log(secondRetain.units);
  console.log(secondRetain.superseded);
  console.log(exportedData);
}

main();
```

## 결과

이 루틴을 실행한 직후 애플리케이션은 각 호출로부터 구조화된 확인 응답을 받습니다.

`retain`을 호출할 때 API는 `already_stored`, `facts`, `superseded`, `units`, `user_id` 필드가 포함된 응답을 반환합니다. `facts` 내부의 각 항목에는 `fact`, `id`, `recorded_at`, `valid_from`, `valid_to`가 포함됩니다. 10월 진술이 도달하면 반환된 `superseded` 배열에 이전 분수 사실의 식별자가 포함되어 학생의 진도가 나아갔음을 확인해 줍니다.

`exportUser`를 호출하면 해당 최종 사용자에 대해 저장된 모든 항목이 포함된 완전한 JSON 페이로드가 즉시 생성됩니다. 내보낸 데이터에는 타임라인 전체에 걸쳐 기록된 모든 과거 사실이 포함됩니다. 내보내기 호출은 잔액 부족으로 인해 절대 거부되지 않으므로, 결제 중단이나 관리 검토 중에도 애플리케이션은 저장된 학생 데이터를 항상 검사하고 가져올 수 있습니다.

## 에이전트에서 내보내기 활용하기

프로덕션 AI 튜터에서는 이 내보내기 워크플로를 몇 가지 표준 백엔드 작업에 통합할 수 있습니다:

첫째, 주제 수집을 일반적인 대화 흐름의 일부로 만듭니다. 학생이 무엇을 공부하고 있는지 설명하면 해당 진술이 발생한 정확한 날짜와 함께 `brain.retain`으로 전달합니다. 서비스는 시간 순서를 유지하고 대체된 지식을 식별합니다.

둘째, 관리 보고 및 학생 다운로드를 지원합니다. 교육자가 전체 교육과정 감사를 원하거나 학생이 학습 포트폴리오를 다운로드할 때 `brain.exportUser`를 실행합니다. 이 호출은 해당 최종 사용자에 대해 저장된 모든 데이터를 JSON으로 반환하므로 서버가 대화 기록을 탐색하거나 부분적인 세션 로그를 이어 붙일 필요가 없습니다.

셋째, 지속적인 운영 안정성을 보장합니다. 내보내기 엔드포인트는 잔액 부족으로 절대 거부되지 않으므로 선불 크레딧 고갈로 인해 사용자 데이터 요청 및 안전 백업이 실패하지 않습니다. 필요할 때마다 최종 사용자 상태를 안정적으로 추출할 수 있습니다.

## 사용해 보기

애플리케이션에 지속적인 학생 기억 구축을 시작하려면 문서를 살펴보고 https://dev-brain.ai-no-te.io/?ref=blog-ai-tutor-export 에서 키를 생성하세요.
