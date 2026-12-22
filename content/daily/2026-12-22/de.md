---
title: "Auditierung von Speicherberechtigungen für Klinik-Buchungsassistenten"
description: "Erfahren Sie, wie Sie Zugriff auf den Speicher eines Klinik-Buchungsassistenten gewähren und jeden Aufruf auflisten, den andere Benutzer unter den Berechtigungen eines Benutzers getätigt haben, neueste zuerst."
slug: "clinic-booking-assistant-access-audit"
lang: "de"
date: "2026-12-22"
topic: "clinic-booking-assistant-access"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"fail","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["facts: field name not in the API spec or SDK: delegate_user"]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-22","differences":[]}
published: {}
---

## Verschieben von Terminen in einem Klinikassistenten

Ein Patient kontaktiert im Februar einen Klinik-Buchungsassistenten mit einem fortlaufenden Zeitplan: Regelmäßige Kontrolluntersuchungen finden dienstags um 9am statt. Sechs Monate später, im August, verschiebt der Patient diesen wiederkehrenden Besuch auf donnerstags um 2pm.

Wenn ein Klinikassistent Buchungen abwickelt, entstehen Komplikationen, sobald eine andere Person mit dem Zeitplan des Patienten interagiert. Beispielsweise könnte ein Familienmitglied oder ein Pflegekoordinator Termine überprüfen oder im Namen des Patienten eine Anpassung anfordern. Wenn ein Assistent Berechtigungen nicht sauber handhabt, riskiert er, Daten über Benutzer hinweg offenzulegen oder den zeitlichen Ablauf von Änderungen zu verwirren. Wenn der reguläre Termin des Patienten verschoben wurde und Ihr Assistent immer noch das alte Zeitfenster anbietet, oder wenn die Buchung für den falschen Patienten vorgenommen wird, bricht das Vertrauen sofort zusammen. Noch schlimmer: Ohne einen strikten Audit-Verlauf kann der Patient nicht überprüfen, wer seinen Zeitplan eingesehen hat, welche Abfragen ausgeführt wurden oder wann ein delegierter Zugriff stattfand.

## Delegieren von Zugriff und Nachverfolgen von Aufrufen

AINS Brain stellt Speicher für einen Assistenten bereit, indem datierte Fakten für jeden Endbenutzer gespeichert werden. Es löst auch die benutzerübergreifende Sichtbarkeit durch explizite Berechtigungen. Mit Berechtigungen kann ein Endbenutzer einem anderen Endbenutzer desselben Kontos read- oder read_write-Zugriff auf seinen gesamten Speicher gewähren, optional bis zu einem Datum. Berechtigungen decken den gesamten Speicher ab, keine Themen, und Berechtigungen überschreiten niemals Konten. Sensible Aktionen wie never_true, delete, export und das Verwalten von Berechtigungen verbleiben beim Eigentümer.

Wenn ein autorisierter Benutzer eine Operation im Namen des Eigentümers ausführt, gibt die Anforderung den Delegierten über die Anforderungsoptionen mittels `asUserId` an. Dieser Wert wird dem zugrunde liegenden Header zugeordnet. Wenn der Header leer, blanko oder mehr als einmal gesendet wird, wird der Aufruf mit 400 verweigert. Nach der Konfiguration wird jeder unter einer Berechtigung getätigte Aufruf für den Eigentümer aufgezeichnet. Der Eigentümer kann diese Aktivität unter GET /v1/users/{user_id}/access oder durch Aufrufen von `listAccess` im SDK einsehen. Der Aufruf ruft das Protokoll der unter den Berechtigungen des Benutzers getätigten Aufrufe ab, sortiert nach den neuesten zuerst. Das Widerrufen wird sofort wirksam und stoppt weitere delegierte Aufrufe unverzüglich.

## Implementierung von Berechtigungen und Zugriffsprüfung

Das folgende TypeScript-Beispiel zeigt, wie Terminfakten gespeichert, eine Berechtigung erteilt, der Zeitplan im Namen des Patienten abgefragt und das Audit-Protokoll der Zugriffe abgerufen wird.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

// Store the initial appointment fact in February
const initial = await brain.retain({
  user_id: "clinic",
  text: "My regular appointment is on Tuesdays at 9am.",
  occurred_at: "2026-02-05T08:30:00Z",
});

// Store the change eight months later in August
const updated = await brain.retain({
  user_id: "clinic",
  text: "My regular appointment moved to Thursdays at 2pm.",
  occurred_at: "2026-08-12T08:30:00Z",
});

// Create a read grant for another user of the same account
const grant = await brain.createGrant("clinic", {
  to_user_id: "delegate_user",
  scope: "read",
});

// Query the current appointment on behalf of the owner
const recallResult = await brain.recall(
  {
    user_id: "clinic",
    query: "When is my regular appointment?",
  },
  {
    asUserId: "delegate_user",
  }
);

// Retrieve every call made under the owner grants
const accessHistory = await brain.listAccess("clinic", {
  limit: 10,
});

const grantId = grant.grant_id;
const facts = recallResult.facts;
const totalUnits = recallResult.units;
```

## Die resultierenden Datensätze

Direkt nach der Erstellung der Berechtigung löst `brain.createGrant` in ein `GrantInfo`-Objekt auf, das die zugewiesenen Felder `grant_id`, `created_at`, `expires_at`, `live`, `revoked_at`, `scope` und `to_user_id` enthält. Wenn es auf aktiv gesetzt ist, ist `live` true.

Wenn der Delegierte den Termin mittels `asUserId` abruft, gibt `brain.recall` eine `RecallResponse` zurück, die `facts`, `units` und `user_id` enthält. In `facts` enthält jeder `RecalledFact`-Eintrag `id`, `fact`, `valid_from`, `valid_to`, `effective_from`, `recorded_at`, `said_at`, `source_text`, `status` und `why`. Für diese Abfrage enthält der zurückgegebene Fakt die id `5ac90f6d-6086-48cc-8142-f5d6ec6759ad` mit dem Fact-String, der besagt, dass der reguläre Termin des Benutzers auf Thursdays at 2pm verschoben wurde. Der vorherige Fakt mit der id `9019ebe8-2b9d-4c07-9b17-9fe37776119e` wurde abgelöst.

Schließlich gibt der Aufruf von `brain.listAccess` die Audit-Datensätze unter `AccessRecord` zurück. Er listet jeden Aufruf auf, den andere Benutzer unter den Berechtigungen eines Benutzers getätigt haben, die neuesten zuerst. Dies bestätigt exakt, wann der Delegierte die Termindaten abgerufen hat.

## Integration in einen Assistenten

Um Speicherberechtigungen sauber in den Arbeitsablauf eines Klinik-Buchungsassistenten zu integrieren, beachten Sie diese architektonischen Praktiken:

1. Explizite Berechtigungen erteilen. Wenn ein Endbenutzer einen Assistenten oder eine andere Person autorisiert, mit seinem Zeitplan zu interagieren, rufen Sie `brain.createGrant` entweder mit `read` oder `read_write` auf. Denken Sie daran, dass Berechtigungen den gesamten Speicher abdecken, keine Themen, und innerhalb desselben Kontos bleiben.

2. Delegierte immer identifizieren. Wenn eine Aktion im Namen des Eigentümers ausgeführt wird, geben Sie `asUserId` in den Anforderungsoptionen an. Eine aktive Berechtigung mit dem richtigen Scope muss existieren, andernfalls schlägt der Aufruf fehl. Stellen Sie sicher, dass Ihre Anwendung niemals eine leere oder blanko Delegierten-Kennung sendet, da jeder leere, blanko oder wiederholte Header dazu führt, dass der Dienst die Anforderung mit 400 ablehnt.

3. Dem Eigentümer Transparenz bieten. Verwenden Sie `brain.listAccess`, um dem Patienten zu zeigen, wer auf seine Datensätze zugegriffen hat. Da Aufrufe mit den neuesten zuerst aufgelistet werden, können Eigentümer eingehende Abfragen und Änderungen prüfen, um unerwartete Aktivitäten zu erkennen.

4. Den Zugriff beenden, wenn Termine abgeschlossen sind. Wenn eine Pflegekraft oder ein externer Assistent seine Aufgabe abgeschlossen hat, rufen Sie `brain.revokeGrant` auf. Der Widerruf wird sofort wirksam und schützt den Speicher des Patienten vor weiteren delegierten Lese- oder Schreibvorgängen.

## Probieren Sie es aus

AINS Brain ist in der Region Tokio (asia-northeast1) in der öffentlichen Beta verfügbar. Kostenlose Testschlüssel sind ohne Karte verfügbar, und Live-Schlüssel nutzen Prepaid-Guthaben. Erkunden Sie das Entwicklerportal und holen Sie sich Ihren API-Schlüssel unter https://dev-brain.ai-no-te.io/?ref=blog-clinic-booking-assistant-access
