---
title: "Audit de l'accès à la mémoire partagée dans les applications compagnons d'IA"
description: "Apprenez à accorder l'accès entre utilisateurs finaux et à auditer chaque appel effectué sous ces autorisations dans AINS Brain."
slug: "auditing-shared-memory-access-companion-apps"
lang: "fr"
date: "2026-12-13"
topic: "ai-companion-access"
source: "en"
index: false
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":true,"required":true,"pass":true,"score":1,"on":"2026-12-13","differences":[]}
published: {"mastodon":{"url":"https://mastodon.social/@union_mate_jp/117776116199581461","at":"2026-12-13"}}
---

## Sharing Memory in an AI Companion App

Considérez un utilisateur final suivant ses routines quotidiennes dans une application de compagnon ou de journal intime par IA. Le 2026-01-12T07:30:00Z, l'utilisateur consigne un calendrier simple :

> "I write in my journal every morning before work."

Plusieurs mois passent. Le 2026-09-08T21:00:00Z, son mode de vie change, et il met à jour son enregistrement :

> "I now write in my journal in the evening, before bed."

Dans de nombreuses expériences de compagnon ou de réflexion, les personnes collaborent. Un utilisateur peut se connecter avec un partenaire, un coach ou un binôme de responsabilisation pour partager des habitudes quotidiennes, des routines ou des bilans d'humeur. Lorsque les utilisateurs partagent des objectifs, un partenaire de responsabilisation peut avoir besoin d'accéder à ces réflexions. Un utilisateur accorde à un autre utilisateur l'accès pour lire ses enregistrements stockés. Cependant, le partage de réflexions personnelles suscite un besoin fondamental de confiance et de transparence : le propriétaire doit voir exactement qui a accédé à sa mémoire, quelles actions ont eu lieu et quand cela s'est produit.

## Why Agents Get Sharing Wrong

De nombreux systèmes transmettent des transcriptions brutes ou des lignes de base de données partagées entre plusieurs utilisateurs sans vérification des limites ni pistes d'audit. Lorsqu'un agent accède à des faits pour le compte d'un partenaire, il mélange souvent des enregistrements distincts. Une fois partagé, le propriétaire d'origine n'a aucune trace des appels effectués sous cette permission, qu'une action se soit produite hier ou il y a plusieurs mois, ou que le compagnon ait récupéré des mémoires déjà expirées.

Une défaillance courante dans les outils compagnons est la confusion temporelle : l'utilisateur a déplacé son écriture de journal au soir. Votre application continue de le solliciter chaque matin. Si un agent consulte un point antérieur dans le temps sans tenir compte des changements, ou si un partenaire de responsabilisation interroge le calendrier sans filtres temporels appropriés, l'agent renvoie des habitudes obsolètes.

Sans journal d'audit explicite, l'utilisateur ne peut pas vérifier si son partenaire a consulté son habitude de journalisation du soir, ou si une entrée matinale plus ancienne a été récupérée à la place. De plus, les permissions peuvent persister indéfiniment s'il n'existe aucun mécanisme direct pour examiner les portées accordées et voir l'activité en direct. Lorsque la délégation est gérée de manière implicite, les utilisateurs perdent le contrôle sur les personnes qui lisent leurs journaux privés.

## The API Idea: Grants and Access Logs

AINS Brain fonctionne en version bêta publique dans la région de Tokyo (asia-northeast1). Il fournit de la mémoire pour les applications en stockant des faits datés pour chaque utilisateur final. Pour prendre en charge la collaboration tout en protégeant la vie privée, AINS Brain intègre le partage entre utilisateurs finaux par accord (grant).

Un utilisateur final peut accorder à un autre utilisateur final du même compte un accès read ou read_write à l'ensemble de sa mémoire, éventuellement jusqu'à une date donnée. Les accords couvrent l'intégralité de la mémoire, et non des thématiques, et les accords ne traversent jamais les comptes. La révocation prend effet immédiatement. Les actions administratives sensibles telles que never_true, delete, export et la gestion des accords restent réservées au propriétaire.

Lorsqu'un collaborateur interagit avec les faits du propriétaire, l'appel définit l'option par appel `asUserId`. L'en-tête AINS-As-User nomme un utilisateur final : s'il est envoyé vide, blanc ou plus d'une fois, l'appel est rejeté avec un code 400. L'appel réussit uniquement s'il existe un accord actif et valide entre ces utilisateurs au sein du même compte.

Fait crucial, chaque appel effectué sous un accord est consigné pour le propriétaire. En appelant `listAccess`, le propriétaire peut lister chaque appel que d'autres utilisateurs ont effectué sous les accords de l'utilisateur, du plus récent au plus ancien. Cela offre une visibilité totale sur chaque opération recall ou retain exécutée sur ses enregistrements.

## TypeScript Code Sample

Installez le SDK à l'aide du paquet `ains-brain`. L'exemple suivant illustre la création d'un accord, la récupération de faits pour le compte du propriétaire à l'aide de `asUserId`, et la liste des enregistrements d'accès obtenus.

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageSharing(ownerUserId: string, collaboratorUserId: string) {
  // Enregistrer l'habitude matinale initiale
  await brain.retain({
    user_id: ownerUserId,
    text: "I write in my journal every morning before work.",
    occurred_at: "2026-01-12T07:30:00Z",
  });

  // Enregistrer le changement d'habitude vers le soir
  await brain.retain({
    user_id: ownerUserId,
    text: "I now write in my journal in the evening, before bed.",
    occurred_at: "2026-09-08T21:00:00Z",
  });

  // Accorder l'accès en lecture au collaborateur
  await brain.createGrant(ownerUserId, {
    to_user_id: collaboratorUserId,
    scope: "read",
  });

  // Le collaborateur lit la mémoire du propriétaire sous l'accord
  await brain.recall(
    {
      user_id: ownerUserId,
      query: "When do I write in my journal?",
    },
    {
      asUserId: collaboratorUserId,
    }
  );

  // Lister chaque appel que d'autres utilisateurs ont effectué sous les accords de l'utilisateur, du plus récent au premier
  const accessLog = await brain.listAccess(ownerUserId, {
    limit: 10,
  });
}
```

## How to Use It in an Agent

Dans l'architecture de votre compagnon ou de votre journal intime, intégrez ce flux partout où l'interaction utilisateur franchit des limites :

1. **Establish Delegation** : Lorsqu'un utilisateur choisit de partager son journal avec un partenaire de responsabilisation ou un ami, exécutez `createGrant` sur l'identifiant du propriétaire. Choisissez `read` ou `read_write` selon les permissions requises.
2. **Pass Identity Explicitly** : Lors de l'exécution de requêtes ou de mises à jour pour le compte du compagnon, fournissez `asUserId` contenant l'identifiant du délégataire dans les options de la requête. La passerelle vérifie qu'un accord actif existe et s'assure que l'appel ne franchit pas les comptes.
3. **Avoid Header Errors** : Assurez-vous que la chaîne de l'identifiant du délégataire n'est pas vide ou composée d'espaces blancs. L'envoi d'un en-tête vide ou blanc, ou la transmission de valeurs multiples, entraîne une erreur 400.
4. **Audit Activity Regularly** : Dans les paramètres ou le tableau de bord de confidentialité de votre application de journal, appelez `listAccess` pour le propriétaire. Cela liste chaque appel que d'autres utilisateurs ont effectué sous les accords de cet utilisateur, du plus récent au plus ancien, ce qui permet de montrer simplement qui a consulté leur journal et quand.
5. **Revoke Grants Immediately** : Si un utilisateur déconnecte un partenaire de responsabilisation, appelez `revokeGrant`. La révocation prend effet immédiatement, bloquant tout appel ultérieur effectué via `asUserId`.

## Try it

AINS Brain est disponible en version bêta publique dans la région de Tokyo (asia-northeast1). Des clés de test gratuites sont accessibles sans carte bancaire ; les clés en production utilisent des crédits prépayés. Explorez les accords et les journaux d'audit sur https://dev-brain.ai-no-te.io/?ref=blog-ai-companion-access
