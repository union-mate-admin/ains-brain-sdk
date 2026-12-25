---
title: "Exportieren des Schülergedächtnisses in einem KI-Tutor mit AINS Brain"
description: "Exportieren Sie den vollständigen Schülerverlauf als JSON mit AINS Brain, selbst wenn Ihr Prepaid-Guthaben aufgebraucht ist."
slug: "export-ai-tutor-student-memory"
lang: "de"
date: "2026-12-25"
topic: "ai-tutor-export"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"fail","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["facts: field name not in the API spec or SDK: user_1"]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

## Wenn ein KI-Tutor den Überblick über den Fortschritt von Schülern verliert

Ein Schüler meldet sich bei einer KI-Tutor-App an. Im Februar teilt der Schüler dem Assistenten mit, dass sein aktuelles Mathe-Thema Bruchrechnen ist. Der Tutor erfasst diese Notiz und beginnt damit, Übungen zum Bruchrechnen bereitzustellen. Acht Monate später, im Oktober, kehrt der Schüler zurück und kündigt an, dass sein aktuelles Mathe-Thema nun Dezimalzahlen ist.

Ohne eine strukturierte Methode, um datierte Fakten für jeden Schüler zu speichern, macht ein Agent Fehler. Der Schüler ist zu Dezimalzahlen übergegangen. Ihr Tutor stellt weiterhin Bruchrechenaufgaben. Er passt sich nicht an, da der Chatverlauf entweder abgeschnitten wird oder ihm klare chronologische Grenzen fehlen. Wenn ein Elternteil, eine Lehrkraft oder ein Schüler eine vollständige Aufstellung aller erfassten Lernmeilensteine anfordert, fällt es der Anwendung schwer, eine saubere Zusammenfassung aus fragmentierten Dialogprotokollen zusammenzustellen.

Erschwerend kommt hinzu, dass in vielen automatisierten Setups administrative Dienstprogramme unerwartet fehlschlagen, wenn das Prepaid-Guthaben eines Kontos aufgebraucht ist. Wenn ein Schüler oder ein Administrator ein Archiv der gespeicherten Datensätze anfordert, während das Abrechnungsguthaben erschöpft ist, sperrt die Plattform sie möglicherweise aus. Eine Anwendung benötigt eine Möglichkeit, saubere Fakten nach Datum zu speichern, Schüler isoliert zu halten und vollständige Datendownloads jederzeit ohne Abrechnungsunterbrechungen zu ermöglichen.

## Dauerhafter Schülerspeicher und Export

AINS Brain ist eine Speicher-API für KI-Agenten, die datierte Fakten über jeden Endbenutzer einer App speichert. Der Dienst ist in der Region Tokio (asia-northeast1) als öffentliche Beta verfügbar. Er erzwingt eine Isolierung auf API-Ebene: Die Daten jedes Kontos sind von denen jedes anderen Kontos getrennt. Der Speicher jedes Endbenutzers wird getrennt von anderen Endbenutzern aufbewahrt. Zwischen den Endbenutzern eines Kontos vertraut die API der user_id, die Ihr Server sendet: Jeder Schlüssel des Kontos kann für jeden seiner Endbenutzer agieren.

Um Datensätze im Laufe der Zeit zu verwalten, bietet die API dedizierte Operationen für Aufnahme, Abruf und Datenextraktion. Mit der Exportfunktion können Sie ein gesamtes historisches Archiv mit einem einzigen Aufruf abrufen. Konkret gibt GET /v1/users/{user_id}/export alles, was für diesen Endbenutzer gespeichert ist, als JSON zurück. Er wird bei einem leeren Guthaben niemals verweigert. Selbst wenn ein Konto sein Prepaid-Guthaben aufgebraucht hat und keine neuen Erinnerungen speichern kann, kann Ihre Anwendung weiterhin alles abrufen, was für einen Schüler gespeichert ist.

## Exportieren von Schülerdaten mit dem TypeScript SDK

Sie können mit der API über das offizielle `ains-brain`-Paket auf npm interagieren. Kostenlose Testschlüssel sind ohne Karte erhältlich; Live-Schlüssel nutzen Prepaid-Guthaben.

Das folgende TypeScript-Beispiel initialisiert den Client, zeichnet den anfänglichen Status des Schülers im Februar auf, zeichnet den Themenwechsel im Oktober auf und ruft dann `exportUser` auf, um alles abzurufen, was für den Schüler gespeichert ist:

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

## Das Resultat

Unmittelbar nach der Ausführung dieser Routine erhält die Anwendung eine strukturierte Bestätigung von jedem Aufruf.

Beim Aufruf von `retain` gibt die API eine Antwort zurück, welche die Felder `already_stored`, `facts`, `superseded`, `units` und `user_id` enthält. Jeder Eintrag innerhalb von `facts` umfasst `fact`, `id`, `recorded_at`, `valid_from` und `valid_to`. Wenn die Aussage vom Oktober eintrifft, enthält das zurückgegebene `superseded`-Array die Kennung des vorherigen Bruchrechen-Fakts, was bestätigt, dass der Schüler Fortschritte gemacht hat.

Der Aufruf von `exportUser` liefert sofort die vollständige JSON-Nutzlast, die alles enthält, was für diesen Endbenutzer gespeichert ist. Die exportierten Daten enthalten alle historischen Fakten, die über die Zeitachse hinweg aufgezeichnet wurden. Da der Exportaufruf bei einem leeren Guthaben niemals verweigert wird, kann Ihre Anwendung gespeicherte Schülerdaten immer einsehen und abrufen, selbst bei Abrechnungsunterbrechungen oder administrativen Überprüfungen.

## Verwendung des Exports in einem Agenten

In einem produktiven KI-Tutor können Sie diesen Export-Workflow in mehrere standardmäßige Backend-Aufgaben integrieren:

Erstens: Machen Sie die Themenaufnahme zu einem Teil des normalen Konversationsflusses. Wenn ein Schüler erklärt, was er lernt, übergeben Sie die Aussage zusammen mit dem genauen Datum des Auftretens an `brain.retain`. Der Dienst hält die Chronologie aufrecht und identifiziert ersetztes Wissen.

Zweitens: Unterstützen Sie administratives Berichtswesen und Schüler-Downloads. Wenn eine Lehrkraft eine vollständige Lehrplanprüfung wünscht oder ein Schüler sein Lernportfolio herunterlädt, lösen Sie `brain.exportUser` aus. Da der Aufruf alles für diesen Endbenutzer Gespeicherte als JSON zurückgibt, muss Ihr Server keine Konversationstranskripte durchsuchen oder unvollständige Sitzungsprotokolle zusammenfügen.

Drittens: Gewährleisten Sie kontinuierliche Betriebssicherheit. Da der Export-Endpunkt bei leerem Guthaben niemals verweigert wird, schlagen Benutzerdatenanfragen und Sicherheitsbackups aufgrund von aufgebrauchtem Prepaid-Guthaben niemals fehl. Sie können den Status des Endbenutzers jederzeit zuverlässig extrahieren, wann immer es erforderlich ist.

## Ausprobieren

Um mit dem Aufbau eines beständigen Schülerspeichers in Ihrer Anwendung zu beginnen, erkunden Sie die Dokumentation und erstellen Sie einen Schlüssel unter https://dev-brain.ai-no-te.io/?ref=blog-ai-tutor-export
