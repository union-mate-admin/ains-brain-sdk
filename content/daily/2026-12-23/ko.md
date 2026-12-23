---
title: "AINS Brain의 Grant를 활용한 고객 지원 권한 위임"
description: "AINS Brain의 grant를 사용하여 한 사용자가 다른 사용자의 배송지 주소를 recall하고 접근 권한을 즉시 revoke하는 방법을 확인해 보세요."
slug: "support-agent-grants"
lang: "ko"
date: "2026-12-23"
topic: "support-agent-grants"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

## 계정 간 배송 딜레마

고객 지원 에이전트는 자주 발생하는 문제에 직면합니다. 최종 사용자가 파트너나 가족 구성원이 자신을 대신하여 배송 상태를 확인하기를 원합니다. 2월에 한 고객이 지원팀에 다음과 같이 알립니다: "Please ship my orders to 12 Elm Street, Leeds." 7개월 후인 9월에 고객이 위치를 변경합니다: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on."

이제 고객의 파트너가 배송 예정지가 어디인지 확인하기 위해 고객 지원 에이전트에게 문의한다고 가정해 보겠습니다. 고객은 이사했지만 지원 에이전트가 오래된 사본에 의존하는 경우 여전히 이전 주소로 배송하거나, 파트너 계정을 직접 확인할 때 주소를 전혀 찾지 못합니다. 레코드 간의 구조화된 위임이 없다면 지원 에이전트는 정당한 문의를 차단하거나 여러 고객 프로필에 걸친 수동 데이터 복제에 의존하게 됩니다.

## 에이전트가 공유 처리에서 오류를 범하는 이유

커스텀 애플리케이션 로직 내에서 다중 사용자 위임을 처리하면 보안 취약점과 오래된 데이터 상태가 발생하는 경우가 많습니다. 개발자는 사용자 레코드 간에 배송 세부 정보를 복사하거나 세션 전체에서 원시 식별자를 공유하기도 합니다. 기본 고객이 주소를 변경하거나 권한을 취소하기로 결정해도 복사된 데이터는 파트너 프로필에 그대로 남아 있습니다. 결과적으로 지원 에이전트는 이전 주소로 패키지를 계속 배송합니다.

또 다른 실패는 에이전트가 사용자 컨텍스트를 혼동할 때 발생합니다. 기본 고객은 관리 제어 권한이나 내보내기 권한을 공유할 의도가 전혀 없었지만, 임시 권한은 시스템 전반에 걸쳐 광범위한 가시성을 부여하곤 합니다. 고객이 권한을 취소하더라도 캐시된 토큰이나 복제된 레코드로 인해 에이전트는 권한이 종료된 후에도 민감한 주소 세부 정보를 계속 검색합니다.

게다가 커스텀 공유 로직은 접근 감사를 놓치는 경우가 빈번합니다. 지원 에이전트가 보조 사용자를 위해 주소를 읽을 때, 계정 소유자는 누가 자신의 세부 정보에 접근했는지, 쿼리가 언제 발생했는지, 권한 부여가 여전히 유효했는지에 대한 명확한 로그를 확보하지 못합니다. 단일 에이전트 작업마다 커스텀 권한 확인을 구축하면 개발 오버헤드가 증가하고 접근 확인이 완전히 생략될 수 있는 실패 지점이 발생합니다.

## Memory API 접근 방식

AINS Brain은 각 최종 사용자에 대해 날짜가 지정된 팩트를 저장하여 AI 에이전트를 위한 메모리를 제공합니다. 공유 기능을 사용하면 최종 사용자가 동일한 계정의 다른 최종 사용자에게 전체 메모리에 대한 read 또는 read_write 접근 권한을 선택적으로 특정 날짜까지 부여할 수 있습니다.

Grant는 절대로 계정을 교차하지 않습니다. never_true, delete, export 및 grant 관리와 같은 민감한 작업은 소유자에게만 엄격하게 유지됩니다. 또한 grant는 주제가 아니라 전체 메모리를 다룹니다. AINS-As-User 헤더는 한 명의 최종 사용자를 지정합니다. 비어 있거나 공백이거나 두 번 이상 전송되면 호출이 400으로 거부됩니다. 취소는 즉시 적용됩니다. 권한이 부여된 사용자가 소유자를 대신하여 작업을 수행할 때 코드는 요청 옵션을 통해 어시스턴트의 사용자 ID를 제공하며, grant에 따라 수행된 모든 호출은 소유자를 위해 기록됩니다.

## TypeScript 구현

다음 코드는 소유자가 주소 팩트를 저장하고, 보조 사용자에게 읽기 권한을 부여하고, 해당 grant 하에 주소를 recall하고, 마지막으로 grant를 revoke하는 방법을 보여줍니다.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function manageSupportSharing() {
  const ownerId = "user-owner-123";
  const assistantUserId = "user-assistant-456";

  // Store the initial address
  const initialRetain = await brain.retain({
    user_id: ownerId,
    text: "Please ship my orders to 12 Elm Street, Leeds.",
    occurred_at: "2026-02-03T10:00:00Z",
  });

  // Store the updated address
  const updatedRetain = await brain.retain({
    user_id: ownerId,
    text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on.",
    occurred_at: "2026-09-14T10:00:00Z",
  });

  // Owner grants read access to another user
  const grant = await brain.createGrant(ownerId, {
    to_user_id: assistantUserId,
    scope: "read",
  });

  // The assistant recalls the current shipping address under the grant
  const recallResult = await brain.recall(
    {
      user_id: ownerId,
      query: "Where should my orders ship?",
    },
    {
      asUserId: assistantUserId,
    }
  );

  // Revoke the grant immediately
  const revoked = await brain.revokeGrant(ownerId, grant.grant_id);

  return {
    initialRetain,
    updatedRetain,
    grant,
    recallResult,
    revoked,
  };
}
```

## 결과

`createGrant`를 실행하면 호출은 할당된 `grant_id`, 수신자 `to_user_id`, `"read"`로 설정된 부여된 `scope`, `true`로 설정된 `live`를 포함하는 `Grant` 객체를 반환합니다. 이렇게 하면 기본 메모리 항목을 복제하지 않고도 권한 부여가 설정됩니다.

권한이 부여된 사용자를 가리키는 `asUserId`를 사용하여 `brain.recall`이 실행되면 소유자의 현재 팩트에 접근하여 업데이트된 Bristol 위치가 포함된 `RecallResult`를 반환합니다. 결과에는 `user-owner-123`으로 설정된 `user_id`, 청구된 쿼리 비용을 나타내는 `units`, 단일 활성 팩트를 포함하는 `facts` 목록("The user moved and requested orders be shipped to 4 Harbour Road, Bristol from now on.")이 포함됩니다. 이전 Leeds 주소는 자동으로 대체됩니다.

`brain.revokeGrant`를 호출하면 `live`가 `false`이고 `revoked_at`에 취소 타임스탬프가 포함된 `Grant` 객체가 즉시 반환됩니다. 취소되면 해당 `asUserId`를 사용한 모든 후속 recall 시도가 즉시 실패하므로 남은 권한 없이 접근이 깔끔하게 차단됩니다.

## 지원 에이전트에서 Grant 활용하기

고객 지원 에이전트가 다른 사람의 배송에 대해 묻는 사용자의 문의를 받으면 에이전트는 유효한 grant가 존재하는지 확인합니다. 요청 옵션에 `asUserId`를 전달함으로써 에이전트는 계정 소유자가 설정한 경계 내에서 전적으로 작동합니다.

Grant는 개별 주제가 아닌 전체 메모리를 다루기 때문에 권한이 부여된 사용자는 에이전트가 프로필 간에 레코드를 복제할 필요 없이 날짜가 지정된 관련 컨텍스트를 recall할 수 있습니다. 계정 소유자는 완전한 감독 권한을 유지합니다. `asUserId`를 사용하여 수행된 모든 작업은 소유자의 접근 로그에 기록되며 `brain.listAccess`를 통해 확인할 수 있습니다.

고객이 공유 취소를 위해 지원팀에 문의하는 경우 `revokeGrant`를 호출하면 전체 고객 지원 플랫폼에서 해당 접근 권한이 즉시 종료됩니다. 이 설계는 취소된 사용자가 비공개 주소를 계속 보거나 보조 계정 내에 오래된 배송지 세부 정보가 지속되는 일반적인 지원 문제를 방지합니다.

## 사용해 보기

AINS Brain은 Tokyo 지역(asia-northeast1)에서 퍼블릭 베타로 제공되고 있습니다. 카드 없이 무료 테스트 키를 사용할 수 있으며 정식 키는 선불 크레딧을 사용합니다. 개발자 문서를 살펴보고 지금 grant를 테스트해 보세요: https://dev-brain.ai-no-te.io/?ref=blog-support-agent-grants
