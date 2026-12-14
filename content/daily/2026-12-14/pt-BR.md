---
title: "Excluindo Notas de Chamadas de Vendas e Memória de Usuário no AINS Brain"
description: "Aprenda como excluir todos os fatos, histórico, concessões e registros de acesso para um usuário final no AINS Brain e receber um comprovante de exclusão."
slug: "sales-call-notes-delete-user-memory"
lang: "pt-BR"
date: "2026-12-14"
topic: "sales-call-notes-delete"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-14","differences":[]}
published: {}
---

Em fluxos de trabalho de vendas, manter registros precisos ao longo das chamadas é crítico. Considere um cenário em que um representante de vendas anota detalhes da conta ao longo do tempo. Em fevereiro, uma nota de vendas informa que o contato principal de uma conta é Dana Lee, chefe de TI. Vários meses depois, em setembro, outra nota de vendas registra que o contato principal mudou para Sam Ortiz, chefe de TI.

## O Problema com Notas de Vendas Desatualizadas

Quando um representante de vendas se prepara para uma próxima discussão, um assistente consultando texto não estruturado anterior pode facilmente ficar confuso. O contato principal da conta mudou. Seu assistente ainda prepara o representante para o antigo. Se trechos de texto histórico ficarem lado a lado sem entendimento datado, o assistente pode apresentar Dana Lee em vez de Sam Ortiz.

Ainda mais crítico é lidar com eventos do ciclo de vida dos dados. Uma conta ou usuário final pode solicitar a remoção completa de suas informações, ou todo um registro de lead pode precisar ser expurgado após o fechamento de um negócio ou cancelamento de uma conta. Se partes de logs de conversas persistirem em tabelas diferentes ou arquivos não estruturados, um assistente pode continuar referenciando detalhes que não deveriam mais existir. Construir rotinas personalizadas de expurgo em sistemas díspares frequentemente deixa para trás entradas de histórico órfãs, permissões de acesso perdidas ou registros parciais de usuários.

## A Abordagem da Memory API

O AINS Brain lida com isso armazenando fatos datados para cada usuário final. Os dados de cada conta são separados dos de todas as outras contas, o que é imposto pela API. A memória de cada usuário final é armazenada separadamente da de outros usuários finais.

Quando novas informações chegam, fatos mais antigos podem ser substituídos automaticamente com base em quando os eventos ocorreram. Quando chega o momento de remover um usuário final por completo, o AINS Brain fornece um método limpo: `deleteUser`. Essa chamada única exclui cada fato, histórico, concessão e registro de acesso daquele usuário final, e retorna um comprovante. É gratuito e nunca recusado por saldo zerado.

O AINS Brain está ativo atualmente em beta público na região de Tóquio (asia-northeast1). Chaves de teste gratuitas estão disponíveis sem cartão, enquanto chaves ativas usam crédito pré-pago.

## Implementação em TypeScript

Aqui está como armazenar notas de chamadas, verificar o contato atual, excluir todos os registros para aquele usuário final e verificar o resultado usando o pacote npm `ains-brain`.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageSalesNotes() {
  const userId = "sales-lead-42";

  // Store the initial call note from February
  const firstNote = await brain.retain({
    user_id: userId,
    text: "Our main contact is Dana Lee, head of IT.",
    occurred_at: "2026-02-20T15:00:00Z",
  });
  console.log("First note facts:", firstNote.facts);

  // Store the updated call note from September
  const updateNote = await brain.retain({
    user_id: userId,
    text: "Our main contact is now Sam Ortiz, head of IT.",
    occurred_at: "2026-09-01T15:00:00Z",
  });
  console.log("Update note superseded:", updateNote.superseded);

  // Recall who the main contact is currently
  const currentContact = await brain.recall({
    user_id: userId,
    query: "Who is our main contact?",
  });
  console.log("Current contact:", currentContact.facts);

  // Delete everything for this end user
  const receipt = await brain.deleteUser(userId);
  console.log("Deletion confirmed:", receipt.deleted);

  // Confirm that facts are cleared
  const remainingFacts = await brain.listFacts(userId);
  console.log("Remaining facts count:", remainingFacts.facts.length);
}

manageSalesNotes();
```

## Inspecionando os Resultados

Logo após a segunda nota de chamada ser retida, chamar `brain.recall` com a consulta "Who is our main contact?" retorna um `RecallResponse` em que `facts` contém Sam Ortiz como o contato ativo, substituindo a entrada mais antiga para Dana Lee.

Quando `brain.deleteUser(userId)` é executado, ele expurga todo o estado armazenado vinculado àquele usuário final e retorna um `DeleteResponse` contendo os campos `deleted`, `deleted_at`, `note`, `receipt_id` e `user_id`. Nesta resposta, `deleted` é true e `user_id` corresponde ao identificador passado para a chamada.

Após essa exclusão, chamar `brain.listFacts(userId)` retorna um `FactsResponse` onde o array `facts` está completamente vazio. Cada fato, registro de histórico, concessão e entrada de acesso anteriormente vinculados àquele usuário final foram removidos.

## Como Usar em um Agente

Em um assistente de vendas, integrar este fluxo de trabalho mantém os materiais de preparação precisos enquanto respeita os limites do ciclo de vida do usuário:

1. Durante ou após uma interação de vendas, envie notas de chamadas para `brain.retain` junto com o timestamp de quando a conversa ocorreu. O serviço isola fatos por usuário final e rastreia a ordem da linha do tempo.
2. Ao preparar um representante de vendas para uma próxima reunião, use `brain.recall` para buscar apenas os fatos ativos e válidos sobre o contato. Isso impede que o assistente prepare o representante para um contato desatualizado quando a liderança mudar.
3. Se uma conta for encerrada ou solicitar a limpeza de todos os registros armazenados, invoque `brain.deleteUser`. Guarde o `receipt_id` retornado nos logs de auditoria da sua aplicação como prova de que a exclusão ocorreu.
4. Como `deleteUser` é gratuito e nunca recusado por saldo zerado, operações de higiene de conta podem rodar de forma confiável em qualquer estágio sem impactar seu crédito pré-pago.

Ao centralizar as operações de memória por meio dessas chamadas, seu assistente evita suposições desatualizadas durante chamadas de vendas e fornece um caminho previsível e limpo para a remoção completa de dados quando o ciclo de vida de uma conta termina.

## Experimente

Comece com uma chave de teste gratuita para gerenciar notas de vendas e memória de usuário em https://dev-brain.ai-no-te.io/?ref=blog-sales-call-notes-delete
