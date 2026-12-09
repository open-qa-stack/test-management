# Outils de connaissance

[English](../../en/agents/knowledge-tools.md) · **Français**

Les outils de connaissance permettent à un agent de lire ce que le projet sait en dehors de l'application elle-même : un contrat d'API, une base de données de test, des documents, les journaux d'un service, du code source. Chaque source de connaissance déclarée dans la configuration reçoit ses propres outils, et tous se contentent de lire — sauf une commande shell, si vous l'autorisez.

## Un premier aperçu

Un contrat déclaré sous le nom `policy-api` donne deux outils à l'agent. L'agent liste les opérations, puis lit celle dont il a besoin :

```text
policy_api_list_operations   → méthode, chemin, identifiant et résumé de chaque opération
policy_api_read_operation    → une opération, telle que le contrat la décrit
```

Dans un nom d'outil, `<id>` est l'identifiant de la source dont les tirets deviennent des soulignés : `policy-api` donne `policy_api_list_operations`.

## Obtenir les outils

`knowledgeTools(knowledge, access)` donne à chaque source de connaissance de la configuration ses propres outils, et seulement les siens. Une session les propose à côté de ses autres outils ; aucun ne compte comme une action du navigateur.

`knowledgeTools` donne des outils à chaque source qu'il reçoit : choisir les sources d'une session d'après leurs rattachements revient à l'appelant.

## Les outils par source

| Source | Outils | Ce qu'ils font |
|---|---|---|
| `openapi` | `<id>_list_operations`, `<id>_read_operation` | Listent les opérations du contrat (méthode, chemin, identifiant, résumé) ; renvoient une opération telle que le contrat la décrit. |
| `postgresql` | `<id>_list_tables`, `<id>_describe_table`, `<id>_sample_rows`, `<id>_search` ; sauf si `withoutFreeQuery` de l'accès nomme la base, `<id>_query` | Listent les tables par schéma ; listent les colonnes d'une table (nom, type, nullable) ; renvoient les premières lignes d'une table ; renvoient les lignes d'une table dont une colonne texte contient une valeur ; exécutent une requête de lecture. |
| `document` | `<id>_list_files`, `<id>_list_sections`, `<id>_read_section`, `<id>_read_file`, `<id>_search` | Parcourent les documents par niveaux : listent ce que contient un dossier ; listent les sections d'un document sans son texte ; renvoient le texte d'une section, ou d'un document ; trouvent les lignes qui contiennent un texte. Voir [Documents](#documents). |
| `logs` | `<id>_read_logs` | Renvoie les lignes que le service a journalisées depuis un instant — le début de la tâche par défaut — seulement celles qui contiennent un texte si un texte est donné. |
| `source-code` | `<id>_list_files`, `<id>_search`, `<id>_read_file`, `<id>_outline` ; avec `commands` à `git` (par défaut) ou `shell`, `<id>_git_log`, `<id>_git_blame`, `<id>_git_show` ; avec `shell`, `<id>_run_command` | Listent les fichiers du dossier, par glob ; cherchent un texte ou une expression régulière, avec les lignes autour de chaque résultat ; renvoient les lignes numérotées d'un fichier ; listent les déclarations et les routes web d'un fichier source ; lisent les derniers commits, le blame de quelques lignes, un commit ; exécutent une commande shell. |

## Ce que décrit une source

Les outils d'une source rattachée à des applications nomment ces applications dans leur description.

Quand la session donne `applications` (celles qu'elle teste), les outils d'une source rattachée à aucune d'elles répondent `{ warning, result }` (`withReach`). L'avertissement nomme les applications de la source et celles de la session, et demande à l'agent de vérifier que ce qu'il cherche est bien la même chose avant de s'y fier. La source reste lisible : ce qu'elle dit d'une autre application peut valoir pour celle-ci.

Une source de tout le projet ne porte pas cet avertissement.

## Limites

### Contrats

- Un outil de contrat lit le contrat que déclare la source : récupéré à son URL, en dix secondes au plus et sans suivre les redirections, ou lu dans le dépôt de tests.
- Il est chargé à la première utilisation et conservé ; un chargement qui échoue est retenté à l'appel suivant.
- Une opération est renvoyée avec les paramètres de son chemin et ses `$ref` locales résolus.

### Bases de données

**Outils du catalogue.** Ils exécutent des requêtes fixes sur le catalogue seulement, `information_schema` et `pg_catalog`, et un garde-fou refuse tout autre texte. Les noms de tables et de schémas parviennent à la base comme paramètres. Les tables qu'une extension a installées ne sont pas listées.

**Outils de données.** Ils lisent des lignes.

- Un échantillon ou une recherche ne touche qu'une table que le catalogue connaît, avec des identifiants entre guillemets, et la valeur cherchée parvient à la base comme paramètre. Ses lignes donnent d'abord les colonnes de la clé primaire, puis les autres dans l'ordre de la table.
- Les lignes sont bornées : 20 par défaut, 100 au plus. Chaque valeur est lue comme texte et coupée par la base elle-même à 300 caractères, pour qu'une grosse valeur ne quitte jamais le serveur. La réponse indique quand des lignes ou des valeurs ont été coupées.

**Requête libre (`<id>_query`).**

- Elle doit être un seul `SELECT` ou `WITH`, sans point-virgule sauf un point-virgule final, même dans une chaîne. Elle devient une sous-requête que le harnais borne.
- Elle est refusée quand le rôle de la connexion peut atteindre le serveur de base de données — un superutilisateur, ou un membre de `pg_read_server_files`, `pg_write_server_files` ou `pg_execute_server_program` — et quand deux de ses colonnes ont le même nom. Pour l'utiliser, déclarez une connexion avec un rôle qui n'a aucun de ces droits.
- Une requête libre que la base refuse parce qu'elle nomme une colonne ou une table qui n'existe pas échoue avec une erreur qui se termine par `Call <id>_describe_table for the exact names.`
- `freeQueryRefusals(knowledge, access)` lit une fois le rôle de chaque base. Elle renvoie les bases sur lesquelles une requête libre est refusée à cause de ce rôle, chacune avec une note qui nomme la base, les applications auxquelles elle est rattachée et le rôle à déclarer. Un appelant qui donne leurs identifiants dans `withoutFreeQuery` de l'accès reçoit leurs outils sans `<id>_query` : aucun agent ne se voit proposer un outil qui refuserait chaque appel. Une base qui ne répond pas n'en fait pas partie, et garde l'outil.

**Sécurité.**

- Chaque requête ouvre une connexion, s'exécute dans une transaction en lecture seule avec un délai d'instruction de cinq secondes, est annulée (rollback), puis ferme la connexion : aucun outil ne peut écrire.
- La chaîne de connexion est lue dans la variable d'environnement que nomme la source, au moment où une requête s'exécute, et n'apparaît jamais dans une erreur.
- La plateforme ne teste que des applications hors production : une base déclarée est une base de test. La configuration ne peut pas le vérifier.

### Fichiers de documents

- Un outil de document ne prend aucun chemin hors de la source : il lit le fichier que déclare la source, ou les fichiers de son dossier (voir [Documents](#documents)).
- Le fichier est résolu avec ses liens symboliques et doit rester dans le dépôt de tests.
- Les titres situés dans des blocs de code délimités ne sont pas des sections.

### Code source

**Où il lit.** Un dossier de code source peut se trouver hors du dépôt de tests. Ses outils de lecture et ses outils git n'en sortent jamais : chaque chemin que donne un agent est résolu avec ses liens symboliques et doit rester dans le dossier.

**Listes et recherches.**

- Elles ignorent les liens symboliques, les dossiers cachés et les dossiers de dépendances et de build (`node_modules`, `target`, `dist`, `build`, `out`, `coverage`), et examinent 20 000 fichiers au plus.
- Un glob ne peut dépasser 200 caractères ni ses accolades 64 alternatives ; il est comparé sans expressions régulières.
- Une recherche tourne dans un thread de travail arrêté au bout de dix secondes, pour qu'une expression régulière qui revient en arrière sans fin ne puisse pas bloquer la session.

**Tailles.**

| Appel | Par défaut | Au plus | Aussi |
|---|---|---|---|
| Liste | 200 fichiers | 500 | |
| Recherche | 30 résultats | 100 | Deux lignes autour de chaque résultat, jusqu'à cinq ; lignes coupées au-delà de 300 caractères |
| Lecture | 400 lignes | | Lignes coupées au-delà de 2 000 caractères |

Les fichiers de plus d'un mégaoctet, et les fichiers binaires, ne sont ni lus ni cherchés : une recherche les liste comme ignorés. Les lignes sont numérotées comme git et les éditeurs les numérotent.

**Plan du fichier (outline).**

- Il analyse le fichier avec tree-sitter, l'analyseur qu'utilisent les éditeurs, à travers les grammaires de la version tree-sitter de VS Code : C#, Java, JavaScript (Flow compris, lu par la grammaire TSX quand elle convient mieux), TypeScript et TSX, Python, Go, Rust, PHP, Ruby, C++ (fichiers C lus par sa grammaire), Bash et PowerShell. Les fichiers d'autres langages — VB.NET, F#, Razor, Kotlin, Swift, Scala… — n'ont pas de plan, mais restent cherchables et lisibles.
- Il donne les classes, records, structures, interfaces, traits, enums et alias de types, les fonctions et méthodes, les fonctions portées par des variables, et les champs de classe (affectations et appels englobants compris), chacun sur la ligne de son nom.
- Il donne aussi les routes : les attributs, annotations et décorateurs qui associent une requête à une déclaration, juste avant elle (ASP.NET, Spring, JAX-RS, NestJS, FastAPI, Flask, Symfony, actix…), et les appels qui en déclarent une (minimal APIs d'ASP.NET, Express, `net/http` et gin en Go, Django, Rails, Laravel…). Un appel au nom courant comme `get` ne compte comme route que s'il reçoit un chemin qui commence par `/`, ou dans le langage de routage de Rails.
- Il donne 300 déclarations au plus, les premières, et indique quand il y en a davantage.

**Outils git.**

- Ils exécutent `git log`, `git blame` et `git show` seulement, sans shell, dans le dossier, limités aux chemins du dossier, pendant dix secondes au plus.
- Pour que git n'exécute aucun autre programme : le pager, le moniteur du système de fichiers, les vérifications de signature, les hooks, les diffs externes et les conversions de texte que le dépôt peut déclarer sont désactivés ; les réglages git système et globaux sont ignorés ; les chemins sont pris littéralement ; et le blame lit le fichier commité plutôt que l'arbre de travail.
- Un commit est désigné par son hash, `HEAD` ou `HEAD~n`, et doit être un commit.
- Une sortie de plus de 20 000 caractères se termine par `[output cut]`.

**Commande shell.** `run_command` n'existe que si la source déclare `commands: "shell"`.

- Il exécute `/bin/sh -c` dans le dossier, pendant trente secondes au plus, avec les droits de l'utilisateur qui lance les agents : il peut écrire, et lire hors du dossier.
- Les commandes reçoivent `PATH` et, pour git, les variables qui désactivent ses réglages système et globaux, comme seul environnement. Les clés et chaînes de connexion du harnais ne leur sont pas transmises, même si une commande shell peut lire tout ce que l'utilisateur peut lire.
- Les sorties sont coupées au-delà de 20 000 caractères.

### Journaux

**Ce qu'il lit.** L'outil de journaux lit le seul journal que déclare la source, et ne prend ni chemin ni commande.

**Instants.**

- Une ligne appartient à l'instant par lequel elle commence, en ISO 8601 ou tel que l'écrivent la plupart des loggers (`2026-11-13 10:15:00,123`), en heure locale sans décalage.
- Elle couvre l'intervalle que laisse sa précision : une ligne horodatée `10:15:00` est lue depuis n'importe quel instant jusqu'à `10:15:00.999`.
- Une ligne qui ne commence par aucun instant, comme une ligne de pile d'appels, appartient à la dernière qui en avait un. Les lignes avant le premier instant sont laissées de côté.

**Ce que donne l'agent.** Un instant (par défaut le début de la tâche, `taskStart` de l'accès, ou le moment où les outils ont été créés), un texte à trouver, sans tenir compte de la casse, et un nombre de lignes : 100 par défaut, 500 au plus.

**Sortie.** Les séquences d'échappement de couleur sont retirées. Une lecture s'arrête à ce nombre de lignes ou à 20 000 caractères, coupe les lignes au-delà de 2 000 caractères, et indique quand des lignes ont été laissées de côté.

**Fichiers et conteneurs.**

- Un fichier de journal est lu ligne par ligne depuis son début, pour qu'un gros fichier ne soit jamais chargé en entier.
- Un conteneur est lu par `<engine> logs --timestamps --since <instant> -- <container>`, sans shell, pendant dix secondes au plus et dix mégaoctets par sortie. L'instant est écrit par le harnais à partir de la date qu'il a analysée, le filtre est appliqué par l'outil, et aucun texte de l'agent n'atteint la commande.
- Les sorties standard et d'erreur sont fusionnées dans l'ordre de leurs horodatages.
- Le moteur reçoit `PATH`, `HOME` et les variables qui lui indiquent comment joindre son service (`XDG_RUNTIME_DIR`, `XDG_CONFIG_HOME`, `CONTAINER_HOST`, `CONTAINER_CONNECTION`, `DOCKER_HOST`, `DOCKER_CONTEXT`, `DOCKER_CONFIG`), et aucune autre.

**Masquage.** L'outil de journaux masque les valeurs que donne `secrets` de l'accès — chaque valeur des variables d'environnement que nomme la configuration, telles que `declaredValues` de `@open-qa-stack/domain` les liste. Il les masque dans chaque ligne et chaque erreur, sous les formes qu'elles prennent en texte, en JSON et dans les URL, avant de filtrer : un filtre ne peut pas savoir si un secret est présent. Un appelant qui n'en donne aucune ne masque rien.

## Échecs

Un outil qui échoue fait échouer l'appel, pas la session : l'agent reçoit l'erreur et peut continuer.

- Une source injoignable, ou une base dont la chaîne de connexion n'est pas définie, fait échouer l'appel.
- Une opération, une section ou une table qui n'existe pas reçoit une erreur que l'agent peut lire.
- Un dossier absent fait échouer l'appel, et il est recherché de nouveau à l'appel suivant.
- Un fichier de journal absent, ou un moteur qui n'est pas installé, ne répond pas à temps ou ne peut pas lire le conteneur, fait échouer l'appel avec sa raison.
- Un conteneur arrêté a toujours ses journaux, et l'outil les lit.

## Export d'une base de données

`knowledgeInventory(source, access)` lit ce que contient une source sans le modèle.

Pour une source `postgresql`, il lit le catalogue une fois et renvoie, avec l'inventaire, l'`export` de la base : ses éléments — les tables d'abord, puis les vues, puis les fonctions et procédures. Chaque élément a :

- un `name` et un `kind`,
- un `summary` de quelques lignes,
- sa `definition` complète,
- les `names` qu'il déclare,
- les `links` vers les autres éléments auxquels il fait référence,
- le `file` de sa définition dans l'export,
- et un `fingerprint`.

| Type | Nom | Définition | Résumé | Noms | Liens | Fichier |
|---|---|---|---|---|---|---|
| `table` | `schema.table` | Un `CREATE TABLE` réécrit à partir du catalogue : colonnes avec leur type complet, leur valeur par défaut et `NOT NULL`, clé primaire, clés étrangères, contraintes d'unicité, de vérification et d'exclusion ; puis les index qu'aucune contrainte n'a créés, tels que les écrit `pg_get_indexdef` | Colonnes, clé primaire, clés étrangères, contraintes, noms des index | Ses colonnes | Les autres tables que référencent ses clés étrangères | `tables/<name>.sql` |
| `view` | `schema.view` | `CREATE VIEW` ou `CREATE MATERIALIZED VIEW`, puis sa requête telle que l'écrit `pg_get_viewdef` | Si elle est matérialisée, colonnes, les tables et vues qu'elle lit | Ses colonnes | Les tables et vues qu'elle lit, telles que PostgreSQL les enregistre | `views/<name>.sql` |
| `routine` | `schema.name(arguments)`, avec les arguments qui la distinguent des autres de même nom, tels que les écrit `pg_get_function_identity_arguments` | La définition qu'écrit `pg_get_functiondef` | `function` et ce qu'elle renvoie, ou `procedure` | Ses paramètres qui ont un nom | Aucun | `routines/<name>.sql` |

### Détails

- **Définitions de tables.** PostgreSQL ne garde aucun texte d'une table. Sa définition est là pour être lue, pas exécutée : les noms sont écrits tels que le catalogue les donne, sans guillemets. Un type est écrit en entier, tel que le donne `format_type` (`character varying(255)`, `numeric(10,2)`, `text[]`). Une colonne qui a une valeur par défaut, une identité ou une expression générée a sa clause. Une contrainte est écrite telle que la donne `pg_get_constraintdef`. Les options de stockage, le propriétaire, les privilèges, les commentaires et le partitionnement n'y figurent pas. Les index d'une vue matérialisée suivent sa requête de la même façon.
- **Déclencheurs.** Les déclencheurs (triggers) d'une table ou d'une vue ne sont pas des éléments. La définition de chacun, telle que l'écrit `pg_get_triggerdef`, suit celle de sa table. Le résumé de la table nomme chaque déclencheur avec la routine qu'il exécute, et cette routine figure parmi ses liens. Les déclencheurs que PostgreSQL crée pour ses propres contraintes sont laissés de côté.
- **Ce qui est laissé de côté.** Les tables, vues et routines du catalogue lui-même, et celles qu'une extension a installées. Les fonctions d'agrégat et de fenêtrage ne sont pas des routines ici. Un lien peut tout de même nommer ce que l'export laisse de côté, comme la routine d'une extension qu'exécute un déclencheur.
- **Secrets.** Une définition est exportée telle que la base la donne. L'appelant masque les secrets qu'il connaît quand il écrit l'export ; un mot de passe ou une clé écrit dans le corps d'une routine ou dans la requête d'une vue n'en fait pas partie.
- **Requêtes des vues.** PostgreSQL écrit la requête d'une vue avec les noms que voit la connexion, sans leur schéma : le texte dépend donc du `search_path` du rôle. Il n'enregistre aucune dépendance envers une table de son propre catalogue : une vue qui ne lit que `pg_catalog` ne lit donc rien ici.
- **Inventaire.** L'inventaire liste les tables et les vues, les éléments de la fiche de la base, et non les routines, qui ne sont que dans l'export. L'empreinte de l'inventaire est celle de l'export : une routine ou un déclencheur qui change la modifie.
- **Empreintes.** L'empreinte d'un élément est `sha256:` suivi d'un condensé de sa définition. Celle de la base couvre les empreintes de ses éléments, dans l'ordre de l'export. Un changement sur un élément change son empreinte et celle de la base, et aucune autre.
- **Noms de fichiers.** Un nom fait de lettres minuscules, de chiffres, de points, de tirets et de soulignés, de 120 caractères au plus, nomme son fichier tel quel. Tout autre nom voit ses autres caractères remplacés par des soulignés, est coupé à 120 caractères et suivi d'un condensé du nom complet. Ainsi, aucun fichier ne sort de son dossier et deux éléments ne partagent jamais un fichier, même sur un système de fichiers qui ignore la casse.

## Export d'un contrat

Pour une source `openapi`, `knowledgeInventory` charge le contrat une fois et renvoie, avec l'inventaire, son `export` : un élément par opération, puis un par schéma nommé, dans l'ordre du document.

| Élément | Nom | Résumé | Noms | Liens | Fichier |
|---|---|---|---|---|---|
| Opération | `METHOD /path` | Son titre, son identifiant, ses tags, ses paramètres avec leur emplacement et s'ils sont obligatoires, les schémas de son corps et, pour chaque réponse, son statut et ses schémas | Son identifiant et ses paramètres | Les schémas du contrat auxquels elle fait référence | `operations/<name>.json` |
| Schéma | Son nom dans `components.schemas`, ou dans `definitions` | Ses propriétés avec leurs types, celles qui sont obligatoires, et les valeurs d'une énumération | Ses propriétés | Les autres schémas auxquels il fait référence | `schemas/<name>.json` |

- La définition d'un élément est ce que le contrat en écrit, en JSON.
- Une opération contient les paramètres de son chemin, ceux qu'elle redéfinit une seule fois. Un paramètre donné par une `$ref` locale est celui qu'elle désigne ; toute autre `$ref` est conservée, puisqu'un schéma se lit dans son propre élément.
- Un schéma nommé à la fois dans `components.schemas` et dans `definitions` est exporté une seule fois, tel que l'écrit le premier.
- L'inventaire ne contient que les opérations, chacune avec son type, son identifiant et ses tags comme faits. Son empreinte est celle de l'export : elle change quand une opération ou un schéma change.

## Documents

Une source `document` est un fichier, ou un dossier de fichiers.

- Une source déclarée comme fichier est ce fichier, lu comme du Markdown quelle que soit son extension.
- Une source déclarée comme dossier est chaque fichier Markdown qu'il contient, `.md` ou `.markdown`. Les autres fichiers sont listés à part et jamais lus.
- Un document est lu comme ses sections quel que soit son format : un autre format n'a besoin que de son lecteur.
- Aucun chemin ne sort de la source, et la source reste dans le dépôt de tests.

Les outils permettent à un agent d'avancer par niveaux au lieu de tout lire :

| Outil | Arguments | Renvoie |
|---|---|---|
| `<id>_list_files` | `folder`, la racine s'il est omis | Les dossiers de ce dossier, chacun avec le nombre de documents qu'il contient ; ses documents, chacun avec son titre, son nombre de titres et sa longueur ; les fichiers qu'aucun lecteur ne lit ; `truncated` quand le dossier était trop grand pour être examiné en entier |
| `<id>_list_sections` | `file` | Les titres du document, sans son texte : numéro, niveau, titre et longueur de chaque section |
| `<id>_read_section` | `file`, `number` | Le texte de la section, avec les sections qu'elle contient |
| `<id>_read_file` | `file` | Le texte complet du document |
| `<id>_search` | `text` | Les lignes qui contiennent le texte, quelle que soit la casse, 30 au plus : chacune avec son document, et le numéro et le titre de la section la plus profonde qui la contient |

`file` peut être omis quand la source est un seul document. Un texte de plus de 20 000 caractères est coupé, avec la façon de lire la suite section par section.

`knowledgeInventory` donne les documents de la source, chacun par son chemin avec son titre, son nombre de titres et sa longueur comme faits, et l'empreinte de leurs chemins et de leurs textes. Il n'exporte rien : quel document ou quelle section mérite un élément, c'est à l'agent qui cartographie la source de le décider.

## La référence de Playwright

Les agents qui écrivent des tests peuvent consulter l'API de Playwright dans la version exacte avec laquelle les tests tournent.

`PlaywrightReference.load(repositoryRoot)` lit la référence de l'API de Playwright dans les paquets qu'installe un dépôt de tests :

- les fichiers de types `playwright-core/types/types.d.ts` et `playwright/types/test.d.ts` documentent chaque membre de chaque interface ;
- `@playwright/test/package.json` donne la version.

Un dépôt qui n'installe pas Playwright a une référence vide.

`playwrightTools(reference)` donne deux outils, dont les descriptions nomment la version :

| Outil | Ce qu'il renvoie |
|---|---|
| `playwright_search` | Les membres qui correspondent aux mots — dans leur nom, qui compte davantage, leur description ou leurs options —, quinze au plus, chacun avec son nom, comme `Locator.filter`, et la première phrase de sa description. |
| `playwright_read` | Un membre en entier : sa description, sa déclaration et chacune de ses options, coupé au-delà de 8 000 caractères. Les formes d'une méthode forment un seul membre. Un nom que la référence ne connaît pas reçoit une erreur qui le dit et nomme les membres les plus proches. |
