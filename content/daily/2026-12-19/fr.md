---
title: "Notes d'appels commerciaux : stocker et rappeler les faits d'un compte avec des dates"
description: "Stockez des notes commerciales datées avec AINS Brain et rappelez des faits pour des questions simples avec les phrases sources intactes."
slug: "sales-call-notes-store-recall"
lang: "fr"
date: "2026-12-19"
topic: "sales-call-notes-store-recall"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-19","differences":[]}
published: {}
---

## Faits de compte obsolètes

Un représentant commercial prépare un point à venir avec un compte client important. Plus tôt dans l'année, en février, le représentant du compte s'est exprimé lors d'une revue programmée et a indiqué que leur contact principal était Dana Lee, responsable informatique. Plusieurs mois ont passé. Plus tard dans l'année, en septembre, le client a partagé une mise à jour d'équipe lors d'une autre conversation téléphonique : leur contact principal est désormais Sam Ortiz, responsable informatique.

Lorsque le représentant fait appel à un assistant automatisé pour un briefing juste avant une conversation de suivi, l'assistant extrait le détail obsolète des notes précédentes. Le contact principal du compte a changé. Votre assistant prépare toujours le commercial avec l'ancien.

Cette défaillance se produit lorsque les systèmes traitent les notes d'appels et les mises à jour comme des fragments narratifs non datés. Sans horodatages liés directement à des faits discrets, le logiciel ne peut pas déterminer quelle note représente la réalité actuelle et laquelle appartient au passé. Le représentant entre dans la discussion préparé avec le mauvais nom.

## Le concept de l'API

AINS Brain répond à ce défi en fournissant une API de mémoire pour les agents IA qui stocke des faits datés sur chaque utilisateur final. Disponible en bêta publique depuis la région de Tokyo (asia-northeast1), le service expose des méthodes distinctes conçues pour stocker et récupérer des faits au fil du temps. La fonctionnalité `retain` est en préversion, et la fonctionnalité `recall` est également en préversion.

POST /v1/memories stocke du texte pour un utilisateur final sous forme de faits, chacun avec la phrase dont il provient et le moment où il a été formulé. Un fait plus récent concernant la même chose remplace l'ancien, et l'ancien reste dans l'historique. Il ne stocke pas de fichiers, d'images ou d'audio. Il ne décide pas de lui-même qu'un fait stocké n'a jamais été vrai.

POST /v1/recall renvoie les faits qui répondent à une question en termes simples, la correspondance la plus proche en premier, chacun avec sa phrase source, le moment où il a été formulé et une phrase précisant d'où il provient. Il n'écrit pas de réponse pour vous ; il renvoie des faits. Il n'effectue pas de recherche entre les utilisateurs finaux, sauf si l'un d'eux a accordé l'accès.

Comme le système suit la chronologie de chaque observation, une application peut poser des questions simples sur ce qui est vrai aujourd'hui ou inspecter l'état d'un compte à tout moment antérieur grâce au paramètre `as_of`.

## Implémentation TypeScript

Vous pouvez interagir avec l'API à l'aide du package npm officiel `ains-brain`. L'initialisation du client prend une clé API et des paramètres de configuration optionnels. Dans cet exemple, nous stockons la note enregistrée en février, nous stockons la note de remplacement enregistrée en septembre, puis nous effectuons deux requêtes : une pour les faits actuels et une pour les faits historiques à la date de mai.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

// Enregistrer la note initiale de l'appel de février
const firstNote = await brain.retain({
  user_id: "sales",
  text: "Our main contact is Dana Lee, head of IT.",
  occurred_at: "2026-02-20T15:00:00Z",
});

// Enregistrer la note de remplacement de l'appel de septembre
const secondNote = await brain.retain({
  user_id: "sales",
  text: "Our main contact is now Sam Ortiz, head of IT.",
  occurred_at: "2026-09-01T15:00:00Z",
});

// Rappeler le contact actif pour le compte
const currentRecall = await brain.recall({
  user_id: "sales",
  query: "Who is our main contact?",
});

// Rappeler le contact à la date de mai
const pastRecall = await brain.recall({
  user_id: "sales",
  query: "Who is our main contact?",
  as_of: "2026-05-01T00:00:00Z",
});

console.log(secondNote);
console.log(currentRecall.facts[0].fact);
console.log(pastRecall.facts[0].fact);
```

## Résultat obtenu

Lors du stockage de l'affirmation mise à jour, la deuxième note renvoie un `RetainResponse` dans lequel la liste `facts` contient le nouveau fait avec l'identifiant `dbab98df-45ff-4e50-9595-018ceeebdbe7` et le texte de fait "Our main contact is now Sam Ortiz, head of IT." Son tableau `superseded` contient l'enregistrement antérieur avec l'identifiant `840a6d27-4e05-40ee-9cac-c01c6bf96f6d` et le texte de fait "Our main contact is Dana Lee, head of IT."

Lors de l'inspection des résultats du rappel, la requête actuelle renvoie Sam Ortiz comme fait actif. En revanche, exécuter la requête de rappel avec `as_of` fixé à une date en mai renvoie Dana Lee comme fait actif à ce moment précis. Chaque élément renvoyé à l'intérieur de `facts` implémente l'interface `RecalledFact`, fournissant `fact`, `source_text`, `said_at`, `why`, `effective_from`, `recorded_at`, `status`, `valid_from` et `valid_to`.

## Utiliser la mémoire dans un agent

Pour intégrer ce schéma dans le flux de votre agent, appelez `brain.retain()` après chaque transcription d'appel client ou d'interaction. Transmettez le texte de la conversation, l'identifiant du client sous `user_id`, et l'horodatage exact où la conversation a eu lieu sous `occurred_at`.

Chaque fois que l'agent assiste un représentant commercial avant une réunion à venir, ne vous appuyez pas sur une recherche non structurée à travers des journaux de réunion non indexés. Envoyez plutôt une question ciblée via `brain.recall()` avec `query` défini sur ce que le représentant a besoin de savoir, tel que "Who is our main contact?".

L'API renvoie des faits structurés associés directement à leur phrase source et à leurs métadonnées chronologiques. Votre agent peut lire `fact` et `source_text` à partir du tableau `facts` renvoyé pour assembler des notes de préparation précises pour le représentant. Si un représentant a un jour besoin de comprendre comment un compte était structuré au cours d'un trimestre passé, spécifier le paramètre `as_of` produit l'état qui était vrai à ce moment-là.

Cette approche maintient l'exactitude des informations du compte commercial à mesure que les membres de l'équipe changent de rôle, empêchant votre agent de briefer les représentants avec des contacts obsolètes.

## Essayez

Clés de test gratuites disponibles sans carte bancaire ; les clés en production utilisent du crédit prépayé.

Commencez sur https://dev-brain.ai-no-te.io/?ref=blog-sales-call-notes-store-recall
