---
title: "Prüfung von geteiltem Speicherzugriff in KI-Begleiter-Apps"
description: "Erfahren Sie, wie Sie Berechtigungen zwischen Endbenutzern vergeben und jeden unter diesen Freigaben getätigten Aufruf in AINS Brain prüfen."
slug: "auditing-shared-memory-access-companion-apps"
lang: "de"
date: "2026-12-13"
topic: "ai-companion-access"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-13","differences":[]}
published: {"mastodon":{"url":"https://mastodon.social/@union_mate_jp/117776116170343806","at":"2026-12-13"}}
---

## Speicher in einer KI-Begleiter-App teilen

Stellen Sie sich einen Endbenutzer vor, der tägliche Routinen in einer KI-Begleiter- oder Journaling-App festhält. Am 2026-01-12T07:30:00Z erfasst der Benutzer einen einfachen Ablaufplan:

> "Ich schreibe jeden Morgen vor der Arbeit in mein Journal."

Mehrere Monate vergehen. Am 2026-09-08T21:00:00Z ändert sich sein Lebensstil, und er aktualisiert seinen Datensatz:

> "Ich schreibe jetzt abends vor dem Schlafengehen in mein Journal."

In vielen Begleiter- oder Reflexionsanwendungen arbeiten Menschen zusammen. Ein Benutzer verbindet sich möglicherweise mit einem Partner, Coach oder Rechenschaftspartner, um tägliche Gewohnheiten, Routinen oder Stimmungs-Check-ins zu teilen. Wenn Benutzer Ziele teilen, benötigt ein Rechenschaftspartner möglicherweise Einblick in diese Reflexionen. Ein Benutzer gewährt einem anderen Benutzer Zugriff auf das Lesen seiner gespeicherten Datensätze. Das Teilen persönlicher Reflexionen bringt jedoch ein zentrales Bedürfnis nach Vertrauen und Transparenz mit sich: Der Eigentümer muss genau sehen, wer auf seinen Speicher zugegriffen hat, welche Aktionen stattfanden und wann dies geschah.

## Warum Agenten Freigaben falsch handhaben

Viele Systeme übergeben rohe Transkripte oder geteilte Datenbankzeilen über mehrere Benutzer hinweg ohne Grenzprüfungen oder Audit-Protokolle. Wenn ein Agent im Namen eines Partners auf Fakten zugreift, vermischt er oft getrennte Datensätze. Nach dem Teilen hat der ursprüngliche Eigentümer keine Aufzeichnung darüber, welche Aufrufe unter dieser Berechtigung getätigt wurden, ob eine Aktion gestern oder vor Monaten stattfand oder ob der Begleiter Erinnerungen abrief, die bereits abgelaufen waren.

Ein häufiger Fehler in Begleiter-Werkzeugen ist zeitliche Verwirrung: Der Benutzer hat das Journaling auf den Abend verlegt. Ihre App erinnert ihn immer noch jeden Morgen daran. Wenn ein Agent einen älteren Zeitpunkt prüft, ohne Änderungen zu berücksichtigen, oder wenn ein Rechenschaftspartner den Zeitplan ohne angemessene Zeitfilter abfragt, gibt der Agent veraltete Gewohnheiten zurück.

Ohne ein explizites Prüfprotokoll kann der Benutzer nicht überprüfen, ob sein Partner seine abendliche Journaling-Gewohnheit geprüft hat oder ob stattdessen ein älterer Morgeneintrag abgerufen wurde. Darüber hinaus können Berechtigungen unbegrenzt bestehen bleiben, wenn es keinen direkten Mechanismus gibt, um vergebene Scopes zu überprüfen und Live-Aktivitäten einzusehen. Wenn die Delegation implizit gehandhabt wird, verlieren Benutzer die Kontrolle darüber, wer ihre privaten Journale liest.

## Das API-Konzept: Grants und Zugriffsprotokolle

AINS Brain arbeitet in der öffentlichen Beta in der Region Tokio (asia-northeast1). Es stellt Speicher für Anwendungen bereit, indem es datierte Fakten für jeden Endbenutzer speichert. Um die Zusammenarbeit zu unterstützen und gleichzeitig die Privatsphäre zu schützen, umfasst AINS Brain das Teilen zwischen Endbenutzern über Grants.

Ein Endbenutzer kann einem anderen Endbenutzer desselben Kontos read- oder read_write-Zugriff auf seinen gesamten Speicher gewähren, optional bis zu einem Datum. Grants decken den gesamten Speicher ab, keine Themen, und Grants überschreiten niemals Konten. Das Widerrufen wird sofort wirksam. Sensible administrative Aktionen wie never_true, delete, export und das Verwalten von Grants verbleiben beim Eigentümer.

Wenn ein Mitarbeiter mit den Fakten des Eigentümers interagiert, setzt der Aufruf die Option `asUserId` pro Aufruf. Der AINS-As-User-Header benennt einen Endbenutzer: Wird er leer, mit Leerzeichen oder mehr als einmal gesendet, wird der Aufruf mit 400 verweigert. Der Aufruf ist nur erfolgreich, wenn eine aktive, gültige Berechtigung zwischen diesen Benutzern innerhalb desselben Kontos besteht.

Entscheidend ist, dass jeder unter einem Grant getätigte Aufruf für den Eigentümer aufgezeichnet wird. Durch den Aufruf von `listAccess` kann der Eigentümer jeden Aufruf auflisten, den andere Benutzer unter den Grants eines Benutzers getätigt haben, die neuesten zuerst. Dies bietet vollständige Transparenz über jede Recall- oder Retain-Operation, die an seinen Datensätzen durchgeführt wurde.

## TypeScript Code Sample

Installieren Sie das SDK über das Paket `ains-brain`. Das folgende Beispiel zeigt das Erstellen eines Grants, das Abrufen von Fakten im Namen des Eigentümers mittels `asUserId` und das Auflisten der resultierenden Zugriffsprotokolle.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageSharing(ownerUserId: string, collaboratorUserId: string) {
  // Store the initial morning habit
  await brain.retain({
    user_id: ownerUserId,
    text: "I write in my journal every morning before work.",
    occurred_at: "2026-01-12T07:30:00Z",
  });

  // Record the evening habit shift
  await brain.retain({
    user_id: ownerUserId,
    text: "I now write in my journal in the evening, before bed.",
    occurred_at: "2026-09-08T21:00:00Z",
  });

  // Grant read access to the collaborator
  await brain.createGrant(ownerUserId, {
    to_user_id: collaboratorUserId,
    scope: "read",
  });

  // Collaborator reads the owner memory under the grant
  await brain.recall(
    {
      user_id: ownerUserId,
      query: "When do I write in my journal?",
    },
    {
      asUserId: collaboratorUserId,
    }
  );

  // List every call other users made under the user grants, newest first
  const accessLog = await brain.listAccess(ownerUserId, {
    limit: 10,
  });
}
```

## How to Use It in an Agent

Integrieren Sie diesen Ablauf in Ihre Begleiter- oder Journaling-Architektur überall dort, wo Benutzerinteraktionen Grenzen überschreiten:

1. **Establish Delegation**: Wenn ein Benutzer entscheidet, sein Journal mit einem Rechenschaftspartner oder Freund zu teilen, führen Sie `createGrant` für die Kennung des Eigentümers aus. Wählen Sie entsprechend den erforderlichen Berechtigungen entweder `read` oder `read_write`.
2. **Pass Identity Explicitly**: Wenn Sie Abfragen oder Aktualisierungen im Namen des Begleiters ausführen, übergeben Sie `asUserId` mit der Kennung des Delegierten in den Request-Optionen. Das Gateway überprüft, ob ein aktiver Grant existiert, und stellt sicher, dass der Aufruf keine Konten überschreitet.
3. **Avoid Header Errors**: Stellen Sie sicher, dass die Kennung des Delegierten weder leer ist noch nur aus Leerzeichen besteht. Das Senden eines leeren Headers oder die Übergabe mehrerer Werte führt zu einem 400-Fehler.
4. **Audit Activity Regularly**: Rufen Sie in den Einstellungen oder im Datenschutz-Dashboard Ihrer Journaling-App `listAccess` für den Eigentümer auf. Dies listet jeden Aufruf auf, den andere Benutzer unter den Berechtigungen dieses Benutzers getätigt haben, die neuesten zuerst, sodass leicht erkennbar ist, wer wann das Journal eingesehen hat.
5. **Revoke Grants Immediately**: Wenn ein Benutzer die Verbindung zu einem Rechenschaftspartner trennt, rufen Sie `revokeGrant` auf. Das Widerrufen wird sofort wirksam und blockiert alle weiteren Aufrufe, die mit `asUserId` getätigt werden.

## Try it

AINS Brain ist live in der öffentlichen Beta in der Region Tokio (asia-northeast1). Kostenlose Testschlüssel sind ohne Karte verfügbar; Live-Schlüssel nutzen Prepaid-Guthaben. Erkunden Sie Grants und Zugriffsprotokolle unter https://dev-brain.ai-no-te.io/?ref=blog-ai-companion-access
