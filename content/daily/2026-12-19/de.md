---
title: "Sales-Call-Notizen: Fakten zu Kundenkonten mit Daten speichern und abrufen"
description: "Speichern Sie datierte Vertriebsnotizen mit AINS Brain und rufen Sie Fakten für einfache Fragen mit intakten Quellsätzen ab."
slug: "sales-call-notes-store-recall"
lang: "de"
date: "2026-12-19"
topic: "sales-call-notes-store-recall"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-19","differences":[]}
published: {}
---

## Veraltete Fakten zu Kundenkonten

Ein Vertriebsmitarbeiter bereitet sich auf ein anstehendes Gespräch mit einem wichtigen Kundenkonto vor. Zu Beginn des Jahres, im Februar, sprach der Kundenbetreuer während eines geplanten Reviews und gab an, dass ihr Hauptansprechpartner Dana Lee, Leiter der IT, sei. Einige Monate vergingen. Später im Jahr, im September, teilte der Kunde in einem weiteren Telefongespräch ein Personal-Update mit: Ihr Hauptansprechpartner ist nun Sam Ortiz, Leiter der IT.

Wenn sich der Mitarbeiter direkt vor einem Folgegespräch an einen automatisierten Assistenten wendet, ruft der Assistent das veraltete Detail aus früheren Notizen ab. Der Hauptansprechpartner des Kundenkontos hat sich geändert. Ihr Assistent bereitet den Mitarbeiter jedoch weiterhin auf den alten vor.

Dieses Problem tritt auf, wenn Systeme Gesprächsnotizen und Aktualisierungen als undatierte narrative Fragmente behandeln. Ohne Zeitstempel, die direkt an diskrete Fakten gebunden sind, kann die Software nicht erkennen, welche Notiz die aktuelle Realität darstellt und welche der Vergangenheit angehört. Der Mitarbeiter geht mit dem falschen Namen vorbereitet in die Diskussion.

## Die API-Idee

AINS Brain begegnet dieser Herausforderung, indem es eine Memory-API für KI-Agenten bereitstellt, die datierte Fakten über jeden Endbenutzer speichert. Der Dienst ist in der Region Tokio (asia-northeast1) als öffentliche Beta verfügbar und bietet eindeutige Methoden zum Speichern und Abrufen von Fakten im Zeitverlauf. Die `retain`-Funktion befindet sich in der Preview, und die `recall`-Funktion befindet sich ebenfalls in der Preview.

POST /v1/memories speichert Text für einen Endbenutzer als Fakten, jeweils mit dem Satz, aus dem er stammt, und dem Zeitpunkt, zu dem er geäußert wurde. Ein neuerer Fakt über dieselbe Sache ersetzt den älteren, und der ältere bleibt im Verlauf erhalten. Dateien, Bilder oder Audio werden nicht gespeichert. Es entscheidet nicht von sich aus, dass ein gespeicherter Fakt nie wahr war.

POST /v1/recall gibt die Fakten zurück, die eine Frage in einfachen Worten beantworten, die ähnlichste Übereinstimmung zuerst, jeweils mit dem Quellsatz, dem Zeitpunkt der Äußerung und einem Satz darüber, woher er stammt. Es verfasst keine Antwort für Sie; es liefert Fakten zurück. Es durchsucht keine anderen Endbenutzer, es sei denn, ein entsprechender Zugriff wurde gewährt.

Da das System den zeitlichen Verlauf jeder Beobachtung nachverfolgt, kann eine Anwendung einfache Fragen darüber stellen, was heute zutrifft, oder den Zustand eines Kundenkontos zu jedem früheren Zeitpunkt mithilfe des Parameters `as_of` untersuchen.

## TypeScript-Implementierung

Sie können über das offizielle npm-Paket `ains-brain` mit der API interagieren. Die Initialisierung des Clients erfordert einen API-Schlüssel und optionale Konfigurationseinstellungen. In diesem Beispiel speichern wir die im Februar aufgezeichnete Notiz, speichern die im September aufgezeichnete Ersatznotiz und führen dann zwei Abfragen durch: eine für aktuelle Fakten und eine für historische Fakten mit Stand Mai.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

// Store the initial note from the call in February
const firstNote = await brain.retain({
  user_id: "sales",
  text: "Our main contact is Dana Lee, head of IT.",
  occurred_at: "2026-02-20T15:00:00Z",
});

// Store the replacement note from the call in September
const secondNote = await brain.retain({
  user_id: "sales",
  text: "Our main contact is now Sam Ortiz, head of IT.",
  occurred_at: "2026-09-01T15:00:00Z",
});

// Recall the active contact for the account
const currentRecall = await brain.recall({
  user_id: "sales",
  query: "Who is our main contact?",
});

// Recall the contact as of May
const pastRecall = await brain.recall({
  user_id: "sales",
  query: "Who is our main contact?",
  as_of: "2026-05-01T00:00:00Z",
});

console.log(secondNote);
console.log(currentRecall.facts[0].fact);
console.log(pastRecall.facts[0].fact);
```

## Ergebnis

Beim Speichern der aktualisierten Aussage gibt secondNote ein `RetainResponse` zurück, bei dem die Liste `facts` den neuen Fakt mit der ID `dbab98df-45ff-4e50-9595-018ceeebdbe7` und dem Faktentext "Our main contact is now Sam Ortiz, head of IT." enthält. Das Array `superseded` enthält den früheren Eintrag mit der ID `840a6d27-4e05-40ee-9cac-c01c6bf96f6d` und dem Faktentext "Our main contact is Dana Lee, head of IT."

Bei der Überprüfung der Recall-Ergebnisse liefert die aktuelle Abfrage Sam Ortiz als aktiven Fakt zurück. Im Gegensatz dazu gibt die Ausführung der Recall-Abfrage mit `as_of` auf ein Datum im Mai Dana Lee als aktiven Fakt zu diesem Zeitpunkt zurück. Jedes innerhalb von `facts` zurückgegebene Element implementiert das Interface `RecalledFact` und stellt `fact`, `source_text`, `said_at`, `why`, `effective_from`, `recorded_at`, `status`, `valid_from` und `valid_to` bereit.

## Einsatz von Memory in einem Agenten

Um dieses Muster in Ihre Agenten-Pipeline zu integrieren, rufen Sie `brain.retain()` nach jedem Kundengespräch oder Interaktionstranskript auf. Übergeben Sie den Text der Konversation, die Kundenkennung unter `user_id` und den genauen Zeitstempel des Gesprächs unter `occurred_at`.

Wann immer der Agent einen Vertriebsmitarbeiter vor einem bevorstehenden Treffen unterstützt, verlassen Sie sich nicht auf eine unstrukturierte Suche über nicht indizierte Meeting-Protokolle. Senden Sie stattdessen eine gezielte Frage über `brain.recall()` mit `query` auf das gesetzt, was der Mitarbeiter wissen muss, wie etwa "Who is our main contact?".

Die API gibt strukturierte Fakten zurück, die direkt mit ihrem Quellsatz und Timeline-Metadaten verknüpft sind. Ihr Agent kann `fact` und `source_text` aus dem zurückgegebenen Array `facts` auslesen, um präzise Vorbereitungsnotizen für den Mitarbeiter zusammenzustellen. Falls ein Mitarbeiter jemals verstehen muss, wie ein Kundenkonto in einem vergangenen Quartal aufgestellt war, liefert die Angabe des Parameters `as_of` den Zustand, der zu diesem Zeitpunkt galt.

Dieser Ansatz hält Informationen zu Kundenkonten korrekt, wenn Teammitglieder ihre Rollen wechseln, und verhindert, dass Ihr Agent Mitarbeiter mit veralteten Ansprechpartnern vorbereitet.

## Ausprobieren

Kostenlose Testschlüssel ohne Kreditkarte verfügbar; Live-Schlüssel nutzen Prepaid-Guthaben.

Starten Sie unter https://dev-brain.ai-no-te.io/?ref=blog-sales-call-notes-store-recall
