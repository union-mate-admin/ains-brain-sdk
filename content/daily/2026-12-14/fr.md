---
title: "Suppression des notes d'appels commerciaux et de la mémoire utilisateur dans AINS Brain"
description: "Apprenez à supprimer l'ensemble des faits, historiques, autorisations et enregistrements d'accès pour un utilisateur final dans AINS Brain et à obtenir un reçu de suppression."
slug: "sales-call-notes-delete-user-memory"
lang: "fr"
date: "2026-12-14"
topic: "sales-call-notes-delete"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-14","differences":[]}
published: {}
---

Dans les flux de travail commerciaux, maintenir des enregistrements précis au fil des échanges est crucial. Prenons une situation où un commercial note les détails d'un compte dans la durée. En février, une note commerciale indique que le contact principal d'un compte est Dana Lee, responsable informatique. Plusieurs mois plus tard, en septembre, une autre note commerciale consigne que le contact principal est devenu Sam Ortiz, responsable informatique.

## The Problem with Stale Sales Notes

Lorsqu'un commercial prépare un échange à venir, un assistant interrogeant du texte non structuré antérieur peut facilement se tromper. Le contact principal du compte a changé. Votre assistant continue pourtant de préparer le commercial pour l'ancien interlocuteur. Si des extraits de texte historiques coexistent sans compréhension temporelle datée, l'assistant risque de faire remonter Dana Lee à la place de Sam Ortiz.

La gestion des événements du cycle de vie des données est encore plus critique. Un compte ou un utilisateur final peut demander l'effacement complet de ses informations, ou un enregistrement entier de prospect peut devoir être purgé après la signature d'un accord ou la résiliation d'un compte. Si des bribes de journaux de conversation subsistent à travers diverses tables ou archives non structurées, un assistant risque de continuer à mentionner des détails qui ne devraient plus exister. Concevoir des routines de purge personnalisées à travers des systèmes disparates laisse souvent derrière soi des entrées d'historique orphelines, des autorisations d'accès résiduelles ou des profils d'utilisateurs partiels.

## The Memory API Approach

AINS Brain répond à ce défi en conservant des faits datés pour chaque utilisateur final. Les données de chaque compte restent séparées de celles de tout autre compte, une règle garantie par l'API. La mémoire de chaque utilisateur final est conservée séparément de celle des autres utilisateurs finaux.

Lorsque de nouvelles informations se présentent, les faits plus anciens peuvent être remplacés automatiquement selon le moment où les événements ont eu lieu. Lorsqu'il convient de retirer entièrement un utilisateur final, AINS Brain propose une méthode nette : `deleteUser`. Cet appel unique supprime chaque fait, historique, autorisation et enregistrement d'accès de cet utilisateur final, tout en renvoyant un reçu. Il est sans frais et n'est jamais rejeté en cas de solde nul.

AINS Brain est actuellement accessible en version bêta publique dans la région de Tokyo (asia-northeast1). Des clés de test gratuites sont accessibles sans carte bancaire, tandis que les clés de production utilisent du crédit prépayé.

## TypeScript Implementation

Voici la procédure pour enregistrer des notes d'appel, vérifier le contact actuel, supprimer tous les enregistrements de cet utilisateur final et valider le résultat au moyen du paquet npm `ains-brain`.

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

## Inspecting the Results

Juste après la conservation de la deuxième note d'appel, exécuter `brain.recall` avec la requête "Who is our main contact?" renvoie un `RecallResponse` où `facts` indique Sam Ortiz comme contact actif, remplaçant l'entrée antérieure pour Dana Lee.

Lorsque `brain.deleteUser(userId)` est exécuté, il purge tout l'état conservé associé à cet utilisateur final et renvoie un `DeleteResponse` contenant les champs `deleted`, `deleted_at`, `note`, `receipt_id` et `user_id`. Dans cette réponse, `deleted` vaut true et `user_id` correspond à l'identifiant transmis à l'appel.

À la suite de cette suppression, exécuter `brain.listFacts(userId)` renvoie un `FactsResponse` dont le tableau `facts` est entièrement vide. Chaque fait, enregistrement d'historique, autorisation et entrée d'accès auparavant rattaché à cet utilisateur final a été retiré.

## How to Use It in an Agent

Dans un assistant commercial, l'intégration de ce flux maintient l'exactitude des documents de préparation tout en respectant les limites du cycle de vie des utilisateurs :

1. Pendant ou après un échange commercial, transmettez les notes d'appel à `brain.retain` accompagnées de l'horodatage marquant la tenue de la conversation. Le service isole les faits par utilisateur final et suit l'ordre chronologique.
2. Au moment de préparer un commercial pour une réunion à venir, utilisez `brain.recall` pour récupérer uniquement les faits actifs et valides concernant le contact. Cela évite à l'assistant de préparer le représentant pour un contact obsolète lors d'un changement de direction.
3. Si un compte est clôturé ou demande l'effacement de tous ses enregistrements conservés, invoquez `brain.deleteUser`. Conservez le `receipt_id` renvoyé dans les journaux d'audit de votre application comme justificatif de la suppression effectuée.
4. Étant donné que `deleteUser` est sans frais et n'est jamais refusé en cas de solde nul, les opérations d'hygiène des comptes peuvent tourner de façon fiable à tout moment sans entamer votre crédit prépayé.

En centralisant les opérations de mémoire à travers ces appels, votre assistant évite les hypothèses obsolètes lors des rendez-vous commerciaux et offre un chemin prévisible et propre pour un effacement intégral des données dès que le cycle de vie d'un compte se termine.

## Try it

Commencez avec une clé de test gratuite pour gérer les notes d'appels commerciaux et la mémoire utilisateur sur https://dev-brain.ai-no-te.io/?ref=blog-sales-call-notes-delete
