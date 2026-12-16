---
title: "Manejo de escrituras pendientes 202 en un asistente de reservas clínicas"
description: "Maneje resultados de escritura pendientes 202 y verifique el estado de la solicitud antes de reintentar en un asistente de reservas clínicas usando AINS Brain."
slug: "clinic-booking-assistant-pending-writes"
lang: "es"
date: "2026-12-16"
topic: "clinic-booking-assistant-pending"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-16","differences":[]}
published: {}
---

## Mover una cita

Un paciente contacta a su asistente de clínica en febrero. Durante la conversación, el paciente afirma: "Mi cita habitual es los martes a las 9am." Su asistente acepta el mensaje y lo registra en el almacenamiento de usuario. Seis meses después, en agosto, el paciente se comunica nuevamente con una actualización: "Mi cita habitual se trasladó a los jueves a las 2pm."

Sin un sistema de memoria que rastree cambios a lo largo del tiempo, ocurre un fallo común en un asistente de clínica o de reservas: la cita habitual del paciente se trasladó, pero su asistente sigue ofreciendo el espacio anterior. El sistema de reservas consulta notas pasadas, ve una hora de cita de principios de año y proporciona disponibilidades de horario contradictorias o intenta reservar visitas los martes. Para evitar esto, su asistente necesita registrar hechos cronológicos para que las preguntas posteriores se resuelvan con el día correcto.

## Por qué una escritura puede responder 202

Cuando su aplicación envía una cita actualizada al almacenamiento, la red o el procesamiento interno pueden tardar más que el presupuesto de tiempo de espera del cliente. En lugar de mantener la conexión abierta indefinidamente o fallar sin una explicación, la API responde 202 con un request id cuando el resultado de una escritura no se puede confirmar a tiempo.

Cuando esto sucede, los desarrolladores a menudo cometen el error de enviar inmediatamente una escritura idéntica sin rastrear el intento inicial. Enviar un reintento a ciegas puede crear condiciones de carrera u operaciones duplicadas innecesarias. Con AINS Brain, cuando una operación de escritura devuelve 202, GET /v1/requests/{request_id} luego dice stored, not_stored o review.

Una lectura de estado puede responder 404 durante unos minutos después del 202, hasta que se registre el resultado. Debido a este comportamiento, consultar periódicamente con `waitForRequest` o inspeccionar con `getRequest` permite que su código espere a que la solicitud se resuelva limpiamente. Además, enviar un Idempotency-Key garantiza que incluso si envía la misma clave cuando reintenta, una escritura se almacena una vez y se cobra una vez. Un Idempotency-Key pertenece a la clave API que lo envió: otra de sus claves API nunca reproduce su respuesta.

Si un retain termina under review, un reenvío under review recupera su 202 mientras duren las 24 horas de la clave, y 409 under_review con el status_url de la primera solicitud después de ellas; los SDK lanzan UnderReviewError para ese 409.

## Esperar el estado de la solicitud

AINS Brain está disponible en beta pública en la región de Tokio (asia-northeast1). Hay claves de prueba gratuitas disponibles sin tarjeta, mientras que las claves activas utilizan crédito prepago.

El siguiente código TypeScript demuestra cómo enviar una nueva actualización de cita, detectar si la escritura responde 202, esperar su estado y recuperar la hora de cita más reciente.

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

// Retain the updated appointment time
const retainResponse = await brain.retain({
  occurred_at: "2026-08-12T08:30:00Z",
  text: "My regular appointment moved to Thursdays at 2pm.",
  user_id: "clinic",
});

if (isPending(retainResponse)) {
  // Wait for the request status when the write answers 202
  const requestStatus = await brain.waitForRequest(retainResponse);
  console.log(requestStatus.status);
  console.log(requestStatus.charged);
} else {
  console.log(retainResponse.facts);
}

// Query the current regular appointment
const recallResponse = await brain.recall({
  query: "When is my regular appointment?",
  user_id: "clinic",
});

console.log(recallResponse.facts);
```

Cuando `retain` encuentra un resultado no confirmado, se resuelve con un objeto de respuesta pendiente que contiene los campos message, request_id, status y status_url. Pasar este objeto a `brain.waitForRequest` sondea el estado de la solicitud hasta que se estabilice, resolviéndose en una respuesta de estado de solicitud con los campos at, charged, op, request_id y status. Cuando la escritura se completa con éxito, el campo status devuelve stored.

Después de que la escritura se estabiliza, llamar a `brain.recall` con la consulta "When is my regular appointment?" devuelve una respuesta de recuperación con facts, units y user_id. El array facts contiene un hecho recuperado con fact "The user's regular appointment moved to Thursdays at 2pm.", mientras que el hecho de la cita anterior de febrero queda reemplazado.

## Cómo usarlo en un asistente

En un flujo de trabajo de reservas clínicas, las conversaciones alternan entre recopilar solicitudes de pacientes y confirmar acciones frente a las bases de datos de la clínica. Cada vez que un paciente indique un cambio en fechas recurrentes, pase esa afirmación directamente a `brain.retain` con la marca de tiempo y el identificador de usuario correspondientes.

Compruebe siempre si la escritura devolvió un resultado inmediato o un estado pendiente utilizando `isPending`. Si `isPending` devuelve true, su aplicación puede invocar `brain.waitForRequest` o inspeccionar el estado más tarde a través de `brain.getRequest`. Este paso garantiza que el estado de la base de datos se haya asentado antes de que su asistente genere un mensaje de confirmación para el paciente.

Si su asistente necesita reconstruir estados pasados—como verificar qué espacio de cita estaba activo en abril—puede pasar `as_of` configurado en una fecha anterior como abril a `brain.recall`. En ese escenario, la memoria refleja el martes en lugar del jueves, coincidiendo con la realidad histórica del horario en ese momento. Cuando se consulta la disponibilidad actual, la memoria refleja el jueves.

Al esperar a que se resuelvan las escrituras pendientes y gestionar los reintentos mediante claves de idempotencia seguras, su asistente elimina las desviaciones de horarios y mantiene precisas las reservas periódicas.

## Pruébelo

Comience a probar las comprobaciones de estado de escritura pendientes y la memoria clínica fechada en https://dev-brain.ai-no-te.io/?ref=blog-clinic-booking-assistant-pending
