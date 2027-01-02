---
title: "Recupere Fatos em Datas Passadas para um Assistente de Salão"
description: "Armazene agendamentos com data de um salão e recupere o que era verdade em um ponto do passado juntamente com o que é verdade agora usando AINS Brain."
slug: "salon-booking-assistant-as-of"
lang: "pt-BR"
date: "2027-01-02"
topic: "salon-booking-assistant-as-of"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

Uma cliente frequente agenda um horário fixo em um salão. Em fevereiro, ela informa ao assistente que seu horário fixo de cabelo é às terças-feiras, às 9am. Seis meses depois, em agosto, sua rotina pessoal muda, e ela avisa a equipe do salão que seu horário fixo passou para quintas-feiras, às 2pm. Mais tarde, surge uma dúvida sobre um agendamento feito em abril. Um assistente que apenas lembra a última mensagem ou confunde a cronologia avaliará agendamentos passados com base nos arranjos atuais, ou ficará confuso sobre qual horário era válido durante a primavera.

## O Problema da Memória

Quando um cliente altera uma rotina, armazenamentos simples de chave-valor ou históricos de chat costumam falhar. O agendamento fixo da cliente mudou. Seu assistente ainda oferece o horário antigo, ou assume que o novo horário sempre foi a preferência ativa em todas as conversas anteriores. Se a equipe do salão analisar por que um agendamento foi feito em uma terça-feira em abril, checar contra os registros atuais faz com que a reserva de abril pareça incorreta. Quando um serviço automatizado assume que tudo o que vale hoje sempre foi verdade, ele pode concluir que uma visita foi agendada para a cliente errada.

Sem percepção temporal, os registros de memória sobrescrevem a realidade anterior ou misturam duas verdades diferentes que estavam ativas em intervalos separados. Descartar fatos substituídos significa que você não pode auditar decisões anteriores. Por outro lado, manter cada declaração sem limites de tempo causa confusão quando duas preferências contraditórias aparecem lado a lado no banco de dados.

## Como Funciona o as_of

Para gerenciar esse ciclo de vida, AINS Brain rastreia quando os eventos ocorreram por meio de fatos datados. O recurso `as_of` está em preview. Ao passar `as_of` para uma consulta de recall, a API responde com os fatos que eram verdadeiros naquela data passada, conforme conhecido agora. O horário antigo aparece antes da mudança, e o novo horário aparece depois dela. Um fato considerado nunca verdadeiro nunca aparece. Quando você omite `as_of`, a consulta retorna o que é verdadeiro agora.

O próprio recurso de recall também está em preview. Quando chamado, ele retorna fatos que respondem a uma pergunta em palavras simples, com a correspondência mais próxima primeiro, cada um com quando foi dito, uma frase sobre sua origem e sua frase de origem, a menos que essa mensagem também contivesse uma declaração corrigida como inverídica desde então. Existe uma limitação conhecida para chaves de teste: occurred_at não é aplicado, portanto as_of responde apenas pelas datas da pessoa de demonstração.

Para mais contexto sobre este cenário, visite a [Salon booking assistant documentation](https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant).

## Implementação em TypeScript

O código a seguir demonstra o armazenamento de duas atualizações consecutivas de agendamento com suas datas históricas exatas, consultando o que era verdade em abril e consultando o que é verdade no presente.

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageAppointments() {
  const userId = "client_482";

  // Store the original appointment set in February
  const firstRetain = await brain.retain({
    user_id: userId,
    text: "My regular hair appointment is on Tuesdays at 9am.",
    occurred_at: "2026-02-05T08:30:00Z",
  });

  if (isPending(firstRetain)) {
    console.log(firstRetain.message);
  } else {
    console.log(firstRetain.facts);
    console.log(firstRetain.units);
  }

  // Store the updated appointment moved in August
  const secondRetain = await brain.retain({
    user_id: userId,
    text: "My regular hair appointment moved to Thursdays at 2pm.",
    occurred_at: "2026-08-12T08:30:00Z",
  });

  if (isPending(secondRetain)) {
    console.log(secondRetain.message);
  } else {
    console.log(secondRetain.superseded);
    console.log(secondRetain.user_id);
  }

  // Recall facts as they stood in April
  const pastRecall = await brain.recall({
    user_id: userId,
    query: "When is my regular hair appointment?",
    as_of: "2026-04-01T00:00:00Z",
  });

  for (const item of pastRecall.facts) {
    console.log(item.fact);
    console.log(item.said_at);
    console.log(item.why);
    console.log(item.source_text);
  }

  // Recall facts as they stand currently
  const currentRecall = await brain.recall({
    user_id: userId,
    query: "When is my regular hair appointment?",
  });

  for (const item of currentRecall.facts) {
    console.log(item.fact);
    console.log(item.effective_from);
    console.log(item.recorded_at);
  }
}

manageAppointments();
```

A chamada `firstRetain` retorna campos como `facts` e `units`, enquanto `secondRetain` preenche `superseded` e `user_id` ao atualizar o horário. A resposta `pastRecall` retorna `facts` correspondentes ao horário de terça-feira ao lado de metadados como `said_at`, `why` e `source_text`, enquanto `currentRecall` retorna `facts` contendo o horário atualizado de quinta-feira juntamente com seus valores de `effective_from` e `recorded_at`.

## Usando Fatos Recuperados em um Assistente

AINS Brain não escreve uma resposta para você; ele retorna fatos. Ele também não pesquisa entre usuários finais a menos que alguém tenha concedido acesso. Ao lidar com uma conversa recebida, sua aplicação passa a pergunta do cliente para o endpoint de recall. Se o usuário perguntar sobre uma sessão futura, execute um recall sem especificar uma data passada para receber o estado atual. Se o diálogo disser respeito a uma data anterior ou exigir a verificação de um conflito de horário passado, forneça `as_of` definido para esse momento específico.

Assim que os fatos chegam, a lógica da sua aplicação os apresenta ao manipulador de conversas. Como cada registro retornado fornece dados verificáveis sobre quando um detalhe foi estabelecido, o assistente evita mudanças equivocadas ou o agendamento de visitas contra arranjos substituídos. Ao inspecionar `why` e `source_text`, seu serviço pode verificar a origem de um agendamento antes de confirmar uma alteração no calendário. Isso protege a continuidade operacional enquanto respeita o histórico passado do cliente.

## Experimente

AINS Brain foi lançado em 2026-12-07 e está ativo em beta público na região de Tóquio (asia-northeast1). Chaves de teste gratuitas estão disponíveis sem cartão, e chaves ativas usam crédito pré-pago. Explore o console de desenvolvedor e teste recursos de memória em https://dev-brain.ai-no-te.io/?ref=blog-salon-booking-assistant-as-of
