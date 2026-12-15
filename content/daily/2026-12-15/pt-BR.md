---
title: "Tratando Erros de Cliente na Memória de NPCs de Jogos"
description: "Capture erros tipados do AINS Brain para manter o agente do seu jogo responsivo quando o saldo acabar ou requisições conflitarem."
slug: "game-npc-memory-errors"
lang: "pt-BR"
date: "2026-12-15"
topic: "game-npc-memory-errors"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"fail","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["code: code block language not checked, so not allowed: \"json\" (use ts)"]}
back_translation: {"checked":true,"required":true,"pass":true,"score":0.98,"on":"2026-12-15","differences":[]}
published: {}
---

## Quando um NPC Perde o Fio da Meada

Imagine um jogo de interpretação de papéis online onde personagens não jogáveis lembram de detalhes sobre cada aventureiro. Em março, um jogador entra no assentamento principal e conversa com um mestre de guilda veterano. Durante a conversa, o jogador explica que a classe do seu personagem é arqueiro. O sistema de diálogos grava essa declaração e, a partir desse momento, o mestre da guilda reconhece o jogador como um arqueiro, oferecendo contratos de caça especializados e arcos.

Oito meses depois, em outubro, o jogador muda de classe e anuncia ao mestre da guilda que mudou para mago. Sob condições normais de operação, o agente do jogo armazena esse novo acontecimento imediatamente. O agente entende que a função anterior é substituída pela nova escolha de classe, então o NPC muda de entregar suprimentos de arquearia para discutir feitiçaria.

Agora considere o que acontece quando algo inesperado ocorre durante essa interação de mudança de classe. Talvez o saldo da conta pré-paga esteja vazio, ou requisições duplicadas cheguem em rápida sucessão vindas de um loop automatizado de novas tentativas. Se o servidor do jogo falhar ao tratar a exceção resultante, o cliente trava ou descarta a atualização silenciosamente. Quando o jogador retorna mais tarde e pergunta qual é a classe do seu personagem, a atualização está ausente. O NPC continua a tratar o mago diante dele como um arqueiro. Tratar atualizações de memória de forma limpa significa antecipar essas falhas diretamente no código do agente do seu jogo.

## A Abordagem da API de Memória

O AINS Brain está disponível em beta público na região de Tóquio (`asia-northeast1`). Chaves ativas consomem crédito pré-pago adicionado através do console, enquanto chaves de teste gratuitas estão disponíveis sem cartão. Quando você constrói agentes de jogo que interagem com jogadores em tempo real, gravações e consultas de memória acontecem diretamente no loop de ações do jogador. Se o saldo de uma conta ficar baixo ou uma falha de infraestrutura causar um conflito, a sessão do jogo em si não deve travar.

O pacote `ains-brain` fornece classes de erro tipadas para condições distintas de execução. Em vez de analisar códigos de status ou inspecionar textos ambíguos de erro, um agente inspeciona exceções tipadas diretamente:

- `BalanceEmptyError`: Disparado quando o saldo está vazio e a recarga automática não está ativada. Nessa situação, o agente do jogo pode registrar um aviso operacional enquanto permite que o loop do jogo prossiga sem quebrar a árvore de diálogos.
- `RateLimitError`: Disparado quando o tráfego do cliente excede os limites permitidos. O agente pode capturar isso, agendar uma espera exponencial assíncrona ou recorrer a um estado em cache anterior.
- `ConflictError` ou `IdempotencyConflictError`: Disparado quando uma requisição de gravação entra em conflito com uma operação existente ou concorrente. Novas tentativas seguras usando uma chave de idempotência garantem que gravações repetidas sejam armazenadas uma única vez e cobradas uma única vez, evitando registros duplicados.

Capturar esses erros permite que o servidor do jogo decida o que o agente faz em seguida: recorrer a uma resposta neutra, prosseguir usando o conhecimento existente ou tentar a gravação novamente de forma segura.

## Tratando Erros Tipados em TypeScript

A implementação a seguir demonstra como capturar erros tipados ao reter uma mudança de classe e resgatar fatos do personagem.

```ts
import { AinsBrain } from "ains-brain";
import { BalanceEmptyError } from "ains-brain";
import { RateLimitError } from "ains-brain";
import { ConflictError } from "ains-brain";
import { IdempotencyConflictError } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function handlePlayerDialogue(playerId: string) {
  let storedFactId: string | null = null;

  try {
    // O jogador mudou de classe em outubro
    const retainResult = await brain.retain(
      {
        user_id: playerId,
        text: "I switched my character's class to mage.",
        occurred_at: "2026-10-05T19:00:00Z"
      },
      {
        idempotencyKey: "dialogue-class-change-1005"
      }
    );

    if ("facts" in retainResult && retainResult.facts.length > 0) {
      storedFactId = retainResult.facts[0].id;
      console.log(storedFactId);
    }
  } catch (error) {
    if (error instanceof BalanceEmptyError) {
      // O saldo está vazio e a recarga automática não está ativada
      console.log("Prepaid balance is empty; skipping write.");
    } else if (error instanceof RateLimitError) {
      // Requisição limitada devido a restrições de taxa
      console.log("Rate limit hit; deferring write.");
    } else if (error instanceof ConflictError || error instanceof IdempotencyConflictError) {
      // A gravação colidiu com uma requisição existente
      console.log("Conflict detected; write already in progress or completed.");
    } else {
      throw error;
    }
  }

  try {
    // Consultar fatos do personagem para orientar o diálogo
    const recallResult = await brain.recall({
      user_id: playerId,
      query: "What class is my character?",
      limit: 1
    });

    for (const fact of recallResult.facts) {
      console.log(fact.fact);
      console.log(fact.status);
    }
  } catch (error) {
    if (error instanceof RateLimitError) {
      console.log("Recall throttled; using generic fallback dialogue.");
    } else {
      throw error;
    }
  }
}

handlePlayerDialogue("player-8812");
```

## O Resultado

Quando `brain.retain` é bem-sucedido, ele retorna um objeto `RetainResult` contendo `user_id`, `facts`, `superseded`, `units` e `already_stored`. No nosso cenário de jogo, `facts` contém o registro recém-armazenado com o texto do fato declarando que o usuário mudou a classe do seu personagem para mago, enquanto `superseded` contém o fato anterior declarando que a classe do personagem do usuário é arqueiro.

```json
{
  "user_id": "player-8812",
  "facts": [
    {
      "id": "8f9f979e-c4da-43cb-b2b3-ff7c2d7f2576",
      "fact": "The user switched their character's class to mage."
    }
  ],
  "superseded": [
    {
      "id": "b86e0fbf-e1ea-4abc-980a-ae96a976e7f4",
      "fact": "The user's character class is ranger."
    }
  ]
}
```

Se o saldo pré-pago estiver esgotado e a recarga automática não estiver ativada, a chamada de retenção falha com `BalanceEmptyError`. Como o agente captura esse erro específico, o diálogo do jogo continua sem lançar uma exceção não tratada. Quando o agente prossegue para chamar `brain.recall`, ele recebe um `RecallResult` contendo `facts`, `units` e `user_id`. Cada entrada dentro de `facts` inclui propriedades como `id`, `fact`, `status`, `said_at`, `valid_from` e `valid_to`. O NPC lê `fact.fact` e `fact.status`, recuperando com fluidez o estado válido mais recente do personagem.

## Experimente

Explore o tratamento de erros tipados de memória com chaves de teste gratuitas em https://dev-brain.ai-no-te.io/?ref=blog-game-npc-memory-errors
