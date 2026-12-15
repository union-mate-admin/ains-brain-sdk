---
title: "Behandlung von Client-Fehlern im Spiel-NPC-Gedächtnis"
description: "Fangen Sie typisierte Fehler von AINS Brain ab, damit Ihr Spielagent ansprechbar bleibt, wenn das Guthaben sinkt oder Anfragen kollidieren."
slug: "game-npc-memory-errors"
lang: "de"
date: "2026-12-15"
topic: "game-npc-memory-errors"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"fail","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["code: code block language not checked, so not allowed: \"json\" (use ts)"]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-15","differences":[]}
published: {}
---

## Wenn ein NPC den Faden verliert

Stellen Sie sich ein Online-Rollenspiel vor, in dem Nicht-Spieler-Charaktere Details über jeden Abenteurer behalten. Im März betritt ein Spieler die Hauptsiedlung und spricht mit einem erfahrenen Gildenmeister. Während des Gesprächs erklärt der Spieler, dass seine Charakterklasse Waldläufer ist. Das Dialogsystem zeichnet diese Aussage auf, und von diesem Zeitpunkt an erkennt der Gildenmeister den Spieler als Waldläufer an und bietet spezialisierte Jagdaufträge sowie Bögen an.

Acht Monate später, im Oktober, wechselt der Spieler die Klasse und teilt dem Gildenmeister mit, dass er zum Magier gewechselt ist. Unter normalen Betriebsbedingungen speichert der Spielagent diese neue Entwicklung sofort. Der Agent versteht, dass die vorherige Rolle durch die neue Klassenwahl abgelöst wird, sodass der NPC von der Ausgabe von Bogenschießbedarf zur Diskussion über Zauberei übergeht.

Überlegen Sie nun, was passiert, wenn während dieser Interaktion zum Klassenwechsel etwas Unerwartetes geschieht. Vielleicht ist das Prepaid-Konto leer, oder doppelte Anfragen treffen kurz hintereinander aus einer automatisierten Wiederholungsschleife ein. Wenn der Spielserver die resultierende Ausnahme nicht behandelt, stürzt der Client ab oder verwirft die Aktualisierung stillschweigend. Wenn der Spieler später zurückkehrt und fragt, welche Klasse sein Charakter hat, fehlt die Aktualisierung. Der NPC behandelt den vor ihm stehenden Zauberer weiterhin als Waldläufer. Eine saubere Handhabung von Speicheraktualisierungen bedeutet, diese Ausfälle direkt in Ihrem Spielagenten-Code vorherzusehen.

## Der Memory-API-Ansatz

AINS Brain ist in der öffentlichen Beta in der Region Tokio (`asia-northeast1`) live. Live-Schlüssel verbrauchen Prepaid-Guthaben, das über die Konsole hinzugefügt wird, während kostenlose Testschlüssel ohne Karte verfügbar sind. Wenn Sie Spielagenten erstellen, die in Echtzeit mit Spielern interagieren, finden Speicherschreibvorgänge und -abfragen direkt in der Schleife der Spieleraktionen statt. Wenn ein Kontoguthaben zur Neige geht oder ein Infrastrukturproblem einen Konflikt verursacht, sollte die Spielsitzung selbst nicht abstürzen.

Das Paket `ains-brain` stellt typisierte Fehlerklassen für unterschiedliche Laufzeitbedingungen bereit. Anstatt Statuscodes zu parsen oder mehrdeutige Fehlerzeichenfolgen zu untersuchen, prüft ein Agent typisierte Ausnahmen direkt:

- `BalanceEmptyError`: Wird ausgelöst, wenn das Guthaben leer ist und das automatische Aufladen nicht aktiviert ist. In dieser Situation kann der Spielagent einen Betriebshinweis protokollieren und gleichzeitig zulassen, dass die Spielschleife fortgesetzt wird, ohne den Dialogbaum zu unterbrechen.
- `RateLimitError`: Wird ausgelöst, wenn der Client-Datenverkehr die zulässigen Grenzwerte überschreitet. Der Agent kann dies abfangen, ein asynchrones Back-off planen oder auf einen früheren zwischengespeicherten Zustand zurückgreifen.
- `ConflictError` oder `IdempotencyConflictError`: Wird ausgelöst, wenn eine Schreibanforderung mit einer bestehenden oder gleichzeitigen Operation kollidiert. Sichere Wiederholungsversuche mit einem Idempotenzschlüssel stellen sicher, dass wiederholte Schreibvorgänge einmal gespeichert und einmal abgerechnet werden, wodurch doppelte Datensätze vermieden werden.

Das Abfangen dieser Fehler ermöglicht es dem Spielserver zu entscheiden, was der Agent als Nächstes tun soll: auf eine neutrale Antwort zurückgreifen, mit vorhandenem Wissen fortfahren oder den Schreibvorgang sicher wiederholen.

## Behandlung typisierter Fehler in TypeScript

Die folgende Implementierung zeigt, wie typisierte Fehler beim Behalten eines Klassenwechsels und beim Abrufen von Charakterfakten abgefangen werden.

```ts
import { AinsBrain } from "ains-brain";
import { BalanceEmptyError } from "ains-brain";
import { RateLimitError } from "ains-brain";
import { ConflictError } from "ains-brain";
import { IdempotencyConflictError } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function handlePlayerDialogue(playerId: string) {
  let storedFactId: string | null = null;

  try {
    // The player switched their class in October
    const retainResult = await brain.retain(
      {
        user_id: playerId,
        text: "I switched my character's class to mage.",
        occurred_at: "2026-10-05T19:00:00Z"
      },
      {
        idempotencyKey: "dialogue-class-change-1005"
      }
    );

    if ("facts" in retainResult && retainResult.facts.length > 0) {
      storedFactId = retainResult.facts[0].id;
      console.log(storedFactId);
    }
  } catch (error) {
    if (error instanceof BalanceEmptyError) {
      // The balance is empty and auto top-up is not on
      console.log("Prepaid balance is empty; skipping write.");
    } else if (error instanceof RateLimitError) {
      // Request throttled due to rate limits
      console.log("Rate limit hit; deferring write.");
    } else if (error instanceof ConflictError || error instanceof IdempotencyConflictError) {
      // Write collided with an existing request
      console.log("Conflict detected; write already in progress or completed.");
    } else {
      throw error;
    }
  }

  try {
    // Query character facts to inform dialogue
    const recallResult = await brain.recall({
      user_id: playerId,
      query: "What class is my character?",
      limit: 1
    });

    for (const fact of recallResult.facts) {
      console.log(fact.fact);
      console.log(fact.status);
    }
  } catch (error) {
    if (error instanceof RateLimitError) {
      console.log("Recall throttled; using generic fallback dialogue.");
    } else {
      throw error;
    }
  }
}

handlePlayerDialogue("player-8812");
```

## Das Resultat

Wenn `brain.retain` erfolgreich ist, gibt es ein `RetainResult`-Objekt zurück, das `user_id`, `facts`, `superseded`, `units` und `already_stored` enthält. In unserem Spielszenario enthält `facts` den neu gespeicherten Datensatz mit dem Faktentext, der besagt, dass der Benutzer die Klasse seines Charakters zu Magier gewechselt hat, während `superseded` den früheren Fakt enthält, der besagt, dass die Charakterklasse des Benutzers Waldläufer ist.

```json
{
  "user_id": "player-8812",
  "facts": [
    {
      "id": "8f9f979e-c4da-43cb-b2b3-ff7c2d7f2576",
      "fact": "The user switched their character's class to mage."
    }
  ],
  "superseded": [
    {
      "id": "b86e0fbf-e1ea-4abc-980a-ae96a976e7f4",
      "fact": "The user's character class is ranger."
    }
  ]
}
```

Wenn das Prepaid-Guthaben aufgebraucht ist und das automatische Aufladen nicht aktiviert ist, schlägt der Retain-Aufruf mit `BalanceEmptyError` fehl. Da der Agent diesen spezifischen Fehler abfängt, wird der Spieldialog fortgesetzt, ohne eine unbehandelte Ausnahme auszulösen. Wenn der Agent fortfährt und `brain.recall` aufruft, erhält er ein `RecallResult`, das `facts`, `units` und `user_id` enthält. Jeder Eintrag in `facts` enthält Eigenschaften wie `id`, `fact`, `status`, `said_at`, `valid_from` und `valid_to`. Der NPC liest `fact.fact` und `fact.status` und übernimmt reibungslos den aktuellsten gültigen Charakterzustand.

## Ausprobieren

Erkunden Sie die Behandlung typisierter Speicherfehler mit kostenlosen Testschlüsseln unter https://dev-brain.ai-no-te.io/?ref=blog-game-npc-memory-errors
