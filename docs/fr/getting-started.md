# Démarrer

[English](../en/getting-started.md) · **Français**

D'un dossier vide à des tests Playwright sur une branche, sur votre machine, sans écrire de configuration à la main.

<p align="center">
  <img src="../assets/fr/getting-started.svg" width="100%" alt="Quatre étapes : cloner et installer Open QA Stack ; lancer oqas, qui configure votre projet pas à pas ; demander des tests avec vos mots et regarder les agents travailler ; relire la branche et la fusionner, ou pas.">
</p>

## Installer

Open QA Stack se lance depuis un clone de ce dépôt, avec la version de Node.js que nomme `.nvmrc` et [pnpm](https://pnpm.io).

```sh
git clone https://github.com/open-qa-stack/test-management.git
cd test-management
pnpm install --frozen-lockfile
pnpm --filter @open-qa-stack/tools exec playwright-core install chromium
```

## Configurer votre projet

Vos tests vivent dans un dossier à eux, qui devient un dépôt git : un dossier vide convient. Lancez Open QA Stack dedans, dans un terminal ou dans votre navigateur :

```sh
alias oqas="node <clone>/apps/cli/src/main.ts --repository <dossier de tests>"
oqas            # dans un terminal
oqas --ui       # ou dans le navigateur, une fois la console construite : pnpm --dir <clone> build
```

L'un comme l'autre configure le projet pas à pas, en langage simple : vos applications et leurs adresses ; ce que les agents peuvent lire — le contrat d'une API, le code source, une base de données, des documents —, chacun testé à l'ajout ; le modèle, et sa clé, saisie sans être affichée. Il fait ensuite du dossier un projet Playwright, un dépôt git avec son premier commit quand il n'en était pas un, et garde la configuration dans la base du projet, `.oqas/oqas.db`. Les clés et chaînes de connexion que vous saisissez restent sur votre machine, hors du dépôt. Installez ensuite le projet Playwright une fois :

```sh
cd <dossier de tests> && npm install
```

La configuration se modifie ensuite dans la console — les applications, la connaissance et les réglages ont chacun leur écran — ou avec `oqas config`. `oqas config export` l'écrit dans `oqas.json`, une copie que vous pouvez commiter et qu'un pipeline reprend avec `oqas config import` : [`packages/domain/examples/lakeside-mutual/oqas.json`](../../packages/domain/examples/lakeside-mutual/oqas.json) en est un exemple complet.

## Demander des tests

Demandez ensuite des tests, avec vos mots :

```sh
oqas
```

`oqas` ouvre une conversation dans votre terminal : tapez ce qu'il faut tester — `search a customer and open their profile` — et appuyez sur Entrée. Les agents travaillent sous vos yeux : chaque phase, ce que fait chaque agent, chaque refus du harnais, puis le verdict de chaque test. Ce que vous tapez entre-temps leur est transmis, `/stop` les arrête, et `/help` liste le reste : [la commande](../../apps/cli/docs/oqas-command.md#the-conversation) dit tout, en anglais.

Les tests sont écrits sur une nouvelle branche locale du dépôt de tests. Rien n'est poussé : vous lisez la branche, et vous la fusionnez ou non.

Un script, ou un job de pipeline, demande la même chose sans terminal, et lit des lignes :

```sh
oqas --brief "search a customer and open their profile" --follow
```

La demande est une session, gardée avec son fil dans un fichier du dossier d'état de votre dépôt de tests, `.oqas/oqas.db`. Pendant qu'elle tourne, un autre terminal liste les sessions, en suit une, dit à ses agents qu'ils ont pris une mauvaise direction, ou l'arrête :

```sh
oqas sessions
oqas attach 9f3a1c2b --follow          # la fin de l'identifiant suffit
oqas say 9f3a1c2b "Search by last name only: the first name is not indexed."
oqas stop 9f3a1c2b
```

## Regarder les agents travailler

La ligne de commande seule n'a besoin de rien d'autre. Pour suivre les agents dans un navigateur, et y demander des tests, servez la console de votre dépôt de tests — ou tapez `/ui` dans la conversation, qui la sert depuis là :

```sh
pnpm --dir <clone> build      # une fois : construit la console
oqas --ui
```

Ouvrez l'adresse affichée, `http://127.0.0.1:6727`, et écrivez ce qu'il faut tester. Il n'y a ni base de données à installer ni serveur à démarrer à côté : la commande sert elle-même la console, sur le fichier qu'utilisent les autres commandes, `.oqas/oqas.db` dans le dossier d'état de votre dépôt de tests ; elle montre donc les sessions ouvertes depuis un terminal, comme un terminal montre celles ouvertes depuis la console.

La demande est une session : la commande la mène dans votre dépôt de tests comme le fait `oqas --brief`, et son fil se remplit pendant que les agents travaillent — ce que chacun pense, fait et rend, et chaque refus du harnais. Un message écrit sous le fil parvient à l'agent au travail, et une session peut être arrêtée depuis sa barre. Les tests sont écrits sur une nouvelle branche locale, comme en ligne de commande, et rien n'est poussé. Ctrl-C arrête la console.

La console mène une à une les sessions ouvertes par elle : la suivante attend son tour. Une session ouverte avec `oqas --brief` tourne dans son terminal ; n'en lancez qu'une à la fois par dépôt de tests. La console n'écoute que votre machine, et ne demande à personne qui il est : [la commande](../../apps/cli/docs/oqas-command.md#the-console) dit ce qu'elle sert, sur quel port, et comment elle s'arrête.

### Depuis une image de conteneur

Le dépôt construit la même console dans une image, sur l'image officielle de Playwright à la version que fixe l'espace de travail, qui exécute les tests du dépôt qu'on lui donne. Aucune image n'est encore publiée : construisez-la depuis le clone, puis lancez-la sur votre dépôt de tests.

```sh
docker build -t test-management <clone>
docker run --rm -p 127.0.0.1:6727:6727 -v "$PWD:/repository" test-management
```

La console est à `http://127.0.0.1:6727`. Dans le conteneur, elle écoute au-delà de la machine, pour que le port puisse être publié : publiez-le sur cette seule machine, comme ci-dessus, puisque la console ne demande à personne qui il est. L'état de l'instance reste dans `.oqas` du dossier monté ; les clés que vous saisissez y restent aussi, jamais dans l'image. L'image prend aussi les arguments d'`oqas` : `docker run --rm -it -v "$PWD:/repository" test-management --repository /repository` ouvre la conversation.

Une instance que plusieurs personnes partagent est un serveur qui reste, [l'API](../../apps/api/docs/running.md), qui sert la même console et peut garder sa base sur un serveur PostgreSQL : [la base de données](../../packages/store/docs/database.md#one-schema-two-databases) dit comment.

## Ce que contient ensuite le dépôt

Un projet Playwright qu'une équipe aurait monté à la main, et qui tourne sans Open QA Stack :

```
<dossier de tests>/
  playwright.config.ts  global-setup.ts  package.json  tsconfig.json  README.md
  apps/
    shared/
      fixtures.ts                      le test et l'expect qu'importe chaque test
    customer-management/
      pages/                           un page object par écran
        home.page.ts
        index.ts
      tests/
        customers/                     un dossier par domaine
          customer-search/             puis un par fonctionnalité
            search-customer.spec.ts
```

Chaque test porte les étiquettes de ce qu'il est : son niveau dans la pyramide des tests, son domaine, sa fonctionnalité, les applications sur lesquelles il agit, et s'il lit les données de l'environnement ou en écrit. `npm run test:smoke`, `npm run test:read-only` et `npx playwright test --grep @domain-<domaine>` les sélectionnent.

## Aller plus loin

La documentation de référence est en anglais.

- [La commande](../../apps/cli/docs/oqas-command.md) : chaque commande et option, ce que fait chaque étape, la sortie JSON, les codes de sortie.
- [La configuration](../../packages/domain/docs/configuration.md) : chaque clé de la configuration, telle que l'écrit `oqas.json` ; [son schéma](../../packages/domain/schema/oqas.schema.json) fait référence.
- [La charte de test](../../packages/harness/docs/test-charter.md) : les règles auxquelles chaque test généré est tenu.
- [La conception des tests](../../packages/agents/docs/designer.md) : les agents, ce que vérifie le harnais, ce qu'il refuse.
- [Toute la documentation](../en/README.md), par ce que vous voulez faire.
