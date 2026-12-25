---
title: "Exporter la mémoire d'étudiant dans un tuteur IA avec AINS Brain"
description: "Exportez l'historique complet de l'étudiant sous forme de JSON avec AINS Brain, même lorsque votre solde prépayé est vide."
slug: "export-ai-tutor-student-memory"
lang: "fr"
date: "2026-12-25"
topic: "ai-tutor-export"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"fail","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["facts: field name not in the API spec or SDK: user_1"]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

## Quand un tuteur IA perd le fil des progrès d'un étudiant

Un étudiant se connecte à une application de tuteur IA. En février, l'étudiant indique à l'assistant que son sujet actuel en mathématiques concerne les fractions. Le tuteur enregistre cette note et commence à proposer des exercices sur les fractions. Huit mois plus tard, en octobre, l'étudiant revient et annonce que son sujet actuel en mathématiques concerne désormais les décimaux.

Sans moyen structuré pour stocker des faits datés pour chaque étudiant, un agent se trompe. L'étudiant est passé aux décimaux. Votre tuteur propose toujours des exercices sur les fractions. Il n'arrive pas à s'adapter car l'historique de discussion est tronqué ou manque de repères chronologiques clairs. Quand un parent, un enseignant ou un étudiant demande un compte-rendu complet de tous les jalons d'apprentissage enregistrés, l'application a du mal à composer un résumé propre à partir de journaux de dialogue fragmentés.

Pire encore, dans de nombreuses configurations automatisées, les utilitaires administratifs échouent de façon inattendue si un compte épuise son crédit prépayé. Si un étudiant ou un administrateur sollicite une archive des enregistrements stockés alors que le solde de facturation est à zéro, la plateforme peut leur bloquer l'accès. Une application doit pouvoir stocker des faits nets par date, maintenir l'isolation des étudiants et permettre le téléchargement complet des données à tout moment sans interruption liée à la facturation.

## Mémoire d'étudiant durable et export

AINS Brain est une API de mémoire pour agents IA qui stocke des faits datés sur chaque utilisateur final d'une application. Le service est opérationnel en bêta publique dans la région de Tokyo (asia-northeast1). Il applique une isolation au niveau de l'API : les données de chaque compte sont séparées de celles de tout autre compte. La mémoire de chaque utilisateur final est stockée séparément de celle des autres utilisateurs finaux. Entre les utilisateurs finaux d'un même compte, l'API fait confiance au user_id envoyé par votre serveur : toute clé du compte peut agir au nom de chacun de ses utilisateurs finaux.

Pour gérer les enregistrements au fil du temps, l'API propose des opérations dédiées pour l'ingestion, le rappel et l'extraction de données. La fonctionnalité d'export vous permet de récupérer toute une archive historique en un seul appel. Plus précisément, GET /v1/users/{user_id}/export renvoie sous forme de JSON tout ce qui est stocké pour cet utilisateur final. Cet appel n'est jamais refusé en cas de solde vide. Même lorsqu'un compte a épuisé ses crédits prépayés et ne peut pas conserver de nouveaux éléments, votre application peut toujours récupérer tout ce qui a été conservé pour n'importe quel étudiant.

## Exporter les données de l'étudiant avec le SDK TypeScript

Vous pouvez interagir avec l'API en utilisant le paquet officiel `ains-brain` sur npm. Des clés de test gratuites sont disponibles sans carte ; les clés de production utilisent du crédit prépayé.

L'exemple TypeScript suivant initialise le client, enregistre l'état initial de l'étudiant en février, enregistre la transition de sujet en octobre, puis appelle `exportUser` pour récupérer tout ce qui est stocké pour l'étudiant :

```ts
import { AinsBrain } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function main() {
  const userId = "user_1";

  // Retain the topic studied in February
  const firstRetain = await brain.retain({
    occurred_at: "2026-02-10T16:00:00Z",
    text: "My current maths topic is fractions.",
    user_id: userId,
  });

  // Retain the topic studied in October
  const secondRetain = await brain.retain({
    occurred_at: "2026-10-20T16:00:00Z",
    text: "My current maths topic is now decimals.",
    user_id: userId,
  });

  // Export everything stored for this end user
  const exportedData = await brain.exportUser(userId);

  console.log(firstRetain.user_id);
  console.log(secondRetain.units);
  console.log(secondRetain.superseded);
  console.log(exportedData);
}

main();
```

## Le résultat

Juste après l'exécution de cette routine, l'application reçoit une confirmation structurée de chaque appel.

Lors de l'appel à `retain`, l'API renvoie une réponse contenant les champs `already_stored`, `facts`, `superseded`, `units` et `user_id`. Chaque entrée à l'intérieur de `facts` comprend `fact`, `id`, `recorded_at`, `valid_from` et `valid_to`. Lorsque l'énoncé d'octobre arrive, le tableau `superseded` retourné contient l'identifiant du fait précédent concernant les fractions, confirmant ainsi que l'étudiant a progressé.

L'appel à `exportUser` fournit immédiatement la charge utile JSON complète contenant tout ce qui est stocké pour cet utilisateur final. Les données exportées contiennent tous les faits historiques enregistrés sur la chronologie. Comme l'appel d'export n'est jamais refusé en cas de solde vide, votre application peut toujours inspecter et récupérer les données enregistrées de l'étudiant, y compris lors d'interruptions de facturation ou de révisions administratives.

## Utiliser l'export dans un agent

Dans un tuteur IA en production, vous pouvez intégrer ce flux d'export dans plusieurs responsabilités standard du backend :

Premièrement, intégrez l'ingestion des sujets au flux conversationnel normal. Quand un étudiant explique ce qu'il étudie, transmettez l'affirmation à `brain.retain` avec la date exacte où elle s'est produite. Le service maintient la chronologie et identifie les connaissances remplacées.

Deuxièmement, prenez en charge les rapports administratifs et les téléchargements par les étudiants. Quand un enseignant demande un audit complet du cursus ou qu'un étudiant télécharge son dossier d'apprentissage, déclenchez `brain.exportUser`. Comme l'appel renvoie sous forme de JSON tout ce qui est stocké pour cet utilisateur final, votre serveur n'a pas besoin de parcourir des transcriptions de conversation ni d'assembler des journaux de session partiels.

Troisièmement, assurez la sécurité opérationnelle continue. Comme l'endpoint d'export n'est jamais refusé en cas de solde vide, les demandes de données utilisateur et les sauvegardes de sécurité n'échoueront jamais en raison d'un manque de crédits prépayés. Vous pouvez extraire de manière fiable l'état d'un utilisateur final dès que nécessaire.

## Lancez-vous

Pour commencer à intégrer une mémoire persistante des étudiants dans votre application, explorez la documentation et créez une clé sur https://dev-brain.ai-no-te.io/?ref=blog-ai-tutor-export
