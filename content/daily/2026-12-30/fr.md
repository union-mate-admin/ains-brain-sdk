---
title: "Gérer les écritures en attente dans un assistant de réservation de salon"
description: "Découvrez comment gérer les écritures en attente 202 avec AINS Brain et attendre leur statut lors de l'enregistrement de rendez-vous en salon."
slug: "handling-pending-salon-booking-writes"
lang: "fr"
date: "2026-12-30"
topic: "salon-booking-assistant-pending"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

Un client régulier contacte votre salon pour vérifier son planning. En février, le client a indiqué que son rendez-vous régulier pour les cheveux a lieu le mardi à 9am. Six mois plus tard, en août, le client reprend contact car son rendez-vous régulier pour les cheveux a été déplacé au jeudi à 2pm. Lorsque le client demande plus tard quand a lieu son rendez-vous régulier pour les cheveux, un assistant sans gestion adéquate de la mémoire peut ne pas enregistrer le changement ou proposer l'ancien créneau.

Suivre les modifications d'horaires est la tâche centrale d'un [salon booking assistant](https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant). Cependant, les véritables appels réseau subissent des ralentissements transitoires. Une opération d'écriture peut ne pas être finalisée immédiatement, laissant un assistant automatisé dans l'incertitude quant à savoir si l'horaire mis à jour du jeudi a bien été enregistré. Au lieu de deviner, d'échouer silencieusement ou d'envoyer des requêtes en double qui pourraient désorganiser le calendrier des rendez-vous, un assistant a besoin d'une méthode explicite pour gérer les résultats asynchrones.

## Pourquoi les écritures passent en attente

Lors de la sauvegarde d'un fait en mémoire, une écriture peut répondre 202 avec un identifiant de requête si le résultat ne peut pas être confirmé à temps. Si votre code suppose que chaque appel réussi renvoie immédiatement une liste finalisée de faits stockés, une écriture non confirmée laisse votre application incertaine sur ce qui s'est produit.

Réessayer aveuglément sans clé d'idempotence peut provoquer des entrées en double. Si vous envoyez un Idempotency-Key et renvoyez le même lors de votre nouvel essai, une écriture est stockée une fois et facturée une fois. Une clé appartient à la clé API qui l'a envoyée : une autre de vos clés API ne rejoue jamais sa réponse. Une nouvelle clé constitue une nouvelle requête. De plus, lorsqu'une écriture non confirmée renvoie une réponse 202, renvoyer cette écriture pendant qu'elle est en cours d'examen continue de renvoyer 202 tant que durent les 24 heures de la clé, puis 409 under_review avec le status_url de la première requête après celles-ci. Les SDK lèvent UnderReviewError pour ce 409. En outre, une lecture de statut peut répondre 404 pendant quelques minutes après le 202, jusqu'à ce que le résultat soit enregistré.

## L'idée de l'API : attendre le statut de la requête

Pour gérer les écritures qui répondent 202, AINS Brain fournit des méthodes intégrées et des points de terminaison de statut. Le service est en version bêta publique, opérant dans la région de Tokyo (asia-northeast1). Des clés de test gratuites sont disponibles sans carte, tandis que les clés actives utilisent du crédit prépayé.

Lorsqu'un appel à `retain` produit un résultat en attente au lieu d'une finalisation immédiate, la réponse inclut un `request_id`, un `status`, un `status_url` et un `message`. Vous pouvez inspecter le résultat à l'aide de `getRequest` ou attendre que l'opération se résolve à l'aide de `waitForRequest`. Les deux méthodes vérifient la tâche en arrière-plan jusqu'à ce qu'elle atteigne un état stable. La lecture du statut rapporte finalement `stored`, `not_stored` ou `review`.

Vérifier `isPending` protège votre logique, garantissant que votre application lit les champs sur les résultats finalisés uniquement lorsqu'ils sont prêts. Si `isPending` est vrai, votre code sait qu'il ne doit pas accéder directement aux champs d'une opération retain terminée, évitant ainsi des erreurs d'exécution pendant que le résultat reste non confirmé.

## Implémentation des vérifications de requêtes en attente

Ci-dessous se trouve un exemple TypeScript démontrant comment conserver la mise à jour d'un rendez-vous de salon, détecter si l'écriture est en attente et attendre son statut final à l'aide du SDK.

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function recordSalonAppointment() {
  const userId = "user_salon_101";

  // Retain the updated appointment slot
  const retainResult = await brain.retain(
    {
      user_id: userId,
      occurred_at: "2026-08-12T08:30:00Z",
      text: "My regular hair appointment moved to Thursdays at 2pm.",
    },
    {
      idempotencyKey: "salon-booking-move-2026-08-12",
    }
  );

  if (isPending(retainResult)) {
    // The write outcome could not be confirmed in time
    const pendingId = retainResult.request_id;

    // Wait for the request status to resolve
    const finalStatus = await brain.waitForRequest(retainResult);
    const currentStatus = await brain.getRequest(pendingId);
    return finalStatus.status === "stored" ? currentStatus.status : finalStatus.status;
  } else {
    // The write completed immediately
    const factsCount = retainResult.facts.length;
    return factsCount > 0 ? "stored" : "not_stored";
  }
}
```

Lorsque `retain` se termine directement, il renvoie `already_stored`, `facts`, `superseded`, `units` et `user_id`. Lorsqu'il renvoie 202, `retain` produit un objet en attente contenant `message`, `request_id`, `status` et `status_url`, tandis que `waitForRequest` et `getRequest` renvoient `at`, `charged`, `op`, `request_id` et `status`.

## Utilisation des vérifications de mise en attente dans un assistant

Avant de confirmer la mise à jour d'un rendez-vous à un client, inspectez la valeur de retour de `retain`. Si `isPending` est évalué à vrai, ne traitez pas l'écriture comme abandonnée. Transmettez la réponse en attente ou son `request_id` à `waitForRequest` avant de planifier d'autres mises à jour ou d'indiquer au client que son créneau est sécurisé.

Une fois `waitForRequest` terminé, vérifiez si `status` est `stored`. Si le statut est `stored`, le nouveau créneau du jeudi du client a remplacé celui du mardi. Si le statut est `review` ou `not_stored`, votre assistant peut marquer une pause sans créer de double réservation ni donner d'informations contradictoires au client du salon. En vérifiant le statut plutôt qu'en présumant une sauvegarde immédiate, votre assistant de salon maintient les enregistrements de réservation cohérents au fil de chaque conversation.

## Essayez

Gérez proprement les écritures en attente dans vos flux de travail de réservation de salon. Inscrivez-vous et commencez à construire sur https://dev-brain.ai-no-te.io/?ref=blog-salon-booking-assistant-pending
