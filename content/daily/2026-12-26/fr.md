---
title: "Gérer les tentatives en toute sécurité dans une application compagnon d'IA"
description: "Découvrez comment utiliser une clé d'idempotence avec AINS Brain pour retenter en toute sécurité les écritures en mémoire sans frais en double ni données dupliquées."
slug: "handling-retries-safely-companion-app"
lang: "fr"
date: "2026-12-26"
topic: "ai-companion-retries"
source: "en"
index: false
publish: false
checks: {"pass":false,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"fail","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":["code: retain() takes an object (RetainRequest)"]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

## Une déconnexion soudaine

En janvier, un utilisateur final a partagé une routine simple avec une application de journal personnel : « J'écris dans mon journal chaque matin avant le travail. » Huit mois plus tard, en septembre, l'utilisateur a ajusté son rythme quotidien et a consigné une mise à jour : « J'écris désormais dans mon journal le soir, avant de dormir. »

Au moment précis où l'utilisateur a soumis cette routine du soir, une erreur réseau passagère a interrompu la connexion du client. L'application a envoyé la mise à jour, mais le paquet de réponse a disparu.

## Pourquoi les aléas réseau entraînent des frais supplémentaires

Lorsqu'une connexion réseau s'interrompt après qu'une requête a atteint un serveur, le client ne peut pas savoir ce qui s'est passé. L'écriture a-t-elle réussi avant la fermeture du socket, ou le paquet a-t-il été perdu en cours de route ?

Si le client renvoie l'écriture de mémoire sans identifiant, un backend standard la traite comme une entrée entièrement distincte. Si la première écriture a bien abouti, la seconde requête déclenche un travail en double. Pire encore, dans les systèmes facturés à l'usage où chaque écriture consomme du crédit prépayé, l'utilisateur ou le développeur paie deux fois pour une seule phrase. Dans un assistant de journal intime, vous avez besoin d'une transmission fiable sur des connexions mobiles instables sans double facturation ni corruption des faits enregistrés de l'utilisateur.

## Retentatives sécurisées avec clés d'idempotence

AINS Brain est en version bêta publique dans la région de Tokyo (asia-northeast1). Il propose un stockage de mémoire pour les applications d'utilisateurs finaux. Sa fonctionnalité retain, qui est en préversion, stocke des faits datés à partir de texte brut. POST /v1/memories stocke le texte pour un utilisateur final sous forme de faits, chacun accompagné de la phrase dont il provient et du moment où elle a été prononcée. Un fait plus récent sur le même sujet remplace l'ancien, et l'ancien reste dans l'historique. Il ne stocke pas de fichiers, d'images ou d'audio. Il ne décide pas de lui-même qu'un fait stocké n'a jamais été vrai. Ce comportement est testé par rapport à un substitut.

Pour éviter les enregistrements en double et la double facturation, AINS Brain prend en charge les retentatives sécurisées via une clé d'idempotence. Envoyez une Idempotency-Key et envoyez la même lorsque vous réessayez : une écriture est stockée une fois et facturée une fois. Une nouvelle clé est une nouvelle requête. Une clé appartient à la clé API qui l'a envoyée : une autre de vos clés API ne rejoue jamais sa réponse.

Lorsqu'une écriture réussit sur le serveur mais que la connexion s'interrompt avant que le client ne lise la réponse, le client réessaie avec la même clé exacte. Le service détecte la clé réutilisée et renvoie la réponse stockée au lieu de réexécuter l'opération.

## Stocker le fait avec une boucle de retentative

Voici comment conserver la routine de journal du soir d'un utilisateur en utilisant TypeScript et le paquet `ains-brain` sur npm. Nous attribuons une clé stable à l'écriture et la réutilisons en cas d'échec de connexion.

```ts
import { AinsBrain, ConnectionError } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function recordEveningRoutine() {
  const idempotencyKey = "journal-entry-user-42-routine-update";
  const payload = {
    occurred_at: "2026-09-08T21:00:00Z",
    text: "I now write in my journal in the evening, before bed.",
    user_id: "user-42",
  };

  let result;
  try {
    // Tenter l'écriture initiale
    result = await brain.retain(payload, { idempotencyKey });
  } catch (error) {
    if (error instanceof ConnectionError) {
      // Réessayer l'appel identique avec la même clé
      result = await brain.retain(payload, { idempotencyKey });
    } else {
      throw error;
    }
  }

  if ("already_stored" in result) {
    console.log(result.user_id);
    console.log(result.already_stored);
    console.log(result.units);
    console.log(result.superseded);
    console.log(result.facts);
  }
}

recordEveningRoutine();
```

Lorsque l'opération se termine, `brain.retain` se résout en une réponse contenant `already_stored`, `facts`, `superseded`, `units` et `user_id`. Étant donné que la même clé exacte a été envoyée lors de la retentative, l'écriture a été stockée une fois et facturée une fois, renvoyant les faits et les unités sauvegardés sans double comptabilisation.

## Comment l'utiliser dans un agent

Dans votre application, intégrez l'ingestion du dialogue utilisateur dans un pipeline qui génère une clé déterministe pour chaque tour soumis ou entrée de journal.

Lorsque l'utilisateur final soumet un point d'étape de journal, dérivez une chaîne d'idempotence à partir de votre identifiant de message interne. Transmettez cette chaîne à `brain.retain` dans les options de chaque appel. Si votre processus d'arrière-plan ou client mobile subit un délai d'attente dépassé, se déconnecte ou redémarre, relancez la routine avec cette clé identique. AINS Brain identifie la tentative précédente, renvoie les données de faits stockées sans nouveau traitement et protège votre crédit prépayé des frais en double.

## Essayez-le

Des clés de test gratuites sont disponibles sans carte ; les clés actives utilisent du crédit prépayé.

Commencez sur https://dev-brain.ai-no-te.io/?ref=blog-ai-companion-retries
