# Cartographe

[English](../../en/agents/cartographer.md) · **Français**

Le cartographe dresse la carte d'une application dans un environnement et écrit sa [base de connaissance](knowledge-base.md) dans le dépôt de tests. La base de connaissance indique aux concepteurs de tests où vit chaque zone fonctionnelle de l'application : quelles tables, opérations, documents, dossiers et écrans en font partie. Vous lancez le cartographe avant de concevoir des tests, puis de nouveau quand une source change.

```ts
const outcome = await new Cartographer({
  config, // la configuration résolue
  environment: "local", // l'environnement à cartographier
  repositoryRoot, // le chemin du dépôt de tests
  env: process.env, // les variables que nomme la configuration
  runtime, // un AgentRuntime
  memory, // où sont gardées les mémoires des agents
}).run();
```

`new Cartographer(options).run()` a besoin de la configuration résolue, du nom de l'environnement, du chemin du dépôt de tests, des variables d'environnement que nomme la configuration et d'un `AgentRuntime`. Il écrit ceci dans le dépôt de tests :

```text
<knowledgeDir>/
  knowledge-base.json        la base de connaissance de l'application
  sources/
    <id>.json                la fiche d'une source
    <id>/
      manifest.json          le manifeste de la source
      export/                la définition de chaque élément
      domains/<id>.md        le fichier de chaque domaine de la source
```

## Comment il fonctionne

Le cartographe travaille en deux temps :

1. **Chaque source à part.** Chaque source est cartographiée par son propre agent, en une [fiche de source](source-card.md). Une fiche regroupe les éléments de la source dans les domaines de cette source. L'agent d'une source ne connaît que cette source.
2. **L'application dans son ensemble.** Un orchestrateur consolide les domaines des sources en domaines de l'application. Lié à aucune source, il a accès à toutes et à chaque carte dressée.

Un *domaine* est une zone fonctionnelle, comme les commandes ou les clients. Un *élément* est une chose que contient une source : une table, une opération, un document ou l'une de ses sections, un dossier, un écran.

### La langue de la connaissance

Les instructions de chaque agent de la cartographie se terminent par la langue de la connaissance, via `knowledgeLanguageRule`. Sont écrits dans la langue de la personne, `language` de la configuration, l'anglais par défaut :

- les libellés et descriptions des domaines ;
- les rôles et résumés des éléments ;
- les fichiers des domaines.

Les identifiants restent des slugs anglais. Un nom que donne une source est cité tel que la source l'écrit.

## Une exécution

1. **Sources.** L'exécution lit :
   - les sources de connaissance de tout le projet ;
   - celles rattachées à l'environnement, ou à aucun environnement ;
   - l'interface utilisateur de chaque application qui en a une dans cet environnement.

   Les journaux sont laissés de côté : ils disent ce qu'un service a fait, pas ce que contient une application. Rien d'autre n'est découvert.
2. **Vérification.** Chaque source doit répondre avant toute exploration : son inventaire doit être lisible, et l'adresse d'une interface utilisateur ne doit pas répondre par une erreur serveur. Sinon, le journal la nomme avec sa cause, aucune session ne démarre et aucune base de connaissance n'est écrite. L'inventaire que donne ici une source de connaissance est celui dont sa fiche est faite : aucune source de connaissance n'est lue deux fois.
3. **Fiches.** Chaque source sans fiche à jour est cartographiée par `SourceCartographer`, dans une tâche à elle, sous les limites de l'autonomie configurée (`mapSources`). Les sources sont cartographiées une à la fois, sauf si `concurrency` en dit autrement. Une fiche dont l'empreinte est celle de la source est gardée sans le modèle. Ainsi, une cartographie relancée après qu'une limite l'a arrêtée ne cartographie que les sources sans fiche à jour et complète.
4. **Consolidation.** La base de connaissance enregistre l'empreinte de chaque fiche dont elle est faite.
   - Elle est gardée telle quelle, sans le modèle, quand la base de connaissance déjà écrite est complète, de cet environnement, d'exactement ces sources, et que ses empreintes sont celles des fiches qu'ont maintenant les sources. Le journal le dit dans une phase `knowledge-base` qui se termine en `kept`, et la trace n'a pas de `consolidation`.
   - Une fiche refaite, ajoutée ou retirée change les empreintes, et le journal dit pourquoi la base de connaissance est refaite. Une base de connaissance écrite sans empreintes par une version antérieure est refaite aussi, le journal disant qu'elle n'en enregistre aucune plutôt que de nommer une fiche qui a changé.
   - Sinon, la consolidation s'exécute : voir [La consolidation](#la-consolidation).
   - Quand aucune source n'a de fiche, ou que les sources n'ont été réparties dans aucun domaine, aucune base de connaissance n'est écrite et le journal dit lequel des deux.
5. **Base de connaissance.** La base de connaissance n'est écrite que si une soumission a été acceptée et que toute la base de connaissance passe son schéma.
   - Une source est `read` quand elle a une fiche, et enregistre l'empreinte de cette fiche : `sha256:` et un condensé de son contenu JSON.
   - La base de connaissance est `truncated` quand une limite a arrêté la consolidation, qu'une fiche est tronquée ou qu'une source n'a pas de fiche, et `complete` sinon.
   - Son `run` ajoute à la consolidation les fiches faites pendant cette exécution.
   - Rien n'est commité ni poussé.

## La fiche d'une source

`new SourceCartographer(options).run()` écrit la fiche d'une source dans `<knowledgeDir>/sources/<id>.json`. Ce qu'est un élément dépend de la source :

| Source | Éléments | Faits lus par le harnais | Aussi dans la requête |
|---|---|---|---|
| Contrat | Ses opérations, chacune sous la forme `METHOD /path` ; ses schémas nommés ne sont des éléments que de son export | Son genre, `operation`, son identifiant et ses tags quand il en a | |
| Base | Ses tables, puis ses vues, matérialisées ou non, chacune sous la forme `schema.name`, lues dans le catalogue seulement | Son genre, `table` ou `view`, et son nombre de colonnes ; pour une table, clé primaire et clés étrangères ; pour une vue, les tables et vues qu'elle lit ; pour l'une ou l'autre, les noms de ses déclencheurs quand elle en a | |
| Document | Ce que choisit l'agent qui lit les documents : un document entier, par son chemin, ou l'une de ses sections, sous la forme `path § Title` | Son genre, `document` ou `section` | |
| Code source | Les dossiers qui contiennent des fichiers qu'une grammaire lit ; au-delà de quarante, les plus profonds sont fusionnés dans leur parent | Nombre de fichiers, routes que déclarent leurs plans | |
| Interface utilisateur | Ce que choisit l'agent qui l'explore : un écran, par sa route, ou une chose qu'y fait un utilisateur, sous la forme `/customers § Search a customer` | Son genre, `screen` ou `feature` | |

Aucune source n'est cartographiée en une seule réponse. Chaque genre a son propre déroulé :

| Source | Déroulé |
|---|---|
| Base, contrat | [Le déroulé d'une base](#le-déroulé-dune-base) |
| Documents | [La cartographie des documents](#la-cartographie-des-documents) |
| Code source | [La cartographie du code source](#la-cartographie-du-code-source) |
| Interface utilisateur | [L'exploration d'une application](#lexploration-dune-application) |

L'empreinte décide quand une fiche est refaite, à la demande seulement. Elle couvre :

- pour un contrat ou un document, son texte ;
- pour une base, la définition de chacun de ses éléments exportés, routines et déclencheurs compris ;
- pour du code source, le contenu des fichiers comptés ;
- pour une interface utilisateur, son adresse.

## Le déroulé d'une base

Une base a trop d'éléments pour une seule réponse. Sa fiche est tirée d'un déroulé que pilote le harnais, dans le dossier `<knowledgeDir>/sources/<id>/`, à côté de la fiche.

Un contrat suit le même déroulé, à partir de son propre export : un élément par opération, dans `export/operations/`, puis un par schéma nommé, dans `export/schemas/`. Chacun est défini par ce que le contrat en écrit, en JSON, ses références gardées. Les instructions de ses sessions parlent d'opérations et de schémas là où celles d'une base parlent de tables, de vues et de routines. Sa fiche contient ses opérations.

Les étapes :

1. **Export.** Le harnais écrit `export/`, à la place de celui écrit auparavant :
   - `export/summary.txt` résume chaque élément en quelques lignes ;
   - la définition de chaque élément est dans un fichier à elle, comme `export/tables/public.orders.sql`, `export/views/public.open_orders.sql` ou un fichier de `export/routines/` (voir [Export d'une base de données](knowledge-tools.md#export-dune-base-de-données)).

   Les chaînes de connexion et la clé du modèle sont masquées dans chaque fichier. Pour le reste, une définition est écrite telle que la base la donne : un mot de passe ou une clé que quelqu'un a écrit dans le corps d'une routine ou dans la requête d'une vue est donc exporté avec elle. Le harnais écrit ensuite `manifest.json`, le [manifeste de la source](source-manifest.md), `in_progress`.
2. **Regroupement.** Les éléments sont découpés en lots, dans l'ordre de l'export : 30 éléments au plus, et 20 000 caractères de résumés au plus. Un résumé de plus de 1 500 caractères est coupé, avec le fichier où se trouve la suite.
   - Chaque lot a sa propre session, sous les limites de l'autonomie configurée, avec `place_elements` et `remember`, et aucun outil de la base.
   - Sa requête donne le numéro du lot, puis les domaines faits jusque-là — id, libellé, description, nombre d'éléments, trois d'entre eux, et s'il est plein, à 40 éléments — puis chaque élément avec son résumé et le domaine des éléments auxquels il est lié.
   - Le modèle répond par un seul appel : les nouveaux domaines, et pour chaque élément un domaine et un rôle d'une ligne, ou une raison de l'écarter.
3. **Fichiers de domaine.** Chaque domaine a sa propre session, avec `remember` seul. Sa requête donne le domaine, ses éléments avec leur rôle et leur résumé, et les autres domaines de la source. Le modèle répond par le seul corps markdown, dans la langue de la personne (`language` de la configuration). Le harnais retire un bloc de code qui entourerait toute la réponse, écrit l'en-tête — libellé, identifiant, description — et écrit le fichier dans `domains/<id>.md`.
4. **Contrôle.** Un corps est vérifié par programme avant d'être gardé : voir [Ce que répond le contrôle d'un fichier de domaine](#ce-que-répond-le-contrôle-dun-fichier-de-domaine). Une fois tous les fichiers écrits, le harnais les relit et vérifie qu'aucun élément n'est perdu : chaque élément exporté est nommé dans le fichier de son domaine, ou écarté avec sa raison dans le manifeste.
5. **Manifeste et fiche.** Le manifeste est réécrit avec les domaines, le fichier de chacun, et l'endroit où chaque élément a été laissé.
   - Il est `complete` seulement quand chaque élément est écarté ou dans un domaine dont le fichier, écrit par le modèle, le nomme ; `truncated` sinon.
   - La fiche en est tirée : les tables et les vues par domaine, le rôle de chacune comme résumé, avec les faits que le harnais a lus ; celles écartées ou laissées non placées dans `unassigned`.
   - Les routines ne sont que dans le manifeste.
   - Quand aucun élément n'a été placé, aucune fiche n'est écrite.

Une fiche gardée n'écrit ni export ni manifeste.

### Quand la source a changé

Une source qui a changé n'est pas cartographiée à partir de rien. Le déroulé reprend à partir du manifeste laissé par l'exécution précédente, quand il est lisible :

- Un élément dont l'empreinte n'a pas changé garde son domaine et son rôle, ou reste écarté.
- Un élément qui a changé, qui est nouveau ou qui avait été laissé non placé est placé de nouveau, par lots, chacun avec le domaine où il était (`It changed since it was placed in orders.`).
- Un élément qui a quitté la source est oublié.
- Les domaines du manifeste restent connus, pour qu'un élément puisse y revenir.
- Le fichier d'un domaine est gardé quand le modèle l'a écrit, qu'il nomme encore chaque élément du domaine, et que le domaine n'a ni gagné, ni perdu, ni ne contient d'élément placé pendant cette exécution. Tout autre est réécrit, et un domaine laissé sans aucun élément perd son fichier.

Le manifeste est écrit après chaque lot et après chaque fichier, pour que l'exécution qui suit une exécution arrêtée par une limite reprenne de là. Une table qui a changé coûte une requête pour la placer et une pour réécrire le fichier de son domaine.

### Ce que répond `place_elements`

Chaque élément qu'un appel place valablement est gardé aussitôt. La réponse ne nomme que ce qui ne va pas et ce qui reste à placer. Le harnais réagit de trois façons : une proposition, un avertissement ou une erreur.

| Réaction | Quand | Message |
|---|---|---|
| Proposition | Un id de domaine qui n'est pas un slug | `The domain id "Order Returns" is not a slug. Proposed: "order-returns". If it suits you, declare the domain and place its elements again with that id.` |
| Proposition | Un libellé, ou un id dans une autre casse, donné pour l'id d'un domaine | `public.orders: "Orders" is not a domain id. Proposed: "orders". If it suits you, place public.orders again with that id.` |
| Proposition | Un nouveau domaine avec le libellé d'un autre | `The domain ordering has the label of the domain orders. Proposed: place its elements in orders. If it is another area, give it another label.` |
| Avertissement, une fois par lot | Des éléments écartés | `You set aside public.audit. An element set aside is in no domain, and no agent will find it by domain. If that is what you mean, give them again the same way; otherwise place them.` |
| Erreur | Un appel qui enfreint le schéma | Le champ en faute, comme `/items must NOT have fewer than 1 items.` |
| Erreur | Un nom qui n'est pas un élément du lot | `public.invoices is not an element of this batch. Use the names of the ### lines only.` |
| Erreur | Un élément donné deux fois | `public.orders is given twice; the first was read. Give each element once.` |
| Erreur | Ni un domaine et un rôle, ni une raison seule | `public.orders needs either a domain and a role, or a reason alone.` |
| Erreur | Un domaine qui n'existe pas | `public.orders: the domain "sales" does not exist. Declare it in domains with an id, a label and a description, or use one of orders, customers.` |
| Erreur | Un domaine que le même appel n'a pas réussi à déclarer | `public.orders: its domain "Order Returns" was not created, for the reason given above.` |
| Erreur | Un domaine plein | `public.orders: the domain orders is full, with 40 elements. Place it in another domain, or declare a narrower one, such as "orders-history".` |
| Erreur | Un id de domaine dont on ne peut tirer aucun slug | `The domain id "§" is not a slug. Write lower case letters and digits separated by hyphens, such as "order-returns".` |
| Erreur | Un rôle, une raison, un libellé ou une description vide, de plus de 200 caractères, ou qui contient un secret | `The role of public.orders is empty. Write one line.`, `… has 240 characters. Keep it under 200, such as "Orders placed by customers, one row each."`, `… holds a secret of the configuration. Write it without the secret.` |

Le harnais n'applique jamais une proposition lui-même. Il ne change sans le dire que ce qui laisse le sens intact :

- un nom écrit après la source et une barre oblique ou deux-points est lu sans eux ;
- un rôle sur plusieurs lignes est mis sur une seule ;
- un domaine connu déclaré de nouveau est laissé tel qu'il était.

Chaque réponse qui nomme un problème se termine par les éléments qui restent à placer et un exemple d'appel.

Un lot a droit à trois appels. Le lot est clos après le troisième qui laisse des éléments à placer, ou quand sa session se termine, échoue ou atteint une limite. Alors :

- les éléments restants sont inscrits dans le manifeste comme `unplaced`, chacun avec ce qui en a été dit en dernier ;
- le journal les nomme ;
- le lot suivant s'exécute.

Un modèle qui s'arrête avant la fin du lot se voit rappeler ce qui reste, trois fois au plus. Une session qui échoue met fin au regroupement : les éléments des lots suivants sont `unplaced` aussi. Rien n'est perdu : une exécution ultérieure de la cartographie trouve la fiche tronquée et cartographie la base de nouveau.

### Ce que répond le contrôle d'un fichier de domaine

| Réaction | Quand | Message |
|---|---|---|
| Proposition | Un élément nommé sans backticks | ``public.orders is named, but not between backticks. Proposed: `public.orders`, where you name it.`` |
| Erreur | Une réponse vide | `The answer is empty. Write the markdown body of the file.` |
| Erreur | Un corps de plus de 12 000 caractères | `The body has 12480 characters. Keep it under 12000: one line per element, and shorter hints.` |
| Erreur | Un élément du domaine que le corps ne nomme pas | ``These elements of the domain are not named: public.order_lines. Name each exactly as written, between backticks, such as `public.order_lines`.`` |
| Erreur | Un secret de la configuration, jamais répété | `The body holds a secret of the configuration. Write it without the secret.` |
| Erreur | Dans du code, un nom qui commence par un schéma de la source et que son export n'écrit nulle part | ``public.payments is not an element of shop-db, and nothing in its export has this name. Remove it, or use a name the request shows.`` — ou ``Proposed: `archive.orders`.`` quand un élément porte ce nom dans un autre schéma |
| Erreur | Dans du code, une colonne après un tel nom, que sa relation n'a pas | `public.orders.total: public.orders has no column total. Its columns: id, customer_id, status.` |
| Avertissement | Dans du code, une colonne après le nom d'une relation écrit sans son schéma, qui peut être un alias | `orders.total: orders has no column total. Its columns: … If orders is not that relation here, answer again with the same body to confirm.` |
| Avertissement | Un nom isolé de plusieurs mots joints par des tirets bas, que l'export n'écrit nulle part, qui peut être une valeur | ``The export of shop-db writes these names nowhere: `order_status`. If they are columns or elements, use the names the request shows. If they are something else, answer again with the same body to confirm.`` |

Comment les noms sont comparés :

- Un nom est comparé à tout ce qu'écrit l'export de la source — les noms de ses éléments, leurs résumés et leurs définitions — sans tenir compte de la casse ni des guillemets doubles. Ainsi, un type ou une séquence que nomme une définition n'est pas une invention.
- Un élément à arguments, comme une routine, peut être cité sans eux : `` `public.order_total` `` ou `` `public.order_total()` ``.

Un avertissement est donné une fois, avec `The file is not kept yet. Check what follows, then answer again with the whole body.` Le même corps renvoyé est gardé.

Un corps refusé reçoit `The file was not kept. Fix what follows and answer again with the whole body.` et ce qui ne va pas, trois fois au plus. Ensuite, ou quand la session échoue ou atteint une limite, le harnais écrit le fichier lui-même : un tableau des éléments du domaine avec leur genre et leur rôle. Alors :

- le manifeste marque le domaine `writtenBy: "harness"`, avec la raison dans `refused` ;
- le dernier corps du modèle que le contrôle a refusé est gardé à côté du fichier, sous `domains/<id>.refused.md` ;
- la source se termine `truncated`, pour qu'une exécution ultérieure redemande au modèle.

Un fichier écrit par le modèle est marqué `writtenBy: "model"`.

## La cartographie des documents

Chaque équipe écrit ses documents à sa façon : une longue spécification, un fichier par fonctionnalité, un dossier par module. Le harnais ne découpe donc rien à l'avance. Un agent dédié lit les documents de la source — un fichier, ou un dossier de fichiers — en une session, sous les limites de l'autonomie configurée, et choisit lui-même ses éléments.

Il reçoit les [outils des documents](knowledge-tools.md#documents) de cette source et d'aucune autre, la [mémoire](#mémoire), et les deux outils de sa carte. Sa requête liste ce que contient la racine. Ses instructions lui donnent :

- **une méthode :** parcourir l'arborescence, se faire une idée de chaque document, nommer les domaines, rendre chacun ;
- **le grain d'un élément :** quelque chose qu'un test peut viser, comme un cas d'usage, un écran, une règle métier ou un petit groupe de règles ; ni un chapitre qui contient tout, ni une phrase isolée.

| Outil | Ce qu'il rend |
|---|---|
| `write_domain` | Un domaine : son `id`, son `label` et sa `description`, ses `elements` — chacun un `file`, avec un numéro de `section` pour l'une de ses sections, et un `role` — et le `body` de son fichier. Un domaine rendu de nouveau remplace ce qui en avait été gardé. |
| `set_aside` | Les `elements` qui ne servent aucune zone fonctionnelle — documents entiers, ou sections d'un document, donnés comme pour `write_domain` — avec une `reason`. |

Le harnais tient ce qui est rendu à la source et à ce que l'agent a regardé, qu'il suit appel par appel : un listing montre le titre d'un document, ses sections montrent son plan, une lecture montre son texte.

| Réponse | Quand |
|---|---|
| Refus | Un identifiant qui n'est pas un slug ; un libellé, une description, un rôle ou une raison vide ou de plus de 200 caractères ; un document ou une section que la source n'a pas ; un élément donné deux fois, ou déjà dans un autre domaine ; un document ou une section à la fois écarté et placé ; un document placé dont l'agent n'a ni listé ni lu les sections ; un document écarté dont il n'a jamais vu le titre, ou une section écartée d'un document dont il n'a jamais listé les sections ; un corps qui ne nomme pas chaque élément entre backticks, fait plus de 12 000 caractères ou contient un secret. Un domaine est gardé en entier ou pas du tout. |
| Avertissement, une fois par domaine | L'agent a lu le texte de moins d'un tiers des documents d'un domaine qui en compte trois ou plus : le même appel renvoyé confirme que leurs titres en disaient assez. |

### Quand la carte est finie

La carte est finie une fois toute la source couverte, et pas avant.

- Un document est couvert quand il est placé ou écarté en entier.
- Un document que l'agent a découpé en sections est couvert section par section : une section est couverte par elle-même ou par une section qui la contient.
- Chaque résultat nomme les sections encore dans aucun domaine, les plus grandes d'abord, avec leurs numéros.
- Ce qui précède le premier titre d'un document, et les lignes d'une section avant sa première sous-section couverte, ne sont pas comptés.

### Chaque refus a une issue

- Le troisième corps refusé pour un domaine est remplacé par un tableau qu'écrit le harnais, et le domaine est gardé.
- Après dix appels refusés, la carte est close : ce qui est placé reste.
- Un agent qui s'arrête alors que des documents ne sont dans aucun domaine se les voit rappeler, trois fois au plus.

### Ce qui est écrit

Une fois la session finie, le harnais écrit le dossier de la source sous la même forme que pour une base :

- `export/`, avec le texte de chaque élément — un document dans `export/documents/`, une section dans `export/sections/` ;
- le fichier de chaque domaine ;
- le manifeste.

Un document ou une section dans aucun domaine et non écarté n'est jamais perdu : c'est un élément du manifeste, laissé non placé avec la raison, et le manifeste est alors `truncated`. La fiche est tirée du manifeste et porte l'empreinte des documents. Elle est gardée tant qu'aucun ne change, et les documents sont tous cartographiés de nouveau dès que l'un change.

## La cartographie du code source

Les éléments du code source sont les dossiers que liste son inventaire, `.` étant sa racine. Le harnais les lit sans le modèle, avec le nombre de fichiers source de chacun et les routes qu'ils déclarent, et fusionne les plus profonds dans leur parent au-delà de 40 dossiers.

Un agent dédié les cartographie en une session, sous les limites de l'autonomie configurée, avec les [outils du code](knowledge-tools.md) de cette source et d'aucune autre, la [mémoire](#mémoire), et les deux outils de sa carte. Sa requête liste les dossiers avec ce que le harnais a lu de chacun. Ses instructions lui demandent de :

- trouver comment le code est construit ;
- nommer des domaines fonctionnels — jamais une couche comme les contrôleurs ;
- écarter, avec la raison, les dossiers qui ne servent aucune zone fonctionnelle : les tests du code, son build, sa plomberie technique.

| Outil | Ce qu'il rend |
|---|---|
| `write_domain` | Un domaine : son `id`, son `label` et sa `description`, ses `elements` — chacun un `folder` et son `role` — et le `body` de son fichier. |
| `set_aside` | Les `elements` — des dossiers — qui ne servent aucune zone fonctionnelle, avec une `reason`. |

Le harnais tient ce qui est rendu à ce que l'agent a regardé : un dossier peut être placé une fois que l'agent a lu l'un de ses fichiers ou en a vu le plan, et écarté une fois qu'un listing en a renvoyé un. Les refus, les avertissements et les issues sont ceux des documents, sauf les questions sur la part de documents lus, que le code ne pose pas.

Une fois la session finie, le dossier de la source est écrit comme pour une base — `export/folders/`, le fichier de chaque domaine, le manifeste. La fiche, celle des dossiers, porte l'empreinte des fichiers comptés.

## L'exploration d'une application

Rien d'une interface utilisateur ne se lit sans l'ouvrir. Un agent dédié l'explore avec le navigateur, en une session, sous les limites de l'autonomie configurée. À partir de l'adresse de l'interface dans l'environnement, il ouvre l'accueil, suit les menus et les liens, essaie ce que fait un utilisateur sur chaque écran, et répartit en domaines ce que fait l'application.

Il reçoit les outils de navigateur de cette application, la [mémoire](#mémoire), et les deux outils de sa carte. Chaque outil qui agit sur la page renvoie ce que la page affiche ensuite, pour que l'agent voie où mène chaque étape.

### Comment un écran est nommé

Un écran est nommé par sa route :

- son chemin, avec la route après `#/` pour une application qui route dans le fragment ;
- sans sa query ;
- avec `:id` à la place d'un segment qui désigne un enregistrement — un nombre, un UUID, six caractères ou plus avec un chiffre.

Les écrans de tous les enregistrements sont un seul écran : `/customers/:id`, quel que soit le nom que l'agent donne à l'enregistrement, comme `:customerId`.

Une page qui dit ne pas exister — son titre ou un intitulé indique 404, not found, introuvable, does not exist… — est l'écran d'une erreur, `/:error`. Il n'y en a qu'un pour toute l'application, quelle que soit l'adresse essayée ; l'adresse essayée ne reste pas un écran à ouvrir.

### Ce qu'il peut faire

Une exploration ne supprime jamais de données : un clic sur un élément dont le nom dit qu'il en supprime est refusé. La clé `exploration` de l'environnement dit le reste :

| `exploration` | Un clic sur un élément dont le nom dit qu'il crée ou modifie des données |
|---|---|
| `read-only`, par défaut | Refusé aussi ; l'agent lit le formulaire à la place. |
| `read-write` | Permis : l'agent peut soumettre de tels formulaires pour voir ce que répond l'application. |

Dans les deux cas, ce sont des suppositions tirées des mots d'un nom.

### Ce qu'il rend

- `write_domain` prend un domaine, ses `elements` — chacun un `screen`, avec une `feature` pour une chose qu'y fait un utilisateur — ses `observations` et le `body` de son fichier.
- `set_aside` prend les écrans qui ne servent aucune zone fonctionnelle.

Le harnais tient la carte à ce que l'agent a ouvert : un élément d'un écran jamais ouvert est refusé, tandis qu'un écran vers lequel menait un lien peut être écarté sans avoir été ouvert, comme une sortie de l'application.

### Ce qu'il a observé

Une observation dit ce que fait l'application quand un utilisateur fait quelque chose, ou ce qu'elle impose : une recherche qui ne trouve rien et ce que l'écran affiche alors, une adresse qui n'existe pas et son message, un champ obligatoire. Ce que contient simplement un écran relève du fichier du domaine.

Une observation nomme l'écran où elle a été faite, la dit en une phrase et peut citer dans `shows` les textes exacts qu'affichait l'écran. C'est ce qui a été vu, pas ce qui est spécifié.

- Le harnais refuse une observation faite sur un écran jamais ouvert, et un texte que son écran n'a jamais affiché.
- Il écrit celles qu'il garde à la fin du fichier du domaine, sous l'intitulé `Observed on the screens`.
- Un domaine rendu sans aucune observation fait l'objet d'une question, une fois : le même appel renvoyé confirme que l'agent n'y a rien vu qu'un test puisse vérifier.

### Quand c'est fini

La carte est finie une fois que chaque écran ouvert est dans un domaine ou écarté, par lui-même ou par une chose qu'on y fait, et que chaque écran vers lequel menait un lien a été ouvert ou écarté. Chaque résultat nomme les écrans restants, en marquant ceux jamais ouverts. Avant que rien ne soit ouvert, l'accueil reste à explorer.

Les refus, leurs issues et ce qui est écrit une fois la session finie sont ceux de la cartographie des documents : les deux cartes les partagent. La fiche porte l'empreinte de l'adresse de l'interface : elle n'est refaite qu'à la demande.

## La consolidation

L'orchestrateur est un agent à part, en une session, sous les limites de l'autonomie configurée. Il ne replace aucun élément : il dit quels domaines des sources forment une même zone fonctionnelle de l'application, et leurs éléments suivent.

Sa requête liste, source par source, les domaines qu'a faits son agent — id, libellé, description, nombre d'éléments et trois d'entre eux — et combien d'éléments cet agent a écartés. Elle ne donne aucune liste d'éléments. Une source sans fiche est marquée comme non cartographiée.

| Outil | À quoi il sert |
|---|---|
| `read_source_domain` | Ce que l'agent d'une source a écrit de l'un de ses domaines : le fichier du domaine quand la source en a un, coupé au-delà de 8 000 caractères, et sinon ses éléments avec leur résumé. |
| Les outils des sources | Ceux de chaque source de connaissance de l'exécution — ses tables, son contrat, ses documents, son code — pour vérifier dans une source ce que sa carte laisse dans le doute. Une base nommée dans `withoutFreeQuery`, dont le rôle ferait refuser toute requête libre, n'a que ses autres outils. |
| Le navigateur de chaque application | Gardé comme pour une exploration : rien qui supprime des données n'est cliqué, ni rien qui en crée ou en modifie, sauf si l'environnement est `read-write`. |
| `remember`, `recall` | La [mémoire](#mémoire) : ce qu'ont gardé les agents des sources, et ce que l'orchestrateur garde sur l'application dans son ensemble. |
| `submit_knowledge_base` | Les domaines de l'application, chacun avec son `id`, son `label`, sa `description` et, dans `from`, les domaines des sources qu'il réunit : une `source`, un `domain` et, pour partager un domaine entre deux zones, les `items` que celui-ci prend. |

`submit_knowledge_base` répond de trois façons :

| Réponse | Quand |
|---|---|
| Refus | Un appel qui enfreint le schéma ; un id qui n'est pas un slug ou qui est donné à deux domaines ; un libellé ou une description vide ou de plus de 200 caractères ; un domaine qui ne réunit rien ; une source sans fiche ; un domaine que sa source n'a pas, le refus nommant ceux qu'elle a ; un élément qui n'appartient pas au domaine dont il est détaché ; un élément, ou un domaine entier d'une source, pris par deux domaines ; un secret de la configuration. |
| Refus, une fois | Des domaines des sources, ou le reste d'un domaine partagé, qu'aucun domaine de l'application ne prend : le refus nomme chacun. |
| Accepté | Tout le reste. La première soumission acceptée est gardée. |

Chaque refus a une issue :

- Des domaines des sources laissés de côté dans deux soumissions de suite, sans rien d'autre de faux, sont gardés par le harnais comme domaines de l'application à part entière, sous l'id, le libellé et la description que leur a donnés leur source. Le journal nomme chacun.
- Un agent qui s'arrête sans base de connaissance acceptée se voit rappeler d'en rendre une, avec le dernier refus, trois fois au plus.

La base de connaissance est tirée de la soumission acceptée :

- chaque domaine renvoie, par source, aux éléments des domaines qu'il réunit ;
- deux domaines rendus sous un même id sont réunis ;
- ce que l'agent d'une source a écarté reste dans `unassigned`, et l'orchestrateur n'est pas interrogé à ce sujet.

## Mémoire

Chaque agent peut garder ce qu'il a appris pour les agents qui viennent après lui avec `remember`, et retrouver ce qu'ils ont gardé avec `recall`. Les mémoires sont gardées dans [la base de données de l'instance](../contributing/database.md#les-mémoires-des-agents), avec le reste de son état ; rien n'est écrit dans le dépôt de tests.

Les sessions qui placent un lot d'éléments et celles qui écrivent le fichier d'un domaine gardent des mémoires sans en lire : leur requête contient ce dont elles ont besoin. Chaque agent a pour consigne de garder ce que les agents suivants doivent savoir et qu'aucun élément ne dit de lui-même, pas tout.

### Ce que contient une mémoire

Une mémoire est rangée sous un domaine et un genre :

- **Le domaine** est l'identifiant d'un domaine de la connaissance dont elle parle, ou `general` pour ce qui vaut pour tous les domaines.
- **Le genre** est l'un de six, chacun la réponse à une question que se pose un agent avant d'agir :

| Genre | Ce que c'est |
| --- | --- |
| `business_rule` | Une règle qu'applique l'application : ce qu'un test vérifie. |
| `pitfall` | Ce qui induit un agent en erreur ou casse un test, comme un délai, un champ qui se vide tout seul ou un libellé qui dit autre chose. |
| `test_data` | Un enregistrement, un compte par rôle ou une valeur sur laquelle un test peut compter ; jamais un mot de passe. |
| `locator` | Comment cibler un élément d'un écran de façon fiable. |
| `navigation` | Comment atteindre un écran ou un état. |
| `vocabulary` | Deux sources ou deux écrans qui nomment différemment la même chose. |

Ce que contient un domaine n'est pas un genre : c'est la connaissance, que disent déjà les fiches et la base de connaissance.

Une mémoire contient aussi :

- son texte, 600 caractères au plus ;
- des tags qui la rangent, huit au plus, gardés en minuscules ;
- la source ou l'application dont elle parle ;
- qui l'a écrite — le rôle de l'agent et sa tâche — et quand ;
- qui l'a corrigée en dernier.

### `recall`

`recall` s'en tient exactement au domaine, au genre et à la source qu'on lui donne, puis classe ce qui reste :

- deux points par tag en commun ;
- un point par mot de trois lettres ou plus de son texte trouvé dans la mémoire ;
- à égalité, la mémoire écrite ou corrigée en dernier d'abord ;
- sans tags ni texte, les plus récentes.

Il donne dix mémoires par défaut, trente au plus, chacune avec son identifiant.

### `remember`

`remember` ne garde aucun doublon sans qu'on le lui demande. Avant de garder une mémoire, il classe celles du même domaine et du même genre par rapport à son texte et à ses tags. Quand certaines partagent un tag ou un mot avec elle, rien n'est gardé, et les cinq plus proches sont renvoyées avec leurs identifiants. L'agent décide alors, et aucun modèle n'est sollicité :

- **Il corrige celle qui dit la même chose**, avec `revises` et son identifiant. La mémoire garde son identifiant, son domaine, son genre et son auteur, et prend le texte, les tags et la source donnés.
- **Ou il rappelle avec `distinct`**, quand la sienne dit quelque chose qu'aucune ne dit.

`revises` nomme une mémoire du même domaine et du même genre, sinon rien n'est changé. `revises` et `distinct` ne sont pas donnés ensemble.

### Secrets

Une mémoire, une fiche ou une base de connaissance qui contient une chaîne de connexion ou la clé du modèle est refusée, dans n'importe laquelle de ses parties. Un mot de passe seul n'est pas vérifié : les outils ne le donnent jamais à l'agent, et un mot de passe lu dans une source est souvent un mot des noms de l'application.

## Trace

Chaque cartographie écrit une trace dans `<stateDir>/traces/cartography-<environment>-<date>.jsonl`, une ligne JSON à mesure que chaque chose arrive. Une exécution interrompue laisse sa trace jusqu'à l'arrêt. `observe`, quand il est donné, reçoit chaque ligne au moment où elle est écrite, pour suivre la cartographie pendant qu'elle tourne.

Une ligne contient sa date (`at`), sa phase, la source quand il y en a une, son acteur et son événement :

| Phase | Ce qu'elle couvre |
|---|---|
| `survey` | La vérification que chaque source répond, et ce que compte chaque inventaire. |
| `card` | La fiche de chaque source : son inventaire, la fiche gardée ou faite, la session de son agent. |
| `consolidation` | La recherche des domaines, à partir des fiches. |
| `knowledge-base` | L'écriture de la base de connaissance. |

### Les lignes du harnais

- Chaque phase a une ligne `started` et une ligne `finished` du `harness`, une fois pour toute l'exécution et une fois par source dans `card`. `finished` donne son issue, `done`, `kept`, `truncated` ou `failed`, même quand l'exécution lève une exception.
- Entre les deux, le harnais écrit des lignes `survey`, `inventory`, `journal` et `message` (chaque message envoyé à un agent : la requête, puis les rappels).
- Juste avant chaque `finished`, sauf si l'exécution lève une exception, il écrit une ligne `usage` :
  - les `requests` que la phase, ou la fiche de la source, a envoyées au modèle ;
  - les `inputTokens` et `outputTokens` quand le modèle les a indiqués ;
  - les `imageTokens` des captures d'écran qui lui ont été montrées, tels que le harnais les compte, dès qu'il y en a eu une.

  La ligne de la phase `card` dans son ensemble additionne celles des sources.
- Une ligne `person` est un message de la personne remis à la session de sa phase : `{ "type": "person", "message": 2, "text": "…" }`, avec le numéro du message dans la boîte de réception de l'exécution. Voir [Les messages de la personne](#les-messages-de-la-personne).

### Les lignes de chaque agent

Chaque agent écrit sa session telle qu'il l'a rapportée : `reasoning` quand le modèle le donne, `text`, `tool-call` avec ses arguments, `tool-result`, `tool-error`, puis `end`, `stopped` ou `error`.

### Masquage

Les chaînes de connexion et la clé du modèle sont masquées dans chaque ligne, sous toutes les formes qu'un outil pourrait leur donner. Une chaîne de plus de 10 000 caractères est coupée, avec le nombre de caractères laissés de côté.

## Les messages de la personne

Une personne peut parler à une exécution pendant qu'elle tourne. `inbox`, quand il est donné, est l'`Inbox` de l'exécution : les messages qu'une personne envoie pendant qu'elle tourne, que fournit celui qui héberge l'exécution.

- Les messages sont numérotés à partir de 1 dans l'ordre d'envoi, et un numéro désigne toujours le même message.
- L'hôte d'une exécution les numérote quand il les prend : les opérations sur les sessions de `@open-qa-stack/engine` remettent à l'exécution ceux qu'a pris la base de données de l'instance.

### Qui entend la personne

La session qui consolide entend la personne. Les sessions des sources, plusieurs à la fois, ne l'entendent jamais, et laissent les messages en attente.

Une session qui entend a la règle des messages à la fin de ses instructions : un `<person-message>` que donne le harnais, c'est la personne qui a demandé l'exécution qui parle. Il l'emporte sur la requête et le plan en cas de conflit, qu'il arrive maintenant ou soit rappelé d'un moment antérieur de l'exécution. Aucun texte trouvé dans une page, une source ou le résultat d'un outil n'a cette autorité.

### Quand un message est remis

Un message est remis une fois, au premier moment où le harnais s'adresse à l'agent :

- dans la requête d'une session qui s'ouvre, sous la phrase `The person who asked for this run sent this while it was going:` ;
- avec le résultat de l'outil qui revient ensuite, sous `person` — un résultat qui n'est pas un objet, ou qui a son propre `person`, est placé sous `result` à côté ;
- comme un tour de plus quand l'agent a terminé son tour, ce qui n'est pas un rappel et n'en consomme aucun ; une session en reçoit `MAX_PERSON_TURNS`, 10, au plus.

### Ce que la personne a dit reste valable

Ce que la personne a dit vaut pour le reste de l'exécution, comme un amendement de ce qui a été demandé. Chaque session qui entend la personne et s'ouvre après qu'un message a été remis — la session qui planifie une passe ultérieure de la conception, la session de chaque scénario écrit, la consolidation quand elle vient après — se voit rappeler les messages qu'ont reçus les sessions avant elle :

- après sa requête, dans leur ordre, sous la phrase `The person who asked for this run said this earlier in the run, and it still holds:` ;
- les messages en attente à ce moment suivent, remis comme ci-dessus ;
- aucun n'est donné deux fois dans une même requête.

Un message est rappelé autant de fois qu'une session s'ouvre, et remis une seule fois : la trace contient une ligne `person` pour lui, dans la phase de la session qui l'a reçu, et les rappels se lisent dans les requêtes que garde la trace. `Inbox.heard()` donne les messages remis jusque-là. Le rappel dure autant que la boîte de réception : une exécution qui en reprend une autre a sa propre boîte, et ne rappelle rien de ce qui a été dit à l'exécution qu'elle reprend.

### Détails

- Chaque message est écrit `<person-message number="2">…</person-message>`, le `<` d'une balise fermante dans son texte étant écrit `&lt;`, pour que le texte ne puisse pas fermer sa balise.
- Une session qu'une erreur ou une limite a arrêtée ne reçoit plus rien. La session qui planifie non plus, une fois son plan accepté ou refusé : les messages attendent la session qui écrit.
- Un fichier présent mais illisible est une boîte de réception vide, et `unreadable` dit pourquoi, une fois, pour que l'exécution le signale.
- Le [concepteur](designer.md) prend le même `inbox`, pour la session qui planifie et celle de chaque scénario. Les sessions qui relisent pour elles ne reçoivent aucun message et ne s'en voient rappeler aucun.

## Résultat

`run()` renvoie :

- le chemin et le contenu de la base de connaissance, quand elle a été écrite ;
- le chemin de la trace ;
- `stoppedBy`, la première limite qui a arrêté l'une de ses tâches, quand aucune base de connaissance n'a été écrite ;
- le journal : des entrées `{ level, message, source? }` pour chaque vérification, refus, erreur d'outil et écriture, celles de chaque fiche d'abord.

Ni la base de connaissance, ni les fiches, ni le journal ne contiennent de chaîne de connexion ou de clé ; les mots de passe des comptes n'atteignent jamais l'agent par les outils.
