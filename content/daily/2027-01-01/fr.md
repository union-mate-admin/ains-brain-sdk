---
title: "Auditer l'accès à la mémoire partagée dans un assistant de réservation de salon"
description: "Découvrez comment accorder l'accès à la mémoire entre utilisateurs et inspecter chaque appel effectué sous ces autorisations dans un assistant de réservation de salon à l'aide du SDK AINS Brain."
slug: "audit-shared-memory-salon-booking"
lang: "fr"
date: "2027-01-01"
topic: "salon-booking-assistant-access"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2027-01-01","differences":[]}
published: {}
---

Un client appelle un salon pour organiser des séances de coiffure récurrentes. En February, le client a enregistré son rendez-vous régulier pour les mardis à 9am. Six mois plus tard, en August, le rendez-vous régulier a été déplacé aux jeudis à 2pm. Quand une autre personne appelle pour vérifier le planning ou modifier un rendez-vous pour le compte de ce client, une confusion survient facilement si le logiciel consulte un créneau obsolète ou réserve pour le mauvais client.

## The problem with shared salon schedules

Dans un environnement de salon animé, une personne coordonne souvent les rendez-vous pour un autre membre de la famille ou un collègue. Un assistant personnel peut organiser des séances de coiffure pour son employeur, ou un conjoint peut réserver une coupe de routine pour son partenaire. Quand deux personnes distinctes interagissent avec le système du salon, des modifications peuvent se perdre. Le rendez-vous régulier du client a été déplacé, mais un assistant sans mémoire partagée propose toujours l'ancien créneau.

Pour coordonner correctement, l'assistant agissant pour le compte du client a besoin d'un accès autorisé à la mémoire de ce client. Quand un assistant pose des questions sur les rendez-vous récurrents, le système doit lire les faits stockés du client principal plutôt que de maintenir des notes isolées qui se désynchronisent. Mais les gestionnaires de salon et les clients exigent également de la transparence. Ils doivent savoir qui a accédé au planning, quand ils y ont accédé et quelles actions ont été effectuées sous les permissions déléguées. Sans piste d'audit, ni le salon ni le client ne peuvent vérifier qui a décalé une réservation ou lu des préférences de visite privées.

## Delegated access and audit trails in AINS Brain

AINS Brain répond à ce cas d'usage par le partage entre utilisateurs finaux via des autorisations. Un utilisateur final peut accorder à un autre utilisateur final du même compte un accès read ou read_write à l'ensemble de sa mémoire, éventuellement jusqu'à une date. Chaque appel effectué sous une autorisation est enregistré pour le propriétaire. Vous pouvez explorer ce flux en détail dans le [salon booking assistant guide](https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant).

Le fonctionnement des autorisations comporte des limites claires. Les autorisations ne traversent jamais les comptes. Les fonctionnalités never_true, deleteUser, exportUser et la gestion des autorisations restent réservées au propriétaire. Les autorisations couvrent l'intégralité de la mémoire, pas des rubriques ; le partage partiel par rubrique est une limite connue. De plus, l'en-tête AINS-As-User nomme un seul utilisateur final : envoyé vide, blanc ou plus d'une fois, l'appel est rejeté avec un code 400.

Quand des utilisateurs autorisés effectuent des actions, le service enregistre ces appels pour le propriétaire de la mémoire. Le propriétaire peut lister chaque appel que d'autres utilisateurs ont effectué sous les autorisations d'un utilisateur, du plus récent au plus ancien, grâce à la méthode de listing d'accès. Si une permission doit être retirée, la révocation prend effet immédiatement, arrêtant sur-le-champ tous les appels ultérieurs.

## Implementing grants and access review in TypeScript

L'exemple suivant montre comment configurer un accès délégué entre deux utilisateurs finaux et examiner les opérations enregistrées à l'aide du package ains-brain.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageSalonGrants() {
  const ownerUserId = "client_456";
  const delegateUserId = "assistant_789";

  // Grant read and write access to the assistant
  const grant = await brain.createGrant(ownerUserId, {
    to_user_id: delegateUserId,
    scope: "read_write",
  });

  // Inspect access records for the owner memory
  const accessLog = await brain.listAccess(ownerUserId, {
    limit: 10,
  });

  return { grant, accessLog };
}

manageSalonGrants();
```

L'appel createGrant renvoie un objet Grant contenant created_at, expires_at, grant_id, live, revoked_at, scope et to_user_id. L'appel listAccess renvoie un objet AccessRecord contenant les opérations enregistrées effectuées par d'autres utilisateurs sous les autorisations du propriétaire.

## How to use access logs in your assistant

L'intégration de cela dans votre flux de réservation de salon commence lorsqu'un client délègue l'autorité à un assistant. Le système du salon déclenche `createGrant` avec la portée appropriée, telle que read_write ou read. Une fois active, l'assistant peut demander quand a lieu le rendez-vous régulier de coiffure, et le système récupère le créneau mis à jour du jeudi au lieu du créneau obsolète du mardi.

Chaque fois que l'assistant effectue une action de rappel ou de rétention pour le compte du propriétaire, votre service transmet l'identifiant de l'assistant dans les options de requête par appel à l'aide de asUserId. Le service valide qu'une autorisation active existe du propriétaire vers ce délégué spécifique. Chaque appel exécuté sous cette autorisation est enregistré directement dans le journal du propriétaire.

Appeler `listAccess` fournit au client principal un journal d'audit immédiat. Si un rendez-vous est décalé de manière inattendue, le propriétaire peut afficher chaque appel que d'autres utilisateurs ont passé sous ses autorisations, du plus récent au plus ancien. Si un problème survient ou si la relation prend fin, appeler `revokeGrant` met fin à l'accès délégué sur-le-champ, empêchant toute action supplémentaire sous cette autorisation.

## Try it

AINS Brain est disponible en version bêta publique dans la région de Tokyo (asia-northeast1). Des clés de test gratuites sont disponibles sans carte, et les clés de production utilisent du crédit prépayé. Configurez votre assistant de réservation de salon en visitant https://dev-brain.ai-no-te.io/?ref=blog-salon-booking-assistant-access
