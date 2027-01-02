---
title: "Fakten zu vergangenen Zeitpunkten für einen Salon-Assistenten abrufen"
description: "Speichern Sie datierte Salon-Termine und rufen Sie mit AINS Brain ab, was zu einem vergangenen Zeitpunkt galt, zusammen mit dem aktuellen Stand."
slug: "salon-booking-assistant-as-of"
lang: "de"
date: "2027-01-02"
topic: "salon-booking-assistant-as-of"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

Eine Stammkundin bucht einen regelmäßigen Termin in einem Salon. Im Februar teilt sie dem Assistenten mit, dass ihr regulärer Friseurtermin dienstags um 9am stattfindet. Sechs Monate später, im August, ändert sich ihr persönlicher Zeitplan, und sie informiert das Salonpersonal darüber, dass ihr regulärer Friseurtermin auf donnerstags um 2pm verlegt wurde. Später kommt eine Frage zu einem im April gebuchten Termin auf. Ein Assistent, der sich nur an die neueste Nachricht erinnert oder die Chronologie verwechselt, gleicht frühere Buchungen mit aktuellen Vereinbarungen ab oder gerät darüber in Verwirrung, welches Zeitfenster im Frühjahr gültig war.

## Das Speicherproblem

Wenn ein Kunde eine Routine ändert, scheitern einfache Key-Value-Speicher oder Chat-Verläufe häufig. Der reguläre Termin der Kundin wurde verlegt. Ihr Assistent bietet weiterhin das alte Zeitfenster an, oder er geht davon aus, dass das neue Zeitfenster über alle vorherigen Gespräche hinweg die aktive Präferenz war. Wenn Salonmitarbeiter überprüfen, warum ein Termin damals im April an einem Dienstag gebucht wurde, lässt ein Abgleich mit aktuellen Einträgen diese April-Buchung fehlerhaft erscheinen. Wenn ein automatisierter Dienst davon ausgeht, dass das, was heute zutrifft, schon immer zutraf, könnte er zu dem Schluss kommen, dass ein Besuch für den falschen Kunden gebucht wurde.

Ohne zeitliches Bewusstsein überschreiben Speichereinträge entweder die vorherige Realität oder vermengen zwei unterschiedliche Fakten, die in getrennten Zeiträumen aktiv waren. Das Verwerfen abgelöster Fakten führt dazu, dass Sie frühere Entscheidungen nicht nachvollziehen können. Andererseits führt das Aufbewahren jeder Aussage ohne zeitliche Grenzen zu Verwirrung, wenn zwei widersprüchliche Präferenzen nebeneinander in der Datenbank auftauchen.

## Funktionsweise von as_of

Um diesen Lebenszyklus zu verwalten, erfasst AINS Brain über datierte Fakten, wann Ereignisse stattfanden. Die Funktion `as_of` befindet sich in der Vorschau. Wenn Sie `as_of` an eine Recall-Abfrage übergeben, antwortet die API mit den Fakten, die zu diesem vergangenen Datum zutrafen, nach heutigem Kenntnisstand. Das alte Zeitfenster erscheint vor der Verlegung und das neue Zeitfenster danach. Ein Fakt, der niemals zutraf, erscheint nie. Wenn Sie `as_of` weglassen, gibt die Abfrage zurück, was genau jetzt zutrifft.

Die Recall-Funktion selbst befindet sich ebenfalls in der Vorschau. Wenn sie aufgerufen wird, liefert sie Fakten zurück, die eine Frage in einfachen Worten beantworten, die passendste Übereinstimmung zuerst, jeweils mit dem Zeitpunkt der Aussage, einem Satz über die Herkunft sowie dem Quellsatz, es sei denn, diese Nachricht enthielt auch eine seither als unzutreffend korrigierte Aussage. Für Test-Schlüssel besteht eine bekannte Lücke: occurred_at wird nicht angewendet, sodass as_of nur anhand der Daten der Demo-Person antwortet.

Weitere Hintergründe zu diesem Szenario finden Sie in der [Salon booking assistant documentation](https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant).

## TypeScript-Implementierung

Der folgende Code demonstriert das Speichern von zwei aufeinanderfolgenden Buchungsaktualisierungen mit ihren genauen historischen Daten, das Abfragen des Zustands im April und das Abfragen des aktuellen Zustands.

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

Der Aufruf von `firstRetain` gibt Felder wie `facts` und `units` zurück, während `secondRetain` beim Aktualisieren des Zeitfensters `superseded` und `user_id` befüllt. Die Antwort von `pastRecall` liefert `facts`, die der Dienstagszeit entsprechen, zusammen mit Metadaten wie `said_at`, `why` und `source_text`, wohingegen `currentRecall` `facts` mit dem aktualisierten Donnerstags-Zeitfenster sowie den Werten `effective_from` und `recorded_at` zurückgibt.

## Verwendung abgerufener Fakten in einem Assistenten

AINS Brain formuliert keine Antwort für Sie; es gibt Fakten zurück. Es durchsucht auch keine Daten anderer Endbenutzer, es sei denn, jemand hat Zugriff gewährt. Bei der Verarbeitung einer eingehenden Unterhaltung übergibt Ihre Anwendung die Frage des Kunden an den Recall-Endpunkt. Wenn der Benutzer nach einem bevorstehenden Termin fragt, führen Sie einen Abruf durch, ohne einen vergangenen Zeitpunkt anzugeben, um den aktuellen Stand zu erhalten. Wenn sich der Dialog auf ein früheres Datum bezieht oder die Überprüfung eines früheren Terminkonflikts erfordert, übergeben Sie `as_of` mit diesem spezifischen Zeitpunkt.

Sobald die Fakten eintreffen, übergibt Ihre Anwendungslogik diese an die Dialogverarbeitung. Da jeder zurückgegebene Datensatz verifizierbare Daten darüber liefert, wann ein Detail festgelegt wurde, vermeidet der Assistent fehlerhafte Verschiebungen oder Terminbuchungen auf Basis abgelöster Absprachen. Durch die Überprüfung von `why` und `source_text` kann Ihr Dienst den Ursprung einer Vereinbarung verifizieren, bevor er eine Kalenderänderung bestätigt. Dies schützt betriebliche Abläufe und wahrt gleichzeitig die Historie des Kunden.

## Ausprobieren

AINS Brain startete am 2026-12-07 und ist in der Region Tokio (asia-northeast1) als öffentliche Beta verfügbar. Kostenlose Test-Schlüssel sind ohne Zahlungskarte erhältlich, und produktive Schlüssel nutzen Prepaid-Guthaben. Erkunden Sie die Entwicklerkonsole und testen Sie Speicherfunktionen unter https://dev-brain.ai-no-te.io/?ref=blog-salon-booking-assistant-as-of
