---
title: "Auditoría de autorizaciones de memoria para asistentes de reservas en clínicas"
description: "Aprenda cómo otorgar acceso a la memoria de un asistente de reservas clínicas y listar cada llamada realizada por otros usuarios bajo las autorizaciones de un usuario, de la más reciente a la más antigua."
slug: "clinic-booking-assistant-access-audit"
lang: "es"
date: "2026-12-22"
topic: "clinic-booking-assistant-access"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"fail","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["facts: field name not in the API spec or SDK: delegate_user"]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-22","differences":[]}
published: {}
---

## Mover citas en un asistente de clínica

Un paciente se comunica con un asistente de reservas de una clínica en febrero con una programación regular: los controles periódicos ocurren los martes a las 9am. Seis meses después, en agosto, el paciente reprograma esa visita recurrente para los jueves a las 2pm.

Cuando un asistente de clínica gestiona reservas, surgen complicaciones si otra persona interactúa con la programación del paciente. Por ejemplo, un familiar o coordinador de atención podría verificar los horarios de las citas o solicitar un ajuste en nombre del paciente. Si un asistente no administra los permisos con claridad, corre el riesgo de exponer datos entre usuarios o confundir la cronología de los cambios. Si la cita regular del paciente cambió de horario y su asistente todavía ofrece el intervalo anterior, o si la reserva se efectúa para el paciente equivocado, la confianza se quiebra de inmediato. Peor aún, sin un registro de auditoría estricto, el paciente no puede verificar quién examinó su programación, qué consultas se ejecutaron o cuándo ocurrió el acceso delegado.

## Delegar acceso y rastrear llamadas

AINS Brain proporciona memoria para un asistente almacenando hechos con fecha para cada usuario final. También resuelve la visibilidad entre usuarios mediante autorizaciones explícitas. Con las autorizaciones, un usuario final puede otorgar a otro usuario final de la misma cuenta acceso read o read_write a toda su memoria, opcionalmente hasta una fecha determinada. Las autorizaciones cubren toda la memoria, no temas específicos, y nunca cruzan cuentas distintas. Las acciones sensibles como never_true, delete, export y la administración de autorizaciones permanecen bajo el control del propietario.

Cuando un usuario autorizado realiza una operación en nombre del propietario, la solicitud especifica al delegado a través de las opciones de la solicitud usando `asUserId`. Este valor se asigna al encabezado subyacente. Si el encabezado se envía vacío, en blanco o más de una vez, la llamada se rechaza con 400. Una vez configurado, cada llamada realizada bajo una autorización queda registrada para el propietario. El propietario puede inspeccionar esta actividad en GET /v1/users/{user_id}/access, o invocando `listAccess` en el SDK. La llamada recupera el registro de las llamadas realizadas bajo las autorizaciones del usuario, ordenadas de la más reciente a la más antigua. La revocación entra en vigor en el acto, deteniendo de inmediato cualquier llamada delegada adicional.

## Implementar autorizaciones e inspección de acceso

El siguiente ejemplo en TypeScript muestra cómo almacenar hechos de citas, emitir una autorización, consultar la programación en nombre del paciente y recuperar el registro de auditoría de los accesos.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

// Store the initial appointment fact in February
const initial = await brain.retain({
  user_id: "clinic",
  text: "My regular appointment is on Tuesdays at 9am.",
  occurred_at: "2026-02-05T08:30:00Z",
});

// Store the change eight months later in August
const updated = await brain.retain({
  user_id: "clinic",
  text: "My regular appointment moved to Thursdays at 2pm.",
  occurred_at: "2026-08-12T08:30:00Z",
});

// Create a read grant for another user of the same account
const grant = await brain.createGrant("clinic", {
  to_user_id: "delegate_user",
  scope: "read",
});

// Query the current appointment on behalf of the owner
const recallResult = await brain.recall(
  {
    user_id: "clinic",
    query: "When is my regular appointment?",
  },
  {
    asUserId: "delegate_user",
  }
);

// Retrieve every call made under the owner grants
const accessHistory = await brain.listAccess("clinic", {
  limit: 10,
});

const grantId = grant.grant_id;
const facts = recallResult.facts;
const totalUnits = recallResult.units;
```

## Los registros resultantes

Inmediatamente después de crear la autorización, `brain.createGrant` devuelve un objeto `GrantInfo` que contiene los campos `grant_id`, `created_at`, `expires_at`, `live`, `revoked_at`, `scope` y `to_user_id` asignados. Cuando está activa, `live` es true.

Cuando el delegado recupera la cita utilizando `asUserId`, `brain.recall` devuelve una respuesta `RecallResponse` que contiene `facts`, `units` y `user_id`. Dentro de `facts`, cada elemento `RecalledFact` incluye `id`, `fact`, `valid_from`, `valid_to`, `effective_from`, `recorded_at`, `said_at`, `source_text`, `status` y `why`. Para esta consulta, el hecho devuelto contiene el id `5ac90f6d-6086-48cc-8142-f5d6ec6759ad` con la cadena del hecho que indica que la cita regular del usuario se movió a los jueves a las 2pm. El hecho previo con el id `9019ebe8-2b9d-4c07-9b17-9fe37776119e` fue reemplazado.

Finalmente, la llamada a `brain.listAccess` devuelve los registros de auditoría bajo `AccessRecord`. Enumera cada llamada realizada por otros usuarios bajo las autorizaciones de un usuario, de la más reciente a la más antigua. Esto confirma con exactitud cuándo recuperó el delegado los datos de las citas.

## Integración con un asistente

Para integrar autorizaciones de memoria de forma ordenada en el flujo de trabajo de un asistente de reservas de clínica, considere estas prácticas de arquitectura:

1. Emitir autorizaciones explícitas. Cuando un usuario final autorice a un asistente o a otra persona a interactuar con su programación, invoque `brain.createGrant` con el ámbito `read` o `read_write`. Recuerde que las autorizaciones cubren toda la memoria, no temas específicos, y permanecen dentro de la misma cuenta.

2. Identificar siempre a los delegados. Cuando se realice una acción en nombre del propietario, proporcione `asUserId` en las opciones de la solicitud. Debe existir una autorización activa con el ámbito adecuado, o la llamada fallará. Asegúrese de que su aplicación nunca envíe un identificador de delegado vacío o en blanco, ya que cualquier encabezado vacío, en blanco o repetido provoca que el servicio rechace la solicitud con 400.

3. Ofrecer transparencia al propietario. Utilice `brain.listAccess` para mostrarle al paciente quién accedió a sus registros. Debido a que las llamadas se listan de la más reciente a la más antigua, los propietarios pueden auditar las consultas y modificaciones entrantes para detectar cualquier actividad inesperada.

4. Finalizar el acceso al concluir las citas. Cuando un cuidador o un asistente externo complete su labor, llame a `brain.revokeGrant`. La revocación tiene efecto inmediato, protegiendo la memoria del paciente contra futuras lecturas o escrituras delegadas.

## Pruébelo

AINS Brain está disponible en beta pública en la región de Tokio (asia-northeast1). Se ofrecen claves de prueba gratuitas sin tarjeta, y las claves activas utilizan saldo prepago. Explore el portal de desarrolladores y obtenga su clave de API en https://dev-brain.ai-no-te.io/?ref=blog-clinic-booking-assistant-access
