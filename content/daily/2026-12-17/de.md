---
title: "Fakten eines Endbenutzers mit iterFacts paginieren"
description: "Erfahren Sie, wie Sie mit iterFacts durch die aktuellen Fakten eines Endbenutzers in AINS Brain paginieren und diese bezogen auf einen bestimmten Zeitpunkt lesen, sodass nichts übersprungen oder wiederholt wird."
slug: "page-through-end-user-facts-with-iterfacts"
lang: "de"
date: "2026-12-17"
topic: "support-agent-list"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-17","differences":[]}
published: {}
---

Ein Kunde wendet sich an Ihren Kundensupport. Im Februar teilt er seine ersten Lieferanweisungen mit: "Please ship my orders to 12 Elm Street, Leeds." Sieben Monate später, im September, meldet er sich mit einer Aktualisierung: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on."

Ohne ein explizites System zur Nachverfolgung von Kundenaktualisierungen gerät ein Support-Agent in Schwierigkeiten. Der Kunde ist umgezogen. Ihr Support-Agent versendet weiterhin an die alte Adresse.

## Das Speicherproblem im Kundensupport

Wenn sich Kundendetails über mehrere Support-Interaktionen hinweg ändern, benötigen Agenten eine vollständige Übersicht darüber, was aktuell zutrifft. Konversationen im Kundensupport stoppen nicht, während ein automatisierter Workflow ein Konto prüft. Support-Workflows verarbeiten Kundenprofile regelmäßig in Batches, überprüfen Kundenpräferenzen oder durchsuchen aktive Datensätze zur Vorbereitung von Sendungen.

Wenn ein Agent Benutzerfakten in einer Schleife durchläuft, während neue Datensätze oder Aktualisierungen eintreffen, kann eine standardmäßige Offset-basierte Paginierung unter dem Lesevorgang wegrutschen. Ein zwischen zwei Seiten eingefügter oder ersetzter Datensatz führt dazu, dass ein Eintrag übersprungen oder wiederholt wird. Im Kundensupport bedeutet ein fehlender Datensatz, dass ein Paket an eine veraltete Straße geliefert wird, während doppelte Datensätze bei automatisierten Prüfungen Verarbeitungszyklen verschwenden.

Ein Agent benötigt zwei entscheidende Garantien bei der Überprüfung gespeicherter Datensätze. Erstens benötigt er eine geordnete Möglichkeit, jede bekannte Aussage zu durchlaufen, ohne manuelle Seiten-Tokens zu verwalten. Zweitens muss er den Zustand der Welt zu einem exakten Zeitpunkt eingefroren prüfen können, um sicherzustellen, dass Live-Schreibvorgänge die Reihenfolge der Fakten mitten im Durchlauf nicht verschieben.

## Fakten bezogen auf einen Zeitpunkt lesen

AINS Brain fungiert als Speicherdienst für Agenten und speichert datierte Fakten für jeden Endbenutzer. Der Dienst befindet sich in der öffentlichen Beta in der Region Tokio (asia-northeast1). Kostenlose Testschlüssel sind ohne Karte erhältlich, während Live-Schlüssel Guthaben auf Guthabenbasis nutzen. Wenn Text an die retain-Methode gesendet wird, speichert sie Fakten mit dem Quellsatz und Zeitstempeln. Ein neuerer Fakt über dasselbe Detail ersetzt den älteren, wobei der ältere Eintrag im Verlauf verbleibt. Das retain-Feature befindet sich in der Vorschau.

Um alle gespeicherten Aussagen sicher anzuzeigen, stellt das SDK `listFacts` und den asynchronen Generator `iterFacts` bereit. Die `as_of`-Funktion, die sich in der Vorschau befindet, ermöglicht es Ihnen abzufragen, was zu einem vergangenen Datum zutraf, oder die Iteration auf einen exakten Zeitpunkt festzulegen. Wenn `as_of` gesetzt ist, geben `listFacts` und `iterFacts` die Fakten zurück, die zu diesem spezifischen Zeitpunkt gültig waren, so wie sie jetzt bekannt sind. Das Paginieren mit `iterFacts` unter Übergabe eines `as_of`-Wertes garantiert, dass ein stabiler Schnappschuss von Anfang bis Ende durchlaufen wird.

Testschlüssel wenden `occurred_at` nicht an, daher antwortet `as_of` bei Verwendung von Testschlüsseln nur nach den Daten der Demoperson. Bei Live-Schlüsseln bestimmt der an `occurred_at` übergebene Zeitstempel die chronologische Gültigkeit des Fakts.

## TypeScript-Implementierung

So speichern Sie die Aussagen des Kunden, prüfen eine einzelne Seite mit `listFacts` und streamen jeden aktiven Fakt mit `iterFacts`.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function syncCustomerFacts(userId: string) {
  // Store the initial delivery address
  await brain.retain({
    user_id: userId,
    text: "Please ship my orders to 12 Elm Street, Leeds.",
    occurred_at: "2026-02-03T10:00:00Z",
  });

  // Store the updated delivery address
  await brain.retain({
    user_id: userId,
    text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on.",
    occurred_at: "2026-09-14T10:00:00Z",
  });

  // Check the initial page with listFacts
  const page = await brain.listFacts(userId, {
    limit: 10,
  });

  // Stream current facts as of a fixed point in time
  const snapshotTime = "2026-12-10T06:19:58Z";
  const activeFacts = [];

  for await (const record of brain.iterFacts(userId, { as_of: snapshotTime, limit: 10 })) {
    activeFacts.push({
      id: record.id,
      fact: record.fact,
      recorded_at: record.recorded_at,
      valid_from: record.valid_from,
      valid_to: record.valid_to,
    });
  }

  return {
    firstPageCount: page.facts.length,
    firstPageCursor: page.next_cursor,
    firstPageAsOf: page.as_of,
    firstPageUserId: page.user_id,
    items: activeFacts,
  };
}
```

## Rückgabe-Ergebnis

Der Aufruf von `listFacts` liefert ein `FactsPage`-Objekt zurück, das `as_of`, `facts`, `next_cursor` und `user_id` enthält. Jedes Element innerhalb des `facts`-Arrays ist ein `Fact`, der `id`, `fact`, `recorded_at`, `valid_from` und `valid_to` enthält.

Bei der Iteration mit `iterFacts` liefert der Generator jeden `Fact`-Datensatz einzeln über Seitengrenzen hinweg. Im Szenario des Kundenumzugs erzeugt die Iteration über die Datensätze mit Stand Dezember einen einzigen aktiven Fakt mit der ID `c4433632-4f23-451d-b212-c98d7b38062b`, der besagt, dass der Benutzer umgezogen ist und darum gebeten hat, Bestellungen ab jetzt an 4 Harbour Road, Bristol zu senden. Die frühere Leeds-Adresse mit der ID `a48f9863-1fea-4eb3-ac72-c96a27f3ac83` wurde abgelöst, sodass ihr `valid_to`-Zeitstempel endete, als die Bristol-Adresse in Kraft trat. Da `iterFacts` nur das liefert, was zum ausgewählten Zeitpunkt gültig ist, erscheint der veraltete Leeds-Datensatz nicht im aktiven Schnappschuss.

## Einsatz in einem Agenten

Während einer Kundensupport-Sitzung muss Ihr Agent Versanddetails bestätigen, bevor er ein Paket bucht oder Kontowartungen durchführt. Anstatt unstrukturierte Chat-Protokolle zu durchsuchen oder inkonsistente Zustände bei gleichzeitigen Gesprächsbeiträgen zu riskieren, ruft der Agent `iterFacts` für den Kunden auf.

Das Setzen von `as_of` stellt sicher, dass der Agent einen unveränderlichen Schnappschuss sieht, selbst wenn eingehende Hintergrundaktualisierungen mitten im Gespräch neue Notizen schreiben. Der Agent iteriert durch den Generator und sammelt alle aktuellen Einschränkungen, ohne Cursor-Zeichenketten nachverfolgen oder Paginierungsschleifen manuell handhaben zu müssen.

Wenn der Agent historischen Kontext benötigt, wie beispielsweise die Überprüfung, wohin eine Bestellung im Mai versendet wurde, gibt die Übergabe dieses vergangenen Datums an `as_of` stattdessen die Adresse in Leeds zurück. Der Agent vermeidet den Versand von Waren an den falschen Ort, überspringt keine Datensätze und benötigt keinen benutzerdefinierten Abgleichscode.

## Ausprobieren

Beginnen Sie mit der Indexierung von Fakten für Kundensupport-Interaktionen unter https://dev-brain.ai-no-te.io/?ref=blog-support-agent-list
