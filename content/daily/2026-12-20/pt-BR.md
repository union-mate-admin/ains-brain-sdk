---
title: "Consultando a Memória Passada de NPCs de Jogos com as_of e Chaves de Teste"
description: "Aprenda como usar chaves de teste do AINS Brain e o parâmetro de recuperação as_of para inspecionar o estado passado de personagens para um NPC de jogo."
slug: "game-npc-memory-as-of-test-key"
lang: "pt-BR"
date: "2026-12-20"
topic: "game-npc-memory-test-key"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-20","differences":[]}
published: {}
---

## When NPC Dialogue Desynchronizes

Um jogador cria um personagem em março como ranger. Meses se passam, missões são concluídas e, oito meses depois, em outubro, o jogador muda para mago. Quando o jogador visita a taverna de uma cidade, um NPC taverneiro o cumprimenta. O jogador mudou de classe. Seu NPC ainda fala com um ranger.

Sem um registro explícito de tempo, agentes frequentemente se apegam a qualquer estado registrado primeiro ou misturam declarações passadas conflitantes. Se o NPC precisa entender quem o personagem era durante um capítulo anterior da história, ou simplesmente entender o que mudou, registros estáticos tornam-se insuficientes. O agente precisa recuperar fatos exatamente como eram em um ponto específico no tempo, sem confundir papéis passados com os atuais.

Quando a lógica de diálogo depende puramente de blocos de texto brutos sem limites temporais, erros sutis surgem ao longo de arcos extensos de missões. Um NPC que oferece equipamentos pode recomendar arcos em vez de cajados porque uma declaração antiga persiste sem uma data de término explícita. Alternativamente, se a equipe de desenvolvimento sobrescrever o perfil inteiramente, o NPC esquece por completo que o herói já empunhou habilidades de arquearia na antiga campanha da floresta. Preservar a verdade histórica enquanto apresenta com precisão a situação atual exige um sistema que trate os fatos como registros em evolução ao longo do tempo.

## The Memory API Approach

O AINS Brain opera como um serviço de memória que armazena fatos datados sobre cada usuário final. Ele foi lançado em beta público em 2026-12-07 na região de Tóquio (asia-northeast1). Chaves ativas usam crédito pré-pago, mas chaves de teste gratuitas estão disponíveis sem a necessidade de cartão.

Uma chave de teste nunca toca em dados reais e nunca é cobrada. Em vez disso, ela lê uma pessoa de demonstração predefinida e grava em sua própria pequena área temporária. O recurso `as_of`, atualmente em prévia, permite consultar o que era verdadeiro em uma data passada. Enquanto chaves ativas aplicam horários de ocorrência personalizados, chaves de teste respondem a consultas com `as_of` usando as datas predefinidas da pessoa de demonstração. Isso permite inspecionar como a recuperação histórica funciona antes de gastar créditos ativos.

Cada resposta retorna um cabeçalho AINS-Environment indicando se a resposta vem do armazenamento ativo ou do sandbox. Essa separação garante que a experimentação durante o desenvolvimento não possa sobrescrever nem corromper registros reais de jogadores. O sandbox de teste atua como um substituto para o desenvolvimento inicial, permitindo testar fluxos de diálogo em relação ao histórico pré-configurado de jogadores sem provisionar bancos de dados ou inserir detalhes de pagamento.

## Checking Character Class History

O exemplo em TypeScript a seguir inicializa o SDK usando uma chave de teste e executa duas requisições de recuperação: uma consultando fatos atuais e outra usando `as_of` para inspecionar o estado do personagem em junho de 2026.

```ts
import { AinsBrain } from "ains-brain";

// Initialize the client with an environment test key
const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function checkCharacterMemory() {
  const playerId = "player-1024";

  // Recall what is currently true
  const currentResult = await brain.recall({
    user_id: playerId,
    query: "What class is my character?",
  });

  for (const item of currentResult.facts) {
    console.log(item.id);
    console.log(item.fact);
  }

  // Recall what was true on 2026-06-01T00:00:00Z
  const historicalResult = await brain.recall({
    user_id: playerId,
    query: "What class is my character?",
    as_of: "2026-06-01T00:00:00Z",
  });

  for (const item of historicalResult.facts) {
    console.log(item.id);
    console.log(item.fact);
  }
}

checkCharacterMemory();
```

## What Recall Returns

O método `recall` retorna um objeto contendo `facts`, `units` e `user_id`. Cada item recuperado dentro de `facts` inclui o texto armazenado junto a identificadores como `id` e `fact`.

Na primeira chamada sem `as_of`, a consulta retorna o estado atual onde `units` é 1, `user_id` corresponde ao valor fornecido e `facts` contém um item cujo `id` é `8f9f979e-c4da-43cb-b2b3-ff7c2d7f2576` e cujo campo `fact` afirma: "The user switched their character's class to mage."

Na segunda chamada, onde `as_of` está definido como `2026-06-01T00:00:00Z`, o serviço responde com o que era verdadeiro naquele momento anterior. O array `facts` retornado contém um item cujo `id` é `b86e0fbf-e1ea-4abc-980a-ae96a976e7f4` e cujo texto de `fact` afirma: "The user's character class is ranger."

Ao comparar essas duas respostas, é possível ver que o fato anterior foi substituído quando ocorreu a mudança de classe. O serviço de memória preserva ambos os estados e determina qual deles é relevante com base no ponto especificado no tempo.

## Using Time-Aware Memory in an Agent

Quando um jogador interage com um NPC, o agente executa uma consulta de recuperação para o contexto relevante. Se a interação depende das circunstâncias presentes, omitir `as_of` retorna a classe ativa: mago. O NPC cumprimenta o personagem com diálogos de mago e oferece feitiços.

Ao executar uma sequência de flashback, resolver diálogos retrospectivos ou avaliar uma missão concluída em junho, o manipulador de diálogo fornece `as_of` com a data daquela cena. A chamada de recuperação retorna o fato de que o personagem era um ranger. O NPC pode comentar sobre os feitos passados de arquearia do jogador com precisão, sem confundi-los com seu papel atual de conjurador.

Desenvolvedores também podem usar essa distinção para se proteger contra progressões alucinadas. Se um NPC atua como arquivista ou contador de histórias, ele pode consultar múltiplos pontos no tempo para recontar toda a jornada do viajante: como começou como ranger na primavera e evoluiu para um conjurador até o outono. Como a chave de teste retorna esses fatos de demonstração com segurança a partir de um sandbox, você pode construir e verificar a lógica de diálogo do seu NPC por completo antes de conectar dados reais de jogadores.

## Try it

Obtenha uma chave de teste gratuita sem cartão de crédito para inspecionar fatos de demonstração no sandbox: https://dev-brain.ai-no-te.io/?ref=blog-game-npc-memory-test-key
