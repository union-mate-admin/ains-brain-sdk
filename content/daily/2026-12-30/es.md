---
title: "Gestión de escrituras pendientes en un asistente de reservas de salón"
description: "Aprenda a gestionar escrituras pendientes 202 con AINS Brain y esperar su estado al almacenar citas de salón."
slug: "handling-pending-salon-booking-writes"
lang: "es"
date: "2026-12-30"
topic: "salon-booking-assistant-pending"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

Un cliente habitual se pone en contacto con su salón para consultar su horario. En febrero, el cliente indicó que su cita habitual para el pelo es los martes a las 9am. Seis meses después, en agosto, el cliente vuelve a comunicarse porque su cita habitual para el pelo se trasladó a los jueves a las 2pm. Cuando el cliente pregunta más tarde cuándo es su cita habitual para el pelo, un asistente sin una gestión adecuada de memoria puede fallar al registrar el cambio u ofrecer el espacio anterior.

Mantener el registro de los cambios de horario es la tarea central para un [salon booking assistant](https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant). Sin embargo, las llamadas de red reales enfrentan ralentizaciones transitorias. Una operación de escritura podría no finalizar de inmediato, dejando a un asistente automatizado inseguro sobre si la hora actualizada del jueves se guardó correctamente. En lugar de adivinar, fallar en silencio o enviar solicitudes duplicadas que podrían desordenar el calendario de citas, un asistente necesita una forma explícita de gestionar resultados asíncronos.

## Por qué las escrituras quedan pendientes

Al guardar un dato de memoria, una escritura puede responder 202 con un request id si el resultado no se puede confirmar a tiempo. Si su código asume que cada llamada exitosa devuelve inmediatamente una lista finalizada de datos almacenados, una escritura no confirmada deja a su aplicación con incertidumbre sobre lo sucedido.

Reintentar a ciegas sin una clave de idempotencia puede provocar entradas duplicadas. Si envía una Idempotency-Key y envía la misma al reintentar, una escritura se almacena una vez y se cobra una vez. Una clave pertenece a la clave API que la envió: otra de sus claves API nunca repite su respuesta. Una clave nueva es una solicitud nueva. Además, cuando una escritura no confirmada devuelve una respuesta 202, reenviar esa escritura mientras está bajo revisión continúa devolviendo 202 mientras duren las 24 horas de la clave, y 409 under_review con la status_url de la primera solicitud después de ellas. Los SDK generan UnderReviewError para ese 409. Adicionalmente, una lectura de estado puede responder 404 durante unos minutos después del 202, hasta que se registre el resultado.

## La idea de la API: esperar el estado de la solicitud

Para gestionar escrituras que responden 202, AINS Brain proporciona métodos integrados y endpoints de estado. El servicio está en beta pública, operando en la región de Tokio (asia-northeast1). Las claves de prueba gratuitas están disponibles sin tarjeta, mientras que las claves activas usan crédito prepago.

Cuando una llamada a `retain` produce un resultado pendiente en lugar de una finalización inmediata, la respuesta incluye `request_id`, `status`, `status_url` y `message`. Puede inspeccionar el resultado usando `getRequest` o esperar hasta que la operación se resuelva usando `waitForRequest`. Ambos métodos verifican la tarea en segundo plano hasta que alcance un estado establecido. La lectura de estado finalmente reporta `stored`, `not_stored` o `review`.

Verificar `isPending` protege su lógica, garantizando que su aplicación lea campos en resultados finalizados solo cuando estén listos. Si `isPending` es true, su código sabe que no debe acceder directamente a los campos de una operación retain completada, evitando errores de ejecución mientras el resultado permanezca sin confirmar.

## Implementación de comprobaciones de solicitudes pendientes

A continuación se muestra un ejemplo en TypeScript que demuestra cómo retener una actualización de cita de salón, detectar si la escritura está pendiente y esperar su estado final usando el SDK.

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function recordSalonAppointment() {
  const userId = "user_salon_101";

  // Retain the updated appointment slot
  const retainResult = await brain.retain(
    {
      user_id: userId,
      occurred_at: "2026-08-12T08:30:00Z",
      text: "My regular hair appointment moved to Thursdays at 2pm.",
    },
    {
      idempotencyKey: "salon-booking-move-2026-08-12",
    }
  );

  if (isPending(retainResult)) {
    // The write outcome could not be confirmed in time
    const pendingId = retainResult.request_id;

    // Wait for the request status to resolve
    const finalStatus = await brain.waitForRequest(retainResult);
    const currentStatus = await brain.getRequest(pendingId);
    return finalStatus.status === "stored" ? currentStatus.status : finalStatus.status;
  } else {
    // The write completed immediately
    const factsCount = retainResult.facts.length;
    return factsCount > 0 ? "stored" : "not_stored";
  }
}
```

Cuando `retain` se completa directamente, devuelve `already_stored`, `facts`, `superseded`, `units` y `user_id`. Cuando devuelve 202, `retain` produce un objeto pendiente que contiene `message`, `request_id`, `status` y `status_url`, mientras que `waitForRequest` y `getRequest` devuelven `at`, `charged`, `op`, `request_id` y `status`.

## Uso de comprobaciones de pendientes en un asistente

Antes de confirmar una actualización de cita a un cliente, inspeccione el valor de retorno de `retain`. Si `isPending` se evalúa como true, no trate la escritura como descartada. Pase la respuesta pendiente o su `request_id` a `waitForRequest` antes de programar más actualizaciones o decirle al cliente que su espacio está asegurado.

Una vez que `waitForRequest` termine, verifique si `status` es `stored`. Si el estado es `stored`, el nuevo espacio del jueves del cliente ha reemplazado al espacio del martes. Si el estado es `review` o `not_stored`, su asistente puede pausar sin duplicar reservas ni proporcionar información contradictoria al cliente del salón. Al verificar el estado en lugar de asumir un guardado inmediato, su asistente de salón mantiene registros de reservas consistentes en cada conversación.

## Pruébelo

Gestione escrituras pendientes de forma limpia en sus flujos de trabajo de reservas de salón. Regístrese y comience a construir en https://dev-brain.ai-no-te.io/?ref=blog-salon-booking-assistant-pending
