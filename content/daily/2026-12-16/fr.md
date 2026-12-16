---
title: "Gérer les écritures en attente 202 dans un assistant de réservation de clinique"
description: "Gérez les résultats d'écriture en attente 202 et vérifiez l'état de la requête avant de réessayer dans un assistant de réservation de clinique utilisant AINS Brain."
slug: "clinic-booking-assistant-pending-writes"
lang: "fr"
date: "2026-12-16"
topic: "clinic-booking-assistant-pending"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-16","differences":[]}
published: {}
---

## Déplacer un rendez-vous

Un patient contacte l'assistant de votre clinique en février. Au cours de la discussion, le patient déclare : « My regular appointment is on Tuesdays at 9am. » Votre assistant accepte le message et l'enregistre dans le stockage utilisateur. Six mois plus tard, en août, le patient reprend contact avec une mise à jour : « My regular appointment moved to Thursdays at 2pm. »

Sans un système de mémoire qui suit les changements au fil du temps, une défaillance fréquente survient dans un assistant de clinique ou de réservation : le rendez-vous régulier du patient a été déplacé, mais votre assistant propose toujours l'ancien créneau. Le système de réservation consulte les notes passées, constate une heure de rendez-vous datant de plus tôt dans l'année, et fournit des ouvertures de calendrier contradictoires ou tente de réserver des visites le mardi. Pour éviter cela, votre assistant doit enregistrer des faits chronologiques afin que les questions ultérieures aboutissent au jour correct.

## Pourquoi une écriture peut répondre 202

Lorsque votre application envoie un rendez-vous mis à jour au stockage, le réseau ou le traitement interne peut prendre plus de temps que le budget de délai d'expiration du client. Au lieu de laisser la connexion suspendue indéfiniment ou d'échouer sans explication, l'API répond 202 avec un request id lorsque le résultat d'une écriture ne peut pas être confirmé à temps.

Lorsque cela se produit, les développeurs commettent souvent l'erreur de lancer immédiatement une écriture identique sans suivre la tentative initiale. L'envoi d'une nouvelle tentative à l'aveugle peut créer des conditions de concurrence ou des opérations dupliquées inutiles. Avec AINS Brain, lorsqu'une opération d'écriture renvoie 202, GET /v1/requests/{request_id} indique ensuite stored, not_stored ou review.

Une lecture d'état peut répondre 404 pendant quelques minutes après le 202, jusqu'à ce que le résultat soit enregistré. En raison de ce comportement, sonder avec `waitForRequest` ou inspecter avec `getRequest` permet à votre code d'attendre que la requête se stabilise proprement. De plus, l'envoi d'une Idempotency-Key garantit que même si vous envoyez la même clé lors d'une nouvelle tentative, une écriture est stockée une fois et facturée une fois. Une Idempotency-Key appartient à la clé API qui l'a envoyée : une autre de vos clés API ne rejoue jamais sa réponse.

Si un retain se retrouve under review, un renvoi under review récupère son 202 tant que durent les 24 heures de la clé, et 409 under_review avec la status_url de la première requête après celles-ci ; les SDK lèvent UnderReviewError pour ce 409.

## Attendre l'état de la requête

AINS Brain est disponible en version bêta publique dans la région de Tokyo (asia-northeast1). Des clés de test gratuites sont disponibles sans carte, tandis que les clés en direct utilisent du crédit prépayé.

Le code TypeScript suivant montre l'envoi d'une nouvelle mise à jour de rendez-vous, la détection si l'écriture répond 202, l'attente de son état et la récupération de la dernière heure de rendez-vous.

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

// Retain the updated appointment time
const retainResponse = await brain.retain({
  occurred_at: "2026-08-12T08:30:00Z",
  text: "My regular appointment moved to Thursdays at 2pm.",
  user_id: "clinic",
});

if (isPending(retainResponse)) {
  // Wait for the request status when the write answers 202
  const requestStatus = await brain.waitForRequest(retainResponse);
  console.log(requestStatus.status);
  console.log(requestStatus.charged);
} else {
  console.log(retainResponse.facts);
}

// Query the current regular appointment
const recallResponse = await brain.recall({
  query: "When is my regular appointment?",
  user_id: "clinic",
});

console.log(recallResponse.facts);
```

Lorsque `retain` rencontre un résultat non confirmé, il se résout avec un objet de réponse en attente contenant les champs message, request_id, status et status_url. Transmettre cet objet à `brain.waitForRequest` sonde l'état de la requête jusqu'à ce qu'il se stabilise, se résolvant en une réponse d'état de requête avec les champs at, charged, op, request_id et status. Lorsque l'écriture se termine avec succès, le champ status renvoie stored.

Après que l'écriture se soit stabilisée, appeler `brain.recall` avec la requête "When is my regular appointment?" renvoie une réponse de rappel avec facts, units et user_id. Le tableau facts contient un fait rappelé avec fact "The user's regular appointment moved to Thursdays at 2pm.", tandis que le fait de rendez-vous précédent de février est remplacé.

## Comment l'utiliser dans un assistant

Dans un flux de réservation de clinique, les conversations alternent entre la collecte des demandes des patients et la confirmation des actions auprès des bases de données de la clinique. Chaque fois qu'un patient mentionne une modification de dates récurrentes, transmettez directement cette déclaration à `brain.retain` avec l'horodatage et l'identifiant utilisateur correspondants.

Vérifiez toujours si l'écriture a renvoyé un résultat immédiat ou un état en attente à l'aide de `isPending`. Si `isPending` renvoie true, votre application peut invoquer `brain.waitForRequest` ou inspecter l'état plus tard via `brain.getRequest`. Cette étape garantit que l'état de la base de données s'est stabilisé avant que votre assistant ne génère un message de confirmation au patient.

Si votre assistant doit reconstruire des états passés — comme vérifier quel créneau de rendez-vous était actif en avril — vous pouvez transmettre `as_of` défini sur une date antérieure comme avril à `brain.recall`. Dans ce cas, la mémoire reflète le mardi plutôt que le jeudi, correspondant à la réalité historique du calendrier à ce moment-là. Lorsqu'elle est interrogée sur la disponibilité actuelle, la mémoire reflète le jeudi.

En attendant que les écritures en attente se stabilisent et en gérant les nouvelles tentatives via des clés d'idempotence sûres, votre assistant élimine les dérives de planification et maintient les réservations régulières exactes.

## Essayez-le

Commencez à tester les vérifications d'état des écritures en attente et la mémoire de clinique datée sur https://dev-brain.ai-no-te.io/?ref=blog-clinic-booking-assistant-pending
