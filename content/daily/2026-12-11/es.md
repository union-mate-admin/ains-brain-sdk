---
title: "Memoria para Soporte al Cliente: Conservar y Recuperar Hechos Fechados"
description: "Almacene lo que dicen los usuarios finales con marcas de tiempo y recupere hechos de respuesta usando el SDK de AINS Brain en TypeScript."
slug: "customer-support-store-and-recall-facts"
lang: "es"
date: "2026-12-11"
topic: "support-agent-store-recall"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-11","differences":[]}
published: {"devto":{"url":"https://dev.to/union_mate/memoria-para-soporte-al-cliente-conservar-y-recuperar-hechos-fechados-3p43","at":"2026-12-11"}}
---

## Un problema de dirección de entrega

Un cliente se comunica con su chat de soporte en febrero con una instrucción simple: "Please ship my orders to 12 Elm Street, Leeds." El sistema de soporte registra el mensaje. Todo transcurre sin incidentes durante varios meses, y los paquetes llegan a donde se solicitó. Más adelante en el año, en septiembre, el cliente vuelve al chat de soporte para proporcionar una actualización: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on." Se realiza un pedido poco después de esa actualización.

Aun así, el sistema envía el paquete a 12 Elm Street, Leeds.

El cliente vuelve a comunicarse con soporte, frustrado porque el envío se dirigió a la dirección antigua después de haber dado instrucciones explícitas. Este escenario representa una falla común en el servicio al cliente automatizado.

## Por qué un agente se equivoca

El cliente se mudó. Su agente de soporte todavía envía a la dirección antigua. Cuando las transcripciones de conversación se acumulan a lo largo de meses o años, un sistema automatizado encuentra declaraciones múltiples y contradictorias en sus registros. Ambas direcciones existen dentro de los registros de chat anteriores.

Sin rastrear cuándo ocurrió cada declaración y cómo las nuevas declaraciones modifican a las anteriores, un agente trata ambas oraciones como hechos activos. Podría ubicar el registro anterior primero simplemente porque se registró antes, o podría tratar ambas declaraciones con el mismo peso. No puede distinguir por sí mismo qué declaración refleja el estado actual del cliente. Falla en reconocer que la declaración de septiembre reemplaza a la declaración de febrero.

## La idea de la API

AINS Brain es una API de memoria para agentes de IA. El servicio está en beta pública (Tokyo region, asia-northeast1). Almacena hechos fechados sobre cada usuario final de una app.

Dos operaciones principales abordan esta situación: retain y recall. Ambas funciones están en preview.

La operación retain (`POST /v1/memories`) almacena texto para un usuario final como hechos, cada uno con la oración de donde provino y cuándo se dijo. Un hecho más nuevo sobre lo mismo reemplaza al más antiguo, y el más antiguo permanece en el historial. No almacena archivos, imágenes ni audio. No decide por sí mismo que un hecho almacenado nunca fue verdadero.

La operación recall (`POST /v1/recall`) devuelve los hechos que responden a una pregunta en palabras simples, la coincidencia más cercana primero, cada uno con su oración de origen, cuándo se dijo, y una oración sobre de dónde provino. No escribe una respuesta para usted; devuelve hechos. No busca entre usuarios finales a menos que uno haya otorgado acceso.

Al mantener los hechos fechados y vincularlos a sus oraciones de origen iniciales, la API mantiene una imagen precisa de lo que es actualmente verdadero mientras preserva hechos anteriores en el historial.

## Código de muestra en TypeScript

El paquete npm `ains-brain` se conecta directamente al servicio. Aquí se muestra cómo puede inicializar el cliente, conservar ambas declaraciones del usuario y recuperar los hechos que responden a dónde deben enviarse los pedidos:

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

// Store the initial delivery address from February
await brain.retain({
  user_id: "user-123",
  text: "Please ship my orders to 12 Elm Street, Leeds.",
  occurred_at: "2026-02-03T10:00:00Z"
});

// Store the updated delivery address from September
await brain.retain({
  user_id: "user-123",
  text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on.",
  occurred_at: "2026-09-14T10:00:00Z"
});

// Recall the active facts answering where orders should ship
const response = await brain.recall({
  user_id: "user-123",
  query: "Where should my orders ship?"
});

for (const item of response.facts) {
  // Print the recalled fact text and the sentence it originated from
  console.log(item.fact);
  console.log(item.source_text);
}
```

## Cómo usarlo en un agente

Integrar esto en el flujo de trabajo de un agente implica dos pasos: almacenar mensajes entrantes durante interacciones de chat, y recuperar hechos antes de ejecutar tareas.

Cuando ocurre una interacción de chat de soporte, pase el texto del usuario final directamente a `brain.retain` junto con la marca de tiempo `occurred_at`. En nuestro ejemplo, la primera llamada almacena el hecho: "The user wants their orders shipped to 12 Elm Street, Leeds." Cuando el cliente envía el cambio en septiembre, usted llama a `brain.retain` nuevamente con `text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on."` y `occurred_at: "2026-09-14T10:00:00Z"`. El método retain almacena el nuevo hecho: "The user moved and requested orders be shipped to 4 Harbour Road, Bristol from now on." Bajo su arreglo devuelto `superseded`, enumera el hecho anterior, confirmando que la dirección de febrero ha sido reemplazada.

Cuando una acción requiere detalles del cliente, como despachar un pedido o responder a una consulta del cliente, llame a `brain.recall` con una pregunta como "Where should my orders ship?". La API inspecciona los hechos almacenados para ese usuario. En lugar de devolver datos obsoletos, `brain.recall` entrega el hecho activo que apunta a 4 Harbour Road, Bristol. Cada elemento devuelto en `response.facts` proporciona propiedades estructuradas incluyendo `fact`, `source_text`, `said_at`, `effective_from`, y `why`. La propiedad `why` ofrece una oración que explica de dónde provino el hecho, permitiendo al agente auditar por qué se eligió una dirección determinada.

Si su aplicación alguna vez necesita saber qué era válido en un punto específico en el pasado, `brain.recall` también acepta una marca de tiempo `as_of`. Por ejemplo, llamar a `brain.recall` con `as_of: "2026-05-01T00:00:00Z"` expone el hecho anterior: "The user wants their orders shipped to 12 Elm Street, Leeds." Esta capacidad garantiza que sus registros de soporte permanezcan completamente rastreables a través del tiempo sin arriesgar errores de envío en operaciones actuales.

## Pruébelo

AINS Brain está disponible en beta pública (Tokyo region, asia-northeast1). Claves de prueba gratuitas disponibles sin tarjeta; las claves activas usan crédito prepago. Obtenga más información y comience en https://dev-brain.ai-no-te.io/?ref=blog-support-agent-store-recall
