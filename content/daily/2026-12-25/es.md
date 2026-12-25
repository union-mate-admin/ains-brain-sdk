---
title: "Exportación de memoria de estudiantes en un tutor de IA con AINS Brain"
description: "Exporte el historial completo de estudiantes como JSON con AINS Brain, incluso cuando su saldo prepago esté vacío."
slug: "export-ai-tutor-student-memory"
lang: "es"
date: "2026-12-25"
topic: "ai-tutor-export"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"fail","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["facts: field name not in the API spec or SDK: user_1"]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

## When an AI tutor loses track of student progress

Un estudiante inicia sesión en una aplicación de tutor de IA. En febrero, el estudiante le comunica al asistente que su tema actual de matemáticas son las fracciones. El tutor registra esta nota y comienza a proporcionar ejercicios de fracciones. Ocho meses después, en octubre, el estudiante regresa y anuncia que su tema actual de matemáticas ahora son los decimales.

Sin una forma estructurada de almacenar hechos fechados para cada estudiante, un agente comete errores. El estudiante avanzó a los decimales. Su tutor todavía asigna ejercicios de fracciones. Falla al ajustarse porque el historial de chat se trunca o carece de límites cronológicos claros. Cuando un padre, un profesor o un estudiante solicita un registro completo de todos los hitos de estudio registrados, la aplicación tiene dificultades para armar un resumen limpio a partir de registros de diálogo fragmentados.

Peor aún, en muchas configuraciones automatizadas, las utilidades administrativas fallan inesperadamente si una cuenta se queda sin crédito prepago. Si un estudiante o un administrador solicita un archivo de registros almacenados mientras el saldo de facturación está agotado, la plataforma podría bloquearles el acceso. Una aplicación necesita una forma de almacenar hechos limpios por fecha, mantener a los estudiantes aislados y permitir descargas completas de datos en cualquier momento sin interrupciones de facturación.

## Durable student memory and export

AINS Brain es una API de memoria para agentes de IA que almacena hechos fechados sobre cada usuario final de una aplicación. El servicio está activo en beta pública en la región de Tokio (asia-northeast1). Aplica aislamiento a nivel de API: los datos de cada cuenta están separados de los de cualquier otra cuenta. La memoria de cada usuario final se almacena por separado de la de otros usuarios finales. Entre los usuarios finales de una cuenta, la API confía en el user_id que envía su servidor: cualquier clave de la cuenta puede actuar en nombre de cualquiera de sus usuarios finales.

Para gestionar registros a lo largo del tiempo, la API proporciona operaciones dedicadas para ingestión, recuperación y extracción de datos. La función de exportación le permite obtener un archivo histórico completo en una sola llamada. Específicamente, GET /v1/users/{user_id}/export devuelve todo lo almacenado para ese usuario final como JSON. Nunca se rechaza por saldo vacío. Incluso cuando una cuenta ha agotado sus créditos prepagos y no puede retener nuevas memorias, su aplicación aún puede recuperar todo lo almacenado para cualquier estudiante.

## Exporting student data with the TypeScript SDK

Puede interactuar con la API utilizando el paquete oficial `ains-brain` en npm. Hay claves de prueba gratuitas disponibles sin tarjeta; las claves en vivo utilizan crédito prepago.

El siguiente ejemplo de TypeScript inicializa el cliente, registra el estado inicial del estudiante en febrero, registra la transición de tema en octubre y luego llama a `exportUser` para recuperar todo lo almacenado para el estudiante:

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function main() {
  const userId = "user_1";

  // Retain the topic studied in February
  const firstRetain = await brain.retain({
    occurred_at: "2026-02-10T16:00:00Z",
    text: "My current maths topic is fractions.",
    user_id: userId,
  });

  // Retain the topic studied in October
  const secondRetain = await brain.retain({
    occurred_at: "2026-10-20T16:00:00Z",
    text: "My current maths topic is now decimals.",
    user_id: userId,
  });

  // Export everything stored for this end user
  const exportedData = await brain.exportUser(userId);

  console.log(firstRetain.user_id);
  console.log(secondRetain.units);
  console.log(secondRetain.superseded);
  console.log(exportedData);
}

main();
```

## The payoff

Justo después de ejecutar esta rutina, la aplicación recibe una confirmación estructurada de cada llamada.

Al llamar a `retain`, la API devuelve una respuesta que contiene los campos `already_stored`, `facts`, `superseded`, `units` y `user_id`. Cada entrada dentro de `facts` incluye `fact`, `id`, `recorded_at`, `valid_from` y `valid_to`. Cuando llega la declaración de octubre, el array `superseded` devuelto contiene el identificador del hecho anterior sobre fracciones, confirmando que el estudiante ha progresado.

Llamar a `exportUser` genera inmediatamente la carga útil JSON completa que contiene todo lo almacenado para ese usuario final. Los datos exportados contienen todos los hechos históricos registrados a lo largo de la línea de tiempo. Debido a que la llamada de exportación nunca se rechaza por saldo vacío, su aplicación siempre puede inspeccionar y recuperar datos almacenados de estudiantes, incluso durante interrupciones de facturación o revisiones administrativas.

## Using the export in an agent

En un tutor de IA de producción, puede integrar este flujo de trabajo de exportación en varias responsabilidades estándar del backend:

Primero, haga que la ingestión de temas forme parte del flujo conversacional normal. Cuando un estudiante explique lo que está estudiando, pase la declaración a `brain.retain` junto con la fecha exacta en que ocurrió. El servicio mantiene la cronología e identifica el conocimiento reemplazado.

Segundo, respalde los informes administrativos y las descargas de los estudiantes. Cuando un educador desee una auditoría curricular completa o un estudiante descargue su portafolio de aprendizaje, active `brain.exportUser`. Debido a que la llamada devuelve todo lo almacenado para ese usuario final como JSON, su servidor no necesita rastrear transcripciones conversacionales ni unir registros de sesión parciales.

Tercero, garantice una seguridad operativa continua. Debido a que el endpoint de exportación nunca se rechaza por saldo vacío, las solicitudes de datos de usuario y las copias de seguridad de seguridad nunca fallarán debido a créditos prepagos agotados. Puede extraer de forma confiable el estado del usuario final siempre que sea necesario.

## Try it

Para comenzar a crear memoria de estudiante persistente en su aplicación, explore la documentación y cree una clave en https://dev-brain.ai-no-te.io/?ref=blog-ai-tutor-export
