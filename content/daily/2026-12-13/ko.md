---
title: "AI 컴패니언 앱에서 공유 메모리 접근 감사하기"
description: "AINS Brain에서 최종 사용자 간 접근 권한을 부여하고 해당 권한으로 수행된 모든 호출을 감사하는 방법을 알아봅니다."
slug: "auditing-shared-memory-access-companion-apps"
lang: "ko"
date: "2026-12-13"
topic: "ai-companion-access"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-13","differences":[]}
published: {}
---

## AI 컴패니언 앱에서 메모리 공유하기

AI 컴패니언 또는 저널링 앱 내에서 일상 루틴을 기록하는 최종 사용자를 생각해 보십시오. 2026-01-12T07:30:00Z에 사용자는 간단한 일정을 기록합니다:

> "I write in my journal every morning before work."

몇 달이 지납니다. 2026-09-08T21:00:00Z에 라이프스타일이 바뀌어 기록을 업데이트합니다:

> "I now write in my journal in the evening, before bed."

많은 컴패니언이나 회고 경험에서 사람들은 협력합니다. 사용자는 파트너, 코치 또는 동료 메이트와 연결하여 일일 습관, 루틴 또는 기분 체크인을 공유할 수 있습니다. 사용자가 목표를 공유할 때, 파트너는 이러한 회고 내용을 확인해야 할 수 있습니다. 한 사용자가 다른 사용자에게 저장된 기록을 읽을 수 있는 접근 권한을 부여합니다. 그러나 개인적인 회고를 공유하는 것은 신뢰와 투명성에 대한 핵심적인 요구를 수반합니다. 소유자는 자신의 메모리에 누가 접근했는지, 어떤 작업이 발생했는지, 언제 발생했는지를 정확히 확인할 수 있어야 합니다.

## 에이전트가 공유를 잘못 처리하는 이유

많은 시스템이 경계 검사나 감사 추적 없이 원시 대화 기록이나 공유 데이터베이스 행을 여러 사용자에게 전달합니다. 에이전트가 파트너를 대신하여 사실 정보에 접근할 때, 종종 서로 다른 기록들을 하나로 섞어버립니다. 일단 공유되면 원래 소유자는 해당 권한 하에 어떤 호출이 이루어졌는지, 작업이 어제 발생했는지 수개월 전에 발생했는지, 컴패니언이 이미 만료된 메모리를 검색했는지에 대한 기록을 전혀 갖지 못합니다.

컴패니언 도구에서 흔히 발생하는 오류는 시간적 혼란입니다. 사용자는 저널 작성을 저녁으로 옮겼습니다. 하지만 앱은 여전히 매일 아침 알림을 보냅니다. 에이전트가 변경 사항을 고려하지 않고 이전 시점을 확인하거나, 파트너가 적절한 시간 필터 없이 일정을 쿼리하면 에이전트는 오래된 습관 정보를 반환합니다.

명시적인 감사 로그가 없으면 사용자는 파트너가 저녁 저널링 습관을 확인했는지, 아니면 이전 아침 기록이 대신 검색되었는지 검증할 수 없습니다. 게다가 부여된 범위를 검토하고 실시간 활동을 확인할 수 있는 직접적인 메커니즘이 없다면 권한은 무기한 유지될 수 있습니다. 위임이 암묵적으로 처리되면 사용자는 자신의 비공개 저널을 누가 읽는지에 대한 통제력을 잃게 됩니다.

## API 개념: Grants 및 Access Logs

AINS Brain은 도쿄 리전(asia-northeast1)에서 퍼블릭 베타로 운영됩니다. 각 최종 사용자에 대해 날짜가 지정된 사실 정보를 저장하여 애플리케이션을 위한 메모리를 제공합니다. 개인정보를 보호하면서 협업을 지원하기 위해 AINS Brain은 grant를 통한 최종 사용자 간 공유를 포함합니다.

최종 사용자는 동일한 계정의 다른 최종 사용자에게 전체 메모리에 대한 read 또는 read_write 접근 권한을 선택적으로 특정 날짜까지 부여할 수 있습니다. grant는 특정 주제가 아닌 전체 메모리를 대상으로 하며, 계정 간에 교차되지 않습니다. 해제는 즉시 적용됩니다. never_true, delete, export 및 grant 관리와 같은 민감한 관리 작업은 소유자에게만 유지됩니다.

협력자가 소유자의 사실 정보와 상호 작용할 때 호출은 호출별 옵션 `asUserId`를 설정합니다. AINS-As-User 헤더는 단일 최종 사용자를 지정합니다. 비어 있거나 공백이거나 두 번 이상 전송되면 호출은 400으로 거부됩니다. 동일한 계정 내에서 해당 사용자 간에 유효하고 활성화된 grant가 있는 경우에만 호출이 성공합니다.

중요한 점은 grant 하에 이루어진 모든 호출이 소유자를 위해 기록된다는 것입니다. `listAccess`를 호출하면 소유자는 사용자의 grant 하에 다른 사용자가 수행한 모든 호출을 최신순으로 나열할 수 있습니다. 이를 통해 자신의 기록에 대해 수행된 모든 recall 또는 retain 작업에 대한 완전한 가시성을 확보할 수 있습니다.

## TypeScript Code Sample

`ains-brain` 패키지를 사용하여 SDK를 설치합니다. 다음 예제는 grant를 생성하고, `asUserId`를 사용하여 소유자를 대신해 사실 정보를 recall하며, 생성된 접근 기록을 나열하는 방법을 보여줍니다.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageSharing(ownerUserId: string, collaboratorUserId: string) {
  // 초기 아침 습관 저장
  await brain.retain({
    user_id: ownerUserId,
    text: "I write in my journal every morning before work.",
    occurred_at: "2026-01-12T07:30:00Z",
  });

  // 저녁 습관 변화 기록
  await brain.retain({
    user_id: ownerUserId,
    text: "I now write in my journal in the evening, before bed.",
    occurred_at: "2026-09-08T21:00:00Z",
  });

  // 협력자에게 읽기 권한 부여
  await brain.createGrant(ownerUserId, {
    to_user_id: collaboratorUserId,
    scope: "read",
  });

  // 협력자가 grant 하에 소유자의 메모리를 읽음
  await brain.recall(
    {
      user_id: ownerUserId,
      query: "When do I write in my journal?",
    },
    {
      asUserId: collaboratorUserId,
    }
  );

  // 사용자의 grant 하에 다른 사용자가 수행한 모든 호출을 최신순으로 나열
  const accessLog = await brain.listAccess(ownerUserId, {
    limit: 10,
  });
}
```

## 에이전트에서 활용하는 방법

컴패니언 또는 저널링 아키텍처에서 사용자 상호 작용이 경계를 넘나드는 모든 위치에 이 흐름을 통합하십시오:

1. **위임 설정**: 사용자가 파트너나 친구와 저널을 공유하기로 선택하면 소유자의 식별자에 대해 `createGrant`를 실행합니다. 필요한 권한에 따라 `read` 또는 `read_write`를 선택합니다.
2. **명시적으로 신원 전달**: 컴패니언을 대신하여 쿼리나 업데이트를 실행할 때 요청 옵션에 대리자 식별자를 포함하는 `asUserId`를 제공합니다. 게이트웨이는 활성 grant가 존재하는지 확인하고 호출이 계정을 교차하지 않도록 보장합니다.
3. **헤더 오류 방지**: 대리자 식별자 문자열이 비어 있거나 공백이 아닌지 확인하십시오. 비어 있거나 공백인 헤더를 보내거나 여러 값을 전달하면 400 오류가 발생합니다.
4. **정기적으로 활동 감사**: 저널링 앱의 설정 또는 개인정보 보호 대시보드 내에서 소유자에 대해 `listAccess`를 호출합니다. 이는 해당 사용자의 grant 하에 다른 사용자가 수행한 모든 호출을 최신순으로 나열하여 누가 언제 저널을 확인했는지 쉽게 보여줍니다.
5. **즉시 권한 해제**: 사용자가 파트너와의 연결을 끊으면 `revokeGrant`를 호출합니다. 해제는 즉시 적용되어 `asUserId`를 사용한 추가 호출을 차단합니다.

## 사용해 보기

AINS Brain은 도쿄 리전(asia-northeast1)에서 퍼블릭 베타로 제공됩니다. 카드 등록 없이 무료 테스트 키를 사용할 수 있으며, 라이브 키는 선불 크레딧을 사용합니다. https://dev-brain.ai-no-te.io/?ref=blog-ai-companion-access 에서 grant와 감사 로그를 살펴보십시오.
