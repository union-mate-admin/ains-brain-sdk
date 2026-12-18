---
title: "Resgatando Fatos com as_of em um App Companheiro de IA"
description: "Aprenda como usar o recall do AINS Brain com as_of para verificar o que um companheiro de IA sabia em uma data passada em comparação com o que é verdade agora."
slug: "ai-companion-recall-as-of"
lang: "pt-BR"
date: "2026-12-18"
topic: "ai-companion-as-of"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-18","differences":[]}
published: {}
---

## Uma Mudança nos Hábitos Diários

Considere um companheiro de IA ou aplicativo de diário projetado para acompanhar um usuário final. Em janeiro, o usuário escreve uma entrada mencionando sua rotina: "I write in my journal every morning before work." O companheiro registra esse hábito. Ao agendar check-ins, ele sabe que as manhãs são a janela do diário.

Oito meses depois, em setembro, a vida muda. O usuário registra uma nova entrada: "I now write in my journal in the evening, before bed."

Se a aplicação perguntar sobre hábitos atuais, ela precisa da rotina atual. O usuário transferiu o diário para a noite. Seu aplicativo ainda enviará lembretes todas as manhãs se não rastrear quando a alteração entrou em vigor. Mas e se o usuário fizer uma pergunta retrospectiva sobre uma reflexão antiga escrita em maio? O sistema precisa saber o que era verdade naquela época, junto com o que é verdade agora.

## Por Que um Agente Erra

Uma configuração típica de agente enfrenta dificuldades com alterações ao longo do tempo. Quando um novo hábito surge, sistemas ingênuos mantêm ambos os registros ativos ao mesmo tempo ou sobrescrevem o antigo completamente.

Se ambos os registros permanecerem ativos lado a lado sem datas, o agente fica confuso. Ele enxerga o diário matinal e o diário noturno simultaneamente, enviando lembretes ao usuário no início do dia mesmo após o hábito ter mudado. Por outro lado, se o passado for sobrescrito, o sistema perde a capacidade de reconstruir como o usuário vivia no início do ano. Ao revisar reflexões de maio, ele não consegue dizer quando o diário costumava acontecer.

## Armazenando e Consultando por Data

O AINS Brain é uma API de memória para agentes de IA que armazena fatos datados sobre cada usuário final. O serviço está em beta público na região de Tóquio (asia-northeast1). Ele oferece crédito pré-pago para chaves ativas e chaves de teste gratuitas sem necessidade de cartão.

Dois recursos centrais resolvem essa mudança:
- retain aceita um timestamp occurred_at junto com as palavras simples.
- recall aceita um timestamp as_of para inspecionar a memória da forma como as coisas estavam em uma data passada.

Tanto recall quanto as_of estão em preview. Quando você envia uma requisição de recall, POST /v1/recall retorna os fatos que respondem a uma pergunta em palavras simples, correspondência mais próxima primeiro, cada um com sua frase de origem, quando foi dito e uma frase sobre de onde veio. A chamada não escreve uma resposta para você; ela retorna fatos. Ela não busca entre usuários finais, a menos que um tenha concedido acesso. Ainda não testado de ponta a ponta contra o serviço de memória ativo: este comportamento é testado contra um substituto.

Quando você define as_of, recall responde com os fatos verdadeiros naquele momento, conforme conhecidos agora: o endereço antigo antes de uma mudança, o novo depois. Um fato constatado como nunca verdadeiro nunca aparece. Note que com chaves de teste, occurred_at não é aplicado, portanto as_of responde apenas pelas datas da pessoa de demonstração.

## Implementação em TypeScript

Instale o pacote ains-brain via npm. O código a seguir retém ambas as entradas, faz a pergunta sem um filtro de data para ver o que é verdade agora e depois pergunta com as_of definido para maio.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function run() {
  const user_id = "tutor";

  // Record the morning routine in January
  const first = await brain.retain({
    user_id,
    text: "I write in my journal every morning before work.",
    occurred_at: "2026-01-12T07:30:00Z",
  });

  // Record the evening shift in September
  const second = await brain.retain({
    user_id,
    text: "I now write in my journal in the evening, before bed.",
    occurred_at: "2026-09-08T21:00:00Z",
  });

  // Recall what is true now
  const now = await brain.recall({
    user_id,
    query: "When do I write in my journal?",
  });

  // Recall what was true back in May
  const earlier = await brain.recall({
    user_id,
    query: "When do I write in my journal?",
    as_of: "2026-05-01T00:00:00Z",
  });

  return { first, second, now, earlier };
}

run();
```

## Retorno

A chamada sem as_of retorna um RecallResult contendo fatos onde source_text corresponde a "I now write in my journal in the evening, before bed." com said_at definido para setembro. Em contraste, a chamada com as_of definido para maio retorna fatos onde source_text corresponde a "I write in my journal every morning before work." com said_at definido para janeiro. Cada item dentro de facts contém id, fact, source_text, said_at, recorded_at, valid_from, valid_to, effective_from, status e why, juntamente com units e user_id no RecallResult.

## Como Usar Isso em um Agente

Quando seu companheiro lidar com lembretes diários, execute recall sem um timestamp as_of. Isso garante que seu aplicativo inspecione apenas os hábitos válidos no momento.

Quando seu companheiro guiar o usuário em revisões periódicas, sessões retrospectivas ou perguntas sobre entradas de diário antigas, forneça essa data passada para as_of. O companheiro poderá então referenciar os hábitos como eles existiam naquele dia sem se confundir com alterações posteriores.

## Experimente

Comece com uma chave de teste gratuita em https://dev-brain.ai-no-te.io/?ref=blog-ai-companion-as-of
