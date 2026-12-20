---
title: "Rappeler la progression passée d'un étudiant avec des clés de test dans AINS Brain"
description: "Découvrez comment les clés de test accèdent à un bac à sable avec une personne de démonstration préparée et comment rappeler des faits datés à une date passée avant d'utiliser une clé réelle."
slug: "recalling-student-progress-test-keys-as-of"
lang: "fr"
date: "2026-12-12"
topic: "ai-tutor-test-key"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":0.98,"on":"2026-12-12","differences":["Code comments in the TypeScript sample are in French instead of English in BACK."]}
published: {}
---

## Une leçon sur le changement de sujets

Considérez un tuteur automatisé suivant un étudiant à travers un programme de mathématiques. Au début de l'année, le 2026-02-10T16:00:00Z, l'étudiant note : « Mon sujet actuel de mathématiques est les fractions. » Des mois passent, et le 2026-10-20T16:00:00Z, l'étudiant note : « Mon sujet actuel de mathématiques est maintenant les décimales. » Plus tard, le tuteur doit évaluer un devoir de révision prévu pour le 2026-04-01T00:00:00Z. 

Sans une compréhension claire du temps, une défaillance fréquente survient : l'étudiant est passé aux décimales, mais votre tuteur continue d'attribuer des exercices sur les fractions, ou inversement, le tuteur suppose que l'étudiant a toujours étudié les décimales même pendant le semestre de printemps. Lorsqu'on lui demande « Sur quel sujet de mathématiques suis-je ? » dans le contexte des cours d'avril, répondre avec le sujet actuel brise la continuité du plan de cours.

## Pourquoi un agent se trompe

Une configuration d'agent classique repose sur un stockage statique ou des mises à jour basiques qui écrasent les enregistrements antérieurs. Lorsqu'un agent enregistre un nouvel état, les détails précédents s'effacent. Interrogé sur une période antérieure, l'agent manque de conscience temporelle et renvoie ce qui se trouve au sommet du stockage.

Même lorsque les entrées historiques sont conservées sous forme de transcription brute, la recherche sur les transcriptions récupère souvent les déclarations les plus récentes plutôt que l'état valide au moment sélectionné. L'agent ne peut pas isoler ce qui était vrai le 2026-04-01T00:00:00Z de ce qui est devenu vrai le 2026-10-20T16:00:00Z.

## L'idée de l'API

AINS Brain est une API de mémoire pour agents IA : elle stocke des faits datés sur chaque utilisateur final d'une application. Le service est accessible en version bêta publique (région de Tokyo, asia-northeast1).

Pour permettre des tests avant d'engager des fonds, des clés de test gratuites sont disponibles sans carte. Les clés réelles utilisent des crédits prépayés. Les clés de test ne touchent jamais aux données réelles et ne sont jamais facturées : elles lisent une personne de démonstration préparée et écrivent dans leur propre petite zone temporaire. Chaque réponse indique live ou sandbox dans l'en-tête AINS-Environment. Le bac à sable est un substitut : petit, par clé, et non au niveau de la mémoire réelle.

Le service propose la fonctionnalité `as_of`, actuellement en aperçu. Définir `as_of` sur `recall` répond avec les faits qui étaient vrais à ce moment-là, tels qu'ils sont connus à présent. Avec les clés de test, `occurred_at` n'est pas appliqué, donc `as_of` répond uniquement selon les dates de la personne de démonstration. Cela permet aux développeurs de vérifier comment leur agent gère les requêtes temporelles avant de pointer vers de véritables utilisateurs.

## Exemple de code TypeScript

Le paquet `ains-brain` sur npm fournit le client. Le code suivant montre l'utilisation de `recall` avec `as_of` :

```ts
import { AinsBrain } from "ains-brain";

// Initialiser le client
const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function run() {
  // Rappeler les faits vrais a une date passee
  const recallResponse = await brain.recall({
    user_id: "tutor",
    query: "Which maths topic am I on?",
    as_of: "2026-04-01T00:00:00Z",
  });

  for (const recalledFact of recallResponse.facts) {
    // Afficher chaque fait rappele
    console.log(recalledFact.fact);
  }
}

run();
```

## Comment l'utiliser dans un agent

L'intégration de cela dans le flux de travail d'un agent nécessite quatre étapes directes :

1. Recevoir une question d'utilisateur ou une tâche de révision qui concerne une date précise, telle que l'évaluation de la progression au 2026-04-01T00:00:00Z.
2. Appeler `brain.recall` en passant `user_id`, `query`, et la date cible dans `as_of`.
3. Lire le tableau `facts` renvoyé depuis `RecallResponse`. Chaque entrée `RecalledFact` contient des champs tels que `fact`, `valid_from`, et `valid_to` représentant ce qui était vrai au moment demandé.
4. Fournir les faits récupérés à la logique de l'agent afin de sélectionner les supports d'apprentissage adéquats.

Pendant le développement, l'utilisation d'une clé de test dirige les appels vers la personne de démonstration sans engendrer de coûts ni modifier les historiques réels des étudiants. Une fois le comportement de rappel vérifié, remplacer la clé de test par une clé réelle applique exactement la même logique aux véritables comptes étudiants.

## Essayez

Des clés de test gratuites sont disponibles sans carte. Commencez à tester les requêtes de mémoire dans le bac à sable sur https://dev-brain.ai-no-te.io/?ref=blog-ai-tutor-test-key
