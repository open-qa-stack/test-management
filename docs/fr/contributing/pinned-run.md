# Exécuter les tests

[English](../../en/contributing/pinned-run.md) · **Français**

`PinnedRun` exécute des fichiers de tests d'un dépôt de tests avec le vrai runner Playwright, sur la machine, à la version de `@playwright/test` que verrouille le dépôt. Il donne ensuite un verdict pour chaque test, lu dans le JSON du reporter. Aucun conteneur n'est nécessaire.

```ts
const outcome = await new PinnedRun({ config, environment: "local", repositoryRoot, tests }).run();
// outcome.result.tests: [{ id, verdict, reason }, …]
```

## La version

La version est celle de `@playwright/test` qu'installe `package-lock.json`, pas la plage que déclare `package.json`. Aucune version de Playwright n'est écrite dans le harnais.

1. Les dépendances sont installées depuis le lockfile avec `npm ci`.
2. Les navigateurs de cette version sont installés avec `playwright install chromium`.
3. La version alors installée doit être exactement celle verrouillée.

Une exécution à qui l'on donne la préparation, `preparation`, d'une autre, comme celle des essais, ne réinstalle rien.

## Les étapes

Chaque étape est une commande lancée sans shell, dans le dépôt de tests.

Son environnement contient `OQAS_ENVIRONMENT`, l'adresse de base de chaque application et les variables des comptes de test, plus seulement les variables du processus dont npm, le runner et les navigateurs ont besoin. Aucune clé de modèle ni chaîne de connexion n'atteint les tests.

1. **Installer** les dépendances depuis le lockfile.
2. **Installer les navigateurs** de la version verrouillée.
3. **Vérifier la version** installée par rapport à celle verrouillée.
4. **Lister** les fichiers donnés avec `playwright test --list --reporter=json` : ce sont les tests listés.
5. **Vérifier les adresses** : chaque adresse des applications de l'environnement, interface et API, est appelée telle que déclarée. Elle répond quand une réponse HTTP quelconque arrive dans le délai, quel que soit son statut.
6. **Exécuter** les fichiers donnés avec `playwright test --reporter=json`. Le JSON et ce que laisse le runner, traces et captures d'écran, sont écrits dans le dossier de l'exécution. Voir [les tests qui écrivent des données](#les-tests-qui-écrivent-des-données).
7. **Vérifier à nouveau** les adresses déclarées vers lesquelles des tests en échec ont rencontré une erreur réseau.

Quand une étape échoue avant l'exécution :

- Si le lockfile ne peut pas être lu, si les dépendances ou les navigateurs ne peuvent pas être installés, si les versions diffèrent, si la liste échoue ou si les adresses ne peuvent pas être vérifiées, aucun test ne tourne, et chaque fichier donné reçoit `not_run` avec la raison.
- Si une adresse ne répond pas avant l'exécution, aucun test ne tourne, et chaque test listé reçoit `blocked` avec l'adresse.

### Les tests qui écrivent des données

Les tests étiquetés `@data-write` tournent après les autres, un à la fois, pour qu'aucun test ne lise des données qu'un autre modifie au même moment :

| Passe | Options de la commande | Dossier des résultats |
|---|---|---|
| 1. Les tests qui lisent, côte à côte | `--grep-invert=@data-write` | `test-results` |
| 2. Les tests qui écrivent, un à la fois | `--grep=@data-write --workers=1` | `test-results-writes` |

Les deux rapports forment un seul `report.json`, et la progression compte les tests des deux passes. Une exécution d'une seule sorte de tests se fait en une passe.

## La base du dépôt de tests

`testRepositoryBase(version)` donne les fichiers dont les tests ont besoin pour tourner :

- un `package.json` avec `@playwright/test` à cette version exacte ;
- un `playwright.config.ts`.

Le lockfile en est tiré avec `npm install`.

La configuration déclare, pour chaque application de `oqas.json` :

| Projet | Tests | Adresse de base |
|---|---|---|
| `<application>` | `<appsDir>/<application>/<testsDir>`, sauf son dossier `api` | Voir ci-dessous. |
| `<application>-api` | Les tests de ce dossier `api` | L'adresse de sa première API. |
| `<application>-journeys` | Les parcours entre applications qui commencent par elle, dans `<journeysDir>/<application>` | La même que `<application>`. |

Comment cela fonctionne :

- Le runner nomme un parcours depuis le dossier des applications, sous la forme `../<journeysDir>/…`. Son chemin dans le dépôt est ce nom mis à plat.
- Ce que le runner laisse d'une exécution, traces et captures des échecs, va dans `<stateDir>/test-results`, hors des fichiers suivis.
- La configuration n'importe que `@playwright/test` et des modules de Node.js.
- Chaque projet prend son adresse de base dans `OQAS_BASE_URL_<APPLICATION>` (voir `baseUrlVariable`), que fixe l'exécution. Sinon, il la prend dans `oqas.json` : l'interface de l'environnement `OQAS_ENVIRONMENT`, ou sa première API pour une application sans interface.
- La configuration fixe ensuite `OQAS_BASE_URL_<APPLICATION>` à cette adresse quand l'exécution ne l'a pas fait, pour qu'un parcours trouve chaque application qu'il traverse quand les tests sont lancés à la main.

## Les verdicts

Les verdicts sont donnés par `testVerdicts`, une fonction pure du domaine, à partir des statuts du reporter.

- Dans le doute, un test est `indeterminate`, jamais `passed`.
- Le code de sortie du runner est consigné, jamais lu comme un verdict.
- Ce sont les verdicts d'une exécution qui conçoit des tests, et qui se demande si l'on peut se fier à chaque test : un test passé seulement à une nouvelle tentative est `indeterminate`. Les exécutions de tests lancées ensuite, et les campagnes, montrent plutôt ce que le runner a rapporté, où un tel test est `flaky`.

| Reporter | Verdict |
|---|---|
| `expected`, avec des tentatives toutes réussies | `passed` |
| `expected`, sans tentative, ou avec une tentative qui n'a pas réussi | `indeterminate` |
| `unexpected` | `failed`, avec la première ligne de sa première erreur |
| `unexpected`, sur une erreur réseau vers une adresse déclarée que la vérification après l'exécution trouve injoignable | `blocked` |
| `unexpected`, sur une erreur réseau vers une adresse déclarée qui répond après l'exécution, ou que la vérification n'a pas pu confirmer | `indeterminate` |
| `skipped`, pour une raison que donne son `test.skip` ou `test.fixme` | `skipped`, avec la raison |
| `skipped`, sans raison, comme après un échec dans une série | `indeterminate` |
| `flaky`, une tentative `interrupted`, ou un test marqué comme devant échouer | `indeterminate` |
| listé, mais absent du JSON | `not_run` |
| tout test, quand le JSON manque, est vide ou illisible | `indeterminate`, et la sortie du runner est conservée |

Une erreur réseau est une connexion que le navigateur ou Node.js n'a pas pu établir (`net::ERR_CONNECTION_REFUSED`, `ECONNREFUSED`…). Une erreur HTTP renvoyée par le serveur, ou une navigation interrompue, n'en est pas une.

## Le résultat

Le résultat est écrit dans `<stateDir>/runs/run-<date>.json`. Il contient :

- chaque test avec son identifiant, son verdict et sa raison ;
- la version de Playwright ;
- les adresses vérifiées ;
- le code de sortie du runner ;
- le chemin du JSON brut dans `<stateDir>/runs/run-<date>/`, ou de la sortie du runner quand le JSON n'a pas pu être lu.

Rien n'est commité ni poussé.

## Essayer un test pendant son écriture

`TrialRunner` implémente `TestRunner` pour le concepteur : il essaie un fichier de tests à la fois.

- L'exécution est préparée une fois, au premier essai. Les essais tournent un à la fois.
- Le fichier est écrit à son chemin le temps de son exécution, puis supprimé. Son rapport et ses traces restent dans son dossier de `<stateDir>/trials/`.
- Un fichier déjà présent à ce chemin n'est pas écrasé : l'essai le signale.

Un essai donne chaque test du fichier avec son verdict. Pour un test qui n'est pas passé, il donne aussi :

- chaque erreur de sa dernière tentative ;
- l'étape en échec ;
- le chemin de sa trace, relatif au dépôt de tests ;
- l'instantané de la page au moment de l'échec : le bloc YAML du contexte que le runner joint à l'erreur sous `error-context`, quand il en a joint un.

Comparaisons visuelles : les références qui manquent à une comparaison visuelle sont créées à la première exécution (`--update-snapshots=missing`). Le fichier tourne ensuite à nouveau contre elles, et elles sont données avec l'essai, puis retirées du dossier, pour être écrites avec le test. Un dossier de références déjà présent est laissé tel quel.

## Les commandes

Les commandes passent par `CommandRunner`, une interface du domaine. `LocalRunner` les lance sur la machine, dans le dépôt de tests, avec l'environnement du processus. Les tests du harnais en donnent un autre, pour n'installer ni n'exécuter quoi que ce soit.
