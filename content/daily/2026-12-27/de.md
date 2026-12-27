---
title: "Verkaufsgesprächsnotizen konsistent paginieren mit iterFacts"
description: "Erfahren Sie, wie Sie mit iterFacts und listFacts in AINS Brain durch die aktuellen Verkaufsfakten eines Endnutzers blättern, ohne Datensätze zu überspringen oder zu wiederholen."
slug: "sales-call-notes-list"
lang: "de"
date: "2026-12-27"
topic: "sales-call-notes-list"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {"mastodon":{"url":"https://mastodon.social/@union_mate_jp/117855408385282496","at":"2026-12-27"}}
---

## Outdated contact notes

Ein Vertriebsmitarbeiter öffnet einen Kundendatensatz, um sich auf ein bevorstehendes Gespräch vorzubereiten. Im Februar besagt die erfasste Notiz, dass der Hauptansprechpartner Dana Lee ist, Head of IT. Einige Monate später, im September, findet ein weiteres Verkaufsgespräch statt. Die in diesem Meeting erfasste Notiz besagt, dass der Hauptansprechpartner nun Sam Ortiz ist, Head of IT.

Wenn Software Datensätze über mehrere Abfragen hinweg ohne einen exakten Zeitpunkt erfasst, verschieben sich Daten während des Lesens. Der Hauptansprechpartner des Accounts hat sich geändert. Ihr Assistent bereitet den Mitarbeiter weiterhin auf den alten vor oder liest doppelte Einträge, wenn während des Paginierens neue Notizen eintreffen. Wenn ein Account viele Notizen enthält, die über mehrere Kundengespräche hinweg gesammelt wurden, riskiert ein Werkzeug, das einfach über Standardseiten paginiert, neue Fakten zu übersehen, die Indizes während des Durchlaufs verschieben, oder veraltete Elemente zu lesen, die kurz zuvor abgelöst wurden. Um einen Vertriebsmitarbeiter präzise zu informieren, muss Ihre Anwendung die bekannten Fakten so durchlaufen, wie sie zu einem bestimmten Zeitpunkt vorlagen.

## Pinned point-in-time reads

AINS Brain befindet sich in der öffentlichen Beta und bietet Speicher für Fakten von Endnutzern in der Region Tokio (asia-northeast1). Das Speichern von Text über retain ist in der Vorschau verfügbar. Wenn Text über `retain` eingeht, speichert der Dienst einzelne Fakten, jeweils verknüpft mit dem Satz, aus dem sie stammen, und dem Zeitpunkt der Äußerung. Ein neuerer Fakt über denselben Gegenstand ersetzt den älteren, und der ältere verbleibt im Verlauf. Retain speichert keine Dateien, Bilder oder Audiodaten und entscheidet nicht eigenständig, dass ein gespeicherter Fakt niemals wahr war.

Das Lesen dessen, was zu einem vergangenen Datum zutraf, ist ebenfalls in der Vorschau verfügbar. Die Übergabe eines `as_of`-Parameters an Faktenauflistungen antwortet mit den Fakten, die zu diesem Zeitpunkt zutrafen, wie sie jetzt bekannt sind: die alte Adresse vor einem Umzug, die neue danach. Ein Fakt, der sich als nie zutreffend herausstellte, erscheint nie. Bei Testschlüsseln wird `occurred_at` nicht angewendet, sodass `as_of` nur anhand der Daten der Demo-Person antwortet.

Beim Lesen aller Fakten für einen Account übernimmt `iterFacts` die Paginierung hinter einem asynchronen Generator, während die Abfrage auf eine konsistente Ansicht fixiert wird. Da die Leseoperation auf diesen einzelnen Zeitpunkt verweist, verschieben während des Durchlaufs hinzugefügte Datensätze die Ergebnisliste nicht. Dies verhindert, dass Fakten über Seitengrenzen hinweg übersprungen oder dupliziert werden. Wenn Sie direkten Zugriff auf Cursor-Metadaten oder feste Batches benötigen, gibt `listFacts` einzelne Seiten mit Cursor-Tokens zurück.

## Paging through facts with the TypeScript SDK

Der folgende Code speichert die Aktualisierungen der Verkaufsgespräche, paginiert Fakten mit `iterFacts` bezogen auf ein bestimmtes Datum und nutzt `listFacts`, um den Cursor direkt zu inspizieren.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function syncSalesNotes() {
  const userId = "account-usr-401";

  // Store the initial note from February
  const initialRetain = await brain.retain({
    user_id: userId,
    text: "Our main contact is Dana Lee, head of IT.",
    occurred_at: "2026-02-20T15:00:00Z",
  });

  // Store the update from September
  const updatedRetain = await brain.retain({
    user_id: userId,
    text: "Our main contact is now Sam Ortiz, head of IT.",
    occurred_at: "2026-09-01T15:00:00Z",
  });

  // Stream facts as they stood in May using iterFacts
  const historicalFacts: string[] = [];
  for await (const fact of brain.iterFacts(userId, {
    as_of: "2026-05-01T00:00:00Z",
    limit: 10,
  })) {
    historicalFacts.push(fact.fact);
  }

  // Fetch the current page directly with listFacts
  const page = await brain.listFacts(userId, {
    limit: 1,
  });

  return {
    storedFacts: initialRetain,
    supersededFacts: updatedRetain,
    historicalFacts,
    firstCurrentFact: page.facts[0]?.fact,
    nextCursor: page.next_cursor,
  };
}
```

## The returned data

Der Aufruf von `listFacts` liefert eine `FactsResponse`, die `as_of`, `facts`, `next_cursor` und `user_id` enthält. Jedes Element innerhalb von `facts` enthält `fact`, `id`, `recorded_at`, `valid_from` und `valid_to`.

In unserem Durchlauf gab `listFacts` `next_cursor` als null zurück, `user_id` als "account-usr-401" und ein Array mit einem einzelnen aktuellen Fakteneintrag mit `id` gleich "dbab98df-45ff-4e50-9595-018ceeebdbe7", `fact` gleich "Our main contact is now Sam Ortiz, head of IT." und `recorded_at` gleich "2026-12-10T06:21:11Z". Beim Durchlaufen der Fakten mit `as_of` auf "2026-05-01T00:00:00Z" liefert `iterFacts` den historischen Datensatz mit `id` gleich "840a6d27-4e05-40ee-9cac-c01c6bf96f6d" und `fact` gleich "Our main contact is Dana Lee, head of IT."

## In an agent workflow

Vor Beginn eines Kontaktaufnahmeanrufs oder eines Kundenbriefings fragt die Anwendung Fakten mittels `iterFacts` ab, um den gesamten bekannten Kontext über den Account zu laden. Die sequentielle Paginierung stellt sicher, dass der Ablauf jedes Detail erhält, ohne durch gleichzeitige Aktualisierungen beeinträchtigt zu werden. Wenn während des Lesevorgangs neue Notizen gespeichert werden, behält der asynchrone Generator seine Snapshot-Position bei, ohne Fakten über Seiten hinweg zu wiederholen.

Wenn der Arbeitsablauf die Überprüfung von Vereinbarungen oder Kontakten aus früheren Quartalen erfordert, liefert die Angabe eines `as_of`-Arguments den exakten Zustand zu diesem Zeitpunkt statt einer unbeabsichtigten Mischung aus vergangenen und aktuellen Notizen. Ihr Vertriebsassistent kann die genaue Struktur des Accounts so rekonstruieren, wie sie bei vergangenen Besprechungen vorlag, und sie anschließend mit der aktuellen Faktenliste abgleichen, um Änderungen für den Mitarbeiter hervorzuheben.

## Try it

Kostenlose Testschlüssel sind ohne Karte verfügbar; Live-Schlüssel nutzen Prepaid-Guthaben. Richten Sie Ihren Client ein und führen Sie `iterFacts` für Ihre Kundendatensätze aus:

https://dev-brain.ai-no-te.io/?ref=blog-sales-call-notes-list
