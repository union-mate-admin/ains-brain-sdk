---
title: "Memória de Suporte ao Cliente: Reter e Recuperar Fatos Datados"
description: "Armazene o que usuários finais dizem com timestamps e recupere fatos de resposta usando o AINS Brain SDK em TypeScript."
slug: "customer-support-store-and-recall-facts"
lang: "pt-BR"
date: "2026-12-11"
topic: "support-agent-store-recall"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-11","differences":[]}
published: {}
---

## Um problema de endereço de entrega

Um cliente entra em contato com o chat de suporte em fevereiro com uma instrução simples: "Please ship my orders to 12 Elm Street, Leeds." O sistema de suporte registra a mensagem. Tudo segue sem incidentes por vários meses, e os pacotes chegam onde foi solicitado. Mais tarde no ano, em setembro, o cliente retorna ao chat de suporte para fornecer uma atualização: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on." Um pedido é feito logo após essa atualização.

Ainda assim, o sistema envia o pacote para 12 Elm Street, Leeds.

O cliente entra em contato com o suporte novamente, frustrado porque a remessa foi para o endereço antigo depois que instruções explícitas foram passadas. Esse cenário representa uma falha comum no atendimento ao cliente automatizado.

## Por que um agente erra

O cliente se mudou. Seu agente de suporte ainda envia para o endereço antigo. Quando transcrições de conversas se acumulam ao longo de meses ou anos, um sistema automatizado encontra declarações múltiplas e conflitantes em seus registros. Ambos os endereços existem dentro de logs de chat passados.

Sem rastrear quando cada declaração ocorreu e como novas declarações modificam as anteriores, um agente trata ambas as sentenças como fatos ativos. Ele pode achar o registro anterior primeiro simplesmente porque foi registrado mais cedo, ou pode tratar ambas as declarações com peso igual. Ele não consegue distinguir sozinho qual declaração reflete o estado atual do cliente. Ele falha em reconhecer que a declaração de setembro substitui a declaração de fevereiro.

## A ideia da API

O AINS Brain é uma API de memória para agentes de IA. O serviço está em beta público (Tokyo region, asia-northeast1). Ele armazena fatos datados sobre cada usuário final de uma aplicação.

Duas operações centrais abordam essa situação: retain e recall. Ambos os recursos estão em preview.

A operação retain (`POST /v1/memories`) armazena texto para um usuário final como fatos, cada um com a sentença de onde se originou e quando foi dito. Um fato mais novo sobre o mesmo assunto substitui o mais antigo, e o mais antigo permanece no histórico. Não armazena arquivos, imagens ou áudio. Não decide sozinho que um fato armazenado nunca foi verdadeiro.

A operação recall (`POST /v1/recall`) retorna os fatos que respondem a uma pergunta em palavras simples, correspondência mais próxima primeiro, cada um com sua sentença de origem, quando foi dito e uma sentença sobre de onde se originou. Não redige uma resposta para você; retorna fatos. Não pesquisa entre usuários finais a menos que um tenha concedido acesso.

Ao manter fatos datados e vinculá-los às suas sentenças de origem originais, a API mantém um panorama preciso do que é atualmente verdadeiro enquanto preserva fatos anteriores no histórico.

## Exemplo de código em TypeScript

O pacote npm `ains-brain` se conecta diretamente ao serviço. Veja como você pode inicializar o cliente, reter ambas as declarações do usuário e recuperar os fatos que respondem para onde os pedidos devem ser enviados:

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

// Store the initial delivery address from February
await brain.retain({
  user_id: "user-123",
  text: "Please ship my orders to 12 Elm Street, Leeds.",
  occurred_at: "2026-02-03T10:00:00Z"
});

// Store the updated delivery address from September
await brain.retain({
  user_id: "user-123",
  text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on.",
  occurred_at: "2026-09-14T10:00:00Z"
});

// Recall the active facts answering where orders should ship
const response = await brain.recall({
  user_id: "user-123",
  query: "Where should my orders ship?"
});

for (const item of response.facts) {
  // Print the recalled fact text and the sentence it originated from
  console.log(item.fact);
  console.log(item.source_text);
}
```

## Como usar isso em um agente

Integrar isso em um fluxo de trabalho de agente envolve dois passos: armazenar mensagens recebidas durante interações de chat e recuperar fatos antes de executar tarefas.

Quando uma interação no chat de suporte acontece, passe o texto do usuário final diretamente para `brain.retain` junto com o timestamp `occurred_at`. Em nosso exemplo, a primeira chamada armazena o fato: "The user wants their orders shipped to 12 Elm Street, Leeds." Quando o cliente envia a alteração em setembro, você chama `brain.retain` novamente com `text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on."` e `occurred_at: "2026-09-14T10:00:00Z"`. O método retain armazena o novo fato: "The user moved and requested orders be shipped to 4 Harbour Road, Bristol from now on." Sob o array retornado `superseded`, ele lista o fato mais antigo, confirmando que o endereço de fevereiro foi substituído.

Quando uma ação requer detalhes do cliente, como despachar um pedido ou responder a uma pergunta de cliente, chame `brain.recall` com uma pergunta como "Where should my orders ship?". A API inspeciona os fatos armazenados para aquele usuário. Em vez de retornar dados desatualizados, `brain.recall` traz o fato ativo apontando para 4 Harbour Road, Bristol. Cada item retornado em `response.facts` fornece propriedades estruturadas incluindo `fact`, `source_text`, `said_at`, `effective_from` e `why`. A propriedade `why` fornece uma sentença explicando de onde o fato se originou, permitindo que o agente audite por que um determinado endereço foi escolhido.

Se sua aplicação precisar saber o que era válido em um momento específico no passado, `brain.recall` também aceita um timestamp `as_of`. Por exemplo, chamar `brain.recall` com `as_of: "2026-05-01T00:00:00Z"` traz o fato anterior: "The user wants their orders shipped to 12 Elm Street, Leeds." Essa capacidade garante que seus registros de suporte continuem rastreáveis ao longo do tempo sem arriscar erros de envio em operações atuais.

## Experimente

AINS Brain está ativo em beta público (Tokyo region, asia-northeast1). Chaves de teste gratuitas disponíveis sem cartão; chaves ativas usam crédito pré-pago. Saiba mais e comece em https://dev-brain.ai-no-te.io/?ref=blog-support-agent-store-recall
