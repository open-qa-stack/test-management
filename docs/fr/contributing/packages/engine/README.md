# @open-qa-stack/engine

[English](../../../../en/contributing/packages/engine/README.md) · **Français**

Le cœur applicatif d'Open QA Stack : toutes les règles du produit, écrites une seule fois. Une ligne de commande et une API REST ne sont que des présentations qui branchent le moteur sur ses ports et appellent ses opérations. Tout le détail est sur [la page du moteur](../../engine.md).

Ce qu'il contient :

- **Le run**, de la configuration au bilan : il cartographie l'application cible, conçoit des tests Playwright sur une nouvelle branche locale, les exécute et rend un verdict par test.
- **Les opérations sur les sessions d'une instance** : en ouvrir une, lui parler, l'interrompre, la suivre. Chaque session tourne dans le processus qui l'a ouverte, et les processus d'une instance se retrouvent dans sa base de données.
- **Les opérations sur sa configuration**, gardée dans la base sous forme de révisions en phase avec `oqas.json`.
- **Les opérations sur les documents** téléversés dans ses sources de connaissances, gardés eux aussi dans la base.
- **Les opérations sur les tests du dépôt** et leurs exécutions, dont l'analyste lit les échecs ; sur les navigateurs de l'instance ; et sur les campagnes.
