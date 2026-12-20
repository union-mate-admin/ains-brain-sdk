---
title: "Consultar la memoria pasada de un NPC de juego con as_of y claves de prueba"
description: "Aprenda a utilizar claves de prueba de AINS Brain y el parámetro de recuperación as_of para inspeccionar el estado previo de un personaje para un NPC de juego."
slug: "game-npc-memory-as-of-test-key"
lang: "es"
date: "2026-12-20"
topic: "game-npc-memory-test-key"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-20","differences":[]}
published: {}
---

## Cuando el diálogo del NPC se desincroniza

Un jugador crea un personaje en marzo como guardabosques. Pasan los meses, concluyen misiones y ocho meses después, en octubre, el jugador cambia a mago. Cuando el jugador visita una taberna del pueblo, un tabernero NPC lo saluda. El jugador cambió de clase. Su NPC todavía habla con un guardabosques.

Sin un registro explícito del tiempo, los agentes a menudo se aferran a cualquier estado que se haya registrado primero o mezclan afirmaciones pasadas contradictorias. Si el NPC necesita comprender quién era el personaje durante un capítulo anterior de la historia, o simplemente entender qué cambió, los registros estáticos se quedan cortos. El agente necesita recuperar datos tal como eran en un punto específico en el tiempo, sin confundir los roles pasados con los actuales.

Cuando la lógica de diálogo se basa puramente en bloques de texto sin procesar y sin límites temporales, surgen errores sutiles a lo largo de extensos arcos de misiones. Un NPC que ofrece equipo podría recomendar arcos en lugar de bastones porque una afirmación antigua persiste sin una fecha de finalización explícita. Alternativamente, si un desarrollador sobrescribe el perfil por completo, el NPC olvida completamente que el héroe alguna vez manejó habilidades de arquería en la antigua campaña del bosque. Preservar la verdad histórica al tiempo que se presenta con precisión la situación actual requiere un sistema que trate los datos como registros en evolución a lo largo del tiempo.

## El enfoque de la API de memoria

AINS Brain opera como un servicio de memoria que almacena datos fechados sobre cada usuario final. Se lanzó en versión beta pública el 2026-12-07 en la región de Tokio (asia-northeast1). Las claves en vivo utilizan crédito prepagado, pero hay disponibles claves de prueba gratuitas sin necesidad de tarjeta.

Una clave de prueba nunca toca datos reales y nunca se le cobra. En su lugar, lee una persona de demostración predefinida y escribe en su propia área de trabajo temporal pequeña. La característica `as_of`, actualmente en vista previa, le permite consultar qué era cierto en una fecha pasada. Mientras que las claves en vivo aplican tiempos de ocurrencia personalizados, las claves de prueba responden consultas `as_of` utilizando las fechas predefinidas de la persona de demostración. Esto le permite inspeccionar cómo funciona la recuperación histórica antes de gastar créditos en vivo.

Cada respuesta devuelve una cabecera AINS-Environment que indica si la respuesta proviene del almacenamiento en vivo o del entorno de pruebas. Esta separación garantiza que la experimentación durante el desarrollo no pueda sobrescribir ni corromper registros reales de jugadores. El entorno de pruebas funciona como un sustituto para el desarrollo temprano, permitiéndole probar flujos de diálogo con un historial de jugador preconfigurado sin aprovisionar bases de datos ni ingresar detalles de pago.

## Comprobación del historial de clase del personaje

El siguiente ejemplo de TypeScript inicializa el SDK utilizando una clave de prueba y ejecuta dos solicitudes de recuperación: una que consulta datos actuales y otra que utiliza `as_of` para inspeccionar el estado del personaje a partir de junio de 2026.

```ts
import { AinsBrain } from "ains-brain";

// Initialize the client with an environment test key
const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function checkCharacterMemory() {
  const playerId = "player-1024";

  // Recall what is currently true
  const currentResult = await brain.recall({
    user_id: playerId,
    query: "What class is my character?",
  });

  for (const item of currentResult.facts) {
    console.log(item.id);
    console.log(item.fact);
  }

  // Recall what was true on 2026-06-01T00:00:00Z
  const historicalResult = await brain.recall({
    user_id: playerId,
    query: "What class is my character?",
    as_of: "2026-06-01T00:00:00Z",
  });

  for (const item of historicalResult.facts) {
    console.log(item.id);
    console.log(item.fact);
  }
}

checkCharacterMemory();
```

## Qué devuelve recall

El método `recall` devuelve un objeto que contiene `facts`, `units` y `user_id`. Cada elemento recuperado dentro de `facts` incluye el texto almacenado junto con identificadores como `id` y `fact`.

En la primera llamada sin `as_of`, la consulta devuelve el estado actual donde `units` es 1, `user_id` coincide con la entrada y `facts` contiene un elemento cuyo `id` es `8f9f979e-c4da-43cb-b2b3-ff7c2d7f2576` y cuyo campo `fact` indica: "The user switched their character's class to mage."

En la segunda llamada donde `as_of` se establece en `2026-06-01T00:00:00Z`, el servicio responde con lo que era cierto en ese punto anterior en el tiempo. La matriz `facts` devuelta contiene un elemento cuyo `id` es `b86e0fbf-e1ea-4abc-980a-ae96a976e7f4` y cuyo texto de `fact` indica: "The user's character class is ranger."

Al comparar estas dos respuestas, puede ver que el dato anterior fue reemplazado cuando ocurrió el cambio de clase. El servicio de memoria preserva ambos estados y resuelve cuál es relevante en función del punto específico en el tiempo.

## Uso de memoria consciente del tiempo en un agente

Cuando un jugador interactúa con un NPC, el agente ejecuta una consulta de recuperación para obtener contexto relevante. Si la interacción depende de las circunstancias presentes, omitir `as_of` devuelve la clase activa: mago. El NPC saluda al personaje con un diálogo de mago y ofrece hechizos.

Al ejecutar una secuencia de flashback, resolver un diálogo retrospectivo o evaluar una misión completada en junio, el controlador de diálogo suministra `as_of` con la fecha de esa escena. La llamada de recuperación devuelve el dato de que el personaje era un guardabosques. El NPC puede comentar sobre las hazañas pasadas de arquería del jugador con precisión sin confundirlas con su rol actual de lanzador de conjuros.

Los desarrolladores también pueden usar esta distinción para protegerse contra progresiones inventadas. Si un NPC actúa como archivero o narrador, puede consultar múltiples puntos en el tiempo para relatar todo el viaje del viajero: cómo comenzó como guardabosques en la primavera y evolucionó a un lanzador de conjuros para el otoño. Debido a que la clave de prueba devuelve estos datos de demostración de forma segura desde un entorno de pruebas, usted puede construir y verificar la lógica de diálogo de su NPC por completo antes de conectar datos reales de jugadores.

## Pruébelo

Obtenga una clave de prueba gratuita sin tarjeta de crédito para inspeccionar datos de demostración en el entorno de pruebas: https://dev-brain.ai-no-te.io/?ref=blog-game-npc-memory-test-key
