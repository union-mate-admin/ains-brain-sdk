---
title: "Delegar el acceso de atención al cliente con grants en AINS Brain"
description: "Aprenda a usar grants de AINS Brain para permitir que un usuario consulte la dirección de entrega de otro usuario y revocar el acceso de inmediato."
slug: "support-agent-grants"
lang: "es"
date: "2026-12-23"
topic: "support-agent-grants"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

## A Delivery Dilemma Across Accounts

Un agente de atención al cliente se enfrenta a un problema común: un usuario final desea que un socio o familiar consulte entregas en su nombre. En February, un cliente informa a soporte: "Please ship my orders to 12 Elm Street, Leeds." Siete meses después, en September, el cliente cambia su ubicación: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on."

Ahora suponga que el socio del cliente contacta a su agente de atención al cliente para verificar a dónde van los envíos pendientes. El cliente se mudó, pero su agente de soporte aún envía a la dirección anterior si depende de copias obsoletas, o no encuentra ninguna dirección al consultar la cuenta del socio directamente. Sin una delegación estructurada entre registros, un agente de soporte bloquea consultas legítimas o depende de la duplicación manual de datos entre múltiples perfiles de clientes.

## Why Agents Get Sharing Wrong

Manejar la delegación multiusuario dentro de la lógica de aplicación personalizada a menudo introduce brechas de seguridad y estados de datos desactualizados. Los desarrolladores a veces copian detalles de entrega entre registros de usuarios o comparten identificadores directos entre sesiones. Cuando el cliente principal cambia su dirección o decide revocar el permiso, los datos copiados permanecen sin cambios en el perfil del socio. Como resultado, el agente de soporte continúa enviando paquetes a la dirección anterior.

Otro fallo ocurre cuando los agentes confunden los contextos de usuario. El cliente principal nunca tuvo la intención de compartir el control administrativo o los derechos de exportación, pero los permisos ad-hoc a menudo otorgan una amplia visibilidad en el sistema. Si el cliente revoca el permiso, los tokens en caché o los registros replicados provocan que el agente continúe recuperando detalles confidenciales de direcciones después de que terminó el permiso.

Además, la lógica de uso compartido personalizada con frecuencia carece de auditoría de acceso. Cuando un agente de soporte lee una dirección para un usuario secundario, el propietario de la cuenta no tiene un registro claro de quién accedió a sus detalles, cuándo se realizó la consulta o si la autorización todavía estaba activa. Construir comprobaciones de autorización personalizadas para cada acción del agente aumenta la sobrecarga de desarrollo e introduce puntos de fallo donde las comprobaciones de acceso podrían omitirse por completo.

## The Memory API Approach

AINS Brain proporciona memoria para agentes de IA, almacenando datos fechados para cada usuario final. Con la función de uso compartido, un usuario final puede otorgar a otro usuario final de la misma cuenta acceso read o read_write a toda su memoria, opcionalmente hasta una fecha determinada.

Los grants nunca cruzan cuentas. Operaciones sensibles como never_true, delete, export y la gestión de grants permanecen estrictamente en manos del propietario. Además, los grants cubren toda la memoria, no temas individuales. El encabezado AINS-As-User designa a un único usuario final: si se envía vacío, en blanco o más de una vez, la llamada se rechaza con 400. La revocación surte efecto de inmediato. Cuando un usuario autorizado realiza una acción en nombre del propietario, su código suministra la identidad del usuario asistente mediante opciones de solicitud, y cada llamada realizada bajo un grant queda registrada para el propietario.

## TypeScript Implementation

El siguiente código demuestra cómo un propietario almacena datos de direcciones, otorga acceso read a un usuario secundario, consulta la dirección bajo ese grant y finalmente revoca el grant.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function manageSupportSharing() {
  const ownerId = "user-owner-123";
  const assistantUserId = "user-assistant-456";

  // Store the initial address
  const initialRetain = await brain.retain({
    user_id: ownerId,
    text: "Please ship my orders to 12 Elm Street, Leeds.",
    occurred_at: "2026-02-03T10:00:00Z",
  });

  // Store the updated address
  const updatedRetain = await brain.retain({
    user_id: ownerId,
    text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on.",
    occurred_at: "2026-09-14T10:00:00Z",
  });

  // Owner grants read access to another user
  const grant = await brain.createGrant(ownerId, {
    to_user_id: assistantUserId,
    scope: "read",
  });

  // The assistant recalls the current shipping address under the grant
  const recallResult = await brain.recall(
    {
      user_id: ownerId,
      query: "Where should my orders ship?",
    },
    {
      asUserId: assistantUserId,
    }
  );

  // Revoke the grant immediately
  const revoked = await brain.revokeGrant(ownerId, grant.grant_id);

  return {
    initialRetain,
    updatedRetain,
    grant,
    recallResult,
    revoked,
  };
}
```

## The Payoff

Al ejecutar `createGrant`, la llamada devuelve un objeto `Grant` que contiene el `grant_id` asignado, el `to_user_id` receptor, el `scope` concedido configurado en `"read"` y `live` establecido en `true`. Esto establece la autorización sin duplicar ninguna entrada de memoria subyacente.

Cuando `brain.recall` se ejecuta con `asUserId` apuntando al usuario autorizado, accede a los datos actuales del propietario y devuelve un `RecallResult` que contiene la ubicación actualizada de Bristol. El resultado incluye `user_id` establecido en `user-owner-123`, `units` indicando el costo de la consulta facturada y una lista `facts` que presenta el único dato activo: "The user moved and requested orders be shipped to 4 Harbour Road, Bristol from now on." La dirección anterior de Leeds queda sustituida automáticamente.

Llamar a `brain.revokeGrant` devuelve de inmediato un objeto `Grant` donde `live` es `false` y `revoked_at` contiene la marca de tiempo de la cancelación. Una vez revocado, cualquier intento posterior de recall con ese `asUserId` falla de inmediato, asegurando que el acceso se interrumpa limpiamente sin permisos residuales.

## Using Grants in a Support Agent

Cuando un agente de atención al cliente recibe una consulta de un usuario sobre la entrega de otra persona, el agente verifica si existe un grant activo. Al pasar `asUserId` en las opciones de solicitud, el agente opera completamente dentro de los límites establecidos por el propietario de la cuenta.

Debido a que los grants cubren toda la memoria en lugar de temas individuales, el usuario autorizado puede consultar el contexto fechado relevante sin que el agente necesite duplicar registros entre perfiles. El propietario de la cuenta mantiene una supervisión total: cada operación realizada usando `asUserId` se registra en el log de acceso del propietario, visible mediante `brain.listAccess`.

Si un cliente contacta a soporte para revocar el uso compartido, invocar `revokeGrant` finaliza ese acceso al instante en toda su plataforma de atención al cliente. Este diseño evita los problemas habituales de soporte donde un usuario revocado continúa viendo direcciones privadas o donde detalles de destino obsoletos persisten dentro de cuentas secundarias.

## Try it

AINS Brain está disponible en beta pública en la región de Tokyo (asia-northeast1). Hay claves de prueba gratuitas disponibles sin tarjeta, y las claves activas usan crédito prepago. Explore la documentación para desarrolladores y pruebe grants hoy mismo: https://dev-brain.ai-no-te.io/?ref=blog-support-agent-grants
