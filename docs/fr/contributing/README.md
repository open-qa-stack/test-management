# Contribuer à Open QA Stack

[English](../../en/contributing/README.md) · **Français**

Merci de vous pencher sur le code. Cette page dit comment un changement entre dans le projet : l'accord que vous signez une fois, la vérification que passe chaque commit, les règles entre paquets, et la forme des commits et des pull requests. La barre est haute, et c'est voulu : TypeScript strict, des tests qui couvrent chaque ligne et chaque branche, et des commits livrables chacun.

```sh
pnpm install --frozen-lockfile
pnpm check                        # ce commit peut-il être livré ?
pnpm check --affected origin/main # idem, en ne testant que ce que touche votre changement
pnpm scan main..HEAD              # rien dans vos commits qui ne doive pas être publié
```

Les autres pages de cette section vont plus loin : [le moteur](engine.md), [la base de données](database.md), [la console](console.md), et une page par paquet sous `packages/`.

## L'accord

Les contributions sont acceptées sous l'[accord de licence de contributeur](../../../CLA.md). Vous gardez votre droit d'auteur ; le projet garde une base juridique unique.

- **Quand.** À votre première pull request, on vous demande de le signer, une fois, par un commentaire. Une vérification vous le rappelle et bloque la fusion tant que la signature n'est pas enregistrée.
- **Ce que c'est.** Ce n'est pas une cession. Il accorde au mainteneur une licence assez large pour défendre le code, répondre de sa provenance et faire évoluer la licence du projet sans devoir retrouver chaque ancien auteur.
- **Pour un employeur.** Si vous contribuez pour un employeur, c'est l'employeur qui le signe, en tant qu'entité.

## Vérifier un changement

`pnpm check` dit si un commit peut être livré. Lancez-le à la racine du dépôt, avec la version de Node.js que nomme `.nvmrc`. Il enchaîne les étapes ci-dessous dans l'ordre, s'arrête à la première qui échoue, la nomme, et ne modifie aucun fichier.

| # | Étape | Ce qu'elle fait |
|---|---|---|
| 1 | **typecheck** | `tsc` en mode strict sur chaque paquet et sur les règles de lint de l'espace de travail. |
| 2 | **lint** | oxlint avec les informations de type et les règles de lint de l'espace de travail, dans `lint/`, avertissements refusés, puis la vérification des manifestes au regard des [frontières entre paquets](#les-frontières-entre-paquets). Un `any` explicite échoue. |
| 3 | **format** | Prettier, sans rien réécrire. `pnpm format` réécrit les fichiers qu'il changerait. |
| 4 | **build** | Le script `build` de chaque paquet qui en a un. Les paquets qui exécutent leurs sources TypeScript telles quelles n'en ont pas. |
| 5 | **coverage directives** | Un commentaire qui exclut du code de la couverture — `v8 ignore`, `istanbul ignore`, `c8 ignore`, `node:coverage ignore` ou `node:coverage disable` — doit donner, dans un fichier source, sur sa ligne ou la ligne d'avant, l'URL de l'issue de ce dépôt qui l'explique, par exemple `https://github.com/open-qa-stack/test-management/issues/1`. |
| 6 | **secrets** | Aucun fichier de l'index ne contient de secret, selon les règles de [l'analyse](#analyser-avant-de-publier). |
| 7 | **tests and coverage** | Tous les tests de l'espace de travail. Ensemble, ils couvrent 100 % des lignes, branches et fonctions de chaque fichier de code sous le dossier `src` de chaque paquet, y compris les fichiers qu'aucun test ne charge. Voir plus bas. |

Une fois les dépendances installées avec `pnpm install --frozen-lockfile`, la vérification n'a pas besoin du réseau. Une dépendance est un module natif, better-sqlite3, qui fait tourner SQLite : son paquet contient le binaire des plateformes courantes, donc l'installation n'a pas besoin de compilateur. [La base de données](database.md#sqlite) dit quoi faire sur une autre plateforme.

### Lancer les tests

- `pnpm test` les lance avec [Vitest](https://vitest.dev) : un projet par paquet, leurs fichiers de test côte à côte dans un pool de processus dimensionné selon la machine.
- `pnpm test:watch` relance les tests qu'un changement touche.
- `pnpm exec vitest run --project agents designer` lance les fichiers d'un paquet dont le nom contient un mot.
- Un test de la console dans Chromium qui échoue laisse dans `.vitest/failures/` une capture de sa page et de ce que la page a journalisé, au nom du test. L'intégration continue garde ce dossier comme artefact `failures-*` d'une partie qui a échoué.

### Les tests qui passent par une base de données

Les tests de `store` et d'`api` qui passent par une base de données sont écrits une fois et tournent sur les deux bases prises en charge : un fichier SQLite, et un vrai serveur PostgreSQL. Chacune des deux exécutions démarre ce serveur dans un conteneur, puis le supprime. Il leur faut Podman ou Docker, comme le dit [la base de données](database.md#tests).

`pnpm exec vitest run --project store` lance les tests du store sur SQLite seul, sans rien à côté.

### Ce que mesure la couverture

- **Ce qui est mesuré :** chaque fichier de code sous `src`. Les tests, scripts, fixtures et fichiers de configuration vivent hors de `src` et ne sont pas mesurés, pas plus qu'un fichier qui ne fait que déclarer des types.
- **Lue dans les rapports.** La vérification lit ce qui a été couvert dans les rapports des lanceurs de tests. Un script qui abaisse un seuil ou exclut un fichier de la mesure ne change rien, et un fichier de code absent d'un rapport fait échouer.
- **Les modules qui ne tournent que dans un navigateur** sont listés sous `coverage.measuredInBrowser` dans le manifeste de leur paquet. Ils sont laissés aux tests de ce paquet, qui les mesurent là-bas.
- **Les points d'entrée que les tests démarrent comme un programme à part** sont listés sous `coverage.runAsProgram`.
- **Les fichiers temporaires.** Chaque programme que lance la vérification garde ses fichiers temporaires dans un même dossier de l'exécution, que la vérification supprime à la fin, pour que les dossiers qu'un test laisse derrière lui ne s'accumulent pas.
- **Garder le rapport.** La vérification supprime les rapports une fois lus. Si `OQAS_COVERAGE_REPORT` nomme un fichier, relatif à la racine, elle les y garde en un seul rapport au format LCOV, chaque chemin depuis la racine, pour un outil qui lit la couverture.

Deux paquets sont mesurés autrement :

- **`check`.** Ses tests lancent des programmes à part, et ce qu'un tel programme couvre est mesuré par Node.js, que la couverture de Vitest ne lit pas. `check` garde donc un script `test` et tourne à côté des autres. Ce script lance ses tests avec Vitest, ses modules chargés comme Node.js les charge, et rapporte ce que Node.js a mesuré, dans les tests et dans les programmes qu'ils lancent, avec [c8](https://github.com/bcoe/c8).
- **`api`.** Son projet est compilé par [SWC](https://swc.rs) plutôt que par esbuild, car NestJS lit les types des constructeurs, qu'esbuild ne garde pas. Les deux programmes du paquet, `main.ts` et `migrate.ts`, que ses tests lancent depuis son build, sont listés sous `coverage.runAsProgram`.

### Ne tester que ce qui a changé

Les tests de quelques paquets suffisent pour un changement qui ne touche qu'eux. Les autres étapes tournent de toute façon sur tout l'espace de travail.

- `pnpm check --affected origin/main` teste les paquets que le changement touche depuis la révision qu'il partage avec `origin/main`, fichiers pas encore commités compris, et chaque paquet qui dépend de l'un d'eux. Il n'exige ensuite que leur couverture.
- `pnpm check --packages apps/web,@open-qa-stack/cli` fait de même pour les paquets nommés, par dossier ou par nom.

Un changement hors des paquets touche tous les paquets, sauf un changement des documents de l'espace de travail (les fichiers Markdown de la racine et de `docs/`). Le code d'un paquet est couvert par ses tests et par ceux des paquets qui l'utilisent : aucune des deux options ne teste donc un paquet sans ceux qui en dépendent.

### Répartir la vérification sur plusieurs machines

L'intégration continue lance la vérification sur plusieurs machines à la fois.

| Commande | Ce qu'elle lance |
|---|---|
| `pnpm check --only static` | Les étapes qui précèdent les tests. |
| `pnpm check --only tests` | Les tests seuls. |
| `pnpm check --part 2/4` | La deuxième de quatre parts des fichiers de test de la racine, avec le `--shard` de Vitest. Elle écrit ce qu'ils ont trouvé et couvert dans `.vitest/blob/`, sans appliquer de seuil ; son journal nomme chaque test qui a échoué. |
| `pnpm check --part own` | Les paquets qui ont leur propre script de test. |
| `pnpm check --part own:packages/check` | L'un d'eux seul, désigné par son nom ou son dossier. |
| `pnpm check --merge` | Lit les rapports de toutes les parts comme une seule exécution, et exige la couverture des paquets que teste la racine. |

Chacune accepte aussi `--affected` ou `--packages` : une pull request teste les paquets qu'elle touche depuis sa branche de base, `main` tous les paquets.

Les parts sont équilibrées selon la durée de chaque fichier de test, que `test-durations.json` garde à la racine. Un fichier qu'il ne connaît pas compte pour la durée médiane. Pour le rafraîchir, placez les rapports `tests-*` d'une exécution de `main` dans `.vitest/blob/`, puis lancez `pnpm test:durations`.

## Les frontières entre paquets

Chaque paquet ne dépend que des paquets que nomme sa ligne.

| Paquet    | Dossier            | Dépend de                                                     |
| --------- | ------------------ | ------------------------------------------------------------- |
| `domain`  | `packages/domain`  | rien                                                          |
| `store`   | `packages/store`   | `domain`                                                      |
| `api`     | `apps/api`         | `engine`, `store`, `domain`                                   |
| `harness` | `packages/harness` | `domain`                                                      |
| `tools`   | `packages/tools`   | `domain`                                                      |
| `agents`  | `packages/agents`  | `domain`, `tools`                                             |
| `engine`  | `packages/engine`  | `harness`, `agents`, `tools`, `domain`                        |
| `cli`     | `apps/cli`         | `api`, `web`, `engine`, `store`, `harness`, `tools`, `domain` |
| `ui`      | `packages/ui`      | rien                                                          |
| `web`     | `apps/web`         | `domain`, `ui`                                                |

Le tableau vit dans `.oxlintrc.json`, comme options de la règle `open-qa-stack/package-boundaries`, que lit aussi `lint/check-manifests.ts`. Les tests d'un paquet et ses `devDependencies` n'y figurent pas.

### Ce que le lint refuse

`pnpm lint` refuse tout autre import dans les sources d'un paquet, sous son dossier `src`, quelle que soit sa forme :

- le nom du paquet, ou un chemin à l'intérieur ;
- un chemin relatif qui sort du dossier du paquet, ou qui passe par ses `node_modules` ;
- un import dynamique ou un `require` d'une chaîne constante ;
- un `import … = require(…)` ;
- un import de types seuls ou une réexportation.

Il refuse la même dépendance dans les `dependencies`, `peerDependencies` et `optionalDependencies` du manifeste du paquet. Chaque refus nomme le fichier, la ligne, le paquet, ce qu'il importe et la règle.

### Le cœur et ses présentations

- **Le cœur applicatif, c'est `engine`.** Il contient une exécution, de la configuration au résumé ; les opérations sur les sessions d'une instance — en ouvrir une, lui parler, l'interrompre, les lire, en suivre une ; et celles sur sa configuration — la lire, vérifier un changement, en enregistrer un, la garder alignée sur son fichier. Il n'y a là ni HTTP, ni terminal, ni SQL.
- **L'API en est la présentation REST.** Chaque route appelle une opération, et les pipes, les problèmes et le flux d'événements server-sent events sont tout ce qu'elle ajoute. Elle importe `engine`, `store` et `domain`, et jamais `agents`, `harness`, `tools` ni `cli`.
- **La commande `oqas` en est la présentation dans un terminal.** Chaque commande appelle une opération, et les arguments, les lignes et les codes de sortie sont tout ce qu'elle ajoute. Elle importe les trois mêmes, plus `harness` et `tools` pour l'initialisation d'un dépôt de test.
- **`oqas --ui` sert la console.** Elle démarre l'application d'`api` dans son propre processus, par l'unique point d'entrée de ce paquet, et trouve les fichiers construits de `web` grâce au manifeste de ce paquet, dont elle n'importe aucun code. La présentation REST est écrite une seule fois, et `api` ne dépend jamais de `cli`.
- **Un contrat pour trois clients.** La console via l'API, la commande et la conversation remplissent un même contrat : les opérations que liste `OPERATIONS` dans `domain`. Une opération ajoutée là ne compile pas dans les tests de parité des clients tant que chacun n'a pas dit comment il la propose, ou ne l'a pas déclarée absente avec la raison ; voir [les opérations et leurs clients](engine.md#les-opérations-et-leurs-clients).
- **Une exécution vit dans `engine` et nulle part ailleurs**, de la configuration au résumé. Ce qui l'héberge, les opérations sur les sessions du moteur lui-même, la branche sur ses ports et n'en contient aucune étape ; ce qui présente les opérations, un serveur ou un terminal, n'en contient aucune non plus. `engine` ne dépend d'aucune présentation, et seule une présentation dépend de lui. La ligne de commande démarre la présentation REST plutôt que d'en écrire une seconde, et c'est tout ce qu'une présentation emprunte à une autre.

### Les processus et la base de données

- **Chaque hôte fait tourner ses propres sessions.** Celui qui héberge les opérations appelle le moteur dans son propre processus, et fait tourner les sessions qu'il a ouvertes. Les sessions sont gardées dans la base de données de l'instance par le port que déclare `domain` et qu'implémente `store`. Plusieurs processus peuvent atteindre cette base, un serveur et des commandes dans des terminaux : rien ne passe entre eux que ce que chacun y écrit et que les autres lisent.
- **Un seul assemblage.** La base de données d'une instance est assemblée en un seul endroit, `InstanceDatabase` de `store`, pour chaque processus qui l'atteint : où se trouve la base, comment son schéma est mis en ordre, et le store des sessions qui s'appuie dessus. L'API et la ligne de commande la prennent toutes deux là, et passent son store aux opérations d'`engine`.
- **La base de données est un réglage.** `store` a un seul schéma, une seule série de migrations et un seul jeu de requêtes, et seul son `openKysely` transforme une URL de connexion en la base qui les exécute, un fichier SQLite ou un serveur PostgreSQL. Aucun autre fichier de l'espace de travail ne nomme une base, hormis l'endroit où l'on convertit ce que les deux gardent différemment, et les tests de ce que seule l'une d'elles fait.

### Ce qui vit dans `domain`

Le domaine n'importe aucun module externe, ceux de Node.js compris, hormis ceux listés sous `external` dans sa ligne du tableau de `.oxlintrc.json` : `ajv`, qui valide les formats au regard de leurs schémas, et `node:path`. Il ne contient aucun décorateur, ni du genre expérimental de TypeScript ni du genre standard.

| Dossier de `domain` | Ce qu'il contient |
|---|---|
| `src/run/` | Ce que dit une exécution — une entrée de son journal, une ligne de ses traces, son état, ses codes de sortie, les dossiers où elle écrit, un message de la personne. Les paquets qui écrivent une exécution et ceux qui en lisent une le partagent, et aucun ne le redéclare. |
| `src/run-thread/` | La traduction de ce que dit une exécution en événements d'une session. Partagée de la même façon. |
| `src/session-life/` | La vie d'une session — ses états, les commandes que prend chaque état et de qui, les refus — avec le port de ce qui garde les sessions. `store` implémente ce port et porte les règles en cas d'accès concurrents. |
| `src/configuration-life/` | Le contrat des révisions de la configuration — une révision, la position du fichier de configuration par rapport à celle en vigueur, les refus — avec le port de ce qui les garde, qu'implémente `store`. |
| `src/knowledge-documents/` | Le contrat des documents téléversés dans les sources de connaissance — un document, les règles d'un téléversement, les refus — avec le port de ce qui les garde, qu'implémente `store`. |
| `src/sessions/thread/` | Ce que raconte un fil, lu une fois pour toutes les présentations : le repli des événements d'une session en étapes de son fil, et le regroupement de ces étapes en tours, derrière le point d'entrée que lit un navigateur. |

- **La configuration** d'une instance est gardée dans sa base sous forme de révisions. Les opérations qui les gardent alignées sur le fichier de configuration, `Configuration` d'`engine`, sont le seul endroit qui prend la configuration dans ce fichier, ou l'y écrit, pour une exécution, un serveur ou une commande. Le store n'y lit que le dossier d'état où se trouve sa base. Une exécution lit sa configuration par le port `ConfigurationSource`, et les présentations appellent les opérations.
- **Les documents des sources de connaissance** sont gardés dans la base de l'instance. Les opérations qui les concernent sont `KnowledgeDocuments` d'`engine`. Une exécution les écrit dans son dossier d'état, où les outils les lisent comme ils lisent un dossier du dépôt de test.
- **Le fil** n'est replié et regroupé que dans `domain`. La console et la conversation de la ligne de commande lui donnent chacune leurs mots — un `ScriptWording` — et dessinent ce qu'il renvoie ; aucune ne replie ni ne regroupe à nouveau.

### La console, la ligne de commande et le système de design

- **La console web** importe le contrat de l'API, `@open-qa-stack/domain/sessions` — les sessions, les problèmes, la configuration avec ses révisions, et les documents des sources de connaissance avec les règles d'un téléversement — et rien d'autre du domaine. Ce point d'entrée n'importe aucun module de Node.js, et la console est vérifiée avec les types d'un navigateur seulement. Une surcharge de la configuration de lint sur `apps/web/src/` refuse le point d'entrée principal du domaine.
- **La ligne de commande** atteint elle-même la base de l'instance. Son code est rangé selon ce qu'il fait : `arguments/`, `commands/`, `output/` pour ce qu'elle affiche, `sessions/`, `console/`, `project/`, `errors/` et `conversation/`.
- **La conversation** de la ligne de commande, `oqas` sans commande, vit dans `apps/cli/src/conversation/`. Son écran est une fonction d'un état que donne un seul reducer, et un seul composant détient cet état et appelle les opérations sur les sessions. Ink et ses compagnons sont importés là et nulle part ailleurs, test compris : la règle `open-qa-stack/confined-imports` les refuse ailleurs. On atteint le dossier par un seul import dynamique, fait à l'ouverture de la conversation : aucune autre commande ne charge ce qui la dessine. Ses couleurs, ses glyphes et ses règles de mise en page sont dans un seul module, `palette.ts`.
- **`@github/copilot-sdk`** n'est importé que sous `packages/harness/src/copilot/`, par l'implémentation du runtime des agents, et par aucun autre fichier, test compris.
- **Le système de design, `ui`,** contient les tokens de la console sur deux niveaux — les primitives, où chaque couleur est écrite, et les noms sémantiques que lisent les composants et les écrans — et ses composants, chacun un composant React et sa feuille de style, avec des classes préfixées `oq-`. Il n'importe que React et ne contient aucun texte à lui. Il est présenté dans un catalogue, Storybook, dont ses tests rendent, vérifient et mesurent chaque story pour l'accessibilité avec axe dans Chromium. La console dessine ses écrans avec lui ; voir [son catalogue](packages/ui/README.md).

### Les tests d'un paquet à l'autre

Les tests d'un paquet et ses `devDependencies` ne figurent pas dans le tableau : un test peut faire tourner un paquet avec ceux qui l'utilisent. Le paquet privé `testing` contient ce que les tests partagent — dont le dépôt de test et le modèle scripté d'une exécution, pour chaque hôte du moteur ; voir [sa page](packages/testing/README.md). Un test n'importe rien du dossier de test d'un autre paquet.

## Les commits

Un commit est prêt quand `pnpm check` passe dessus.

Son message suit les [Conventional Commits](https://www.conventionalcommits.org/) :

- un type parmi `feat`, `fix`, `docs`, `style`, `refactor`, `perf`, `test`, `build`, `ci`, `chore` et `revert` ;
- la portée entre parenthèses, quand il y en a une ;
- un sujet de 72 octets au plus, soit 72 caractères en ASCII.

Par exemple : `feat(check): scan the commits of a branch`.

Un commit est l'œuvre de son auteur : son message ne porte aucune mention `Co-authored-by` ni `Generated-by`.

Un changement a une branche, et une branche un changement. Ce que trouve une relecture ou l'intégration continue se corrige dans cette branche avant la fusion, pas par une rafale de commits de correction sur `main` après coup.

Une pull request est fusionnée par squash : ses commits deviennent un seul commit de `main`. Son sujet suit la convention et se termine par le numéro de la pull request, le tout dans les 72 octets, par exemple `feat(check): scan the commits of a branch (#12)`.

## Les conventions

- **Les noms du code restent en anglais.** Ce que nomme le code ne change pas avec la langue d'une personne : une clé de la configuration, un identifiant, un état, le code d'un refus.
- **Ce qu'une personne lit est un libellé traduit.** La console garde ses libellés dans `apps/web/src/i18n/` et la conversation de la ligne de commande dans `apps/cli/src/conversation/i18n/`, un fichier par langue, sous les mêmes clés.
- **La documentation** s'écrit en anglais et en français, au même chemin, comme le dit [écrire la documentation](writing-docs.md).
- **`.gitignore`** nomme ce que le projet produit lui-même. Les fichiers de vos propres outils, un éditeur, un assistant ou un système d'exploitation, sont exclus par votre `.gitignore` global, que nomme `git config --global core.excludesFile`.

## L'intégration continue

Le pipeline du dépôt vit dans `.github/workflows/`. Il tourne sur chaque pull request et sur chaque commit de `main` ; `ci` peut aussi être lancé à la main.

- **Les workflows qui vérifient un changement**, `ci` et `release`, ne font que lire le dépôt et ne publient rien : ils tournent donc de la même façon pour une pull request venue d'un fork. Leur unique secret, le jeton de l'analyse SonarCloud, n'atteint que cette étape, et l'étape est sautée quand le jeton est absent.
- **Les workflows qui écrivent** sont `cla` et `image`. `cla` commente une pull request et enregistre une signature, sur le code de `main` et jamais sur celui de la pull request. `image`, lancé à la main uniquement, publie l'image d'une instance.
- Chaque action qu'ils utilisent est épinglée sur un commit.

| Workflow | Job | Ce qu'il vérifie |
|---|---|---|
| `ci` | `static`, `tests (1/4)` à `tests (4/4)`, `own tests (check)`, puis `check` | Les étapes de `pnpm check` sur un clone propre, les tests en quatre parts et chaque paquet avec ses propres tests en même temps, chaque job sur sa propre machine, puis la fusion de leur couverture dans `check`, le job qui dit si les tests passent dans leur ensemble. Une pull request teste les paquets qu'elle touche depuis sa branche de base, avec la version de Node.js que nomme `.nvmrc`, les dépendances installées depuis le lockfile figé et le Chromium qu'épingle l'espace de travail, gardé en cache d'une exécution à l'autre. Puis, quand le jeton est là, l'analyse SonarCloud du code et de la couverture de toute la suite, configurée par `sonar-project.properties`. |
| `ci` | `hygiene` | `pnpm scan` sur chaque commit qu'apporte la pull request, pas seulement le dernier : le message de chacun, et les lignes qu'il ajoute. |
| `ci` | `image` | L'image d'une instance : construite, démarrée sur un dépôt de test vide, prête sur son contrôle de santé avec la console servie, étiquetée avec le commit dont elle est issue, et ne contenant que ce qui s'exécute. Elle n'est poussée nulle part. |
| `ci` | `advisories` | Aucune dépendance de production n'a de vulnérabilité connue de gravité modérée ou plus. |
| `release` | `candidate` | Lancé à la main pour une version : la vérification, l'analyse de tout l'historique, les avis de sécurité, puis l'archive tarball de chaque paquet, gardée comme artefact de l'exécution. Il ne publie rien et ne pose aucun tag. |
| `image` | `publish` | Lancé à la main uniquement, pour une version que le mainteneur nomme et confirme : construit l'image d'une instance et la publie dans le registre de l'organisation, sous `ghcr.io/open-qa-stack/test-management`. |
| `cla` | `cla` | Chaque auteur d'une pull request a signé l'[accord de licence de contributeur](../../../CLA.md) ; les signatures sont gardées dans la branche `cla-signatures`. Le mainteneur et les bots qui ouvrent les pull requests de dépendances en sont exemptés. |

Une pull request est fusionnée une fois que `check`, `hygiene`, `advisories`, `cla` et l'analyse SonarCloud sont au vert.

`.github/dependabot.yml` propose, chaque semaine, les mises à jour des dépendances épinglées et celles des actions, chaque type dans une seule pull request, pour que le pipeline ne tourne qu'une fois pour elles.

## Analyser avant de publier

`pnpm scan` cherche ce qui ne doit pas être publié, et ne modifie rien.

```sh
pnpm scan                # les fichiers de l'index
pnpm scan main..HEAD     # idem, plus les commits de la plage
pnpm scan --all          # idem, plus les commits de chaque branche et tag
```

- **Sans argument**, il cherche des secrets dans les fichiers de l'index.
- **Avec des plages de révisions**, telles que `git log` les lit, ou avec `--all` pour chaque branche et chaque tag, il analyse aussi les commits qu'elles sélectionnent : le message de chaque commit, selon les règles des [commits](#les-commits), et les lignes qu'il ajoute, à la recherche de secrets. Les lignes qu'ajoute une fusion sont celles que son auteur a écrites en plus de ce que git aurait fusionné tout seul, ce qui demande git 2.36 ou plus récent.

Ses règles reconnaissent un secret à son format :

| Règle | Ce qu'elle trouve |
|---|---|
| `private-key` | Une clé privée au format PEM. |
| `github-token` | Un jeton au format d'un jeton GitHub. |

Un résultat nomme le fichier, le commit quand il y en a un, et la règle, jamais le secret.

| Code de sortie | Signification |
|---|---|
| `0` | Rien trouvé. |
| `1` | Quelque chose trouvé. |
| `2` | Ses arguments ou une révision sont incorrects. |
