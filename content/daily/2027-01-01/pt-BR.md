---
title: "Auditar o Acesso a Memória Compartilhada em um Assistente de Agendamento de Salão"
description: "Aprenda a conceder acesso de memória entre usuários e inspecionar cada chamada feita sob essas concessões em um assistente de agendamento de salão usando o SDK do AINS Brain."
slug: "audit-shared-memory-salon-booking"
lang: "pt-BR"
date: "2027-01-01"
topic: "salon-booking-assistant-access"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2027-01-01","differences":[]}
published: {}
---

Um cliente liga para um salão para agendar sessões recorrentes de penteado. Em fevereiro, o cliente registrou seu compromisso regular para terças-feiras às 9am. Seis meses depois, em agosto, o compromisso regular mudou para quintas-feiras às 2pm. Quando outra pessoa liga para verificar o cronograma ou modificar um agendamento em nome desse cliente, a confusão acontece facilmente se o software consultar um horário desatualizado ou fizer uma reserva para o cliente errado.

## O problema com horários compartilhados de salão

Em um ambiente de salão movimentado, uma pessoa frequentemente coordena agendamentos para outro membro da família ou colega. Um assistente pessoal pode organizar sessões de penteado para seu empregador, ou um cônjuge pode agendar um corte de rotina para seu parceiro. Quando duas pessoas separadas interagem com o sistema do salão, alterações podem ser extraviadas. O compromisso regular do cliente mudou, mas um assistente sem memória compartilhada ainda oferece o horário antigo.

Para coordenar corretamente, o assistente que atua em nome do cliente precisa de acesso autorizado à memória daquele cliente. Quando um assistente pergunta sobre agendamentos recorrentes, o sistema precisa ler os fatos armazenados do cliente principal em vez de manter notas isoladas que perdem a sincronia. Mas os gerentes de salão e os clientes também exigem transparência. Eles precisam saber quem acessou o cronograma, quando o acessou e quais ações foram realizadas sob permissões delegadas. Sem uma trilha de auditoria, nem o salão nem o cliente podem verificar quem alterou uma reserva ou leu preferências de visita privadas.

## Acesso delegado e trilhas de auditoria no AINS Brain

O AINS Brain aborda esse cenário por meio do compartilhamento entre usuários finais por grant. Um usuário final pode conceder a outro usuário final da mesma conta acesso read ou read_write a toda a sua memória, opcionalmente até uma data. Cada chamada feita sob uma grant é registrada para o proprietário. Você pode explorar esse fluxo em detalhes no [salon booking assistant guide](https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant).

Existem limites claros para a operação das grants. As grants nunca cruzam contas. Os recursos never_true, deleteUser, exportUser e o gerenciamento de grants permanecem com o proprietário. As grants cobrem toda a memória, não tópicos; o compartilhamento parcial de tópicos é uma lacuna conhecida. Além disso, o cabeçalho AINS-As-User nomeia um usuário final: se enviado vazio, em branco ou mais de uma vez, a chamada é recusada com 400.

Quando usuários com concessão executam ações, o serviço registra essas chamadas para o proprietário da memória. O proprietário pode listar cada chamada que outros usuários fizeram sob as grants de um usuário, da mais recente para a mais antiga, por meio do método de listagem de acesso. Se a permissão precisar ser removida, a revogação entra em vigor imediatamente, interrompendo todas as chamadas subsequentes na hora.

## Implementando grants e revisão de acesso em TypeScript

O exemplo a seguir demonstra como configurar o acesso delegado entre dois usuários finais e revisar as operações registradas usando o pacote ains-brain.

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

A chamada createGrant retorna um objeto Grant contendo created_at, expires_at, grant_id, live, revoked_at, scope e to_user_id. A chamada listAccess retorna um objeto AccessRecord contendo as operações registradas realizadas por outros usuários sob as grants do proprietário.

## Como usar registros de acesso em seu assistente

Integrar isso ao seu fluxo de agendamento de salão começa quando um cliente delega autoridade a um assistente. O sistema do salão inicia `createGrant` com o escopo apropriado, como read_write ou read. Uma vez ativa, o assistente pode consultar quando é o agendamento de cabelo regular, e o sistema recupera o horário atualizado de quinta-feira em vez do horário obsoleto de terça-feira.

Sempre que o assistente executa uma ação de recall ou retain em nome do proprietário, seu serviço passa o identificador do assistente nas opções de requisição por chamada usando asUserId. O serviço valida que uma grant ativa existe do proprietário para aquele delegado específico. Cada chamada executada sob essa grant é registrada diretamente no log do proprietário.

Chamar `listAccess` dá ao cliente principal um log de auditoria imediato. Se um agendamento for alterado inesperadamente, o proprietário pode visualizar cada chamada que outros usuários fizeram sob suas grants, da mais recente para a mais antiga. Se surgir algum problema ou o relacionamento terminar, chamar `revokeGrant` encerra o acesso delegado imediatamente, impedindo quaisquer ações adicionais sob essa grant.

## Experimente

O AINS Brain está disponível em beta público na região de Tóquio (asia-northeast1). Chaves de teste gratuitas estão disponíveis sem cartão, e chaves ativas usam crédito pré-pago. Configure seu assistente de agendamento de salão visitando https://dev-brain.ai-no-te.io/?ref=blog-salon-booking-assistant-access
