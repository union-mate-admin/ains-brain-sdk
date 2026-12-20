---
title: "Kundensupport-Speicher: Datierte Fakten behalten und abrufen"
description: "Speichern Sie Äußerungen von Endbenutzern mit Zeitstempeln und rufen Sie passende Fakten mit dem AINS Brain SDK in TypeScript ab."
slug: "customer-support-store-and-recall-facts"
lang: "de"
date: "2026-12-11"
topic: "support-agent-store-recall"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":0.98,"on":"2026-12-11","differences":["Comments in the TypeScript code sample are written in German instead of English."]}
published: {}
---

## Ein Lieferadressen-Problem

Ein Kunde wendet sich im Februar mit einer einfachen Anweisung an Ihren Support-Chat: „Please ship my orders to 12 Elm Street, Leeds.“ Das Support-System protokolliert die Nachricht. Mehrere Monate lang verläuft alles ohne Zwischenfälle, und Pakete kommen am gewünschten Ort an. Später im Jahr, im September, kehrt der Kunde zum Support-Chat zurück, um eine Aktualisierung mitzuteilen: „I moved. Ship my orders to 4 Harbour Road, Bristol from now on.“ Kurz nach dieser Aktualisierung wird eine Bestellung aufgegeben.

Dennoch versendet das System das Paket an 12 Elm Street, Leeds.

Der Kunde kontaktiert den Support erneut, verärgert darüber, dass die Sendung trotz ausdrücklicher Anweisungen an die alte Adresse ging. Dieses Szenario stellt ein häufiges Problem im automatisierten Kundenservice dar.

## Warum ein Agent einen Fehler macht

Der Kunde ist umgezogen. Ihr Support-Agent versendet weiterhin an die alte Adresse. Wenn sich Konversationsprotokolle über Monate oder Jahre ansammeln, stößt ein automatisiertes System in seinen Aufzeichnungen auf mehrere widersprüchliche Aussagen. Beide Adressen existieren in früheren Chat-Protokollen.

Ohne nachzuverfolgen, wann jede Aussage erfolgte und wie neue Aussagen frühere ändern, behandelt ein Agent beide Sätze als aktive Fakten. Er findet möglicherweise den früheren Datensatz zuerst, einfach weil er früher protokolliert wurde, oder er gewichtet beide Aussagen gleich. Er kann von sich aus nicht unterscheiden, welche Aussage den aktuellen Status des Kunden widerspiegelt. Er erkennt nicht, dass die Aussage vom September die Aussage vom Februar ersetzt.

## Die API-Idee

AINS Brain ist eine Speicher-API für KI-Agenten. Der Dienst befindet sich in der öffentlichen Beta (Region Tokio, asia-northeast1). Er speichert datierte Fakten über jeden Endbenutzer einer App.

Zwei Kernoperationen adressieren diese Situation: retain und recall. Beide Funktionen befinden sich in der Vorschau.

Die retain-Operation (`POST /v1/memories`) speichert Text für einen Endbenutzer als Fakten, jeweils mit dem Satz, aus dem er stammt, und dem Zeitpunkt, zu dem er geäußert wurde. Ein neuerer Fakt über denselben Gegenstand ersetzt den älteren, und der ältere bleibt im Verlauf erhalten. Er speichert keine Dateien, Bilder oder Audioaufnahmen. Er entscheidet nicht von sich aus, dass ein gespeicherter Fakt niemals wahr war.

Die recall-Operation (`POST /v1/recall`) gibt die Fakten zurück, die eine Frage in einfachen Worten beantworten, die passendste Übereinstimmung zuerst, jeweils mit dem Ausgangssatz, dem Zeitpunkt der Äußerung und einem Satz darüber, woher er stammt. Er verfasst keine Antwort für Sie; er gibt Fakten zurück. Er durchsucht Endbenutzer nicht übergreifend, es sei denn, jemand hat Zugriff gewährt.

Indem Fakten datiert und mit ihren ursprünglichen Quellsätzen verknüpft bleiben, pflegt die API ein genaues Bild dessen, was aktuell wahr ist, während frühere Fakten im Verlauf erhalten bleiben.

## TypeScript-Codebeispiel

Das npm-Paket `ains-brain` verbindet sich direkt mit dem Dienst. So können Sie den Client initialisieren, beide Benutzeraussagen behalten und die Fakten abrufen, die beantworten, wohin Bestellungen versendet werden sollen:

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

// Speichern der ursprünglichen Lieferadresse vom Februar
await brain.retain({
  user_id: "user-123",
  text: "Please ship my orders to 12 Elm Street, Leeds.",
  occurred_at: "2026-02-03T10:00:00Z"
});

// Speichern der aktualisierten Lieferadresse vom September
await brain.retain({
  user_id: "user-123",
  text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on.",
  occurred_at: "2026-09-14T10:00:00Z"
});

// Abrufen der aktiven Fakten, die beantworten, wohin Bestellungen versendet werden sollen
const response = await brain.recall({
  user_id: "user-123",
  query: "Where should my orders ship?"
});

for (const item of response.facts) {
  // Ausgabe des abgerufenen Faktentextes und des Ursprungssatzes
  console.log(item.fact);
  console.log(item.source_text);
}
```

## Wie man es in einem Agenten verwendet

Die Integration in einen Agenten-Workflow umfasst zwei Schritte: das Speichern eingehender Nachrichten während Chat-Interaktionen und das Abrufen von Fakten vor dem Ausführen von Aufgaben.

Wenn eine Support-Chat-Interaktion stattfindet, übergeben Sie den Endbenutzertext zusammen mit dem Zeitstempel `occurred_at` direkt an `brain.retain`. In unserem Beispiel speichert der erste Aufruf den Fakt: „The user wants their orders shipped to 12 Elm Street, Leeds.“ Wenn der Kunde die Änderung im September sendet, rufen Sie `brain.retain` erneut mit `text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on."` und `occurred_at: "2026-09-14T10:00:00Z"` auf. Die retain-Methode speichert den neuen Fakt: „The user moved and requested orders be shipped to 4 Harbour Road, Bristol from now on.“ Unter dem zurückgegebenen Array `superseded` listet sie den älteren Fakt auf und bestätigt damit, dass die Februar-Adresse ersetzt wurde.

Wenn eine Aktion Kundendetails erfordert, wie etwa der Versand einer Bestellung oder das Beantworten einer Kundenanfrage, rufen Sie `brain.recall` mit einer Frage wie „Where should my orders ship?“ auf. Die API prüft die gespeicherten Fakten für diesen Benutzer. Anstatt veraltete Daten zurückzugeben, liefert `brain.recall` den aktiven Fakt, der auf 4 Harbour Road, Bristol verweist. Jedes zurückgegebene Element in `response.facts` bietet strukturierte Eigenschaften wie `fact`, `source_text`, `said_at`, `effective_from` und `why`. Die Eigenschaft `why` liefert einen Satz, der erklärt, woher der Fakt stammt, sodass der Agent nachvollziehen kann, warum eine bestimmte Adresse gewählt wurde.

Falls Ihre Anwendung jemals wissen muss, was zu einem bestimmten Zeitpunkt in der Vergangenheit gültig war, akzeptiert `brain.recall` auch einen `as_of`-Zeitstempel. Beispielsweise liefert der Aufruf von `brain.recall` mit `as_of: "2026-05-01T00:00:00Z"` den früheren Fakt zutage: „The user wants their orders shipped to 12 Elm Street, Leeds.“ Diese Fähigkeit stellt sicher, dass Ihre Support-Aufzeichnungen über die Zeit hinweg vollständig nachvollziehbar bleiben, ohne Versandfehler im aktuellen Betrieb zu riskieren.

## Ausprobieren

AINS Brain ist in der öffentlichen Beta verfügbar (Region Tokio, asia-northeast1). Kostenlose Testschlüssel sind ohne Karte verfügbar; Live-Schlüssel nutzen Prepaid-Guthaben. Erfahren Sie mehr und legen Sie los unter https://dev-brain.ai-no-te.io/?ref=blog-support-agent-store-recall
