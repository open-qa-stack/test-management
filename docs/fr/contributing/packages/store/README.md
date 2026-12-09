# @open-qa-stack/store

[English](../../../../en/contributing/packages/store/README.md) · **Français**

`@open-qa-stack/store` est la base de données d'une instance. Les processus de l'instance, l'API et la commande `oqas`, y accèdent par ce paquet, et s'y retrouvent. [La base de données](../../database.md) la décrit en entier.

Elle garde le projet, les sessions, leurs événements et les messages qui leur sont envoyés ; les révisions de la configuration ; les documents déposés dans les sources de connaissance ; les exécutions de tests ; les catalogues des tests et des blocs ; les décisions de la revue ; les campagnes, les planifications et les anomalies ; les enregistrements ; ce qu'une personne a réglé des domaines de la connaissance ; les données que les agents ont appelées ; et les leçons et les mémoires des agents.

## Un schéma, deux bases

La base est un réglage, pas un mode. Il y a un seul schéma, une seule série de migrations et un seul jeu de requêtes, écrits avec [Kysely](https://kysely.dev). L'URL de connexion suffit à dire quelle base les exécute :

- un fichier SQLite, qui ne demande aucune base installée ;
- ou un serveur PostgreSQL.

Les deux sont pris en charge : les mêmes tests tournent sur les deux à chaque commit.

## Qui est où

| Dossier | Ce qu'il contient |
|---|---|
| `src/database/` | `DatabaseUrl`, l'URL qui nomme la base, et `Database`, qui y exécute les requêtes. `openKysely`, le seul endroit qui connaît les bases prises en charge par le store, avec ce qui ouvre un fichier SQLite dans `sqlite/` et le pool de PostgreSQL dans `postgres/`. Le type du schéma, `schema.ts`, et la façon dont une date et une valeur JSON sont gardées dans chaque base, `stored-values.ts`. Les migrations versionnées de `migrations/` avec ce qui les applique, `SchemaMigrations` et `runMigrations`. Et `DatabaseStatus`, qui dit si la base répond avec un schéma à jour. |
| `src/sessions/` | `SessionStore` : le projet, les sessions, leurs événements et leurs messages, avec une commande pour chaque étape de la vie d'une session. C'est le `SessionStorePort` de `@open-qa-stack/domain`, et il en tient les règles quand deux commandes atteignent une session en même temps, depuis un processus ou plusieurs. |
| `src/configuration/` | `ConfigurationStore` : les révisions de la configuration de l'instance, chacune enregistrée par-dessus la révision en vigueur. C'est le `ConfigurationStorePort` de `@open-qa-stack/domain`. |
| `src/documents/` | `DocumentStore` : les documents déposés dans les sources de connaissance de l'instance, chaque dépôt gardé en entier ou pas du tout. C'est le `DocumentStorePort` de `@open-qa-stack/domain`. |
| `src/executions/` | `ExecutionStore` : les exécutions de tests avec leurs résultats, leurs étapes, leurs tests en étapes et les versions des tests. C'est l'`ExecutionStorePort` de `@open-qa-stack/domain`. |
| `src/tests/` | `TestCatalogStore`, les tests du dépôt de tests tels qu'ils ont été lus en dernier, avec le texte de leurs fichiers, et `TestStore`, les tests par identifiant. |
| `src/blocks/` | `BlockCatalogStore`, le catalogue des blocs tel qu'il a été lu en dernier, avec les titres avec lesquels chaque bloc a été lu. |
| `src/reviews/` | `ReviewCatalogStore`, les tests que les conceptions ont écrits pour qu'une personne les relise, et `TestDecisionStore`, ce qu'une personne a décidé de chacun. |
| `src/campaigns/` | `CampaignStore`, les campagnes et les tests choisis pour chacune. |
| `src/schedules/` | `ScheduleStore`, les planifications et leur dernière occurrence. |
| `src/defects/` | `DefectStore`, les anomalies signalées depuis des tests en échec. |
| `src/browsing/` | `RecordingStore`, les navigations enregistrées sur les navigateurs de l'instance. |
| `src/domains/` | `DomainSettingStore`, ce qu'une personne a réglé des domaines de la connaissance. |
| `src/test-data/` | `DataRecordStore`, les données des applications sur l'API desquelles les agents ont fait des appels. |
| `src/lessons/` | `LessonStore`, les leçons que les personnes du projet donnent aux agents. |
| `src/memory/` | `MemoryStore` : les mémoires des agents, chacune rangée sous un domaine et une sorte. C'est le `MemoryStorePort` de `@open-qa-stack/domain`. |
| `src/instance/` | `InstanceDatabase`, la base d'une instance assemblée une fois pour chaque processus qui y accède, avec la règle qui met son schéma en ordre ; `instanceDatabaseUrl`, qui dit où est cette base d'après les réglages de l'instance. |

## Ce qu'il ne contient pas

Le paquet ne contient ni framework ni logger : qui le fait tourner lui passe le logger de son processus, un `StoreLogger`.

## Pour les tests des autres paquets

`@open-qa-stack/store/testing` donne aux paquets qui utilisent le store les bases de leurs tests : un fichier SQLite à eux, ou une base sur un serveur PostgreSQL jetable.
