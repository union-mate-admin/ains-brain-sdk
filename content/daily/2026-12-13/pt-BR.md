---
title: "Auditoria de Acesso a Memória Compartilhada em Apps de Companhia com IA"
description: "Aprenda como conceder acesso entre usuários finais e auditar cada chamada feita sob essas concessões no AINS Brain."
slug: "auditing-shared-memory-access-companion-apps"
lang: "pt-BR"
date: "2026-12-13"
topic: "ai-companion-access"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-13","differences":[]}
published: {}
---

## Compartilhando Memória em um App de Companhia com IA

Considere um usuário final registrando rotinas diárias dentro de um app de companhia com IA ou diário pessoal. Em 2026-01-12T07:30:00Z, o usuário registra um cronograma simples:

> "I write in my journal every morning before work."

Vários meses se passam. Em 2026-09-08T21:00:00Z, seu estilo de vida muda, e ele atualiza seu registro:

> "I now write in my journal in the evening, before bed."

Em muitas experiências de companhia ou reflexão, pessoas colaboram. Um usuário pode se conectar com um parceiro, orientador ou colega de responsabilidade mútua para compartilhar hábitos diários, rotinas ou checagens de humor. Quando usuários compartilham metas, um parceiro de responsabilidade pode precisar de visibilidade sobre essas reflexões. Um usuário concede a outro usuário acesso para ler seus registros armazenados. No entanto, compartilhar reflexões pessoais traz uma necessidade fundamental de confiança e transparência: o proprietário precisa ver exatamente quem acessou sua memória, quais ações ocorreram e quando isso aconteceu.

## Por que Agentes Erram no Compartilhamento

Muitos sistemas passam transcrições brutas ou linhas de banco de dados compartilhadas entre múltiplos usuários sem verificações de limites ou trilhas de auditoria. Quando um agente acessa fatos em nome de um parceiro, ele frequentemente mistura registros separados. Uma vez compartilhados, o proprietário original não tem registro de quais chamadas foram feitas sob essa permissão, se uma ação aconteceu ontem ou meses atrás, ou se o companheiro recuperou memórias que já haviam expirado.

Uma falha comum em ferramentas de companhia é a confusão temporal: o usuário mudou o hábito de escrever no diário para a noite. Seu app ainda envia lembretes todas as manhãs. Se um agente consulta um ponto anterior no tempo sem considerar as alterações, ou se um parceiro de responsabilidade consulta o cronograma sem filtros temporais adequados, o agente retorna hábitos desatualizados.

Sem um registro explícito de auditoria, o usuário não pode verificar se seu parceiro consultou seu hábito noturno de escrever no diário, ou se uma entrada matutina mais antiga foi recuperada em vez disso. Além disso, permissões podem permanecer indefinidamente se não houver um mecanismo direto para revisar escopos concedidos e ver a atividade em tempo real. Quando a delegação é tratada de forma implícita, os usuários perdem o controle sobre quem lê seus diários privados.

## A Ideia da API: Concessões e Registros de Acesso

O AINS Brain opera em beta público na região de Tóquio (asia-northeast1). Ele fornece memória para aplicações armazenando fatos datados para cada usuário final. Para suportar colaboração enquanto protege a privacidade, o AINS Brain inclui compartilhamento entre usuários finais por meio de concessões.

Um usuário final pode conceder a outro usuário final da mesma conta acesso read ou read_write à sua memória inteira, opcionalmente até uma data. As concessões cobrem a memória inteira, não tópicos, e as concessões nunca cruzam contas. A revogação entra em vigor imediatamente. Ações administrativas sensíveis como never_true, delete, export e gerenciar concessões permanecem com o proprietário.

Quando um colaborador interage com os fatos do proprietário, a chamada define a opção por chamada `asUserId`. O cabeçalho AINS-As-User indica um usuário final: enviado vazio, em branco ou mais de uma vez, a chamada é recusada com 400. A chamada tem sucesso apenas se houver uma concessão ativa e válida entre esses usuários dentro da mesma conta.

Crucialmente, cada chamada feita sob uma concessão é registrada para o proprietário. Ao chamar `listAccess`, o proprietário pode listar cada chamada que outros usuários fizeram sob as concessões de um usuário, as mais recentes primeiro. Isso fornece visibilidade completa sobre cada operação de recall ou retain executada em seus registros.

## Exemplo de Código TypeScript

Instale o SDK usando o pacote `ains-brain`. O exemplo a seguir demonstra a criação de uma concessão, a recuperação de fatos em nome do proprietário usando `asUserId`, e a listagem dos registros de acesso resultantes.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageSharing(ownerUserId: string, collaboratorUserId: string) {
  // Store the initial morning habit
  await brain.retain({
    user_id: ownerUserId,
    text: "I write in my journal every morning before work.",
    occurred_at: "2026-01-12T07:30:00Z",
  });

  // Record the evening habit shift
  await brain.retain({
    user_id: ownerUserId,
    text: "I now write in my journal in the evening, before bed.",
    occurred_at: "2026-09-08T21:00:00Z",
  });

  // Grant read access to the collaborator
  await brain.createGrant(ownerUserId, {
    to_user_id: collaboratorUserId,
    scope: "read",
  });

  // Collaborator reads the owner memory under the grant
  await brain.recall(
    {
      user_id: ownerUserId,
      query: "When do I write in my journal?",
    },
    {
      asUserId: collaboratorUserId,
    }
  );

  // List every call other users made under the user grants, newest first
  const accessLog = await brain.listAccess(ownerUserId, {
    limit: 10,
  });
}
```

## Como Usar em um Agente

Na sua arquitetura de companhia ou diário pessoal, integre este fluxo onde quer que a interação do usuário cruze limites:

1. **Estabeleça a Delegação**: Quando um usuário optar por compartilhar seu diário com um parceiro de responsabilidade ou amigo, execute `createGrant` no identificador do proprietário. Escolha `read` ou `read_write` de acordo com as permissões necessárias.
2. **Passe a Identidade Explicitamente**: Ao executar consultas ou atualizações em nome do companheiro, forneça `asUserId` contendo o identificador do delegado nas opções da requisição. O gateway verifica se existe uma concessão ativa e garante que a chamada não cruze contas.
3. **Evite Erros de Cabeçalho**: Garanta que a string do identificador do delegado não esteja vazia ou contenha apenas espaços em branco. Enviar um cabeçalho vazio ou em branco, ou passar múltiplos valores, resulta em um erro 400.
4. **Audite a Atividade Regularmente**: Dentro das configurações ou painel de privacidade do seu app de diário, chame `listAccess` para o proprietário. Isso lista cada chamada que outros usuários fizeram sob as concessões desse usuário, as mais recentes primeiro, facilitando mostrar quem consultou o diário dele e quando.
5. **Revogue Concessões Imediatamente**: Se um usuário desconectar um parceiro de responsabilidade, chame `revokeGrant`. A revogação entra em vigor imediatamente, bloqueando quaisquer chamadas adicionais feitas usando `asUserId`.

## Experimente

O AINS Brain está disponível em beta público na região de Tóquio (asia-northeast1). Chaves de teste gratuitas disponíveis sem cartão; chaves ativas usam crédito pré-pago. Explore concessões e registros de auditoria em https://dev-brain.ai-no-te.io/?ref=blog-ai-companion-access
