---
title: "Paginar a Través de los Hechos de un Usuario Final con iterFacts"
description: "Aprenda a paginar a través de los hechos actuales de un usuario final en AINS Brain con iterFacts, leyendo a partir de un momento para que nada se omita ni se repita."
slug: "page-through-end-user-facts-with-iterfacts"
lang: "es"
date: "2026-12-17"
topic: "support-agent-list"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-17","differences":[]}
published: {}
---

Un cliente se comunica con su servicio de atención al cliente. En February, comparte sus instrucciones iniciales de entrega: "Please ship my orders to 12 Elm Street, Leeds." Siete meses después, en September, vuelve a escribir con una actualización: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on."

Sin un sistema explícito para rastrear las actualizaciones de los clientes, un agente de soporte encuentra dificultades. El cliente se mudó. Su agente de soporte todavía realiza envíos a la dirección anterior.

## The Memory Problem in Customer Support

Cuando los detalles del cliente cambian a través de varias interacciones de soporte, los agentes necesitan una vista completa de lo que es verdad en la actualidad. Las conversaciones de soporte al cliente no se detienen mientras un flujo de trabajo automatizado audita una cuenta. Los flujos de trabajo de soporte procesan perfiles de clientes en lotes periódicamente, verifican preferencias de clientes o revisan registros activos para preparar envíos.

Si un agente recorre los hechos del usuario mientras llegan nuevos registros o actualizaciones, la paginación típica basada en desplazamientos puede desestabilizarse por debajo de la operación de lectura. Un registro insertado o reemplazado entre páginas provoca que un elemento se omita o se repita. En la atención al cliente, perder un registro implica entregar un paquete en una calle obsoleta, mientras que los registros duplicados desperdician ciclos de procesamiento durante las comprobaciones automatizadas.

Un agente requiere dos garantías clave al revisar registros almacenados. Primero, necesita una forma ordenada de recorrer cada declaración conocida sin administrar tokens de página manuales. Segundo, necesita inspeccionar el estado del mundo congelado en un momento exacto, asegurando que las escrituras en vivo no alteren la secuencia de hechos a mitad del recorrido.

## Reading Facts as of One Moment

AINS Brain opera como un servicio de memoria para agentes, almacenando hechos con fecha para cada usuario final. El servicio está en beta pública en la región de Tokyo (asia-northeast1). Las claves de prueba gratuitas están disponibles sin tarjeta, mientras que las claves en vivo usan crédito prepago. Cuando se envía texto al método retain, almacena hechos con la oración de origen y marcas de tiempo. Un hecho más reciente sobre el mismo detalle reemplaza al anterior, manteniendo la entrada anterior en el historial. La función retain está en vista previa.

Para ver todas las declaraciones almacenadas de manera segura, el SDK proporciona `listFacts` y el generador asíncrono `iterFacts`. La función `as_of`, que está en vista previa, le permite consultar qué era cierto en una fecha pasada o fijar la iteración en un punto exacto en el tiempo. Cuando `as_of` está establecido, `listFacts` e `iterFacts` devuelven los hechos ciertos en ese momento específico, tal como se conocen ahora. Paginar con `iterFacts` mientras se pasa un valor `as_of` garantiza que se recorra una instantánea estable de principio a fin.

Las claves de prueba no aplican `occurred_at`, por lo que `as_of` responde según las fechas de la persona de demostración solo cuando se usan claves de prueba. En claves en vivo, la marca de tiempo pasada a `occurred_at` rige la validez cronológica del hecho.

## TypeScript Implementation

Así es como se almacenan las declaraciones del cliente, se inspecciona una sola página con `listFacts` y se transmite cada hecho activo usando `iterFacts`.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function syncCustomerFacts(userId: string) {
  // Store the initial delivery address
  await brain.retain({
    user_id: userId,
    text: "Please ship my orders to 12 Elm Street, Leeds.",
    occurred_at: "2026-02-03T10:00:00Z",
  });

  // Store the updated delivery address
  await brain.retain({
    user_id: userId,
    text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on.",
    occurred_at: "2026-09-14T10:00:00Z",
  });

  // Check the initial page with listFacts
  const page = await brain.listFacts(userId, {
    limit: 10,
  });

  // Stream current facts as of a fixed point in time
  const snapshotTime = "2026-12-10T06:19:58Z";
  const activeFacts = [];

  for await (const record of brain.iterFacts(userId, { as_of: snapshotTime, limit: 10 })) {
    activeFacts.push({
      id: record.id,
      fact: record.fact,
      recorded_at: record.recorded_at,
      valid_from: record.valid_from,
      valid_to: record.valid_to,
    });
  }

  return {
    firstPageCount: page.facts.length,
    firstPageCursor: page.next_cursor,
    firstPageAsOf: page.as_of,
    firstPageUserId: page.user_id,
    items: activeFacts,
  };
}
```

## Returned Payoff

Llamar a `listFacts` se resuelve en un objeto `FactsPage` que contiene `as_of`, `facts`, `next_cursor` y `user_id`. Cada elemento dentro de la matriz `facts` es un `Fact` que contiene `id`, `fact`, `recorded_at`, `valid_from` y `valid_to`.

Cuando se itera con `iterFacts`, el generador produce cada registro `Fact` individualmente a través de los límites de página. En el escenario de la mudanza del cliente, iterar sobre los registros a partir de December genera un solo hecho activo con id `c4433632-4f23-451d-b212-c98d7b38062b`, indicando que el usuario se mudó y solicitó que las órdenes se envíen a 4 Harbour Road, Bristol de ahora en adelante. La dirección anterior de Leeds con id `a48f9863-1fea-4eb3-ac72-c96a27f3ac83` fue reemplazada, por lo que su marca de tiempo `valid_to` finalizó cuando la dirección de Bristol entró en vigencia. Debido a que `iterFacts` solo entrega lo que es válido a partir del momento seleccionado, el registro obsoleto de Leeds no aparece en la instantánea activa.

## How to Use It in an Agent

Durante una sesión de atención al cliente, su agente necesita confirmar los detalles de envío antes de registrar un paquete o ejecutar tareas de mantenimiento de la cuenta. En lugar de inspeccionar registros de chat no estructurados o arriesgarse a estados inconsistentes durante turnos de conversación concurrentes, el agente invoca `iterFacts` para el cliente.

Configurar `as_of` asegura que el agente vea una instantánea inmutable incluso si las actualizaciones entrantes en segundo plano escriben notas nuevas a mitad de la conversación. El agente itera a través del generador, recopilando todas las restricciones actuales sin rastrear cadenas de cursor ni manejar bucles de paginación de forma manual.

Si el agente necesita contexto histórico, como verificar dónde se despachó un pedido en May, pasar esa fecha pasada a `as_of` devuelve la dirección de Leeds en su lugar. El agente evita despachar productos a la ubicación incorrecta, no omite registros y no requiere código de conciliación personalizado.

## Try it

Comience a indexar hechos para interacciones de atención al cliente en https://dev-brain.ai-no-te.io/?ref=blog-support-agent-list
