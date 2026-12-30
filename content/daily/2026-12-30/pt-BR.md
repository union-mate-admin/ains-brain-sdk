---
title: "Tratando Gravações Pendentes em um Assistente de Agendamento de Salão"
description: "Aprenda como tratar gravações pendentes 202 com o AINS Brain e aguardar pelo status delas ao armazenar agendamentos de salão."
slug: "handling-pending-salon-booking-writes"
lang: "pt-BR"
date: "2026-12-30"
topic: "salon-booking-assistant-pending"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

Um cliente regular entra em contato com o seu salão para verificar o horário dele. Em fevereiro, o cliente afirmou que o seu agendamento regular de cabelo é às terças-feiras às 9am. Seis meses depois, em agosto, o cliente entra em contato novamente porque o seu agendamento regular de cabelo mudou para as quintas-feiras às 2pm. Quando o cliente pergunta mais tarde quando é o seu agendamento regular de cabelo, um assistente sem o tratamento de memória adequado pode falhar em registrar a mudança ou oferecer o horário antigo.

Acompanhar mudanças de horário é a tarefa central de um [assistente de agendamento de salão](https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant). No entanto, chamadas de rede reais enfrentam lentidões transitórias. Uma operação de gravação pode não finalizar imediatamente, deixando um assistente automatizado sem certeza se o horário atualizado de quinta-feira foi salvo com sucesso. Em vez de adivinhar, falhar silenciosamente ou enviar requisições duplicadas que poderiam bagunçar a agenda de compromissos, um assistente precisa de uma forma explícita para tratar resultados assíncronos.

## Por que as gravações ficam pendentes

Ao salvar um fato na memória, uma gravação pode responder 202 com um request id caso o resultado não possa ser confirmado a tempo. Se o seu código assume que toda chamada bem-sucedida retorna imediatamente uma lista finalizada de fatos armazenados, uma gravação não confirmada deixa a sua aplicação incerta sobre o que aconteceu.

Tentar novamente às cegas sem uma chave de idempotência pode causar entradas duplicadas. Se você enviar um Idempotency-Key e enviar o mesmo quando tentar novamente, a gravação é armazenada uma vez e cobrada uma vez. Uma chave pertence à chave de API que a enviou: outra das suas chaves de API nunca reproduz a resposta dela. Uma nova chave é uma nova requisição. Além disso, quando uma gravação não confirmada retorna uma resposta 202, reenviar essa gravação enquanto ela está sob revisão continua retornando 202 enquanto durarem as 24 horas da chave, e 409 under_review com a status_url da primeira requisição após elas. Os SDKs lançam UnderReviewError para esse 409. Adicionalmente, uma leitura de status pode responder 404 por alguns minutos após o 202, até que o resultado seja registrado.

## A ideia da API: aguardar pelo status da requisição

Para tratar gravações que respondem 202, o AINS Brain fornece métodos integrados e endpoints de status. O serviço está em beta público, operando na região de Tokyo (asia-northeast1). Chaves de teste gratuitas estão disponíveis sem cartão, enquanto chaves live usam crédito pré-pago.

Quando uma chamada para `retain` gera um resultado pendente em vez de uma conclusão imediata, a resposta inclui `request_id`, `status`, `status_url` e `message`. Você pode inspecionar o resultado usando `getRequest` ou aguardar até que a operação seja resolvida usando `waitForRequest`. Ambos os métodos verificam a tarefa em segundo plano até que ela atinja um estado definido. A leitura de status eventualmente reporta `stored`, `not_stored` ou `review`.

Verificar `isPending` protege a sua lógica, garantindo que a sua aplicação leia campos em resultados finalizados somente quando eles estiverem prontos. Se `isPending` for verdadeiro, o seu código sabe que não deve acessar campos de uma operação retain concluída diretamente, evitando erros em tempo de execução enquanto o resultado permanecer não confirmado.

## Implementando verificações de requisições pendentes

Abaixo está um exemplo em TypeScript demonstrando como reter uma atualização de agendamento de salão, detectar se a gravação está pendente e aguardar pelo status final usando o SDK.

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function recordSalonAppointment() {
  const userId = "user_salon_101";

  // Retain the updated appointment slot
  const retainResult = await brain.retain(
    {
      user_id: userId,
      occurred_at: "2026-08-12T08:30:00Z",
      text: "My regular hair appointment moved to Thursdays at 2pm.",
    },
    {
      idempotencyKey: "salon-booking-move-2026-08-12",
    }
  );

  if (isPending(retainResult)) {
    // The write outcome could not be confirmed in time
    const pendingId = retainResult.request_id;

    // Wait for the request status to resolve
    const finalStatus = await brain.waitForRequest(retainResult);
    const currentStatus = await brain.getRequest(pendingId);
    return finalStatus.status === "stored" ? currentStatus.status : finalStatus.status;
  } else {
    // The write completed immediately
    const factsCount = retainResult.facts.length;
    return factsCount > 0 ? "stored" : "not_stored";
  }
}
```

Quando `retain` conclui diretamente, ele retorna `already_stored`, `facts`, `superseded`, `units` e `user_id`. Quando ele retorna 202, `retain` gera um objeto pendente contendo `message`, `request_id`, `status` e `status_url`, enquanto `waitForRequest` e `getRequest` retornam `at`, `charged`, `op`, `request_id` e `status`.

## Usando verificações de pendência em um assistente

Antes de confirmar uma atualização de agendamento para um cliente, inspecione o valor de retorno de `retain`. Se `isPending` for avaliado como verdadeiro, não trate a gravação como descartada. Passe a resposta pendente ou o seu `request_id` para `waitForRequest` antes de agendar novas atualizações ou avisar o cliente que o horário dele está garantido.

Assim que `waitForRequest` terminar, verifique se `status` é `stored`. Se o status for `stored`, o novo horário de quinta-feira do cliente substituiu o horário de terça-feira. Se o status for `review` ou `not_stored`, o seu assistente pode pausar sem fazer agendamentos duplos ou fornecer informações contraditórias ao cliente do salão. Ao verificar o status em vez de presumir uma gravação imediata, o seu assistente de salão mantém os registros de agendamento consistentes em todas as conversas.

## Experimente

Trate gravações pendentes de forma limpa em seus fluxos de agendamento de salão. Cadastre-se e comece a construir em https://dev-brain.ai-no-te.io/?ref=blog-salon-booking-assistant-pending
