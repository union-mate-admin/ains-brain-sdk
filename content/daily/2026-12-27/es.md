---
title: "Paginar notas de llamadas de ventas de manera consistente con iterFacts"
description: "Aprenda a paginar los datos de ventas actuales de un usuario final usando iterFacts y listFacts en AINS Brain sin omitir ni repetir registros."
slug: "sales-call-notes-list"
lang: "es"
date: "2026-12-27"
topic: "sales-call-notes-list"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {"devto":{"url":"https://dev.to/union_mate/paginar-notas-de-llamadas-de-ventas-de-manera-consistente-con-iterfacts-5c9h","at":"2026-12-27"}}
---

## Notas de contacto desactualizadas

Un representante de ventas abre el registro de una cuenta para prepararse ante una próxima conversación. En febrero, la nota registrada indica que el contacto principal es Dana Lee, responsable de IT. Varios meses después, en septiembre, se produce otra llamada de ventas. La nota registrada a partir de esa reunión indica que el contacto principal ahora es Sam Ortiz, responsable de IT.

Cuando el software recopila registros a través de múltiples solicitudes sin un punto temporal exacto, los datos cambian en plena lectura. El contacto principal de la cuenta cambió. Su asistente todavía prepara al representante con el anterior, o lee entradas duplicadas cuando llegan notas nuevas mientras itera entre páginas. Si una cuenta contiene muchas notas recopiladas a lo largo de varias reuniones con clientes, una herramienta que simplemente itere sobre páginas estándar corre el riesgo de omitir nuevos datos que alteran los índices durante el recorrido, o de leer elementos obsoletos reemplazados momentos antes. Para informar a un representante de ventas con precisión, su aplicación necesita recorrer los datos conocidos tal como estaban en un instante especificado.

## Lecturas fijadas en un punto temporal

AINS Brain opera en beta pública, ofreciendo almacenamiento de memoria para datos de usuarios finales en la región de Tokio (asia-northeast1). El almacenamiento de texto mediante retain está en vista previa. Cuando el texto llega a través de `retain`, el servicio almacena datos individuales, cada uno vinculado a la oración de la que proviene y a cuándo se pronunció. Un dato más reciente sobre el mismo asunto reemplaza al más antiguo, y el más antiguo permanece en el historial. Retain no almacena archivos, imágenes ni audio, y no decide por su cuenta que un dato almacenado nunca fue cierto.

Leer lo que era cierto en una fecha pasada también está en vista previa. Suministrar un parámetro `as_of` a los listados de datos responde con los datos ciertos en ese momento, según se conoce ahora: la dirección antigua antes de una mudanza, la nueva después. Un dato considerado nunca cierto nunca aparece. En claves de prueba, no se aplica `occurred_at`, por lo que `as_of` responde únicamente por las fechas de la persona de demostración.

Al leer todos los datos de una cuenta, usar `iterFacts` gestiona la paginación detrás de un generador asíncrono mientras fija la consulta a una vista consistente. Debido a que la lectura hace referencia a ese momento único, los registros añadidos durante la iteración no alterarán la lista de resultados. Esto evita que los datos se omitan o se dupliquen a través de los límites de página. Cuando necesita acceso directo a los metadatos del cursor o a lotes fijos, `listFacts` devuelve páginas individuales con tokens de cursor.

## Paginación de datos con el SDK de TypeScript

El siguiente código almacena las actualizaciones de llamadas de ventas, pagina los datos utilizando `iterFacts` a partir de una fecha específica y utiliza `listFacts` para inspeccionar el cursor directamente.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function syncSalesNotes() {
  const userId = "account-usr-401";

  // Store the initial note from February
  const initialRetain = await brain.retain({
    user_id: userId,
    text: "Our main contact is Dana Lee, head of IT.",
    occurred_at: "2026-02-20T15:00:00Z",
  });

  // Store the update from September
  const updatedRetain = await brain.retain({
    user_id: userId,
    text: "Our main contact is now Sam Ortiz, head of IT.",
    occurred_at: "2026-09-01T15:00:00Z",
  });

  // Stream facts as they stood in May using iterFacts
  const historicalFacts: string[] = [];
  for await (const fact of brain.iterFacts(userId, {
    as_of: "2026-05-01T00:00:00Z",
    limit: 10,
  })) {
    historicalFacts.push(fact.fact);
  }

  // Fetch the current page directly with listFacts
  const page = await brain.listFacts(userId, {
    limit: 1,
  });

  return {
    storedFacts: initialRetain,
    supersededFacts: updatedRetain,
    historicalFacts,
    firstCurrentFact: page.facts[0]?.fact,
    nextCursor: page.next_cursor,
  };
}
```

## Los datos devueltos

Llamar a `listFacts` devuelve un `FactsResponse` que contiene `as_of`, `facts`, `next_cursor` y `user_id`. Cada elemento dentro de `facts` contiene `fact`, `id`, `recorded_at`, `valid_from` y `valid_to`.

En nuestra ejecución, `listFacts` devolvió `next_cursor` como null, `user_id` como "account-usr-401" y un array que contenía una única entrada de dato actual con `id` igual a "dbab98df-45ff-4e50-9595-018ceeebdbe7", `fact` igual a "Our main contact is now Sam Ortiz, head of IT." y `recorded_at` igual a "2026-12-10T06:21:11Z". Al iterar a través de los datos con `as_of` establecido en "2026-05-01T00:00:00Z", `iterFacts` produce el registro histórico con `id` igual a "840a6d27-4e05-40ee-9cac-c01c6bf96f6d" y `fact` igual a "Our main contact is Dana Lee, head of IT."

## En un flujo de trabajo de agente

Antes de iniciar una llamada de contacto o una sesión informativa con el cliente, la aplicación consulta los datos utilizando `iterFacts` para cargar todo el contexto conocido sobre la cuenta. Paginar secuencialmente asegura que el flujo de trabajo reciba cada detalle sin verse afectado por actualizaciones simultáneas. Si se almacenan notas nuevas en plena lectura, el generador asíncrono mantiene su posición instantánea sin repetir datos a través de las páginas.

Si el flujo de trabajo requiere comprobar acuerdos o contactos de trimestres anteriores, proporcionar un argumento `as_of` entrega el estado exacto en ese momento en lugar de una mezcla involuntaria de notas pasadas y presentes. Su asistente de ventas puede reconstruir la estructura exacta de la cuenta tal como existía durante reuniones pasadas, y luego compararla con la lista actual de datos para resaltar los cambios para el representante.

## Pruébelo

Las claves de prueba gratuitas están disponibles sin tarjeta; las claves activas utilizan saldo prepago. Configure su cliente y ejecute `iterFacts` contra los registros de su cuenta:

https://dev-brain.ai-no-te.io/?ref=blog-sales-call-notes-list
