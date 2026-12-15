---
title: "Manejo de Errores de Cliente en la Memoria de NPCs de Juegos"
description: "Capture errores tipados de AINS Brain para mantener su agente de juego receptivo cuando el saldo baje o las solicitudes entren en conflicto."
slug: "game-npc-memory-errors"
lang: "es"
date: "2026-12-15"
topic: "game-npc-memory-errors"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"fail","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["code: code block language not checked, so not allowed: \"json\" (use ts)"]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-15","differences":[]}
published: {}
---

## Cuando un NPC Pierde el Hilo

Imagine un juego de rol en línea donde los personajes no jugadores recuerdan detalles sobre cada aventurero. En March, un jugador entra al asentamiento principal y habla con un maestro de gremio veterano. Durante la conversación, el jugador explica que la clase de su personaje es ranger. El sistema de diálogo registra esta afirmación y, a partir de ese momento, el maestro del gremio reconoce al jugador como un ranger, ofreciendo contratos de caza especializados y arcos.

Ocho meses después, en October, el jugador cambia de clase y anuncia al maestro del gremio que cambió a mage. En condiciones operativas normales, el agente del juego almacena este nuevo acontecimiento de inmediato. El agente entiende que el rol anterior queda reemplazado por la nueva elección de clase, por lo que el NPC pasa de entregar suministros de arquería a hablar sobre hechicería.

Ahora considere qué sucede cuando ocurre algo inesperado durante esa interacción de cambio de clase. Quizás el saldo de la cuenta prepaga está vacío o llegan solicitudes duplicadas en rápida sucesión desde un bucle de reintento automatizado. Si el servidor del juego no logra manejar la excepción resultante, el cliente falla o descarta silenciosamente la actualización. Cuando el jugador regresa más tarde y pregunta qué clase tiene su personaje, la actualización no está. El NPC continúa tratando al mago frente a él como un ranger. Manejar las actualizaciones de memoria de forma limpia significa anticipar estas fallas directamente en el código de su agente de juego.

## El Enfoque de la API de Memoria

AINS Brain está disponible en beta pública en la región de Tokio (`asia-northeast1`). Las claves activas consumen crédito prepago agregado a través de la consola, mientras que las claves de prueba gratuitas están disponibles sin tarjeta. Cuando crea agentes de juego que interactúan con jugadores en tiempo real, las escrituras y consultas de memoria ocurren directamente en el bucle de las acciones de los jugadores. Si el saldo de una cuenta se agota o un fallo de infraestructura provoca un conflicto, la sesión del juego en sí no debería fallar.

El paquete `ains-brain` proporciona clases de error tipadas para distintas condiciones de ejecución. En lugar de analizar códigos de estado o inspeccionar cadenas de error ambiguas, un agente inspecciona excepciones tipadas directamente:

- `BalanceEmptyError`: Se genera cuando el saldo está vacío y la recarga automática no está activada. En esta situación, el agente del juego puede registrar un aviso operativo mientras permite que el bucle del juego continúe sin romper el árbol de diálogo.
- `RateLimitError`: Se genera cuando el tráfico del cliente supera los límites permitidos. El agente puede capturar esto, programar una espera exponencial asíncrona o recurrir a un estado en caché anterior.
- `ConflictError` o `IdempotencyConflictError`: Se genera cuando una solicitud de escritura entra en conflicto con una operación existente o concurrente. Los reintentos seguros mediante una clave de idempotencia garantizan que las escrituras reintentadas se almacenen una vez y se cobren una vez, evitando registros duplicados.

Capturar estos errores permite al servidor del juego decidir qué hace el agente a continuación: recurrir a una respuesta neutral, continuar utilizando el conocimiento existente o reintentar la escritura de forma segura.

## Manejo de Errores Tipados en TypeScript

La siguiente implementación demuestra cómo capturar errores tipados al retener un cambio de clase y recuperar hechos del personaje.

```ts
import { AinsBrain } from "ains-brain";
import { BalanceEmptyError } from "ains-brain";
import { RateLimitError } from "ains-brain";
import { ConflictError } from "ains-brain";
import { IdempotencyConflictError } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function handlePlayerDialogue(playerId: string) {
  let storedFactId: string | null = null;

  try {
    // El jugador cambio su clase en October
    const retainResult = await brain.retain(
      {
        user_id: playerId,
        text: "I switched my character's class to mage.",
        occurred_at: "2026-10-05T19:00:00Z"
      },
      {
        idempotencyKey: "dialogue-class-change-1005"
      }
    );

    if ("facts" in retainResult && retainResult.facts.length > 0) {
      storedFactId = retainResult.facts[0].id;
      console.log(storedFactId);
    }
  } catch (error) {
    if (error instanceof BalanceEmptyError) {
      // El saldo esta vacio y la recarga automatica no esta activada
      console.log("Prepaid balance is empty; skipping write.");
    } else if (error instanceof RateLimitError) {
      // Solicitud limitada debido a limites de velocidad
      console.log("Rate limit hit; deferring write.");
    } else if (error instanceof ConflictError || error instanceof IdempotencyConflictError) {
      // La escritura colisiono con una solicitud existente
      console.log("Conflict detected; write already in progress or completed.");
    } else {
      throw error;
    }
  }

  try {
    // Consultar hechos del personaje para informar el dialogo
    const recallResult = await brain.recall({
      user_id: playerId,
      query: "What class is my character?",
      limit: 1
    });

    for (const fact of recallResult.facts) {
      console.log(fact.fact);
      console.log(fact.status);
    }
  } catch (error) {
    if (error instanceof RateLimitError) {
      console.log("Recall throttled; using generic fallback dialogue.");
    } else {
      throw error;
    }
  }
}

handlePlayerDialogue("player-8812");
```

## El Resultado

Cuando `brain.retain` tiene éxito, devuelve un objeto `RetainResult` que contiene `user_id`, `facts`, `superseded`, `units` y `already_stored`. En nuestro escenario de juego, `facts` contiene el registro recién almacenado con el texto del hecho indicando que el usuario cambió la clase de su personaje a mage, mientras que `superseded` contiene el hecho anterior que indicaba que la clase de personaje del usuario es ranger.

```json
{
  "user_id": "player-8812",
  "facts": [
    {
      "id": "8f9f979e-c4da-43cb-b2b3-ff7c2d7f2576",
      "fact": "The user switched their character's class to mage."
    }
  ],
  "superseded": [
    {
      "id": "b86e0fbf-e1ea-4abc-980a-ae96a976e7f4",
      "fact": "The user's character class is ranger."
    }
  ]
}
```

Si el saldo prepago se agota y la recarga automática no está activada, la llamada a retain falla con `BalanceEmptyError`. Debido a que el agente captura este error específico, el diálogo del juego continúa sin lanzar una excepción no controlada. Cuando el agente procede a llamar a `brain.recall`, recibe un `RecallResult` que contiene `facts`, `units` y `user_id`. Cada entrada dentro de `facts` incluye propiedades como `id`, `fact`, `status`, `said_at`, `valid_from` y `valid_to`. El NPC lee `fact.fact` y `fact.status`, obteniendo sin problemas el estado válido más reciente del personaje.

## Pruébelo

Explore el manejo de errores de memoria tipados con claves de prueba gratuitas en https://dev-brain.ai-no-te.io/?ref=blog-game-npc-memory-errors
