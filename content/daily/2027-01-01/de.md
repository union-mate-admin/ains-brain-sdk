---
title: "Gemeinsamen Speicherzugriff in einem Salon-Buchungsassistenten überwachen"
description: "Erfahren Sie, wie Sie Speicherzugriffe zwischen Benutzern gewähren und jeden unter diesen Freigaben getätigten Aufruf in einem Salon-Buchungsassistenten mit dem AINS Brain SDK prüfen."
slug: "audit-shared-memory-salon-booking"
lang: "de"
date: "2027-01-01"
topic: "salon-booking-assistant-access"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2027-01-01","differences":[]}
published: {}
---

Ein Kunde ruft einen Salon an, um wiederkehrende Haarstyling-Termine zu vereinbaren. Im Februar trug der Kunde seinen regulären Termin für dienstags um 9am ein. Sechs Monate später, im August, wechselte der reguläre Termin auf donnerstags um 2pm. Wenn eine andere Person anruft, um den Zeitplan zu überprüfen oder einen Termin im Namen dieses Kunden zu ändern, entsteht leicht Verwirrung, wenn die Software ein veraltetes Zeitfenster prüft oder für den falschen Kunden bucht.

## Das Problem mit geteilten Salon-Zeitplänen

In einer geschäftigen Salonumgebung koordiniert häufig eine Person Termine für ein anderes Familienmitglied oder einen Kollegen. Ein persönlicher Assistent könnte Stylingsitzungen für seinen Arbeitgeber organisieren, oder ein Ehepartner bucht einen routinemäßigen Schnitt für seinen Partner. Wenn zwei getrennte Personen mit dem Salonsystem interagieren, können Änderungen verloren gehen. Der reguläre Termin des Kunden hat sich verschoben, doch ein Assistent ohne geteilten Speicher bietet weiterhin das alte Zeitfenster an.

Um die Abstimmung korrekt vorzunehmen, benötigt der im Namen des Kunden handelnde Assistent autorisierten Zugriff auf den Speicher dieses Kunden. Wenn ein Assistent nach wiederkehrenden Terminen fragt, muss das System die gespeicherten Fakten des Hauptkunden lesen, anstatt isolierte Notizen zu führen, die auseinanderdriften. Salonbetreiber und Kunden verlangen jedoch auch Transparenz. Sie müssen wissen, wer auf den Terminplan zugegriffen hat, wann darauf zugegriffen wurde und welche Aktionen unter delegierten Berechtigungen ausgeführt wurden. Ohne ein Prüfprotokoll können weder der Salon noch der Kunde nachvollziehen, wer eine Buchung verschoben oder private Besuchspräferenzen eingesehen hat.

## Delegierter Zugriff und Prüfprotokolle in AINS Brain

AINS Brain begegnet diesem Szenario durch Teilen zwischen Endbenutzern via grant. Ein Endbenutzer kann einem anderen Endbenutzer desselben Kontos read- oder read_write-Zugriff auf seinen gesamten Speicher gewähren, optional bis zu einem Datum. Jeder unter einem Grant getätigte Aufruf wird für den Eigentümer aufgezeichnet. Sie können diesen Ablauf im Detail im [salon booking assistant guide](https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant) erkunden.

Es gibt klare Grenzen für die Funktionsweise von Grants. Grants überschreiten niemals Konten. Die Funktionen never_true, deleteUser, exportUser und das Verwalten von Grants verbleiben beim Eigentümer. Grants decken den gesamten Speicher ab, keine Themen; partielles Teilen nach Themen ist eine bekannte Lücke. Darüber hinaus benennt der Header AINS-As-User genau einen Endbenutzer: Wird er leer, mit Leerzeichen oder mehr als einmal gesendet, wird der Aufruf mit 400 abgewiesen.

Wenn berechtigte Benutzer Aktionen ausführen, zeichnet der Dienst diese Aufrufe für den Speichereigentümer auf. Der Eigentümer kann jeden Aufruf, den andere Benutzer unter den Grants eines Benutzers getätigt haben, über die Zugriff-Listing-Methode chronologisch absteigend einsehen. Wenn eine Berechtigung entzogen werden muss, wird der Widerruf sofort wirksam und stoppt unverzüglich alle nachfolgenden Aufrufe.

## Implementierung von Grants und Zugriffsprüfung in TypeScript

Das folgende Beispiel zeigt, wie delegierter Zugriff zwischen zwei Endbenutzern eingerichtet und die aufgezeichneten Operationen mit dem ains-brain-Paket überprüft werden.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageSalonGrants() {
  const ownerUserId = "client_456";
  const delegateUserId = "assistant_789";

  // Grant read and write access to the assistant
  const grant = await brain.createGrant(ownerUserId, {
    to_user_id: delegateUserId,
    scope: "read_write",
  });

  // Inspect access records for the owner memory
  const accessLog = await brain.listAccess(ownerUserId, {
    limit: 10,
  });

  return { grant, accessLog };
}

manageSalonGrants();
```

Der Aufruf createGrant gibt ein Grant-Objekt zurück, das created_at, expires_at, grant_id, live, revoked_at, scope und to_user_id enthält. Der Aufruf listAccess gibt ein AccessRecord-Objekt zurück, das die aufgezeichneten Operationen anderer Benutzer unter den Grants des Eigentümers enthält.

## So nutzen Sie Zugriffsprotokolle in Ihrem Assistenten

Die Integration in Ihren Salon-Buchungsablauf beginnt, wenn ein Kunde Befugnisse an einen Assistenten delegiert. Das Salonsystem initiiert `createGrant` mit dem entsprechenden Scope, wie z. B. read_write oder read. Sobald dieser aktiv ist, kann der Assistent abfragen, wann der reguläre Friseurtermin stattfindet, und das System ruft das aktualisierte Zeitfenster am Donnerstag anstelle des veralteten Zeitfensters am Dienstag ab.

Wann immer der Assistent eine recall- oder retain-Aktion im Namen des Eigentümers durchführt, übergibt Ihr Dienst die Kennung des Assistenten in den Optionen pro Aufruf über asUserId. Der Dienst prüft, ob ein aktiver Grant vom Eigentümer für diesen bestimmten Delegierten existiert. Jeder unter diesem Grant ausgeführte Aufruf wird direkt im Protokoll des Eigentümers erfasst.

Der Aufruf von `listAccess` liefert dem Hauptkunden ein sofortiges Prüfprotokoll. Wenn ein Termin unerwartet verschoben wird, kann der Eigentümer jeden Aufruf einsehen, den andere Benutzer unter seinen Grants getätigt haben, beginnend mit dem neuesten. Tritt ein Problem auf oder endet das Verhältnis, beendet der Aufruf von `revokeGrant` den delegierten Zugriff auf der Stelle und verhindert alle weiteren Aktionen unter diesem Grant.

## Try it

AINS Brain ist live in öffentlicher Beta in der Region Tokio (asia-northeast1). Kostenlose Testschlüssel sind ohne Karte erhältlich, und Live-Schlüssel nutzen Prepaid-Guthaben. Richten Sie Ihren Salon-Buchungsassistenten ein, indem Sie https://dev-brain.ai-no-te.io/?ref=blog-salon-booking-assistant-access besuchen.
