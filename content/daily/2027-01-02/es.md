---
title: "Recuperar hechos a fechas pasadas para un asistente de salón"
description: "Almacene citas de salón con fecha y recupere lo que era cierto en un momento pasado junto con lo que es cierto ahora usando AINS Brain."
slug: "salon-booking-assistant-as-of"
lang: "es"
date: "2027-01-02"
topic: "salon-booking-assistant-as-of"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

Una clienta habitual reserva una cita fija en un salón. En febrero, le dice al asistente que su cita habitual para el pelo es los martes a las 9am. Seis meses después, en agosto, su horario personal cambia y le comunica al personal del salón que su cita habitual para el pelo se trasladó a los jueves a las 2pm. Más adelante, surge una duda con respecto a una cita reservada en abril. Un asistente que solo recuerda el último mensaje o confunde la cronología evaluará las reservas pasadas con respecto a los acuerdos actuales, o se confundirá sobre qué horario era válido durante la primavera.

## The Memory Problem

Cuando una clienta cambia una rutina, los almacenes simples de clave-valor o los historiales de chat suelen fallar. La cita habitual de la clienta se trasladó. Su asistente todavía ofrece el horario anterior, o asume que el nuevo horario siempre fue la preferencia activa en todas las conversaciones anteriores. Si el personal del salón revisa por qué se reservó una cita un martes allá por abril, comprobarlo con los registros actuales hace que esa reserva de abril parezca incorrecta. Cuando un servicio automatizado asume que lo que es cierto hoy siempre fue cierto, podría concluir que se reservó una visita para la clienta equivocada.

Sin conciencia temporal, los registros de memoria sobrescriben la realidad anterior o mezclan dos certezas diferentes que estuvieron activas durante intervalos separados. Descartar hechos sustituidos significa que no puede auditar decisiones anteriores. Por otro lado, mantener cada afirmación sin límites temporales causa confusión cuando dos preferencias contradictorias aparecen juntas en la base de datos.

## How as_of Works

Para gestionar este ciclo de vida, AINS Brain rastrea cuándo ocurrieron los eventos mediante hechos con fecha. La función `as_of` está en vista previa. Cuando pasa `as_of` a una consulta de recuperación, la API responde con los hechos que eran ciertos en esa fecha pasada, según se conocen ahora. El horario anterior aparece antes del cambio, y el nuevo horario aparece después de este. Un hecho considerado nunca cierto nunca aparece. Cuando omite `as_of`, la consulta devuelve lo que es cierto justo ahora.

La función de recuperación en sí también está en vista previa. Al ejecutarse, devuelve hechos que responden a una pregunta con palabras claras, la coincidencia más cercana primero, cada uno con cuándo se dijo, una frase sobre su origen y su frase de origen a menos que ese mensaje también contuviera una afirmación corregida posteriormente como falsa. Existe una limitación conocida para las claves de prueba: occurred_at no se aplica, por lo que as_of responde únicamente mediante las fechas de la persona de demostración.

Para obtener más información sobre este escenario, visite la [Salon booking assistant documentation](https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant).

## TypeScript Implementation

El siguiente código demuestra el almacenamiento de dos actualizaciones de reserva consecutivas con sus fechas históricas exactas, consultando lo que era cierto en abril y consultando lo que es cierto en el presente.

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageAppointments() {
  const userId = "client_482";

  // Store the original appointment set in February
  const firstRetain = await brain.retain({
    user_id: userId,
    text: "My regular hair appointment is on Tuesdays at 9am.",
    occurred_at: "2026-02-05T08:30:00Z",
  });

  if (isPending(firstRetain)) {
    console.log(firstRetain.message);
  } else {
    console.log(firstRetain.facts);
    console.log(firstRetain.units);
  }

  // Store the updated appointment moved in August
  const secondRetain = await brain.retain({
    user_id: userId,
    text: "My regular hair appointment moved to Thursdays at 2pm.",
    occurred_at: "2026-08-12T08:30:00Z",
  });

  if (isPending(secondRetain)) {
    console.log(secondRetain.message);
  } else {
    console.log(secondRetain.superseded);
    console.log(secondRetain.user_id);
  }

  // Recall facts as they stood in April
  const pastRecall = await brain.recall({
    user_id: userId,
    query: "When is my regular hair appointment?",
    as_of: "2026-04-01T00:00:00Z",
  });

  for (const item of pastRecall.facts) {
    console.log(item.fact);
    console.log(item.said_at);
    console.log(item.why);
    console.log(item.source_text);
  }

  // Recall facts as they stand currently
  const currentRecall = await brain.recall({
    user_id: userId,
    query: "When is my regular hair appointment?",
  });

  for (const item of currentRecall.facts) {
    console.log(item.fact);
    console.log(item.effective_from);
    console.log(item.recorded_at);
  }
}

manageAppointments();
```

La llamada `firstRetain` devuelve campos como `facts` y `units`, mientras que `secondRetain` completa `superseded` y `user_id` al actualizar el horario. La respuesta `pastRecall` devuelve `facts` que coinciden con la hora del martes junto con metadatos como `said_at`, `why` y `source_text`, mientras que `currentRecall` devuelve `facts` que contienen el horario actualizado del jueves junto con sus valores `effective_from` y `recorded_at`.

## Using Recalled Facts in an Assistant

AINS Brain no redacta una respuesta por usted; devuelve hechos. Tampoco busca entre usuarios finales a menos que uno haya otorgado acceso. Al gestionar una conversación entrante, su aplicación pasa la pregunta de la clienta al endpoint de recall. Si el usuario pregunta sobre una sesión próxima, realice una recuperación sin especificar una hora pasada para recibir el estado actual. Si el diálogo concierne a una fecha anterior o requiere verificar un conflicto de agenda pasado, proporcione `as_of` configurado para esa hora específica.

Una vez que llegan los hechos, la lógica de su aplicación los presenta al gestor de conversaciones. Como cada registro devuelto proporciona datos verificables sobre cuándo se estableció un detalle, el asistente evita cambios erróneos o programar visitas frente a acuerdos sustituidos. Al inspeccionar `why` y `source_text`, su servicio puede verificar el origen de un acuerdo antes de confirmar una modificación de calendario. Esto protege la continuidad operativa mientras respeta el historial pasado de la clienta.

## Try it

AINS Brain se lanzó el 2026-12-07 y está disponible en fase beta pública en la región de Tokio (asia-northeast1). Hay claves de prueba gratuitas disponibles sin tarjeta, y las claves activas usan crédito prepago. Explore la consola para desarrolladores y pruebe las funciones de memoria en https://dev-brain.ai-no-te.io/?ref=blog-salon-booking-assistant-as-of
