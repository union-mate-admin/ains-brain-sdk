---
title: "Abfragen vergangener NPC-Erinnerungen mit as_of und Testschlüsseln"
description: "Erfahren Sie, wie Sie AINS Brain-Testschlüssel und den recall-Parameter as_of verwenden, um vergangene Charakterzustände für einen Spiel-NPC zu untersuchen."
slug: "game-npc-memory-as-of-test-key"
lang: "de"
date: "2026-12-20"
topic: "game-npc-memory-test-key"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-20","differences":[]}
published: {"mastodon":{"url":"https://mastodon.social/@union_mate_jp/117815738511472549","at":"2026-12-20"}}
---

## Wenn NPC-Dialoge asynchron werden

Ein Spieler erstellt im März einen Charakter als Waldläufer. Monate vergehen, Quests enden, und acht Monate später im Oktober wechselt der Spieler zu einem Magier. Als der Spieler eine Taverne in der Stadt besucht, begrüßt ihn ein NPC-Wirt. Der Spieler hat die Klasse gewechselt. Ihr NPC spricht immer noch mit einem Waldläufer.

Ohne einen expliziten Zeitdatensatz klammern sich Agenten oft an den Zustand, der zuerst erfasst wurde, oder verwechseln widersprüchliche frühere Aussagen. Wenn der NPC verstehen muss, wer der Charakter in einem früheren Kapitel der Geschichte war, oder einfach verstehen will, was sich geändert hat, reichen statische Datensätze nicht aus. Der Agent muss Fakten so abrufen, wie sie zu einem bestimmten Zeitpunkt vorlagen, ohne frühere Rollen mit aktuellen zu verwechseln.

Wenn Dialoglogik rein auf unstrukturierten Textblöcken ohne zeitliche Grenzen basiert, entstehen über lange Quest-Bögen hinweg subtile Fehler. Ein NPC, der Ausrüstung anbietet, empfiehlt möglicherweise Bögen statt Stäbe, weil eine alte Aussage ohne explizites Enddatum fortbesteht. Wenn ein Entwickler das Profil hingegen vollständig überschreibt, vergisst der NPC komplett, dass der Held jemals Bogenschießfähigkeiten in der alten Waldkampagne eingesetzt hat. Die historische Wahrheit zu bewahren und gleichzeitig die aktuelle Situation präzise darzustellen, erfordert ein System, das Fakten als sich im Laufe der Zeit entwickelnde Datensätze behandelt.

## Der Ansatz der Memory API

AINS Brain fungiert als Gedächtnisdienst, der datierte Fakten über jeden Endbenutzer speichert. Er startete in der öffentlichen Beta am 2026-12-07 in der Region Tokio (asia-northeast1). Live-Schlüssel nutzen Prepaid-Guthaben, aber kostenlose Testschlüssel sind ohne Angabe einer Karte verfügbar.

Ein Testschlüssel berührt niemals reale Daten und wird niemals belastet. Stattdessen liest er eine vorgefertigte Demo-Person und schreibt in seinen eigenen kleinen Arbeitsbereich. Das Merkmal `as_of`, das sich derzeit in der Vorschau befindet, ermöglicht es Ihnen abzufragen, was zu einem vergangenen Datum wahr war. Während Live-Schlüssel benutzerdefinierte Ereigniszeiten anwenden, beantworten Testschlüssel `as_of`-Abfragen anhand der vordefinierten Daten der Demo-Person. So können Sie untersuchen, wie der historische Abruf funktioniert, bevor Sie Live-Guthaben ausgeben.

Jede Antwort liefert einen AINS-Environment-Header zurück, der angibt, ob die Antwort aus dem Live- oder dem Sandbox-Speicher stammt. Diese Trennung stellt sicher, dass Experimente während der Entwicklung reale Spielerdatensätze weder überschreiben noch beschädigen können. Die Test-Sandbox fungiert als Stellvertreter für die frühe Entwicklung, sodass Sie Dialogabläufe anhand vorkonfigurierter Spielerhistorien testen können, ohne Datenbanken bereitzustellen oder Zahlungsdetails einzugeben.

## Überprüfen der Charakterklassen-Historie

Das folgende TypeScript-Beispiel initialisiert das SDK mit einem Testschlüssel und führt zwei recall-Anfragen aus: eine zur Abfrage aktueller Fakten und eine mit `as_of`, um den Charakterzustand mit Stand von Juni 2026 zu untersuchen.

```ts
import { AinsBrain } from "ains-brain";

// Initialize the client with an environment test key
const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function checkCharacterMemory() {
  const playerId = "player-1024";

  // Recall what is currently true
  const currentResult = await brain.recall({
    user_id: playerId,
    query: "What class is my character?",
  });

  for (const item of currentResult.facts) {
    console.log(item.id);
    console.log(item.fact);
  }

  // Recall what was true on 2026-06-01T00:00:00Z
  const historicalResult = await brain.recall({
    user_id: playerId,
    query: "What class is my character?",
    as_of: "2026-06-01T00:00:00Z",
  });

  for (const item of historicalResult.facts) {
    console.log(item.id);
    console.log(item.fact);
  }
}

checkCharacterMemory();
```

## Was Recall zurückgibt

Die Methode `recall` gibt ein Objekt zurück, das `facts`, `units` und `user_id` enthält. Jedes abgerufene Element innerhalb von `facts` enthält den gespeicherten Text zusammen mit Bezeichnern wie `id` und `fact`.

Beim ersten Aufruf ohne `as_of` gibt die Abfrage den aktuellen Zustand zurück, bei dem `units` 1 ist, `user_id` mit der Eingabe übereinstimmt und `facts` ein Element enthält, dessen `id` `8f9f979e-c4da-43cb-b2b3-ff7c2d7f2576` lautet und dessen Feld `fact` besagt: "The user switched their character's class to mage."

Beim zweiten Aufruf, bei dem `as_of` auf `2026-06-01T00:00:00Z` gesetzt ist, antwortet der Dienst mit dem, was zu diesem früheren Zeitpunkt wahr war. Das zurückgegebene Array `facts` enthält ein Element, dessen `id` `b86e0fbf-e1ea-4abc-980a-ae96a976e7f4` lautet und dessen Text in `fact` besagt: "The user's character class is ranger."

Durch den Vergleich dieser beiden Antworten können Sie sehen, dass der frühere Fakt abgelöst wurde, als der Klassenwechsel stattfand. Der Gedächtnisdienst bewahrt beide Zustände und entscheidet anhand des angegebenen Zeitpunkts, welcher davon relevant ist.

## Zeitbezogenes Gedächtnis in einem Agenten verwenden

Wenn ein Spieler mit einem NPC interagiert, führt der Agent eine recall-Abfrage nach relevantem Kontext aus. Hängt die Interaktion von den aktuellen Umständen ab, liefert das Weglassen von `as_of` die aktive Klasse: Magier. Der NPC begrüßt den Charakter mit Magier-Dialogen und bietet Zaubersprüche an.

Beim Ausführen einer Flashback-Sequenz, beim Auflösen retrospektiver Dialoge oder beim Bewerten einer bereits im Juni abgeschlossenen Quest übergibt der Dialog-Handler `as_of` mit dem Datum dieser Szene. Der recall-Aufruf liefert den Fakt zurück, dass der Charakter ein Waldläufer war. Der NPC kann die früheren Bogenschieß-Taten des Spielers zutreffend kommentieren, ohne sie mit seiner aktuellen Rolle als Zauberer zu verwechseln.

Entwickler können diese Unterscheidung auch nutzen, um sich vor halluziniertem Fortschritt zu schützen. Wenn ein NPC als Archivar oder Geschichtenerzähler fungiert, kann er mehrere Zeitpunkte abfragen, um die gesamte Reise des Reisenden nachzuerzählen: wie er im Frühling als Waldläufer begann und sich bis zum Herbst zu einem Zauberer entwickelte. Da der Testschlüssel diese Demo-Fakten sicher aus einer Sandbox zurückgibt, können Sie Ihre NPC-Dialoglogik vollständig aufbauen und verifizieren, bevor Sie echte Spielerdaten anbinden.

## Ausprobieren

Holen Sie sich einen kostenlosen Testschlüssel ohne Kreditkarte, um Sandbox-Demo-Fakten zu untersuchen: https://dev-brain.ai-no-te.io/?ref=blog-game-npc-memory-test-key
