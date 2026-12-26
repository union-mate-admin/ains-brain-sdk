---
title: "Gestión segura de reintentos en una aplicación de compañía de IA"
description: "Aprenda a utilizar una clave de idempotencia con AINS Brain para reintentar escrituras de memoria de forma segura sin cobros duplicados ni datos almacenados repetidos."
slug: "handling-retries-safely-companion-app"
lang: "es"
date: "2026-12-26"
topic: "ai-companion-retries"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"fail","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["code: retain() takes an object (RetainRequest)"]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

## Una desconexión repentina

En enero, un usuario final compartió una rutina sencilla con una aplicación de diario personal: "Escribo en mi diario todas las mañanas antes de trabajar". Ocho meses después, en septiembre, el usuario ajustó su ritmo diario y registró una actualización: "Ahora escribo en mi diario por la noche, antes de acostarme".

Justo cuando el usuario envió esa rutina nocturna, un error de red transitorio interrumpió la conexión del cliente. La aplicación envió la actualización, pero el paquete de respuesta desapareció.

## Por qué los fallos de red provocan cobros adicionales

Cuando una conexión de red se interrumpe después de que una solicitud llega a un servidor, el cliente no puede saber qué sucedió. ¿Tuvo éxito la escritura antes de que se cerrara el socket, o se perdió el paquete en el camino de entrada?

Si el cliente vuelve a enviar la escritura de memoria sin un identificador, un backend estándar la trata como una entrada completamente independiente. Si la primera escritura sí se completó, la segunda solicitud desencadena trabajo duplicado. Peor aún, en sistemas medidos donde cada escritura consume crédito prepago, el usuario o desarrollador paga dos veces por una sola oración. En un asistente de diario personal, necesita una entrega confiable a través de conexiones móviles inestables sin cobros dobles ni corrupción en el registro de hechos del usuario.

## Reintentos seguros con claves de idempotencia

AINS Brain está en beta pública en la región de Tokio (asia-northeast1). Ofrece almacenamiento de memoria para aplicaciones de usuario final. Su función retain, que está en vista previa, almacena hechos fechados a partir de texto sin procesar. POST /v1/memories almacena texto para un usuario final como hechos, cada uno con la oración de donde provino y cuándo se dijo. Un hecho más nuevo sobre lo mismo reemplaza al más antiguo, y el más antiguo permanece en el historial. No almacena archivos, imágenes ni audio. No decide por sí solo que un hecho almacenado nunca fue cierto. Este comportamiento se prueba frente a un sustituto.

Para evitar registros duplicados y mediciones dobles, AINS Brain admite reintentos seguros mediante una clave de idempotencia. Envíe un Idempotency-Key y envíe el mismo cuando reintente: una escritura se almacena una vez y se cobra una vez. Una clave nueva es una solicitud nueva. Una clave pertenece a la clave API que la envió: otra de sus claves API nunca reproduce su respuesta.

Cuando una escritura tiene éxito en el servidor pero la conexión se corta antes de que el cliente lea la respuesta, el cliente reintenta con exactamente la misma clave. El servicio detecta la clave reutilizada y devuelve la respuesta almacenada en lugar de volver a ejecutar la operación.

## Almacenamiento del hecho con un bucle de reintento

Así es como se conserva la rutina del diario nocturno de un usuario mediante TypeScript y el paquete `ains-brain` en npm. Asignamos una clave estable a la escritura y la reutilizamos si ocurre un fallo de conexión.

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
    // Attempt the initial write
    result = await brain.retain(payload, { idempotencyKey });
  } catch (error) {
    if (error instanceof ConnectionError) {
      // Retry the identical call with the same key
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

Cuando la operación se completa, `brain.retain` se resuelve en una respuesta que contiene `already_stored`, `facts`, `superseded`, `units` y `user_id`. Debido a que se envió exactamente la misma clave en el reintento, la escritura se almacenó una vez y se cobró una vez, devolviendo los hechos y las unidades guardadas sin mediciones dobles.

## Cómo usarlo en un agente

En su aplicación, envuelva la ingesta de diálogo del usuario en una canalización que genere una clave determinista para cada turno o entrada de diario enviada.

Cuando el usuario final envía una entrada de diario, obtenga una cadena de idempotencia a partir de su identificador de mensaje interno. Pase esta cadena a `brain.retain` dentro de las opciones por llamada. Si su proceso en segundo plano o cliente móvil experimenta un tiempo de espera agotado, se desconecta o se reinicia, reinicie la rutina con esa clave idéntica. AINS Brain identifica el intento anterior, devuelve los datos de hechos almacenados sin volver a procesar y protege su crédito prepago contra cobros duplicados.

## Pruébelo

Hay claves de prueba gratuitas disponibles sin tarjeta; las claves activas utilizan crédito prepago.

Comience en https://dev-brain.ai-no-te.io/?ref=blog-ai-companion-retries
