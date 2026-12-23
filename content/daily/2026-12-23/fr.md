---
title: "Déléguer l'accès du support client avec les grants dans AINS Brain"
description: "Découvrez comment utiliser les grants d'AINS Brain pour permettre à un utilisateur de retrouver l'adresse de livraison d'un autre utilisateur et révoquer l'accès immédiatement."
slug: "support-agent-grants"
lang: "fr"
date: "2026-12-23"
topic: "support-agent-grants"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

## Un dilemme de livraison à travers les comptes

Un agent de support client fait face à un problème familier : un utilisateur final souhaite qu'un partenaire ou un membre de sa famille vérifie les livraisons en son nom. En février, un client informe le support : "Please ship my orders to 12 Elm Street, Leeds." Sept mois plus tard, en septembre, le client modifie son adresse : "I moved. Ship my orders to 4 Harbour Road, Bristol from now on."

Supposons maintenant que le partenaire du client contacte votre agent de support client pour vérifier où les envois en attente sont acheminés. Le client a déménagé, mais votre agent de support expédie toujours à l'ancienne adresse s'il s'appuie sur des copies obsolètes, ou il ne parvient à trouver aucune adresse lors de la vérification directe du compte du partenaire. Sans délégation structurée entre les enregistrements, un agent de support bloque les demandes légitimes ou dépend d'une duplication manuelle des données à travers plusieurs profils de clients.

## Pourquoi les agents gèrent mal le partage

Gérer la délégation multi-utilisateurs au sein de la logique applicative personnalisée introduit souvent des failles de sécurité et des états de données obsolètes. Les développeurs copient parfois les détails de livraison entre les enregistrements utilisateurs ou partagent des identifiants bruts à travers les sessions. Lorsque le client principal modifie son adresse ou décide de révoquer l'autorisation, les données copiées restent inchangées dans le profil du partenaire. Par conséquent, l'agent de support continue d'expédier des colis à l'adresse précédente.

Un autre échec se produit lorsque les agents confondent les contextes utilisateurs. Le client principal n'a jamais eu l'intention de partager le contrôle administratif ou les droits d'exportation, pourtant les autorisations ad hoc accordent souvent une visibilité étendue à travers le système. Si le client révoque l'autorisation, les jetons en cache ou les enregistrements répliqués signifient que l'agent continue de récupérer des détails d'adresse sensibles après la fin de l'autorisation.

De plus, la logique de partage personnalisée omet fréquemment l'audit des accès. Lorsqu'un agent de support lit une adresse pour un utilisateur secondaire, le propriétaire du compte ne dispose d'aucun journal clair indiquant qui a accédé à ses détails, quand la requête a eu lieu, ou si l'autorisation était encore active. Construire des vérifications d'autorisation personnalisées pour chaque action individuelle d'un agent augmente la charge de développement et introduit des points de défaillance où les vérifications d'accès pourraient être complètement ignorées.

## L'approche de l'API de mémoire

AINS Brain fournit une mémoire pour les agents IA, stockant des faits datés pour chaque utilisateur final. Avec la fonctionnalité de partage, un utilisateur final peut accorder à un autre utilisateur final du même compte un accès read ou read_write à l'ensemble de sa mémoire, éventuellement jusqu'à une date.

Les grants ne traversent jamais les comptes. Les opérations sensibles comme never_true, delete, export et la gestion des grants restent strictement réservées au propriétaire. De plus, les grants couvrent l'ensemble de la mémoire, et non des thématiques. L'en-tête AINS-As-User nomme un utilisateur final : envoyé vide, blanc ou plus d'une fois, l'appel est refusé avec 400. La révocation prend effet immédiatement. Lorsqu'un utilisateur autorisé effectue une action au nom du propriétaire, votre code fournit l'identité de l'assistant via les options de requête, et chaque appel effectué sous un grant est enregistré pour le propriétaire.

## Implémentation TypeScript

Le code suivant montre comment un propriétaire stocke des faits d'adresse, accorde un accès en lecture à un utilisateur secondaire, retrouve l'adresse sous ce grant, puis révoque enfin le grant.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({ apiKey: process.env.AINS_BRAIN_API_KEY! });

async function manageSupportSharing() {
  const ownerId = "user-owner-123";
  const assistantUserId = "user-assistant-456";

  // Store the initial address
  const initialRetain = await brain.retain({
    user_id: ownerId,
    text: "Please ship my orders to 12 Elm Street, Leeds.",
    occurred_at: "2026-02-03T10:00:00Z",
  });

  // Store the updated address
  const updatedRetain = await brain.retain({
    user_id: ownerId,
    text: "I moved. Ship my orders to 4 Harbour Road, Bristol from now on.",
    occurred_at: "2026-09-14T10:00:00Z",
  });

  // Owner grants read access to another user
  const grant = await brain.createGrant(ownerId, {
    to_user_id: assistantUserId,
    scope: "read",
  });

  // The assistant recalls the current shipping address under the grant
  const recallResult = await brain.recall(
    {
      user_id: ownerId,
      query: "Where should my orders ship?",
    },
    {
      asUserId: assistantUserId,
    }
  );

  // Revoke the grant immediately
  const revoked = await brain.revokeGrant(ownerId, grant.grant_id);

  return {
    initialRetain,
    updatedRetain,
    grant,
    recallResult,
    revoked,
  };
}
```

## Le résultat

Lors de l'exécution de `createGrant`, l'appel renvoie un objet `Grant` contenant le `grant_id` attribué, le destinataire `to_user_id`, le `scope` accordé défini sur `"read"`, et `live` défini sur `true`. Cela établit l'autorisation sans dupliquer aucune entrée de mémoire sous-jacente.

Lorsque `brain.recall` s'exécute avec `asUserId` pointant vers l'utilisateur autorisé, il accède aux faits actuels du propriétaire et renvoie un `RecallResult` contenant l'adresse mise à jour de Bristol. Le résultat comprend `user_id` défini sur `user-owner-123`, `units` indiquant le coût facturé de la requête, et une liste `facts` présentant le seul fait actif : "The user moved and requested orders be shipped to 4 Harbour Road, Bristol from now on." L'adresse précédente de Leeds est remplacée automatiquement.

L'appel à `brain.revokeGrant` renvoie immédiatement un objet `Grant` où `live` est `false` et `revoked_at` contient l'horodatage de l'annulation. Une fois révoqué, toute tentative ultérieure de rappel avec cet `asUserId` échoue immédiatement, garantissant une coupure nette de l'accès sans permissions résiduelles.

## Utiliser les grants dans un agent de support

Lorsqu'un agent de support client reçoit une demande d'un utilisateur concernant la livraison d'une autre personne, l'agent vérifie si un grant actif existe. En transmettant `asUserId` dans les options de requête, l'agent opère entièrement dans les limites définies par le propriétaire du compte.

Comme les grants couvrent l'ensemble de la mémoire plutôt que des sujets individuels, l'utilisateur autorisé peut retrouver le contexte daté pertinent sans que l'agent n'ait besoin de dupliquer les enregistrements entre les profils. Le propriétaire du compte conserve une surveillance complète : chaque opération effectuée à l'aide de `asUserId` est enregistrée dans le journal d'accès du propriétaire, visible via `brain.listAccess`.

Si un client contacte le support pour révoquer le partage, appeler `revokeGrant` met fin à cet accès instantanément sur l'ensemble de votre plateforme de support client. Cette conception évite les écueils courants du support où un utilisateur révoqué continue de voir des adresses privées ou lorsque des détails de destination obsolètes persistent au sein de comptes secondaires.

## Essayez-le

AINS Brain est disponible en version bêta publique dans la région de Tokyo (asia-northeast1). Des clés de test gratuites sont disponibles sans carte, et les clés actives utilisent du crédit prépayé. Découvrez la documentation pour les développeurs et testez les grants dès aujourd'hui : https://dev-brain.ai-no-te.io/?ref=blog-support-agent-grants
