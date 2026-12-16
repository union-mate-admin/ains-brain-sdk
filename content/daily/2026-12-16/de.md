---
title: "Umgang mit 202 Pending Writes in einem Klinik-Buchungsassistenten"
description: "Behandeln Sie 202 ausstehende Schreibergebnisse und überprüfen Sie den Anfragestatus vor erneuten Versuchen in einem Klinik-Buchungsassistenten mit AINS Brain."
slug: "clinic-booking-assistant-pending-writes"
lang: "de"
date: "2026-12-16"
topic: "clinic-booking-assistant-pending"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":0.98,"on":"2026-12-16","differences":[]}
published: {"mastodon":{"url":"https://mastodon.social/@union_mate_jp/117793097185298110","at":"2026-12-16"}}
---

## Verschieben eines Termins

Ein Patient kontaktiert Ihren Klinikassistenten im Februar. Während des Gesprächs gibt der Patient an: "Mein regulärer Termin ist dienstags um 9 Uhr." Ihr Assistent nimmt die Nachricht an und speichert sie im Benutzerspeicher. Sechs Monate später, im August, meldet sich der Patient erneut mit einer Aktualisierung: "Mein regulärer Termin wurde auf donnerstags um 2 Uhr nachmittags verschoben."

Ohne ein Speichersystem, das Änderungen im Zeitverlauf nachverfolgt, tritt ein häufiger Fehler in einem Klinik- oder Buchungsassistenten auf: Der reguläre Termin des Patienten wurde verschoben, aber Ihr Assistent bietet weiterhin das alte Zeitfenster an. Das Buchungssystem zieht frühere Notizen heran, sieht eine Terminzeit von früher im Jahr und stellt widersprüchliche freie Termine bereit oder versucht, Besuche am Dienstag zu buchen. Um dies zu vermeiden, muss Ihr Assistent chronologische Fakten festhalten, damit nachfolgende Fragen auf den richtigen Tag aufgelöst werden.

## Warum ein Schreibvorgang mit 202 antworten kann

Wenn Ihre Anwendung einen aktualisierten Termin an den Speicher sendet, benötigen das Netzwerk oder die interne Verarbeitung möglicherweise länger als das Timeout-Budget des Clients. Anstatt die Verbindung unbegrenzt offen zu halten oder ohne Erklärung fehlzuschlagen, antwortet die API mit 202 und einer request id, wenn das Ergebnis eines Schreibvorgangs nicht rechtzeitig bestätigt werden kann.

Wenn dies geschieht, machen Entwickler oft den Fehler, sofort einen identischen Schreibvorgang auszulösen, ohne den ersten Versuch nachzuverfolgen. Das Senden eines blinden Wiederholungsversuchs kann Race Conditions oder unnötige doppelte Operationen erzeugen. Wenn bei AINS Brain ein Schreibvorgang 202 zurückgibt, liefert GET /v1/requests/{request_id} anschließend stored, not_stored oder review.

Ein Statusabruf kann nach dem 202 für einige Minuten 404 zurückgeben, bis das Ergebnis erfasst ist. Aufgrund dieses Verhaltens ermöglicht das Abfragen mit `waitForRequest` oder das Überprüfen mit `getRequest` Ihrem Code, darauf zu warten, dass sich die Anfrage sauber auflöst. Darüber hinaus stellt das Senden eines Idempotency-Key sicher, dass ein Schreibvorgang nur einmal gespeichert und einmal berechnet wird, selbst wenn Sie beim Wiederholungsversuch denselben Schlüssel senden. Ein Idempotency-Key gehört zu dem API-Schlüssel, der ihn gesendet hat: Ein anderer Ihrer API-Schlüssel gibt seine Antwort niemals erneut wieder.

Wenn ein retain in review endet, erhält ein erneutes Senden unter review sein 202 zurück, solange die 24 Stunden des Schlüssels andauern, und 409 under_review mit der status_url der ersten Anfrage danach; die SDKs lösen UnderReviewError für dieses 409 aus.

## Warten auf den Anfragestatus

AINS Brain ist in der öffentlichen Beta in der Region Tokio (asia-northeast1) verfügbar. Kostenlose Testschlüssel sind ohne Karte erhältlich, während Live-Schlüssel Prepaid-Guthaben nutzen.

Der folgende TypeScript-Code zeigt, wie eine neue Terminaktualisierung gesendet wird, wie erkannt wird, ob der Schreibvorgang mit 202 antwortet, wie auf seinen Status gewartet wird und wie die neueste Terminzeit abgerufen wird.

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

// Retain the updated appointment time
const retainResponse = await brain.retain({
  occurred_at: "2026-08-12T08:30:00Z",
  text: "My regular appointment moved to Thursdays at 2pm.",
  user_id: "clinic",
});

if (isPending(retainResponse)) {
  // Wait for the request status when the write answers 202
  const requestStatus = await brain.waitForRequest(retainResponse);
  console.log(requestStatus.status);
  console.log(requestStatus.charged);
} else {
  console.log(retainResponse.facts);
}

// Query the current regular appointment
const recallResponse = await brain.recall({
  query: "When is my regular appointment?",
  user_id: "clinic",
});

console.log(recallResponse.facts);
```

Wenn `retain` auf ein unbestätigtes Ergebnis stößt, löst es mit einem ausstehenden Antwortobjekt auf, das die Felder message, request_id, status und status_url enthält. Die Übergabe dieses Objekts an `brain.waitForRequest` fragt den Anfragestatus ab, bis er sich auflöst, und ergibt eine Anfragestatusantwort mit den Feldern at, charged, op, request_id und status. Wenn der Schreibvorgang erfolgreich abgeschlossen wird, gibt das Feld status stored zurück.

Nachdem sich der Schreibvorgang aufgelöst hat, gibt der Aufruf von `brain.recall` mit der Abfrage "When is my regular appointment?" eine recall-Antwort mit facts, units und user_id zurück. Das facts-Array enthält ein abgerufenes Faktum mit fact "The user's regular appointment moved to Thursdays at 2pm.", während das vorherige Terminfaktum aus dem Februar abgelöst wird.

## Wie man es in einem Assistenten verwendet

In einem Klinik-Buchungsablauf wechseln sich Gespräche zwischen dem Erfassen von Patientenanfragen und dem Bestätigen von Aktionen gegenüber Klinikdatenbanken ab. Wann immer ein Patient eine Änderung wiederkehrender Termine angibt, übergeben Sie diese Aussage direkt an `brain.retain` mit dem entsprechenden Zeitstempel und der Benutzerkennung.

Prüfen Sie stets mit `isPending`, ob der Schreibvorgang ein sofortiges Ergebnis oder einen ausstehenden Status zurückgegeben hat. Wenn `isPending` true zurückgibt, kann Ihre Anwendung `brain.waitForRequest` aufrufen oder den Status später über `brain.getRequest` einsehen. Dieser Schritt stellt sicher, dass der Datenbankstatus bereinigt ist, bevor Ihr Assistent eine Bestätigungsnachricht an den Patienten generiert.

Wenn Ihr Assistent frühere Zustände rekonstruieren muss – wie beispielsweise das Überprüfen, welches Zeitfenster im April aktiv war –, können Sie `as_of` auf ein früheres Datum wie April bei `brain.recall` setzen. In diesem Szenario gibt der Speicher Dienstag statt Donnerstag wieder und passt zur historischen Realität des Plans zu diesem Zeitpunkt. Bei der Abfrage der aktuellen Verfügbarkeit gibt der Speicher Donnerstag wieder.

Indem Sie darauf warten, dass sich ausstehende Schreibvorgänge auflösen, und Wiederholungsversuche über sichere Idempotenzschlüssel verwalten, eliminiert Ihr Assistent Terminabweichungen und hält reguläre Buchungen präzise.

## Ausprobieren

Beginnen Sie mit dem Testen von Statusprüfungen ausstehender Schreibvorgänge und datiertem Klinikspeicher unter https://dev-brain.ai-no-te.io/?ref=blog-clinic-booking-assistant-pending
