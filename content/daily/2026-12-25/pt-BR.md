---
title: "Exportando a Memória de Estudantes em um Tutor de IA com o AINS Brain"
description: "Exporte o histórico completo de estudantes em JSON com o AINS Brain, mesmo quando o seu saldo pré-pago estiver zerado."
slug: "export-ai-tutor-student-memory"
lang: "pt-BR"
date: "2026-12-25"
topic: "ai-tutor-export"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"fail","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["facts: field name not in the API spec or SDK: user_1"]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

## Quando um tutor de IA perde o controle do progresso do estudante

Um estudante entra em um aplicativo de tutoria de IA. Em fevereiro, o estudante conta ao assistente que seu tópico de matemática no momento é frações. O tutor registra essa anotação e começa a fornecer exercícios de frações. Oito meses depois, em outubro, o estudante retorna e anuncia que seu tópico de matemática agora é decimais.

Sem uma forma estruturada de armazenar fatos datados para cada estudante, um agente erra. O estudante avançou para decimais. Seu tutor continua passando exercícios de frações. Ele não se ajusta porque o histórico de chat é truncado ou carece de limites cronológicos claros. Quando responsáveis, professores ou estudantes solicitam um registro completo de todos os marcos de estudo registrados, o aplicativo se esforça para montar um resumo limpo a partir de logs de diálogos fragmentados.

Pior ainda, em muitas configurações automatizadas, utilitários administrativos falham inesperadamente se uma conta fica sem créditos pré-pagos. Se um estudante ou um administrador solicitar um arquivo dos registros salvos enquanto o saldo de faturamento estiver zerado, a plataforma poderá bloqueá-los. Uma aplicação precisa de uma maneira de armazenar fatos limpos por data, manter os estudantes isolados e permitir downloads completos de dados a qualquer momento sem interrupções de cobrança.

## Memória duradoura e exportação de estudantes

O AINS Brain é uma API de memória para agentes de IA que armazena fatos datados sobre cada usuário final de um aplicativo. O serviço está no ar em beta público na região de Tóquio (asia-northeast1). Ele impõe isolamento no nível da API: os dados de cada conta são separados dos dados de qualquer outra conta. A memória de cada usuário final é armazenada separadamente da de outros usuários finais. Entre os usuários finais de uma mesma conta, a API confia no user_id enviado pelo seu servidor: qualquer chave da conta pode agir em nome de qualquer um dos seus usuários finais.

Para gerenciar registros ao longo do tempo, a API fornece operações dedicadas para ingestão, recuperação e extração de dados. O recurso de exportação permite buscar um arquivo histórico inteiro em uma única chamada. Especificamente, GET /v1/users/{user_id}/export retorna tudo o que está armazenado para aquele usuário final em JSON. Ela nunca é recusada por saldo zerado. Mesmo quando uma conta esgotou seus créditos pré-pagos e não pode reter novas memórias, sua aplicação ainda pode recuperar tudo o que foi guardado para qualquer estudante.

## Exportando dados de estudantes com o SDK TypeScript

Você pode interagir com a API usando o pacote oficial `ains-brain` no npm. Chaves de teste gratuitas estão disponíveis sem cartão; chaves de produção usam crédito pré-pago.

O exemplo em TypeScript a seguir inicializa o cliente, registra o status inicial do estudante em fevereiro, registra a transição de tópico em outubro e, em seguida, chama `exportUser` para recuperar tudo o que foi salvo para o estudante:

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function main() {
  const userId = "user_1";

  // Retém o tópico estudado em fevereiro
  const firstRetain = await brain.retain({
    occurred_at: "2026-02-10T16:00:00Z",
    text: "My current maths topic is fractions.",
    user_id: userId,
  });

  // Retém o tópico estudado em outubro
  const secondRetain = await brain.retain({
    occurred_at: "2026-10-20T16:00:00Z",
    text: "My current maths topic is now decimals.",
    user_id: userId,
  });

  // Exporta tudo armazenado para este usuário final
  const exportedData = await brain.exportUser(userId);

  console.log(firstRetain.user_id);
  console.log(secondRetain.units);
  console.log(secondRetain.superseded);
  console.log(exportedData);
}

main();
```

## O resultado

Logo após executar essa rotina, a aplicação recebe confirmação estruturada de cada chamada.

Ao chamar `retain`, a API retorna uma resposta contendo os campos `already_stored`, `facts`, `superseded`, `units` e `user_id`. Cada entrada dentro de `facts` inclui `fact`, `id`, `recorded_at`, `valid_from` e `valid_to`. Quando a declaração de outubro chega, o array `superseded` retornado contém o identificador do fato de fração anterior, confirmando que o estudante progrediu.

Chamar `exportUser` gera imediatamente a carga JSON completa contendo tudo o que está armazenado para aquele usuário final. Os dados exportados contêm todos os fatos históricos registrados ao longo da linha do tempo. Como a chamada de exportação nunca é recusada por saldo zerado, sua aplicação pode sempre inspecionar e recuperar dados armazenados dos estudantes, mesmo durante interrupções de faturamento ou revisões administrativas.

## Usando a exportação em um agente

Em um tutor de IA em produção, você pode integrar esse fluxo de trabalho de exportação em várias responsabilidades de backend padrão:

Primeiro, torne a ingestão de tópicos parte do fluxo conversacional normal. Quando um estudante explicar o que está estudando, repasse a declaração para `brain.retain` junto com a data exata em que ocorreu. O serviço mantém a cronologia e identifica o conhecimento substituído.

Segundo, forneça suporte a relatórios administrativos e downloads dos estudantes. Quando um educador desejar uma auditoria curricular completa ou um estudante fizer o download do seu portfólio de aprendizagem, acione `brain.exportUser`. Como a chamada retorna tudo o que está armazenado para aquele usuário final em JSON, seu servidor não precisa varrer transcrições de conversas ou juntar logs de sessões parciais.

Terceiro, garanta segurança operacional contínua. Como o endpoint de exportação nunca é recusado por saldo zerado, solicitações de dados de usuários e backups de segurança nunca falharão devido a créditos pré-pagos esgotados. Você pode extrair com confiabilidade o estado do usuário final sempre que necessário.

## Experimente

Para começar a incorporar memória persistente de estudantes em sua aplicação, explore a documentação e crie uma chave em https://dev-brain.ai-no-te.io/?ref=blog-ai-tutor-export
