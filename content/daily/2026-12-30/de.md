---
title: "Umgang mit ausstehenden Schreibvorgängen in einem Salon-Buchungsassistenten"
description: "Erfahren Sie, wie Sie mit AINS Brain 202 ausstehende Schreibvorgänge handhaben und auf deren Status warten, wenn Sie Salon-Termine speichern."
slug: "handling-pending-salon-booking-writes"
lang: "de"
date: "2026-12-30"
topic: "salon-booking-assistant-pending"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {"mastodon":{"url":"https://mastodon.social/@union_mate_jp/117872390537142260","at":"2026-12-30"}}
---

Ein Stammkunde kontaktiert Ihren Salon, um seinen Zeitplan zu überprüfen. Im Februar gab der Kunde an, dass sein regulärer Friseurtermin dienstags um 9 Uhr stattfindet. Sechs Monate später, im August, meldet sich der Kunde erneut, da sein regulärer Friseurtermin auf donnerstags um 2 Uhr nachmittags verschoben wurde. Wenn der Kunde später fragt, wann sein regulärer Friseurtermin ist, kann ein Assistent ohne ordnungsgemäße Speicherverwaltung daran scheitern, die Änderung zu erfassen, oder den alten Termin anbieten.

Das Verfolgen von Terminplanänderungen ist die zentrale Aufgabe für einen [salon booking assistant](https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant). Echte Netzwerkaufrufe sind jedoch vorübergehenden Verzögerungen ausgesetzt. Ein Schreibvorgang wird möglicherweise nicht sofort abgeschlossen, sodass ein automatisierter Assistent unsicher bleibt, ob die aktualisierte Donnerstagszeit erfolgreich gespeichert wurde. Anstatt zu raten, stillschweigend zu scheitern oder doppelte Anfragen zu senden, die den Terminkalender durcheinanderbringen könnten, benötigt ein Assistent einen expliziten Weg, um mit asynchronen Ergebnissen umzugehen.

## Warum Schreibvorgänge ausstehend werden

Beim Speichern eines Speicherfakts kann ein Schreibvorgang mit 202 und einer Request-ID antworten, wenn das Ergebnis nicht rechtzeitig bestätigt werden kann. Wenn Ihr Code davon ausgeht, dass jeder erfolgreiche Aufruf sofort eine finalisierte Liste gespeicherter Fakten zurückgibt, hinterlässt ein unbestätigter Schreibvorgang Ihre Anwendung im Unklaren darüber, was passiert ist.

Blindes Wiederholen ohne einen Idempotenzschlüssel kann zu doppelten Einträgen führen. Wenn Sie einen Idempotency-Key senden und denselben beim erneuten Versuch mitsenden, wird ein Schreibvorgang einmal gespeichert und einmal abgerechnet. Ein Schlüssel gehört zu dem API-Schlüssel, der ihn gesendet hat: Ein anderer Ihrer API-Schlüssel wiederholt dessen Antwort nie. Ein neuer Schlüssel ist eine neue Anfrage. Wenn ein unbestätigter Schreibvorgang eine 202-Antwort zurückgibt, führt das erneute Senden dieses Schreibvorgangs während der Überprüfung weiterhin zu einer 202-Rückgabe, solange die 24 Stunden des Schlüssels andauern, und danach zu 409 under_review mit der status_url der ersten Anfrage. Die SDKs lösen UnderReviewError für dieses 409 aus. Zudem kann ein Statuslesevorgang für einige Minuten nach dem 202 mit 404 antworten, bis das Ergebnis erfasst ist.

## Das API-Konzept: Auf den Anfragestatus warten

Um Schreibvorgänge zu verarbeiten, die mit 202 antworten, bietet AINS Brain integrierte Methoden und Status-Endpunkte. Der Dienst befindet sich in der öffentlichen Beta und läuft in der Region Tokio (asia-northeast1). Kostenlose Testschlüssel sind ohne Karte verfügbar, während Live-Schlüssel Prepaid-Guthaben verwenden.

Wenn ein Aufruf von `retain` ein ausstehendes Ergebnis anstelle eines sofortigen Abschlusses liefert, enthält die Antwort eine `request_id`, einen `status`, eine `status_url` und eine `message`. Sie können das Ergebnis mit `getRequest` einsehen oder warten, bis die Operation aufgelöst ist, indem Sie `waitForRequest` verwenden. Beide Methoden prüfen die Hintergrundaufgabe, bis sie einen festgelegten Zustand erreicht. Der Statuslesevorgang meldet schließlich `stored`, `not_stored` oder `review`.

Das Prüfen von `isPending` schützt Ihre Logik und stellt sicher, dass Ihre Anwendung Felder auf finalisierten Ergebnissen erst liest, wenn sie bereit sind. Wenn `isPending` wahr ist, weiß Ihr Code, dass er nicht direkt auf Felder einer abgeschlossenen retain-Operation zugreifen darf, wodurch Laufzeitfehler vermieden werden, solange das Ergebnis unbestätigt bleibt.

## Implementierung von Prüfungen ausstehender Anfragen

Unten finden Sie ein TypeScript-Beispiel, das zeigt, wie Sie eine Aktualisierung eines Salon-Termins mit dem SDK beibehalten, erkennen, ob der Schreibvorgang ausstehend ist, und auf seinen endgültigen Status warten.

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function recordSalonAppointment() {
  const userId = "user_salon_101";

  // Retain the updated appointment slot
  const retainResult = await brain.retain(
    {
      user_id: userId,
      occurred_at: "2026-08-12T08:30:00Z",
      text: "My regular hair appointment moved to Thursdays at 2pm.",
    },
    {
      idempotencyKey: "salon-booking-move-2026-08-12",
    }
  );

  if (isPending(retainResult)) {
    // The write outcome could not be confirmed in time
    const pendingId = retainResult.request_id;

    // Wait for the request status to resolve
    const finalStatus = await brain.waitForRequest(retainResult);
    const currentStatus = await brain.getRequest(pendingId);
    return finalStatus.status === "stored" ? currentStatus.status : finalStatus.status;
  } else {
    // The write completed immediately
    const factsCount = retainResult.facts.length;
    return factsCount > 0 ? "stored" : "not_stored";
  }
}
```

Wenn `retain` direkt abschließt, gibt es `already_stored`, `facts`, `superseded`, `units` und `user_id` zurück. Wenn es 202 zurückgibt, liefert `retain` ein ausstehendes Objekt, das `message`, `request_id`, `status` und `status_url` enthält, während `waitForRequest` und `getRequest` die Felder `at`, `charged`, `op`, `request_id` und `status` zurückgeben.

## Verwendung von Ausstehend-Prüfungen in einem Assistenten

Bevor Sie einem Kunden eine Terminaktualisierung bestätigen, prüfen Sie den Rückgabewert von `retain`. Wenn `isPending` als wahr ausgewertet wird, behandeln Sie den Schreibvorgang nicht als verworfen. Übergeben Sie die ausstehende Antwort oder deren `request_id` an `waitForRequest`, bevor Sie weitere Aktualisierungen planen oder dem Kunden mitteilen, dass sein Termin gesichert ist.

Sobald `waitForRequest` beendet ist, prüfen Sie, ob `status` den Wert `stored` hat. Wenn der Status `stored` ist, hat der neue Donnerstagstermin des Kunden den Dienstagstermin ersetzt. Wenn der Status `review` oder `not_stored` ist, kann Ihr Assistent pausieren, ohne doppelt zu buchen oder widersprüchliche Angaben an den Salonkunden weiterzugeben. Indem Sie den Status überprüfen, anstatt ein sofortiges Speichern vorauszusetzen, hält Ihr Salonassistent die Buchungsaufzeichnungen über jede Konversation hinweg konsistent.

## Ausprobieren

Verwalten Sie ausstehende Schreibvorgänge in Ihren Salon-Buchungsabläufen sauber. Registrieren Sie sich und beginnen Sie mit dem Entwickeln unter https://dev-brain.ai-no-te.io/?ref=blog-salon-booking-assistant-pending
