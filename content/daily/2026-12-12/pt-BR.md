---
title: "Recuperando o Progresso Anterior do Aluno com Chaves de Teste no AINS Brain"
description: "Aprenda como chaves de teste acessam um sandbox com uma pessoa de demonstração pronta e como recuperar fatos datados a partir de uma data passada antes de usar uma chave live."
slug: "recalling-student-progress-test-keys-as-of"
lang: "pt-BR"
date: "2026-12-12"
topic: "ai-tutor-test-key"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-12","differences":[]}
published: {"devto":{"url":"https://dev.to/union_mate/recuperando-o-progresso-anterior-do-aluno-com-chaves-de-teste-no-ains-brain-ea3","at":"2026-12-12"}}
---

## Uma Lição sobre Mudança de Tópicos

Considere um tutor automatizado acompanhando um aluno através de um programa de matemática. No início do ano, em 2026-02-10T16:00:00Z, o aluno observa: "Meu tópico atual de matemática é frações." Meses se passam e, em 2026-10-20T16:00:00Z, o aluno observa: "Meu tópico atual de matemática agora é decimais." Mais tarde, o tutor precisa avaliar uma tarefa de revisão agendada anteriormente para 2026-04-01T00:00:00Z.

Sem uma compreensão clara do tempo, ocorre uma falha comum: o aluno avançou para decimais, mas o seu tutor ainda define exercícios de frações, ou, alternativamente, o tutor presume que o aluno sempre esteve em decimais mesmo durante o semestre da primavera. Ao ser perguntado "Em qual tópico de matemática eu estou?" no contexto do curso de abril, responder com o tópico do presente quebra a continuidade do plano de aula.

## Por que um Agente Erra

Uma configuração típica de agente depende de armazenamento estático ou atualizações básicas que sobrescrevem registros anteriores. Quando um agente registra um novo estado, os detalhes anteriores desaparecem. Ao ser questionado sobre um período anterior, o agente carece de percepção temporal e retorna o que estiver no topo do armazenamento.

Mesmo quando entradas históricas são armazenadas como uma transcrição bruta, a busca nas transcrições frequentemente recupera declarações mais recentes em vez do estado que era válido no momento selecionado. O agente não consegue isolar o que era verdadeiro em 2026-04-01T00:00:00Z do que se tornou verdadeiro em 2026-10-20T16:00:00Z.

## A Ideia da API

O AINS Brain é uma API de memória para agentes de IA: armazena fatos datados sobre cada usuário final de um aplicativo. O serviço está ativo em beta público (região de Tóquio, asia-northeast1).

Para permitir testes antes de comprometer recursos financeiros, chaves de teste gratuitas estão disponíveis sem cartão. Chaves live usam crédito pré-pago. Chaves de teste nunca tocam em dados reais e nunca são cobradas: leem uma pessoa de demonstração pronta e escrevem em sua própria pequena área de rascunho. Toda resposta informa live ou sandbox no cabeçalho AINS-Environment. O sandbox é um substituto: pequeno, por chave, e não a qualidade da memória real.

O serviço oferece o recurso `as_of`, que está em preview. Definir `as_of` em `recall` responde com os fatos verdadeiros naquele momento, como conhecidos agora. Com chaves de teste, `occurred_at` não é aplicado, portanto `as_of` responde apenas pelas datas da pessoa de demonstração. Isso permite que desenvolvedores verifiquem como o agente lida com consultas de linha do tempo antes de apontar para usuários reais.

## Exemplo de Código TypeScript

O pacote `ains-brain` no npm fornece o cliente. O código a seguir demonstra o uso de `recall` com `as_of`:

```ts
import { AinsBrain } from "ains-brain";

// Initialize the client
const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function run() {
  // Recall facts true at a past date
  const recallResponse = await brain.recall({
    user_id: "tutor",
    query: "Which maths topic am I on?",
    as_of: "2026-04-01T00:00:00Z",
  });

  for (const recalledFact of recallResponse.facts) {
    // Print each recalled fact
    console.log(recalledFact.fact);
  }
}

run();
```

## Como Usar em um Agente

Integrar isso no fluxo de trabalho de um agente requer quatro passos diretos:

1. Receber uma pergunta de usuário de entrada ou tarefa de revisão referente a uma data específica, como avaliar o progresso a partir de 2026-04-01T00:00:00Z.
2. Chamar `brain.recall` passando `user_id`, `query` e a data alvo em `as_of`.
3. Ler o array `facts` retornado de `RecallResponse`. Cada entrada `RecalledFact` contém campos como `fact`, `valid_from` e `valid_to` representando o que era verdadeiro no momento solicitado.
4. Fornecer os fatos recuperados na lógica do agente para selecionar os materiais de aprendizagem corretos.

Durante o desenvolvimento, usar uma chave de teste direciona as chamadas para a pessoa de demonstração sem gerar custos ou alterar históricos reais de alunos. Uma vez verificado o comportamento de recall, substituir a chave de teste por uma chave live aplica exatamente a mesma lógica a contas reais de alunos.

## Experimente

Chaves de teste gratuitas estão disponíveis sem cartão. Comece a testar consultas de memória no sandbox em https://dev-brain.ai-no-te.io/?ref=blog-ai-tutor-test-key
