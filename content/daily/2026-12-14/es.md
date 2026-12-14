---
title: "Eliminación de notas de llamadas de ventas y memoria de usuario en AINS Brain"
description: "Aprenda cómo eliminar todos los hechos, el historial, las concesiones y los registros de acceso para un usuario final en AINS Brain y recibir un comprobante de eliminación."
slug: "sales-call-notes-delete-user-memory"
lang: "es"
date: "2026-12-14"
topic: "sales-call-notes-delete"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-14","differences":[]}
published: {}
---

En los flujos de trabajo de ventas, mantener registros precisos a lo largo de las llamadas es fundamental. Considere un escenario donde un representante de ventas anota detalles de cuentas a lo largo del tiempo. En febrero, una nota de ventas indica que el contacto principal para una cuenta es Dana Lee, responsable de TI. Varios meses después, en septiembre, otra nota de ventas registra que el contacto principal cambió a Sam Ortiz, responsable de TI.

## The Problem with Stale Sales Notes

Cuando un representante de ventas se prepara para una próxima conversación, un asistente que consulta texto no estructurado del pasado puede confundirse fácilmente. El contacto principal de la cuenta cambió. Su asistente todavía prepara al representante con el anterior. Si fragmentos de texto históricos conviven uno al lado del otro sin una comprensión temporalizada, el asistente puede mostrar a Dana Lee en lugar de Sam Ortiz.

Todavía más crítico es el manejo de eventos del ciclo de vida de los datos. Una cuenta o un usuario final podrían solicitar la eliminación completa de su información, o un registro completo de un prospecto podría requerir ser purgado después de cerrar un trato o cancelar una cuenta. Si partes de los registros de conversación permanecen en diferentes tablas o archivos no estructurados, un asistente podría continuar haciendo referencia a detalles que ya no deberían existir. Construir rutinas personalizadas de purga a través de sistemas dispares a menudo deja entradas de historial huérfanas, permisos de acceso residuales o registros de usuario parciales.

## The Memory API Approach

AINS Brain aborda esto almacenando hechos con fecha para cada usuario final. Los datos de cada cuenta están separados de los de cualquier otra cuenta, garantizado por la API. La memoria de cada usuario final se almacena por separado de la de otros usuarios finales.

Cuando llega nueva información, los hechos anteriores pueden reemplazarse automáticamente según el momento en que ocurrieron los eventos. Cuando llega el momento de eliminar un usuario final por completo, AINS Brain proporciona un método limpio: `deleteUser`. Esta única llamada elimina cada hecho, historial, concesión y registro de acceso de ese usuario final, y devuelve un comprobante. Es gratuito y nunca se rechaza por saldo vacío.

AINS Brain se encuentra actualmente disponible en versión beta pública en la región de Tokio (asia-northeast1). Hay claves de prueba gratuitas disponibles sin tarjeta, mientras que las claves en vivo usan saldo prepago.

## TypeScript Implementation

Así es como se almacenan las notas de llamadas, se verifica el contacto actual, se eliminan todos los registros para ese usuario final y se verifica el resultado usando el paquete npm `ains-brain`.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageSalesNotes() {
  const userId = "sales-lead-42";

  // Store the initial call note from February
  const firstNote = await brain.retain({
    user_id: userId,
    text: "Our main contact is Dana Lee, head of IT.",
    occurred_at: "2026-02-20T15:00:00Z",
  });
  console.log("First note facts:", firstNote.facts);

  // Store the updated call note from September
  const updateNote = await brain.retain({
    user_id: userId,
    text: "Our main contact is now Sam Ortiz, head of IT.",
    occurred_at: "2026-09-01T15:00:00Z",
  });
  console.log("Update note superseded:", updateNote.superseded);

  // Recall who the main contact is currently
  const currentContact = await brain.recall({
    user_id: userId,
    query: "Who is our main contact?",
  });
  console.log("Current contact:", currentContact.facts);

  // Delete everything for this end user
  const receipt = await brain.deleteUser(userId);
  console.log("Deletion confirmed:", receipt.deleted);

  // Confirm that facts are cleared
  const remainingFacts = await brain.listFacts(userId);
  console.log("Remaining facts count:", remainingFacts.facts.length);
}

manageSalesNotes();
```

## Inspecting the Results

Justo después de retener la segunda nota de llamada, llamar a `brain.recall` con la consulta "Who is our main contact?" devuelve una `RecallResponse` donde `facts` contiene a Sam Ortiz como el contacto activo, reemplazando la entrada más antigua para Dana Lee.

Cuando se ejecuta `brain.deleteUser(userId)`, purga todo el estado almacenado vinculado a ese usuario final y devuelve una `DeleteResponse` que contiene los campos `deleted`, `deleted_at`, `note`, `receipt_id` y `user_id`. En esta respuesta, `deleted` es true y `user_id` coincide con el identificador pasado a la llamada.

Después de esa eliminación, llamar a `brain.listFacts(userId)` devuelve una `FactsResponse` donde la matriz `facts` está completamente vacía. Cada hecho, registro de historial, concesión y entrada de acceso anteriormente vinculada a ese usuario final ha sido eliminada.

## How to Use It in an Agent

En un asistente de ventas, integrar este flujo de trabajo mantiene precisos los materiales de preparación al tiempo que respeta los límites del ciclo de vida del usuario:

1. Durante o después de una interacción de ventas, envíe notas de llamadas a `brain.retain` junto con la marca de tiempo de cuándo ocurrió la conversación. El servicio aísla los hechos por usuario final y rastrea el orden cronológico.
2. Al preparar a un representante de ventas para una próxima reunión, use `brain.recall` para obtener solo los hechos activos y válidos sobre el contacto. Esto evita que el asistente prepare al representante para un contacto desactualizado cuando cambia el liderazgo.
3. Si una cuenta se cierra o solicita borrar todos los registros almacenados, invoque `brain.deleteUser`. Conserve el `receipt_id` devuelto en los registros de auditoría de su aplicación como prueba de que se realizó la eliminación.
4. Dado que `deleteUser` es gratuito y nunca se rechaza por saldo vacío, las operaciones de higiene de cuentas pueden ejecutarse de manera confiable en cualquier etapa sin afectar su crédito prepago.

Al centralizar las operaciones de memoria a través de estas llamadas, su asistente evita suposiciones obsoletas durante las llamadas de ventas y proporciona una ruta predecible y limpia para la eliminación completa de datos cuando finaliza el ciclo de vida de una cuenta.

## Try it

Comience con una clave de prueba gratuita para gestionar notas de llamadas de ventas y memoria de usuario en https://dev-brain.ai-no-te.io/?ref=blog-sales-call-notes-delete
