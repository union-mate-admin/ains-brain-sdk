---
title: "Auditer les autorisations de mémoire d'un assistant de prise de rendez-vous en clinique"
description: "Découvrez comment autoriser l'accès à la mémoire d'un assistant de prise de rendez-vous en clinique et lister chaque appel effectué par d'autres utilisateurs via les autorisations d'un utilisateur, du plus récent au plus ancien."
slug: "clinic-booking-assistant-access-audit"
lang: "fr"
date: "2026-12-22"
topic: "clinic-booking-assistant-access"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"fail","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["facts: field name not in the API spec or SDK: delegate_user"]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-22","differences":[]}
published: {}
---

## Déplacer des rendez-vous dans un assistant de clinique

Un patient contacte un assistant de prise de rendez-vous en clinique en février avec un planning régulier : des consultations de contrôle ont lieu les mardis à 9am. Six mois plus tard, en août, le patient reprogramme cette visite récurrente aux jeudis à 2pm.

Lorsqu'un assistant de clinique gère des réservations, des complications surviennent si une autre personne interagit avec le planning du patient. Par exemple, un membre de la famille ou un coordinateur de soins pourrait vérifier les horaires de rendez-vous ou demander un ajustement pour le compte du patient. Si un assistant ne gère pas les permissions proprement, il risque d'exposer des données entre utilisateurs ou de brouiller la chronologie des modifications. Si le rendez-vous régulier du patient a été déplacé et que votre assistant propose toujours l'ancien créneau, ou si la réservation est effectuée pour le mauvais patient, la confiance se brise immédiatement. Pire encore, sans un historique d'audit rigoureux, le patient ne peut pas vérifier qui a examiné son planning, quelles requêtes ont été exécutées ou quand un accès délégué a eu lieu.

## Déléguer l'accès et tracer les appels

AINS Brain fournit une mémoire pour un assistant en stockant des faits datés pour chaque utilisateur final. Il résout également la visibilité entre utilisateurs grâce à des autorisations explicites. Avec les autorisations, un utilisateur final peut accorder à un autre utilisateur final du même compte un accès read ou read_write à l'ensemble de sa mémoire, éventuellement jusqu'à une date définie. Les autorisations couvrent toute la mémoire, pas des sujets isolés, et ne traversent jamais les comptes. Les actions sensibles telles que never_true, delete, export et la gestion des autorisations restent réservées au propriétaire.

Lorsqu'un utilisateur autorisé effectue une opération pour le compte du propriétaire, la requête spécifie le délégué via les options de requête à l'aide de `asUserId`. Cette valeur correspond à l'en-tête sous-jacent. Si l'en-tête est envoyé vide, blanc ou plus d'une fois, l'appel est refusé avec 400. Une fois configuré, chaque appel effectué sous une autorisation est consigné pour le propriétaire. Le propriétaire peut inspecter cette activité sur GET /v1/users/{user_id}/access, ou en appelant `listAccess` dans le SDK. L'appel récupère le registre des appels passés sous les autorisations de l'utilisateur, classés du plus récent au plus ancien. La révocation prend effet immédiatement, interrompant sur-le-champ tout appel délégué supplémentaire.

## Implémenter les autorisations et l'inspection des accès

L'exemple TypeScript suivant montre comment stocker des faits de rendez-vous, émettre une autorisation, interroger le planning pour le compte du patient et récupérer le registre d'audit des accès.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

// Store the initial appointment fact in February
const initial = await brain.retain({
  user_id: "clinic",
  text: "My regular appointment is on Tuesdays at 9am.",
  occurred_at: "2026-02-05T08:30:00Z",
});

// Store the change eight months later in August
const updated = await brain.retain({
  user_id: "clinic",
  text: "My regular appointment moved to Thursdays at 2pm.",
  occurred_at: "2026-08-12T08:30:00Z",
});

// Create a read grant for another user of the same account
const grant = await brain.createGrant("clinic", {
  to_user_id: "delegate_user",
  scope: "read",
});

// Query the current appointment on behalf of the owner
const recallResult = await brain.recall(
  {
    user_id: "clinic",
    query: "When is my regular appointment?",
  },
  {
    asUserId: "delegate_user",
  }
);

// Retrieve every call made under the owner grants
const accessHistory = await brain.listAccess("clinic", {
  limit: 10,
});

const grantId = grant.grant_id;
const facts = recallResult.facts;
const totalUnits = recallResult.units;
```

## Les enregistrements résultants

Juste après la création de l'autorisation, `brain.createGrant` renvoie un objet `GrantInfo` contenant les champs `grant_id`, `created_at`, `expires_at`, `live`, `revoked_at`, `scope` et `to_user_id` assignés. Lorsqu'elle est active, `live` vaut true.

Lorsque le délégué rappelle le rendez-vous à l'aide de `asUserId`, `brain.recall` retourne une réponse `RecallResponse` contenant `facts`, `units` et `user_id`. Dans `facts`, chaque entrée `RecalledFact` inclut `id`, `fact`, `valid_from`, `valid_to`, `effective_from`, `recorded_at`, `said_at`, `source_text`, `status` et `why`. Pour cette requête, le fait renvoyé contient l'id `5ac90f6d-6086-48cc-8142-f5d6ec6759ad` avec la chaîne indiquant que le rendez-vous régulier de l'utilisateur a été déplacé aux jeudis à 2pm. Le fait antérieur portant l'id `9019ebe8-2b9d-4c07-9b17-9fe37776119e` a été remplacé.

Enfin, l'appel à `brain.listAccess` renvoie les enregistrements d'audit sous `AccessRecord`. Il liste chaque appel que d'autres utilisateurs ont effectué sous les autorisations d'un utilisateur, du plus récent au plus ancien. Cela confirme précisément quand le délégué a rappelé les données du rendez-vous.

## Intégration avec un assistant

Pour intégrer proprement les autorisations de mémoire dans le flux de travail d'un assistant de prise de rendez-vous en clinique, suivez ces pratiques architecturales :

1. Émettez des autorisations explicites. Lorsqu'un utilisateur final autorise un assistant ou une autre personne à interagir avec son planning, appelez `brain.createGrant` avec `read` ou `read_write`. Rappelez-vous que les autorisations couvrent l'intégralité de la mémoire, pas des sujets, et restent au sein du même compte.

2. Identifiez toujours les délégués. Lorsqu'une action est entreprise pour le compte du propriétaire, fournissez `asUserId` dans les options de la requête. Une autorisation active avec la portée appropriée doit exister, sinon l'appel échoue. Veillez à ce que votre application n'envoie jamais un identifiant de délégué vide ou blanc, car tout en-tête vide, blanc ou répété pousse le service à refuser la requête avec 400.

3. Assurez la transparence pour le propriétaire. Utilisez `brain.listAccess` pour montrer au patient qui a accédé à ses enregistrements. Comme les appels sont listés du plus récent au plus ancien, les propriétaires peuvent auditer les requêtes et modifications entrantes afin de repérer toute activité inattendue.

4. Mettez fin aux accès une fois les rendez-vous terminés. Lorsqu'un soignant ou un assistant externe a terminé sa tâche, appelez `brain.revokeGrant`. La révocation prend effet sur-le-champ, protégeant la mémoire du patient contre toute lecture ou écriture déléguée ultérieure.

## Essayer

AINS Brain est disponible en version bêta publique dans la région de Tokyo (asia-northeast1). Des clés de test gratuites sont accessibles sans carte bancaire, et les clés actives utilisent du crédit prépayé. Explorez le portail développeur et obtenez votre clé API sur https://dev-brain.ai-no-te.io/?ref=blog-clinic-booking-assistant-access
