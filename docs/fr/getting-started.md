# Démarrer

[English](../en/getting-started.md) · **Français**

Cette page vous mène d'un dossier vide à des tests Playwright sur une branche, sur votre propre machine. Vous n'écrivez jamais de configuration à la main : Open QA Stack vous demande ce dont il a besoin, pas à pas.

<p align="center">
  <img src="../assets/fr/getting-started.svg" width="100%" alt="Quatre étapes : cloner et installer Open QA Stack ; lancer oqas, qui configure votre projet pas à pas ; demander des tests avec vos mots et regarder les agents travailler ; relire la branche et la fusionner, ou pas.">
</p>

## Installer

Open QA Stack se lance depuis un clone de ce dépôt. Il vous faut la version de Node.js indiquée dans `.nvmrc`, et [pnpm](https://pnpm.io).

```sh
git clone https://github.com/open-qa-stack/test-management.git
cd test-management
pnpm install --frozen-lockfile
pnpm --filter @open-qa-stack/tools exec playwright-core install chromium
```

## Configurer votre projet

Vos tests vivent dans un dossier à eux, qui devient un dépôt git. Un dossier vide convient. Lancez Open QA Stack dedans, dans un terminal ou dans votre navigateur :

```sh
alias oqas="node <clone>/apps/cli/src/main.ts --repository <dossier de tests>"
oqas            # dans un terminal
oqas --ui       # ou dans le navigateur, une fois la console construite : pnpm --dir <clone> build
```

Dans les deux cas, il configure le projet pas à pas, en langage simple. Il vous demande :

- **vos applications** et leurs adresses ;
- **ce que les agents peuvent lire** : le contrat d'une API, le code source, une base de données, des documents. Chacun est testé dès que vous l'ajoutez ;
- **le modèle**, et sa clé, que vous saisissez sans qu'elle s'affiche.

Il fait ensuite du dossier un projet Playwright. Si le dossier n'était pas encore un dépôt git, il le devient, avec un premier commit. La configuration est gardée dans la base du projet, `.oqas/oqas.db`. Les clés et chaînes de connexion que vous saisissez restent sur votre machine, hors du dépôt.

Installez une fois le projet Playwright :

```sh
cd <dossier de tests> && npm install
```

### Modifier la configuration ensuite

- **Dans la console** : les applications, la connaissance et les réglages ont chacun leur écran.
- **Dans le terminal** : avec `oqas config`.
- **Dans un pipeline** : `oqas config export` écrit la configuration dans `oqas.json`, une copie que vous pouvez commiter. Un pipeline la charge avec `oqas config import`. Pour un exemple complet, voyez [`packages/domain/examples/lakeside-mutual/oqas.json`](../../packages/domain/examples/lakeside-mutual/oqas.json).

## Demander des tests

Lancez `oqas` :

```sh
oqas
```

Une conversation s'ouvre dans votre terminal. Tapez ce qu'il faut tester, par exemple `search a customer and open their profile`, et appuyez sur Entrée.

Les agents travaillent alors sous vos yeux. Vous voyez chaque phase, ce que fait chaque agent, chaque refus du harnais (la couche qui vérifie le travail des agents), et enfin le verdict de chaque test. Pendant qu'ils travaillent :

- ce que vous tapez leur est transmis ;
- `/stop` les arrête ;
- `/help` liste le reste. [La commande](use/command.md#la-conversation) dit tout.

Les tests sont écrits sur une nouvelle branche locale du dépôt de tests. Rien n'est poussé : vous lisez la branche, et vous décidez de la fusionner ou non.

### Depuis un script ou un pipeline

Un script, ou un job de pipeline, peut demander la même chose sans terminal et lire la sortie ligne à ligne :

```sh
oqas --brief "search a customer and open their profile" --follow
```

### Suivre une session depuis un autre terminal

Chaque demande est une **session**. Elle est gardée, avec son fil, dans un fichier du dossier d'état de votre dépôt de tests, `.oqas/oqas.db`. Pendant qu'une session tourne, un autre terminal peut lister les sessions, en suivre une, dire à ses agents qu'ils ont pris une mauvaise direction, ou l'arrêter :

```sh
oqas sessions
oqas attach 9f3a1c2b --follow          # la fin de l'identifiant suffit
oqas say 9f3a1c2b "Search by last name only: the first name is not indexed."
oqas stop 9f3a1c2b
```

## Regarder les agents travailler

La ligne de commande n'a besoin de rien d'autre. Si vous préférez suivre les agents dans un navigateur, et y demander des tests, servez la console de votre dépôt de tests. Vous pouvez aussi taper `/ui` dans la conversation, qui la sert depuis là.

```sh
pnpm --dir <clone> build      # une fois : construit la console
oqas --ui
```

Ouvrez l'adresse affichée, `http://127.0.0.1:6727`, et écrivez ce qu'il faut tester.

Il n'y a ni base de données à installer ni serveur à part à démarrer. La commande sert elle-même la console, sur le fichier qu'utilisent les autres commandes : `.oqas/oqas.db` dans le dossier d'état de votre dépôt de tests. La console montre donc les sessions ouvertes depuis un terminal, et un terminal montre celles ouvertes depuis la console.

### Ce que vous voyez dans la console

- Votre demande devient une session. La commande la mène dans votre dépôt de tests, comme le fait `oqas --brief`.
- Son fil se remplit pendant que les agents travaillent : ce que chacun pense, fait et rend, et chaque refus du harnais.
- Un message écrit sous le fil parvient à l'agent au travail.
- Vous pouvez arrêter une session depuis sa barre.
- Les tests sont écrits sur une nouvelle branche locale, comme en ligne de commande, et rien n'est poussé.
- Ctrl-C arrête la console.

### Une session à la fois

La console mène une à une les sessions ouvertes par elle : la suivante attend son tour. Une session ouverte avec `oqas --brief` tourne dans son propre terminal. N'en lancez qu'une à la fois sur un même dépôt de tests.

La console n'écoute que votre machine, et ne demande à personne qui il est. [La commande](use/command.md#la-console) dit ce qu'elle sert, sur quel port, et comment elle s'arrête.

### Depuis une image de conteneur

Le dépôt construit la même console dans une image. Elle repose sur l'image officielle de Playwright, à la version que fixe l'espace de travail, et exécute les tests du dépôt que vous lui donnez. Aucune image n'est encore publiée : construisez-la depuis le clone, puis lancez-la sur votre dépôt de tests.

```sh
docker build -t test-management <clone>
docker run --rm -p 127.0.0.1:6727:6727 -v "$PWD:/repository" test-management
```

La console est à `http://127.0.0.1:6727`.

- Dans le conteneur, la console écoute au-delà de la machine, pour que le port puisse être publié. Publiez-le sur cette seule machine, comme ci-dessus, puisque la console ne demande à personne qui il est.
- L'état de l'instance reste dans `.oqas` du dossier monté. Les clés que vous saisissez y restent aussi, jamais dans l'image.
- L'image prend aussi les arguments d'`oqas`. Ceci ouvre la conversation : `docker run --rm -it -v "$PWD:/repository" test-management --repository /repository`.

### Partagée entre plusieurs personnes

Une instance que plusieurs personnes partagent est un serveur qui reste en place : [l'API](api/running.md). Elle sert la même console et peut garder sa base sur un serveur PostgreSQL ; [la base de données](contributing/database.md#un-schéma-deux-bases) dit comment.

## Ce que contient ensuite le dépôt

Un projet Playwright, tel qu'une équipe l'aurait monté à la main. Il tourne sans Open QA Stack :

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

Chaque test porte des étiquettes qui disent ce qu'il est :

- son niveau dans la pyramide des tests ;
- son domaine ;
- sa fonctionnalité ;
- les applications sur lesquelles il agit ;
- s'il ne fait que lire les données de l'environnement ou s'il en écrit.

Elles servent à sélectionner les tests : `npm run test:smoke`, `npm run test:read-only`, ou `npx playwright test --grep @domain-<domaine>`.

## Aller plus loin

- [La commande](use/command.md) : chaque commande et option, ce que fait chaque étape, la sortie JSON, les codes de sortie.
- [La configuration](use/configuration.md) : chaque clé de la configuration, telle que l'écrit `oqas.json`. [Son schéma](../../packages/domain/schema/oqas.schema.json) fait référence.
- [La charte de test](use/test-charter.md) : les règles auxquelles chaque test généré est tenu.
- [La conception des tests](agents/designer.md) : les agents, ce que vérifie le harnais, ce qu'il refuse.
- [Toute la documentation](README.md), classée par ce que vous voulez faire.
