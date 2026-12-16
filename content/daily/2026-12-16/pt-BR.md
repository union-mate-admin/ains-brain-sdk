---
title: "Tratando Gravações Pendentes 202 em um Assistente de Agendamento de Clínica"
description: "Trate resultados de gravação pendente 202 e verifique o status da requisição antes de tentar novamente em um assistente de agendamento de clínica usando o AINS Brain."
slug: "clinic-booking-assistant-pending-writes"
lang: "pt-BR"
date: "2026-12-16"
topic: "clinic-booking-assistant-pending"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-16","differences":[]}
published: {}
---

## Movendo uma consulta

Um paciente entra em contato com o assistente da sua clínica em fevereiro. Durante a conversa, o paciente afirma: "My regular appointment is on Tuesdays at 9am." Seu assistente aceita a mensagem e a grava no armazenamento de usuários. Seis meses depois, em agosto, o paciente entra em contato novamente com uma atualização: "My regular appointment moved to Thursdays at 2pm."

Sem um sistema de memória que acompanhe alterações ao longo do tempo, ocorre uma falha comum em um assistente de agendamento ou clínica: a consulta regular do paciente mudou, mas seu assistente ainda oferece o horário antigo. O sistema de agendamento consulta notas anteriores, visualiza um horário de consulta do início do ano e fornece disponibilidades de horários contraditórias ou tenta agendar visitas nas terças-feiras. Para evitar isso, seu assistente precisa registrar fatos cronológicos para que as perguntas seguintes cheguem ao dia correto.

## Por que uma gravação pode responder 202

Quando sua aplicação envia uma consulta atualizada para o armazenamento, a rede ou o processamento interno pode levar mais tempo do que o orçamento de timeout do cliente. Em vez de manter a conexão suspensa indefinidamente ou falhar sem uma explicação, a API responde 202 com um request id quando o resultado de uma gravação não pode ser confirmado a tempo.

Quando isso acontece, desenvolvedores frequentemente cometem o erro de disparar imediatamente uma gravação idêntica sem rastrear a tentativa inicial. O envio de uma nova tentativa cega pode criar condições de corrida ou operações duplicadas desnecessárias. Com o AINS Brain, quando uma operação de gravação retorna 202, GET /v1/requests/{request_id} informa então stored, not_stored ou review.

Uma leitura de status pode responder 404 por alguns minutos após o 202, até que o resultado seja registrado. Devido a esse comportamento, consultar repetidamente com `waitForRequest` ou inspecionar com `getRequest` permite que seu código aguarde a requisição se estabilizar de forma limpa. Além disso, o envio de um Idempotency-Key garante que, mesmo se você enviar o mesmo ao tentar novamente, uma gravação seja armazenada uma única vez e cobrada uma única vez. Um Idempotency-Key pertence à chave de API que o enviou: outra de suas chaves de API nunca reproduz a resposta dele.

Se um retain terminar em review, um reenvio em review recebe seu 202 de volta enquanto durarem as 24 horas da chave, e 409 under_review com o status_url da primeira requisição após elas; os SDKs geram UnderReviewError para esse 409.

## Aguardando o status da requisição

O AINS Brain está disponível em beta público na região de Tóquio (asia-northeast1). Chaves de teste gratuitas estão disponíveis sem cartão, enquanto chaves em produção utilizam crédito pré-pago.

O seguinte código TypeScript demonstra o envio de uma nova atualização de consulta, a detecção se a gravação responde 202, a espera pelo status correspondente e a recuperação do horário de consulta mais recente.

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

// Retain the updated appointment time
const retainResponse = await brain.retain({
  occurred_at: "2026-08-12T08:30:00Z",
  text: "My regular appointment moved to Thursdays at 2pm.",
  user_id: "clinic",
});

if (isPending(retainResponse)) {
  // Wait for the request status when the write answers 202
  const requestStatus = await brain.waitForRequest(retainResponse);
  console.log(requestStatus.status);
  console.log(requestStatus.charged);
} else {
  console.log(retainResponse.facts);
}

// Query the current regular appointment
const recallResponse = await brain.recall({
  query: "When is my regular appointment?",
  user_id: "clinic",
});

console.log(recallResponse.facts);
```

Quando `retain` encontra um resultado não confirmado, ele resolve com um objeto de resposta pendente contendo os campos message, request_id, status e status_url. Passar esse objeto para `brain.waitForRequest` consulta o status da requisição até que ele se estabilize, resolvendo em uma resposta de status de requisição com os campos at, charged, op, request_id e status. Quando a gravação é concluída com sucesso, o campo status retorna stored.

Depois que a gravação se estabiliza, chamar `brain.recall` com a consulta "When is my regular appointment?" retorna uma resposta de recall com facts, units e user_id. O array facts contém um fato recuperado com fact "The user's regular appointment moved to Thursdays at 2pm.", enquanto o fato da consulta anterior de fevereiro é substituído.

## Como usar isso em um assistente

Em um fluxo de agendamento de clínica, as conversas alternam entre coletar solicitações de pacientes e confirmar ações em bancos de dados da clínica. Sempre que um paciente declarar uma alteração em datas recorrentes, passe essa declaração diretamente para `brain.retain` com o carimbo de data/hora e o identificador de usuário correspondentes.

Sempre verifique se a gravação retornou um resultado imediato ou um status pendente usando `isPending`. Se `isPending` retornar verdadeiro, sua aplicação pode invocar `brain.waitForRequest` ou inspecionar o status mais tarde via `brain.getRequest`. Essa etapa garante que o estado do banco de dados tenha se estabilizado antes que seu assistente gere uma mensagem de confirmação para o paciente.

Se o seu assistente precisar reconstruir estados passados — como verificar qual horário de consulta estava ativo em abril —, você pode passar `as_of` configurado para uma data anterior como abril para `brain.recall`. Nesse cenário, a memória reflete terça-feira em vez de quinta-feira, correspondendo à realidade histórica da agenda naquele momento no tempo. Quando consultada sobre a disponibilidade atual, a memória reflete quinta-feira.

Ao aguardar que as gravações pendentes se estabilizem e gerenciar novas tentativas por meio de chaves de idempotência seguras, seu assistente elimina desvios de agendamento e mantém as marcações regulares precisas.

## Experimente

Comece a testar verificações de status de gravações pendentes e memória datada de clínica em https://dev-brain.ai-no-te.io/?ref=blog-clinic-booking-assistant-pending
