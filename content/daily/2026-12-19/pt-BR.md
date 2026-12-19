---
title: "Notas de Chamadas de Vendas: Armazene e Recupere Fatos de Contas com Datas"
description: "Armazene notas de vendas datadas com AINS Brain e recupere fatos para perguntas simples com frases de origem intactas."
slug: "sales-call-notes-store-recall"
lang: "pt-BR"
date: "2026-12-19"
topic: "sales-call-notes-store-recall"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-19","differences":[]}
published: {"devto":{"url":"https://dev.to/union_mate/notas-de-chamadas-de-vendas-armazene-e-recupere-fatos-de-contas-com-datas-5g73","at":"2026-12-19"}}
---

## Fatos desatualizados sobre contas

Um representante de vendas se prepara para um alinhamento com uma conta de cliente importante. No início do ano, em fevereiro, o representante da conta falou durante uma revisão agendada e afirmou que seu contato principal era Dana Lee, líder de TI. Vários meses se passaram. Mais tarde no ano, em setembro, o cliente compartilhou uma atualização de equipe em outra conversa por telefone: o contato principal agora é Sam Ortiz, líder de TI.

Quando o representante recorre a um assistente automatizado para um resumo logo antes de uma conversa de acompanhamento, o assistente traz o detalhe desatualizado das notas anteriores. O contato principal da conta mudou. Seu assistente ainda prepara o representante com o anterior.

Essa falha ocorre quando os sistemas tratam notas de chamadas e atualizações como fragmentos narrativos sem data. Sem carimbos de data/hora vinculados diretamente a fatos discretos, o software não consegue distinguir qual nota representa a realidade atual e qual pertence ao passado. O representante entra na discussão preparado com o nome errado.

## A ideia da API

O AINS Brain resolve esse desafio fornecendo uma API de memória para agentes de IA que armazena fatos datados sobre cada usuário final. Disponível em beta público a partir da região de Tóquio (asia-northeast1), o serviço expõe métodos distintos projetados para armazenar e recuperar fatos ao longo do tempo. O recurso `retain` está em preview, e o recurso `recall` também está em preview.

POST /v1/memories armazena texto para um usuário final como fatos, cada um com a frase de onde veio e quando foi dita. Um fato mais recente sobre a mesma coisa substitui o mais antigo, e o mais antigo permanece no histórico. Não armazena arquivos, imagens ou áudio. Não decide por conta própria que um fato armazenado nunca foi verdadeiro.

POST /v1/recall retorna os fatos que respondem a uma pergunta em palavras simples, correspondência mais próxima primeiro, cada um com sua frase de origem, quando foi dita e uma frase sobre de onde veio. Não escreve uma resposta para você; retorna fatos. Não pesquisa entre usuários finais, a menos que um tenha concedido acesso.

Como o sistema acompanha a linha do tempo de cada observação, uma aplicação pode fazer perguntas simples sobre o que é verdadeiro hoje ou inspecionar o estado de uma conta em qualquer momento anterior usando o parâmetro `as_of`.

## Implementação em TypeScript

Você pode interagir com a API usando o pacote npm oficial `ains-brain`. A inicialização do cliente recebe uma chave de API e configurações opcionais. Neste exemplo, armazenamos a nota registrada em fevereiro, armazenamos a nota de substituição registrada em setembro e, em seguida, realizamos duas consultas: uma para fatos atuais e outra para fatos históricos em maio.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

// Store the initial note from the call in February
const firstNote = await brain.retain({
  user_id: "sales",
  text: "Our main contact is Dana Lee, head of IT.",
  occurred_at: "2026-02-20T15:00:00Z",
});

// Store the replacement note from the call in September
const secondNote = await brain.retain({
  user_id: "sales",
  text: "Our main contact is now Sam Ortiz, head of IT.",
  occurred_at: "2026-09-01T15:00:00Z",
});

// Recall the active contact for the account
const currentRecall = await brain.recall({
  user_id: "sales",
  query: "Who is our main contact?",
});

// Recall the contact as of May
const pastRecall = await brain.recall({
  user_id: "sales",
  query: "Who is our main contact?",
  as_of: "2026-05-01T00:00:00Z",
});

console.log(secondNote);
console.log(currentRecall.facts[0].fact);
console.log(pastRecall.facts[0].fact);
```

## Retorno

Ao armazenar a declaração atualizada, a segunda nota retorna um `RetainResponse` onde a lista `facts` contém o novo fato com id `dbab98df-45ff-4e50-9595-018ceeebdbe7` e o texto de fato "Our main contact is now Sam Ortiz, head of IT." Seu array `superseded` contém o registro anterior com id `840a6d27-4e05-40ee-9cac-c01c6bf96f6d` e o texto de fato "Our main contact is Dana Lee, head of IT."

Ao verificar os resultados de recall, a consulta atual retorna Sam Ortiz como o fato ativo. Em contraste, executar a consulta de recall com `as_of` definido para uma data em maio retorna Dana Lee como o fato ativo naquele momento. Cada item retornado dentro de `facts` implementa a interface `RecalledFact`, fornecendo `fact`, `source_text`, `said_at`, `why`, `effective_from`, `recorded_at`, `status`, `valid_from` e `valid_to`.

## Usando memória em um agente

Para tornar esse padrão parte do pipeline do seu agente, chame `brain.retain()` após cada chamada de cliente ou transcrição de interação. Passe o texto da conversa, o identificador do cliente em `user_id` e o carimbo de data/hora exato em que a conversa ocorreu em `occurred_at`.

Sempre que o agente prestar assistência a um representante de vendas antes de uma reunião futura, não dependa de uma busca não estruturada em registros de reuniões não indexados. Em vez disso, envie uma pergunta direcionada por meio de `brain.recall()` com `query` definido para o que o representante precisa saber, como "Who is our main contact?".

A API retorna fatos estruturados associados diretamente à sua frase de origem e metadados de linha do tempo. Seu agente pode ler `fact` e `source_text` do array `facts` retornado para montar notas de preparação precisas para o representante. Se um representante precisar entender como uma conta estava estruturada durante um trimestre passado, especificar o parâmetro `as_of` produz o estado que era verdadeiro naquele momento.

Essa abordagem mantém as informações da conta de vendas precisas à medida que os membros da equipe mudam de função, impedindo que seu agente prepare representantes com contatos desatualizados.

## Experimente

Chaves de teste gratuitas disponíveis sem cartão; chaves ativas usam crédito pré-pago.

Comece em https://dev-brain.ai-no-te.io/?ref=blog-sales-call-notes-store-recall
