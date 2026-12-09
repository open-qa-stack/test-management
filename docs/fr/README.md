<h1 align="center">Open QA Stack</h1>

<p align="center"><a href="../../README.md">English</a> · <strong>Français</strong></p>

<p align="center"><strong>Des campagnes de tests Playwright, rédigées par des agents et décidées par des personnes.</strong></p>

<p align="center">
  La suite QA open source qui transforme ce que vous savez de vos applications en tests de bout en bout dignes de confiance.<br>
  Les agents font le travail. Un harnais les tient aux preuves. Votre équipe garde la décision.
</p>

<p align="center">
  <a href="https://github.com/open-qa-stack/test-management/actions/workflows/ci.yml"><img alt="CI" src="https://img.shields.io/github/actions/workflow/status/open-qa-stack/test-management/ci.yml?branch=main&label=ci&style=flat-square"></a>
  <a href="../../LICENSE"><img alt="Licence" src="https://img.shields.io/badge/license-Apache--2.0-2458d6?style=flat-square"></a>
  <a href="https://playwright.dev"><img alt="Construit sur Playwright" src="https://img.shields.io/badge/built%20on-Playwright-2458d6?style=flat-square"></a>
</p>

<p align="center">
  <a href="getting-started.md">Démarrer</a> ·
  <a href="why-open-qa-stack.md">Pourquoi Open QA Stack</a> ·
  <a href="#documentation">Documentation</a> ·
  <a href="../../packages/domain/docs/configuration.md">Configuration</a> ·
  <a href="../../apps/cli/docs/oqas-command.md">La commande</a> ·
  <a href="../../CONTRIBUTING.md">Contribuer</a>
</p>

---

## Le test est le goulot d'étranglement. Les agents seuls ne le règlent pas.

Les logiciels sortent plus vite qu'on ne peut les tester. Les tests de bout en bout automatisés sont lents à écrire, coûteux à maintenir, et c'est la première chose qu'une équipe abandonne sous pression.

Un agent d'IA écrit des tests en quelques minutes — des tests qui passent. Des localisateurs devinés, des assertions affaiblies jusqu'à ce qu'elles tiennent, le même parcours cinq fois sous cinq noms. Une suite dont personne ne peut répondre est un risque, pas un actif.

Une plateforme pilotée par intention garde un modèle dans la boucle à chaque exécution : chaque exécution coûte des jetons, deux exécutions peuvent ne pas faire la même chose, une étape qui se répare seule peut masquer une régression, et les tests vivent dans son format.

**Open QA Stack vous donne la vitesse des agents avec la rigueur d'une équipe QA.** Les agents écrivent le code une fois, un harnais le vérifie contre ce qui a vraiment été vu, des personnes décident — et ce qui tourne dans votre pipeline, c'est du Playwright, sans modèle.

| | Agent de code avec un navigateur | Plateforme pilotée par intention | **Open QA Stack** |
|---|---|---|---|
| Vérifié avant qu'un test soit gardé | par l'agent lui-même | par la plateforme | **par un harnais, sur preuves, puis par une personne** |
| Ce qui tourne dans votre pipeline | Playwright | la plateforme, avec un modèle | **Playwright, sans modèle** |
| Doublons, données laissées derrière | fréquents | fréquents | **écartés, nettoyées, suivies** |
| Une régression masquée par l'auto-réparation | non | possible | **non : une réparation est relue** |
| Des tests à vous, que vous gardez si vous partez | oui | non | **oui** |

La comparaison complète, et quand une autre voie convient mieux : [Pourquoi Open QA Stack](why-open-qa-stack.md).

## Comment ça marche

<p align="center">
  <img src="../assets/fr/how-it-works.svg" width="100%" alt="Fonctionnement d'Open QA Stack : ce que vous savez de vos applications et votre demande alimentent une boucle d'agents — planifier, écrire, exécuter, relire — qui tourne une fois par niveau de la pyramide des tests : smoke, fonctionnel, métier, inter-applications, bout en bout, visuel. Un harnais au centre de la boucle accepte sur preuves et refuse le reste. La boucle donne un projet Playwright qui vous appartient : tests, page objects et un verdict par test.">
</p>

Des agents spécialisés travaillent à tour de rôle, niveau par niveau : smoke, fonctionnel et métier par défaut, inter-applications et bout en bout quand vous les demandez, puis visuel. Chaque niveau s'appuie sur les tests du précédent. À chaque étape, un harnais vérifie ce que les agents soumettent contre ce qui a vraiment été vu dans votre application — et refuse le reste.

## Le flux complet

<p align="center">
  <img src="../assets/fr/whole-flow.svg" width="100%" alt="Le flux complet d'Open QA Stack : ce que vous savez de vos applications, votre demande et la mémoire des agents entrent. Les agents cartographient chaque source une fois. Puis, niveau par niveau, un planificateur explore l'application, un relecteur de plan écarte ce qui est déjà testé, un rédacteur écrit et exécute chaque test Playwright, et deux relecteurs le vérifient, dans un harnais qui accepte sur preuves. Le résultat est un projet Playwright dans votre dépôt, sur une branche. Des personnes relisent chaque test, signalent les anomalies et lancent des campagnes ; une correction retourne au rédacteur et peut devenir une consigne dans la mémoire.">
</p>

D'abord, les agents cartographient ce que vous savez : chaque source une fois, gardée jusqu'à ce qu'elle change, regroupée par domaine métier. Ensuite, pour chaque niveau, un planificateur explore votre application et propose des scénarios, un relecteur écarte ce qui est déjà testé, un rédacteur écrit chaque test Playwright et l'exécute, et deux autres relecteurs le vérifient, contre son plan et pour la qualité du code.

Puis votre équipe décide. Chaque test attend sa relecture : le valider, l'écarter, ou demander une correction, que le rédacteur fait. Une correction peut être gardée comme consigne que les agents lisent avant chaque tâche.

Chaque étape, chaque agent et chaque règle du harnais : [Au cœur d'une session](how-it-works.md).

## Voir les agents travailler

<p align="center">
  <img src="../assets/console-session.png" width="100%" alt="La console d'Open QA Stack qui suit une session en direct : le planificateur, une ligne par action avec sa durée, deux refus du harnais, dont un avec son code, et sous le fil le champ pour parler aux agents.">
</p>

La console montre les agents au travail, en direct : ce que chacun pense, ce qu'il dit aux autres, ce qu'il fait, et chaque fois que le harnais dit non — avec la raison. Rien n'y est une donnée d'exemple : elle suit les sessions de votre dépôt de tests événement par événement, on peut parler à une session, la mettre en pause, l'arrêter ou lui faire sauter une étape, et rejouer pas à pas une session terminée. `oqas --ui` suffit pour l'ouvrir. À côté des agents, la console tient la découverte de vos domaines, un navigateur que vous pilotez et enregistrez, les tests à relire, vos tests et les blocs qui les composent, leurs exécutions, campagnes et planifications, les anomalies, la mémoire des agents, et vos applications avec ce qu'on en sait.

## Ce que vous obtenez

- **Une couverture qui suit votre pyramide des tests.** De « l'application répond » aux parcours qui traversent plusieurs applications et à la régression visuelle — chaque niveau planifié par un agent qui ne fait que cela.
- **Une preuve derrière chaque test.** Un localisateur vient d'un écran qui a été ouvert, une valeur attendue d'une source qui l'a renvoyée. Chaque test est exécuté avant d'être gardé, et vous obtenez un verdict par test.
- **Ni doublons ni bruit.** Un scénario qui vérifie ce qu'un test existant vérifie déjà est écarté, avec la raison. Votre suite grandit de ce qui est nouveau.
- **Des tests à vous.** Un projet Playwright standard dans votre propre dépôt git : page objects, fixtures, étiquettes par niveau et par domaine. Il tourne sans Open QA Stack. Aucun enfermement.
- **Sûr sur vos environnements.** Il tourne sur votre machine, contre votre environnement de test. Un test qui modifie des données existantes les remet en place, même quand il échoue. Rien n'est poussé : chaque exécution est une branche que votre équipe relit.
- **Vos règles.** Votre pyramide, votre architecture, votre charte de test. Open source, sous Apache-2.0.

## Les personnes décident

Rien de ce qu'un agent produit n'est pris sur parole, et rien n'est jeté. Un scénario écarté, un test qui échoue, une demande que votre application ne permet pas : chacun est gardé avec qui a décidé, pourquoi et quand. Votre équipe lit une branche, un plan et un verdict — et fusionne, ou pas.

## Essayer

```sh
git clone https://github.com/open-qa-stack/test-management.git && cd test-management
pnpm install --frozen-lockfile
pnpm --filter @open-qa-stack/tools exec playwright-core install chromium
alias oqas="node $PWD/apps/cli/src/main.ts --repository <votre dossier de tests>"
oqas                                                     # configurer le projet, puis demander des tests, avec vos mots
```

`oqas` configure le projet pas à pas, en langage simple — vos applications, ce que les agents peuvent lire, le modèle et sa clé, saisie sans être affichée — et fait du dossier un projet Playwright. Ensuite vous tapez ce que vous voulez tester — `search a customer and open their profile` — et vous regardez les agents travailler. Open QA Stack se lance depuis un clone de ce dépôt, contre un environnement de test, avec un modèle que vous apportez. [Démarrer](getting-started.md) vous mène d'un dossier vide à des tests sur une branche.

Pour suivre les agents dans un navigateur, construisez la console une fois avec `pnpm build`, lancez `oqas --ui` et ouvrez l'adresse affichée : [la console](../../apps/web/README.md), servie par la commande elle-même, sans base de données à installer ni serveur à démarrer. Une instance à partager est un serveur qui reste, et peut garder sa base sur un serveur PostgreSQL.

## Documentation

- [Pourquoi Open QA Stack](why-open-qa-stack.md) — ce qu'il fait qu'un agent de code avec un navigateur, une plateforme pilotée par intention ou des tests écrits à la main ne font pas, et quand une autre voie convient mieux.
- [Au cœur d'une session](how-it-works.md) — chaque étape, chaque agent, et ce que décident les personnes.
- [Démarrer](getting-started.md) — d'un dossier vide à des tests Playwright sur une branche.

La documentation de référence — la commande, la configuration, les agents, le harnais, l'API — est en anglais : [toute la documentation](../en/README.md).

## Contribuer

Lisez d'abord [CONTRIBUTING.md](../../CONTRIBUTING.md). `pnpm check` dit si un commit peut être livré : vérification des types, lint, format, build, directives de couverture, secrets, tests à couverture complète, et tests des règles de lint. Les contributions sont acceptées sous l'[accord de licence des contributeurs](../../CLA.md) : vous gardez vos droits d'auteur, le projet garde une base juridique unique.

## Licence

Open QA Stack est distribué sous la [licence Apache, version 2.0](../../LICENSE) (`Apache-2.0`).

Copyright 2026 Quentin Joly et les contributeurs d'Open QA Stack.
