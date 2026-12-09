# La base de données

[English](../../en/api/database.md) · **Français**

Une instance garde son état dans une seule base de données. L'API la partage avec les commandes `oqas` lancées sur le même dépôt de tests, et avec rien d'autre. Par défaut, c'est un fichier SQLite dans le dossier d'état du dépôt de tests ; donnez à l'API l'URL d'une autre base, comme un serveur PostgreSQL, pour la garder là.

Pour la garder sur un serveur PostgreSQL, appliquez les migrations avant que l'API démarre :

```sh
pnpm --filter @open-qa-stack/api build
OQAS_DATABASE_URL=postgres://oqas@127.0.0.1:5432/oqas pnpm --filter @open-qa-stack/api migrate
```

## Qui applique les migrations

- **Sur un fichier SQLite**, l'API applique elle-même les migrations au démarrage, comme le fait la commande `oqas` quand elle arrive la première. Vous n'avez rien à lancer.
- **Sur un serveur**, les appliquer reste une commande de l'API, montrée ci-dessus. Elle lit l'URL de la base dans [sa configuration](running.md#configuration).

## Pour en savoir plus

Les bases prises en charge, les tables, les migrations et les tests sont décrits avec le paquet qui les contient, `@open-qa-stack/store` : voir [la base de données](../contributing/database.md).
