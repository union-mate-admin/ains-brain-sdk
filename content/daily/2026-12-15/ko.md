---
title: "게임 NPC 기억에서 클라이언트 오류 처리하기"
description: "잔액이 부족하거나 요청이 충돌할 때 게임 에이전트의 응답성을 유지하도록 AINS Brain의 타입화된 오류를 포착하세요."
slug: "game-npc-memory-errors"
lang: "ko"
date: "2026-12-15"
topic: "game-npc-memory-errors"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"fail","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["code: code block language not checked, so not allowed: \"json\" (use ts)"]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-15","differences":[]}
published: {}
---

## NPC가 대화의 흐름을 놓칠 때

NPC(Non-Player Character)가 각 모험가에 대한 세부 사항을 기억하는 온라인 롤플레잉 게임을 상상해 보세요. 3월에 플레이어가 본거지에 입장하여 베테랑 길드 마스터와 대화합니다. 대화 중에 플레이어는 자신의 캐릭터 직업이 레인저라고 설명합니다. 대화 시스템은 이 말을 기록하고, 그 시점부터 길드 마스터는 플레이어를 레인저로 인정하여 특화된 사냥 계약과 활을 제공합니다.

8개월 후인 10월, 플레이어는 직업을 변경하고 길드 마스터에게 마법사로 전직했다고 알립니다. 정상적인 운영 조건이라면 게임 에이전트는 이 새로운 전개를 즉시 저장합니다. 에이전트는 새로운 직업 선택으로 인해 이전 역할이 대체되었음을 이해하므로, NPC는 활쏘기 물품 지급에서 마법 관련 논의로 전환합니다.

이제 해당 직업 변경 상호작용 중에 예상치 못한 문제가 발생하는 상황을 고려해 보세요. 선불 계정 잔액이 비어 있거나, 자동 재시도 루프에서 중복 요청이 빠른 속도로 연이어 도착할 수 있습니다. 게임 서버가 이로 인해 발생하는 예외를 처리하지 못하면 클라이언트가 비정상 종료되거나 업데이트를 소리 없이 누락합니다. 나중에 플레이어가 돌아와 자신의 캐릭터 직업이 무엇인지 물었을 때 업데이트는 사라진 상태입니다. NPC는 눈앞에 서 있는 마법사를 여전히 레인저로 대합니다. 기억 업데이트를 깔끔하게 처리한다는 것은 게임 에이전트 코드에서 이러한 실패를 직접 예측함을 의미합니다.

## 기억 API 접근 방식

AINS Brain은 도쿄 리전(`asia-northeast1`)에서 공개 베타로 운영 중입니다. 라이브 키는 콘솔을 통해 충전된 선불 크레딧을 소비하며, 카드 없이 무료 테스트 키를 사용할 수 있습니다. 플레이어와 실시간으로 상호작용하는 게임 에이전트를 구축할 때, 기억 쓰기 및 쿼리는 플레이어 행동의 루프 내에서 직접 일어납니다. 계정 잔액이 부족해지거나 인프라 결함으로 충돌이 발생하더라도 게임 세션 자체가 중단되어서는 안 됩니다.

`ains-brain` 패키지는 고유한 런타임 조건에 대해 타입화된 오류 클래스를 제공합니다. 상태 코드를 파싱하거나 모호한 오류 문자열을 검사하는 대신, 에이전트는 타입화된 예외를 직접 검사합니다:

- `BalanceEmptyError`: 잔액이 비어 있고 자동 충전이 활성화되지 않았을 때 발생합니다. 이 상황에서 게임 에이전트는 대화 트리를 깨뜨리지 않고 게임 루프를 계속 진행하도록 허용하면서 운영 알림을 기록할 수 있습니다.
- `RateLimitError`: 클라이언트 트래픽이 허용된 한도를 초과할 때 발생합니다. 에이전트는 이를 포착하여 비동기 백오프를 예약하거나 이전의 캐시된 상태로 전환할 수 있습니다.
- `ConflictError` 또는 `IdempotencyConflictError`: 쓰기 요청이 기존 작업 또는 동시 작업과 충돌할 때 발생합니다. 멱등성 키를 사용한 안전한 재시도는 재시도된 쓰기가 한 번만 저장되고 한 번만 청구되도록 보장하여 중복 기록을 방지합니다.

이러한 오류를 포착하면 게임 서버는 에이전트가 다음에 수행할 작업을 결정할 수 있습니다. 즉, 중립적인 응답으로 대체하거나, 기존 지식을 사용하여 계속 진행하거나, 쓰기를 안전하게 재시도할 수 있습니다.

## TypeScript에서 타입화된 오류 처리하기

다음 구현은 직업 변경을 기억하고 캐릭터 사실을 불러올 때 타입화된 오류를 포착하는 방법을 보여줍니다.

```ts
import { AinsBrain } from "ains-brain";
import { BalanceEmptyError } from "ains-brain";
import { RateLimitError } from "ains-brain";
import { ConflictError } from "ains-brain";
import { IdempotencyConflictError } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function handlePlayerDialogue(playerId: string) {
  let storedFactId: string | null = null;

  try {
    // 플레이어는 10월에 직업을 변경했습니다
    const retainResult = await brain.retain(
      {
        user_id: playerId,
        text: "I switched my character's class to mage.",
        occurred_at: "2026-10-05T19:00:00Z"
      },
      {
        idempotencyKey: "dialogue-class-change-1005"
      }
    );

    if ("facts" in retainResult && retainResult.facts.length > 0) {
      storedFactId = retainResult.facts[0].id;
      console.log(storedFactId);
    }
  } catch (error) {
    if (error instanceof BalanceEmptyError) {
      // 잔액이 비어 있고 자동 충전이 켜져 있지 않습니다
      console.log("Prepaid balance is empty; skipping write.");
    } else if (error instanceof RateLimitError) {
      // 속도 제한으로 인해 요청이 제한되었습니다
      console.log("Rate limit hit; deferring write.");
    } else if (error instanceof ConflictError || error instanceof IdempotencyConflictError) {
      // 쓰기가 기존 요청과 충돌했습니다
      console.log("Conflict detected; write already in progress or completed.");
    } else {
      throw error;
    }
  }

  try {
    // 대화에 반영하기 위해 캐릭터 사실을 조회합니다
    const recallResult = await brain.recall({
      user_id: playerId,
      query: "What class is my character?",
      limit: 1
    });

    for (const fact of recallResult.facts) {
      console.log(fact.fact);
      console.log(fact.status);
    }
  } catch (error) {
    if (error instanceof RateLimitError) {
      console.log("Recall throttled; using generic fallback dialogue.");
    } else {
      throw error;
    }
  }
}

handlePlayerDialogue("player-8812");
```

## 결과

`brain.retain`이 성공하면 `user_id`, `facts`, `superseded`, `units`, `already_stored`를 포함하는 `RetainResult` 객체를 반환합니다. 우리의 게임 시나리오에서 `facts`에는 사용자가 자신의 캐릭터 직업을 마법사로 변경했다는 사실 텍스트가 포함된 새로 저장된 레코드가 포함되며, `superseded`에는 사용자의 캐릭터 직업이 레인저라는 이전 사실이 포함됩니다.

```json
{
  "user_id": "player-8812",
  "facts": [
    {
      "id": "8f9f979e-c4da-43cb-b2b3-ff7c2d7f2576",
      "fact": "The user switched their character's class to mage."
    }
  ],
  "superseded": [
    {
      "id": "b86e0fbf-e1ea-4abc-980a-ae96a976e7f4",
      "fact": "The user's character class is ranger."
    }
  ]
}
```

선불 잔액이 소진되고 자동 충전이 켜져 있지 않으면 retain 호출은 `BalanceEmptyError`와 함께 실패합니다. 에이전트가 이 특정한 오류를 포착하기 때문에 게임 대화는 처리되지 않은 예외를 발생시키지 않고 계속됩니다. 에이전트가 `brain.recall` 호출로 넘어가면 `facts`, `units`, `user_id`를 포함하는 `RecallResult`를 받습니다. `facts` 내부의 각 항목에는 `id`, `fact`, `status`, `said_at`, `valid_from`, `valid_to`와 같은 속성이 포함됩니다. NPC는 `fact.fact`와 `fact.status`를 읽어 유효한 최신 캐릭터 상태를 매끄럽게 가져옵니다.

## 직접 사용해 보기

https://dev-brain.ai-no-te.io/?ref=blog-game-npc-memory-errors 에서 무료 테스트 키로 타입화된 기억 오류 처리를 살펴보세요.
