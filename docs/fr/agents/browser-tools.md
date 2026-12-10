# Outils du navigateur

[English](../../en/agents/browser-tools.md) · **Français**

Les outils du navigateur permettent à un agent d'explorer l'interface d'une application comme le ferait un testeur : ouvrir une page, la lire, cliquer, remplir un champ, regarder ce qui s'est passé. Chaque action renvoie aussi la ligne de test Playwright qui fait la même chose : ce que l'agent explore se transforme directement en code de test.

## Un premier aperçu

L'agent lit la page avec un instantané (snapshot), choisit un élément et agit dessus. Ici, il clique sur le bouton Search d'une application nommée `shop` :

| Appel | `code` renvoyé |
|---|---|
| `shop_click` sur `{ "role": "button", "name": "Search" }` | `await page.getByRole("button", { name: "Search", exact: true }).click();` |

L'outil renvoie aussi l'adresse et le titre de la page après le clic. D'autres exemples figurent dans [Ce que renvoie une action](#ce-que-renvoie-une-action).

## Obtenir les outils

`browserTools(applications, access)` donne à une session les outils du navigateur de chaque application qui a une interface (`uiUrl`) dans l'environnement nommé par `access.environment`. Elle renvoie les outils et un `close()` qui libère le navigateur : appelez-le une fois la session terminée.

Chaque nom d'outil commence par `<id>`, l'identifiant de l'application dont les tirets deviennent des soulignés : `customer-self-service` donne `customer_self_service_click`.

Les actions du navigateur comptent dans la limite d'actions de la tâche ; les autres outils non.

## Les outils

| Outil | Ce qu'il fait | Action du navigateur |
|---|---|---|
| `<id>_goto` | Ouvre une adresse de l'application, absolue ou relative à son interface. | oui |
| `<id>_snapshot` | Renvoie l'arbre d'accessibilité de la page : chaque élément sur lequel on peut agir, suivi de son locator recommandé. Avec `within` — une cible écrite comme pour une action — il ne renvoie que l'arbre de cet élément, comme un tableau, une ligne ou une boîte de dialogue. Quand `within` le trouve par son rôle, une partie de son nom suffit, comme pour la partie de la page qui contient un élément. | non |
| `<id>_click` | Clique sur un élément. Un élément dont le nom indique qu'il supprime des données n'est cliqué qu'avec `confirm`. | oui |
| `<id>_fill` | Remplit un champ avec un texte, ou avec l'identifiant d'un compte de test déclaré. | oui |
| `<id>_select_option` | Choisit une option d'un élément select, par son libellé ou sa valeur. Une liste dessinée par une bibliothèque n'est pas un élément select : l'outil dit de cliquer dessus, puis sur son option. | oui |
| `<id>_check` | Coche ou décoche une case à cocher ou un bouton radio. | oui |
| `<id>_wait_for` | Attend qu'un élément soit visible ou masqué, ou que l'adresse contienne un texte. | non |
| `<id>_screenshot` | Écrit une image PNG de la zone d'affichage, ou de la page entière, et renvoie son chemin. Un modèle qui lit les images reçoit aussi l'image, ou celle d'un seul élément, comme décrit dans [Captures que lit le modèle](#captures-que-lit-le-modèle). | non |
| `<id>_network` | Renvoie les dernières requêtes de la page : les documents et les appels d'API, les ressources statiques sur demande, et toutes les requêtes en échec. Avec `answers`, chaque appel qui écrit vient avec le corps qu'il a envoyé et celui qu'il a répondu, sauf une connexion. | non |
| `<id>_console` | Renvoie les derniers messages de console et les erreurs non interceptées de la page. | non |

Avec la vision, l'agent reçoit aussi `<app>_compare` : voir [Avant et après une action](#captures-que-lit-le-modèle) plus bas.

## Ce que renvoie une action

`goto`, `click`, `fill`, `select_option` et `check` renvoient l'adresse et le titre de la page après coup, et dans `code` la ligne qu'un test Playwright écrit pour faire de même :

| Appel | `code` |
|---|---|
| `shop_goto` avec `http://localhost:3000/orders?status=open`, l'interface étant à `http://localhost:3000` | `await page.goto("/orders?status=open");` |
| `shop_click` sur `{ "role": "button", "name": "Search" }` | `await page.getByRole("button", { name: "Search", exact: true }).click();` |
| `shop_fill` sur `{ "label": "Email" }` avec `{ "account": "demo", "field": "username" }`, le compte lisant son nom d'utilisateur dans `SHOP_USER` | `await page.getByLabel("Email", { exact: true }).fill(process.env.SHOP_USER!);` |
| `shop_select_option` sur `{ "role": "combobox", "name": "Kind" }` avec `Car` | `await page.getByRole("combobox", { name: "Kind", exact: true }).selectOption("Car");` |
| `shop_check` sur `{ "role": "checkbox" }` avec `checked: false` | `await page.getByRole("checkbox").uncheck();` |
| `shop_click` sur `{ "role": "button", "name": "Edit", "within": { "role": "row", "name": "Lena Veldane" } }` | `await page.getByRole("row", { name: "Lena Veldane" }).getByRole("button", { name: "Edit", exact: true }).click();` |

- Une adresse de l'interface devient son chemin, sa requête et son fragment ; l'URL de base du test la complète.
- Une adresse d'une API de l'application est donnée en entier.
- Un identifiant de connexion est lu dans la variable que déclare son compte, jamais écrit.

## Éléments et locators

Les outils désignent un élément comme un test devrait le faire :

- par rôle et nom accessible,
- par libellé,
- par placeholder, pour un champ que la page ne nomme ni ne libelle,
- par identifiant de test (`data-testid`),
- ou par texte.

La correspondance est toujours exacte. Les sélecteurs CSS et XPath ne sont pas acceptés. `within` cherche l'élément dans une partie de la page donnée par son rôle et une partie de son nom accessible, comme la ligne d'un tableau. Une cible peut porter `"exact": true`, comme les locators d'un instantané le font à la fin ; les noms, libellés et textes sont de toute façon comparés exactement, donc cela ne change rien.

### Comment un instantané choisit un locator

Dans un instantané, chaque élément sur lequel on peut agir — un contrôle, ou tout élément que la page présente comme cliquable — se termine par `→` et le locator Playwright à utiliser.

1. Les candidats suivent l'ordre que recommande la documentation de Playwright : rôle et nom, puis libellé, puis placeholder, puis identifiant de test, puis texte. Le premier qui trouve cet élément précis, et aucun autre, est retenu.
2. Si aucun n'y parvient, ils sont essayés de nouveau dans la ligne ou la boîte de dialogue la plus proche qui contient l'élément. Une ligne est nommée par le texte de son premier enfant qui en a un, comme sa première cellule. Un bouton répété sur chaque ligne reçoit ainsi `page.getByRole("row", { name: "Lena Veldane" }).getByRole("button", { name: "Edit", exact: true })`.
3. Si aucun n'y parvient là non plus, l'instantané indique combien d'éléments le premier candidat désigne, ou qu'aucun candidat ne s'applique : la page n'offre pas de locator robuste pour cet élément.

Également dans un instantané :

- Un élément dans un cadre (frame) est marqué comme hors de portée.
- Un élément que la page a remplacé pendant la prise de l'instantané est marqué comme modifié.
- Un instantané donne un locator à 150 éléments au plus et est coupé à la ligne qui dépasse 12 000 caractères. Il le signale.

### Éléments sans nom

Certains éléments ont un rôle mais pas de nom accessible, comme une liste qui n'affiche que son texte indicatif. Ils sont désignés par leur rôle et un texte qu'ils contiennent. L'instantané écrit `page.getByRole("listbox").filter({ hasText: "Country" })`, et la cible est `{ "role": "listbox", "hasText": "Country" }`.

Quand un rôle et un nom ne désignent aucun élément alors que la page affiche des éléments de ce rôle sans nom, l'outil le dit.

### Icônes dans les noms

Une police d'icônes dessine ses icônes avec des caractères des zones à usage privé d'Unicode. Une page les place dans le nom accessible d'un bouton qui affiche une icône avant son texte. Un modèle qui recopie un tel nom écrit une espace à la place de l'icône, ou rien, et un nom est comparé exactement. Aucun locator des outils ne contient donc l'un de ces caractères.

Dans un instantané, un élément dont le nom en contient un est donné :

1. par son rôle et le texte qu'une personne y lit, `page.getByRole("link").filter({ hasText: "Customers" })` — la cible `{ "role": "link", "hasText": "Customers" }` — quand cela le trouve seul ;
2. sinon par une autre de ses caractéristiques : son libellé, son placeholder, son identifiant de test, son texte exact ou sa ligne ;
3. sinon sa ligne indique `no unique locator without its icon: 4 elements match page.getByRole("button")`, comme pour des boutons nommés par leur seule icône.

Une cible est réécrite de la même façon avant qu'un outil cherche son élément, si bien que le `code` renvoyé ne contient pas non plus ces caractères : un nom cède la place au texte qu'il contient, et le nom de la partie de la page, un libellé et un texte gardent la partie qu'une personne lit.

Quand un rôle et un nom ne désignent aucun élément alors qu'un élément de ce rôle porte ce nom plus une icône, l'outil le dit : `The page shows 1 link named so but for an icon, a character no locator can write: use the locator the snapshot gives its line.`

## Garde-fous

### Supprimer des données

Ce qu'un agent supprime pendant son exploration disparaît pour tous les tests et tous les utilisateurs de l'environnement. `click` refuse donc un élément dont le nom indique qu'il supprime des données — un mot comme Delete, Remove, Erase, Supprimer ou Löschen dans son nom accessible, son libellé ou son texte — jusqu'à ce que l'agent rappelle l'outil avec `"confirm": true` :

```text
Nothing was clicked: "Delete order" may remove data of the application, …
```

Le refus indique les autres voies : lire le code source, ou prévoir un test qui s'arrête avant la suppression, par exemple en annulant sa confirmation.

C'est une supposition fondée sur des mots. Un élément qui supprime des données sous un autre nom n'est pas repéré, et un élément qui ouvre seulement une confirmation l'est quand même.

### Zones interdites

Les personnes du projet peuvent interdire aux agents certaines parties d'une application : les [zones interdites](../use/configuration.md#zone-interdite) de son environnement. Chaque outil qui agit les indique dans sa description, avec leurs pages et leurs locators, et les refuse :

- `goto` n'ouvre aucune page qu'une zone interdit entièrement.
- `click`, `fill`, `select_option` et `check` n'agissent sur aucun élément d'une telle page, ni sur un élément qu'une zone interdit sur cette page, ni sur un élément situé dans une zone qu'elle interdit. Les éléments vérifiés sont ceux que la cible désigne sur la page telle qu'elle est à ce moment-là.

Rien n'est fait, et l'outil répond :

```text
Nothing was done: the people of the project forbid the agents "The administration", the page /admin/users. Do not look for another way to it: carry on without it, and if the task cannot be done without it, say so in your result.
```

Lire une page interdite — son instantané, une attente, une capture — reste permis.

## Comptes de test

L'agent saisit un identifiant de connexion en nommant le compte et le champ, `{ "account": "demo", "field": "password" }`. Le harnais lit la valeur dans la variable d'environnement que déclare le compte.

Rien d'un compte de test n'est masqué : un environnement de test montre ses identifiants, un agent peut les saisir comme des textes, et un test peut les contenir.

## Captures que lit le modèle

Avec `vision: true`, l'outil de capture donne au modèle l'image qu'il écrit, en plus de son chemin. La commande solo l'active quand la configuration déclare la capacité `vision` du modèle. Sans elle, l'outil ne renvoie que le chemin et le modèle ne reçoit jamais d'image.

- **Ce que reçoit le modèle.** Le résultat indique où se trouve l'image, donne les états que confirme l'arbre d'accessibilité, ainsi que le type et la taille de l'image : `{ "path": "…/shop-1.png", "treeStates": ["button \"Delete\" [disabled]"], "image": { "mimeType": "image/png", "width": 1280, "height": 720 } }`. Le modèle voit l'image PNG elle-même, dans un message à part qui suit le résultat.
- **États confirmés par l'arbre.** `treeStates` liste chaque élément de la zone capturée (la page, ou l'élément de `within`) auquel l'arbre d'accessibilité donne un état — `disabled`, `checked`, `selected`, `expanded` ou `pressed`, et les formes `mixed`. Une ligne par élément : son rôle, son nom et ses états. Un modèle qui lit une image prend un bouton gris pour un bouton désactivé, ou un onglet en gras pour l'onglet choisi. Un état que l'image suggère et que la liste ne confirme pas est une hypothèse : l'agent la présente comme telle, et ne l'affirme jamais ni ne la prévoit comme attendue.
- **Jamais réduite.** Le navigateur a une zone d'affichage de 1280 × 720 pixels, à l'échelle un, et l'image est prise à cette échelle : 1280 pixels de large pour la zone d'affichage comme pour la page entière (`fullPage`). Plutôt qu'une image plus petite, l'agent demande un seul élément avec `within`, désigné comme pour une action : l'image est alors le cadre de cet élément, à la même échelle. `within` et `fullPage` ne vont pas ensemble. L'environnement d'exécution du modèle n'affiche aucune image plus grande que ce qu'il peut envoyer en entier — 2000 pixels de côté et 3 Mio avec le SDK Copilot. L'image d'une page plus longue est écrite, et le résultat contient son chemin et, sous `imageNotShown`, la raison.
- **À quoi elle sert.** La description de l'outil demande à l'agent d'utiliser l'image pour trouver ce qu'un instantané rend mal, comme un bouton sans nom ou une icône seule ; de ne fonder aucune assertion sur l'image seule ; et de rapporter tout état qu'il voit à `treeStates`.
- **Avant et après une action.** Avec la vision, l'agent reçoit aussi `<app>_compare`. Il nomme, par son chemin, une capture que la tâche a prise plus tôt, et l'outil capture de nouveau la même zone : la zone d'affichage, la page entière ou le même élément. Le résultat donne :
  - les deux images, avant puis après, et les deux chemins ;
  - ce que l'arbre d'accessibilité de cette zone a perdu et gagné entre-temps (`treeChanges`, ses lignes `removed` et `added`, sans leur indentation, 60 de chaque côté au plus) ;
  - `treeStates` tel qu'il est maintenant.

  Un résultat donne deux images au plus. Un changement que les images seules suggèrent est une hypothèse tant que l'arbre ne le confirme pas. Un chemin que l'outil n'a pas écrit, ou une capture qu'il n'a pas donnée parce que la page montrait un secret, est refusé, avec la liste des captures avec lesquelles il peut comparer. Une page qui montre un secret après l'action ne donne que les chemins. La comparaison sert à l'agent à voir ce qu'a fait une action. Un test visuel est autre chose : il compare un écran à sa référence avec `toHaveScreenshot` de Playwright, à la tolérance de la configuration, sans modèle.
- **Les champs de mot de passe sont couverts.** Avant la capture, chaque `input` de type `password`, de la page ou de l'un de ses cadres, est recouvert d'un rectangle d'une seule couleur, sur l'image écrite comme sur l'image envoyée, quel que soit le contenu du champ.
- **Une page qui montre un secret n'est pas envoyée.** Les secrets sont les valeurs que la session donne avec `secrets`, comme les chaînes de connexion des bases de données et la clé du modèle ; les identifiants des comptes de test n'en sont pas. Quand le texte de la page, juste avant ou juste après la capture, contient l'un d'eux sous l'une des formes que connaît le masquage des outils, quelle que soit la casse, l'image est écrite mais pas donnée : le résultat contient le chemin et, sous `imageNotShown`, la raison. Le texte lu est celui de la page et de chacun de ses cadres : le texte affiché, celui des shadow roots ouverts, et la valeur de chaque champ autre qu'un champ de mot de passe.
- **Trois images par tâche.** Une image reste dans la conversation et repart avec chaque appel suivant au modèle : le harnais montre donc trois images au plus à une tâche. Au-delà, le résultat contient le chemin et, sous `imageNotShown`, un avertissement indiquant que l'image n'est pas montrée.
- **Comptées par le harnais.** Les modèles laissent les images hors des jetons qu'ils déclarent. Le harnais compte chaque image à sa largeur fois sa hauteur divisée par 1024 — environ un jeton par bloc de 32 × 32 pixels — dans chaque appel au modèle qui la porte, et donne le total dans `imageTokens` parmi les compteurs de la tâche. Un enregistrement garde l'empreinte et la taille d'une image, jamais l'image elle-même, et la trace d'un run non plus.

Un modèle local qui lit les images répond lentement dès qu'une image est dans la conversation : le premier jeton peut prendre plusieurs secondes.

### L'essayer

Déclarez la capacité sur un modèle qui lit les images, servi par un serveur local comme LM Studio :

```json
"model": { "mode": "provider-key", "provider": "openai", "baseUrl": "http://localhost:1234/v1", "model": "local-vision-model", "capabilities": ["vision"] }
```

Lancez ensuite `oqas --environment local --brief "<what to test>"` à la racine du dépôt de tests.

- Les captures sont écrites sous `<stateDir>/screenshots`.
- La trace du run, sous `<stateDir>/traces`, donne chaque `tool-result` d'une capture avec la taille de son image ou la raison pour laquelle elle n'a pas été montrée, et `imageTokens` dans les compteurs de chaque tâche.

## Limites

- **Navigateur.** Un Chromium sans interface (headless). Il démarre au premier appel d'un outil du navigateur et est partagé par les applications. Chaque application a son propre contexte de navigateur, ouvert sur son interface à son premier appel. Un lancement ou une ouverture qui échoue est retenté à l'appel suivant.
- **Où une page peut aller.** Une page ne peut naviguer que vers les origines de son application : son interface et les API de l'environnement. Toute autre navigation — une adresse donnée à `goto`, un lien, un script, une redirection à n'importe quelle étape — est annulée avant d'atteindre l'autre hôte. La page reste où elle était, et le refus apparaît parmi les requêtes.
- **Redirections.** Le harnais suit lui-même les redirections d'une navigation, dix au plus, puis envoie le navigateur à la dernière adresse, qui est donc demandée deux fois. Un formulaire envoyé en `POST` n'est envoyé qu'une fois.
- **Autres requêtes.** Les requêtes qui ne sont pas des navigations, comme les images ou les appels d'API, ne sont pas filtrées. Les appels qu'une page fait aux services locaux de son application sont permis, comme dans un navigateur qui charge la page directement.
- **Délais.**
  - Une action attend cinq secondes que son élément soit prêt, et une navigation quinze secondes ; `actionTimeoutMs` et `navigationTimeoutMs` les modifient.
  - Une action sur une cible qui ne désigne aucun élément échoue au bout d'une seconde (`missingTimeoutMs`), le temps qu'il faut pour dessiner un élément sur une page stabilisée. Les cinq secondes valent pour un élément présent mais pas prêt : désactivé, recouvert, pas encore affiché.
  - Une attente dure cinq secondes sauf si l'agent demande autre chose, quinze au plus.
- **Stabilisation.** Une fois une page ouverte ou une action faite, l'outil attend que la page n'ait envoyé aucune requête pendant 300 ms, 3 s au plus (`settleTimeoutMs`), pour que ce que la page charge de ses services soit à l'écran quand on la lit. Une page qui garde une requête ouverte est lue une fois ce délai écoulé.
- **Réseau et console.** Les outils de réseau et de console gardent les 50 dernières entrées de chaque type, et en renvoient 20 sauf si l'agent en demande plus. Une requête qui attend encore sa réponse apparaît comme `pending`. Les titres, adresses et messages de console sont coupés au-delà de 500 caractères.

## Échecs

Une action qui échoue, ou un instantané dont le `within` ne désigne aucun élément ou en désigne plusieurs, en donne la raison :

- aucun élément ne correspond,
- l'élément est désactivé,
- il n'est pas devenu prêt à temps,
- ou plusieurs éléments correspondent.

Un instantané de la page telle qu'elle est maintenant suit, pour que l'agent choisisse son étape suivante sans autre appel.

- **Un libellé proche d'un nom.** Un libellé qui ne désigne aucun élément, alors qu'un champ de la page l'a pour nom accessible, reçoit en réponse la cible de ce champ, par rôle et nom. Un libellé qui se termine par une marque que le nom accessible omet, comme l'astérisque d'un champ obligatoire, n'est pas ce texte seul.
- **Aucune supposition.** L'outil n'agit sur aucun autre élément que celui qu'on lui a donné.
- **Désactivé.** Un élément désactivé est signalé comme tel, pour que l'agent trouve ce qu'il faut remplir ou choisir d'abord, ou laisse de côté ce qui en dépend.
- **Éléments qu'aucun locator ne distingue.** Plusieurs éléments qu'aucun locator permis par la charte de test ne distingue — par rôle et nom, libellé, identifiant de test ou texte, seul ou dans une ligne ou une boîte de dialogue — sont signalés comme un défaut de testabilité de l'application, pas du test. L'agent laisse de côté ce qui a besoin de l'un d'eux et dit pourquoi, plutôt que d'essayer d'autres locators.
- **Pas fatal.** Une interface qui ne se charge pas, un compte inconnu ou une variable non définie fait échouer l'appel, pas la session.

## Pour les harnais

Deux fonctions servent le harnais plutôt que le modèle.

- **`matches(application, targets)`**, qu'aucun modèle n'appelle. Sur la page de l'application telle qu'elle est, et sans attendre, elle compte les éléments que désigne chaque cible. Pour chaque cible, elle renvoie le locator tel qu'un test l'écrit (`code`), le nombre d'éléments (`count`), et s'il s'agit d'un seul élément affiché par la page (`visible`). Un harnais s'en sert pour vérifier un locator sur lequel il compte s'appuyer. Elle ne renvoie rien pour une application sans interface dans l'environnement.
- **`access.watch`**, un `PageWatcher`. Avec lui, la page de chaque application est enregistrée avec rrweb dès son ouverture, comme une page qu'une personne pilote dans la console. `opened(application, recordAgain)` signale à l'observateur que la page s'est ouverte et lui donne de quoi l'enregistrer de nouveau en entier ; chaque événement suit, dans la génération de son document. L'enregistrement tourne dans la page, où l'agent ne le voit pas : ses instantanés et ses captures restent inchangés.
