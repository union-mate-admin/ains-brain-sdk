---
title: "Auditar el acceso a memoria compartida en un asistente de reservas de salón"
description: "Aprenda a otorgar acceso a la memoria entre usuarios e inspeccionar cada llamada realizada bajo esas concesiones en un asistente de reservas de salón usando el SDK de AINS Brain."
slug: "audit-shared-memory-salon-booking"
lang: "es"
date: "2027-01-01"
topic: "salon-booking-assistant-access"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2027-01-01","differences":[]}
published: {}
---

Un cliente llama a un salón para organizar sesiones recurrentes de peluquería. En febrero, el cliente registró su cita habitual para los martes a las 9am. Seis meses después, en agosto, la cita habitual se trasladó a los jueves a las 2pm. Cuando otra persona llama para consultar la agenda o modificar una cita en nombre de ese cliente, la confusión ocurre fácilmente si el software consulta un horario desactualizado o reserva para el cliente equivocado.

## El problema con las agendas de salón compartidas

En un entorno de salón concurrido, una persona a menudo coordina citas para otro familiar o colega. Un asistente personal puede organizar sesiones de peinado para su empleador, o un cónyuge puede reservar un corte de rutina para su pareja. Cuando dos personas distintas interactúan con el sistema del salón, los cambios pueden extraviarse. La cita habitual del cliente cambió, pero un asistente sin memoria compartida todavía ofrece el horario anterior.

Para coordinar correctamente, el asistente que actúa en nombre del cliente necesita acceso autorizado a la memoria de ese cliente. Cuando un asistente pregunta sobre citas recurrentes, el sistema debe leer los datos almacenados del cliente principal en lugar de mantener notas aisladas que se desincronizan. Pero los encargados del salón y los clientes también requieren transparencia. Deben saber quién accedió a la agenda, cuándo accedieron y qué acciones se llevaron a cabo bajo permisos delegados. Sin un registro de auditoría, ni el salón ni el cliente pueden verificar quién cambió una reserva o leyó preferencias privadas de visitas.

## Acceso delegado y registros de auditoría en AINS Brain

AINS Brain aborda este escenario mediante el uso compartido entre usuarios finales mediante concesiones. Un usuario final puede otorgar a otro usuario final de la misma cuenta acceso read o read_write a toda su memoria, opcionalmente hasta una fecha. Cada llamada realizada bajo una concesión se registra para el propietario. Puede explorar este flujo en detalle en la [salon booking assistant guide](https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant).

Existen límites claros sobre cómo funcionan las concesiones. Las concesiones nunca cruzan cuentas. Las funciones never_true, deleteUser, exportUser y la gestión de concesiones permanecen con el propietario. Las concesiones cubren toda la memoria, no temas; el uso compartido parcial de temas es una limitación conocida. Además, la cabecera AINS-As-User designa a un único usuario final: enviada vacía, en blanco o más de una vez, la llamada se rechaza con 400.

Cuando los usuarios autorizados realizan acciones, el servicio registra esas llamadas para el propietario de la memoria. El propietario puede listar cada llamada que otros usuarios hicieron bajo las concesiones de un usuario, primero las más recientes, a través del método de listado de acceso. Si el permiso debe eliminarse, la revocación surte efecto de inmediato, deteniendo todas las llamadas posteriores al instante.

## Implementación de concesiones y revisión de acceso en TypeScript

El siguiente ejemplo muestra cómo configurar el acceso delegado entre dos usuarios finales y revisar las operaciones registradas utilizando el paquete ains-brain.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageSalonGrants() {
  const ownerUserId = "client_456";
  const delegateUserId = "assistant_789";

  // Grant read and write access to the assistant
  const grant = await brain.createGrant(ownerUserId, {
    to_user_id: delegateUserId,
    scope: "read_write",
  });

  // Inspect access records for the owner memory
  const accessLog = await brain.listAccess(ownerUserId, {
    limit: 10,
  });

  return { grant, accessLog };
}

manageSalonGrants();
```

La llamada createGrant devuelve un objeto Grant que contiene created_at, expires_at, grant_id, live, revoked_at, scope y to_user_id. La llamada listAccess devuelve un objeto AccessRecord que contiene las operaciones registradas realizadas por otros usuarios bajo las concesiones del propietario.

## Cómo usar los registros de acceso en su asistente

Integrar esto en su flujo de reservas de salón comienza cuando un cliente delega autoridad a un asistente. El sistema del salón inicia `createGrant` con el alcance apropiado, como read_write o read. Una vez activo, el asistente puede consultar cuándo es la cita habitual de peluquería, y el sistema recupera el horario actualizado del jueves en lugar del horario obsoleto del martes.

Cada vez que el asistente realiza una acción de recall o retain en nombre del propietario, su servicio pasa el identificador del asistente en las opciones de solicitud por llamada usando asUserId. El servicio valida que exista una concesión activa del propietario a ese delegado específico. Cada llamada ejecutada bajo esa concesión se registra directamente en el registro del propietario.

Llamar a `listAccess` proporciona al cliente principal un registro de auditoría inmediato. Si una cita se mueve de forma inesperada, el propietario puede ver cada llamada que otros usuarios realizaron bajo sus concesiones, primero las más recientes. Si surge algún problema o la relación finaliza, llamar a `revokeGrant` cancela el acceso delegado de inmediato, impidiendo cualquier acción adicional bajo esa concesión.

## Pruébelo

AINS Brain está disponible en beta pública en la región de Tokio (asia-northeast1). Hay claves de prueba gratuitas disponibles sin tarjeta, y las claves activas utilizan crédito prepagado. Configure su asistente de reservas de salón visitando https://dev-brain.ai-no-te.io/?ref=blog-salon-booking-assistant-access
