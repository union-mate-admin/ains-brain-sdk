---
title: "Korrektur von Spiel-NPC-Gedächtnissen mit Faktenhistorie"
description: "Erfahren Sie, wie Sie veraltete Fakten von Spielcharakteren als Update-Korrektur markieren und gleichzeitig die vollständige Faktenhistorie mit der AINS Brain API beibehalten."
slug: "game-npc-memory-update"
lang: "de"
date: "2026-12-29"
topic: "game-npc-memory-update"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

In einem Open-World-Rollenspielabenteuer sollte ein Begleiter im Spiel erkennen, wie sich ein Spielercharakter im Laufe der Zeit entwickelt. Stellen Sie sich einen Abenteurer vor, der seine Reise im März als Waldläufer beginnt. Er erkundet das Grenzland, verfolgt Wildtiere und baut seinen gesamten Ruf auf Treffsicherheit auf. Sieben Monate vergehen, und im Oktober wechselt der Spieler seine Charakterklasse zu Magier. Wenn der Spieler die örtliche Taverne besucht, um mit einem verbündeten Questgeber zu sprechen, entsteht eine unangenehme Diskrepanz: Der Begleiter begrüßt ihn immer noch als Waldläufer, bietet Bogensehnen und Fährtenlesetipps für die Wildnis an, anstatt seine arkanen Roben anzuerkennen.

## Warum Agenten beim Klassenfortschritt scheitern

Konversationsagenten haben oft Probleme, wenn sich Zustände im Laufe der Zeit ändern. Wenn einem Agenten eine Sammlung von Dialognotizen über mehrere Spielsitzungen hinweg übergeben wird, behandelt er vergangene Aussagen möglicherweise als gegenwärtige Wahrheiten. Der Spieler gab früher an, dass er ein Waldläufer war, und er gab später auch an, dass er zum Magier gewechselt hat. Wenn der Agent nicht versteht, dass die frühere Tatsache damals wahr war, jetzt aber nicht mehr wahr ist, bringt er den zeitlichen Ablauf durcheinander. Ohne explizite Zustandsverwaltung spricht Ihr NPC immer noch mit einem Waldläufer.

Vergangene Fakten einfach vollständig zu löschen, ist ebenfalls keine Lösung. Wenn Sie den früheren Datensatz direkt löschen, verliert der Agent den Überblick über die persönliche Reise des Spielers. Ein facettenreicher NPC sollte wissen, dass Sie früher ein Waldläufer waren, und gleichzeitig anerkennen, dass Sie heute Zaubersprüche wirken. Um ein echtes [Game NPC memory](https://dev-brain.ai-no-te.io/docs/use-cases/game-npc-memory) aufzubauen, benötigen Sie einen Gedächtnisspeicher, der versteht, wie sich Fakten entwickeln, und der nachverfolgt, was wahr war, was sich geändert hat und warum.

## Die API-Idee: Update-Korrekturen und Faktenhistorie

AINS Brain ist eine Gedächtnis-API für KI-Agenten, die datierte Fakten über jeden Endbenutzer einer Anwendung speichert. Derzeit in der öffentlichen Beta in der Region Tokio (asia-northeast1) betrieben, bietet sie dedizierte Endpunkte, um Zustandsübergänge sauber zu handhaben, ohne die historische Aufzeichnung zu beschädigen.

Anstatt jede Änderung als einfaches Überschreiben von Rohtext zu behandeln, bietet AINS Brain eine Korrekturfunktion, die sich in der Vorschau befindet. Wenn eine vorhandene Tatsache das Ende ihrer Gültigkeit erreicht, können Sie eine Korrektur mit `kind: "update"` senden. Eine Update-Korrektur besagt, dass eine Tatsache wahr war und es nicht mehr ist, wodurch sie in der Historie der Tatsache erhalten bleibt. Sie bearbeitet nicht den Text einer Tatsache; speichern Sie den neuen Wert mit retain. Im Gegensatz dazu ist der Typ `never_true` für Fakten reserviert, die von Anfang an nie gestimmt haben, und blendet sie aus jeder Ansicht aus, einschließlich vergangener Ansichten. Die Option `never_true` ist für die eigene Korrektur des Endbenutzers gedacht, und nur der Eigentümer des Gedächtnisses darf sie senden.

Um zu überprüfen, was im Laufe der Zeit mit einer Information geschehen ist, können Sie die Funktion für die Faktenhistorie aufrufen, die sich ebenfalls in der Vorschau befindet. Dieser Endpunkt listet jede Änderung an einer Tatsache auf, die älteste zuerst: recorded, superseded (mit der Tatsache, die sie ersetzt hat), update, never_true, closed, mit Notizen. Er zeigt nicht die Historie anderer Endbenutzer an. Wir sollten anmerken, dass eine von 40 Korrekturen in vier Live-Testläufen verloren ging, während wir eine neue Version veröffentlichten.

## Aktualisieren des Charakterzustands in TypeScript

Der folgende TypeScript-Code zeigt, wie man eine anfängliche Tatsache speichert, den aktiven Zustand abruft, eine Update-Korrektur anwendet, wenn sich die Klasse ändert, die neue Klasse speichert und das vollständige Prüfprotokoll mithilfe von history überprüft.

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function manageCharacterMemory() {
  const userId = "player-character-404";

  // Store the initial class selection in March
  const initialRetain = await brain.retain({
    user_id: userId,
    text: "My character's class is ranger.",
    occurred_at: "2026-03-02T19:00:00Z",
  });

  let rangerFactId = "";
  if (isPending(initialRetain)) {
    const done = await brain.waitForRequest(initialRetain);
    console.log("Pending retain finished:", done.status);
  } else {
    console.log("Stored units:", initialRetain.units);
    rangerFactId = initialRetain.facts[0]?.id ?? "";
  }

  // Recall current knowledge before the change
  const beforeRecall = await brain.recall({
    user_id: userId,
    query: "What class is my character?",
  });
  console.log("Recalled fact before update:", beforeRecall.facts[0]?.fact);

  // Mark the ranger fact as no longer true in October
  if (rangerFactId) {
    const correctionResult = await brain.correct({
      user_id: userId,
      fact_id: rangerFactId,
      kind: "update",
      note: "Player transitioned to magic disciplines.",
    });

    if (isPending(correctionResult)) {
      const resolved = await brain.waitForRequest(correctionResult);
      console.log("Pending correction completed:", resolved.status);
    } else {
      console.log("Correction recorded at:", correctionResult.at);
      console.log("Correction kind:", correctionResult.kind);
    }
  }

  // Retain the newly chosen class
  const updatedRetain = await brain.retain({
    user_id: userId,
    text: "I switched my character's class to mage.",
    occurred_at: "2026-10-05T19:00:00Z",
  });

  if (!isPending(updatedRetain)) {
    console.log("Stored updated facts:", updatedRetain.facts.length);
    console.log("Superseded facts:", updatedRetain.superseded.length);
  }

  // Inspect the timeline of the original fact
  if (rangerFactId) {
    const factHistory = await brain.history(userId, rangerFactId);
    console.log("Fact text:", factHistory.fact);
    console.log("History change entries:", factHistory.changes.length);
  }
}

manageCharacterMemory();
```

Der Aufruf `correct` gibt Felder zurück, die `at`, `fact`, `fact_id`, `kind`, `note` und `user_id` enthalten, was bestätigt, dass das Update registriert wurde, während `history` die Felder `changes`, `fact` und `user_id` zurückgibt, wodurch Ihre Anwendung Zugriff auf jede für diese Tatsache aufgezeichnete Änderung erhält.

## Wie Sie dies in Ihrem NPC-Agenten verwenden

Wenn Ihr NPC ein Gespräch beginnt, rufen Sie `recall` mit dem aktuellen Dialogkontext auf. Da die frühere Waldläufer-Tatsache aktualisiert und nicht stillschweigend als aktive Wahrheit beibehalten wurde, priorisiert `recall` die aktuelle Magier-Identität.

Wann immer Ihr Agent über alte Abenteuer nachdenken möchte, kann er die Historie der Tatsache einsehen. Der NPC kann vergangene Errungenschaften anerkennen, ohne sie mit aktuellen Fähigkeiten zu verwechseln. Beispielsweise kann das Dialogsystem prüfen, ob ein Update stattgefunden hat, die vorherige Rolle sehen und diesen Fortschritt natürlich in das Gespräch einbinden. Dadurch können Sie Charaktere erstellen, die sich tief in der Geschichte Ihrer Welt verankert anfühlen, ohne vergangene Meilensteine des Spielers mit der gegenwärtigen Realität zu verwechseln.

Die Handhabung von gegenwärtiger Wahrheit und vergangenen Ereignissen verleiht Ihrem Spielbegleiter Kontinuität. Ein Spieler, der Stunden damit verbringt, einen bestimmten Pfad zu erkunden, wird es schätzen, wenn ein NPC diese Reise respektiert, anstatt sie entweder zu vergessen oder in der Vergangenheit festzustecken.

## Probieren Sie es aus

Kostenlose Testschlüssel sind ohne Kreditkarte verfügbar, während Live-Schlüssel Prepaid-Guthaben verwenden. Erkunden Sie den Dienst in der öffentlichen Beta und beginnen Sie mit dem Aufbau von Gedächtnis in Ihrem Spiel unter https://dev-brain.ai-no-te.io/?ref=blog-game-npc-memory-update
