---
title: "Corrigindo a Memória de NPCs de Jogos com o Histórico de Fatos"
description: "Aprenda a marcar fatos desatualizados de personagens de jogos como uma correção de atualização preservando todo o histórico de fatos usando a API AINS Brain."
slug: "game-npc-memory-update"
lang: "pt-BR"
date: "2026-12-29"
topic: "game-npc-memory-update"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

Em uma aventura de RPG em mundo aberto, um companheiro dentro do jogo deve reconhecer como o personagem do jogador evolui ao longo do tempo. Imagine um aventureiro que inicia sua jornada como patrulheiro em março. Ele explora a fronteira, rastreia feras selvagens e constrói toda a sua reputação em torno da pontaria. Sete meses se passam e, em outubro, o jogador troca a classe de seu personagem para mago. Quando o jogador visita a taverna local para conversar com um aliado que concede missões, ocorre uma desconexão incômoda: o companheiro ainda o cumprimenta como patrulheiro, oferecendo cordas de arco e dicas de rastreamento selvagem em vez de reconhecer seus trajes arcanos.

## Why agents get class progression wrong

Agentes conversacionais costumam ter dificuldades quando o estado se altera ao longo do tempo. Quando um agente recebe uma coleção de anotações de diálogo de várias sessões de jogo, ele pode tratar declarações passadas como verdades presentes. O jogador de fato declarou antes que era um patrulheiro, e também declarou mais tarde que mudou para mago. Se o agente não compreender que o fato anterior era verdadeiro naquela época, mas não é mais verdadeiro agora, ele vai misturar a linha do tempo. Sem um gerenciamento explícito de estado, seu NPC ainda conversa com um patrulheiro.

Simplesmente apagar fatos anteriores por completo também não é a solução. Se você excluir o registro anterior diretamente, o agente perde o rastro da jornada pessoal do jogador. Um NPC rico em detalhes deve saber que você costumava ser um patrulheiro, ao mesmo tempo em que reconhece que hoje você lança feitiços. Para construir uma genuína [Game NPC memory](https://dev-brain.ai-no-te.io/docs/use-cases/game-npc-memory), você precisa de armazenamento de memória que compreenda como os fatos evoluem, mantendo o controle do que era verdade, do que mudou e do motivo.

## The API idea: update corrections and fact history

O AINS Brain é uma API de memória para agentes de IA que armazena fatos datados sobre cada usuário final de uma aplicação. Operando atualmente em beta público a partir da região de Tóquio (asia-northeast1), ele fornece endpoints dedicados para lidar com transições de estado de forma limpa, sem corromper o registro histórico.

Em vez de tratar cada modificação como uma sobrescrita de texto simples, o AINS Brain oferece um recurso de correções, que está em preview. Quando um fato existente chega ao fim de sua validade, você pode enviar uma correção com `kind: "update"`. Uma correção de atualização indica que um fato era verdadeiro e não é mais, preservando-o dentro do histórico do fato. Ela não edita o texto de um fato; armazene o novo valor com retain. Em contraste, o tipo `never_true` é reservado para fatos que nunca estiveram certos em primeiro lugar, ocultando-os de todas as visualizações, incluindo as passadas. A opção `never_true` serve para a própria correção do usuário final, e apenas o proprietário da memória pode enviá-la.

Para inspecionar o que aconteceu com uma informação ao longo do tempo, você pode acionar o recurso de histórico por fato, que também está em preview. Esse endpoint lista todas as alterações de um fato, da mais antiga para a mais recente: recorded, superseded (com o fato que o substituiu), update, never_true, closed, com notas. Ele não exibe o histórico de outros usuários finais. Devemos observar que uma em 40 correções em quatro execuções de teste em ambiente real foi perdida enquanto lançávamos uma nova versão.

## Updating character state in TypeScript

O código TypeScript a seguir demonstra como reter um fato inicial, recuperar o estado ativo, aplicar uma correção de atualização quando a classe muda, reter a nova classe e inspecionar a trilha de auditoria completa usando history.

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function manageCharacterMemory() {
  const userId = "player-character-404";

  // Store the initial class selection in March
  const initialRetain = await brain.retain({
    user_id: userId,
    text: "My character's class is ranger.",
    occurred_at: "2026-03-02T19:00:00Z",
  });

  let rangerFactId = "";
  if (isPending(initialRetain)) {
    const done = await brain.waitForRequest(initialRetain);
    console.log("Pending retain finished:", done.status);
  } else {
    console.log("Stored units:", initialRetain.units);
    rangerFactId = initialRetain.facts[0]?.id ?? "";
  }

  // Recall current knowledge before the change
  const beforeRecall = await brain.recall({
    user_id: userId,
    query: "What class is my character?",
  });
  console.log("Recalled fact before update:", beforeRecall.facts[0]?.fact);

  // Mark the ranger fact as no longer true in October
  if (rangerFactId) {
    const correctionResult = await brain.correct({
      user_id: userId,
      fact_id: rangerFactId,
      kind: "update",
      note: "Player transitioned to magic disciplines.",
    });

    if (isPending(correctionResult)) {
      const resolved = await brain.waitForRequest(correctionResult);
      console.log("Pending correction completed:", resolved.status);
    } else {
      console.log("Correction recorded at:", correctionResult.at);
      console.log("Correction kind:", correctionResult.kind);
    }
  }

  // Retain the newly chosen class
  const updatedRetain = await brain.retain({
    user_id: userId,
    text: "I switched my character's class to mage.",
    occurred_at: "2026-10-05T19:00:00Z",
  });

  if (!isPending(updatedRetain)) {
    console.log("Stored updated facts:", updatedRetain.facts.length);
    console.log("Superseded facts:", updatedRetain.superseded.length);
  }

  // Inspect the timeline of the original fact
  if (rangerFactId) {
    const factHistory = await brain.history(userId, rangerFactId);
    console.log("Fact text:", factHistory.fact);
    console.log("History change entries:", factHistory.changes.length);
  }
}

manageCharacterMemory();
```

A chamada `correct` retorna campos contendo `at`, `fact`, `fact_id`, `kind`, `note` e `user_id`, confirmando que a atualização foi registrada, enquanto `history` retorna `changes`, `fact` e `user_id`, dando à sua aplicação acesso a cada alteração registrada para aquele fato.

## How to use this in your NPC agent

Quando o seu NPC entra em uma conversa, chame `recall` com o contexto de diálogo atual. Como o fato anterior sobre o patrulheiro foi atualizado em vez de retido silenciosamente como verdade ativa, o `recall` prioriza a identidade atual de mago.

Sempre que o seu agente quiser relembrar aventuras antigas, ele pode inspecionar o histórico do fato. O NPC pode reconhecer conquistas passadas sem confundi-las com habilidades atuais. Por exemplo, o sistema de diálogo pode verificar se ocorreu uma atualização, ver o papel anterior e incorporar essa progressão naturalmente na conversa. Isso permite que você construa personagens que pareçam profundamente enraizados na história do seu mundo, sem confundir marcos anteriores do jogador com a realidade atual.

Lidar tanto com a verdade atual quanto com eventos passados dá continuidade ao seu companheiro de jogo. Um jogador que passa horas explorando um caminho específico vai valorizar quando um NPC respeitar essa jornada em vez de esquecê-la ou ficar preso no passado.

## Try it

Chaves de teste gratuitas estão disponíveis sem necessidade de cartão de crédito, enquanto chaves ativas usam crédito pré-pago. Explore o serviço em beta público e comece a construir memória em seu jogo visitando https://dev-brain.ai-no-te.io/?ref=blog-game-npc-memory-update
