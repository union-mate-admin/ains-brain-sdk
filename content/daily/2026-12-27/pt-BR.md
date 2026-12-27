---
title: "Pagine Notas de Chamadas de Vendas de Forma Consistente com iterFacts"
description: "Aprenda como paginar pelos fatos de vendas atuais de um usuário final usando iterFacts e listFacts no AINS Brain sem pular ou repetir registros."
slug: "sales-call-notes-list"
lang: "pt-BR"
date: "2026-12-27"
topic: "sales-call-notes-list"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {"devto":{"url":"https://dev.to/union_mate/pagine-notas-de-chamadas-de-vendas-de-forma-consistente-com-iterfacts-41kc","at":"2026-12-27"}}
---

## Notas de contato desatualizadas

Um representante de vendas abre o registro de uma conta para se preparar para uma conversa futura. Em fevereiro, a nota registrada afirma que o contato principal é Dana Lee, head de TI. Vários meses depois, em setembro, outra chamada de vendas ocorre. A nota registrada daquela reunião afirma que o contato principal agora é Sam Ortiz, head de TI.

Quando o software reúne registros em várias requisições sem um ponto exato no tempo, os dados mudam no meio da leitura. O contato principal da conta mudou. Seu assistente ainda prepara o representante para o antigo, ou lê entradas duplicadas quando novas notas chegam durante a iteração entre páginas. Se uma conta contém muitas notas coletadas ao longo de várias reuniões com clientes, uma ferramenta que simplesmente itera por páginas padrão corre o risco de perder novos fatos que alteram índices durante a travessia, ou ler itens desatualizados que foram substituídos momentos antes. Para orientar um representante de vendas com precisão, sua aplicação precisa percorrer os fatos conhecidos exatamente como estavam em um instante especificado.

## Leituras fixadas em um ponto no tempo

O AINS Brain opera em beta público, fornecendo armazenamento de memória para fatos do usuário final na região de Tóquio (asia-northeast1). O armazenamento de texto por meio de retain está em preview. Quando o texto chega via `retain`, o serviço armazena fatos individuais, cada um vinculado à frase de onde veio e a quando foi dito. Um fato mais novo sobre a mesma coisa substitui o mais antigo, e o mais antigo permanece no histórico. O Retain não armazena arquivos, imagens ou áudio, e não decide por conta própria que um fato armazenado nunca foi verdadeiro.

Ler o que era verdadeiro em uma data passada também está em preview. Fornecer um parâmetro `as_of` para listagens de fatos responde com os fatos verdadeiros naquele momento, conforme conhecidos agora: o endereço antigo antes de uma mudança, o novo depois. Um fato considerado nunca verdadeiro nunca aparece. Em chaves de teste, `occurred_at` não é aplicado, portanto `as_of` responde apenas pelas datas da pessoa de demonstração.

Ao ler todos os fatos de uma conta, o uso de `iterFacts` lida com a paginação por trás de um gerador assíncrono enquanto fixa a consulta em uma visão consistente. Como a leitura faz referência àquele momento único, registros adicionados durante a iteração não deslocarão a lista de resultados. Isso evita que fatos sejam ignorados ou duplicados nos limites das páginas. Quando você precisa de acesso direto aos metadados do cursor ou a lotes fixos, `listFacts` retorna páginas individuais com tokens de cursor.

## Paginando por fatos com o SDK TypeScript

O código a seguir armazena as atualizações das chamadas de vendas, pagina pelos fatos usando `iterFacts` a partir de uma data específica e usa `listFacts` para inspecionar o cursor diretamente.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function syncSalesNotes() {
  const userId = "account-usr-401";

  // Store the initial note from February
  const initialRetain = await brain.retain({
    user_id: userId,
    text: "Our main contact is Dana Lee, head of IT.",
    occurred_at: "2026-02-20T15:00:00Z",
  });

  // Store the update from September
  const updatedRetain = await brain.retain({
    user_id: userId,
    text: "Our main contact is now Sam Ortiz, head of IT.",
    occurred_at: "2026-09-01T15:00:00Z",
  });

  // Stream facts as they stood in May using iterFacts
  const historicalFacts: string[] = [];
  for await (const fact of brain.iterFacts(userId, {
    as_of: "2026-05-01T00:00:00Z",
    limit: 10,
  })) {
    historicalFacts.push(fact.fact);
  }

  // Fetch the current page directly with listFacts
  const page = await brain.listFacts(userId, {
    limit: 1,
  });

  return {
    storedFacts: initialRetain,
    supersededFacts: updatedRetain,
    historicalFacts,
    firstCurrentFact: page.facts[0]?.fact,
    nextCursor: page.next_cursor,
  };
}
```

## Os dados retornados

Chamar `listFacts` retorna um `FactsResponse` contendo `as_of`, `facts`, `next_cursor` e `user_id`. Cada elemento dentro de `facts` contém `fact`, `id`, `recorded_at`, `valid_from` e `valid_to`.

Em nossa execução, `listFacts` retornou `next_cursor` como null, `user_id` como "account-usr-401" e um array contendo uma única entrada de fato atual com `id` igual a "dbab98df-45ff-4e50-9595-018ceeebdbe7", `fact` igual a "Our main contact is now Sam Ortiz, head of IT." e `recorded_at` igual a "2026-12-10T06:21:11Z". Ao iterar pelos fatos com `as_of` definido como "2026-05-01T00:00:00Z", `iterFacts` produz o registro histórico com `id` igual a "840a6d27-4e05-40ee-9cac-c01c6bf96f6d" e `fact` igual a "Our main contact is Dana Lee, head of IT."

## Em um fluxo de trabalho de agente

Antes de iniciar uma chamada de contato ou reunião de alinhamento com o cliente, a aplicação consulta fatos usando `iterFacts` para carregar todo o contexto conhecido sobre a conta. Paginar sequencialmente garante que o fluxo de trabalho receba cada detalhe sem ser afetado por atualizações simultâneas. Se novas notas forem armazenadas no meio da leitura, o gerador assíncrono mantém sua posição de captura sem repetir fatos entre as páginas.

Se o fluxo de trabalho exigir a verificação de acordos ou contatos de trimestres anteriores, fornecer um argumento `as_of` entrega o estado preciso daquele momento em vez de uma mistura não intencional de notas passadas e presentes. Seu assistente de vendas pode reconstruir a estrutura exata da conta como ela existia durante reuniões passadas e, em seguida, compará-la com a lista atual de fatos para destacar as alterações para o representante.

## Experimente

Chaves de teste gratuitas estão disponíveis sem necessidade de cartão; chaves de produção usam crédito pré-pago. Configure seu cliente e execute `iterFacts` nos registros da sua conta:

https://dev-brain.ai-no-te.io/?ref=blog-sales-call-notes-list
