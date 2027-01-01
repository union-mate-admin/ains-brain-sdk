---
title: "미용실 예약 어시스턴트에서 공유 메모리 접근 감사하기"
description: "AINS Brain SDK를 사용하여 미용실 예약 어시스턴트에서 사용자 간 메모리 접근 권한을 부여하고 해당 권한을 통해 이루어진 모든 호출을 검사하는 방법을 알아보세요."
slug: "audit-shared-memory-salon-booking"
lang: "ko"
date: "2027-01-01"
topic: "salon-booking-assistant-access"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2027-01-01","differences":[]}
published: {}
---

한 고객이 정기 헤어 스타일링 세션을 예약하기 위해 미용실에 전화합니다. 2월에 이 고객은 화요일 오전 9시로 정기 예약을 등록했습니다. 6개월 후인 8월에 정기 예약이 목요일 오후 2시로 변경되었습니다. 다른 사람이 해당 고객을 대신하여 일정을 확인하거나 예약을 변경하려고 전화할 때, 소프트웨어가 만료된 시간대를 확인하거나 엉뚱한 고객으로 예약하면 쉽게 혼란이 발생합니다.

## 공유 미용실 일정의 문제점

바쁜 미용실 환경에서는 한 사람이 다른 가족이나 동료를 대신해 일정을 조율하는 경우가 많습니다. 개인 비서가 고용주를 위해 스타일링 세션을 구성하거나, 배우자가 파트너의 일상적인 커트를 예약할 수 있습니다. 서로 다른 두 사람이 미용실 시스템과 상호 작용할 때 변경 사항이 누락될 수 있습니다. 고객의 정기 예약이 변경되었음에도 공유 메모리가 없는 어시스턴트는 여전히 이전 시간대를 제안합니다.

올바르게 조율하려면 고객을 대리하는 어시스턴트가 해당 고객의 메모리에 대한 승인된 접근 권한을 가져야 합니다. 어시스턴트가 정기 예약에 대해 질문할 때 시스템은 동기화되지 않은 채 격리된 메모를 유지하는 대신 기본 고객의 저장된 사실을 읽어야 합니다. 그러나 미용실 관리자와 고객 역시 투명성을 요구합니다. 그들은 누가 일정에 접근했는지, 언제 접근했는지, 위임된 권한으로 어떤 작업이 수행되었는지 알아야 합니다. 감사 추적이 없으면 미용실도 고객도 누가 예약을 변경했거나 비공개 방문 선호 사항을 읽었는지 확인할 수 없습니다.

## AINS Brain의 위임된 접근 및 감사 추적

AINS Brain은 grant를 통한 최종 사용자 간 공유로 이 시나리오를 해결합니다. 최종 사용자는 동일한 계정의 다른 최종 사용자에게 선택적으로 특정 날짜까지 전체 메모리에 대한 read 또는 read_write 접근 권한을 부여할 수 있습니다. grant에 따라 이루어진 모든 호출은 소유자를 위해 기록됩니다. 이 흐름은 [salon booking assistant guide](https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant)에서 자세히 살펴볼 수 있습니다.

grant의 작동 방식에는 명확한 경계가 있습니다. grant는 계정을 교차하지 않습니다. never_true, deleteUser, exportUser 및 grant 관리 기능은 소유자에게 유지됩니다. grant는 주제가 아닌 전체 메모리를 포괄하며, 부분 주제 공유는 알려진 공백입니다. 또한 AINS-As-User 헤더는 단 하나의 최종 사용자를 지정합니다. 비어 있거나 공백이거나 두 번 이상 전송되면 호출이 400으로 거부됩니다.

권한을 부여받은 사용자가 작업을 수행하면 서비스는 메모리 소유자를 위해 해당 호출을 기록합니다. 소유자는 access 조회 메서드를 통해 최신 순으로 다른 사용자가 해당 사용자의 grant를 통해 수행한 모든 호출을 나열할 수 있습니다. 권한을 제거해야 하는 경우 취소가 즉시 적용되어 이후의 모든 호출이 즉각 중단됩니다.

## TypeScript로 grant 및 접근 검토 구현하기

다음 예제는 ains-brain 패키지를 사용하여 두 최종 사용자 간에 위임된 접근을 설정하고 기록된 작업을 검토하는 방법을 보여줍니다.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageSalonGrants() {
  const ownerUserId = "client_456";
  const delegateUserId = "assistant_789";

  // Grant read and write access to the assistant
  const grant = await brain.createGrant(ownerUserId, {
    to_user_id: delegateUserId,
    scope: "read_write",
  });

  // Inspect access records for the owner memory
  const accessLog = await brain.listAccess(ownerUserId, {
    limit: 10,
  });

  return { grant, accessLog };
}

manageSalonGrants();
```

createGrant 호출은 created_at, expires_at, grant_id, live, revoked_at, scope 및 to_user_id를 포함하는 Grant 객체를 반환합니다. listAccess 호출은 소유자의 grant를 통해 다른 사용자가 수행한 기록된 작업을 포함하는 AccessRecord 객체를 반환합니다.

## 어시스턴트에서 접근 로그를 사용하는 방법

이를 미용실 예약 흐름에 통합하는 작업은 고객이 어시스턴트에게 권한을 위임할 때 시작됩니다. 미용실 시스템은 read_write 또는 read와 같은 적절한 scope를 사용하여 `createGrant`를 시작합니다. 활성화되면 어시스턴트는 정기 헤어 예약이 언제인지 조회할 수 있으며, 시스템은 사용되지 않는 화요일 시간대 대신 업데이트된 목요일 시간대를 가져옵니다.

어시스턴트가 소유자를 대신하여 recall 또는 retain 작업을 수행할 때마다 서비스는 asUserId를 사용하여 호출당 요청 옵션에 어시스턴트의 식별자를 전달합니다. 서비스는 소유자로부터 해당 특정 대리인에게 활성 grant가 존재하는지 확인합니다. 해당 grant 하에서 실행된 모든 호출은 소유자의 로그에 직접 기록됩니다.

`listAccess`를 호출하면 기본 고객에게 즉각적인 감사 로그가 제공됩니다. 일정이 예기치 않게 변경된 경우 소유자는 최신 순으로 다른 사용자가 자신의 grant를 통해 수행한 모든 호출을 볼 수 있습니다. 문제가 발생하거나 관계가 종료되면 `revokeGrant`를 호출하여 위임된 접근을 즉시 종료하고 해당 grant 하의 추가 작업을 방지합니다.

## 사용해 보기

AINS Brain은 도쿄 지역(asia-northeast1)에서 퍼블릭 베타로 운영 중입니다. 카드 없이 무료 테스트 키를 사용할 수 있으며, 라이브 키는 선불 크레딧을 사용합니다. https://dev-brain.ai-no-te.io/?ref=blog-salon-booking-assistant-access 에 방문하여 미용실 예약 어시스턴트를 설정해 보세요.
