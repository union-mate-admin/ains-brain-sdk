---
title: "Corrección de la Memoria de NPCs en Juegos con Historial de Hechos"
description: "Aprenda a marcar hechos desactualizados de personajes de juegos como una corrección de tipo update mientras preserva el historial completo de hechos usando la API de AINS Brain."
slug: "game-npc-memory-update"
lang: "es"
date: "2026-12-29"
topic: "game-npc-memory-update"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

En una aventura de rol en mundo abierto, un compañero dentro del juego debería reconocer cómo crece el personaje de un jugador con el tiempo. Imagine a un aventurero que comienza su viaje como un ranger en marzo. Explora la frontera, rastrea bestias salvajes y construye toda una reputación en torno a la puntería. Pasan siete meses y, en octubre, el jugador cambia la clase de su personaje a mage. Cuando el jugador visita la taberna local para hablar con un aliado dador de misiones, ocurre una desconexión incómoda: el compañero todavía lo saluda como ranger, ofreciéndole cuerdas de arco y consejos de rastreo en lugar de reconocer sus túnicas arcanas.

## Por qué los agentes manejan mal la progresión de clases

Los agentes conversacionales a menudo tienen dificultades cuando el estado cambia con el tiempo. Cuando a un agente se le entrega una colección de notas de diálogo a lo largo de múltiples sesiones de juego, puede tratar afirmaciones pasadas como verdades presentes. El jugador afirmó antes que era un ranger, y también afirmó más tarde que cambió a mage. Si el agente no comprende que el hecho anterior era cierto en ese momento pero ya no lo es ahora, confundirá la cronología. Sin una gestión de estado explícita, su NPC seguirá hablando con un ranger.

Simplemente borrar los hechos pasados por completo tampoco es la respuesta. Si elimina el registro anterior directamente, el agente pierde el rastro del viaje personal del jugador. Un NPC enriquecido debería saber que usted solía ser un ranger mientras reconoce que hoy lanza hechizos. Para construir una verdadera [Game NPC memory](https://dev-brain.ai-no-te.io/docs/use-cases/game-npc-memory), necesita un almacenamiento de memoria que comprenda cómo evolucionan los hechos, realizando un seguimiento de lo que era cierto, lo que cambió y por qué.

## La idea de la API: correcciones de tipo update e historial de hechos

AINS Brain es una API de memoria para agentes de IA que almacena hechos fechados sobre cada usuario final de una aplicación. Operando actualmente en beta pública desde la región de Tokio (asia-northeast1), proporciona endpoints dedicados para gestionar transiciones de estado de forma limpia sin corromper el registro histórico.

En lugar de tratar cada modificación como una sobrescritura de texto plano, AINS Brain proporciona una funcionalidad de correcciones, que está en vista previa. Cuando un hecho existente llega al final de su validez, puede enviar una corrección con `kind: "update"`. Una corrección de actualización indica que un hecho fue verdadero y ya no lo es, preservándolo dentro del historial del hecho. No edita el texto de un hecho; almacene el nuevo valor con retain. Por el contrario, el tipo `never_true` está reservado para hechos que nunca fueron correctos en primer lugar, ocultándolos de todas las vistas, incluidas las pasadas. La opción `never_true` es para la propia corrección del usuario final, y solo el propietario de la memoria puede enviarla.

Para inspeccionar lo que sucedió con un dato a lo largo del tiempo, puede invocar la funcionalidad de historial por hecho, que también está en vista previa. Este endpoint enumera cada cambio de un hecho, del más antiguo al más reciente: recorded, superseded (con el hecho que lo reemplazó), update, never_true, closed, con notas. No muestra el historial de otros usuarios finales. Debemos señalar que una de 40 correcciones en cuatro ejecuciones de prueba en vivo se perdió mientras publicábamos una nueva versión.

## Actualización del estado del personaje en TypeScript

El siguiente código de TypeScript demuestra cómo retener un hecho inicial, consultar el estado activo con recall, aplicar una corrección de tipo update cuando cambia la clase, retener la nueva clase e inspeccionar el registro de auditoría completo utilizando history.

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function manageCharacterMemory() {
  const userId = "player-character-404";

  // Store the initial class selection in March
  const initialRetain = await brain.retain({
    user_id: userId,
    text: "My character's class is ranger.",
    occurred_at: "2026-03-02T19:00:00Z",
  });

  let rangerFactId = "";
  if (isPending(initialRetain)) {
    const done = await brain.waitForRequest(initialRetain);
    console.log("Pending retain finished:", done.status);
  } else {
    console.log("Stored units:", initialRetain.units);
    rangerFactId = initialRetain.facts[0]?.id ?? "";
  }

  // Recall current knowledge before the change
  const beforeRecall = await brain.recall({
    user_id: userId,
    query: "What class is my character?",
  });
  console.log("Recalled fact before update:", beforeRecall.facts[0]?.fact);

  // Mark the ranger fact as no longer true in October
  if (rangerFactId) {
    const correctionResult = await brain.correct({
      user_id: userId,
      fact_id: rangerFactId,
      kind: "update",
      note: "Player transitioned to magic disciplines.",
    });

    if (isPending(correctionResult)) {
      const resolved = await brain.waitForRequest(correctionResult);
      console.log("Pending correction completed:", resolved.status);
    } else {
      console.log("Correction recorded at:", correctionResult.at);
      console.log("Correction kind:", correctionResult.kind);
    }
  }

  // Retain the newly chosen class
  const updatedRetain = await brain.retain({
    user_id: userId,
    text: "I switched my character's class to mage.",
    occurred_at: "2026-10-05T19:00:00Z",
  });

  if (!isPending(updatedRetain)) {
    console.log("Stored updated facts:", updatedRetain.facts.length);
    console.log("Superseded facts:", updatedRetain.superseded.length);
  }

  // Inspect the timeline of the original fact
  if (rangerFactId) {
    const factHistory = await brain.history(userId, rangerFactId);
    console.log("Fact text:", factHistory.fact);
    console.log("History change entries:", factHistory.changes.length);
  }
}

manageCharacterMemory();
```

La llamada `correct` devuelve campos que contienen `at`, `fact`, `fact_id`, `kind`, `note` y `user_id`, lo que confirma que la actualización se registró, mientras que `history` devuelve `changes`, `fact` y `user_id`, otorgando a su aplicación acceso a cada cambio registrado para ese hecho.

## Cómo usar esto en su agente NPC

Cuando su NPC entre en una conversación, llame a `recall` con el contexto de diálogo actual. Debido a que el hecho anterior de ranger se actualizó en lugar de retenerse silenciosamente como una verdad activa, `recall` prioriza la identidad actual de mage.

Siempre que su agente desee recordar aventuras pasadas, puede inspeccionar el historial del hecho. El NPC puede reconocer logros pasados sin confundirlos con habilidades actuales. Por ejemplo, el sistema de diálogo puede comprobar si ocurrió un update, ver el rol anterior e incorporar esa progresión de forma natural en la conversación. Esto le permite construir personajes que se sientan profundamente fundamentados en la historia de su mundo sin confundir los hitos pasados del jugador con la realidad actual.

Manejar tanto la verdad actual como los eventos pasados le da continuidad al compañero de su juego. Un jugador que pasa horas explorando un camino específico agradecerá que un NPC respete ese viaje en lugar de olvidarlo o quedarse atrapado en el pasado.

## Pruébelo

Hay claves de prueba gratuitas disponibles sin necesidad de tarjeta de crédito, mientras que las claves en vivo usan saldo prepago. Explore el servicio en beta pública y comience a incorporar memoria en su juego visitando https://dev-brain.ai-no-te.io/?ref=blog-game-npc-memory-update
