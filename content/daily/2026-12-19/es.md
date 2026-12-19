---
title: "Notas de llamadas de ventas: almacenar y recuperar datos de cuentas con fechas"
description: "Almacene notas de ventas fechadas con AINS Brain y recupere datos para preguntas simples con las oraciones de origen intactas."
slug: "sales-call-notes-store-recall"
lang: "es"
date: "2026-12-19"
topic: "sales-call-notes-store-recall"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"fail","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["facts: name not in the API spec or SDK: secondNote"]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-19","differences":[]}
published: {}
---

## Datos de cuenta desactualizados

Un representante de ventas se prepara para una próxima reunión con una cuenta de cliente importante. A principios de año, en febrero, el representante de la cuenta habló durante una revisión programada y declaró que su contacto principal era Dana Lee, responsable de TI. Pasaron varios meses. Más adelante en el año, en septiembre, el cliente compartió una actualización de personal en otra conversación telefónica: su contacto principal ahora es Sam Ortiz, responsable de TI.

Cuando el representante recurre a un asistente automatizado para recibir un informe justo antes de una conversación de seguimiento, el asistente extrae el detalle obsoleto de notas anteriores. El contacto principal de la cuenta cambió. Su asistente todavía prepara al representante con el anterior.

Esta falla ocurre cuando los sistemas tratan las notas y actualizaciones de llamadas como fragmentos narrativos sin fecha. Sin marcas de tiempo vinculadas directamente a datos discretos, el software no puede distinguir qué nota representa la realidad actual y cuál pertenece al pasado. El representante ingresa a la conversación preparado con el nombre equivocado.

## La idea de la API

AINS Brain aborda este desafío proporcionando una API de memoria para agentes de IA que almacena datos fechados sobre cada usuario final. Disponible en beta pública desde la región de Tokio (asia-northeast1), el servicio expone métodos diferenciados diseñados para almacenar y recuperar datos a lo largo del tiempo. La función `retain` está en vista previa y la función `recall` también está en vista previa.

POST /v1/memories almacena texto para un usuario final en forma de datos, cada uno con la oración de la que proviene y cuándo se dijo. Un dato más reciente sobre lo mismo reemplaza al anterior, y el anterior permanece en el historial. No almacena archivos, imágenes ni audio. No decide por sí solo que un dato almacenado nunca fue verdadero.

POST /v1/recall devuelve los datos que responden a una pregunta con palabras sencillas, la coincidencia más cercana primero, cada una con su oración de origen, cuándo se dijo y una oración sobre de dónde proviene. No redacta una respuesta para usted; devuelve datos. No busca entre usuarios finales a menos que uno haya otorgado acceso.

Debido a que el sistema rastrea la cronología de cada observación, una aplicación puede formular preguntas sencillas sobre lo que es verdadero hoy o inspeccionar el estado de una cuenta en cualquier momento anterior mediante el parámetro `as_of`.

## Implementación en TypeScript

Puede interactuar con la API utilizando el paquete npm oficial `ains-brain`. La inicialización del cliente toma una clave de API y ajustes de configuración opcionales. En este ejemplo, almacenamos la nota registrada en febrero, almacenamos la nota de reemplazo registrada en septiembre y luego realizamos dos consultas: una para datos actuales y otra para datos históricos a partir de mayo.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

// Store the initial note from the call in February
const firstNote = await brain.retain({
  user_id: "sales",
  text: "Our main contact is Dana Lee, head of IT.",
  occurred_at: "2026-02-20T15:00:00Z",
});

// Store the replacement note from the call in September
const secondNote = await brain.retain({
  user_id: "sales",
  text: "Our main contact is now Sam Ortiz, head of IT.",
  occurred_at: "2026-09-01T15:00:00Z",
});

// Recall the active contact for the account
const currentRecall = await brain.recall({
  user_id: "sales",
  query: "Who is our main contact?",
});

// Recall the contact as of May
const pastRecall = await brain.recall({
  user_id: "sales",
  query: "Who is our main contact?",
  as_of: "2026-05-01T00:00:00Z",
});

console.log(secondNote);
console.log(currentRecall.facts[0].fact);
console.log(pastRecall.facts[0].fact);
```

## Beneficio

Al almacenar la declaración actualizada, `secondNote` devuelve un `RetainResponse` donde la lista `facts` contiene el nuevo dato con id `dbab98df-45ff-4e50-9595-018ceeebdbe7` y el texto del dato "Our main contact is now Sam Ortiz, head of IT." Su arreglo `superseded` contiene el registro anterior con id `840a6d27-4e05-40ee-9cac-c01c6bf96f6d` y el texto del dato "Our main contact is Dana Lee, head of IT."

Al verificar los resultados de recall, la consulta actual devuelve a Sam Ortiz como el dato activo. En contraste, ejecutar la consulta recall con `as_of` establecido en una fecha de mayo devuelve a Dana Lee como el dato activo en ese momento determinado. Cada elemento devuelto dentro de `facts` implementa la interfaz `RecalledFact`, proporcionando `fact`, `source_text`, `said_at`, `why`, `effective_from`, `recorded_at`, `status`, `valid_from` y `valid_to`.

## Uso de la memoria en un agente

Para incorporar este patrón en el flujo de su agente, llame a `brain.retain()` después de cada llamada con un cliente o transcripción de interacción. Pase el texto de la conversación, el identificador del cliente bajo `user_id` y la marca de tiempo exacta de cuándo tuvo lugar la conversación bajo `occurred_at`.

Siempre que el agente asista a un representante de ventas antes de una próxima reunión, no dependa de una búsqueda no estructurada en registros de reuniones sin indexar. En su lugar, envíe una pregunta dirigida a través de `brain.recall()` con `query` establecido en lo que el representante necesita saber, como "Who is our main contact?".

La API devuelve datos estructurados emparejados directamente con su oración de origen y metadatos cronológicos. Su agente puede leer `fact` y `source_text` del arreglo `facts` devuelto para reunir notas de preparación precisas para el representante. Si un representante necesita entender alguna vez cómo estaba estructurada una cuenta durante un trimestre pasado, especificar el parámetro `as_of` produce el estado que era verdadero en ese momento.

Este enfoque mantiene precisa la información de la cuenta de ventas a medida que los miembros del equipo cambian de funciones, evitando que su agente prepare a los representantes con contactos desactualizados.

## Pruébelo

Claves de prueba gratuitas disponibles sin tarjeta; las claves activas usan crédito prepago.

Comience en https://dev-brain.ai-no-te.io/?ref=blog-sales-call-notes-store-recall
