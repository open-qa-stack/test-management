# Mémoire des agents

[English](../../en/api/memory.md) · **Français**

La mémoire des agents, c'est ce qu'ils retiennent d'une tâche à l'autre. C'est ainsi que vous leur apprenez une fois pour toutes les règles de votre projet, au lieu de les répéter à chaque demande.

```http
POST /api/memory
content-type: application/json

{ "text": "Always log in through the API, never through the login page.", "target": "design" }
```

La mémoire contient deux sortes de lignes :

- les **leçons** que leur donnent les personnes du projet : une instruction écrite dans la mémoire, ou une correction demandée sur un test et gardée comme instruction ;
- ce que les agents ont **noté** eux-mêmes en travaillant, rangé sous un domaine de la connaissance et une nature, et qu'ils se rappellent quand ils en ont besoin.

Rien n'est jamais retiré de la mémoire : une ligne mise de côté est conservée, et peut être reprise.

## Leçons

Une leçon est une règle que les agents lisent telle quelle.

- **Portée** : elle est limitée à une application, ou vaut pour tout le projet quand elle n'en nomme aucune.
- **Cible** : elle sert à la conception des tests (`design`), à la découverte des applications (`discovery`), ou aux deux (`all`).
- **État** : elle s'applique tant qu'elle est `active`.

Avant chaque tâche, chaque agent reçoit les leçons actives de son travail, chacune avec l'application à laquelle elle est limitée :

- le cartographe reçoit celles de la découverte ;
- les agents qui planifient, écrivent et relisent les tests reçoivent celles de la conception.

## Ce que les agents ont noté

Ce qu'un agent a noté vaut pour tout travail et toute application. Une personne peut le reformuler, ou le mettre de côté ; les agents ne se le rappellent alors plus.

## Routes

| Route | Réponse |
|---|---|
| `GET /api/memory` | Les lignes de la mémoire, la plus récente d'abord, et combien sont actives et mises de côté : `{ items, counts: { active, inactive } }`, le type `MemoryList`. Chaque ligne, le type `MemoryItem`, donne son `type` (`instruction`, `correction` ou `inferred`), son texte, son application quand elle est limitée à une, sa cible, si elle est active, quand elle a été écrite, et, pour ce qu'un agent a noté, le domaine, la nature et le rôle sous lesquels elle est rangée, `filed`. |
| `POST /api/memory` | Garde une instruction (`{ text, application?, target, active? }`, un texte de 600 caractères au plus, active sauf si `active` vaut `false`) et la renvoie comme ligne de la mémoire avec `201`. |
| `PATCH /api/memory/<id>` | Modifie une ligne (`{ text?, application?, target?, active? }`, au moins l'un d'eux ; `application: null` fait valoir une leçon pour tout le projet) et la renvoie telle qu'elle est désormais. |

- Les formes des corps sont les types de `@open-qa-stack/domain/sessions`.
- Chaque réponse est servie avec `cache-control: no-store`.
- Toute réponse qui n'est pas un succès est un [problème](sessions.md#problèmes).

## Problèmes

| `code` | Statut | Quand |
|---|---|---|
| `invalid_request` | `400` | Le corps d'une leçon n'a pas de texte ou en a un de plus de 600 caractères, une cible hors de `design`, `discovery` et `all`, ou un `active` qui n'est pas un booléen ; le corps d'une modification ne change rien, ou l'un de ses champs n'est pas valide. |
| `unknown_memory` | `404` | L'instance ne garde aucune leçon ni mémoire de cet identifiant. Le détail dit de les lister avec `GET /memory`. |
| `memory_refused` | `409` | On demande de changer l'application ou la cible de ce qu'un agent a noté : seuls ce qu'il dit et s'il s'applique peuvent changer. |
