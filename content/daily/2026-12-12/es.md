---
title: "Recuperar el progreso pasado del estudiante con claves de prueba en AINS Brain"
description: "Aprenda cómo las claves de prueba acceden a un sandbox con una persona de demostración predefinida y cómo recuperar hechos con fecha correspondiente a un momento pasado antes de usar una clave real."
slug: "recalling-student-progress-test-keys-as-of"
lang: "es"
date: "2026-12-12"
topic: "ai-tutor-test-key"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-12","differences":[]}
published: {}
---

## Una lección sobre temas en evolución

Considere un tutor automatizado que sigue a un estudiante a través de un programa de matemáticas. A principios de año, el 2026-02-10T16:00:00Z, el estudiante anota: "Mi tema actual de matemáticas son las fracciones". Pasan los meses y, el 2026-10-20T16:00:00Z, el estudiante anota: "Mi tema actual de matemáticas ahora son los decimales". Más tarde, el tutor necesita evaluar una tarea de repaso programada para el 2026-04-01T00:00:00Z.

Sin una comprensión clara del tiempo, ocurre un fallo común: el estudiante avanzó a los decimales, pero su tutor todavía asigna ejercicios de fracciones, o bien, el tutor asume que el estudiante siempre estuvo con decimales incluso durante el semestre de primavera. Cuando se le pregunta "¿En qué tema de matemáticas estoy?" en el contexto de las tareas de abril, responder con el tema presente rompe la continuidad del plan de lecciones.

## Por qué falla un agente

Una configuración típica de agente se basa en un almacenamiento estático o en actualizaciones básicas que sobrescriben registros anteriores. Cuando un agente registra un nuevo estado, los detalles anteriores desaparecen. Cuando se le pregunta sobre un período anterior, el agente carece de conciencia temporal y devuelve lo que esté en la parte superior del almacén.

Incluso cuando las entradas históricas se almacenan como una transcripción sin procesar, la búsqueda sobre las transcripciones a menudo recupera afirmaciones más recientes en lugar del estado que era válido en el momento seleccionado. El agente no puede aislar lo que era cierto el 2026-04-01T00:00:00Z de lo que pasó a ser cierto el 2026-10-20T16:00:00Z.

## La idea de la API

AINS Brain es una API de memoria para agentes de IA: almacena hechos con fecha sobre cada usuario final de una aplicación. El servicio está activo en beta pública (región de Tokio, asia-northeast1).

Para permitir pruebas antes de comprometer fondos, hay claves de prueba gratuitas disponibles sin tarjeta. Las claves reales utilizan crédito prepago. Las claves de prueba nunca tocan datos reales y nunca se cobran: leen una persona de demostración predefinida y escriben en su propia área de trabajo pequeña. Cada respuesta indica live o sandbox en el encabezado AINS-Environment. El sandbox es un sustituto: pequeño, por clave, y no tiene la calidad de la memoria real.

El servicio proporciona la función `as_of`, que está en vista previa. Establecer `as_of` en `recall` responde con los hechos verdaderos en ese momento, tal como se conocen ahora. Con las claves de prueba, `occurred_at` no se aplica, por lo que `as_of` responde únicamente según las fechas de la persona de demostración. Esto permite a los desarrolladores verificar cómo maneja su agente las consultas de línea de tiempo antes de apuntar a usuarios reales.

## Ejemplo de código TypeScript

El paquete `ains-brain` en npm proporciona el cliente. El siguiente código demuestra el uso de `recall` con `as_of`:

```ts
import { AinsBrain } from "ains-brain";

// Initialize the client
const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function run() {
  // Recall facts true at a past date
  const recallResponse = await brain.recall({
    user_id: "tutor",
    query: "Which maths topic am I on?",
    as_of: "2026-04-01T00:00:00Z",
  });

  for (const recalledFact of recallResponse.facts) {
    // Print each recalled fact
    console.log(recalledFact.fact);
  }
}

run();
```

## Cómo usarlo en un agente

Integrar esto en el flujo de trabajo de un agente requiere cuatro pasos sencillos:

1. Recibir una pregunta entrante del usuario o una tarea de repaso que concierna a una fecha específica, como evaluar el progreso a partir del 2026-04-01T00:00:00Z.
2. Llamar a `brain.recall` pasando `user_id`, `query` y la fecha de destino en `as_of`.
3. Leer el array `facts` devuelto desde `RecallResponse`. Cada entrada de `RecalledFact` contiene campos como `fact`, `valid_from` y `valid_to` que representan lo que era cierto en ese momento solicitado.
4. Proporcionar los hechos recuperados a la lógica del agente para seleccionar los materiales de aprendizaje correctos.

Durante el desarrollo, usar una clave de prueba enruta las llamadas a la persona de demostración sin incurrir en costes ni alterar los historiales reales de los estudiantes. Una vez que se verifica el comportamiento de recuperación, reemplazar la clave de prueba con una clave real aplica exactamente la misma lógica a las cuentas de los estudiantes reales.

## Pruébelo

Hay claves de prueba gratuitas disponibles sin tarjeta. Comience a probar consultas de memoria en el sandbox en https://dev-brain.ai-no-te.io/?ref=blog-ai-tutor-test-key
