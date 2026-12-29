---
title: "Corriger la mémoire d'un PNJ de jeu avec l'historique des faits"
description: "Apprenez à marquer des faits obsolètes de personnages de jeu comme une correction de type mise à jour tout en préservant l'historique complet des faits à l'aide de l'API AINS Brain."
slug: "game-npc-memory-update"
lang: "fr"
date: "2026-12-29"
topic: "game-npc-memory-update"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"fail","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["language_claims: language claim: locale"]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

Dans une aventure de jeu de rôle en monde ouvert, un compagnon de jeu devrait reconnaître la façon dont le personnage d'un joueur évolue au fil du temps. Imaginez un aventurier qui commence son voyage en tant que rôdeur en mars. Il explore la frontière, traque des bêtes sauvages et bâtit toute une réputation autour du tir de précision. Sept mois s'écoulent, et en octobre, le joueur change la classe de son personnage pour mage. Lorsque le joueur se rend à la taverne locale pour parler avec un donneur de quête allié, une déconnexion gênante se produit : le compagnon le salue toujours comme un rôdeur, lui proposant des cordes d'arc et des conseils de pistage au lieu de reconnaître ses robes arcaniques.

## Pourquoi les agents se trompent sur la progression des classes

Les agents conversationnels ont souvent des difficultés lorsque l'état change au fil du temps. Lorsqu'un agent reçoit une collection de notes de dialogue réparties sur plusieurs sessions de jeu, il peut traiter les déclarations passées comme des vérités présentes. Le joueur a bien indiqué plus tôt qu'il était un rôdeur, et il a également indiqué plus tard qu'il était devenu mage. Si l'agent ne comprend pas que le fait précédent était vrai à ce moment-là mais ne l'est plus maintenant, il mélangera la chronologie. Sans une gestion explicite de l'état, votre PNJ parle toujours à un rôdeur.

Effacer complètement les faits passés n'est pas non plus la solution. Si vous supprimez purement et simplement l'enregistrement précédent, l'agent perd la trace du parcours personnel du joueur. Un PNJ riche devrait savoir que vous étiez autrefois un rôdeur tout en reconnaissant que vous lancez des sorts aujourd'hui. Pour concevoir une véritable [mémoire de PNJ de jeu](https://dev-brain.ai-no-te.io/docs/use-cases/game-npc-memory), vous avez besoin d'un stockage de mémoire qui comprend l'évolution des faits, en gardant la trace de ce qui était vrai, de ce qui a changé et de la raison.

## Le concept de l'API : corrections de mise à jour et historique des faits

AINS Brain est une API de mémoire pour agents d'intelligence artificielle qui stocke des faits datés sur chaque utilisateur final d'une application. Fonctionnant actuellement en version bêta publique depuis la région de Tokyo (asia-northeast1), elle fournit des points de terminaison dédiés pour gérer proprement les transitions d'état sans corrompre l'enregistrement historique.

Au lieu de traiter chaque modification comme un simple écrasement de texte brut, AINS Brain propose une fonctionnalité de corrections, qui est en préversion. Lorsqu'un fait existant arrive au terme de sa validité, vous pouvez envoyer une correction avec `kind: "update"`. Une correction de type mise à jour indique qu'un fait était vrai et ne l'est plus, en le préservant dans l'historique du fait. Elle ne modifie pas le texte d'un fait ; stockez la nouvelle valeur avec retain. En revanche, le type `never_true` est réservé aux faits qui n'ont jamais été exacts dès le départ, les masquant de chaque vue, y compris les vues passées. L'option `never_true` est destinée à la correction propre de l'utilisateur final, et seul le propriétaire de la mémoire peut l'envoyer.

Pour inspecter ce qui est arrivé à une information au fil du temps, vous pouvez appeler la fonctionnalité d'historique par fait, qui est également en préversion. Ce point de terminaison répertorie chaque modification apportée à un fait, de la plus ancienne à la plus récente : recorded, superseded (avec le fait qui l'a remplacé), update, never_true, closed, avec des notes. Il n'affiche pas l'historique des autres utilisateurs finaux. Nous devons noter qu'une correction sur 40 lors de quatre exécutions de test en direct a été perdue pendant que nous déployions une nouvelle version.

## Mettre à jour l'état du personnage en TypeScript

Le code TypeScript suivant montre comment conserver un fait initial, rappeler l'état actif, appliquer une correction de mise à jour lorsque la classe change, conserver la nouvelle classe et inspecter la piste d'audit complète à l'aide de l'historique.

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

L'appel à `correct` renvoie des champs contenant `at`, `fact`, `fact_id`, `kind`, `note` et `user_id`, confirmant que la mise à jour a été enregistrée, tandis que `history` renvoie `changes`, `fact` et `user_id`, donnant à votre application accès à chaque modification enregistrée pour ce fait.

## Comment utiliser cela dans votre agent PNJ

Lorsque votre PNJ entre dans une conversation, appelez `recall` avec le contexte de dialogue actuel. Étant donné que le fait précédent concernant le rôdeur a été mis à jour plutôt que discrètement conservé comme vérité active, `recall` donne la priorité à l'identité actuelle de mage.

Chaque fois que votre agent souhaite se remémorer d'anciennes aventures, il peut inspecter l'historique du fait. Le PNJ peut reconnaître les accomplissements passés sans les confondre avec les capacités actuelles. Par exemple, le système de dialogue peut vérifier si une mise à jour s'est produite, voir le rôle précédent et incorporer cette progression naturellement dans la conversation. Cela vous permet de concevoir des personnages profondément ancrés dans l'histoire de votre monde sans confondre les étapes passées du joueur avec la réalité actuelle.

Gérer à la fois la vérité actuelle et les événements passés donne de la continuité à votre compagnon de jeu. Un joueur qui passe des heures à explorer une voie spécifique appréciera qu'un PNJ respecte ce parcours au lieu de l'oublier ou de rester bloqué dans le passé.

## Essayez

Des clés de test gratuites sont disponibles sans carte de crédit requise, tandis que les clés actives utilisent du crédit prépayé. Découvrez le service en version bêta publique et commencez à intégrer de la mémoire dans votre jeu en visitant https://dev-brain.ai-no-te.io/?ref=blog-game-npc-memory-update
