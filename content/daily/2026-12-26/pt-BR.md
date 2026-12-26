---
title: "Tratando Novas Tentativas com Seguranca em um Aplicativo Companheiro de IA"
description: "Aprenda como usar uma chave de idempotencia com o AINS Brain para tentar novamente gravacoes de memoria com seguranca, sem cobrancas duplicadas ou dados armazenados em duplicidade."
slug: "handling-retries-safely-companion-app"
lang: "pt-BR"
date: "2026-12-26"
topic: "ai-companion-retries"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"fail","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["code: retain() takes an object (RetainRequest)"]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

## A Sudden Disconnection

Em janeiro, um usuario final compartilhou uma rotina simples com um aplicativo de diario pessoal: "Eu escrevo no meu diario toda manha antes do trabalho." Oito meses depois, em setembro, o usuario ajustou seu ritmo diario e registrou uma atualizacao: "Agora escrevo no meu diario a noite, antes de dormir."

Exatamente quando o usuario enviou essa rotina noturna, um erro transitorio de rede derrubou a conexao do cliente. O aplicativo enviou a atualizacao, mas o pacote de resposta sumiu.

## Why Network Glitches Lead to Extra Charges

Quando uma conexao de rede cai depois que uma requisicao alcanca um servidor, o cliente nao tem como saber o que aconteceu. A gravacao teve exito antes de o socket fechar, ou o pacote foi perdido no caminho de entrada?

Se o cliente reenviar a gravacao de memoria sem nenhum identificador, um backend padrao a trata como uma entrada inteiramente separada. Se a primeira gravacao realmente chegou, a segunda requisicao dispara trabalho duplicado. Pior, em sistemas tarifados onde cada gravacao consome credito pre-pago, o usuario ou desenvolvedor paga duas vezes por uma unica frase. Em um assistente de diario, voce precisa de entrega confiavel em conexoes moveis instaveis sem cobranca duplicada ou corrupcao do registro factual do usuario.

## Safe Retries with Idempotency Keys

O AINS Brain esta em beta publico na regiao de Toquio (asia-northeast1). Ele oferece armazenamento de memoria para aplicacoes de usuario final. Seu recurso retain, que esta em preview, armazena fatos datados a partir de texto bruto. POST /v1/memories armazena texto para um usuario final como fatos, cada um com a frase de onde veio e quando foi dita. Um fato mais recente sobre a mesma coisa substitui o mais antigo, e o mais antigo permanece no historico. Nao armazena arquivos, imagens ou audio. Nao decide por conta propria que um fato armazenado nunca foi verdadeiro. Este comportamento e testado contra um substituto.

Para evitar registros duplicados e cobranca dupla, o AINS Brain suporta novas tentativas seguras por meio de uma chave de idempotencia. Envie uma Idempotency-Key e envie a mesma quando tentar novamente: uma gravacao e armazenada uma vez e cobrada uma vez. Uma nova chave e uma nova requisicao. Uma chave pertence a chave de API que a enviou: outra das suas chaves de API nunca reproduz a resposta dela.

Quando uma gravacao tem exito no servidor mas a conexao cai antes de o cliente ler a resposta, o cliente tenta novamente com a mesmissima chave. O servico detecta a chave reutilizada e retorna a resposta armazenada em vez de reexecutar a operacao.

## Storing the Fact with a Retry Loop

Aqui esta como reter a rotina de diario noturna de um usuario usando TypeScript e o pacote `ains-brain` no npm. Atribuimos uma chave estavel a gravacao e a reutilizamos se ocorrer uma falha de conexao.

```ts
import { AinsBrain, ConnectionError } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function recordEveningRoutine() {
  const idempotencyKey = "journal-entry-user-42-routine-update";
  const payload = {
    occurred_at: "2026-09-08T21:00:00Z",
    text: "I now write in my journal in the evening, before bed.",
    user_id: "user-42",
  };

  let result;
  try {
    // Tentativa da gravacao inicial
    result = await brain.retain(payload, { idempotencyKey });
  } catch (error) {
    if (error instanceof ConnectionError) {
      // Tente novamente a chamada identica com a mesma chave
      result = await brain.retain(payload, { idempotencyKey });
    } else {
      throw error;
    }
  }

  if ("already_stored" in result) {
    console.log(result.user_id);
    console.log(result.already_stored);
    console.log(result.units);
    console.log(result.superseded);
    console.log(result.facts);
  }
}

recordEveningRoutine();
```

Quando a operacao termina, `brain.retain` resolve para uma resposta contendo `already_stored`, `facts`, `superseded`, `units`, e `user_id`. Como a mesmissima chave foi enviada na nova tentativa, a gravacao foi armazenada uma vez e cobrada uma vez, retornando os fatos e unidades salvos sem tarifacao duplicada.

## How to Use It in an Agent

Em seu aplicativo, envolva a ingestao de dialogos do usuario em um pipeline que gera uma chave deterministica para cada turno ou entrada de diario enviada.

Quando o usuario final enviar um check-in de diario, derive uma string de idempotencia a partir do seu identificador de mensagem interno. Passe essa string para `brain.retain` dentro das opcoes por chamada. Se o seu worker em segundo plano ou cliente movel sofrer um timeout, desconectar ou reiniciar, reinicie a rotina com essa chave identica. O AINS Brain identifica a tentativa anterior, retorna os dados de fatos armazenados sem reprocessamento e protege seu credito pre-pago contra cobrancas duplicadas.

## Try it

Chaves de teste gratuitas estao disponiveis sem cartao; chaves ativas usam credito pre-pago.

Comece em https://dev-brain.ai-no-te.io/?ref=blog-ai-companion-retries
