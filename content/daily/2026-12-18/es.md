---
title: "Recuperar hechos con as_of en una aplicación de compañía de IA"
description: "Aprenda a usar recall de AINS Brain con as_of para comprobar qué sabía un compañero de IA en una fecha pasada en comparación con lo que es cierto ahora."
slug: "ai-companion-recall-as-of"
lang: "es"
date: "2026-12-18"
topic: "ai-companion-as-of"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-18","differences":[]}
published: {"devto":{"url":"https://dev.to/union_mate/recuperar-hechos-con-asof-en-una-aplicacion-de-compania-de-ia-3j71","at":"2026-12-18"}}
---

## A Shift in Daily Habits

Considere un compañero de IA o una aplicación de diario diseñada para consultar a un usuario final. En enero, el usuario escribe una entrada mencionando su rutina: "I write in my journal every morning before work." El compañero anota este hábito. Al programar interacciones, sabe que las mañanas son el intervalo para el diario.

Ocho meses después, en septiembre, la vida cambia. El usuario registra una nueva entrada: "I now write in my journal in the evening, before bed."

Si la aplicación pregunta sobre los hábitos actuales, necesita la rutina actual. El usuario trasladó el diario a la noche. Su aplicación aún le recordará cada mañana si no logra registrar cuándo entró en vigencia el cambio. Pero ¿qué sucede si el usuario hace una pregunta retrospectiva sobre una reflexión antigua escrita en mayo? El sistema necesita saber qué era cierto entonces, junto a lo que es cierto ahora.

## Why an Agent Gets It Wrong

Una configuración típica de agente tiene dificultades con los cambios a lo largo del tiempo. Cuando aparece un nuevo hábito, los sistemas ingenuos mantienen ambos registros activos a la vez o sobrescriben el antiguo por completo.

Si ambos registros permanecen activos uno junto al otro sin fechas, el agente se confunde. Ve el diario de la mañana y el diario de la tarde simultáneamente, avisando al usuario temprano en el día incluso después de que el hábito cambió. Como alternativa, si se sobrescribe el pasado, el sistema pierde la capacidad de reconstruir cómo vivía el usuario a principios de año. Al revisar las reflexiones de mayo, no puede determinar cuándo se solía escribir en el diario.

## Storing and Querying by Date

AINS Brain es una API de memoria para agentes de IA que almacena hechos fechados sobre cada usuario final. El servicio está en fase beta pública en la región de Tokio (asia-northeast1). Ofrece crédito prepago para claves activas y claves de prueba gratuitas sin necesidad de tarjeta.

Dos capacidades fundamentales resuelven este cambio:
- retain acepta una marca de tiempo occurred_at junto con las palabras simples.
- recall acepta una marca de tiempo as_of para inspeccionar la memoria tal como estaban las cosas en una fecha pasada.

Tanto recall como as_of están en versión preliminar. Cuando emite una solicitud recall, POST /v1/recall devuelve los hechos que responden a una pregunta en palabras simples, la coincidencia más cercana primero, cada uno con su oración de origen, cuándo se dijo y una oración sobre de dónde proviene. La llamada no escribe una respuesta por usted; devuelve hechos. No busca entre usuarios finales a menos que uno haya otorgado acceso. Todavía no se ha probado de extremo a extremo contra el servicio de memoria activo: este comportamiento se prueba contra un sustituto.

Cuando define as_of, recall responde con los hechos verdaderos en ese momento, como se conocen ahora: la dirección antigua antes de una mudanza, la nueva después. Un hecho que nunca fue cierto nunca aparece. Tenga en cuenta que con las claves de prueba, no se aplica occurred_at, por lo que as_of responde solo mediante las fechas de la persona de demostración.

## TypeScript Implementation

Instale el paquete ains-brain desde npm. El siguiente código retiene ambas entradas, hace la pregunta sin un filtro de fecha para ver qué es cierto ahora y luego pregunta con as_of establecido en mayo.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function run() {
  const user_id = "tutor";

  // Record the morning routine in January
  const first = await brain.retain({
    user_id,
    text: "I write in my journal every morning before work.",
    occurred_at: "2026-01-12T07:30:00Z",
  });

  // Record the evening shift in September
  const second = await brain.retain({
    user_id,
    text: "I now write in my journal in the evening, before bed.",
    occurred_at: "2026-09-08T21:00:00Z",
  });

  // Recall what is true now
  const now = await brain.recall({
    user_id,
    query: "When do I write in my journal?",
  });

  // Recall what was true back in May
  const earlier = await brain.recall({
    user_id,
    query: "When do I write in my journal?",
    as_of: "2026-05-01T00:00:00Z",
  });

  return { first, second, now, earlier };
}

run();
```

## Payoff

La llamada sin as_of devuelve un RecallResult que contiene hechos donde source_text coincide con "I now write in my journal in the evening, before bed." con said_at establecido en septiembre. Por el contrario, la llamada con as_of establecido en mayo devuelve hechos donde source_text coincide con "I write in my journal every morning before work." con said_at establecido en enero. Cada elemento dentro de facts contiene id, fact, source_text, said_at, recorded_at, valid_from, valid_to, effective_from, status y why, junto a units y user_id en el RecallResult.

## How to Use It in an Agent

Cuando su compañero gestione avisos diarios, ejecute recall sin una marca de tiempo as_of. Esto garantiza que su aplicación inspeccione solo los hábitos válidos actualmente.

Cuando su compañero guíe al usuario a través de revisiones periódicas, sesiones retro o preguntas sobre entradas pasadas del diario, proporcione esa fecha pasada a as_of. El compañero puede entonces hacer referencia a los hábitos tal como existían ese día sin confundirse con cambios posteriores.

## Try it

Comience con una clave de prueba gratuita en https://dev-brain.ai-no-te.io/?ref=blog-ai-companion-as-of
