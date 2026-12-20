---
title: "Interroger la mémoire passée d'un PNJ de jeu avec as_of et des clés de test"
description: "Découvrez comment utiliser les clés de test AINS Brain et le paramètre de rappel as_of pour inspecter l'état passé d'un personnage pour un PNJ de jeu."
slug: "game-npc-memory-as-of-test-key"
lang: "fr"
date: "2026-12-20"
topic: "game-npc-memory-test-key"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-20","differences":[]}
published: {"mastodon":{"url":"https://mastodon.social/@union_mate_jp/117815738554899106","at":"2026-12-20"}}
---

## Quand le dialogue des PNJ se désynchronise

Un joueur crée un personnage en mars en tant que rôdeur. Les mois passent, des quêtes se terminent, et huit mois plus tard en octobre, le joueur passe à mage. Lorsque le joueur visite la taverne d'une ville, un tavernier PNJ l'accueille. Le joueur a changé de classe. Votre PNJ parle toujours à un rôdeur.

Sans enregistrement explicite du temps, les agents se rattachent souvent au premier état enregistré ou mélangent des affirmations passées contradictoires. Si le PNJ doit comprendre qui était le personnage lors d'un chapitre antérieur de l'histoire, ou simplement comprendre ce qui a changé, les enregistrements statiques montrent leurs limites. L'agent doit se rappeler les faits tels qu'ils étaient à un moment précis dans le temps, sans confondre les rôles passés avec les rôles actuels.

Lorsque la logique de dialogue repose uniquement sur des blocs de texte brut sans limites temporelles, des erreurs subtiles apparaissent au fil de longs arcs de quêtes. Un PNJ proposant de l'équipement pourrait recommander des arcs au lieu de bâtons parce qu'une ancienne déclaration persiste sans date de fin explicite. Alternativement, si un développeur écrase entièrement le profil, le PNJ oublie complètement que le héros a déjà manié des compétences de tir à l'arc dans la campagne de l'ancienne forêt. Préserver la vérité historique tout en présentant fidèlement la situation actuelle nécessite un système qui traite les faits comme des enregistrements évoluant au fil du temps.

## L'approche de l'API de mémoire

AINS Brain fonctionne comme un service de mémoire stockant des faits datés sur chaque utilisateur final. Il a été lancé en version bêta publique le 2026-12-07 dans la région de Tokyo (asia-northeast1). Les clés live utilisent un crédit prépayé, mais des clés de test gratuites sont disponibles sans carte requise.

Une clé de test ne touche jamais aux données réelles et n'est jamais facturée. Au lieu de cela, elle lit une personne de démonstration préenregistrée et écrit dans sa propre petite zone temporaire. La fonctionnalité `as_of`, actuellement en préversion, vous permet d'interroger ce qui était vrai à une date passée. Alors que les clés live appliquent des heures d'occurrence personnalisées, les clés de test répondent aux requêtes `as_of` en utilisant les dates prédéfinies de la personne de démonstration. Cela vous permet d'inspecter le fonctionnement du rappel historique avant de dépenser des crédits live.

Chaque réponse renvoie un en-tête AINS-Environment indiquant si la réponse provient du stockage live ou sandbox. Cette séparation garantit que l'expérimentation pendant le développement ne peut pas écraser ou corrompre les enregistrements des joueurs réels. Le sandbox de test agit comme un substitut pour le développement précoce, vous permettant de tester des flux de dialogue par rapport à un historique de joueur préconfiguré sans provisionner de bases de données ni saisir d'informations de paiement.

## Vérification de l'historique de classe du personnage

L'exemple TypeScript suivant initialise le SDK à l'aide d'une clé de test et exécute deux requêtes de rappel : une interrogeant les faits actuels, et une utilisant `as_of` pour inspecter l'état du personnage à la date de juin 2026.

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

## Ce que renvoie recall

La méthode `recall` renvoie un objet contenant `facts`, `units` et `user_id`. Chaque élément rappelé à l'intérieur de `facts` comprend le texte stocké ainsi que des identifiants tels que `id` et `fact`.

Dans le premier appel sans `as_of`, la requête renvoie l'état actuel où `units` vaut 1, `user_id` correspond à la valeur d'entrée, et `facts` contient un élément dont le `id` est `8f9f979e-c4da-43cb-b2b3-ff7c2d7f2576` et dont le champ `fact` indique : "The user switched their character's class to mage."

Dans le second appel où `as_of` est défini sur `2026-06-01T00:00:00Z`, le service répond avec ce qui était vrai à ce moment antérieur. Le tableau `facts` renvoyé contient un élément dont le `id` est `b86e0fbf-e1ea-4abc-980a-ae96a976e7f4` et dont le texte de `fact` indique : "The user's character class is ranger."

En comparant ces deux réponses, vous pouvez voir que le fait antérieur a été remplacé lorsque le changement de classe s'est produit. Le service de mémoire préserve les deux états et détermine lequel est pertinent en fonction du moment spécifié dans le temps.

## Utilisation d'une mémoire temporelle dans un agent

Lorsqu'un joueur interagit avec un PNJ, l'agent exécute une requête de rappel pour obtenir le contexte pertinent. Si l'interaction dépend des circonstances présentes, omettre `as_of` renvoie la classe active : mage. Le PNJ accueille le personnage avec un dialogue de mage et propose des sorts.

Lors de l'exécution d'une séquence de flashback, de la résolution d'un dialogue rétrospectif ou de l'évaluation d'une quête terminée en juin, le gestionnaire de dialogue fournit `as_of` avec la date de cette scène. L'appel de rappel renvoie le fait que le personnage était un rôdeur. Le PNJ peut commenter avec précision les exploits passés de tir à l'arc du joueur sans les confondre avec son rôle actuel de lanceur de sorts.

Les développeurs peuvent également utiliser cette distinction pour se prémunir contre une progression hallucinée. Si un PNJ agit comme archiviste ou conteur, il peut interroger plusieurs moments dans le temps pour raconter l'intégralité du parcours du voyageur : comment il a commencé comme rôdeur au printemps et est devenu un lanceur de sorts à l'automne. Parce que la clé de test renvoie ces faits de démonstration en toute sécurité depuis un sandbox, vous pouvez concevoir et vérifier complètement votre logique de dialogue de PNJ avant de connecter des données de joueurs réels.

## Essayez-le

Obtenez une clé de test gratuite sans carte de crédit pour inspecter les faits de démonstration du sandbox : https://dev-brain.ai-no-te.io/?ref=blog-game-npc-memory-test-key
