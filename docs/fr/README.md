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
  <a href="contributing/README.md">Contribuer</a>
</p>

---

## Pourquoi

Un agent de code écrit vite des tests, mais il est seul juge de son travail : localisateurs devinés, assertions affaiblies, doublons. Une plateforme pilotée par intention garde un modèle dans chaque exécution. **Avec Open QA Stack, des agents écrivent du Playwright une fois, un harnais le vérifie sur preuves, et des personnes décident.**

<p align="center">
  <img src="../assets/fr/three-roads.svg" width="100%" alt="Une comparaison entre un agent de code avec un navigateur, une plateforme pilotée par intention, des tests écrits à la main et Open QA Stack sur sept points : rapide à écrire, vérifié sur preuves avant qu'un test soit gardé, tourne dans votre pipeline sans modèle, aucune régression masquée par l'auto-réparation, ni doublons ni données laissées, des tests à vous, et la raison de chaque test gardée. Seul Open QA Stack coche les sept.">
</p>

[La comparaison complète](why-open-qa-stack.md)

## Comment ça marche

<p align="center">
  <img src="../assets/fr/how-it-works.svg" width="100%" alt="Fonctionnement d'Open QA Stack : ce que vous savez de vos applications et votre demande alimentent une boucle d'agents — planifier, écrire, exécuter, relire — qui tourne une fois par niveau de la pyramide des tests : smoke, fonctionnel, métier, inter-applications, bout en bout, visuel. Un harnais au centre de la boucle accepte sur preuves et refuse le reste. La boucle donne un projet Playwright qui vous appartient : tests, page objects et un verdict par test.">
</p>

Une boucle d'agents spécialisés par niveau de votre pyramide des tests. Un harnais refuse tout ce qui n'a pas vraiment été vu dans votre application. [Au cœur d'une session](how-it-works.md)

## Voir les agents travailler

<p align="center">
  <picture>
    <source media="(prefers-reduced-motion: reduce)" srcset="../assets/console-session.png">
    <img src="../assets/console-session.gif" width="100%" alt="La console d'Open QA Stack qui suit une session en direct : vous écrivez quoi tester, les agents se préparent, le planificateur propose un scénario, deux relecteurs le vérifient et le rédacteur garde un test Playwright qui passe.">
  </picture>
</p>

En direct, dans votre navigateur ou votre terminal : ce que fait chaque agent, chaque refus et sa raison. Parlez-leur, mettez-les en pause, arrêtez-les.

## Ce que vous obtenez

- **Une preuve derrière chaque test** : exécuté avant d'être gardé, avec un verdict.
- **Pas de doublons** : ce qui est déjà testé est écarté, avec la raison.
- **Des données propres** : un test qui écrit remet tout en place, même en échec.
- **Des tests à vous** : un projet Playwright standard dans votre git, sans enfermement.
- **Votre équipe décide** : chaque exécution est une branche à relire ; rien n'est poussé.
- **Open source** : Apache-2.0, sur votre machine, avec le modèle que vous apportez.

## Essayer

```sh
git clone https://github.com/open-qa-stack/test-management.git && cd test-management
pnpm install --frozen-lockfile
pnpm --filter @open-qa-stack/tools exec playwright-core install chromium
alias oqas="node $PWD/apps/cli/src/main.ts --repository <votre dossier de tests>"
oqas                     # configurer le projet, puis demander des tests, avec vos mots
```

[Démarrer](getting-started.md) · [Documentation](#documentation) · [Contribuer](contributing/README.md)

## Documentation

Tout Open QA Stack, de votre premier test à l'intérieur du moteur. Nouveau ici ? Lisez les trois premières pages dans l'ordre.

### Découvrir

- [Pourquoi Open QA Stack](why-open-qa-stack.md) — ce qu'il fait qu'un agent de code, une plateforme pilotée par intention ou des tests écrits à la main ne font pas.
- [Au cœur d'une session](how-it-works.md) — chaque étape, chaque agent, et ce que décident les personnes.
- [Démarrer](getting-started.md) — d'un dossier vide à des tests Playwright sur une branche.

### Utiliser

- [La commande `oqas`](use/command.md) — chaque commande et option, la conversation, les codes de sortie.
- [La configuration](use/configuration.md) — chaque clé d'`oqas.json`, avec [son schéma](../../packages/domain/schema/oqas.schema.json).
- [La charte de test](use/test-charter.md) — les règles que suit chaque test généré, et comment les régler.

### Les agents

- [La conception des tests](agents/designer.md) — le plan, l'écriture, les relectures, et [chaque refus du harnais](agents/designer.md#refus).
- [La cartographie d'une application](agents/cartographer.md) — et ce qui en sort : [la base de connaissances](agents/knowledge-base.md), [les fiches de source](agents/source-card.md), [les manifestes de source](agents/source-manifest.md).
- Les outils qu'ils appellent : [le navigateur](agents/browser-tools.md), [les API](agents/api-tools.md), [les sources de connaissance](agents/knowledge-tools.md).

### L'API d'une instance

[Vue d'ensemble](api/README.md) · [La lancer](api/running.md) · [Sessions](api/sessions.md) · [Configuration](api/configuration.md) · [Connaissances](api/knowledge.md) · [Tests](api/tests.md) · [Exécutions](api/executions.md) · [Anomalies](api/defects.md) · [Campagnes](api/campaigns.md) · [Planifications](api/schedules.md) · [Blocs](api/blocks.md) · [Mémoire](api/memory.md) · [Navigateurs](api/browsers.md) · [Base de données](api/database.md)

### Contribuer

- [Le guide du contributeur](contributing/README.md) — installer, vérifier un changement, conventions.
- [Écrire la documentation](contributing/writing-docs.md) — où va une page et comment elle se lit, dans les deux langues.
- Dans le code : [le moteur](contributing/engine.md), [la console](contributing/console.md), [la base de données](contributing/database.md), [le runtime des agents](contributing/agent-runtime.md), [l'exécution des tests](contributing/pinned-run.md), [le format des enregistrements](contributing/recording-format.md).
- Les paquets : [domain](contributing/packages/domain/README.md), [engine](contributing/packages/engine/README.md), [agents](contributing/packages/agents/README.md), [harness](contributing/packages/harness/README.md), [tools](contributing/packages/tools/README.md), [store](contributing/packages/store/README.md), [ui](contributing/packages/ui/README.md), [testing](contributing/packages/testing/README.md), [check](contributing/packages/check/README.md), [cli](contributing/packages/cli/README.md).

## Licence

[Apache-2.0](../../LICENSE). Copyright 2026 Quentin Joly et les contributeurs d'Open QA Stack.
