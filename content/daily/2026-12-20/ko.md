---
title: "as_of와 테스트 키를 활용한 과거 게임 NPC 기억 조회"
description: "AINS Brain 테스트 키와 as_of 회상 파라미터를 사용하여 게임 NPC의 과거 캐릭터 상태를 확인하는 방법을 알아보세요."
slug: "game-npc-memory-as-of-test-key"
lang: "ko"
date: "2026-12-20"
topic: "game-npc-memory-test-key"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-20","differences":[]}
published: {}
---

## NPC 대화의 동기화가 어긋날 때

플레이어가 3월에 레인저 캐릭터를 생성합니다. 수개월이 지나 퀘스트가 완료되고, 8개월 후인 10월에 플레이어는 마법사로 전직합니다. 플레이어가 마을 여관을 방문하자 NPC 주모가 맞이합니다. 플레이어는 직업을 변경했습니다. 하지만 당신의 NPC는 여전히 레인저에게 말을 건넵니다.

시간에 대한 명시적인 기록이 없다면, 에이전트는 흔히 처음에 기록된 상태에 얽매이거나 상충되는 과거 진술들을 혼동합니다. NPC가 스토리의 이전 챕터 동안 캐릭터가 누구였는지 이해해야 하거나, 단순히 무엇이 변경되었는지 파악해야 할 때 정적인 기록만으로는 부족합니다. 에이전트는 과거 역할과 현재 역할을 혼동하지 않고, 특정 시점 그대로의 사실을 회상할 수 있어야 합니다.

대화 로직이 시간적 경계가 없는 원시 텍스트 덩어리에만 의존하면, 긴 퀘스트 진행 과정에서 미묘한 오류가 발생합니다. 장비를 제공하는 NPC는 명시적인 종료 날짜 없이 남아 있는 오래된 진술 때문에 지팡이 대신 활을 추천할 수 있습니다. 반대로 개발자가 프로필을 완전히 덮어써 버리면, NPC는 영웅이 과거 숲 캠페인에서 궁술 기술을 다루었다는 사실 자체를 완전히 잊어버립니다. 역사적 진실을 보존하면서 현재 상황을 정확하게 제시하려면 사실을 시간에 따라 진화하는 기록으로 다루는 시스템이 필요합니다.

## Memory API 접근 방식

AINS Brain은 각 최종 사용자에 대한 날짜별 사실을 저장하는 메모리 서비스로 작동합니다. 2026-12-07 도쿄 리전(asia-northeast1)에서 퍼블릭 베타로 출시되었습니다. 라이브 키는 선불 크레딧을 사용하지만, 카드 등록 없이 무료 테스트 키를 사용할 수 있습니다.

테스트 키는 실제 데이터를 건드리지 않으며 비용도 전혀 청구되지 않습니다. 대신 데모용 페르소나를 읽고 자체적인 작은 임시 영역에 기록합니다. 현재 미리보기 상태인 `as_of` 기능을 사용하면 과거 날짜에 무엇이 사실이었는지 조회할 수 있습니다. 라이브 키가 사용자 지정 발생 시간을 적용하는 반면, 테스트 키는 데모 페르소나에 미리 정의된 날짜를 사용하여 `as_of` 질의에 응답합니다. 이를 통해 라이브 크레딧을 소비하기 전에 과거 회상이 어떻게 작동하는지 확인할 수 있습니다.

모든 응답은 해당 응답이 라이브 저장소에서 온 것인지 샌드박스 저장소에서 온 것인지를 나타내는 AINS-Environment 헤더를 반환합니다. 이러한 분리는 개발 중 실험이 실제 플레이어 기록을 덮어쓰거나 손상시키지 않도록 보장합니다. 테스트 샌드박스는 초기 개발 시 대역 역할을 하여 데이터베이스를 프로비저닝하거나 결제 정보를 입력하지 않고도 미리 구성된 플레이어 기록을 바탕으로 대화 흐름을 테스트할 수 있도록 지원합니다.

## 캐릭터 직업 이력 확인하기

다음 TypeScript 예제는 테스트 키를 사용하여 SDK를 초기화하고 두 번의 회상 요청을 실행합니다. 하나는 현재 사실을 조회하고, 다른 하나는 `as_of`를 사용하여 2026년 6월 기준의 캐릭터 상태를 확인합니다.

```ts
import { AinsBrain } from "ains-brain";

// 환경 테스트 키를 사용하여 클라이언트를 초기화합니다
const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function checkCharacterMemory() {
  const playerId = "player-1024";

  // 현재 사실인 내용을 회상합니다
  const currentResult = await brain.recall({
    user_id: playerId,
    query: "What class is my character?",
  });

  for (const item of currentResult.facts) {
    console.log(item.id);
    console.log(item.fact);
  }

  // 2026-06-01T00:00:00Z 시점에 사실이었던 내용을 회상합니다
  const historicalResult = await brain.recall({
    user_id: playerId,
    query: "What class is my character?",
    as_of: "2026-06-01T00:00:00Z",
  });

  for (const item of historicalResult.facts) {
    console.log(item.id);
    console.log(item.fact);
  }
}

checkCharacterMemory();
```

## Recall이 반환하는 항목

`recall` 메서드는 `facts`, `units`, `user_id`를 포함하는 객체를 반환합니다. `facts` 내의 각 회상 항목에는 `id` 및 `fact`와 같은 식별자와 함께 저장된 텍스트가 포함됩니다.

`as_of`가 없는 첫 번째 호출에서 질의는 현재 상태를 반환하며, 여기서 `units`는 1이고, `user_id`는 입력과 일치하며, `facts`에는 `id`가 `8f9f979e-c4da-43cb-b2b3-ff7c2d7f2576`이고 `fact` 필드에 "The user switched their character's class to mage."라고 명시된 항목이 포함됩니다.

`as_of`가 `2026-06-01T00:00:00Z`로 설정된 두 번째 호출에서 서비스는 해당 과거 시점에 사실이었던 내용으로 응답합니다. 반환된 `facts` 배열에는 `id`가 `b86e0fbf-e1ea-4abc-980a-ae96a976e7f4`이고 `fact` 텍스트가 "The user's character class is ranger."로 명시된 항목이 포함됩니다.

이 두 응답을 비교해보면 직업 전환이 일어났을 때 이전 사실이 대체되었음을 확인할 수 있습니다. 메모리 서비스는 두 상태를 모두 보존하며 지정된 시점을 기준으로 어떤 것이 유효한지 결정합니다.

## 에이전트에서 시간 인식 메모리 활용하기

플레이어가 NPC와 상호작용할 때, 에이전트는 관련 맥락을 파악하기 위해 회상 질의를 실행합니다. 상호작용이 현재 상황에 의존하는 경우, `as_of`를 생략하면 활성 직업인 마법사가 반환됩니다. NPC는 마법사 전용 대사로 캐릭터를 맞이하고 주문을 제안합니다.

회상 장면을 실행하거나, 과거를 회고하는 대화를 처리하거나, 지난 6월에 완료된 퀘스트를 평가할 때 대화 핸들러는 해당 장면의 날짜와 함께 `as_of`를 제공합니다. 회상 호출은 캐릭터가 레인저였다는 사실을 반환합니다. NPC는 현재의 주문 시전 역할과 혼동하지 않고 플레이어의 과거 궁술 활약상을 정확하게 언급할 수 있습니다.

개발자는 이 차이를 활용하여 허구의 진행 상황이 생성되는 것을 방지할 수도 있습니다. NPC가 기록관이나 이야기꾼 역할을 한다면 여러 시점을 질의하여 봄에 레인저로 시작해 가을에 주문 시전자로 발전해 나간 여행자의 전체 여정을 회고할 수 있습니다. 테스트 키는 샌드박스에서 이러한 데모 사실을 안전하게 반환하므로 실제 플레이어 데이터를 연결하기 전에 NPC 대화 로직을 완전히 구축하고 검증할 수 있습니다.

## 직접 사용해 보기

신용카드 없이 무료 테스트 키를 받아 샌드박스 데모 사실을 확인해 보세요: https://dev-brain.ai-no-te.io/?ref=blog-game-npc-memory-test-key
