# Anomalies

[English](../../en/api/defects.md) · **Français**

Une anomalie est un problème qu'une personne signale à partir d'un test en échec. L'instance la garde dans sa propre base, sous une référence comme `D-12`, et la suit jusqu'à ce que le test passe à nouveau ; aucun outil de tickets n'est appelé. La console web liste les anomalies, et en signale une depuis la carte d'un test dont le dernier passage a échoué.

```http
POST /api/defects
content-type: application/json

{ "title": "The policy list ignores the state filter", "severity": "S2", "test": { "path": "apps/policy-management/tests/policies/policy-list/policy-list-nominal.spec.ts", "title": "List the policies of a customer" } }
```

## Ce que contient une anomalie

- un titre ;
- sa gravité, de `S1` (bloquante) à `S4` (cosmétique) ;
- une description ;
- le test dont elle vient, et l'exécution dans laquelle il a échoué.

## Comment une anomalie avance

1. Une anomalie est `open` jusqu'à ce que la personne la marque `fixed`.
2. Une fois corrigée, son test doit tourner à nouveau : l'anomalie attend qu'une exécution postérieure à la correction ait fait tourner le test et qu'il soit passé. Elle compte alors avec les fermées.
3. La personne peut la fermer, ou la rouvrir. La rouvrir efface les dates de correction et de fermeture.

Chaque anomalie est aussi accompagnée de son `stage` : où elle en est pour la personne qui la suit.

| `stage` | |
|---|---|
| `open` | À traiter : signalée, pas marquée corrigée. |
| `to_replay` | Corrigée ; son test doit tourner à nouveau. |
| `replayed` | Corrigée, et son test est passé depuis. |
| `closed` | Fermée. |

## Routes

Ces routes sont l'opération du moteur sur les anomalies, traduite en HTTP.

| Route | Réponse |
|---|---|
| `GET /api/defects` | Les anomalies, la plus récemment signalée d'abord, chacune avec son étape, et combien chaque vue en contient : `{ items, counts: { open, toReplay, closed } }`, le type `DefectList`. |
| `POST /api/defects` | Garde une anomalie signalée (`{ title, severity, description?, test: { path, title }, execution? }`), ouverte, et la renvoie avec `201`. |
| `PATCH /api/defects/<id>` | Fait avancer une anomalie (`{ "status", "version"? }`, le statut parmi `open`, `fixed` et `closed`) et la renvoie telle qu'elle est désormais. |

- Les formes des corps sont les types de `@open-qa-stack/domain/sessions`.
- Chaque réponse est servie avec `cache-control: no-store`.
- Toute réponse qui n'est pas un succès est un [problème](sessions.md#problèmes).

## Versions et changements simultanés

Chaque anomalie a une `version` : 1 à son signalement, plus un à chaque changement.

- Un changement qui donne la version dont il part est refusé avec `stale_version`, et rien n'est appliqué, quand un autre changement a remplacé cette version entre-temps.
- Un changement sans version part de l'état en place.

## Problèmes

| `code` | Statut | Quand |
|---|---|---|
| `invalid_request` | `400` | Le corps d'un signalement n'a pas de titre, a un titre de plus de 200 caractères, une gravité hors de `S1` à `S4`, une description de plus de 10 000 caractères, ou pas de test ; le corps d'un changement ne nomme aucun des trois statuts, ou une version qui n'est pas un entier à partir de 0. |
| `unknown_defect` | `404` | L'instance ne garde aucune anomalie de cette référence. Le détail dit de les lister avec `GET /defects`. |
| `stale_version` | `409` | Le changement part d'une version de l'anomalie qu'un autre changement a remplacée entre-temps. Le détail dit où elle en est et sa version : relisez-la, puis faites-la avancer. |
| `defect_refused` | `409` | L'anomalie ne peut pas aller là depuis où elle en est : une anomalie fermée est rouverte avant d'être marquée corrigée. Le détail dit où elle peut aller. |
