---
title: "Mémoire pour le support client : retenir et rappeler des faits datés"
description: "Stockez ce que disent les utilisateurs finaux avec des horodatages et rappelez les faits pertinents via le SDK AINS Brain en TypeScript."
slug: "customer-support-store-and-recall-facts"
lang: "fr"
date: "2026-12-11"
topic: "support-agent-store-recall"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-11","differences":[]}
published: {}
---

## A delivery address problem

Un client contacte votre chat de support en février avec une consigne simple : « Please ship my orders to 12 Elm Street, Leeds. » Le système de support enregistre le message. Tout se déroule sans incident pendant plusieurs mois, et les colis arrivent à l'endroit demandé. Plus tard dans l'année, en septembre, le client revient sur le chat de support pour communiquer une mise à jour : « I moved. Ship my orders to 4 Harbour Road, Bristol from now on. » Une commande est passée peu après cette mise à jour.

Pourtant, le système expédie le colis au 12 Elm Street, Leeds.

Le client contacte à nouveau le support, frustré que l'envoi soit parti à l'ancienne adresse alors que des instructions explicites avaient été données. Ce scénario représente une défaillance fréquente dans le service client automatisé.

## Why an agent gets it wrong

Le client a déménagé. Votre agent de support expédie toujours à l'ancienne adresse. Lorsque les transcriptions de conversations s'accumulent pendant des mois ou des années, un système automatisé rencontre des déclarations multiples et contradictoires dans ses enregistrements. Les deux adresses existent dans l'historique des discussions.

Sans savoir quand chaque déclaration a eu lieu ni comment les nouvelles déclarations modifient les précédentes, un agent traite les deux phrases comme des faits actifs. Il peut repérer l'enregistrement antérieur en premier simplement parce qu'il a été consigné plus tôt, ou accorder le même poids aux deux déclarations. Il ne peut pas distinguer par lui-même quelle déclaration reflète la situation actuelle du client. Il ne parvient pas à reconnaître que la déclaration de septembre remplace celle de février.

## The API idea

AINS Brain est une API de mémoire pour agents IA. Le service est en version bêta publique (région Tokyo, asia-northeast1). Il stocke des faits datés pour chaque utilisateur final d'une application.

Deux opérations fondamentales répondent à cette situation : retain et recall. Ces deux fonctionnalités sont en préversion.

L'opération retain (`POST /v1/memories`) stocke le texte pour un utilisateur final sous forme de faits, chacun accompagné de la phrase d'origine et du moment où elle a été prononcée. Un fait plus récent concernant le même sujet remplace le précédent, et l'ancien demeure dans l'historique. Elle ne stocke pas de fichiers, d'images ni d'audio. Elle ne décide pas d'elle-même qu'un fait stocké n'a jamais été vrai.

L'opération recall (`POST /v1/recall`) renvoie les faits qui répondent à une question en langage simple, la correspondance la plus proche en premier, chacun avec sa phrase source, la date où elle a été prononcée, et une phrase indiquant son origine. Elle n'écrit pas de réponse pour vous ; elle renvoie des faits. Elle n'effectue pas de recherche entre utilisateurs finaux à moins qu'un accès n'ait été accordé.

En conservant la date des faits et en les reliant à leurs phrases sources d'origine, l'API maintient une représentation exacte de ce qui est vrai actuellement tout en préservant les faits antérieurs dans l'historique.

## TypeScript code sample

Le package npm `ains-brain` se connecte directement au service. Voici comment initialiser le client, conserver les deux déclarations de l'utilisateur et rappeler les faits indiquant où expédier les commandes :

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

// Store the initial delivery address from February
await brain.retain({
  user_id: "user-123",
  text: "Please ship my orders to 12 Elm Street, Leeds.",
  occurred_at: "2026-02-03T10:00:00Z"
});

// Store the updated delivery address from September
await brain.retain({
  user_id: "user-123",
  text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on.",
  occurred_at: "2026-09-14T10:00:00Z"
});

// Recall the active facts answering where orders should ship
const response = await brain.recall({
  user_id: "user-123",
  query: "Where should my orders ship?"
});

for (const item of response.facts) {
  // Print the recalled fact text and the sentence it originated from
  console.log(item.fact);
  console.log(item.source_text);
}
```

## How to use it in an agent

L'intégration de cette approche dans le flux d'un agent comporte deux étapes : stocker les messages entrants au cours des interactions de chat, et rappeler les faits avant d'exécuter des tâches.

Lorsqu'une interaction a lieu sur le chat de support, transmettez directement le texte de l'utilisateur final à `brain.retain` avec l'horodatage `occurred_at`. Dans notre exemple, le premier appel stocke le fait : « The user wants their orders shipped to 12 Elm Street, Leeds. » Lorsque le client transmet le changement en septembre, vous appelez à nouveau `brain.retain` avec `text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on."` et `occurred_at: "2026-09-14T10:00:00Z"`. La méthode retain enregistre le nouveau fait : « The user moved and requested orders be shipped to 4 Harbour Road, Bristol from now on. » Dans son tableau `superseded` renvoyé, elle répertorie l'ancien fait, confirmant que l'adresse de février a été remplacée.

Lorsqu'une action requiert des informations sur le client, comme l'expédition d'une commande ou la formulation d'une réponse à une demande, appelez `brain.recall` avec une question telle que « Where should my orders ship? ». L'API examine les faits enregistrés pour cet utilisateur. Au lieu de renvoyer des données périmées, `brain.recall` fournit le fait actif pointant vers 4 Harbour Road, Bristol. Chaque élément renvoyé dans `response.facts` fournit des propriétés structurées comprenant `fact`, `source_text`, `said_at`, `effective_from` et `why`. La propriété `why` offre une phrase expliquant la provenance du fait, ce qui permet à l'agent de vérifier la raison pour laquelle une adresse spécifique a été choisie.

Si votre application doit savoir ce qui était valide à un moment précis du passé, `brain.recall` accepte également un horodatage `as_of`. Par exemple, un appel à `brain.recall` avec `as_of: "2026-05-01T00:00:00Z"` met en avant le fait précédent : « The user wants their orders shipped to 12 Elm Street, Leeds. » Cette capacité garantit que les dossiers de support restent entièrement traçables dans le temps, sans risque d'erreur d'expédition lors des opérations courantes.

## Try it

AINS Brain est disponible en version bêta publique (région Tokyo, asia-northeast1). Des clés de test gratuites sont accessibles sans carte bancaire ; les clés en production utilisent du crédit prépayé. Pour en savoir plus et démarrer : https://dev-brain.ai-no-te.io/?ref=blog-support-agent-store-recall
