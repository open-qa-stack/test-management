# L'API

[English](../../en/api/README.md) · **Français**

`@open-qa-stack/api` est le back end d'une instance, et le seul de ses processus qui reste en marche. Elle traduit en HTTP les [opérations sur les sessions](../contributing/engine.md#les-opérations-sur-les-sessions) de `@open-qa-stack/engine` : la console, ou n'importe quel client de votre choix, peut ainsi confier du travail aux agents, les suivre en direct et lire ce qu'ils ont produit.

Tout ce qu'elle sert se trouve sous `/api`. Par exemple, pour vérifier qu'elle répond :

```http
GET /api/health
```

```json
{ "status": "ok" }
```

## Ce qu'elle sert

C'est une application NestJS sur l'adaptateur Fastify. Chaque domaine a sa page :

| Quoi | Page |
|---|---|
| Le projet et les sessions des agents, avec les événements de chaque session en flux. Elle reçoit les sessions et les messages qu'une personne envoie, et exécute les sessions dans le dépôt de tests qu'on lui donne. | [Sessions](sessions.md) |
| La configuration de l'instance, qu'elle garde en phase avec le `oqas.json` de ce dépôt. | [Configuration](configuration.md) |
| Les documents déposés dans ses sources de connaissance. | [Connaissance](knowledge.md) |
| Les tests du dépôt de tests, lus depuis leurs fichiers et rangés dans sa base. | [Tests](tests.md) |
| La relecture des tests écrits par les agents. | [Tests](tests.md#la-relecture-des-tests-écrits-par-les-agents) |
| Les blocs que composent les tests, conservés de la même façon. | [Blocs](blocks.md) |
| Les exécutions de ces tests, avec le résultat de chacun, et les lancements qui les rejouent tels quels. | [Exécutions](executions.md) |
| Les campagnes : un ensemble de tests choisis un par un, et le résultat de chacun. | [Campagnes](campaigns.md) |
| Les planifications, qui lancent des tests d'elles-mêmes à une heure de la journée. | [Planifications](schedules.md) |
| Les anomalies signalées à partir de tests en échec. | [Anomalies](defects.md) |
| Les navigateurs de l'instance qu'une personne pilote depuis la console, et les navigations enregistrées dessus. | [Navigateurs](browsers.md) |
| La mémoire des agents : les leçons que leur donnent les personnes du projet, et ce que les agents ont noté. | [Mémoire](memory.md) |
| Sa santé et sa disponibilité. | [Faire tourner l'API](running.md#santé) |

À côté de ces routes, elle sert aussi la console construite, quand on lui en donne une.

## La démarrer

Son point d'entrée, `startApi`, la démarre à partir de réglages seuls. Deux appelants les fournissent :

- son propre programme, à partir des variables de son environnement ;
- `oqas --ui`, à partir des arguments de la commande.

Voir [faire tourner l'API](running.md).

## Où elle garde son état

L'API garde son état dans une seule base de données : un fichier SQLite dans le dépôt de tests, sauf si on lui donne l'URL d'une autre. Elle y accède par `@open-qa-stack/store`.

La commande `oqas` accède à la même base : chacune montre donc les sessions que l'autre a lancées. Voir [faire tourner l'API](running.md) et [la base de données](../contributing/database.md).
