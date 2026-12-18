---
title: "Fakten mit as_of in einer KI-Begleit-App abrufen"
description: "Erfahren Sie, wie Sie den AINS Brain recall mit as_of nutzen, um zu prüfen, was ein KI-Begleiter an einem vergangenen Datum wusste, verglichen mit dem, was jetzt wahr ist."
slug: "ai-companion-recall-as-of"
lang: "de"
date: "2026-12-18"
topic: "ai-companion-as-of"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-18","differences":[]}
published: {}
---

## Eine Verschiebung der täglichen Gewohnheiten

Betrachten Sie eine KI-Begleit- oder Tagebuch-App, die sich regelmäßig bei einem Endbenutzer melden soll. Im Januar verfasst der Benutzer einen Eintrag über seine Routine: "I write in my journal every morning before work." Der Begleiter registriert diese Gewohnheit. Bei der Planung von Benachrichtigungen weiß er, dass der Morgen das Zeitfenster für das Tagebuch ist.

Acht Monate später, im September, ändert sich das Leben. Der Benutzer erfasst einen neuen Eintrag: "I now write in my journal in the evening, before bed."

Wenn die Anwendung nach aktuellen Gewohnheiten fragt, benötigt sie die aktuelle Routine. Der Benutzer hat das Tagebuchschreiben auf den Abend verlegt. Ihre App erinnert ihn weiterhin jeden Morgen, wenn sie nicht nachverfolgt, wann die Änderung wirksam wurde. Was aber, wenn der Benutzer eine retrospektive Frage zu einer alten Reflexion aus dem Mai stellt? Das System muss wissen, was damals galt, neben dem, was jetzt wahr ist.

## Warum ein Agent scheitert

Ein typischer Agentenaufbau hat Schwierigkeiten mit Veränderungen im Zeitverlauf. Wenn eine neue Gewohnheit auftaucht, behalten naive Systeme entweder beide Einträge gleichzeitig aktiv oder überschreiben den alten vollständig.

Bleiben beide Datensätze nebeneinander ohne Datumsangaben aktiv, gerät der Agent durcheinander. Er sieht morgendliches und abendliches Tagebuchschreiben gleichzeitig und erinnert den Benutzer früh am Tag, selbst nachdem sich die Gewohnheit geändert hat. Wird die Vergangenheit alternativ überschrieben, verliert das System die Fähigkeit zu rekonstruieren, wie der Benutzer früher im Jahr lebte. Beim Überprüfen von Mai-Reflexionen kann es nicht feststellen, wann das Tagebuchschreiben früher stattfand.

## Speichern und Abfragen nach Datum

AINS Brain ist eine Speicher-API für KI-Agenten, die datierte Fakten über jeden Endbenutzer speichert. Der Dienst befindet sich in der öffentlichen Beta in der Region Tokio (asia-northeast1). Er bietet Prepaid-Guthaben für Live-Schlüssel und kostenlose Testschlüssel ohne Kreditkarte.

Zwei Kernfunktionen lösen diese Verschiebung:
- retain akzeptiert einen occurred_at-Zeitstempel zusammen mit dem reinen Wortlaut.
- recall akzeptiert einen as_of-Zeitstempel, um das Gedächtnis so zu untersuchen, wie die Dinge an einem vergangenen Datum standen.

Sowohl recall als auch as_of befinden sich in der Vorschau. Wenn Sie eine recall-Anfrage senden, gibt POST /v1/recall die Fakten zurück, die eine Frage im einfachen Wortlaut beantworten, der passendste Treffer zuerst, jeweils mit seinem Quellsatz, wann er geäußert wurde, und einem Satz darüber, woher er stammt. Der Aufruf verfasst keine Antwort für Sie; er liefert Fakten zurück. Er durchsucht Endbenutzer nicht übergreifend, es sei denn, jemand hat Zugriff gewährt. Noch nicht durchgängig gegen den Live-Speicherdienst getestet: dieses Verhalten wird gegen einen Ersatz getestet.

Wenn Sie as_of setzen, antwortet recall mit den Fakten, die zu diesem Zeitpunkt wahr waren, so wie sie heute bekannt sind: die alte Adresse vor einem Umzug, die neue danach. Ein Fakt, der sich als nie wahr herausstellt, taucht nie auf. Beachten Sie, dass bei Testschlüsseln occurred_at nicht angewendet wird, sodass as_of nur anhand der Datumsangaben der Demo-Person antwortet.

## TypeScript-Implementierung

Installieren Sie das Paket ains-brain von npm. Der folgende Code behält beide Einträge bei, stellt die Frage ohne Datumsfilter, um zu sehen, was jetzt wahr ist, und fragt dann mit auf Mai gesetztem as_of ab.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function run() {
  const user_id = "tutor";

  // Record the morning routine in January
  const first = await brain.retain({
    user_id,
    text: "I write in my journal every morning before work.",
    occurred_at: "2026-01-12T07:30:00Z",
  });

  // Record the evening shift in September
  const second = await brain.retain({
    user_id,
    text: "I now write in my journal in the evening, before bed.",
    occurred_at: "2026-09-08T21:00:00Z",
  });

  // Recall what is true now
  const now = await brain.recall({
    user_id,
    query: "When do I write in my journal?",
  });

  // Recall what was true back in May
  const earlier = await brain.recall({
    user_id,
    query: "When do I write in my journal?",
    as_of: "2026-05-01T00:00:00Z",
  });

  return { first, second, now, earlier };
}

run();
```

## Das Resultat

Der Aufruf ohne as_of gibt ein RecallResult zurück, das Fakten enthält, bei denen source_text mit "I now write in my journal in the evening, before bed." übereinstimmt, wobei said_at auf September gesetzt ist. Im Gegensatz dazu gibt der Aufruf mit auf Mai gesetztem as_of Fakten zurück, bei denen source_text mit "I write in my journal every morning before work." übereinstimmt, wobei said_at auf Januar gesetzt ist. Jeder Eintrag innerhalb von facts enthält id, fact, source_text, said_at, recorded_at, valid_from, valid_to, effective_from, status und why, neben units und user_id im RecallResult.

## Verwendung in einem Agenten

Wenn Ihr Begleiter alltägliche Erinnerungen verarbeitet, führen Sie recall ohne einen as_of-Zeitstempel aus. Dies stellt sicher, dass Ihre App nur die aktuell gültigen Gewohnheiten berücksichtigt.

Wenn Ihr Begleiter den Benutzer durch periodische Rückblicke, Retro-Sitzungen oder Fragen zu vergangenen Tagebucheinträgen führt, übergeben Sie dieses vergangene Datum an as_of. Der Begleiter kann sich dann auf Gewohnheiten beziehen, wie sie an diesem Tag existierten, ohne durch spätere Änderungen irritiert zu werden.

## Ausprobieren

Starten Sie mit einem kostenlosen Testschlüssel unter https://dev-brain.ai-no-te.io/?ref=blog-ai-companion-as-of
