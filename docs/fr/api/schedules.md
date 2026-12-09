# Planifications

[English](../../en/api/schedules.md) · **Français**

Une planification lance des tests d'elle-même à une heure de la journée, tous les jours ou un jour de la semaine : vous trouvez le matin ce qu'ils ont donné pendant la nuit. Elle lance soit les tests d'une campagne, contre l'environnement de cette campagne, soit des fichiers de tests du dépôt, contre un environnement.

```http
POST /api/schedules
content-type: application/json

{ "name": "Nightly", "timing": { "time": "03:12" }, "environment": "local" }
```

Cette planification exécute tous les tests du dépôt contre `local` chaque nuit à 03:12.

Le processus de l'API est le planificateur : pas de file d'attente ni d'autre processus à faire tourner. À son démarrage, chaque planification active attend sa prochaine occurrence ; à son arrêt, aucune planification ne lance plus rien.

## Routes

| Route | Réponse |
|---|---|
| `GET /api/schedules` | Toutes les planifications, la plus récente d'abord, avec leur prochaine occurrence et la dernière exécution qu'elles ont lancée. |
| `POST /api/schedules` | Crée une planification, active ; `201` avec elle. |
| `POST /api/schedules/<id>/pause` | La met en pause : elle ne lance plus rien jusqu'à sa reprise. |
| `POST /api/schedules/<id>/resumption` | La reprend : elle attend sa prochaine occurrence. |
| `DELETE /api/schedules/<id>` | La supprime ; `204`. Les exécutions qu'elle a lancées restent, et gardent son identifiant. |

- Chaque lecture est servie avec `cache-control: no-store`.
- Toute réponse qui n'est pas un succès est un [problème](sessions.md#problèmes).
- Les formes des corps sont les types `ScheduleList`, `Schedule` et `SchedulePlan` de `@open-qa-stack/domain/sessions`.

## Créer une planification

| Champ | |
|---|---|
| `name` | Le nom que lui donne une personne ; 200 caractères au plus, espaces autour retirés. |
| `timing.time` | L'heure de la journée, `HH:MM` sur 24 heures, dans le fuseau horaire de la machine où tourne l'API. |
| `timing.day` | `monday` … `sunday` pour un jour de la semaine ; tous les jours quand il est absent. |
| `campaign` | L'identifiant de la campagne dont elle lance les tests, contre l'environnement de la campagne. Une campagne que l'instance ne garde pas, ou une campagne fermée, est refusée. |
| `environment` | Pour des fichiers de tests : l'environnement contre lequel ils tournent. Quand il est absent, le seul que déclare la configuration. Un environnement que la configuration ne déclare pas est refusé. |
| `paths` | Pour des fichiers de tests : les fichiers, relatifs au dépôt de tests. Tous les tests quand il est absent. |

- Une planification de campagne ne nomme ni environnement ni fichier.
- Une heure qui n'existe pas dans la journée est refusée avec `schedule_refused`, dont le détail dit quoi corriger.
- Un jour qui n'est pas un jour de la semaine est refusé avec `invalid_request`.

## À chaque occurrence

Les tests sont lancés comme le fait [le lancement de tests](executions.md#lancer-des-tests), ou comme [une campagne](campaigns.md#lancer-ses-tests) lance les siens, à leur tour avec les sessions. Leur exécution a l'origine `schedule` et nomme la planification, ainsi que la campagne pour une planification de campagne.

Quand quelque chose refuse le lancement, rien n'est lancé : la planification le garde comme sa dernière occurrence, `last`, avec le refus, `refusal`, et attend la suivante. Un lancement est refusé quand :

- une session ou un autre lancement tourne ;
- la campagne a été fermée entre-temps ;
- l'environnement n'est plus déclaré.

Les occurrences manquées ne sont pas rattrapées : une occurrence survenue pendant que l'API était arrêtée, ou que la planification était en pause, est sautée.

Changement d'heure :

- une heure que le changement d'heure saute, comme 02:30 la nuit du passage à l'heure d'été, arrive une heure plus tard ;
- une heure qu'il répète n'arrive qu'une fois.

## La liste des planifications

Chaque élément de `GET /api/schedules` est une planification avec :

- `id`, `name`, `timing`, ce qu'elle lance, `active`, `createdAt`, et sa dernière occurrence `last` une fois qu'il y en a eu une ;
- `next` : la date de sa prochaine occurrence, tant qu'elle est active ;
- `lastExecution` : la dernière exécution qu'elle a lancée, avec son `id`, `ranAt`, et combien de ses tests ont échoué, `failed`, sur `total`.

## Problèmes

| `code` | Statut | Quand |
|---|---|---|
| `invalid_request` | `400` | Le plan n'est pas valide : le détail nomme le champ en cause. |
| `unknown_schedule` | `404` | L'instance ne garde aucune planification sous cet identifiant. |
| `schedule_refused` | `422` | Le plan ne peut pas être fait : une heure qui n'existe pas, une campagne inconnue ou fermée, un environnement non déclaré. |
