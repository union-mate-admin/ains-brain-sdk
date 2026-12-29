---
title: "팩트 히스토리를 활용한 게임 NPC 메모리 수정"
description: "AINS Brain API를 활용하여 전체 팩트 히스토리를 유지하면서 오래된 게임 캐릭터 팩트를 업데이트 수정으로 표시하는 방법을 알아보세요."
slug: "game-npc-memory-update"
lang: "ko"
date: "2026-12-29"
topic: "game-npc-memory-update"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

오픈 월드 롤플레잉 어드벤처에서 게임 내 동료는 플레이어 캐릭터가 시간이 지남에 따라 어떻게 성장하는지 인지해야 합니다. 3월에 레인저로 여정을 시작하는 모험가를 상상해 보세요. 그들은 변경을 탐험하고, 야생의 짐승을 추적하며, 궁술을 중심으로 명성을 쌓아갑니다. 7개월이 지나 10월이 되었을 때, 플레이어는 캐릭터 클래스를 메이지로 변경합니다. 플레이어가 동맹 퀘스트 제공자와 대화하기 위해 지역 선술집을 방문하면 어색한 단절이 발생합니다. 동료는 마법 로브를 알아차리는 대신 활시위와 야생 추적 팁을 제공하며 여전히 플레이어를 레인저로 맞이합니다.

## 에이전트가 클래스 진행 상황을 잘못 파악하는 이유

대화형 에이전트는 시간이 지남에 따라 상태가 변경될 때 어려움을 겪는 경우가 많습니다. 에이전트에게 여러 게임 세션에 걸친 대화 기록 모음이 주어지면, 과거의 진술을 현재의 진실로 취급할 수 있습니다. 플레이어는 이전에 레인저라고 진술했고, 나중에는 메이지로 변경했다고도 진술했습니다. 이전 팩트가 당시에는 사실이었지만 지금은 더 이상 사실이 아니라는 점을 에이전트가 이해하지 못하면 타임라인이 뒤섞이게 됩니다. 명시적인 상태 관리가 없다면 여러분의 NPC는 여전히 레인저에게 대화하게 됩니다.

과거의 팩트를 완전히 지우는 것 역시 해답이 아닙니다. 이전 기록을 완전히 삭제하면 에이전트는 플레이어의 개인적인 여정을 놓치게 됩니다. 풍부한 깊이를 가진 NPC는 여러분이 오늘 마법을 시전한다는 점을 인정하면서도 예전에는 레인저였다는 사실을 알아야 합니다. 진정한 [Game NPC memory](https://dev-brain.ai-no-te.io/docs/use-cases/game-npc-memory)를 구축하려면 팩트가 어떻게 진화하는지 이해하고 무엇이 사실이었는지, 무엇이 변경되었는지, 그 이유가 무엇인지 추적하는 메모리 스토리지가 필요합니다.

## API 개념: 업데이트 수정 및 팩트 히스토리

AINS Brain은 앱의 각 엔드 유저에 대해 날짜가 지정된 팩트를 저장하는 AI 에이전트용 메모리 API입니다. 현재 도쿄 리전(asia-northeast1)에서 퍼블릭 베타로 운영 중이며, 히스토리 기록을 손상시키지 않고 상태 전환을 깔끔하게 처리할 수 있는 전용 엔드포인트를 제공합니다.

모든 수정을 단순한 텍스트 덮어쓰기로 처리하는 대신, AINS Brain은 프리뷰로 제공되는 수정 기능을 지원합니다. 기존 팩트의 유효 기간이 만료되면 `kind: "update"`를 사용하여 수정을 보낼 수 있습니다. 업데이트 수정은 특정 팩트가 과거에는 사실이었으나 더 이상 사실이 아님을 의미하며, 해당 팩트의 히스토리 내부에 보존합니다. 이는 팩트의 텍스트를 편집하지 않으며, 새 값은 retain으로 저장합니다. 반면 `never_true` 종류는 애초에 옳지 않았던 팩트를 위해 예약되어 있으며, 과거 뷰를 포함한 모든 뷰에서 이를 숨깁니다. `never_true` 옵션은 엔드 유저 본인의 수정을 위한 것이며, 메모리 소유자만 보낼 수 있습니다.

특정 정보에 시간이 지남에 따라 무슨 일이 일어났는지 검사하기 위해, 마찬가지로 프리뷰 상태인 팩트별 히스토리 기능을 호출할 수 있습니다. 이 엔드포인트는 가장 오래된 항목부터 순서대로 한 팩트에 대한 모든 변경 사항(recorded, superseded(대체한 팩트 포함), update, never_true, closed, 메모 포함)을 나열합니다. 다른 엔드 유저의 히스토리는 표시하지 않습니다. 새 버전을 출시하는 동안 4회의 라이브 테스트 실행 중 40개의 수정 사항 중 하나가 유실되었다는 점을 언급해야 합니다.

## TypeScript에서 캐릭터 상태 업데이트하기

다음 TypeScript 코드는 초기 팩트를 retain하고, 활성 상태를 recall하며, 클래스가 변경될 때 업데이트 수정을 적용하고, 새 클래스를 retain한 후, history를 사용하여 전체 감사 내역을 검사하는 방법을 보여줍니다.

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function manageCharacterMemory() {
  const userId = "player-character-404";

  // Store the initial class selection in March
  const initialRetain = await brain.retain({
    user_id: userId,
    text: "My character's class is ranger.",
    occurred_at: "2026-03-02T19:00:00Z",
  });

  let rangerFactId = "";
  if (isPending(initialRetain)) {
    const done = await brain.waitForRequest(initialRetain);
    console.log("Pending retain finished:", done.status);
  } else {
    console.log("Stored units:", initialRetain.units);
    rangerFactId = initialRetain.facts[0]?.id ?? "";
  }

  // Recall current knowledge before the change
  const beforeRecall = await brain.recall({
    user_id: userId,
    query: "What class is my character?",
  });
  console.log("Recalled fact before update:", beforeRecall.facts[0]?.fact);

  // Mark the ranger fact as no longer true in October
  if (rangerFactId) {
    const correctionResult = await brain.correct({
      user_id: userId,
      fact_id: rangerFactId,
      kind: "update",
      note: "Player transitioned to magic disciplines.",
    });

    if (isPending(correctionResult)) {
      const resolved = await brain.waitForRequest(correctionResult);
      console.log("Pending correction completed:", resolved.status);
    } else {
      console.log("Correction recorded at:", correctionResult.at);
      console.log("Correction kind:", correctionResult.kind);
    }
  }

  // Retain the newly chosen class
  const updatedRetain = await brain.retain({
    user_id: userId,
    text: "I switched my character's class to mage.",
    occurred_at: "2026-10-05T19:00:00Z",
  });

  if (!isPending(updatedRetain)) {
    console.log("Stored updated facts:", updatedRetain.facts.length);
    console.log("Superseded facts:", updatedRetain.superseded.length);
  }

  // Inspect the timeline of the original fact
  if (rangerFactId) {
    const factHistory = await brain.history(userId, rangerFactId);
    console.log("Fact text:", factHistory.fact);
    console.log("History change entries:", factHistory.changes.length);
  }
}

manageCharacterMemory();
```

`correct` 호출은 `at`, `fact`, `fact_id`, `kind`, `note`, `user_id`를 포함하는 필드를 반환하여 업데이트가 등록되었음을 확인하며, `history`는 `changes`, `fact`, `user_id`를 반환하여 애플리케이션이 해당 팩트에 대해 기록된 모든 변경 사항에 접근할 수 있도록 합니다.

## NPC 에이전트에서 이를 사용하는 방법

NPC가 대화에 진입할 때 현재 대화 컨텍스트와 함께 `recall`을 호출하세요. 이전의 레인저 팩트는 활성 진실로 조용히 유지된 것이 아니라 업데이트되었기 때문에, `recall`은 현재의 메이지 정체성을 우선적으로 고려합니다.

에이전트가 과거의 모험을 회상하고자 할 때마다 해당 팩트의 히스토리를 검사할 수 있습니다. NPC는 과거의 업적을 현재의 능력으로 오인하지 않고 인정할 수 있습니다. 예를 들어 대화 시스템은 업데이트가 발생했는지 확인하고, 이전 역할을 확인한 후, 이러한 진행 과정을 대화에 자연스럽게 녹여낼 수 있습니다. 이를 통해 과거 플레이어의 이정표와 현재의 현실을 혼동하지 않으면서 세계관의 역사에 깊이 뿌리내린 캐릭터를 구축할 수 있습니다.

현재의 진실과 과거의 이벤트를 모두 처리하면 게임 동료에게 연속성이 부여됩니다. 특정 경로를 탐험하며 수시간을 보낸 플레이어는 NPC가 그 여정을 잊어버리거나 과거에 갇혀 있는 대신 존중해 줄 때 진가를 느끼게 될 것입니다.

## 사용해 보기

신용카드 등록 없이 무료 테스트 키를 사용할 수 있으며, 라이브 키는 선불 크레딧을 사용합니다. 퍼블릭 베타에서 서비스를 살펴보고 https://dev-brain.ai-no-te.io/?ref=blog-game-npc-memory-update 를 방문하여 게임에 메모리를 구축해 보세요.
