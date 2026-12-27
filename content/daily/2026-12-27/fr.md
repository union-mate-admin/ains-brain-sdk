---
title: "Paginer les notes d'appels commerciaux de manière cohérente avec iterFacts"
description: "Découvrez comment parcourir les faits commerciaux actuels d'un utilisateur final avec iterFacts et listFacts dans AINS Brain sans sauter ni répéter d'enregistrements."
slug: "sales-call-notes-list"
lang: "fr"
date: "2026-12-27"
topic: "sales-call-notes-list"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {"mastodon":{"url":"https://mastodon.social/@union_mate_jp/117855408423223404","at":"2026-12-27"}}
---

## Notes de contact obsolètes

Un représentant commercial ouvre la fiche d'un compte pour préparer un échange à venir. En février, la note enregistrée indique que le contact principal est Dana Lee, responsable informatique. Plusieurs mois plus tard, en septembre, un autre appel commercial a lieu. La note enregistrée lors de cette réunion indique que le contact principal est désormais Sam Ortiz, responsable informatique.

Lorsque le logiciel rassemble des enregistrements sur plusieurs requêtes sans point temporel exact, les données se décalent en cours de lecture. Le contact principal du compte a changé. Votre assistant prépare toujours le représentant pour l'ancien contact, ou lit des entrées en double lorsque de nouvelles notes arrivent pendant l'itération à travers les pages. Si un compte contient de nombreuses notes recueillies au cours de plusieurs réunions clients, un outil qui itère simplement sur des pages standard risque de manquer de nouveaux faits qui décalent les indices pendant le parcours, ou de lire des éléments périmés remplacés quelques instants plus tôt. Pour briefer fidèlement un représentant commercial, votre application doit parcourir les faits connus tels qu'ils existaient à un instant précis.

## Lectures ancrées à un instant précis

AINS Brain fonctionne en bêta publique, fournissant un stockage de mémoire pour les faits de l'utilisateur final dans la région de Tokyo (asia-northeast1). Le stockage de texte via retain est en préversion. Lorsque du texte arrive via `retain`, le service stocke des faits individuels, chacun rattaché à la phrase dont il provient et au moment où elle a été prononcée. Un fait plus récent concernant la même chose remplace l'ancien, et l'ancien reste dans l'historique. Retain ne stocke pas de fichiers, d'images ou d'audio, et ne décide pas de lui-même qu'un fait stocké n'a jamais été vrai.

La lecture de ce qui était vrai à une date passée est également en préversion. Fournir un paramètre `as_of` aux listes de faits répond avec les faits vrais à ce moment-là, tels qu'ils sont connus aujourd'hui : l'ancienne adresse avant un déménagement, la nouvelle après. Un fait jugé n'ayant jamais été vrai n'apparaît jamais. Sur les clés de test, `occurred_at` n'est pas appliqué, donc `as_of` répond uniquement selon les dates de la personne de démonstration.

Lors de la lecture de tous les faits d'un compte, l'utilisation de `iterFacts` gère la pagination derrière un générateur asynchrone tout en ancrant la requête à une vue cohérente. Comme la lecture fait référence à cet instant unique, les enregistrements ajoutés pendant l'itération ne décaleront pas la liste des résultats. Cela empêche les faits d'être sautés ou dupliqués entre les limites des pages. Lorsque vous avez besoin d'un accès direct aux métadonnées du curseur ou à des lots fixes, `listFacts` renvoie des pages individuelles avec des jetons de curseur.

## Paginer à travers les faits avec le SDK TypeScript

Le code suivant stocke les mises à jour des appels commerciaux, parcourt les faits à l'aide de `iterFacts` à une date précise et utilise `listFacts` pour inspecter directement le curseur.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function syncSalesNotes() {
  const userId = "account-usr-401";

  // Enregistrer la note initiale de février
  const initialRetain = await brain.retain({
    user_id: userId,
    text: "Our main contact is Dana Lee, head of IT.",
    occurred_at: "2026-02-20T15:00:00Z",
  });

  // Enregistrer la mise à jour de septembre
  const updatedRetain = await brain.retain({
    user_id: userId,
    text: "Our main contact is now Sam Ortiz, head of IT.",
    occurred_at: "2026-09-01T15:00:00Z",
  });

  // Diffuser les faits tels qu'ils étaient en mai à l'aide d'iterFacts
  const historicalFacts: string[] = [];
  for await (const fact of brain.iterFacts(userId, {
    as_of: "2026-05-01T00:00:00Z",
    limit: 10,
  })) {
    historicalFacts.push(fact.fact);
  }

  // Récupérer directement la page actuelle avec listFacts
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

## Les données renvoyées

L'appel à `listFacts` renvoie un `FactsResponse` contenant `as_of`, `facts`, `next_cursor` et `user_id`. Chaque élément à l'intérieur de `facts` contient `fact`, `id`, `recorded_at`, `valid_from` et `valid_to`.

Dans notre exécution, `listFacts` a renvoyé `next_cursor` avec la valeur null, `user_id` égal à "account-usr-401", et un tableau contenant une seule entrée de fait actuel avec `id` égal à "dbab98df-45ff-4e50-9595-018ceeebdbe7", `fact` égal à "Our main contact is now Sam Ortiz, head of IT.", et `recorded_at` égal à "2026-12-10T06:21:11Z". Lors de l'itération à travers les faits avec `as_of` défini sur "2026-05-01T00:00:00Z", `iterFacts` produit l'enregistrement historique avec `id` égal à "840a6d27-4e05-40ee-9cac-c01c6bf96f6d" et `fact` égal à "Our main contact is Dana Lee, head of IT."

## Dans un flux d'agent

Avant de lancer un appel de prospection ou un briefing client, l'application interroge les faits à l'aide d'`iterFacts` pour charger tout le contexte connu sur le compte. Paginer de manière séquentielle garantit que le flux reçoit chaque détail sans être affecté par des mises à jour simultanées. Si de nouvelles notes sont stockées au milieu de la lecture, le générateur asynchrone conserve sa position d'instantané sans répéter de faits à travers les pages.

Si le flux doit vérifier des accords ou des contacts de trimestres antérieurs, fournir un argument `as_of` fournit l'état exact à ce moment-là au lieu d'un mélange involontaire de notes passées et actuelles. Votre assistant commercial peut reconstituer la structure exacte du compte telle qu'elle existait lors de réunions passées, puis la comparer à la liste actuelle des faits pour mettre en évidence les changements pour le représentant.

## Essayez-le

Des clés de test gratuites sont disponibles sans carte ; les clés en production utilisent des crédits prépayés. Configurez votre client et exécutez `iterFacts` sur les enregistrements de votre compte :

https://dev-brain.ai-no-te.io/?ref=blog-sales-call-notes-list
