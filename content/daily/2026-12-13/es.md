---
title: "Auditoría del acceso a memoria compartida en apps de acompañamiento con IA"
description: "Aprenda a otorgar acceso entre usuarios finales y auditar cada llamada realizada bajo esas concesiones en AINS Brain."
slug: "auditing-shared-memory-access-companion-apps"
lang: "es"
date: "2026-12-13"
topic: "ai-companion-access"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-13","differences":[]}
published: {}
---

## Compartir memoria en una app de acompañamiento con IA

Considere a un usuario final que realiza un seguimiento de sus rutinas diarias dentro de una app de acompañamiento o de diario personal con IA. El 2026-01-12T07:30:00Z, el usuario registra un horario sencillo:

> "I write in my journal every morning before work."

Pasan varios meses. El 2026-09-08T21:00:00Z, su estilo de vida cambia y actualiza su registro:

> "I now write in my journal in the evening, before bed."

En muchas experiencias de reflexión o acompañamiento, las personas colaboran. Un usuario puede conectarse con una pareja, coach o compañero de rendición de cuentas para compartir hábitos diarios, rutinas o comprobaciones de estado de ánimo. Cuando los usuarios comparten metas, un compañero de rendición de cuentas podría necesitar visibilidad sobre esas reflexiones. Un usuario otorga a otro usuario acceso para leer sus registros almacenados. Sin embargo, compartir reflexiones personales plantea una necesidad fundamental de confianza y transparencia: el propietario debe ver con exactitud quién accedió a su memoria, qué acciones ocurrieron y cuándo sucedieron.

## Por qué los agentes fallan al compartir

Muchos sistemas transmiten transcripciones directas o filas de bases de datos compartidas entre múltiples usuarios sin comprobaciones de límites ni pistas de auditoría. Cuando un agente accede a hechos en nombre de un compañero, a menudo mezcla registros independientes. Una vez compartidos, el propietario original no tiene constancia de qué llamadas se realizaron bajo ese permiso, si una acción ocurrió ayer o hace meses, o si el acompañante recuperó recuerdos que ya habían expirado.

Un fallo habitual en las herramientas de acompañamiento es la confusión temporal: el usuario trasladó la escritura del diario a la noche. Su app todavía le envía avisos cada mañana. Si un agente consulta un punto temporal anterior sin considerar los cambios, o si un compañero de rendición de cuentas consulta el cronograma sin los filtros temporales adecuados, el agente devuelve hábitos obsoletos.

Sin un registro de auditoría explícito, el usuario no puede verificar si su compañero consultó su hábito de diario nocturno o si, por el contrario, se recuperó una entrada matutina más antigua. Además, los permisos pueden prolongarse indefinidamente si no existe un mecanismo directo para revisar los alcances otorgados y observar la actividad en directo. Cuando la delegación se gestiona de manera implícita, los usuarios pierden el control sobre quién lee sus diarios privados.

## La idea de la API: Concesiones y registros de acceso

AINS Brain opera en beta pública en la región de Tokio (asia-northeast1). Proporciona memoria para aplicaciones almacenando hechos fechados para cada usuario final. Para permitir la colaboración mientras se protege la privacidad, AINS Brain incluye el uso compartido entre usuarios finales mediante concesiones.

Un usuario final puede otorgar a otro usuario final de la misma cuenta acceso read o read_write a toda su memoria, opcionalmente hasta una fecha. Las concesiones cubren toda la memoria, no temas, y las concesiones nunca cruzan cuentas. La revocación surte efecto de inmediato. Las acciones administrativas confidenciales como never_true, delete, export y la gestión de concesiones permanecen con el propietario.

Cuando un colaborador interactúa con los hechos del propietario, la llamada establece la opción por llamada `asUserId`. La cabecera AINS-As-User designa a un usuario final: enviada vacía, en blanco o más de una vez, la llamada se rechaza con 400. La llamada tiene éxito únicamente si existe una concesión activa y válida entre esos usuarios dentro de la misma cuenta.

De forma crucial, cada llamada realizada bajo una concesión se registra para el propietario. Al llamar a `listAccess`, el propietario puede listar cada llamada que otros usuarios realizaron bajo las concesiones de un usuario, las más recientes primero. Esto proporciona visibilidad completa sobre cada operación de recall o retain ejecutada sobre sus registros.

## Ejemplo de código en TypeScript

Instale el SDK utilizando el paquete `ains-brain`. El siguiente ejemplo demuestra cómo crear una concesión, recuperar hechos en nombre del propietario mediante `asUserId` y listar los registros de acceso resultantes.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageSharing(ownerUserId: string, collaboratorUserId: string) {
  // Almacenar el hábito matutino inicial
  await brain.retain({
    user_id: ownerUserId,
    text: "I write in my journal every morning before work.",
    occurred_at: "2026-01-12T07:30:00Z",
  });

  // Registrar el cambio de hábito hacia la noche
  await brain.retain({
    user_id: ownerUserId,
    text: "I now write in my journal in the evening, before bed.",
    occurred_at: "2026-09-08T21:00:00Z",
  });

  // Otorgar acceso de lectura al colaborador
  await brain.createGrant(ownerUserId, {
    to_user_id: collaboratorUserId,
    scope: "read",
  });

  // El colaborador lee la memoria del propietario bajo la concesión
  await brain.recall(
    {
      user_id: ownerUserId,
      query: "When do I write in my journal?",
    },
    {
      asUserId: collaboratorUserId,
    }
  );

  // Listar cada llamada que otros usuarios realizaron bajo las concesiones del usuario, las más recientes primero
  const accessLog = await brain.listAccess(ownerUserId, {
    limit: 10,
  });
}
```

## Cómo usarlo en un agente

En su arquitectura de acompañamiento o de diario personal, integre este flujo dondequiera que la interacción del usuario traspase límites:

1. **Establezca la delegación**: Cuando un usuario decida compartir su diario con un compañero de rendición de cuentas o amigo, ejecute `createGrant` sobre el identificador del propietario. Elija `read` o `read_write` según los permisos requeridos.
2. **Transmita la identidad de forma explícita**: Al ejecutar consultas o actualizaciones en nombre del acompañante, suministre `asUserId` conteniendo el identificador delegado en las opciones de la solicitud. La pasarela verifica que exista una concesión activa y asegura que la llamada no cruce cuentas.
3. **Evite errores de cabecera**: Asegúrese de que la cadena del identificador delegado no esté en blanco ni contenga solo espacios en blanco. Enviar una cabecera vacía, en blanco o pasar múltiples valores resulta en un error 400.
4. **Audite la actividad con regularidad**: Dentro de los ajustes o del panel de privacidad de su app de diario, llame a `listAccess` para el propietario. Esto lista cada llamada que otros usuarios realizaron bajo las concesiones de ese usuario, las más recientes primero, facilitando mostrar quién consultó su diario y cuándo.
5. **Revoque concesiones de inmediato**: Si un usuario desconecta a un compañero de rendición de cuentas, llame a `revokeGrant`. La revocación entra en vigor de inmediato, bloqueando cualquier llamada posterior realizada mediante `asUserId`.

## Pruébelo

AINS Brain se encuentra disponible en beta pública en la región de Tokio (asia-northeast1). Claves de prueba gratuitas disponibles sin tarjeta; las claves en producción utilizan crédito prepagado. Explore las concesiones y los registros de auditoría en https://dev-brain.ai-no-te.io/?ref=blog-ai-companion-access
