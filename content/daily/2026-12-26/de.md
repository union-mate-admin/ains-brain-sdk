---
title: "Sichere Wiederholungsversuche in einer KI-Begleit-App"
description: "Erfahren Sie, wie Sie einen Idempotenzschlüssel mit AINS Brain verwenden, um Speicher-Schreibvorgänge ohne doppelte Abrechnung oder doppelte Daten sicher zu wiederholen."
slug: "handling-retries-safely-companion-app"
lang: "de"
date: "2026-12-26"
topic: "ai-companion-retries"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"fail","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["code: retain() takes an object (RetainRequest)"]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

## Ein plötzlicher Verbindungsabbruch

Im Januar teilte ein Endbenutzer eine einfache Routine mit einer persönlichen Journal-App: "Ich schreibe jeden Morgen vor der Arbeit in mein Journal." Acht Monate später, im September, passte der Benutzer seinen Tagesrhythmus an und trug eine Aktualisierung ein: "Ich schreibe jetzt abends vor dem Schlafen in mein Journal."

Genau in dem Moment, als der Benutzer diese Abendroutine übermittelte, unterbrach ein vorübergehender Netzwerkfehler die Client-Verbindung. Die App sendete die Aktualisierung, aber das Antwortpaket ging verloren.

## Warum Netzwerkprobleme zu zusätzlichen Kosten führen

Wenn eine Netzwerkverbindung abbricht, nachdem eine Anfrage einen Server erreicht hat, kann der Client nicht wissen, was passiert ist. War der Schreibvorgang erfolgreich, bevor der Socket geschlossen wurde, oder ging das Paket auf dem Hinweg verloren?

Sendet der Client den Speicher-Schreibvorgang ohne Bezeichner erneut, behandelt ein Standard-Backend diesen als völlig separaten Eintrag. Kam der erste Schreibvorgang an, löst die zweite Anfrage doppelte Arbeit aus. Schlimmer noch: In nutzungsbasierten Systemen, bei denen jeder Schreibvorgang Prepaid-Guthaben verbraucht, zahlt der Benutzer oder Entwickler zweimal für einen einzigen Satz. In einem Journal-Assistenten benötigen Sie eine zuverlässige Zustellung über unbeständige Mobilfunkverbindungen hinweg, ohne doppelte Abrechnungen oder eine Verfälschung der Faktensammlung des Benutzers.

## Sichere Wiederholungsversuche mit Idempotenzschlüsseln

AINS Brain befindet sich in der öffentlichen Beta in der Region Tokio (asia-northeast1). Es bietet Speicherkapazität für Endbenutzer-Anwendungen. Seine retain-Funktion, die sich in der Vorschau befindet, speichert datierte Fakten aus Rohtext. POST /v1/memories speichert Text für einen Endbenutzer als Fakten, jeweils mit dem Satz, aus dem er stammt, und dem Zeitpunkt der Äußerung. Ein neuerer Fakt über denselben Sachverhalt ersetzt den älteren, und der ältere bleibt im Verlauf erhalten. Es speichert keine Dateien, Bilder oder Audioaufnahmen. Es entscheidet nicht von sich aus, dass ein gespeicherter Fakt niemals wahr war. Dieses Verhalten wird gegen eine Stellvertretung getestet.

Um doppelte Datensätze und doppelte Abrechnung zu verhindern, unterstützt AINS Brain sichere Wiederholungsversuche über einen Idempotenzschlüssel. Senden Sie einen Idempotency-Key und senden Sie denselben Schlüssel bei einem Wiederholungsversuch: Ein Schreibvorgang wird einmal gespeichert und einmal abgerechnet. Ein neuer Schlüssel ist eine neue Anfrage. Ein Schlüssel gehört zu dem API-Schlüssel, der ihn gesendet hat: Ein anderer Ihrer API-Schlüssel spielt dessen Antwort niemals erneut ab.

Wenn ein Schreibvorgang auf dem Server erfolgreich ist, die Verbindung jedoch abbricht, bevor der Client die Antwort liest, wiederholt der Client die Anfrage mit exakt demselben Schlüssel. Der Dienst erkennt den wiederverwendeten Schlüssel und gibt die gespeicherte Antwort zurück, anstatt den Vorgang erneut auszuführen.

## Den Fakt mit einer Wiederholungsschleife speichern

Hier sehen Sie, wie Sie die abendliche Journal-Routine eines Benutzers mit TypeScript und dem Paket `ains-brain` auf npm behalten. Wir weisen dem Schreibvorgang einen stabilen Schlüssel zu und verwenden ihn wieder, falls ein Verbindungsfehler auftritt.

```ts
import { AinsBrain, ConnectionError } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function recordEveningRoutine() {
  const idempotencyKey = "journal-entry-user-42-routine-update";
  const payload = {
    occurred_at: "2026-09-08T21:00:00Z",
    text: "I now write in my journal in the evening, before bed.",
    user_id: "user-42",
  };

  let result;
  try {
    // Den initialen Schreibvorgang versuchen
    result = await brain.retain(payload, { idempotencyKey });
  } catch (error) {
    if (error instanceof ConnectionError) {
      // Den identischen Aufruf mit demselben Schlüssel wiederholen
      result = await brain.retain(payload, { idempotencyKey });
    } else {
      throw error;
    }
  }

  if ("already_stored" in result) {
    console.log(result.user_id);
    console.log(result.already_stored);
    console.log(result.units);
    console.log(result.superseded);
    console.log(result.facts);
  }
}

recordEveningRoutine();
```

Wenn der Vorgang abgeschlossen ist, löst `brain.retain` zu einer Antwort auf, die `already_stored`, `facts`, `superseded`, `units` und `user_id` enthält. Da beim Wiederholungsversuch exakt derselbe Schlüssel gesendet wurde, wurde der Schreibvorgang einmal gespeichert und einmal abgerechnet, wodurch die gespeicherten Fakten und Einheiten ohne doppelte Abrechnung zurückgegeben werden.

## Einsatz in einem Agenten

Kapseln Sie in Ihrer App die Aufnahme von Benutzerdialogen in einer Pipeline, die einen deterministischen Schlüssel für jeden übermittelten Beitrag oder Journaleintrag generiert.

Wenn der Endbenutzer einen Journaleintrag abschickt, leiten Sie eine Idempotenz-Zeichenkette von Ihrer internen Nachrichtenkennung ab. Übergeben Sie diese Zeichenkette an `brain.retain` innerhalb der Optionen pro Aufruf. Falls Ihr Hintergrundprozess oder mobiler Client ein Timeout erfährt, die Verbindung verliert oder neu startet, starten Sie die Routine mit genau diesem Schlüssel erneut. AINS Brain identifiziert den vorherigen Versuch, gibt die gespeicherten Faktendaten ohne erneute Verarbeitung zurück und schützt Ihr Prepaid-Guthaben vor doppelten Abbuchungen.

## Ausprobieren

Kostenlose Testschlüssel sind ohne Karte verfügbar; Live-Schlüssel nutzen Prepaid-Guthaben.

Starten Sie unter https://dev-brain.ai-no-te.io/?ref=blog-ai-companion-retries
