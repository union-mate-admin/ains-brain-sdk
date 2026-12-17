---
title: "Pagine os Fatos de um Usuário Final com iterFacts"
description: "Aprenda a paginar os fatos atuais de um usuário final no AINS Brain com iterFacts, lendo a partir de um momento fixo para que nada seja pulado ou repetido."
slug: "page-through-end-user-facts-with-iterfacts"
lang: "pt-BR"
date: "2026-12-17"
topic: "support-agent-list"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-17","differences":[]}
published: {}
---

Um cliente entra em contato com o suporte ao cliente. Em fevereiro, ele envia suas instruções iniciais de entrega: "Please ship my orders to 12 Elm Street, Leeds." Sete meses depois, em setembro, ele responde com uma atualização: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on."

Sem um sistema explícito para rastrear atualizações do cliente, um agente de suporte encontra problemas. O cliente se mudou. Seu agente de suporte continua enviando para o endereço antigo.

## The Memory Problem in Customer Support

Quando os detalhes do cliente mudam ao longo de várias interações de suporte, os agentes precisam de uma visão completa do que é verdade atualmente. As conversas de suporte ao cliente não param enquanto um fluxo de trabalho automatizado audita uma conta. Fluxos de suporte processam regularmente perfis de clientes em lotes, verificam preferências ou analisam registros ativos para preparar remessas.

Se um agente percorre os fatos do usuário enquanto novos registros ou atualizações chegam, a paginação padrão baseada em deslocamento pode perder estabilidade durante a operação de leitura. Um registro inserido ou substituído entre páginas faz com que um item seja pulado ou repetido. No suporte ao cliente, perder um registro significa entregar um pacote em uma rua desatualizada, enquanto registros duplicados desperdiçam ciclos de processamento durante verificações automatizadas.

Um agente precisa de duas garantias essenciais ao revisar registros armazenados. Primeiro, necessita de uma forma organizada de percorrer cada declaração conhecida sem gerenciar tokens manuais de página. Segundo, precisa inspecionar o estado congelado em um momento exato, garantindo que escritas ativas não alterem a sequência de fatos no meio do percurso.

## Reading Facts as of One Moment

O AINS Brain opera como um serviço de memória para agentes, armazenando fatos com data para cada usuário final. O serviço está em beta público na região de Tóquio (asia-northeast1). Chaves de teste gratuitas estão disponíveis sem cartão, enquanto chaves ativas usam crédito pré-pago. Quando um texto é enviado para o método retain, ele armazena fatos com a frase de origem e marcações temporais. Um fato mais novo sobre o mesmo detalhe substitui o anterior, mantendo a entrada antiga no histórico. O recurso retain está em preview.

Para visualizar todas as declarações armazenadas com segurança, o SDK oferece `listFacts` e o gerador assíncrono `iterFacts`. O recurso `as_of`, que está em preview, permite consultar o que era verdadeiro em uma data passada ou fixar a iteração em um ponto exato no tempo. Quando `as_of` é definido, `listFacts` e `iterFacts` retornam os fatos verdadeiros naquele momento específico, conforme conhecidos agora. Percorrer a paginação com `iterFacts` informando um valor de `as_of` garante que um snapshot constante seja percorrido do início ao fim.

Chaves de teste não aplicam `occurred_at`, então `as_of` responde pelas datas da pessoa de demonstração apenas quando são utilizadas chaves de teste. Em chaves ativas, a marcação temporal passada para `occurred_at` determina a validade cronológica do fato.

## TypeScript Implementation

Aqui está como armazenar as declarações do cliente, inspecionar uma única página com `listFacts` e transmitir cada fato ativo usando `iterFacts`.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function syncCustomerFacts(userId: string) {
  // Armazena o endereço de entrega inicial
  await brain.retain({
    user_id: userId,
    text: "Please ship my orders to 12 Elm Street, Leeds.",
    occurred_at: "2026-02-03T10:00:00Z",
  });

  // Armazena o endereço de entrega atualizado
  await brain.retain({
    user_id: userId,
    text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on.",
    occurred_at: "2026-09-14T10:00:00Z",
  });

  // Consulta a página inicial com listFacts
  const page = await brain.listFacts(userId, {
    limit: 10,
  });

  // Transmite fatos atuais a partir de um ponto fixo no tempo
  const snapshotTime = "2026-12-10T06:19:58Z";
  const activeFacts = [];

  for await (const record of brain.iterFacts(userId, { as_of: snapshotTime, limit: 10 })) {
    activeFacts.push({
      id: record.id,
      fact: record.fact,
      recorded_at: record.recorded_at,
      valid_from: record.valid_from,
      valid_to: record.valid_to,
    });
  }

  return {
    firstPageCount: page.facts.length,
    firstPageCursor: page.next_cursor,
    firstPageAsOf: page.as_of,
    firstPageUserId: page.user_id,
    items: activeFacts,
  };
}
```

## Returned Payoff

Chamar `listFacts` resolve para um objeto `FactsPage` contendo `as_of`, `facts`, `next_cursor` e `user_id`. Cada item dentro da array `facts` é um `Fact` contendo `id`, `fact`, `recorded_at`, `valid_from` e `valid_to`.

Ao ser iterado com `iterFacts`, o gerador produz cada registro de `Fact` individualmente entre as páginas. No cenário da mudança do cliente, iterar sobre os registros a partir de dezembro gera um único fato ativo com o id `c4433632-4f23-451d-b212-c98d7b38062b`, afirmando que o usuário se mudou e solicitou que os pedidos sejam enviados para 4 Harbour Road, Bristol a partir de agora. O endereço anterior de Leeds com id `a48f9863-1fea-4eb3-ac72-c96a27f3ac83` foi substituído, portanto sua marcação temporal `valid_to` terminou quando o endereço de Bristol entrou em vigor. Como o `iterFacts` fornece apenas o que é válido a partir do horário selecionado, o registro obsoleto de Leeds não aparece no snapshot ativo.

## How to Use It in an Agent

Durante uma sessão de suporte ao cliente, seu agente precisa confirmar os detalhes de entrega antes de registrar um pacote ou executar manutenção de conta. Em vez de inspecionar registros de conversa não estruturados ou correr o risco de estados inconsistentes durante interações simultâneas, o agente chama `iterFacts` para o cliente.

Definir `as_of` assegura que o agente veja um snapshot imutável mesmo se atualizações em segundo plano escreverem novas anotações durante a conversa. O agente itera pelo gerador, coletando todas as restrições atuais sem precisar rastrear strings de cursor ou lidar manualmente com loops de paginação.

Se o agente precisar de contexto histórico, como verificar para onde um pedido foi enviado em maio, passar essa data anterior para `as_of` retorna o endereço de Leeds. O agente evita enviar mercadorias para o local errado, não pula registros e não precisa de código personalizado de reconciliação.

## Try it

Comece a indexar fatos para interações de suporte ao cliente em https://dev-brain.ai-no-te.io/?ref=blog-support-agent-list
