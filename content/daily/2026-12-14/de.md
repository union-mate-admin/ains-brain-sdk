---
title: "Löschen von Sales-Call-Notizen und Benutzer-Memory in AINS Brain"
description: "Erfahren Sie, wie Sie alle Fakten, Historien, Berechtigungen und Zugriffsdatensätze für einen Endbenutzer in AINS Brain löschen und einen Löschbeleg erhalten."
slug: "sales-call-notes-delete-user-memory"
lang: "de"
date: "2026-12-14"
topic: "sales-call-notes-delete"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-14","differences":[]}
published: {}
---

In Vertriebsabläufen ist das Führen präziser Aufzeichnungen über Gespräche hinweg entscheidend. Betrachten Sie ein Szenario, in dem ein Vertriebsmitarbeiter Kontodetails im Laufe der Zeit notiert. Im Februar besagt eine Vertriebsnotiz, dass der Hauptkontakt für ein Konto Dana Lee ist, Head of IT. Einige Monate später, im September, hält eine weitere Vertriebsnotiz fest, dass der Hauptkontakt zu Sam Ortiz, Head of IT, gewechselt hat.

## Das Problem mit veralteten Vertriebsnotizen

Wenn sich ein Vertriebsmitarbeiter auf ein bevorstehendes Gespräch vorbereitet, kann ein Assistent, der vergangenen unstrukturierten Text abfragt, leicht durcheinandergeraten. Der Hauptkontakt des Kontos hat sich geändert. Ihr Assistent bereitet den Mitarbeiter immer noch auf den alten vor. Wenn historische Textfragmente ohne zeitliche Einordnung nebeneinander liegen, kann der Assistent Dana Lee anstelle von Sam Ortiz hervorholen.

Noch kritischer ist der Umgang mit Ereignissen im Datenlebenszyklus. Ein Konto oder ein Endbenutzer könnte die vollständige Entfernung seiner Informationen verlangen, oder ein gesamter Lead-Datensatz muss gelöscht werden, nachdem ein Geschäft abgeschlossen oder ein Konto gekündigt wurde. Wenn Fragmente von Konversationsprotokollen über verschiedene Tabellen oder unstrukturierte Archive hinweg verbleiben, bezieht sich ein Assistent möglicherweise weiterhin auf Details, die nicht mehr existieren sollten. Das Erstellen benutzerdefinierter Löschroutinen über uneinheitliche Systeme hinweg hinterlässt oft verwaiste Historieeinträge, verstreute Zugriffsberechtigungen oder unvollständige Benutzerdatensätze.

## Der Memory-API-Ansatz

AINS Brain löst dies durch das Speichern datierter Fakten für jeden Endbenutzer. Die Daten jedes Kontos sind von denen jedes anderen Kontos getrennt, durchgesetzt durch die API. Das Memory jedes Endbenutzers wird getrennt von dem anderer Endbenutzer gespeichert.

Wenn neue Informationen eintreffen, können ältere Fakten automatisch abgelöst werden, basierend darauf, wann die Ereignisse stattfanden. Wenn es an der Zeit ist, einen Endbenutzer vollständig zu entfernen, bietet AINS Brain eine saubere Methode: `deleteUser`. Dieser einzelne Aufruf löscht jeden Fakt, jede Historie, jede Berechtigung und jeden Zugriffsdatensatz dieses Endbenutzers und gibt einen Beleg zurück. Er ist kostenlos und wird bei leerem Guthaben niemals verweigert.

AINS Brain ist derzeit in der öffentlichen Beta in der Region Tokio (asia-northeast1) verfügbar. Kostenlose Testschlüssel sind ohne Karte verfügbar, während Live-Schlüssel Prepaid-Guthaben nutzen.

## TypeScript-Implementierung

So speichern Sie Gesprächsnotizen, überprüfen den aktuellen Kontakt, löschen alle Datensätze für diesen Endbenutzer und verifizieren das Ergebnis mit dem npm-Paket `ains-brain`.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageSalesNotes() {
  const userId = "sales-lead-42";

  // Store the initial call note from February
  const firstNote = await brain.retain({
    user_id: userId,
    text: "Our main contact is Dana Lee, head of IT.",
    occurred_at: "2026-02-20T15:00:00Z",
  });
  console.log("First note facts:", firstNote.facts);

  // Store the updated call note from September
  const updateNote = await brain.retain({
    user_id: userId,
    text: "Our main contact is now Sam Ortiz, head of IT.",
    occurred_at: "2026-09-01T15:00:00Z",
  });
  console.log("Update note superseded:", updateNote.superseded);

  // Recall who the main contact is currently
  const currentContact = await brain.recall({
    user_id: userId,
    query: "Who is our main contact?",
  });
  console.log("Current contact:", currentContact.facts);

  // Delete everything for this end user
  const receipt = await brain.deleteUser(userId);
  console.log("Deletion confirmed:", receipt.deleted);

  // Confirm that facts are cleared
  const remainingFacts = await brain.listFacts(userId);
  console.log("Remaining facts count:", remainingFacts.facts.length);
}

manageSalesNotes();
```

## Überprüfen der Ergebnisse

Direkt nachdem die zweite Gesprächsnotiz gespeichert wurde, gibt der Aufruf von `brain.recall` mit der Abfrage "Who is our main contact?" eine `RecallResponse` zurück, in der `facts` Sam Ortiz als aktiven Kontakt enthält und den älteren Eintrag für Dana Lee ablöst.

Wenn `brain.deleteUser(userId)` ausgeführt wird, entfernt es jeden gespeicherten Zustand, der an diesen Endbenutzer gebunden ist, und gibt eine `DeleteResponse` zurück, die die Felder `deleted`, `deleted_at`, `note`, `receipt_id` und `user_id` enthält. In dieser Antwort ist `deleted` wahr und `user_id` stimmt mit dem an den Aufruf übergebenen Bezeichner überein.

Nach dieser Löschung gibt der Aufruf von `brain.listFacts(userId)` eine `FactsResponse` zurück, in der das Array `facts` vollständig leer ist. Jeder Fakt, Historiedatensatz, jede Berechtigung und jeder Zugriffseintrag, der zuvor an diesen Endbenutzer gebunden war, wurde entfernt.

## Verwendung in einem Agenten

In einem Vertriebsassistenten hält die Integration dieses Ablaufs die Vorbereitungsmaterialien präzise und respektiert gleichzeitig die Grenzen des Benutzerlebenszyklus:

1. Senden Sie während oder nach einer Vertriebsinteraktion Gesprächsnotizen zusammen mit dem Zeitstempel des Gesprächs an `brain.retain`. Der Dienst isoliert Fakten nach Endbenutzern und verfolgt die zeitliche Reihenfolge.
2. Wenn Sie einen Vertriebsmitarbeiter auf ein bevorstehendes Meeting vorbereiten, verwenden Sie `brain.recall`, um nur die aktiven, gültigen Fakten über den Kontakt abzurufen. Dies verhindert, dass der Assistent den Mitarbeiter auf einen veralteten Kontakt vorbereitet, wenn sich Zuständigkeiten ändern.
3. Wenn ein Konto geschlossen wird oder die Löschung aller gespeicherten Datensätze verlangt, rufen Sie `brain.deleteUser` auf. Behalten Sie die zurückgegebene `receipt_id` in den Prüfprotokollen Ihrer Anwendung als Nachweis dafür, dass die Löschung stattgefunden hat.
4. Da `deleteUser` kostenlos ist und bei leerem Guthaben niemals verweigert wird, können Kontobereinigungen in jeder Phase zuverlässig ausgeführt werden, ohne Ihr Prepaid-Guthaben zu beeinträchtigen.

Durch die Zentralisierung von Memory-Operationen über diese Aufrufe vermeidet Ihr Assistent veraltete Annahmen bei Verkaufsgesprächen und bietet einen vorhersehbaren, sauberen Weg für die vollständige Datenentfernung, wenn der Lebenszyklus eines Kontos endet.

## Ausprobieren

Starten Sie mit einem kostenlosen Testschlüssel zur Verwaltung von Vertriebsnotizen und Benutzer-Memory unter https://dev-brain.ai-no-te.io/?ref=blog-sales-call-notes-delete
