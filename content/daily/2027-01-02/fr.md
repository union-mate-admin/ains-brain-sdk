---
title: "Rappeler des faits à des dates passées pour un assistant de salon"
description: "Stockez les rendez-vous de salon datés et rappelez ce qui était vrai à un instant passé en parallèle de ce qui est vrai maintenant avec AINS Brain."
slug: "salon-booking-assistant-as-of"
lang: "fr"
date: "2027-01-02"
topic: "salon-booking-assistant-as-of"
source: "en"
index: true
publish: true
checks: {"pass":true,"results":{"front_matter":"pass","banned":"pass","language_claims":"pass","facts":"pass","code":"pass","links":"pass","length":"pass","structure":"pass","back_translation":"pass","gate":"pass"},"reasons":[]}
back_translation: {"checked":false,"required":false,"reason":"spot check: not this one"}
published: {}
---

Une cliente régulière réserve un rendez-vous récurrent dans un salon. En février, elle indique à l'assistant que son rendez-vous régulier pour les cheveux a lieu le mardi à 9am. Six mois plus tard, en août, son emploi du temps personnel change, et elle informe le personnel du salon que son rendez-vous régulier pour les cheveux est déplacé au jeudi à 2pm. Plus tard, une question se pose au sujet d'un rendez-vous réservé en avril. Un assistant qui ne retient que le dernier message ou qui confond la chronologie évaluera les réservations passées par rapport aux arrangements actuels, ou se trouvera désorienté quant au créneau qui était valide pendant le printemps.

## Le problème de mémoire

Lorsqu'un client modifie une routine, les simples magasins clé-valeur ou les historiques de discussion ont tendance à échouer. Le rendez-vous régulier du client a été déplacé. Votre assistant propose toujours l'ancien créneau, ou il suppose que le nouveau créneau a toujours constitué la préférence active sur l'ensemble des conversations précédentes. Si le personnel du salon examine pourquoi un rendez-vous a été pris un mardi en avril, une vérification par rapport aux enregistrements actuels donne l'impression que cette réservation d'avril était incorrecte. Quand un service automatisé suppose que ce qui est vrai aujourd'hui l'a toujours été, il peut conclure qu'une visite a été réservée pour le mauvais client.

Sans conscience temporelle, les enregistrements de mémoire écrasent la réalité précédente ou confondent deux vérités distinctes qui étaient actives pendant des intervalles séparés. Écarter les faits caducs signifie que vous ne pouvez pas auditer les décisions antérieures. D'un autre côté, conserver chaque déclaration sans limites temporelles génère une confusion lorsque deux préférences contradictoires apparaissent côte à côte dans la base de données.

## Fonctionnement de as_of

Pour gérer ce cycle de vie, AINS Brain suit le moment où les événements ont eu lieu via des faits datés. La fonctionnalité `as_of` est en préversion. Lorsque vous passez `as_of` à une requête recall, l'API répond avec les faits qui étaient vrais à cette date passée, tels qu'ils sont connus maintenant. L'ancien créneau apparaît avant le déplacement, et le nouveau créneau apparaît après celui-ci. Un fait considéré comme n'ayant jamais été vrai n'apparaît jamais. Lorsque vous omettez `as_of`, la requête renvoie ce qui est vrai en ce moment même.

La fonctionnalité recall elle-même est également en préversion. Lorsqu'elle est appelée, elle renvoie les faits qui répondent à une question en termes clairs, la correspondance la plus proche en premier, chacun accompagné du moment où cela a été dit, d'une phrase sur son origine et de sa phrase source, à moins que ce message n'ait également contenu une affirmation corrigée depuis comme fausse. Un écart connu existe pour les clés de test : occurred_at n'est pas appliqué, de sorte que as_of répond uniquement selon les dates de la personne de démonstration.

Pour plus de contexte sur ce scénario, consultez la [Salon booking assistant documentation](https://dev-brain.ai-no-te.io/docs/use-cases/salon-booking-assistant).

## Implémentation TypeScript

Le code suivant montre comment stocker deux mises à jour consécutives de réservation avec leurs dates historiques exactes, interroger ce qui était vrai en avril, et interroger ce qui est vrai actuellement.

```ts
import { AinsBrain, isPending } from "ains-brain";

const brain = new AinsBrain({
  apiKey: process.env.AINS_BRAIN_API_KEY!,
});

async function manageAppointments() {
  const userId = "client_482";

  // Store the original appointment set in February
  const firstRetain = await brain.retain({
    user_id: userId,
    text: "My regular hair appointment is on Tuesdays at 9am.",
    occurred_at: "2026-02-05T08:30:00Z",
  });

  if (isPending(firstRetain)) {
    console.log(firstRetain.message);
  } else {
    console.log(firstRetain.facts);
    console.log(firstRetain.units);
  }

  // Store the updated appointment moved in August
  const secondRetain = await brain.retain({
    user_id: userId,
    text: "My regular hair appointment moved to Thursdays at 2pm.",
    occurred_at: "2026-08-12T08:30:00Z",
  });

  if (isPending(secondRetain)) {
    console.log(secondRetain.message);
  } else {
    console.log(secondRetain.superseded);
    console.log(secondRetain.user_id);
  }

  // Recall facts as they stood in April
  const pastRecall = await brain.recall({
    user_id: userId,
    query: "When is my regular hair appointment?",
    as_of: "2026-04-01T00:00:00Z",
  });

  for (const item of pastRecall.facts) {
    console.log(item.fact);
    console.log(item.said_at);
    console.log(item.why);
    console.log(item.source_text);
  }

  // Recall facts as they stand currently
  const currentRecall = await brain.recall({
    user_id: userId,
    query: "When is my regular hair appointment?",
  });

  for (const item of currentRecall.facts) {
    console.log(item.fact);
    console.log(item.effective_from);
    console.log(item.recorded_at);
  }
}

manageAppointments();
```

L'appel `firstRetain` renvoie des champs tels que `facts` et `units`, tandis que `secondRetain` remplit `superseded` et `user_id` lors de la mise à jour du créneau. La réponse `pastRecall` renvoie `facts` correspondant à l'horaire du mardi avec des métadonnées comme `said_at`, `why` et `source_text`, tandis que `currentRecall` renvoie `facts` contenant le créneau mis à jour du jeudi avec ses valeurs `effective_from` et `recorded_at`.

## Utilisation des faits rappelés dans un assistant

AINS Brain n'écrit pas de réponse à votre place ; il renvoie des faits. Il n'effectue pas non plus de recherche parmi l'ensemble des utilisateurs finaux à moins que l'un d'eux n'ait accordé l'accès. Lors du traitement d'une conversation entrante, votre application transmet la question du client au point de terminaison recall. Si l'utilisateur pose une question sur une séance à venir, effectuez un recall sans spécifier d'heure passée pour recevoir l'état actuel. Si le dialogue concerne une date antérieure ou exige de vérifier un conflit d'horaire passé, fournissez `as_of` configuré sur ce moment précis.

Une fois les faits reçus, la logique de votre application les présente au gestionnaire de conversation. Étant donné que chaque enregistrement renvoyé fournit des données vérifiables sur le moment où un détail a été établi, l'assistant évite les décalages erronés ou la programmation de visites en fonction d'arrangements devenus caducs. En inspectant `why` et `source_text`, votre service peut vérifier l'origine d'un arrangement avant de confirmer une modification de calendrier. Cela protège la continuité opérationnelle tout en respectant l'historique antérieur du client.

## Essayez-le

AINS Brain a été lancé le 2026-12-07 et est disponible en version bêta publique dans la région Tokyo (asia-northeast1). Des clés de test gratuites sont accessibles sans carte, et les clés actives utilisent du crédit prépayé. Explorez la console développeur et essayez les fonctionnalités de mémoire sur https://dev-brain.ai-no-te.io/?ref=blog-salon-booking-assistant-as-of
