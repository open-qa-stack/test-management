# Navigateurs

[English](../../en/api/browsers.md) · **Français**

Depuis la console, une personne peut piloter un navigateur qui tourne sur l'instance. Playwright le pilote, et la console montre sa page en direct. En naviguant, la personne peut enregistrer ce qu'elle fait, le rejouer, et en faire un bloc que les tests réutilisent.

Un court scénario :

1. `POST /api/browsers` avec `{ application, environment }` ouvre un navigateur sur l'interface utilisateur de cette application.
2. La console suit `GET /api/browsers/<id>/events` et reconstruit la page.
3. La personne clique sur un bouton : la console envoie `{ "kind": "click", "generation": 3, "node": 42 }` à `POST /api/browsers/<id>/gestures`, et l'instance clique sur la vraie page.

## Comment ça marche

- **La page n'est pas filmée.** rrweb enregistre son document et chacun de ses changements. La console reconstruit la page dans un cadre à elle, isolé (sandbox), où aucun script de la page ne s'exécute.
- **Les gestes repartent vers la vraie page.** Un geste de la personne (un clic, un choix dans une liste, un texte saisi, une touche, un défilement, une adresse) est envoyé à l'instance, qui l'exécute sur la vraie page avec Playwright.
- **Où il s'ouvre.** Un navigateur s'ouvre sur l'interface utilisateur d'une application dans l'un de ses environnements, telle que la configuration en vigueur la déclare (`uiUrl`), dans une fenêtre de 1280 sur 800 pixels.
- **Chaque navigateur est à part.** Chacun a son propre contexte : deux navigateurs ne partagent aucun cookie.
- **Les navigateurs vivent en mémoire.** Le processus les détient, et les ferme quand il s'arrête : un navigateur n'est plus retrouvé une fois l'API redémarrée.

Les routes sont les opérations du moteur sur les navigateurs, `SharedBrowsers`, exprimées en HTTP.

| Route | Réponse |
|---|---|
| `GET /api/browsers` | Les navigateurs ouverts, le premier ouvert d'abord : chacun `{ id, application, environment, page: { url, title }, openedAt, recording? }`, le type `SharedBrowser`. |
| `POST /api/browsers` | Ouvre un navigateur — `{ application, environment }` — sur l'interface utilisateur de l'application dans l'environnement, et le renvoie avec `201`, sa page chargée. |
| `GET /api/browsers/<id>/events` | Ce que montre le navigateur, en [server-sent events](#ce-que-montre-un-navigateur). |
| `POST /api/browsers/<id>/gestures` | Exécute un [geste](#gestes) sur la page, et renvoie le navigateur, là où se trouve maintenant sa page. |
| `POST /api/browsers/<id>/designation` | Dit comment un test trouve l'élément d'un nœud, `{ "generation": 3, "node": 42 }`, sans agir dessus : `{ "page": …, "element": { "role": "button", "name": "Delete" }, "code": "page.getByRole(\"button\", { name: \"Delete\", exact: true })" }`, sans `element` ni `code` quand aucun localisateur ne le distingue. C'est ainsi que la console désigne ce qui est interdit aux agents. |
| `POST /api/browsers/<id>/recording` | Commence à [enregistrer](#enregistrements) ce que fait la personne, et renvoie le navigateur avec son `recording`. |
| `DELETE /api/browsers/<id>/recording` | Arrête l'enregistrement et le garde, et le renvoie, le type `Recording`. |
| `POST /api/browsers/<id>/replay` | [Rejoue](#rejeux) un enregistrement de l'application du navigateur, `{ "recording": "<id>" }`, et renvoie ce qu'il a fait, le type `Replay`. |
| `DELETE /api/browsers/<id>` | Ferme le navigateur, en gardant l'enregistrement en cours, et répond `204`. |
| `GET /api/recordings` | Les enregistrements gardés, le dernier commencé d'abord, chacun sans ses étapes mais avec leur nombre : le type `RecordingSummary`. |
| `GET /api/recordings/<id>` | Un enregistrement, avec ses étapes. |
| `PUT /api/recordings/<id>/steps/<number>/marking` | [Marque la valeur](#marques) d'une étape — `{ "kind": "varied" }` ou `{ "kind": "secret", "variable" }` — et renvoie l'enregistrement. |
| `DELETE /api/recordings/<id>/steps/<number>/marking` | Retire la marque « à faire varier » d'une étape, et renvoie l'enregistrement. |
| `DELETE /api/recordings/<id>/steps/<number>` | Retire l'étape de l'enregistrement, celles d'après remontant d'un numéro, et renvoie l'enregistrement. Une étape que l'enregistrement n'a pas, et sa seule étape, sont refusées, `422 browsing_refused`. |
| `POST /api/recordings/<id>/block` | [Fait un bloc](#blocs) de l'enregistrement, `{ "title" }`, écrit dans le dépôt de tests et commité, et le renvoie tel que `GET /api/blocks` le donne, `201`. |
| `GET /api/recordings/<id>/trace` | La trace Playwright de l'enregistrement, `application/zip`, qu'ouvre le visualiseur de traces que sert la console. |

Les formes des corps sont les types de `@open-qa-stack/domain/sessions`. Toute réponse est servie avec `cache-control: no-store` ; toute réponse qui n'est pas un succès est un [problème](sessions.md#problèmes).

## Ce que montre un navigateur

Le flux s'ouvre sur la page entière : le navigateur réenregistre son document pour chaque abonné, pour que celui qui arrive en retard la voie aussi. Chaque message a pour `data` un événement, d'un certain `kind` :

| `kind` | Ce qu'il dit |
|---|---|
| `page` | Un événement que rrweb a enregistré de la page, `event`, et la `generation` du document auquel il appartient, à partir de 1. Un document entier — un événement de type 4, qui donne son adresse, puis un de type 2 — commence une génération, qui renumérote les nœuds du document. |
| `moved` | Où est la page après un geste : `page: { url, title }`. |
| `step` | Une étape qu'un enregistrement a gardée : `step`, comme dans un [enregistrement](#enregistrements). |
| `closed` | Le navigateur s'est fermé : le flux se termine. |

Un commentaire est envoyé à chaque battement, pour que les proxys sur le chemin ne coupent pas un flux qui n'a rien à dire. Un mot de passe saisi est masqué dans ce que rrweb enregistre : la console n'en montre jamais.

## Gestes

Un geste est un objet d'un certain `kind`. Un geste sur un élément le désigne par deux nombres :

- la `generation` du document que la personne a vu ;
- le `node` que rrweb a donné à l'élément dans ce document.

Un nœud d'une génération passée est refusé, puisque la page a changé depuis.

| `kind` | Ses champs | Ce qu'il fait |
|---|---|---|
| `click` | `generation`, `node` | Clique sur l'élément. |
| `select` | `generation`, `node`, `value` | Choisit l'option de la valeur dans une liste. |
| `credential` | `generation`, `node`, `account`, `field` | Remplit l'élément avec le nom d'utilisateur, `field: "username"`, ou le mot de passe, `"password"`, d'un compte de test que la configuration déclare pour l'application, lu dans sa variable — l'environnement de l'API, complété par les valeurs enregistrées dans les paramètres. La valeur ne voyage jamais : la personne nomme le compte. |
| `expect` | `generation`, `node` | Ne fait rien à la page : l'enregistrement en cours garde ce que montre l'élément comme une étape qui l'attend — la valeur d'un champ (`toHaveValue`), sinon son texte (`toHaveText` ; `toContainText` avec ses 200 premiers caractères pour un texte plus long), sinon l'élément lui-même (`toBeVisible`) ; un mot de passe n'est jamais gardé. Refusé, `422 browsing_refused`, quand rien n'est enregistré. |
| `type` | `text`, jusqu'à 2 000 caractères | Saisit le texte là où la page a le focus. |
| `press` | `key` | Appuie sur une touche là où la page a le focus : l'une de `Enter`, `Tab`, `Escape`, `Backspace`, `Delete`, les flèches, `Home`, `End`, `PageUp` et `PageDown` ; une espace est saisie. |
| `scroll` | `x`, `y`, chacun jusqu'à 10 000 pixels dans un sens ou dans l'autre | Fait défiler la page depuis son milieu. |
| `goto` | `url` | Ouvre une adresse, absolue ou un chemin de l'application. La personne va où elle veut : aucune adresse n'est refusée, sauf une qui n'est pas celle d'une page. |
| `back`, `forward`, `reload` | — | Revient en arrière, avance, ou recharge la page. |

Les gestes s'exécutent l'un après l'autre, dans l'ordre où ils arrivent.

## Enregistrements

Un enregistrement garde ce que fait la personne sur un navigateur sous forme d'étapes. Chaque étape vient avec le code Playwright qu'un test écrit pour elle, et contient :

- son `number`, à partir de 1, et son `kind` ;
- quand elle a été faite, et la page sur laquelle elle a été faite ;
- le localisateur de son élément, quand l'un d'eux le distingue des autres : par son rôle et son nom, son libellé, son identifiant de test, son texte ;
- le `code`.

Comment les étapes sont écrites :

- La première étape ouvre la page où se trouve le navigateur.
- Des textes saisis l'un après l'autre dans un même champ font une seule étape, qui le remplit.
- Une étape sur un mot de passe le remplit depuis une variable : un enregistrement ne garde aucun mot de passe. Un mot de passe saisi à la main laisse un commentaire qui le signale.
- Un élément qu'aucun localisateur ne distingue laisse un commentaire qui dit comment le rendre distinguable.

Un enregistrement est aussi gardé à partir de l'exécution d'un test, d'après la trace que cette exécution a gardée : voir [une exécution gardée comme enregistrement](tests.md#un-passage-gardé-comme-enregistrement).

Où un enregistrement est gardé :

- **Les étapes** vont dans la base de l'instance une fois l'enregistrement arrêté, sous son identifiant.
- **La trace Playwright** de la page pendant l'enregistrement (ses actions, ses documents et ses écrans) va à côté du dépôt de tests, dans `<stateDir>/recordings/<id>.zip`. Un enregistrement ne démarre donc que sur une instance démarrée avec un dépôt de tests.

### Marques

Une fois l'enregistrement gardé, une personne peut marquer la valeur qu'une étape remplit, saisit ou choisit. L'étape la garde comme sa `mark`.

| Marque | Corps | Ce qu'elle veut dire |
|---|---|---|
| À faire varier | `{ "kind": "varied" }` | La valeur est une donnée, que les tests font varier au lieu de garder celle enregistrée. Une session lancée depuis l'enregistrement en est informée. |
| Secrète | `{ "kind": "secret", "variable" }` | Le test lit la valeur dans la variable, écrite en majuscules, chiffres et `_`, en commençant par une majuscule. L'enregistrement oublie la valeur, et le code de l'étape lit la variable. |

- Un mot de passe, dont la valeur n'a jamais été gardée, est rendu secret pour nommer sa variable.
- Une option choisie n'est pas un secret.
- Une marque « à faire varier » peut être retirée. Une marque secrète, non, puisque sa valeur est oubliée : réenregistrez l'étape pour en garder une.

### Rejeux

Un enregistrement se rejoue sur un navigateur ouvert sur son application, dans n'importe lequel de ses environnements, comme un test l'exécute : chaque étape trouve son élément par son localisateur, pas par un nœud, et donne la valeur enregistrée, ou lit un secret ou un identifiant de connexion dans sa variable.

Le navigateur montre chaque étape à mesure qu'elle est faite. La réponse arrive une fois qu'elles le sont toutes, ou à la première qui ne peut pas l'être : `{ "browser", "replayed": 2, "of": 3, "failure": { "step": 3, "reason": "…" } }`, sans `failure` quand toutes les étapes ont été faites.

**Quand une étape échoue.** Une étape échoue quand son élément n'est pas trouvé, quand aucun localisateur ne l'a distingué, quand sa variable n'est pas définie, et pour un mot de passe que l'enregistrement ne garde pas. La raison dit quoi faire.

**Les étapes qui vérifient.** Une étape qui attend ce que montre un élément le vérifie : sa valeur, son texte en entier ou en partie, qu'il est visible, ou combien d'éléments son localisateur trouve. Une étape qui attend le contraire vérifie que l'élément est caché, montre autre chose, ou que le localisateur trouve tout autre nombre. Un élément qui montre autre chose arrête le rejeu, en disant ce qu'il montre.

**Plusieurs applications.** Une exécution d'un test sur plusieurs applications, gardée comme enregistrement, a des étapes sur l'onglet d'une autre application. Une telle étape est faite sur un onglet du navigateur, ouvert dans le même contexte sur l'interface utilisateur de cette application dans l'environnement du navigateur, comme un test sur plusieurs applications en ouvre un. La personne qui suit le navigateur ne voit que sa page, et les onglets sont fermés à la fin du rejeu. Une application sans adresse d'interface utilisateur dans cet environnement arrête le rejeu à sa première étape, en le disant.

**Limites.**

- Un enregistrement d'une autre application est refusé, `422 browsing_refused`.
- Les étapes rejouées ne sont pas ajoutées à l'enregistrement que garde le navigateur, s'il en garde un.

### Blocs

Une personne fait un bloc d'un enregistrement sous un titre, comme `Request a quote`. Le bloc est :

- une fonction du dossier des blocs de son application, `apps/<application>/blocks/request-a-quote.ts` par défaut, nommée d'après le titre, `requestAQuote` ;
- dont l'étape, `test.step("Request a quote", …)`, exécute le code des étapes dans l'ordre ;
- qui prend la page, puis chaque valeur à faire varier en paramètre, une `string` nommée d'après son élément ; un secret est lu dans sa variable ;
- qui importe son `test` depuis les fixtures que partagent les tests, sinon depuis Playwright, et porte son identifiant, l'étiquette `@oqas-id`.

Le fichier est commité seul sur la branche où se trouve le dépôt de tests, et le bloc rejoint le catalogue.

Il est refusé, `422 browsing_refused`, avec ce qu'il faut faire, pour :

- un titre qui ne nomme aucune fonction : il doit commencer par un mot, ne pas être un mot réservé de TypeScript, et compter au plus 120 caractères ;
- le nom ou le titre d'un bloc que le dépôt a déjà ;
- un fichier déjà présent ;
- une instance sans configuration en vigueur ;
- un dépôt de tests où git ne peut pas commiter : pas la racine d'un dépôt avec un commit, pas de branche, une opération en cours, ou un hook qui refuse.

## Problèmes

| `code` | Statut | Quand |
|---|---|---|
| `invalid_request` | `400` | Le corps d'une ouverture ne nomme pas d'application ou pas d'environnement ; celui d'un geste n'est aucun des gestes ; celui d'une désignation ne nomme pas de nœud ; celui d'un rejeu ne nomme pas d'enregistrement ; celui d'une marque n'est aucune des marques, ou le numéro de son étape n'est pas un nombre à partir de 1 ; celui d'un bloc ne nomme pas de titre. |
| `unknown_browser` | `404` | Aucun navigateur n'est ouvert sous l'identifiant : il a été fermé, ou l'instance a redémarré. Le détail dit de les lister avec `GET /browsers`. |
| `unknown_recording` | `404` | L'instance ne garde aucun enregistrement sous l'identifiant, ou aucune trace de lui. Le détail dit de les lister avec `GET /recordings`. |
| `browsing_refused` | `422` | Ce qui est demandé ne peut pas être fait, et le détail dit quoi faire à la place : une application, un environnement ou une interface utilisateur que la configuration ne déclare pas ; une interface utilisateur qui ne se charge pas ; un nœud d'une page qui a changé depuis, ou qui n'y est plus ; un geste que l'élément n'accepte pas ; un compte que l'application ne déclare pas, ou une variable non définie ; une adresse qui n'est pas celle d'une page, ou qui ne se charge pas ; un enregistrement lancé deux fois, ou arrêté alors qu'aucun n'est en cours ; un enregistrement sur une instance sans dépôt de tests ; une étape qui ne donne aucune valeur à marquer, une valeur à faire varier qui n'a pas été gardée, une option rendue secrète, un secret dont on retire la marque. |
