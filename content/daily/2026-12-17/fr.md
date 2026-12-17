---
title: "Parcourir les faits d'un utilisateur final avec iterFacts"
description: "Apprenez à paginer à travers les faits actuels d'un utilisateur final dans AINS Brain avec iterFacts, en lisant à un instant précis pour que rien ne soit ignoré ni répété."
slug: "page-through-end-user-facts-with-iterfacts"
lang: "fr"
date: "2026-12-17"
topic: "support-agent-list"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-17","differences":[]}
published: {}
---

Un client contacte votre service d'assistance client. En février, il communique ses instructions de livraison initiales : "Please ship my orders to 12 Elm Street, Leeds." Sept mois plus tard, en septembre, il réécrit avec une mise à jour : "I moved. Ship my orders to 4 Harbour Road, Bristol from now on."

Sans système explicite de suivi des mises à jour des clients, un agent d'assistance rencontre des difficultés. Le client a déménagé. Votre agent d'assistance expédie toujours à l'ancienne adresse.

## The Memory Problem in Customer Support

Lorsque les détails d'un client changent au fil de plusieurs interactions d'assistance, les agents ont besoin d'une vue complète de ce qui est actuellement vrai. Les conversations d'assistance client ne s'arrêtent pas pendant qu'un flux de travail automatisé audite un compte. Les flux de travail d'assistance traitent régulièrement les profils clients par lots, vérifient les préférences des clients ou parcourent les enregistrements actifs pour préparer les expéditions.

Si un agent parcourt les faits de l'utilisateur pendant que de nouveaux enregistrements ou mises à jour arrivent, la pagination standard basée sur un décalage peut glisser sous l'opération de lecture. Un enregistrement inséré ou remplacé entre les pages fait qu'un élément est ignoré ou répété. Dans l'assistance client, manquer un enregistrement signifie livrer un colis à une rue obsolète, tandis que les enregistrements en double gaspillent des cycles de traitement lors des vérifications automatisées.

Un agent exige deux garanties essentielles lorsqu'il examine les enregistrements stockés. Premièrement, il a besoin d'un moyen ordonné de parcourir chaque déclaration connue sans gérer manuellement les jetons de page. Deuxièmement, il doit inspecter l'état du monde figé à un instant précis, en veillant à ce que les écritures en direct ne modifient pas la séquence des faits au milieu du parcours.

## Reading Facts as of One Moment

AINS Brain fonctionne comme un service de mémoire pour les agents, stockant des faits datés pour chaque utilisateur final. Le service est en version bêta publique dans la région de Tokyo (asia-northeast1). Des clés de test gratuites sont disponibles sans carte, tandis que les clés en production utilisent des crédits prépayés. Lorsque du texte est envoyé à la méthode retain, il stocke les faits avec la phrase source et les horodatages. Un fait plus récent concernant le même détail remplace l'ancien, tout en conservant l'ancienne entrée dans l'historique. La fonctionnalité retain est en version préliminaire.

Pour afficher toutes les déclarations stockées en toute sécurité, le SDK fournit `listFacts` et le générateur asynchrone `iterFacts`. La fonctionnalité `as_of`, qui est en version préliminaire, vous permet d'interroger ce qui était vrai à une date passée ou de fixer l'itération à un point précis dans le temps. Lorsque `as_of` est défini, `listFacts` et `iterFacts` renvoient les faits vrais à ce moment précis, tels qu'ils sont connus actuellement. Parcourir avec `iterFacts` tout en transmettant une valeur `as_of` garantit qu'un instantané stable est parcouru du début à la fin.

Les clés de test n'appliquent pas `occurred_at`, donc `as_of` répond selon les dates de la personne de démonstration uniquement lors de l'utilisation de clés de test. Sur les clés en direct, l'horodatage transmis à `occurred_at` régit la validité chronologique du fait.

## TypeScript Implementation

Voici comment stocker les déclarations du client, inspecter une seule page avec `listFacts` et diffuser chaque fait actif à l'aide de `iterFacts`.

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

## Returned Payoff

L'appel de `listFacts` se résout en un objet `FactsPage` contenant `as_of`, `facts`, `next_cursor` et `user_id`. Chaque élément du tableau `facts` est un `Fact` contenant `id`, `fact`, `recorded_at`, `valid_from` et `valid_to`.

Lorsqu'il est itéré avec `iterFacts`, le générateur produit chaque enregistrement `Fact` individuellement au-delà des limites de page. Dans le scénario de déménagement du client, l'itération sur les enregistrements à la date de décembre produit un seul fait actif avec l'id `c4433632-4f23-451d-b212-c98d7b38062b`, indiquant que l'utilisateur a déménagé et a demandé que les commandes soient expédiées à 4 Harbour Road, Bristol à partir de maintenant. L'adresse précédente de Leeds avec l'id `a48f9863-1fea-4eb3-ac72-c96a27f3ac83` a été remplacée, donc son horodatage `valid_to` a pris fin lorsque l'adresse de Bristol est entrée en vigueur. Comme `iterFacts` ne produit que ce qui est valide à la date sélectionnée, l'enregistrement obsolète de Leeds n'apparaît pas dans l'instantané actif.

## How to Use It in an Agent

Lors d'une session d'assistance client, votre agent doit confirmer les détails d'expédition avant de réserver un colis ou d'exécuter la maintenance du compte. Plutôt que d'inspecter des journaux de discussion non structurés ou de risquer des états incohérents lors de tours de conversation simultanés, l'agent invoque `iterFacts` pour le client.

Définir `as_of` garantit que l'agent voit un instantané immuable même si des écritures d'arrière-plan enregistrent de nouvelles notes au milieu de la conversation. L'agent itère à travers le générateur, collectant toutes les contraintes actuelles sans suivre les chaînes de curseur ni gérer manuellement les boucles de pagination.

Si l'agent a besoin d'un contexte historique, comme vérifier où une commande a été expédiée en mai, transmettre cette date passée à `as_of` renvoie plutôt l'adresse de Leeds. L'agent évite d'expédier des marchandises au mauvais endroit, ne saute aucun enregistrement et n'exige aucun code de réconciliation personnalisé.

## Try it

Commencez à indexer les faits pour les interactions d'assistance client sur https://dev-brain.ai-no-te.io/?ref=blog-support-agent-list
