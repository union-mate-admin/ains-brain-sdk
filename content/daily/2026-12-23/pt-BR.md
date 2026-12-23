---
title: "Delegando Acesso de Suporte ao Cliente com Grants no AINS Brain"
description: "Aprenda a usar grants do AINS Brain para permitir que um usuário consulte o endereço de entrega de outro usuário e revogue o acesso imediatamente."
slug: "support-agent-grants"
lang: "pt-BR"
date: "2026-12-23"
topic: "support-agent-grants"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

## Um Dilema de Entrega Entre Contas

Um agente de suporte ao cliente enfrenta um problema comum: um usuário final quer que um parceiro ou membro da família verifique entregas em seu nome. Em fevereiro, um cliente informa ao suporte: "Please ship my orders to 12 Elm Street, Leeds." Sete meses depois, em setembro, o cliente altera sua localização: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on."

Agora suponha que o parceiro do cliente entre em contato com o agente de suporte para verificar para onde os envios pendentes estão indo. O cliente se mudou, mas seu agente de suporte ainda envia para o endereço antigo caso dependa de cópias desatualizadas, ou falha em encontrar qualquer endereço ao verificar a conta do parceiro diretamente. Sem uma delegação estruturada entre registros, o agente de suporte bloqueia solicitações legítimas ou depende de duplicação manual de dados entre múltiplos perfis de clientes.

## Por Que os Agentes Erram no Compartilhamento

Lidar com delegação multiusuário dentro da lógica customizada da aplicação frequentemente introduz brechas de segurança e estados de dados desatualizados. Desenvolvedores por vezes copiam detalhes de entrega entre registros de usuários ou compartilham identificadores puros entre sessões. Quando o cliente principal altera seu endereço ou decide revogar a permissão, os dados copiados permanecem inalterados no perfil do parceiro. Como resultado, o agente de suporte continua enviando pacotes para o endereço anterior.

Outra falha ocorre quando os agentes misturam contextos de usuários. O cliente principal nunca teve a intenção de compartilhar controle administrativo ou direitos de exportação, mas permissões ad-hoc frequentemente concedem ampla visibilidade em todo o sistema. Se o cliente revoga a permissão, tokens em cache ou registros replicados fazem com que o agente continue recuperando detalhes sensíveis de endereço após o encerramento da permissão.

Além disso, a lógica customizada de compartilhamento frequentemente não realiza auditoria de acesso. Quando um agente de suporte lê um endereço para um usuário secundário, o proprietário da conta não tem um registro claro de quem acessou seus detalhes, quando a consulta ocorreu ou se a autorização ainda estava ativa. Construir verificações customizadas de autorização para cada ação do agente aumenta o trabalho de desenvolvimento e introduz pontos de falha onde verificações de acesso podem ser ignoradas por completo.

## A Abordagem da Memory API

O AINS Brain fornece memória para agentes de IA, armazenando fatos com datas para cada usuário final. Com o recurso de compartilhamento, um usuário final pode conceder a outro usuário final da mesma conta acesso read ou read_write para toda a sua memória, opcionalmente até uma data.

Grants nunca cruzam contas. Operações sensíveis como never_true, delete, export e gerenciar grants permanecem estritamente com o proprietário. Além disso, grants cobrem toda a memória, não tópicos. O cabeçalho AINS-As-User identifica um usuário final: enviado vazio, em branco ou mais de uma vez, a chamada é recusada com 400. A revogação entra em vigor imediatamente. Quando um usuário autorizado executa uma ação em nome do proprietário, seu código fornece a identidade do usuário assistente por meio das opções da requisição, e cada chamada realizada sob um grant é registrada para o proprietário.

## Implementação em TypeScript

O código a seguir demonstra como um proprietário armazena fatos de endereço, concede acesso read para um usuário secundário, consulta o endereço sob esse grant e, finalmente, revoga o grant.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function manageSupportSharing() {
  const ownerId = "user-owner-123";
  const assistantUserId = "user-assistant-456";

  // Store the initial address
  const initialRetain = await brain.retain({
    user_id: ownerId,
    text: "Please ship my orders to 12 Elm Street, Leeds.",
    occurred_at: "2026-02-03T10:00:00Z",
  });

  // Store the updated address
  const updatedRetain = await brain.retain({
    user_id: ownerId,
    text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on.",
    occurred_at: "2026-09-14T10:00:00Z",
  });

  // Owner grants read access to another user
  const grant = await brain.createGrant(ownerId, {
    to_user_id: assistantUserId,
    scope: "read",
  });

  // The assistant recalls the current shipping address under the grant
  const recallResult = await brain.recall(
    {
      user_id: ownerId,
      query: "Where should my orders ship?",
    },
    {
      asUserId: assistantUserId,
    }
  );

  // Revoke the grant immediately
  const revoked = await brain.revokeGrant(ownerId, grant.grant_id);

  return {
    initialRetain,
    updatedRetain,
    grant,
    recallResult,
    revoked,
  };
}
```

## O Retorno

Ao executar `createGrant`, a chamada retorna um objeto `Grant` contendo o `grant_id` atribuído, o `to_user_id` destinatário, o `scope` concedido definido como `"read"` e `live` definido como `true`. Isso estabelece a autorização sem duplicar nenhuma entrada da memória subjacente.

Quando `brain.recall` roda com `asUserId` apontando para o usuário autorizado, ele acessa os fatos atuais do proprietário e retorna um `RecallResult` contendo a localização de Bristol atualizada. O resultado inclui `user_id` definido como `user-owner-123`, `units` indicando o custo cobrado da consulta e uma lista `facts` trazendo o único fato ativo: "The user moved and requested orders be shipped to 4 Harbour Road, Bristol from now on." O endereço anterior de Leeds é substituído automaticamente.

Chamar `brain.revokeGrant` retorna imediatamente um objeto `Grant` onde `live` é `false` e `revoked_at` contém o registro de data e hora do cancelamento. Uma vez revogado, quaisquer tentativas posteriores de recall com esse `asUserId` falham imediatamente, garantindo que o acesso seja interrompido de forma limpa, sem permissões residuais.

## Usando Grants em um Agente de Suporte

Quando um agente de suporte ao cliente recebe uma solicitação de um usuário perguntando sobre a entrega de outra pessoa, o agente verifica se existe um grant ativo. Ao passar `asUserId` nas opções da requisição, o agente opera totalmente dentro dos limites definidos pelo proprietário da conta.

Como grants cobrem toda a memória em vez de tópicos individuais, o usuário autorizado pode recuperar o contexto com datas relevante sem que o agente precise duplicar registros entre perfis. O proprietário da conta mantém supervisão total: toda operação realizada usando `asUserId` é registrada no log de acesso do proprietário, visível via `brain.listAccess`.

Se um cliente contatar o suporte para revogar o compartilhamento, invocar `revokeGrant` encerra esse acesso instantaneamente em toda a sua plataforma de suporte ao cliente. Essa estrutura evita armadilhas comuns de suporte onde um usuário revogado continua visualizando endereços privados ou onde detalhes de destino desatualizados persistem em contas secundárias.

## Experimente

O AINS Brain está disponível em beta público na região de Tóquio (asia-northeast1). Chaves de teste gratuitas estão disponíveis sem cartão, e chaves de produção usam crédito pré-pago. Explore a documentação para desenvolvedores e teste grants hoje mesmo: https://dev-brain.ai-no-te.io/?ref=blog-support-agent-grants
