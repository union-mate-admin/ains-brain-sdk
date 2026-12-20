---
title: "Abrufen des früheren Schülerfortschritts mit Test-Keys in AINS Brain"
description: "Erfahren Sie, wie Test-Keys eine Sandbox mit einer vorgefertigten Demo-Person erreichen und wie Sie datierte Fakten zu einem vergangenen Datum vor der Nutzung eines Live-Keys abrufen."
slug: "recalling-student-progress-test-keys-as-of"
lang: "de"
date: "2026-12-12"
topic: "ai-tutor-test-key"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-12","differences":[]}
published: {}
---

## A Lesson in Moving Topics

Betrachten Sie einen automatisierten Tutor, der einen Schüler durch einen Mathematiklehrplan begleitet. Zu Beginn des Jahres, am 2026-02-10T16:00:00Z, notiert der Schüler: "My current maths topic is fractions." Monate vergehen, und am 2026-10-20T16:00:00Z notiert der Schüler: "My current maths topic is now decimals." Später muss der Tutor eine Wiederholungsaufgabe bewerten, die für den 2026-04-01T00:00:00Z angesetzt war.

Ohne ein klares Zeitverständnis tritt ein häufiger Fehler auf: Der Schüler ist zu Dezimalzahlen übergegangen, aber Ihr Tutor stellt weiterhin Bruchaufgaben, oder alternativ nimmt der Tutor an, dass der Schüler selbst während des Frühjahrssemesters immer bei Dezimalzahlen war. Wenn im Kontext der Kursarbeit vom April die Frage gestellt wird "Which maths topic am I on?", unterbricht die Beantwortung mit dem gegenwärtigen Thema die Kontinuität des Lehrplans.

## Why an Agent Gets It Wrong

Ein typischer Agenten-Aufbau stützt sich auf statischen Speicher oder grundlegende Aktualisierungen, die frühere Datensätze überschreiben. Wenn ein Agent einen neuen Zustand aufzeichnet, verschwinden frühere Details. Bei Fragen zu einem früheren Zeitraum fehlt dem Agenten das zeitliche Bewusstsein und er gibt das zurück, was ganz oben im Speicher liegt.

Selbst wenn historische Einträge als rohes Transkript gespeichert werden, ruft die Suche über Transkripte oft neuere Aussagen ab anstelle des Zustands, der zum ausgewählten Zeitpunkt gültig war. Der Agent kann nicht isolieren, was am 2026-04-01T00:00:00Z wahr war von dem, was am 2026-10-20T16:00:00Z wahr wurde.

## The API Idea

AINS Brain ist eine Gedächtnis-API für KI-Agenten: Sie speichert datierte Fakten über jeden Endbenutzer einer App. Der Dienst ist in der öffentlichen Beta aktiv (Tokyo-Region, asia-northeast1).

Um Tests vor dem Einsatz von Guthaben zu ermöglichen, stehen kostenlose Test-Keys ohne Karte zur Verfügung. Live-Keys nutzen Prepaid-Guthaben. Test-Keys berühren niemals echte Daten und werden nie abgerechnet: Sie lesen eine vorgefertigte Demo-Person und schreiben in ihren eigenen kleinen Notizbereich. Jede Antwort gibt live oder sandbox im Header AINS-Environment an. Die Sandbox ist ein Platzhalter: klein, pro Key und nicht in der Qualität des echten Speichers.

Der Dienst bietet das Feature `as_of`, das sich in der Vorschau befindet. Das Setzen von `as_of` bei `recall` antwortet mit den zu diesem Zeitpunkt wahren Fakten, wie sie jetzt bekannt sind. Bei Test-Keys wird `occurred_at` nicht angewendet, sodass `as_of` nur nach den Daten der Demo-Person antwortet. Dies ermöglicht Entwicklern zu überprüfen, wie ihr Agent Zeitleistenabfragen handhabt, bevor auf Live-Benutzer verwiesen wird.

## TypeScript Code Sample

Das Paket `ains-brain` auf npm stellt den Client bereit. Der folgende Code demonstriert die Verwendung von `recall` mit `as_of`:

```ts
import { AinsBrain } from "ains-brain";

// Initialize the client
const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function run() {
  // Recall facts true at a past date
  const recallResponse = await brain.recall({
    user_id: "tutor",
    query: "Which maths topic am I on?",
    as_of: "2026-04-01T00:00:00Z",
  });

  for (const recalledFact of recallResponse.facts) {
    // Print each recalled fact
    console.log(recalledFact.fact);
  }
}

run();
```

## How to Use It in an Agent

Die Integration in einen Agenten-Workflow erfordert vier unkomplizierte Schritte:

1. Erhalten Sie eine eingehende Benutzerfrage oder Wiederholungsaufgabe, die ein bestimmtes Datum betrifft, wie etwa die Auswertung des Fortschritts vom 2026-04-01T00:00:00Z.
2. Rufen Sie `brain.recall` auf und übergeben Sie `user_id`, `query` sowie das Zieldatum in `as_of`.
3. Lesen Sie das zurückgegebene `facts`-Array aus `RecallResponse`. Jeder Eintrag vom Typ `RecalledFact` enthält Felder wie `fact`, `valid_from` und `valid_to`, die darstellen, was zu diesem angeforderten Zeitpunkt wahr war.
4. Übergeben Sie die abgerufenen Fakten an die Logik des Agenten, um die passenden Lernmaterialien auszuwählen.

Während der Entwicklung leitet die Verwendung eines Test-Keys Aufrufe an die Demo-Person weiter, ohne Kosten zu verursachen oder echte Schülerhistorien zu verändern. Sobald das Abrufverhalten überprüft ist, wendet das Ersetzen des Test-Keys durch einen Live-Key exakt dieselbe Logik auf tatsächliche Schülerkonten an.

## Try it

Kostenlose Test-Keys sind ohne Karte verfügbar. Starten Sie das Testen von Gedächtnisabfragen in der Sandbox unter https://dev-brain.ai-no-te.io/?ref=blog-ai-tutor-test-key
