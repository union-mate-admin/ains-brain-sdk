---
title: "Gestion des erreurs client dans la mémoire des PNJ de jeu"
description: "Interceptez les erreurs typées d'AINS Brain pour maintenir la réactivité de votre agent de jeu lorsque le solde baisse ou que des requêtes entrent en conflit."
slug: "game-npc-memory-errors"
lang: "fr"
date: "2026-12-15"
topic: "game-npc-memory-errors"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"fail","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["code: code block language not checked, so not allowed: \"json\" (use ts)"]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-15","differences":[]}
published: {}
---

## Quand un PNJ perd le fil

Imaginez un jeu de rôle en ligne où les personnages non-joueurs se souviennent des détails concernant chaque aventurier. En mars, un joueur entre dans la colonie principale et s'adresse à un maître de guilde vétéran. Au cours de la conversation, le joueur explique que la classe de son personnage est rôdeur. Le système de dialogue enregistre cette déclaration et, à partir de ce moment, le maître de guilde reconnaît le joueur en tant que rôdeur, lui proposant des contrats de chasse spécialisés et des arcs.

Huit mois plus tard, en octobre, le joueur change de classe et annonce au maître de guilde qu'il est passé à mage. Dans des conditions de fonctionnement normales, l'agent de jeu enregistre immédiatement cette nouvelle évolution. L'agent comprend que le rôle précédent est remplacé par le nouveau choix de classe, de sorte que le PNJ passe de la distribution de matériel de tir à l'arc à des discussions sur la magie.

Considérez maintenant ce qui se produit lorsqu'un imprévu survient pendant cette interaction de changement de classe. Peut-être que le solde du compte prépayé est vide, ou que des requêtes en double arrivent en succession rapide depuis une boucle de nouvelles tentatives automatisée. Si le serveur de jeu ne parvient pas à traiter l'exception résultante, le client plante ou ignore silencieusement la mise à jour. Lorsque le joueur revient plus tard et demande quelle est la classe de son personnage, la mise à jour est absente. Le PNJ continue de traiter le sorcier devant lui comme un rôdeur. Traiter proprement les mises à jour de mémoire signifie anticiper ces défaillances directement dans le code de votre agent de jeu.

## L'approche par l'API de mémoire

AINS Brain est disponible en bêta publique dans la région de Tokyo (`asia-northeast1`). Les clés actives consomment du crédit prépayé ajouté via la console, tandis que des clés de test gratuites sont disponibles sans carte. Lorsque vous concevez des agents de jeu qui interagissent avec les joueurs en temps réel, les écritures et consultations de mémoire s'exécutent directement dans la boucle des actions des joueurs. Si le solde d'un compte devient bas ou si un problème d'infrastructure génère un conflit, la session de jeu elle-même ne doit pas planter.

Le paquet `ains-brain` fournit des classes d'erreurs typées pour différentes conditions d'exécution. Au lieu d'analyser des codes de statut ou d'inspecter des chaînes d'erreurs ambiguës, un agent inspecte directement les exceptions typées :

- `BalanceEmptyError` : Déclenchée lorsque le solde est vide et que le rechargement automatique n'est pas activé. Dans cette situation, l'agent de jeu peut consigner une notification opérationnelle tout en permettant à la boucle de jeu de continuer sans interrompre l'arbre de dialogue.
- `RateLimitError` : Déclenchée lorsque le trafic client dépasse les limites autorisées. L'agent peut intercepter cela, planifier un repli asynchrone ou revenir à un état mis en cache antérieur.
- `ConflictError` ou `IdempotencyConflictError` : Déclenchée lorsqu'une requête d'écriture entre en conflit avec une opération existante ou concurrente. Des nouvelles tentatives sécurisées utilisant une clé d'idempotence garantissent que les écritures rejouées sont enregistrées une seule fois et facturées une seule fois, évitant ainsi les enregistrements dupliqués.

L'interception de ces erreurs permet au serveur de jeu de décider de la suite de l'action de l'agent : basculer vers une réponse neutre, continuer en utilisant les connaissances existantes ou retenter l'écriture en toute sécurité.

## Traitement des erreurs typées en TypeScript

L'implémentation suivante montre comment intercepter les erreurs typées lors de la conservation d'un changement de classe et de la récupération des faits relatifs au personnage.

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

## Le résultat

Lorsque `brain.retain` réussit, il renvoie un objet `RetainResult` contenant `user_id`, `facts`, `superseded`, `units` et `already_stored`. Dans notre scénario de jeu, `facts` contient l'enregistrement nouvellement stocké avec le texte du fait indiquant que l'utilisateur a changé la classe de son personnage pour mage, tandis que `superseded` contient le fait précédent indiquant que la classe du personnage de l'utilisateur est rôdeur.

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

Si le solde prépayé est épuisé et que le rechargement automatique n'est pas activé, l'appel à retain échoue avec `BalanceEmptyError`. Comme l'agent intercepte cette erreur spécifique, le dialogue de jeu continue sans lever d'exception non gérée. Lorsque l'agent procède à l'appel de `brain.recall`, il reçoit un `RecallResult` contenant `facts`, `units` et `user_id`. Chaque entrée à l'intérieur de `facts` inclut des propriétés telles que `id`, `fact`, `status`, `said_at`, `valid_from` et `valid_to`. Le PNJ lit `fact.fact` et `fact.status`, récupérant sans accroc le dernier état valide du personnage.

## Essayez

Découvrez la gestion des erreurs typées de mémoire avec des clés de test gratuites sur https://dev-brain.ai-no-te.io/?ref=blog-game-npc-memory-errors
