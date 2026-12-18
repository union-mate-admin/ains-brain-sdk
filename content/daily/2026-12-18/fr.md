---
title: "Rappeler des faits avec as_of dans une application de compagnon IA"
description: "Découvrez comment utiliser le recall d'AINS Brain avec as_of pour vérifier ce qu'un compagnon IA savait à une date passée par rapport à ce qui est vrai maintenant."
slug: "ai-companion-recall-as-of"
lang: "fr"
date: "2026-12-18"
topic: "ai-companion-as-of"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-18","differences":[]}
published: {}
---

## Un changement dans les habitudes quotidiennes

Considérez un compagnon IA ou une application de journal intime conçue pour prendre des nouvelles d'un utilisateur final. En janvier, l'utilisateur écrit une entrée mentionnant sa routine : "I write in my journal every morning before work." Le compagnon note cette habitude. Lors de la planification des prises de contact, il sait que les matinées constituent le créneau du journal.

Huit mois plus tard, en septembre, la vie change. L'utilisateur consigne une nouvelle entrée : "I now write in my journal in the evening, before bed."

Si l'application pose des questions sur les habitudes actuelles, elle a besoin de la routine actuelle. L'utilisateur a déplacé la tenue du journal vers le soir. Votre application continue de le solliciter chaque matin si elle ne suit pas le moment où le changement a pris effet. Mais que se passe-t-il si l'utilisateur pose une question rétrospective sur une ancienne réflexion écrite en mai ? Le système doit savoir ce qui était vrai alors, aux côtés de ce qui est vrai maintenant.

## Pourquoi un agent se trompe

Une configuration d'agent classique peine avec les changements au fil du temps. Lorsqu'une nouvelle habitude apparaît, les systèmes naïfs gardent les deux entrées actives en même temps ou écrasent totalement l'ancienne.

Si les deux enregistrements restent actifs côte à côte sans dates, l'agent s'embrouille. Il voit la tenue du journal le matin et la tenue du journal le soir simultanément, sollicitant l'utilisateur tôt dans la journée même après la modification de l'habitude. Alternativement, si le passé est écrasé, le système perd la capacité de reconstruire la façon dont l'utilisateur vivait plus tôt dans l'année. Lors de l'examen des réflexions de mai, il ne peut pas déterminer quand la tenue du journal avait lieu.

## Stocker et interroger par date

AINS Brain est une API de mémoire pour agents IA qui stocke des faits datés sur chaque utilisateur final. Le service est en bêta publique dans la région de Tokyo (asia-northeast1). Il offre du crédit prépayé pour les clés en direct et des clés de test gratuites sans carte requise.

Deux fonctionnalités fondamentales résolvent ce décalage :
- retain accepte un horodatage occurred_at avec les mots simples.
- recall accepte un horodatage as_of pour inspecter la mémoire telle qu'étaient les choses à une date passée.

recall et as_of sont tous deux en preview. Lorsque vous émettez une requête de recall, POST /v1/recall renvoie les faits qui répondent à une question en mots simples, correspondance la plus proche en premier, chacun avec sa phrase source, quand il a été énoncé, et une phrase sur son origine. L'appel n'écrit pas de réponse pour vous ; il renvoie des faits. Il ne cherche pas parmi les utilisateurs finaux à moins qu'un utilisateur n'ait accordé l'accès. Pas encore testé de bout en bout par rapport au service de mémoire en direct : ce comportement est testé contre un substitut.

Lorsque vous définissez as_of, recall répond avec les faits vrais à ce moment-là, tels que connus maintenant : l'ancienne adresse avant un déménagement, la nouvelle après. Un fait constaté comme n'ayant jamais été vrai n'apparaît jamais. Notez qu'avec des clés de test, occurred_at n'est pas appliqué, ainsi as_of répond uniquement d'après les dates de la personne de démonstration.

## Implémentation TypeScript

Installez le paquet ains-brain depuis npm. Le code suivant conserve les deux entrées, pose la question sans filtre de date pour voir ce qui est vrai maintenant, puis la pose avec as_of configuré sur mai.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function run() {
  const user_id = "tutor";

  // Enregistrer la routine matinale en janvier
  const first = await brain.retain({
    user_id,
    text: "I write in my journal every morning before work.",
    occurred_at: "2026-01-12T07:30:00Z",
  });

  // Enregistrer le passage au soir en septembre
  const second = await brain.retain({
    user_id,
    text: "I now write in my journal in the evening, before bed.",
    occurred_at: "2026-09-08T21:00:00Z",
  });

  // Rappeler ce qui est vrai maintenant
  const now = await brain.recall({
    user_id,
    query: "When do I write in my journal?",
  });

  // Rappeler ce qui était vrai en mai
  const earlier = await brain.recall({
    user_id,
    query: "When do I write in my journal?",
    as_of: "2026-05-01T00:00:00Z",
  });

  return { first, second, now, earlier };
}

run();
```

## Résultat

L'appel sans as_of renvoie un RecallResult contenant des faits où source_text correspond à "I now write in my journal in the evening, before bed." avec said_at fixé à septembre. En revanche, l'appel avec as_of fixé à mai renvoie des faits où source_text correspond à "I write in my journal every morning before work." avec said_at fixé à janvier. Chaque élément à l'intérieur de facts contient id, fact, source_text, said_at, recorded_at, valid_from, valid_to, effective_from, status, et why, aux côtés de units et user_id sur le RecallResult.

## Comment l'utiliser dans un agent

Lorsque votre compagnon gère les sollicitations quotidiennes, exécutez recall sans horodatage as_of. Cela garantit que votre application inspecte uniquement les habitudes actuellement valides.

Lorsque votre compagnon guide l'utilisateur à travers des bilans périodiques, des sessions de rétrospective ou des questions concernant des entrées de journal passées, fournissez cette date passée à as_of. Le compagnon peut alors faire référence aux habitudes telles qu'elles existaient ce jour-là sans être perturbé par les changements ultérieurs.

## Essayez

Commencez avec une clé de test gratuite sur https://dev-brain.ai-no-te.io/?ref=blog-ai-companion-as-of
