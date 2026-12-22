---
title: "Auditando Concessões de Memória em um Assistente de Agendamento Clínico"
description: "Aprenda como conceder acesso à memória de um assistente de agendamento clínico e listar cada chamada feita por outros usuários sob as concessões de um usuário, da mais recente para a mais antiga."
slug: "clinic-booking-assistant-access-audit"
lang: "pt-BR"
date: "2026-12-22"
topic: "clinic-booking-assistant-access"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"fail","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["facts: field name not in the API spec or SDK: delegate_user"]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-22","differences":[]}
published: {}
---

## Movendo consultas em um assistente clínico

Um paciente entra em contato com um assistente de agendamento clínico em fevereiro com uma programação contínua: consultas de rotina acontecem às terças-feiras às 9am. Seis meses depois, em agosto, o paciente reagenda essa visita recorrente para quintas-feiras às 2pm.

Quando um assistente clínico lida com agendamentos, complicações surgem se outra pessoa interage com a programação do paciente. Por exemplo, um familiar ou coordenador de cuidados pode verificar horários de consultas ou solicitar um ajuste em nome do paciente. Se um assistente falhar em tratar permissões de maneira limpa, corre o risco de expor dados entre usuários ou confundir a linha do tempo de alterações. Se a consulta de rotina do paciente mudou e seu assistente ainda oferece o horário antigo, ou se o agendamento for feito para o paciente incorreto, a confiança é perdida na hora. Pior ainda, sem um histórico rígido de auditoria, o paciente não consegue verificar quem examinou sua programação, quais consultas foram executadas ou quando o acesso delegado ocorreu.

## Delegando acesso e rastreando chamadas

O AINS Brain oferece memória para um assistente armazenando fatos datados para cada usuário final. Ele também resolve a visibilidade entre usuários por meio de concessões explícitas. Com concessões, um usuário final pode conceder a outro usuário final da mesma conta acesso read ou read_write à sua memória inteira, opcionalmente até uma data. Concessões cobrem a memória inteira, não tópicos, e concessões nunca cruzam contas. Ações sensíveis como never_true, delete, export e gerenciar concessões permanecem com o proprietário.

Quando um usuário autorizado executa uma operação em nome do proprietário, a requisição especifica o delegado por meio das opções de requisição usando `asUserId`. Esse valor é mapeado para o cabeçalho subjacente. Se o cabeçalho for enviado vazio, em branco ou mais de uma vez, a chamada é recusada com 400. Uma vez configurado, cada chamada feita sob uma concessão é registrada para o proprietário. O proprietário pode inspecionar essa atividade em GET /v1/users/{user_id}/access, ou chamando `listAccess` no SDK. A chamada recupera o registro de chamadas feitas sob as concessões do usuário, ordenadas da mais recente para a mais antiga. A revogação entra em vigor na hora, interrompendo imediatamente novas chamadas delegadas.

## Implementando concessões e inspeção de acesso

O exemplo em TypeScript a seguir mostra como armazenar fatos de consultas, emitir uma concessão, consultar a programação em nome do paciente e recuperar o registro de auditoria dos acessos.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

// Store the initial appointment fact in February
const initial = await brain.retain({
  user_id: "clinic",
  text: "My regular appointment is on Tuesdays at 9am.",
  occurred_at: "2026-02-05T08:30:00Z",
});

// Store the change eight months later in August
const updated = await brain.retain({
  user_id: "clinic",
  text: "My regular appointment moved to Thursdays at 2pm.",
  occurred_at: "2026-08-12T08:30:00Z",
});

// Create a read grant for another user of the same account
const grant = await brain.createGrant("clinic", {
  to_user_id: "delegate_user",
  scope: "read",
});

// Query the current appointment on behalf of the owner
const recallResult = await brain.recall(
  {
    user_id: "clinic",
    query: "When is my regular appointment?",
  },
  {
    asUserId: "delegate_user",
  }
);

// Retrieve every call made under the owner grants
const accessHistory = await brain.listAccess("clinic", {
  limit: 10,
});

const grantId = grant.grant_id;
const facts = recallResult.facts;
const totalUnits = recallResult.units;
```

## Os registros resultantes

Logo após a concessão ser criada, `brain.createGrant` resolve para um objeto `GrantInfo` contendo o `grant_id` atribuído, `created_at`, `expires_at`, `live`, `revoked_at`, `scope` e `to_user_id`. Quando definida como ativa, `live` é true.

Quando o delegado recupera a consulta usando `asUserId`, `brain.recall` retorna uma `RecallResponse` contendo `facts`, `units` e `user_id`. Em `facts`, cada entrada de `RecalledFact` inclui `id`, `fact`, `valid_from`, `valid_to`, `effective_from`, `recorded_at`, `said_at`, `source_text`, `status` e `why`. Para essa consulta, o fato retornado contém o id `5ac90f6d-6086-48cc-8142-f5d6ec6759ad` com a string de fato informando que a consulta de rotina do usuário mudou para quintas-feiras às 2pm. O fato anterior com o id `9019ebe8-2b9d-4c07-9b17-9fe37776119e` foi substituído.

Por fim, a chamada para `brain.listAccess` retorna os registros de auditoria em `AccessRecord`. Ela lista cada chamada que outros usuários fizeram sob as concessões de um usuário, da mais recente para a mais antiga. Isso confirma exatamente quando o delegado recuperou os dados da consulta.

## Integrando com um assistente

Para integrar concessões de memória de forma limpa no fluxo de trabalho de um assistente de agendamento clínico, considere estas práticas arquiteturais:

1. Emita concessões explícitas. Quando um usuário final autorizar um assistente ou outra pessoa a interagir com sua programação, chame `brain.createGrant` com `read` ou `read_write`. Lembre-se de que concessões cobrem a memória inteira, não tópicos, e permanecem dentro da mesma conta.

2. Sempre identifique delegados. Quando uma ação for realizada em nome do proprietário, forneça `asUserId` nas opções da requisição. Uma concessão ativa com o escopo correto precisa existir, caso contrário a chamada falhará. Certifique-se de que sua aplicação nunca envie um identificador de delegado vazio ou em branco, pois qualquer cabeçalho vazio, em branco ou repetido faz o serviço recusar a requisição com 400.

3. Forneça transparência ao proprietário. Use `brain.listAccess` para mostrar ao paciente quem acessou seus registros. Como as chamadas são listadas da mais recente para a mais antiga, os proprietários podem auditar consultas e modificações recebidas para detectar qualquer atividade inesperada.

4. Encerre o acesso quando as consultas terminarem. Quando um cuidador ou assistente externo concluir sua tarefa, chame `brain.revokeGrant`. A revogação entra em vigor na hora, protegendo a memória do paciente contra quaisquer leituras ou gravações delegadas adicionais.

## Experimente

O AINS Brain está disponível em beta público na região de Tóquio (asia-northeast1). Chaves de teste gratuitas estão disponíveis sem necessidade de cartão, e chaves ativas usam créditos pré-pagos. Explore o portal de desenvolvedores e obtenha sua chave de API em https://dev-brain.ai-no-te.io/?ref=blog-clinic-booking-assistant-access
