---
title: "Delegieren von Kundensupport-Zugriffen mit Grants in AINS Brain"
description: "Erfahren Sie, wie Sie AINS Brain Grants einsetzen, damit ein Benutzer die Lieferadresse eines anderen Benutzers abrufen und den Zugriff unverzüglich widerrufen kann."
slug: "support-agent-grants"
lang: "de"
date: "2026-12-23"
topic: "support-agent-grants"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {"mastodon":{"url":"https://mastodon.social/@union_mate_jp/117832724102327533","at":"2026-12-23"}}
---

## Ein Lieferdilemma über Konten hinweg

Ein Kundensupport-Agent steht vor einem vertrauten Problem: Ein Endbenutzer möchte, dass ein Partner oder Familienmitglied Lieferungen in seinem Namen prüft. Im Februar teilt ein Kunde dem Support mit: "Please ship my orders to 12 Elm Street, Leeds." Sieben Monate später, im September, ändert der Kunde seinen Standort: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on."

Angenommen, der Partner des Kunden kontaktiert nun Ihren Kundensupport-Agenten, um zu prüfen, wohin ausstehende Sendungen geliefert werden. Der Kunde ist umgezogen, aber Ihr Support-Agent versendet weiterhin an die alte Adresse, wenn er sich auf veraltete Kopien stützt, oder er findet überhaupt keine Adresse, wenn er das Konto des Partners direkt prüft. Ohne strukturierte Delegation zwischen Datensätzen blockiert ein Support-Agent entweder legitime Anfragen oder verlässt sich auf manuelle Datenduplizierung über mehrere Kundenprofile hinweg.

## Warum Agenten Freigaben falsch handhaben

Das Verwalten von Multi-User-Delegation innerhalb benutzerdefinierter Anwendungslogik führt oft zu Sicherheitslücken und veralteten Datenständen. Entwickler kopieren manchmal Lieferdetails zwischen Benutzerdatensätzen oder teilen rohe Bezeichner über Sitzungen hinweg. Wenn der primäre Kunde seine Adresse ändert oder beschließt, die Berechtigung zu widerrufen, bleiben kopierte Daten im Profil des Partners unverändert. Infolgedessen versendet der Support-Agent weiterhin Pakete an die vorherige Adresse.

Ein weiterer Fehler tritt auf, wenn Agenten Benutzerkontexte vertauschen. Der primäre Kunde wollte niemals administrative Kontrolle oder Exportrechte teilen, dennoch gewähren Ad-hoc-Berechtigungen oft weitreichende Sichtbarkeit über das gesamte System hinweg. Wenn der Kunde die Berechtigung widerruft, führen zwischengespeicherte Token oder replizierte Datensätze dazu, dass der Agent weiterhin vertrauliche Adressdetails abruft, nachdem die Berechtigung beendet wurde.

Darüber hinaus fehlt bei benutzerdefinierter Freigabelogik häufig die Zugriffsprotokollierung. Wenn ein Support-Agent eine Adresse für einen sekundären Benutzer liest, hat der Kontoinhaber kein klares Protokoll darüber, wer auf seine Daten zugegriffen hat, wann die Abfrage stattfand oder ob die Autorisierung noch aktiv war. Das Erstellen benutzerdefinierter Autorisierungsprüfungen für jede einzelne Agentenaktion erhöht den Entwicklungsaufwand und führt zu Fehlerquellen, an denen Zugriffsprüfungen möglicherweise vollständig übersprungen werden.

## Der Ansatz der Memory API

AINS Brain bietet Speicher für KI-Agenten und speichert datierte Fakten für jeden Endbenutzer. Mit der Freigabefunktion kann ein Endbenutzer einem anderen Endbenutzer desselben Kontos Lese- oder read_write-Zugriff auf seinen gesamten Speicher gewähren, optional bis zu einem bestimmten Datum.

Grants überschreiten niemals Konten. Sensible Operationen wie never_true, delete, export und das Verwalten von Grants verbleiben strikt beim Eigentümer. Darüber hinaus decken Grants den gesamten Speicher ab, keine einzelnen Themen. Der Header AINS-As-User benennt einen Endbenutzer: Wird er leer, mit Leerzeichen oder mehr als einmal gesendet, wird der Aufruf mit 400 abgelehnt. Ein Widerruf wird unverzüglich wirksam. Wenn ein autorisierter Benutzer eine Aktion im Namen des Eigentümers ausführt, stellt Ihr Code die Benutzeridentität des Assistenten über Anforderungsoptionen bereit, und jeder im Rahmen eines Grants durchgeführte Aufruf wird für den Eigentümer aufgezeichnet.

## TypeScript-Implementierung

Der folgende Code zeigt, wie ein Eigentümer Adressfakten speichert, einem sekundären Benutzer Lesezugriff gewährt, die Adresse im Rahmen dieses Grants abruft und den Grant schließlich widerruft.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function manageSupportSharing() {
  const ownerId = "user-owner-123";
  const assistantUserId = "user-assistant-456";

  // Store the initial address
  const initialRetain = await brain.retain({
    user_id: ownerId,
    text: "Please ship my orders to 12 Elm Street, Leeds.",
    occurred_at: "2026-02-03T10:00:00Z",
  });

  // Store the updated address
  const updatedRetain = await brain.retain({
    user_id: ownerId,
    text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on.",
    occurred_at: "2026-09-14T10:00:00Z",
  });

  // Owner grants read access to another user
  const grant = await brain.createGrant(ownerId, {
    to_user_id: assistantUserId,
    scope: "read",
  });

  // The assistant recalls the current shipping address under the grant
  const recallResult = await brain.recall(
    {
      user_id: ownerId,
      query: "Where should my orders ship?",
    },
    {
      asUserId: assistantUserId,
    }
  );

  // Revoke the grant immediately
  const revoked = await brain.revokeGrant(ownerId, grant.grant_id);

  return {
    initialRetain,
    updatedRetain,
    grant,
    recallResult,
    revoked,
  };
}
```

## Das Resultat

Beim Ausführen von `createGrant` gibt der Aufruf ein `Grant`-Objekt zurück, das die zugewiesene `grant_id`, die Empfänger-`to_user_id`, den auf `"read"` gesetzten gewährten `scope` und `live` auf `true` gesetzt enthält. Dadurch wird die Autorisierung hergestellt, ohne zugrunde liegende Speichereinträge zu duplizieren.

Wenn `brain.recall` mit `asUserId` ausgeführt wird, die auf den autorisierten Benutzer verweist, greift es auf die aktuellen Fakten des Eigentümers zu und gibt ein `RecallResult` zurück, das den aktualisierten Standort in Bristol enthält. Das Ergebnis enthält `user_id` gesetzt auf `user-owner-123`, `units`, welche die abgerechneten Abfragekosten angeben, und eine `facts`-Liste mit dem einzelnen aktiven Fakt: "The user moved and requested orders be shipped to 4 Harbour Road, Bristol from now on." Die frühere Adresse in Leeds wird automatisch abgelöst.

Der Aufruf von `brain.revokeGrant` gibt unverzüglich ein `Grant`-Objekt zurück, bei dem `live` auf `false` steht und `revoked_at` den Zeitstempel der Stornierung enthält. Nach dem Widerruf schlagen alle nachfolgenden Abrufversuche mit dieser `asUserId` sofort fehl, wodurch sichergestellt wird, dass der Zugriff sauber und ohne verbleibende Berechtigungen beendet wird.

## Verwenden von Grants in einem Support-Agenten

Wenn ein Kundensupport-Agent eine Anfrage von einem Benutzer erhält, der sich nach der Lieferung einer anderen Person erkundigt, prüft der Agent, ob ein aktiver Grant vorliegt. Durch die Übergabe von `asUserId` in den Anforderungsoptionen agiert der Agent vollständig innerhalb der vom Kontoinhaber festgelegten Grenzen.

Da Grants den gesamten Speicher und nicht einzelne Themen abdecken, kann der autorisierte Benutzer relevanten datierten Kontext abrufen, ohne dass der Agent Datensätze über Profile hinweg duplizieren muss. Der Kontoinhaber behält die vollständige Übersicht: Jeder Vorgang, der unter Verwendung von `asUserId` ausgeführt wird, wird im Zugriffsprotokoll des Eigentümers aufgezeichnet und ist über `brain.listAccess` einsehbar.

Wenn ein Kunde den Support kontaktiert, um eine Freigabe zu widerrufen, beendet der Aufruf von `revokeGrant` diesen Zugriff augenblicklich auf Ihrer gesamten Kundensupport-Plattform. Dieses Design verhindert häufige Support-Fallstricke, bei denen ein widerrufener Benutzer weiterhin private Adressen einsehen kann oder bei denen veraltete Zieldetails in sekundären Konten verbleiben.

## Ausprobieren

AINS Brain ist in der öffentlichen Beta-Phase in der Region Tokio (asia-northeast1) verfügbar. Kostenlose Testschlüssel sind ohne Karte erhältlich, und Live-Schlüssel nutzen Guthabenbasis. Erkunden Sie die Entwicklerdokumentation und testen Sie Grants noch heute: https://dev-brain.ai-no-te.io/?ref=blog-support-agent-grants
