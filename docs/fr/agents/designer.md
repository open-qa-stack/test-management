# Concepteur

[English](../../en/agents/designer.md) · **Français**

Le concepteur écrit les tests Playwright que demande une consigne. Deux agents se partagent le travail : l'un explore l'application et propose un plan de test, l'autre écrit et exécute chaque test de ce plan. Le harnais vérifie chaque étape — un plan ne peut s'appuyer que sur ce que les agents ont vu et lu, un test que sur son plan — si bien que ce qui arrive sur la branche est soit un test fiable, soit un échec expliqué.

## Lancer une conception

`new Designer(options).run()` écrit autant de tests que la consigne en demande, à partir de la consigne et de la [base de connaissance](knowledge-base.md) du dépôt de tests, sur une nouvelle branche locale, après un plan de test :

```ts
const charter = resolveCharter(config.charter);
const said = writerCharter(charter.rules, config.repository);
const outcome = await new Designer({
  config,
  repositoryRoot,
  env,
  runtime,
  writerCharter: said,
  runner,
  brief: "Test the search of a customer and their profile.",
}).run();
```

| Option | Ce que c'est |
| --- | --- |
| `config` | La configuration résolue. |
| `repositoryRoot` | Le chemin du dépôt de tests. |
| `env` | Les variables d'environnement que nomme la configuration. |
| `runtime` | Un `AgentRuntime`. |
| `runner` | Un `TestRunner` qui exécute chaque test contre l'application, comme le `TrialRunner` du harnais. |
| `writerCharter` | Les instructions système de l'agent qui écrit les tests, que l'appelant compose à partir de la charte de test. |
| `brief` | Ce qu'il faut tester, dans les mots du développeur : un domaine, un ticket, une règle, un parcours. Sans elle, le concepteur travaille sur toute la base de connaissance. L'agent la reçoit entre des balises `<brief>` que son propre texte ne peut pas fermer. |
| `inbox` | L'`Inbox` du run. Elle permet à une personne de parler à la session qui planifie et à la session de chaque scénario tant qu'elles sont ouvertes, jamais à une session qui relit pour elle. Ce qu'elle a dit est rappelé à chacune de ces sessions qui s'ouvre ensuite, dans cette conception et dans les passes suivantes du run : voir [les messages de la personne](cartographer.md#les-messages-de-la-personne). |
| `reviewPlan` | `false` par défaut. Activée, l'agent qui relit les plans est interrogé sur les doublons, dans des sessions à lui. |
| `planReview` | Un `PlanReview` de `@open-qa-stack/domain` qui décide si le plan de test peut être exécuté. Par défaut, tout plan est accepté tel quel. |

Les autres options sont décrites dans les sections qui les concernent : `branch`, `continuedBranch`, `routes`, `ledger`, `api`, `apisApart`, `round`, `maxScenarios`, `planned`, `reviewTests`, `reviewCode`, `check`, `screenshots`, `questionWaitMs` et `observe`.

### Deux agents

Chaque agent a ses propres instructions système, ses propres outils et ses propres sessions :

- L'agent qui **planifie** travaille avec `PLANNER_INSTRUCTIONS` : sa méthode, chaque étape avec ce qui la termine, et les règles à l'origine de la plupart des refus d'un plan. Elles ne contiennent rien de la charte.
- L'agent qui **écrit** construit chaque test à partir de la fiche de son scénario. Son prompt contient sa méthode, suivie de `writerCharter`, ce que le harnais dit de la charte.

Chaque session est ouverte à part : les deux agents pourront donc recevoir des modèles différents dès que le runtime le permettra.

### La langue des tests

Les instructions des deux agents se terminent par la langue des tests, `design.testLanguage` de la configuration, l'anglais par défaut (`testLanguageRule`). Les titres des scénarios et des tests, leurs étapes et les intentions écrites dans leur code sont dans cette langue. Le code, noms compris, reste en anglais, et un texte qu'affiche l'application est cité tel qu'elle l'affiche. Les agents qui relisent ne reçoivent pas cette langue : ils n'écrivent aucun test.

## Le déroulé

1. **Dépôt de tests.** Le chemin doit être la racine d'un dépôt git qui a un commit, et :
   - aucun fichier suivi ne doit être modifié ;
   - aucun fichier non suivi ne doit se trouver hors du dossier d'état (`repository.stateDir`) et du dossier de la base de connaissance (`repository.knowledgeDir`) — la base de connaissance non suivie que laisse le cartographe n'arrête pas le run ;
   - la branche à créer ne doit pas exister.

   Sinon, le journal nomme chaque problème, aucune session ne démarre, et rien n'est écrit.

2. **Base de connaissance.** `<knowledgeDir>/knowledge-base.json` doit respecter son schéma. La requête de la session qui planifie donne à l'agent, dans l'ordre :
   - la consigne ;
   - une ligne par domaine de la connaissance, quelle que soit la consigne : son identifiant, son libellé, ce qu'il est, et combien d'éléments de chaque sorte les sources en contiennent, par exemple `- customers (Customers): The customers of the shop. 2 tables, 1 screen.`. Rien d'autre de la connaissance n'est donné : l'agent l'explore par niveaux (voir [La base de connaissance comme carte](#la-base-de-connaissance-comme-carte)) ;
   - les applications, chacune avec la façon dont l'agent s'y connecte pendant qu'il explore — avec son outil `fill` et le compte nommé, jamais un identifiant secret ;
   - l'appel suivant.

   Les règles d'un plan n'y sont pas répétées : chacune est une barrière du harnais, signalée quand elle refuse, ou une ligne des instructions système.

3. **Sessions.** Une conception se déroule en plusieurs sessions, chacune avec ses outils, ses surveillances et ses limites, et un navigateur qui ne démarre que si la session s'en sert : d'abord la session qui planifie, puis une session par scénario (voir [Les sessions](#les-sessions)).

4. **Branche.** Une fois les sessions terminées, une branche est créée à partir de la révision extraite, et reste extraite. Les tests gardés, l'état de la conception et le fichier du plan y sont commités avec l'identité et les hooks du dépôt. Rien ne contacte un dépôt distant, et ni une branche existante ni la configuration git ne sont modifiées. Le message de commit est `test: add <n> generated Playwright tests`, avec une ligne par test :
   - son chemin et le titre de son scénario ;
   - pour un test gardé en échec, `- <path>: failing (<cause>) at step <n>`, le numéro de l'étape où sa dernière exécution a échoué ;
   - pour un test inachevé, `- <path>: unfinished (<check>)`.

### La branche

La branche est `oqas/design-<date>` par défaut, par exemple `oqas/design-20261113T100000Z` ; `branch` donne un autre nom. La date nomme aussi la conception, son état et son plan. Une conception qui démarre dans la même seconde qu'une autre, dont la branche ou l'état existe déjà, comme peuvent le faire les tours d'un lot, est numérotée après elle : `design-20261113T100000Z-2`.

Une conception qui prolonge une conception précédente, comme le tour suivant d'une session, reçoit sa branche dans `continuedBranch`. Cette branche doit exister, et aucune autre n'est créée :

- La conception l'extrait avant de lire quoi que ce soit, si elle ne l'est pas déjà. L'agent qui planifie trouve alors les tests qu'elle contient parmi ceux du dépôt, et met de côté ce qu'ils couvrent. Ses tests sont commités sur cette branche.
- Quand la dernière conception sur cette branche a été arrêtée par une limite avant d'avoir clos chaque scénario de son plan accepté, la conception le reprend : elle n'ouvre aucune session pour planifier, et écrit les scénarios que ce plan a laissés sans test, tels qu'ils ont été acceptés, ce que nomme le journal. Seule une passe de leur sorte — d'API, visuelle ou des écrans — et de leur niveau les prend ; les autres planifient comme d'habitude.
- Avec des page objects, une conception arrêtée qui n'a écrit aucun test n'a commité aucun de ses page objects non plus : elle est planifiée de nouveau.

### Les sessions

**La session qui planifie.** L'agent qui planifie reçoit :

- les outils de la base de connaissance ;
- les outils de navigateur des applications de l'environnement de la base de connaissance, surveillés (voir [Les écrans](#les-écrans)) ;
- les outils de chaque source de connaissance du projet entier, ou rattachée à cet environnement, ou à aucun — documents, contrats, bases, code source et logs :
  - les outils d'une source rattachée seulement à des applications que la session ne teste pas le signalent à chaque réponse ;
  - les bases sont lues dans une transaction en lecture seule ;
  - les bases de `withoutFreeQuery` — celles dont le rôle ferait refuser toute requête libre, tel que le run les a trouvées — viennent sans l'outil qui en exécute une, qu'aucune requête, fiche ou réponse ne nomme alors ;
  - les logs masquent la valeur de chaque variable que nomme la configuration ;
- `<application>_call_api` sur la première API de chaque application ;
- `tests_list` et `tests_read`, pour les tests du dépôt ;
- `replay_steps`, quand des étapes planifiées auparavant peuvent être refaites ;
- `read_shared_browser`, quand la session a été demandée depuis un navigateur ;
- la [mémoire](cartographer.md#mémoire), pour garder (`remember`) et pour relire (`recall`) ;
- `ask_question`, `repair_tests` et `propose_plan`.

Il explore, puis soumet un plan de test (voir [Le plan](#le-plan)). La session n'a ni `run_test` ni `propose_test` : aucun test n'est exécuté avant qu'un plan soit accepté. Une fois le plan accepté, l'agent en est informé, ainsi que de la fin de sa session : tout appel d'outil ultérieur est refusé avec `The plan is accepted, and this session is over. Answer with one sentence; call no more tools.`

**La session de chaque scénario**, dans l'ordre du plan (voir [Écrire chaque test](#écrire-chaque-test)). Elle reçoit la fiche de son scénario et rien d'autre du plan, ni rien de la session qui a planifié : son navigateur s'ouvre sur l'interface, déconnecté, et ses surveillances démarrent vides. L'agent qui écrit reçoit :

- les outils de navigateur de l'application de son scénario seulement ;
- les outils des sources de connaissance que cite son scénario, et de celles qui disent pourquoi une exécution a échoué, logs et code source ;
- `recall` — et `remember` quand il répare un test qui a échoué dans la suite entière ;
- `playwright_search` et `playwright_read` ;
- `read_shared_browser`, quand la session a été demandée depuis un navigateur ;
- `ask_question` et `run_test` ;
- `try_cleanup`, pour un scénario qui écrit quand une base autorise un nettoyage (voir [le nettoyage d'un test qui écrit](#le-nettoyage-dun-test-qui-écrit)) ;
- `propose_test`.

Il n'a ni les outils de la base de connaissance ni `propose_plan`. Sa requête dit comment son test se connecte — par les lignes de sa fiche, qui lisent le compte dans `process.env`, ou, sans interface, par les variables nommées — et quels paquets un test peut importer, puis donne la fiche. L'agent exécute le test du scénario contre l'application, le corrige, et clôt le scénario, chaque exécution comptant dans les limites de la session.

**Limites et rappels.** Les limites de l'autonomie configurée s'appliquent à chaque session, recomptées de zéro. Un agent qui s'arrête alors qu'aucun plan n'est accepté, ou que son scénario est ouvert, reçoit jusqu'à trois rappels, avec où il en est et l'appel suivant :

- `No plan is accepted yet.` ;
- `The plan was last refused for: <codes>.` ;
- ou le scénario ouvert, par exemple `Scenario 1 of 3, list-orders: its last run failed (1 of 3).`, son test étant sinon `not run` ou `passed and is not closed`.

La recherche de chaque base dit dans sa description qu'une valeur des données d'un plan provient d'un résultat comme le sien.

## Les boucles en un coup d'œil

Chaque diagramme donne, pour un état, les événements qui peuvent suivre, et où chaque boucle se termine. Les sections suivantes donnent les règles ; les bornes nommées ici sont les leurs.

### Une conception

```mermaid
stateDiagram-v2
    [*] --> Checked: the test repository and the knowledge base are in order
    [*] --> Unstarted: one of them is not, the journal names each problem
    Checked --> Planning: the session that plans opens
    Planning --> Writing: the plan is accepted with scenarios
    Planning --> Succeeded: the plan is closed without a scenario (none)
    Planning --> Failed: no plan is accepted — sixth plan refused or session over with no scenario kept, or refused by the review
    Planning --> Stopped: a limit of the autonomy ends the session
    Writing --> Writing: a scenario is closed, the session of the next opens
    Writing --> Stopped: a limit of the autonomy ends a session
    Writing --> Counted: the last scenario is closed
    Counted --> Succeeded: every scenario has a test that counts, a duplicate or a reason
    Counted --> Failed: a scenario has none of the three
    Succeeded --> [*]: the tests, the state and the plan are committed on the branch
    Failed --> [*]
    Stopped --> [*]
    Unstarted --> [*]
```

Avec `design.passes`, une conception est une passe parmi plusieurs (voir [Les passes d'une conception](#les-passes-dune-conception)) : la passe suivante démarre une fois celle-ci terminée, et aucune ne démarre après une passe arrêtée ou qui n'a pas pu démarrer.

### Un plan

```mermaid
stateDiagram-v2
    [*] --> Exploring
    Exploring --> Submitted: propose_plan
    Exploring --> Reminded: the agent stops with no plan accepted
    Reminded --> Exploring: reminded, three times at most
    Reminded --> Closed: fourth stop, with the scenarios kept (session-end)
    Submitted --> Refused: a gate refuses the call, and the scenarios it refuses nothing in are kept
    Refused --> Exploring: the agent fixes what was refused
    Refused --> Closed: sixth call refused in a row (refused)
    Submitted --> Asked: the scenarios pass, are kept or set aside as duplicates
    Asked --> Submitted: propose_plan with the scenarios to add
    Asked --> Closed: propose_plan with no scenario (covered, or none with uncovered)
    Asked --> Closed: third duplicate in a row (exhausted)
    Asked --> Closed: the plan holds as many scenarios as it may (full)
    Asked --> Closed: the session ends (session-end)
    Closed --> Reviewed: the plan holds scenarios
    Closed --> [*]: it holds none
    Reviewed --> [*]: accepted and frozen, or refused by the review
```

Comment fonctionnent les compteurs et les scénarios gardés :

- Un appel que les barrières laissent passer remet à zéro le compteur des appels refusés, et un scénario gardé celui des doublons.
- Un appel refusé garde les scénarios qu'aucun refus ne nomme, comme le fait un appel accepté. Après ses motifs, il donne `The plan holds <n> scenarios: <ids>.`, chacun mis de côté comme doublon, puis ce qu'il faut envoyer ensuite : seulement les scénarios corrigés ou ajoutés.
- Un scénario qui porte l'id d'un scénario du plan le remplace une fois que les barrières le laissent passer ; d'ici là, le plan garde le précédent.
- Les barrières qui jugent le plan dans son ensemble, comme `PLAN-NEGATIVE`, lisent à chaque appel les scénarios qu'il contient avec ceux de l'appel.
- Un scénario d'un appel refusé sur lequel le harnais doit encore poser une question n'est pas gardé avant de l'être : le refus le nomme après `Not kept yet:`, pour qu'il soit renvoyé.
- Un agent qui s'arrête après un appel refusé reçoit un rappel : corriger ce qui a été refusé, ou clore le plan avec les scénarios qu'il contient.
- Les scénarios d'un appel auquel le harnais répond par une question ou un avertissement — sur l'élément d'un texte attendu, ou un résultat lié à l'état des données — ne sont pas encore gardés. Un appel sans scénario juste après ne clôt pas le plan, et apprend une fois qu'ils attendent une réponse ; le même appel renvoyé les laisse de côté, et clôt le plan.

### Un test

```mermaid
stateDiagram-v2
    [*] --> Checked: the harness submits the skeleton, before the agent is called
    [*] --> Open: a skeleton the harness does not submit
    Open --> Checked: run_test with the whole file
    Open --> Reminded: the agent stops while the scenario is open
    Reminded --> Open: reminded, three times at most
    Reminded --> Closed: fourth stop (SESSION-END), kept as passed when its last run passed, as unfinished otherwise
    Checked --> Open: a check refuses the text (TEST-…)
    Checked --> Ran: the checks accept it, the runner runs it
    Ran --> Passed: the run passed, twice for a test that writes
    Ran --> FailedRun: the run failed, or gave no verdict
    FailedRun --> Open: fewer than three failed runs, the agent repairs
    FailedRun --> Proposed: propose_test with a diagnosis
    Passed --> Proposed: propose_test
    Open --> Proposed: propose_test with unfeasible, confirmed by the same call again
    Proposed --> Open: refused (PROPOSE-…)
    Proposed --> Closed: accepted
    Checked --> Closed: fifth refusal of one code
    Proposed --> Closed: fifth refusal of one code
    Closed --> [*]: passed, failing with its cause, unfinished, duplicate or unfeasible
```

La session d'un scénario reçoit sa fiche une fois que le harnais a soumis le squelette : elle démarre dans `Open` après un refus, dans `Passed` ou dans `FailedRun` (voir [Écrire chaque test](#écrire-chaque-test)). Après `Closed`, tout appel de `run_test` et de `propose_test` est refusé avec `SCENARIO-CLOSED`, et le scénario suivant est écrit dans une session à lui.

## La base de connaissance comme carte

La base de connaissance indique à l'agent où chercher, sans limiter où il peut chercher. Trois outils la lisent :

| Outil | Ce qu'il donne |
| --- | --- |
| `knowledge_domain` | Prend un domaine. Avec le domaine seul, il donne les sources qui le contiennent, chacune avec son type, les outils de l'agent qui la lisent — comme `shop_guide_read_section` pour un document — ou le fait qu'aucun outil de l'agent ne la lit, et combien d'éléments de chaque sorte elle contient du domaine, par exemple `2 tables, 1 view`. Avec une source en plus, il donne ce que cette source dit du domaine : pour une source dont le workflow a écrit les fichiers de ses domaines, comme une base de données, le fichier markdown de chacun de ses propres domaines qui contient un élément du domaine — le rôle de chaque table, ses colonnes, ses liens — coupé après 8 000 caractères ; pour toute autre source, une ligne par élément que sa fiche place dans le domaine. |
| `knowledge_list` | Les éléments de la connaissance, une ligne chacun — sa source, son nom, le résumé de sa fiche et sa sorte — filtrés par une sorte (`kind` : `screen`, `table`, `view`, `operations`, `section`, `folder`), un `domain` ou des mots (`words`), quarante au plus, ceux qui reprennent le plus de mots en premier. Quand rien ne correspond, il le dit avec les sortes de la connaissance : la connaissance est une carte, pas une limite. |
| `knowledge_read` | Prend une source et l'un de ses éléments. Il donne la source avec les outils qui la lisent, l'élément avec ses champs clés et les faits de sa fiche, pour une table l'appel qui trouve l'une de ses lignes, les domaines auxquels il appartient, et, pour une source dont le workflow a écrit un export, la définition de l'élément tirée de cet export, coupée après 8 000 caractères. |

Détails :

- Un outil appartient à la source de connaissance ou à l'application dont le préfixe est le plus long début de son nom.
- Pour `knowledge_list`, un élément reprend un mot par son nom, le résumé de sa fiche et ses champs clés. Les mots se comparent sans tenir compte de la casse ni des accents, un mot correspondant à un autre qu'il commence, ou qui le commence, quand le plus court des deux a quatre lettres ou plus.
- Les outils d'une source lisent toute la source, pas seulement ce que la base de connaissance y place.

## Les écrans

Un test s'appuie sur des écrans que l'agent a vus. Les outils de navigateur sont ceux de `@open-qa-stack/tools`, avec, en plus dans leurs résultats, ce que l'agent a besoin de voir.

**Ouvrir une adresse** renvoie l'instantané de la page, chaque élément avec le locator qu'un test utilise pour lui, sans la référence de chaque élément ni l'adresse de chaque lien, dont un test n'a pas l'usage. La page que cite un appel qui a échoué est donnée de la même façon.

**`click`, `fill`, `select_option` et `check`** renvoient les lignes de l'instantané apparues après l'action (`appeared`), soixante au plus, et celles qui ont disparu (`gone`), vingt au plus.

Ils renvoient aussi une note (`note`) pour chaque valeur que contient un champ et que la page n'affiche plus à côté des champs après l'action — autrement dit, une recherche qui n'a rien trouvé. La note est donnée quand :

- une ligne disparue affichait la valeur ; ou
- pour une valeur que l'agent a saisie, un écran précédent l'affichait à côté des champs et l'action a retiré une ligne à côté d'eux, hors focus, comme une recherche filtre une liste — par exemple un nom complet affiché sur un écran et cherché sur un autre dont la recherche ne trouve qu'un prénom ou un nom. Une action qui ne fait qu'ajouter des lignes, comme celle qui signale un champ manquant, n'a rien filtré.

Aucune note n'est donnée quand une action précédente a trouvé la valeur, en changeant ce que la page affichait à côté des champs, hors focus, alors qu'une ligne l'y affichait. Une ligne que la recherche a trouvée puis qu'une action a retirée, comme une ligne supprimée, n'est pas non plus une telle valeur. La note dit :

`Nothing beside the fields shows "Ada Brennick" now, though a screen showed it: if you searched it, it matched nothing. Try a part of it, such as a first or a last name.`

La valeur, exactement telle que le champ la contenait, puisqu'une recherche peut tenir compte de la casse, compte comme cherchée en vain jusqu'à ce qu'une action la trouve. Un instantané d'une partie de la page, pris avec `within`, n'est pas ce à quoi l'action suivante est comparée.

**Un `click` qui a écrit dans l'environnement** — la page a envoyé une requête de méthode `POST`, `PUT`, `PATCH` ou `DELETE` — renvoie dans `wrote` que ce qu'il a changé reste changé pour toutes les exécutions suivantes, et qu'il faut le remettre en place sur les écrans ou partir de données à soi.

**Chacun de ces outils** renvoie dans `code` la ligne qu'un test écrit pour faire de même, telle que la donnent les [outils de navigateur](browser-tools.md).

**`goto` et chacune de ces actions** renvoient dans `action` leur numéro, à partir de 1, dans l'ordre où elles ont été faites, quelle que soit leur application, par exemple `{ "url": "…", "title": "…", "code": "await page.goto(\"/orders\");", "action": 1, "page": "…", "truncated": false }`. Le harnais garde chaque action avec son numéro, son outil, sa ligne de code et la valeur saisie ou choisie, quand elle a été donnée sous forme de texte : un plan cite les actions qui font ses étapes (voir [Le plan](#le-plan)).

**Les locators sont vérifiés sur la page.** Chaque fois qu'un instantané est lu, le harnais vérifie, avec le navigateur de la session et sans le modèle, le locator de chaque élément auquel l'instantané ne donne pas de locator propre, pour les lignes que la page n'affichait pas avant, deux cents au plus :

- par rôle et nom exact pour un élément qui a un nom, comme un titre ou une cellule ;
- par rôle et texte contenu pour un élément dont le nom contient une icône, tel que l'écrivent les outils de navigateur ;
- par son texte exact pour un élément sans nom qui affiche un texte, comme un paragraphe.

Il vérifie combien d'éléments le locator désigne, et si la page affiche celui qu'il désigne. S'il en désigne plusieurs, il en cherche un seul à l'intérieur des parties de la page qui contiennent le premier, les trois plus proches : une partie qui a un nom, comme sa ligne ou sa région, ou une partie reconnue à son seul rôle, comme son tableau, une boîte de dialogue ou un formulaire. Un élément dont le locator n'a pas pu être vérifié — au-delà de ce nombre, ou sur une page qui n'a pas pu être examinée — n'est jamais l'élément d'un texte attendu.

**Les descriptions** de `goto` et des actions disent ce qu'ils renvoient : ce qu'affiche la page, ou ce qui est apparu et ce qui a disparu, la ligne de code, et `"action", its number: a plan cites it in the steps the action does.`

Une application sans interface n'a pas d'outils de navigateur, et rien de ce qui suit qui lit les écrans ne s'applique à elle.

### Rejouer des étapes déjà planifiées

Le harnais garde chaque action avec l'appel de l'outil qui l'a faite, son nom et ses arguments. Une fois un plan accepté, les appels des étapes de chacun de ses scénarios sont gardés pour le reste de la conception, partagés par ses passes, ses tours et sa réparation (`routes` des options du concepteur).

Une session qui planifie plus tard reçoit `replay_steps` quand elle a l'outil de chaque appel de l'un d'eux. Par exemple, `{ "scenario": "sign-in", "steps": 2 }` refait, avec les outils de la session, les appels des deux premières étapes de ce scénario, dans l'ordre, maintenant :

- Chaque appel est numéroté et surveillé comme une action de l'agent : un plan cite donc les numéros qu'il donne, et ce qu'affichent les écrans est relu, car les données ont pu changer depuis.
- Il répond par les étapes faites, chacune avec les numéros de ses actions, et le résultat du dernier appel, par exemple `{ "replayed": [{ "step": 1, "action": "Open the sign-in page", "actions": [12] }], "last": { … } }`.
- Il s'arrête au premier appel qui échoue, et dit lequel dans `stopped`.
- Sa description nomme les scénarios qu'il connaît, quarante au plus, le dernier planifié en premier.

L'agent atteint en un appel le point de départ d'un parcours, au lieu de refaire chaque action qu'une session précédente a faite.

## Les sources

Un plan s'appuie sur ce que l'agent a lu. Les outils des sources de connaissance renvoient ce qu'ils renvoient toujours. Le harnais garde, pour chaque source, chaque texte et chaque nombre de ce que ses outils ont renvoyé, chaque valeur des variables que nomme la configuration masquée d'abord, jusqu'à 200 000 caractères, les plus anciens partant en premier.

- Un appel dont le résultat est une erreur ne lit rien.
- Un appel d'un outil d'une source de logs ou de code source compte comme un regard sur ce qu'a fait une exécution qui a échoué, de même qu'un appel d'un outil de n'importe quelle source pour une application sans interface (voir `TEST-LOOK`).

## Le navigateur montré par la personne

Une session demandée depuis un navigateur de l'instance donne `read_shared_browser` à l'agent qui planifie et à l'agent qui écrit. Il relit ce navigateur tel qu'il est maintenant, puisque la personne a pu avancer après sa demande :

- son application, son environnement, l'adresse et le titre de sa page ;
- ce qu'affiche la page, sous forme d'arbre d'accessibilité avec le locator de chaque élément sur lequel on agit ;
- une capture de la page, mots de passe masqués, pour un modèle qui lit les images.

Une capture impossible laisse le texte seul, avec la raison. Un navigateur fermé entre-temps reçoit une erreur qui dit de travailler à partir de ce qu'en dit la requête.

## Questions

L'agent qui planifie et l'agent qui écrit peuvent poser une question avec `ask_question` quand la connaissance et les écrans les laissent hésiter entre plusieurs choix : la question, et les réponses qu'ils envisagent, quatre au plus.

- Une conception pose cinq questions au plus. Au-delà, l'agent doit décider et dire pourquoi.
- Une personne qui a demandé à être interrogée — l'option `questionWaitMs` de la conception, avec une boîte de réception — est interrogée d'abord : le prochain message qu'elle envoie dans le délai est la réponse.
- Sinon, ou une fois le délai écoulé, l'**arbitre** répond à sa place. C'est un agent à part, dans une session à lui avec `give_answer` pour seul outil, qui sait ce que la personne a demandé, sur quoi travaille l'agent et quelle est sa question. Il décide comme le ferait un testeur exigeant, ou envoie l'agent regarder là où se trouve la réponse — l'écran, la spécification, les données — plutôt que de le laisser deviner.
- Un arbitre qui ne répond pas laisse l'agent décider.

Chaque question et chaque réponse sont écrites dans le journal, avec qui a répondu.

## Refus

Chaque refus de `propose_plan`, `run_test` et `propose_test` donne chaque motif sur une ligne à part, qui commence par `Refused (<code>):`, puis se termine par `Nothing else was refused.` : l'agent corrige tout d'un coup. Un refus de `propose_plan` dit ensuite quels scénarios le plan contient, s'il en contient (voir [Le plan](#le-plan)). Le journal donne chaque motif avec son code en tête, par exemple `[PLAN-ID] The plan was refused by the harness: …`, si bien qu'un essai se note en comptant les codes.

### Le même refus, encore et encore

Le harnais compte, pour le plan et pour chaque scénario, combien d'appels chaque code a refusés ; le compteur d'un scénario repart à zéro quand son test s'exécute. À partir du troisième refus d'un même code, l'agent ne reçoit plus que ce que cette barrière accepterait, après `Third refusal for the same reason. Do this:` (puis `Fourth`, `Fifth`) :

| Code | Ce que l'agent reçoit |
| --- | --- |
| `TEST-ONE`, `TEST-STEPS` | Le squelette du scénario. |
| `TEST-VALUE`, `TEST-POLARITY` | Toutes les assertions de chaque étape refusée, pas seulement celles des textes qui manquent, pour qu'un modèle n'abandonne pas les autres, écrites comme le squelette les écrit (voir [Écrire chaque test](#écrire-chaque-test)), par exemple `Step 2 must hold all of these, with its actions:` puis `await expect(page.getByRole("row", { name: "ORD-1042 Mira Veldane" })).toBeVisible();`. |
| `TEST-ACTION` | Les lignes de code que le plan donne pour l'étape, ou, s'il n'en donne aucune, celles que les outils de navigateur ont renvoyées en dernier. |
| `TEST-LOCATOR` | Les éléments les plus proches que les écrans ont affichés. |
| `PLAN-DATA` | L'outil qui lit la source et les cinq derniers textes qu'il a renvoyés. |
| `PLAN-SHOWN`, pour une valeur que le scénario invente et qu'aucun champ n'a contenue | La saisir et attendre ce que l'écran a répondu, avec la dernière ligne de code qui a rempli un champ. |
| Tout autre code | Son premier refus seul. |

Le cinquième refus d'un même code clôt le scénario, et le journal l'enregistre comme une erreur. Dans les deux cas, sa session est terminée :

- Quand une exécution de son test a donné un verdict, le texte de la dernière de ces exécutions est gardé tel qu'il s'est terminé : réussi, ou en échec avec la cause `test` et la preuve `closed by the harness after 5 refusals for <code>`, l'état donnant le code dans `closedBy`. L'agent reçoit `Scenario <id> was closed by the harness after 5 refusals for <code>, with the test of its last run: <outcome>.`
- Sinon, son test est gardé comme inachevé (voir [État de la conception](#état-de-la-conception)). L'agent reçoit `Scenario <id> was closed by the harness after 5 refusals for <code>; its test is kept as unfinished.`

Trois règles encore :

- Le sixième plan refusé par les barrières arrête la conception, comme le fait un plan refusé par la revue.
- Un plan refusé qui revient avec les mêmes scénarios sans aucune action de navigateur entre-temps l'apprend une fois, avant ses refus : les mêmes refus tiennent, et l'agent fait ce qu'ils demandent ou laisse les scénarios de côté dans `uncovered`.
- Les textes qu'un scénario fait disparaître à la même étape sont signalés en un seul refus.

### Quand un texte compte comme observé

Un texte est observé dans ce qu'ont renvoyé les outils quand, ses espaces réduits et sans tenir compte de la casse, il fait partie de l'un de leurs textes. Un texte de moins de trois caractères n'est pas vérifié. Les caractères d'une police d'icônes comptent comme des espaces : un écran en affiche un dans le nom d'un élément, et un modèle qui recopie ce nom l'omet.

## Le plan

Aucun test n'est exécuté avant qu'un plan soit accepté : la session qui planifie n'a ni `run_test` ni `propose_test`. `propose_plan` prend autant de scénarios que la consigne en demande, chacun vérifiant quelque chose que les autres ne vérifient pas — un par règle métier, information ou comportement dont parle la consigne. Chaque test réalise un scénario. Les scénarios sont soumis en plusieurs appels, et le harnais met de côté les doublons : voir [les scénarios d'un plan, demandés jusqu'à couvrir la consigne](#les-scénarios-dun-plan-demandés-jusquà-couvrir-la-consigne).

### Ce que contient un scénario

- Un slug à lui (`id`), qui nomme le fichier de son test, un titre (`title`) et son intention (`intent`).
- Sa sorte (`kind`) — `functional`, `visual`, `accessibility` ou `other`. Le nom d'un niveau donné là, comme `smoke`, est lu comme `functional` plutôt que refusé, le niveau étant indiqué dans `level`.
- Son cas (`case`) : `negative` quand la saisie ne correspond à rien, est erronée ou interdite, `nominal` sinon.
- La seule application (`application`) qu'il concerne, et le domaine (`domain`) de la base de connaissance dont il vient.
- Les sources (`sources`) sur lesquelles il s'appuie, chacune une source et, quand il en nomme un, un de ses éléments. Une source est une source de connaissance de l'environnement ou une application, que la base de connaissance la liste ou non.
- Ses données (`data`) : chaque valeur que son test saisit, avec la source ou l'application dont l'outil l'a montrée, ou `made-up` pour une valeur qu'il invente.
- Ses étapes (`steps`), une à huit. Chaque étape a :
  - une action (`action`) de l'utilisateur ;
  - dans `actions`, les numéros des actions de l'exploration qui l'ont faite, dans l'ordre où un test les fait, tels que les ont donnés les résultats des outils de navigateur — aucune pour une application sans interface. Des scénarios peuvent citer les mêmes actions, comme celles qui connectent ;
  - zéro à quatre attendus (`expects`), chacun un résultat (`result`) en une phrase avec les textes exacts que l'écran affiche alors (`shows`) et ceux qu'il n'affiche plus (`absent`).

Le harnais numérote les étapes à partir de 1, et les attendus de l'étape `n` à partir de `n.1`. Une source sans aucun outil n'est soumise à aucune des barrières qui la lisent, et un texte ou une valeur de moins de trois caractères n'est pas vérifié.

### Comment le harnais inscrit le plan

L'agent n'écrit ni ligne de code ni locator. Une fois les barrières passées, le harnais inscrit le plan :

- chaque étape reçoit dans `code`, à la place de `actions`, les lignes de code des actions qu'elle cite, dans l'ordre cité ;
- chaque attendu reçoit dans `elements` l'élément dans lequel les écrans ont affiché chacun de ses textes — son texte (`text`), son `locator`, et s'il s'agit d'un champ (`field`), qui contient le texte comme valeur — tel que le squelette d'un test l'a trouvé auparavant (voir [Écrire chaque test](#écrire-chaque-test)).

Un texte qu'aucun écran n'a affiché dans un élément n'a pas d'entrée : son test le trouve par son texte. De même pour une partie du texte d'un élément, qu'un instantané donne sur une ligne de rôle `text`, comme une phrase d'un paragraphe qui contient aussi un bouton : aucun élément ne l'affiche en entier, et un locator par texte exact n'en trouverait aucun. Le plan relu, gardé et écrit dans son fichier est le plan inscrit.

**Quel élément.** L'élément d'un texte vient seulement de l'écran de son étape :

- pour un texte attendu affiché, ce que la page affichait entre la dernière action que cite l'étape et l'action suivante ;
- pour un texte attendu disparu, ce que les actions de l'étape ont retiré, puis tout écran vu.

Un texte qu'un autre écran a affiché dans un élément — le même nom dans une ligne d'une liste et dans le titre d'un profil — ne reçoit jamais l'élément de cet autre écran. Le locator de chaque élément a été vérifié sur la page pendant que l'écran affichait sa ligne (voir [Les écrans](#les-écrans)). Le harnais prend d'abord un élément que son locator désignait seul. À défaut :

- un élément dont le locator ne désignait rien de ce qu'affichait la page est une erreur, `PLAN-ELEMENT` ;
- un élément dont plusieurs partagent le locator fait l'objet d'une question, une seule fois, dans un résultat de `propose_plan` qui n'est pas un refus et commence par `The plan is not accepted yet.` :
  - une **proposition**, numérotée, quand le harnais a trouvé le locator de l'un d'eux seul, que l'agent vérifie, par exemple `Proposal 2: "Due" (scenario list-orders, expect 1.1) is shown by 2 elements of shop. The harness proposes to assert it on one of them alone: page.getByRole("region", { name: "Late orders" }).getByRole("heading", { name: "Due", exact: true }). Check that it is the element you mean: if it is, put 2 in accepts. Otherwise expect a more precise text, such as the text of the whole row.` ;
  - un **avertissement**, numéroté, quand il n'en a trouvé aucun, que l'agent confirme quand n'importe lequel des éléments convient.

L'agent soumet de nouveau le plan avec, dans `accepts`, les numéros qu'il accepte :

- Une proposition acceptée est inscrite avec le locator proposé.
- Un avertissement accepté, et tout ce qui est resté sans réponse, est inscrit avec le locator qu'ils partagent et leur nombre, `count` : son assertion vaut pour n'importe lequel d'entre eux.
- Rien n'est demandé deux fois, le journal enregistre chaque question et la façon dont elle a été réglée, et un résultat qui pose une question ne compte pas comme un plan refusé.

Les actions que cite un scénario d'une application sans interface sont laissées de côté.

### Ce qu'un champ ne fait que répéter

Avant ses barrières, le harnais retire d'un scénario fonctionnel d'une application avec interface ce qu'un champ ne fait que répéter. Dans une étape dont l'action saisit — au sens de `PLAN-INPUT` — sans enchaîner une autre action avec `and` ou `then`, et qu'une autre étape suit, il retire chaque texte que l'étape affiche (`shows`) et qui est, espaces et casse mis à part, une valeur des données du scénario qu'aucun écran n'a affichée à côté des champs. Le champ contient la valeur quoi que réponde l'application : le résultat est donc ce qu'attend une étape suivante.

- Un texte qu'une ligne à côté des champs a affiché, comme la cellule de la ligne trouvée par une recherche, est ce que l'application a répondu, et reste.
- La dernière étape, et celle qui saisit puis envoie, gardent ce qu'elles affichent : l'application peut répondre avec la valeur, comme la ligne d'un client qu'elle a enregistré.
- Les barrières numérotent les attendus tels que l'agent les a écrits, et passent un attendu que le harnais a laissé sans texte ; le plan relu et gardé est sans lui.

Le harnais ne le fait pas dans le dos de l'agent : une fois le plan accepté, le résultat de `propose_plan` indique chaque texte retiré, et le journal l'enregistre, par exemple `The harness took "Quill Zed" out of expect 2.1 of scenario search-unknown-customer: the field echoes what the step types.`

### Les barrières d'un plan

Un plan est refusé, et l'agent peut en soumettre un autre, quand :

| Code | Cause |
| --- | --- |
| `PLAN-ID` | Deux scénarios partagent un slug. |
| `PLAN-SECRET` | Le plan contient un secret de la configuration — une chaîne de connexion ou la clé du modèle — dans ce que l'agent a écrit, dans une ligne de code d'une action qu'il cite ou dans ce que cette action a saisi : il est écrit dans un fichier du dépôt de tests. Les identifiants des comptes de test ne sont pas des secrets : un plan et un test peuvent les contenir. |
| `PLAN-ADDRESS` | Un texte qu'un scénario attend, affiché ou disparu, contient une adresse de la configuration, comme une ligne d'une page qui affiche l'URL d'un service : aucun test ne peut contenir un hôte, et aucun texte d'un plan accepté n'est retiré ensuite, donc le plan est refusé tant que l'agent peut encore laisser ce texte de côté. Le refus dit par exemple : `scenario a, expect 1.1, names "BACKEND: http://localhost:8090", which holds http://localhost:8090, an address of the configuration: no test may hold a host. Leave this text out, and expect another text the screen showed after the step, such as a heading, a row or a message.` Ou une étape cite une action dont la ligne de code contient une telle adresse — l'agent a quitté les écrans de son application, pour la documentation d'une API par exemple : le test ne pourrait pas être écrit, donc le plan est refusé, et l'agent invité à faire l'étape sur les écrans de l'application ou à dire dans `uncovered` ce que seule une autre adresse offre. |
| `PLAN-NEGATIVE` | Le plan contient deux scénarios fonctionnels de niveau `functional` ou plus, et aucun n'est négatif : ce qui répond à une saisie erronée est un comportement d'un écran, que ne vérifient ni un test `smoke` ni un parcours, donc une passe d'un autre niveau n'en demande aucun. Un plan d'un tour ultérieur n'en demande pas non plus, les tours précédents en ayant eu. |
| `PLAN-EXPECT` | Un scénario fonctionnel n'a aucun attendu, ou un attendu ne nomme aucun texte. |
| `PLAN-RESULT` | Un scénario fonctionnel d'une application avec interface ne nomme aucun texte que l'agent a vu apparaître sur un écran après l'une de ses actions, parmi ceux qu'il affiche (`shows`), ni disparaître, parmi ceux qui sont absents (`absent`). Ce qu'affiche la page une fois une adresse ouverte est un résultat de cette action, comme ce qu'un clic a fait apparaître : un scénario qui ouvre une page par son adresse et attend ce qu'elle affiche passe. La ligne d'un champ n'est pas un résultat, qu'elle apparaisse ou disparaisse, vide ou non : ni le nom du champ ni la valeur saisie ne comptent, et la ligne change quand le champ ne fait que gagner ou perdre le focus. |
| `PLAN-READ` | Un scénario cite une source dont rien n'a été lu : aucun appel de l'un de ses outils n'a réussi, ou, pour une application avec interface, aucune de ses pages n'a été ouverte, lue ou manipulée. Le refus nomme l'outil à appeler. |
| `PLAN-DATA` | Une valeur des données vient d'une source ou d'une application, et n'a été observée dans rien de ce qu'ont renvoyé ses outils, ou dans aucun instantané de l'application sinon dans un champ qui contient une valeur saisie par l'agent : ce que l'agent a saisi n'est pas une valeur donnée par l'application. L'adresse vers laquelle un clic a mené l'application compte comme donnée par elle, si bien que l'identifiant d'un enregistrement qu'aucune ligne d'un écran n'affiche peut être une valeur des données ; une adresse que l'agent a ouverte lui-même, non. Une valeur qui est le nom d'un compte de test est signalée comme telle : les actions qui connectent donnent le compte par sa référence. |
| `PLAN-MADE-UP` | Une valeur des données est dite `made-up`, et la première ligne des écrans d'une application qui la contenait entière — sans lettre ni chiffre juste avant ou après, pour que 300 ne soit pas lu dans 3000 Bern — n'était pas un champ, ou un outil d'une source de connaissance l'a renvoyée avant qu'un champ d'un écran la contienne : l'agent l'a lue avant de la saisir, s'il l'a jamais saisie. Une source qui la renvoie ensuite, comme une base qui contient la ligne que le test a enregistrée, a lu ce que le test a produit. Le refus nomme la source à donner à la place, par exemple `{ "value": "Mira Veldane", "from": "shop" }`. |
| `PLAN-SHOWN` | Un texte qu'un scénario affiche (`shows`), ou un texte absent (`absent`), n'a été observé sur aucun écran de son application, même une valeur que son test saisit, que l'écran affiche une fois que l'agent l'a saisie dans un champ : le refus nomme l'étape et l'outil qui la fait, d'après son action — celui qui saisit pour une étape qui saisit, entre ou cherche une valeur, celui qui ouvre une adresse pour une étape qui navigue, va à une page ou la visite, celui qui clique pour une étape qui clique, appuie, ouvre ou touche, les outils de navigateur sinon, comme pour une étape qui choisit une option — et dit de copier un texte apparu après, ou, pour un texte absent, un texte disparu, par exemple `Do step 2, "Open the order ORD-1042", with shop_click, then copy a text that appeared after it, as the screen gives it.` ; pour un texte affiché qui est une valeur inventée (`made-up`), le refus dit de la saisir et de faire l'étape, puis d'attendre ce que l'écran a répondu, le champ ne faisant que répéter la valeur. Pour une application sans interface, il n'a été observé dans rien de ce qu'a renvoyé un outil, et ne fait pas partie d'une valeur que le scénario invente (`made-up`) pour un texte affiché, ni d'une valeur de ses données pour un texte absent. Un test trouve un texte tel que l'écran le donne, ce qu'une base peut donner autrement. Un texte absent que les écrans de l'application n'ont affiché que dans un champ est refusé aussi : le champ garde ce que l'agent a saisi quoi que réponde l'application, et le refus dit d'attendre disparu un texte que l'action a retiré, comme une ligne que la recherche a filtrée. |
| `PLAN-SHOWN` | Signalé une fois que rien d'autre n'est refusé dans son scénario : un texte qu'une étape attend affiché, que l'écran n'a pas affiché après la dernière action que cite l'étape, alors qu'il l'a affiché après une autre : un test vérifie ce qu'attend une étape une fois sa dernière action faite. Un champ affiche sa valeur quand l'agent ne l'a pas saisie, comme un montant dont l'application a rempli un formulaire. L'étape et son attendu relèvent de deux écrans, et un test écrit à partir des actions citées ne trouverait pas le texte : le refus nomme l'action après laquelle l'écran l'a affiché, par exemple `it showed it after the action 6`. |
| `PLAN-INPUT` | Pour une application avec interface, un scénario fonctionnel n'a pas de données, et l'action d'une étape saisit une valeur — elle dit de taper, entrer, remplir ou chercher quelque chose, la touche Entrée mise à part — que son test ne pourrait pas saisir : le refus dit de mettre la valeur dans les données, venant de l'application pour une valeur que ses écrans ont affichée ou `made-up` pour une valeur que le test invente, par exemple `{ "value": "zqxw", "from": "made-up" }`, et qu'une étape qui ne saisit rien, comme celle qui laisse un champ vide, dit plutôt ce qu'elle clique. Un scénario négatif qui ne saisit rien n'a pas besoin de données. Un texte affiché par un scénario que les écrans n'ont montré que dans des champs est refusé aussi, avec ou sans données : dans une valeur saisie par l'agent, que le champ répète quoi que réponde l'application — le refus dit d'attendre ce que l'application a répondu à côté des champs — ou dans le nom d'un champ, qu'aucun texte de la page ne contient — le refus dit d'attendre un texte à côté des champs, comme un titre, une ligne ou un décompte. Une valeur qu'un champ contenait sans que l'agent l'ait saisie, comme celle d'un formulaire rempli par l'application, est ce qu'affiche l'application. Quelle que soit la sorte du scénario, une action citée par une étape qui a saisi ou choisi une valeur donnée sous forme de texte — l'identifiant d'un compte n'en est pas une — est refusée aussi quand la valeur n'est ni une valeur des données, ni une partie de l'une assez longue pour être vérifiée, ni vide : la ligne de code de l'action saisirait ce que son test n'a pas le droit de saisir. Le refus dit de mettre la valeur dans les données, ou de refaire l'étape avec une valeur des données et de citer cette action ; pour une valeur qui est le nom d'utilisateur ou le mot de passe d'un compte, saisie sous forme de texte, il dit de refaire l'étape avec la référence du compte dans l'outil `fill`, et de citer cette action. |
| `PLAN-NOMINAL` | Un scénario nominal d'une application avec interface attend absent (`absent`) un texte qui contient une valeur de ses données que l'agent a saisie dans un champ, et qu'un écran a affichée à côté des champs, alors qu'aucune étape précédente n'attend la valeur dans `shows` : ce qu'il cherche ne trouverait rien. Une étape précédente qui l'affiche fait que le scénario retire ce qu'il a créé ou trouvé. Le refus dit de mettre le texte dans `shows`, de rendre le scénario négatif, ou, quand une étape le retire, de l'afficher dans l'étape précédente, et, quand les écrans n'ont rien trouvé, d'essayer une partie de la valeur, comme un prénom ou un nom. Un scénario nominal dont les étapes saisissent est refusé aussi quand une valeur qu'il saisit est une valeur que les écrans ont cherchée en vain, comme l'a signalé la note (`note`) d'une action : un scénario nominal trouve ce qu'il cherche. Un scénario saisit les valeurs de ses données que nomment les actions de ses étapes de saisie, ou, quand elles n'en nomment aucune, chaque valeur de ses données qu'un champ a contenue ; une valeur sur laquelle il ne fait que cliquer, comme le nom de la ligne qu'il ouvre, n'est pas saisie. Le refus dit de remplacer la valeur, dans les données et dans l'étape qui la saisit, par une partie de celle-ci, comme un prénom ou un nom, que l'outil `fill` de l'application a cherchée et trouvée, et d'attendre ce qu'il a trouvé, ou de rendre le scénario négatif. |
| `PLAN-LEVEL` | Le niveau d'un scénario ne correspond pas à ce que ses actions citées ont parcouru, ou n'est aucun de ceux demandés : un test `smoke` qui fait plus qu'ouvrir une adresse, un test `functional` dont les actions ont parcouru plusieurs écrans, un test `business` resté sur un seul. Le refus nomme les écrans, par leur route, et le niveau qui convient quand le plan le demande ; sinon, le refus demande de laisser le scénario de côté et de dire dans `uncovered` le niveau qu'il lui faut, et ne suggère jamais un niveau que le plan ne demande pas. |
| `PLAN-VISUAL` | Dans la passe des tests visuels, un scénario a une autre sorte que `visual` : les autres tests de la consigne sont déjà écrits. Le refus dit de lui donner la sorte `visual` quand il mène à un état d'un écran qui vaut d'être comparé à sa référence, ou de le laisser de côté. |
| `PLAN-RESTORE` | Une étape qui restaure (`restores`) n'est pas une étape qu'un test peut exécuter quoi qu'il se soit passé avant, voir [Ce qu'un test fait aux données](#ce-quun-test-fait-aux-données) : un scénario dit en lecture seule en a une ; un scénario fait disparaître un texte puis le ramène, et aucune étape ne dit qu'elle restaure ; l'étape qui restaure commence par une action qui n'ouvre aucune adresse ; ou elle attend un texte que le scénario a écrit lui-même, ce qui ne remet rien en place. |
| `PLAN-CALL` | Un scénario des écrans cite un appel de l'API qui n'a pas répondu un statut de 200 à 299, voir [Préparer les données par l'API](#préparer-les-données-par-lapi) : un appel prépare les données d'un test ou les remet en place, et réussit. Ce qu'une API répond à un appel erroné relève d'un test de l'API. |
| `PLAN-SCREENLESS` | Là où les API sont testées dans des passes à elles, un scénario d'une application qui n'a aucun écran dans l'environnement : ses tests sont ceux de son API, planifiés dans cette passe. Un parcours qui appelle une telle application en chemin relève de l'application sur les écrans de laquelle il commence. |
| `PLAN-VISUAL-DATA` | Un scénario d'un plan de tests visuels dont la dernière action mène à un écran qui affiche ce que le run a écrit : l'identifiant d'un enregistrement créé par un agent, ou une valeur qu'un scénario d'une passe ou d'un tour précédent a inventée et écrite, et que son test a laissée dans l'application. Une référence prise alors la contient, et échoue une fois les données remises en place ; l'agent la retire et rouvre l'écran, ou laisse le scénario de côté. Un identifiant fait seulement de chiffres est laissé de côté. |
| `PLAN-LOCATOR` | Pour une application avec interface, une étape ne cite aucune action, une action qu'aucun outil de navigateur n'a renvoyée dans la session, ou une action faite sur une autre application : le harnais ne pourrait écrire aucun code pour elle. Le refus nomme l'étape et dit de la faire avec les outils de navigateur de l'application et de donner les numéros que leurs résultats renvoient dans `action`, par exemple `"actions": [3, 4]` ; à partir du troisième, il liste les dix dernières actions faites sur l'application, chacune après son numéro, par exemple `2: await page.goto("/orders");`. Une application sur laquelle rien n'a été fait est signalée une seule fois, quel que soit le nombre de ses scénarios et de leurs étapes : `you did nothing on the screens of shop in this session, and the scenarios a, b, c are about it: …`, avec ce qu'il faut faire. |
| `PLAN-START` | Pour une application avec interface, la première action qu'un scénario fait sur un écran, après les appels de l'API qui préparent ses données, n'ouvre aucune adresse : son test démarre sur une page vide. Le refus donne cette action et dit d'ouvrir la première adresse du scénario avec l'outil `goto`, de faire les étapes à partir de là, et de citer cette action en premier, avec pour exemple la dernière action qui a ouvert une adresse. |
| `PLAN-SIGNIN` | Un scénario d'un niveau au-dessus de smoke agit sur une application après que l'agent s'y est connecté, et aucune de ses étapes ne cite les actions qui ont connecté : un test démarre déconnecté. Le refus nomme ces actions — l'adresse ouverte avant les identifiants, les identifiants, et l'action qui les a envoyés — et dit de les citer en premier dans la première étape qui agit sur l'application, comme s'écrit la liste `"actions"`, ou de refaire les étapes déconnecté pour un scénario qui vérifie ce que voit une personne non connectée. Des identifiants saisis puis abandonnés — une adresse ouverte à la place d'une action qui les envoie — n'ont connecté personne, et un clic ou une adresse qui déconnecte — log out, sign out, se déconnecter, déconnexion — met fin à la connexion qui précède. Un scénario qui cite plus d'une fois une action qui saisit un identifiant, ou le clic qui l'envoie, est refusé aussi : son test se connecte une fois, puis reste connecté, et ne trouverait plus de formulaire pour se reconnecter. |
| `PLAN-ELEMENT` | Le seul élément dans lequel les écrans ont affiché un texte attendu a un locator qui ne désignait rien de ce qu'affichait la page quand le harnais l'a cherché : aucun élément, ou un élément que la page masquait. Le refus nomme le texte et le locator, et dit de prendre un instantané de l'écran qui affiche le texte et d'attendre un texte tel que le donne l'une de ses lignes. |

### Accepté ou refusé

Le sixième plan refusé par les barrières arrête la conception (voir [Refus](#refus)). Un plan qui respecte ces règles passe à `planReview`, un plan à la fois.

- **Accepté**, il est figé et gardé dans un fichier que nomme l'état de la conception (voir [Le fichier du plan](#le-fichier-du-plan)), et aucun autre ne peut être soumis. L'agent reçoit `The plan was accepted.`, ce que le harnais en a retiré, puis `Next: answer with one sentence. Call no more tools.` : la session qui planifie est terminée.
- **Refusé**, le journal donne le motif, tout appel ultérieur de l'agent, quel que soit son outil, est refusé, et l'agent ne reçoit pas de rappel. La conception échoue sans écrire de test ni créer de branche.

La consigne est écrite dans l'état et dans le fichier du plan telle qu'elle a été donnée.

### Le plan d'une API

Une passe de l'API (`api` des règles du plan) planifie des tests qui appellent l'API de leur application, sans navigateur. Son agent appelle l'API avec l'outil `<application>_call_api` (voir l'[outil qui appelle une API](api-tools.md)). La surveillance numérote ses appels parmi les actions de la session, comme elle numérote celles du navigateur, et garde ses réponses.

Chaque scénario d'une API :

- a la sorte `api`, que le harnais écrit quoi que dise l'appel ;
- nomme l'opération (`operation`) du contrat qu'il vérifie, par sa méthode et son chemin, et la règle métier (`rule`) qu'il garantit, en une phrase : ce que l'opération fait pour le métier, pas seulement qu'elle répond. Une règle écrite dans `operation` est déplacée à côté plutôt que refusée ;
- a un cas (`case`) : `nominal` pour le chemin auquel l'opération est destinée, `alternative` pour un autre chemin qu'elle permet — un paramètre facultatif, un autre état de l'enregistrement, un autre rôle —, `negative` pour l'erreur qu'elle répond ;
- cite dans chaque étape, dans `actions`, les appels qui l'ont faite. Chaque attendu d'une étape donne le statut (`status`) et les valeurs (`values`) du corps qu'a répondus le dernier appel de l'étape — chacune un chemin (`path`) depuis sa racine, comme `customer.name` ou `items.0.id`, et une valeur (`value`) : un texte, un nombre, un booléen, `null`, ou `[]` pour une liste vide.

Les barrières d'un écran ne s'appliquent pas ; celles d'une API, si :

| Barrière | Refusé |
| --- | --- |
| `API-CALLS` | Une étape ne cite aucun appel, ou un numéro qu'aucun appel de l'API de son application n'a renvoyé. |
| `API-ANSWER` | Un statut, ou une valeur à un chemin, que le dernier appel de l'étape n'a pas répondu ; le refus dit ce qu'il a répondu là, ou que le corps n'y contient rien. Un appel sur lequel le serveur a échoué, avec un statut de 500 ou plus, est attendu avec le statut que fixe la règle, quoi qu'il ait répondu, et sans aucune valeur de son corps. |
| `API-SERVER` | Un attendu d'un statut de 500 ou plus, une défaillance du serveur : un test qui l'attendrait ferait de la défaillance la règle. L'étape attend le statut que fixe la règle, comme 400 ou 409, et son test échoue sur l'application, gardé comme anomalie ; ou le scénario est laissé de côté. |
| `API-OPERATION` | Aucun des appels que cite le scénario n'a été fait sur son opération, par sa méthode et son chemin lu au regard de ses paramètres. |
| `API-CASE` | Un scénario négatif dont le dernier appel n'a pas répondu une erreur, un statut de 400 ou plus, ou un scénario nominal ou alternatif dont le dernier appel en a répondu une ; un appel sur lequel le serveur a échoué est jugé d'après le statut qu'attend son étape. |
| `API-RULE` | Un scénario qui ne nomme aucune règle métier, ou un scénario nominal ou alternatif qui n'attend aucune valeur d'un corps : il vérifierait seulement que l'API répond. Un scénario négatif peut tenir sa règle par son seul statut : un corps d'erreur ne contient souvent rien de stable, une date et une trace. |
| `API-VOLATILE` | Une valeur répondue par l'appel qui a changé quand l'outil l'a refait aussitôt (`changing`), ou une valeur qui en contient une telle ou s'y trouve : une date, une heure, un identifiant généré. Un test qui l'attend échoue à son exécution suivante. |
| `API-EFFECT` | Un appel qui écrit — `POST`, `PUT`, `PATCH` ou `DELETE` — dans un scénario dit en lecture, ou aucun dans un scénario dit en écriture. |
| `API-DATA` | Un `PATCH` ou un `DELETE` d'un enregistrement que le scénario n'a pas créé : son chemin ne le nomme pas par une valeur de la réponse de l'appel qui l'a créé, comme `/customers/{{2.id}}`. Un autre test peut lire cet enregistrement. |
| `API-CLEANUP` | Un enregistrement que le scénario a créé — par un `POST`, ou un `PUT` sur un chemin à lui — qu'aucun de ses appels ne supprime, sauf s'il dit dans `leaves` pourquoi il ne le peut pas : l'API n'offre aucune opération qui le supprime, ou l'interdit. Un tel test est tenu à part, comme un test qui laisse des données. |
| `PLAN-RUN-DATA` | Un enregistrement que le run lui-même a créé, nommé par son identifiant, voir [Les enregistrements créés par un run](#les-enregistrements-créés-par-un-run). La barrière vaut aussi pour les scénarios des écrans. |

Les barrières d'un scénario sont signalées en un seul refus, pas l'une après l'autre : ce qu'une étape attend à tort vient avec ce que le scénario a de faux dans son opération, son cas, sa règle et ses données. Seule une étape dont les appels sont inconnus (`API-CALLS`) laisse l'opération, le cas et les données non jugés tant qu'elle ne les cite pas, puisqu'ils se lisent dans ces appels.

**Résultats liés à l'état des données.** Une fois qu'un plan a passé les barrières, un résultat qui ne tient que dans l'état où sont les données fait l'objet d'une question, une seule fois, dans un résultat qui commence par `Warning (PLAN-STATE)` :

- une valeur d'un corps prise à une position dans une liste d'enregistrements, un tableau dont les éléments contiennent un identifiant comme `0.id` ;
- sur les écrans, un texte qui compte ce que contient une liste, une pagination comme `1 - 10 of 42` ou un décompte comme `3 results`.

D'autres tests et d'autres runs les changent, et un test qui les attend échoue à une exécution ultérieure alors que l'application n'a rien fait de mal. L'agent peut en confirmer un en le soumettant de nouveau : un test peut en avoir besoin, par exemple quand la règle est l'ordre de tri d'une liste. Ce qu'il confirme est alors jugé une fois par l'agent qui relit le plan, dans une session à lui avec `report_state` pour seul outil (`StateReviewer`), quand `design.reviewPlan` n'est pas `false` : ce dont le scénario n'a pas besoin est refusé (`PLAN-STATE`), avec son motif ; le reste est gardé, comme le dit le journal. Sans cet agent, ou quand sa session échoue, chaque résultat confirmé est gardé. L'avertissement se termine sur ce qu'il faut faire ensuite — rappeler `propose_plan` avec les scénarios de l'appel, corrigés ou tels quels — puisqu'aucun n'est encore gardé ; un appel sans scénario envoyé en réponse laisse le plan ouvert, comme le disent [les états du plan](#un-plan).

Ce qu'un plan des API laisse de côté (`uncovered`), ce sont les cas de ses opérations : une entrée qui ne nomme aucun chemin d'une opération, comme une comparaison visuelle des écrans, relève des autres passes, et est mise de côté, comme le dit le journal.

Le code de chaque étape est celui des appels qu'elle cite, tel que l'outil l'a donné ; le statut et les valeurs de ses attendus sont gardés dans le plan pour que le test les vérifie.

### Les enregistrements créés par un run

Un agent qui explore crée des enregistrements pour voir ce que l'application en fait. Aucun n'était dans l'application avant le run, et aucun n'y est plus une fois ses données remises en place : un test qui en lit un par son identifiant réussit pendant le run et échoue au suivant.

Les sessions d'un run partagent un registre de ces enregistrements. Il en garde un pour chaque identifiant à la racine du corps qu'a répondu un `POST` réussi, comme `id` ou `policyId`, que l'appel n'a pas donné lui-même dans son chemin ou dans ce qu'il a envoyé ; une connexion n'est pas un tel appel. Les appels qu'un agent fait à une API comptent, et ceux que la page fait quand un agent clique sur un écran aussi : l'outil réseau de la page garde ce que chaque appel qui écrit a envoyé et répondu, et un clic qui a écrit se lit comme un appel de l'API. Un enregistrement est nommé par ce qui le contient, la dernière partie du chemin de l'appel, et son identifiant : `policies/p7` pour un `POST /customers/c1/policies` qui a répondu `{ "policyId": "p7" }`.

Un scénario est refusé avec `PLAN-RUN-DATA` quand il nomme un tel enregistrement : une adresse qu'il ouvre ou un chemin qu'il appelle contient `policies/p7`, ou une valeur qu'il saisit, envoie ou donne dans ses données est l'identifiant lui-même. Un identifiant fait seulement de chiffres n'est cherché que dans un chemin. Le refus dit quoi faire :

- Un scénario des écrans cite, dans une étape précédente, l'appel qui crée l'enregistrement : son test crée alors le sien, et l'agent qui l'écrit lit l'identifiant dans la réponse. Un enregistrement créé par une session précédente est créé de nouveau, par un appel de cette session.
- Un scénario d'une API cite cet appel aussi, et nomme l'enregistrement par une valeur de sa réponse, comme `/policies/{{3.policyId}}` : le harnais écrit ses appels tels qu'ils ont été faits, et ne garde jamais l'identifiant.
- L'un comme l'autre peut s'appuyer plutôt sur un enregistrement que l'application contenait avant le run.

Un `PATCH` ou un `DELETE` d'un tel enregistrement relève de `API-DATA`, qui le refuse déjà. Le registre ne connaît que les appels des agents : un enregistrement qu'un test a créé pendant son exécution n'y figure pas.

### Le grand livre des enregistrements

L'option `ledger` garde, d'un run à l'autre, les enregistrements des applications dont les agents ont appelé une API : l'état de chacun, l'appel qui l'a modifié en dernier, et les tests qui s'appuient sur lui. Le moteur le lit dans le stockage de l'instance au démarrage de la conception, et garde ce que le run a vu une fois la conception terminée.

- Un enregistrement qu'un appel réussi nomme dans son chemin, et que le grand livre ne connaît pas, était là avant : il est `native`. Un enregistrement est nommé par une partie du chemin qui contient un chiffre après une partie qui n'en contient pas, comme `customers/c1` dans `/customers/c1/policies` ; un enregistrement nommé par des lettres seules ne se distingue pas d'une partie de chemin, et un emplacement comme `{{3.id}}` nomme l'enregistrement d'un autre appel.
- Un enregistrement qu'un `POST` réussi a créé, tel que l'a noté le registre du run, est `created`. Un `PUT` ou un `PATCH` réussi rend `changed` l'enregistrement sur lequel se termine son chemin, sauf si un agent l'a créé, et un `DELETE` le rend `removed`.
- Chaque scénario d'un plan accepté s'appuie sur les enregistrements que nomment les adresses et les chemins de ses actions, hors ceux qu'un agent a créés ; planifié de nouveau, il s'appuie seulement sur ceux de son dernier plan.

Un agent dont l'appel modifie ou supprime un enregistrement sur lequel s'appuient des tests, ou en ajoute un sous lui, en est averti dans le `warning` de la réponse, qui nomme les tests : `PATCH /customers/c1 changes customers/c1, which the test "Read a customer" relies on: it may fail at the next run. Put the record back as it was before your session ends, or work on a record you create.` Un appel à un enregistrement sur lequel aucun test ne s'appuie répond comme avant.

## Écrire chaque test

Les scénarios s'ouvrent un par un, dans l'ordre du plan ; l'agent n'en nomme jamais un, ni un fichier. Chaque scénario est écrit dans une session à lui. Tant que sa session n'a pas commencé, et une fois le scénario clos, `run_test` et `propose_test` sont refusés avec `SCENARIO-CLOSED` : `the scenario of this session is closed. Answer with one sentence; call no more tools.`

### Où va le test

| Test | Chemin |
| --- | --- |
| Un scénario | `<appsDir>/<application>/<testsDir>/<domain>/<feature>/<id>.spec.ts`, `testsDir` de l'organisation du dépôt valant `tests` par défaut, ou `<id>-2.spec.ts`, `<id>-3.spec.ts`… quand un fichier du dépôt a déjà ce chemin. |
| Un parcours entre applications sur les écrans, un scénario de niveau `cross-application` ou `end-to-end` | `<journeysDir>/<application>/<domain>/<feature>/<id>.spec.ts`, sous l'application où il commence, que le projet Playwright `<application>-journeys` exécute avec l'adresse de cette application. Là où la configuration Playwright est une configuration écrite par une équipe sans un tel projet, il va avec les tests de son application. |
| Un parcours d'API | Avec les tests de l'API où il commence, dont le projet l'appelle avec ses en-têtes. |

Un test réutilise les blocs du dépôt, et peut créer ceux qui lui manquent (voir [Les blocs](#les-blocs)).

### La fiche d'un scénario

La requête de sa session se termine par la fiche du scénario. La fiche donne :

- son rang dans le plan, son id, son titre, sa sorte, son cas et son application, et son intention ;
- ses données. Pour un scénario qui écrit, les valeurs qu'il invente, que le plan a déjà saisies pendant l'exploration, avec le conseil de rendre unique au run une valeur que l'application garde unique, comme un e-mail. Pour un scénario qui compare un écran, dans une ligne `Compared:`, que la comparaison reste à la fin de son étape et comment masquer ce qui change d'une exécution à l'autre, ce que le test lui-même ne contient jamais en commentaire ;
- les éléments des sources qu'il cite, son fichier, et les blocs qu'il peut importer ;
- le squelette de son test ;
- ce qu'a donné l'exécution de ce squelette par le harnais, ou l'appel suivant.

```text
Scenario 1 of 3: search-order-by-customer — Search an order by customer name (functional, nominal), application shop.
Intent: Verifies that a search by last name finds the orders of the customer.
Data: "Veldane" (shop-db).
Cited: shop-db: public.orders.
File: apps/shop/tests/orders/search/search-order-by-customer.spec.ts

import { expect, test } from "@playwright/test";

test("Search an order by customer name", async ({ page }, testInfo) => {
  await test.step("1. Search the orders of Veldane", async () => {
    await page.goto("/orders");
    await page.getByRole("textbox", { name: "Search orders", exact: true }).fill("Veldane");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    // Expect 1.1: The search lists the order of Mira Veldane only.
    await expect(page.getByRole("textbox", { name: "Search orders", exact: true })).toHaveValue("Veldane");
    await expect(page.getByRole("cell", { name: "ORD-1042", exact: true })).toBeVisible();
    await expect(page.getByText("ORD-1057")).toBeHidden();
    await testInfo.attach("1", { body: await page.screenshot(), contentType: "image/png" });
  });
});

The harness already called run_test with this skeleton, unchanged, before you were called: that call counts as yours. Call run_test again, with the whole file, only once you changed the file; propose_test closes the scenario with the file that ran last. What run_test answered:
Run of the file: passed.
- shop › apps/shop/search-order-by-customer.spec.ts › Search an order by customer name: passed.
Next: call propose_test.
```

### Le harnais exécute d'abord le squelette

Avant que l'agent qui écrit soit appelé, le harnais soumet lui-même le squelette à `run_test`, sans le modifier : la plupart des premières soumissions d'un agent sont ce texte même, et le recopier coûte des requêtes et perd des caractères. La fiche se termine alors par ce qu'a répondu l'appel, dans les termes de `run_test` — un refus, suivi de l'appel suivant d'un scénario qui n'a pas été exécuté, un échec ou une réussite.

L'agent part de là. Il corrige ce qui a été refusé ou a échoué, et ne renvoie le fichier qu'une fois modifié, pour ce que la fiche demande et que le fichier ne fait pas, comme une zone à masquer sur un écran qui change. `propose_test` clôt le scénario avec le fichier exécuté en dernier, que l'agent n'a pas besoin d'envoyer.

L'appel compte comme un appel de l'agent :

- une exécution qui échoue est l'une des trois exécutions en échec qu'un scénario peut avoir ;
- son texte ne peut pas être exécuté de nouveau sans changement ;
- un regard est demandé avant l'exécution suivante ;
- un refus compte dans les cinq d'un même code ;
- les exécutions gardées avec le test le listent.

Le journal dit que le harnais l'a fait : `The harness submitted the skeleton of the test of <id> to run_test, unchanged, before its agent was called.` Une session qui se termine sans appel de son agent après un squelette réussi le garde comme réussi (`SESSION-END`).

Quatre squelettes ne sont pas soumis, et leur fiche se termine par l'appel suivant seul, `Next: check the skeleton of <id> against its steps, complete what a comment asks, then call run_test with the whole file.` :

- celui qui laisse une étape à l'agent dans un commentaire `// Do: …`, qui ne fait rien à cette étape ;
- celui d'un parcours entre applications, qui n'appelle aucun bloc tant que l'agent ne l'écrit pas avec des blocs ;
- celui d'un scénario qui écrit une valeur qu'il invente, que sa fiche demande à l'agent de rendre unique au run là où l'application la garde unique, et qu'une exécution saisirait de nouveau pour rien ;
- le test que répare un scénario, qui est exécuté tel que le dépôt l'a.

Un appel du harnais qui lève une exception, par exemple quand le runner s'arrête, est signalé par le journal — `The call the harness made with the skeleton of the test of <id> failed, and its agent submits it: <reason>` — et la session commence alors aussi par l'appel suivant seul.

### Ce que contient le squelette

Le squelette s'analyse et respecte tel quel la charte par défaut et les barrières ci-dessous :

- un `test.step` par étape du plan, intitulé par son numéro puis son action, avec les lignes de code que le plan donne pour elle — ou, pour une étape à laquelle le plan ne donne pas de code, comme celle d'une application sans interface, le commentaire `// Do: <action>. Copy the code lines the browser tools returned.` ;
- une assertion pour chaque texte de ses attendus, sur l'élément que le plan donne pour lui ; une assertion que deux attendus d'une étape donnent est écrite une seule fois, sous le premier.

Le harnais a trouvé cet élément en inscrivant le plan, sur l'écran de l'étape, le dernier vu en premier. Par ordre de préférence :

| Élément | Assertion |
| --- | --- |
| L'élément nommé par le texte, par son locator dans l'instantané ou par son rôle et son nom, ou l'élément sans nom qui affiche le texte et rien d'autre, comme un paragraphe, par son texte exact | `toBeVisible` |
| Un élément dont la ligne contient le texte et donne son locator | `toBeVisible` quand le locator nomme le texte, `toContainText` sinon |
| Le champ dont la valeur est le texte, un champ contenant ce que l'agent a saisi quoi que réponde l'application | `toHaveValue` |
| Le texte lui-même (`getByText`), que le harnais n'a pu compter nulle part et que la page peut contenir à plusieurs endroits : un seul visible par l'utilisateur suffit | `await expect(page.getByText(<text>).filter({ visible: true })).not.toHaveCount(0);` |

Cette dernière forme est la plus faible, réservée à ce que rien d'autre ne trouve : un élément que la page contient masqué n'en est pas un.

- Un texte attendu disparu est cherché d'abord dans les lignes que les actions de son étape ont retirées, jamais dans un champ, et vérifié par `toBeHidden()`.
- Un texte sur un élément dont plusieurs partagent le locator est vérifié par leur nombre, sans aucune position : `await expect(<locator>.filter({ visible: true })).not.toHaveCount(0);` pour un texte que l'écran affiche, `await expect(<locator>).toHaveCount(0);` pour un texte qu'il n'affiche plus.
- L'agent peut trouver un meilleur élément, jamais changer le texte.
- La capture de chaque étape est là quand l'option `screenshots` le dit, comme le fait la commande solo tant que la règle `PW-SHOT-01` de la charte est active.

### Un relais entre deux applications

Une étape qui arrive sur une autre application que l'étape précédente — la première étape, sur une autre que celle du test — et qui attend qu'un texte s'y affiche vérifie un relais avant ses assertions. Un `test.step` intitulé `Relay from <application> to <application>`, que le rapport nomme ensuite, interroge avec `expect.poll` jusqu'à ce que cette application affiche le premier de ces textes, un champ le contenant comme valeur. Quand l'étape se termine par l'ouverture d'une adresse, chaque essai la rouvre, car ce qui a été fait sur la première application peut mettre du temps à atteindre la seconde. L'interrogation attend aussi longtemps que les assertions du dépôt, `expect.timeout` de sa configuration Playwright :

```ts
await customerDeskPage.goto(new URL("/tickets", process.env.OQAS_BASE_URL_CUSTOMER_DESK).href);
await test.step("Relay from shop to customer-desk", async () => {
  // What was done on shop reached customer-desk: poll until it shows it.
  await expect.poll(async () => {
    await customerDeskPage.reload();
    return customerDeskPage.getByRole("link", { name: "Ticket 12", exact: true }).filter({ visible: true }).count();
  }).toBeGreaterThan(0);
});
```

Au moment de l'exécution :

- un test qui a échoué dans cette étape est `failed`, et son verdict nomme le relais : `The relay from shop to customer-desk did not hold: …` ;
- une erreur réseau vers une application qu'une vérification après l'exécution trouve injoignable est `blocked`, et `indeterminate` quand elle répond de nouveau : un relais n'échoue jamais pour une application qui ne répond pas.

Lu par étapes, le test indique le relais qu'il vérifie et chaque bloc qu'il appelle, avec son état et sa durée.

### Les contrôles de `run_test`

`run_test` prend le texte entier du fichier, le contrôle, puis l'exécute contre l'application. Les contrôles sont rangés par niveaux. Le premier niveau qui refuse donne tous ses motifs, mais un texte qui ne s'analyse pas est refusé pour cette seule raison, et un texte refusé n'est pas exécuté :

| Niveau | Code | Cause |
| --- | --- | --- |
| 1 | `SCENARIO-CLOSED` | Aucune session n'écrit de scénario : sa session n'a pas commencé, ou le scénario est clos. |
| 1 | `TEST-STOP` | Le test du scénario a déjà échoué trois exécutions : il est clos avec un diagnostic. |
| 1 | `TEST-SAME` | Ce texte même a déjà été exécuté et n'a pas réussi. Le refus nomme les deux issues : `diagnosis` quand l'application est en faute, `unfeasible` quand rien dans le test ne peut dépasser l'échec. |
| 1 | `TEST-LOOK` | La dernière exécution a échoué, et depuis l'agent n'a appelé aucun outil de navigateur de l'application, ni aucun outil d'une source de logs ou de code source ; pour une application sans interface, aucun outil d'aucune source. Le refus nomme les outils disponibles pour regarder ; s'il n'y en a aucun, la barrière ne s'applique pas. |
| 2 | `TEST-SYNTAX` | Le texte ne s'analyse pas comme du TypeScript ; la première erreur de syntaxe, avec sa ligne et sa colonne. |
| 2 | `TEST-IMPORT` | Le fichier importe un paquet que le `package.json` du dépôt de tests ne déclare pas, paquet de la plateforme compris, un module dont le nom est calculé, un chemin relatif qui sort du dépôt, ou un autre fichier `.spec` ou `.test`. L'équipe choisit les outils que ses tests peuvent utiliser, comme `@axe-core/playwright` pour l'accessibilité, en les déclarant ; sans aucun déclaré, seulement `@playwright/test`. |
| 2 | `TEST-FILE` | Le test écrit un fichier : `saveAs`, `storageState`, `pdf` ou toute option `path`. Ce que garde le runner va dans son propre dossier. |
| 2 | `TEST-ADDRESS` | Le test contient une URL d'interface, d'API ou de contrat que déclare la configuration, écrite en entier ou par son hôte. Les tests atteignent une application par des chemins relatifs à l'URL de base que donne la configuration Playwright. |
| 2 | `TEST-VARIABLE` | Le test lit une variable d'environnement qu'aucune exécution ne définit, comme un identifiant inventé par l'agent, qui vaudrait `undefined` à chaque exécution. Un test ne lit que le nom de l'environnement, les adresses de base des applications et de leurs API, les identifiants des comptes de test et les clés des API, tels que les nomme la configuration ; le refus les liste. |
| 2 | `TEST-FORBIDDEN` | Signalé une fois que les autres contrôles de ce niveau passent : le test ouvre une page qu'une [zone interdite](../use/configuration.md#zone-interdite) de ses applications nomme entière, ou utilise le locator d'un élément qu'une zone interdit sur cette page. Le refus nomme la zone, et dit d'écrire le scénario sans elle. |
| 1 | `TEST-SECRET` | Le test contient un secret de la configuration, une chaîne de connexion ou la clé du modèle. Il est refusé pour cela avant que quoi que ce soit d'autre n'en soit lu, pour qu'aucun refus ultérieur ne cite une partie du secret. Les identifiants des comptes de test ne sont pas des secrets. |
| 3 | `TEST-ONE` | Le fichier ne contient pas exactement un `test(…)`. |
| 3 | `TEST-STEPS` | Les appels `test.step` qu'aucune autre étape ne contient ne sont pas un par étape du plan, dans son ordre, chacun intitulé par son numéro, un point et une espace, comme `2. Search the orders of Veldane` ; le reste d'un titre est libre. |
| 3 | `TEST-RELAY` | Une étape qui arrive sur une autre application ne contient aucun `test.step` intitulé `Relay from <application> to <application>` avec une instruction `await expect.poll(…)` dont le sujet contient le texte qu'interroge le squelette. Le refus donne l'étape à inclure. |
| 3 | `TEST-VISUAL` | Une étape d'un scénario visuel ne compare pas la page entière à ses références comme le fait le squelette : son image à la tolérance du plan, `await expect(page).toHaveScreenshot({ fullPage: true, …, maxDiffPixelRatio: … })`, puis son arbre d'accessibilité, `await expect(page.locator("body")).toMatchAriaSnapshot()`. Une zone qui change est ajoutée à `mask` ; la comparaison n'est jamais restreinte à un élément ni à ce que montre la fenêtre, et la tolérance n'est jamais relevée. |
| 3 | `TEST-ACTION` | Une étape du test n'agit sur rien : aucun de ses appels ne navigue, clique, saisit, appuie, coche, choisit, survole, glisse ou fournit des fichiers, n'appelle le client de l'API (`request`), ni ne passe la page ou ce client à une fonction autre que `expect`, comme un bloc qui connecte. Le refus nomme l'action du plan et donne les lignes de code que le plan contient pour l'étape, ou, s'il n'en contient aucune, celles que les outils de navigateur ont renvoyées en dernier, cinq au plus, la dernière en premier, par exemple `await page.getByRole("button", { name: "Search", exact: true }).click();`. |
| 3 | `TEST-VALUE` | Un texte que nomme un attendu de l'étape `n`, dans `shows` ou `absent`, n'est observé dans aucune chaîne d'une instruction `expect` de l'étape `n` du test : ni dans son sujet, le premier argument d'`expect`, comme le nom d'un locator, ni dans ce que reçoit son matcher. Le message d'un `expect` ne compte pour aucun texte, pas plus qu'une instruction dont le sujet enchaîne `.or(…)`, qui peut réussir sur l'autre élément. Une valeur que le scénario invente et écrit, que le test rend unique à son exécution, est portée par un `expect` qui nomme le gabarit de chaîne qui la contient ou un nom donné à ce gabarit. |
| 3 | `TEST-POLARITY` | Un texte que l'écran affiche (`shows`) n'est porté que par des instructions négatives — `.not`, `toBeHidden`, `toHaveCount(0)` — ou un texte qu'il n'affiche plus que par des instructions affirmatives. |
| 3 | `TEST-STALE` | Un scénario d'un écran qui écrit attend affiché un texte contenant une valeur qu'il écrit, et l'étape `n` ne le vérifie ni par cette valeur rendue unique au run — un gabarit de chaîne avec une interpolation, comme `` `Hello ${Date.now()}` ``, ou un nom donné à un tel gabarit — ni par un décompte que calcule le test, comme `toHaveCount(before + 1)`. Une exécution passée a laissé cette valeur sur l'écran, donc une assertion qu'elle y est tient même quand cette exécution n'écrit rien. Le message dit de rendre unique une valeur que le scénario invente, et de compter les éléments d'une valeur que l'écran a proposée. Une étape d'un tel scénario qui vérifie au moins un élément avec `not.toHaveCount(0)`, sans valeur rendue unique, est refusée aussi, une fois par étape : un élément laissé par une exécution passée la satisfait. |
| 3 | `TEST-TAUT` | Un matcher de texte — `toHaveText`, `toContainText`, `toHaveValue` — attend un texte par lequel le locator de son propre sujet trouve l'élément : il ne peut que réussir. |
| 3 | `TEST-TYPED` | Une chaîne passée à `fill`, `type`, `pressSequentially` ou `selectOption` n'est ni vide, ni une valeur des données du scénario, ni une partie de l'une de trois caractères ou plus. Un scénario sans données ne saisit rien : le refus dit de supprimer la ligne plutôt que de demander une valeur que le plan figé ne peut pas donner, et, quand c'est la seule action de son étape, de cliquer le même champ à la place, par exemple `await page.getByRole("textbox", { name: "Search", exact: true }).click();`. |
| 3 | `TEST-LOCATOR` | Le test utilise un locator par rôle, texte, libellé, placeholder, test id, titre ou texte alternatif qui n'est aucun de ceux du squelette de son scénario — le même rôle et le même nom ou texte, que donne le plan — et qu'aucun instantané de la session n'a montré : le rôle en début de ligne, et le nom ou le texte observé dans une ligne, la même ou une autre — le nom d'une ligne de tableau est celui de ses cellules. Un nom ou un texte donné par une expression régulière ou une variable n'est pas vérifié. Le refus donne les lignes des écrans les plus proches de ces locators, cinq au plus : le même rôle, ou un mot en commun. |
| 4 | `TEST-CHECK` | Une remarque de l'option `check`, un `TestCheck` comme le `CharterCheck` du harnais, avec sa ligne, sa colonne et la règle de la charte ou le code du compilateur, puis l'exemple de la règle quand elle en a un : `Line 12, column 9 (rule PW-WAIT-01): Unexpected use of page.waitForTimeout(). Example: …`. |

### Ce qu'une exécution dit à l'agent

Un texte que les contrôles acceptent est exécuté avec l'option `runner`, un `TestRunner` comme le `TrialRunner` du harnais. L'agent reçoit, dans l'ordre :

- le verdict de chacun de ses tests ;
- pour un test qui n'a pas réussi, son erreur, coupée au-delà de 1 500 caractères, le `test.step` qui a échoué, le chemin de sa trace, et l'instant à partir duquel les logs des services disent ce qui s'est passé ;
- un indice, choisi selon ce sur quoi l'exécution s'est arrêtée (tableau ci-dessous) ;
- pour un test qui ne saisit aucun identifiant de compte et a échoué sur une page qui demande un mot de passe, qu'il démarre déconnecté et doit se connecter à sa première étape ;
- quand le runner a donné la page au moment de l'échec, les éléments de cette page qui contenaient chaque texte que l'étape en échec attend affiché, à côté des champs, trois au plus, et les textes qu'elle n'affichait nulle part ;
- combien d'exécutions du scénario ont échoué, sur trois ;
- l'appel suivant.

Les lignes de la page au moment de l'échec comptent comme des lignes affichées par les écrans, pour qu'un test puisse en trouver un élément. Une exécution qui n'a pas pu avoir lieu, ou qui n'a donné aucun verdict, compte comme un échec.

| Classe | Lu dans l'erreur | Indice |
| --- | --- | --- |
| `strict` | `strict mode violation` | Partir du parent que montre l'instantané, ou utiliser le nom complet. |
| `navigation` | `net::ERR_`, `page.goto:`, un délai de navigation dépassé | Vérifier le chemin ; un test utilise un chemin relatif à l'URL de base. |
| `assertion` | Un matcher de `expect(locator)` ou `expect(page)` qui a échoué, que l'élément ait été trouvé ou non, ou un autre `expect` dont l'erreur donne ce qui était attendu et reçu | Ce qu'affiche l'application, coupé au-delà de 200 caractères, et ce qu'attend le plan, qui ne change pas : vérifier le locator et l'attente, ou poser un diagnostic ; quand le locator n'a trouvé aucun élément, qu'il n'en a trouvé aucun, pour le diriger vers l'élément de la page qui affiche le texte. |
| `locator` | Un délai dépassé en attendant un élément, sur une action | L'élément n'est pas à l'écran à cette étape : refaire les étapes précédentes avec les outils de navigateur. |
| `other` | Tout le reste | La lire, et regarder la page à cette étape. |

### Tests visuels

Un test n'écrit aucun fichier. Un test visuel compare une page à ses références : son image avec `toHaveScreenshot`, à la tolérance du plan, et son arbre d'accessibilité avec `toMatchAriaSnapshot`, un fichier `.aria.yml` à côté de l'image. Ses références sont créées à sa première exécution, commitées avec le test, et listées dans l'état de la conception.

Un essai qui les crée exécute de nouveau le test contre elles : un test visuel n'est donc pas exécuté une seconde fois comme l'est un test qui écrit. Quand son écran diffère alors de la référence tout juste créée, quelque chose y change d'une exécution à l'autre : l'agent doit trouver la zone qui change et la masquer par son élément, jamais relever la tolérance.

### Clore un scénario avec `propose_test`

`propose_test` clôt le scénario ouvert avec le texte de sa dernière exécution qui a donné un verdict, qui n'est pas exécuté de nouveau. L'agent apprend comment il s'est terminé, par exemple `Scenario list-orders closed: passed.`, puis `Next: answer with one sentence. Call no more tools.` : sa session est terminée, et le scénario suivant est écrit dans une autre. Les appels de `run_test` et `propose_test` s'exécutent l'un après l'autre, même ceux d'un même tour, chacun voyant l'exécution qu'a enregistrée le précédent.

`propose_test` est refusé quand :

| Code | Cause |
| --- | --- |
| `PROPOSE-RUN` | Le test du scénario n'a pas été exécuté, ou sa dernière exécution n'a donné aucun verdict — elle n'a pas pu avoir lieu, ou a été `not_run`, `skipped` ou `blocked` — et moins de trois de ses exécutions ont échoué. Avec trois, le scénario est clos avec sa dernière exécution qui a donné un verdict, selon les règles ci-dessous, ou, si aucune n'en a donné, avec son test gardé comme inachevé (`TEST-STOP`), ce que dit le journal. |
| `PROPOSE-DIAG` | La dernière exécution a échoué, et aucun diagnostic (`diagnosis`) n'est donné. |
| `PROPOSE-EARLY` | La cause est `test`, et moins de trois exécutions ont échoué : le test est d'abord réparé, ou clos `unfeasible` quand rien en lui ne peut dépasser l'échec. |
| `PROPOSE-CAUSE` | La cause est `application` ou `plan`, et la dernière exécution n'a pas échoué sur une assertion : elle s'est arrêtée avant toute vérification de l'application ; ou son assertion n'a trouvé aucun élément, et la page au moment de l'échec affichait, à côté des champs, chaque texte que l'étape en échec attend affiché et que nomme l'erreur, et aucun de ceux qu'elle attend disparus : l'assertion a cherché dans un autre élément, et le refus donne une assertion sur l'élément qui contenait le premier. Un matcher de la page, comme `toHaveURL`, ou un matcher qui a trouvé son élément, comme un matcher négatif, ne dit rien de l'endroit où se trouve le texte. |
| `PROPOSE-SECRET` | La preuve du diagnostic contient un secret de la configuration, une chaîne de connexion ou la clé du modèle. |
| `PROPOSE-UNFEASIBLE` | L'agent abandonne le scénario avec `unfeasible` et sa raison : aucun test ne peut faire ce que demande le scénario. Un avertissement la première fois, puisque le scénario n'a alors pas de test — le même appel renvoyé le confirme ; un refus quand son test a réussi. |
| `PROPOSE-CONFIRM` | Un avertissement, signalé une fois par scénario : la cause est `application` ou `plan` alors qu'il reste des exécutions. Le plan a été accepté sur ce qu'affichait l'application quand ses étapes ont été faites, donc l'agent doit comparer le test au plan et le réparer ; le même appel renvoyé confirme le diagnostic. |
| `PROPOSE-CLEANUP` | `cleanup` est donné, et le scénario n'a essayé aucun nettoyage qui a touché une ligne et défait ce que son test a écrit, ou sa dernière exécution n'exécute pas le nettoyage gardé, que donne le refus : voir [le nettoyage d'un test qui écrit](#le-nettoyage-dun-test-qui-écrit). |

Chaque refus laisse une issue :

- une exécution qui échoue de nouveau compte ;
- un scénario avec trois exécutions en échec peut être clos avec la cause `test`, ou est clos avec son test gardé comme inachevé quand aucune de ses exécutions n'a donné de verdict ;
- un scénario refusé cinq fois pour une même raison est clos par le harnais, son test gardé tel que s'est terminée sa dernière exécution qui a donné un verdict, ou comme inachevé.

### Le nettoyage d'un test qui écrit

Un test qui écrit laisse des données derrière lui. Le mieux est qu'il crée des données à lui, comme un nom qu'aucune autre exécution n'utilise, qu'il peut laisser ; sinon, qu'il les supprime à la fin par l'API ou les écrans ; et seulement quand ni l'un ni l'autre n'est possible, en SQL. Une source PostgreSQL avec `writes: "cleanup"` permet à l'agent qui écrit un test qui écrit d'essayer ce SQL.

**Avant la première exécution.** Le harnais lit, pour chaque base de ce type, combien de lignes ont été insérées, modifiées et supprimées dans chaque table, à partir des statistiques que tient PostgreSQL (`pg_stat_user_tables`) : elles coûtent la même chose quelle que soit la taille des tables, et rien ne compte leurs lignes. Un serveur les publie avec quelques secondes de retard : elles sont donc relues, à une seconde d'intervalle, jusqu'à ce que onze lectures concordent, trente lectures au plus. Quand elles ne peuvent pas être lues, le journal dit pourquoi, comme une erreur.

**Essayer un nettoyage.** La session du scénario dispose alors de `try_cleanup`, avec l'identifiant de la source et les instructions, dans l'ordre :

- Chaque instruction est un seul `DELETE FROM` ou `UPDATE` d'une seule table, avec un `WHERE`, sans point-virgule, et sans aucun de `DROP`, `TRUNCATE`, `ALTER`, `CREATE`, `GRANT`, `REVOKE`, `COPY`, `INSERT`, `MERGE`, `CALL`, `DO`, `EXECUTE`, `VACUUM`, `LOCK` ou `RETURNING` hors des chaînes littérales, des noms entre guillemets et des commentaires. Une instruction qui ne respecte pas cela est refusée avant d'atteindre la base.
- Les instructions s'exécutent ensuite dans une transaction toujours annulée, chacune attendant un verrou deux secondes au plus. Rien n'est gardé dans la base.
- L'agent apprend combien de lignes chacune a touchées, avec les dix premières, chaque valeur coupée à 80 caractères ; ce que la transaction a fait à chaque table, cascades comprises (`pg_stat_xact_user_tables`) ; et ce que le test a écrit depuis avant sa première exécution : les statistiques relues, moins ce qu'elles valaient avant et ce qu'ont fait les essais du scénario, qu'elles comptent bien qu'ils aient été annulés.
- Un nettoyage qui supprime d'une table plus de lignes que le test n'en a ajouté prend des lignes qu'il n'a pas créées ; un nettoyage qui en supprime moins en laisse ; un nettoyage qui modifie plus de lignes que le test n'en a changé modifie des lignes qu'il n'a pas changées. Chaque cas est signalé, table par table.

**Le nettoyage gardé.** Le dernier essai du scénario qui a touché des lignes et défait ce que le test a écrit, table par table — ou qui n'a pas pu être comparé, quand les statistiques n'ont pas pu être lues avant — est le nettoyage gardé pour le scénario ; le journal signale chaque essai gardé. Le test l'exécute lui-même, à sa fin, pour fonctionner avec Playwright seul, dans un pipeline comme sur un poste :

1. `propose_test` avec `cleanup: true` prépare d'abord le dépôt de tests : il écrit `database-cleanup.ts` à sa racine, et, quand son `package.json` ne nomme pas `pg`, installe `pg` et `@types/pg` à des versions exactes comme dépendances de développement, le manifeste et le fichier de verrouillage étant gardés pour être remis en place si la conception ne commite rien.
2. Tant que la dernière exécution du test n'exécute pas les instructions gardées, il est refusé avec le post-script à ajouter, tel que le test l'écrit :

```ts
import { cleanDatabase } from "../../../../database-cleanup.ts";

test.afterAll(async () => {
  await cleanDatabase("SHOP_DB_URL", [
    { sql: "DELETE FROM orders WHERE reference = 'place-order-7f3a'", rows: 1 },
  ]);
});
```

`cleanDatabase` lit la chaîne de connexion dans la variable de la source, exécute les instructions dans une seule transaction, chacune attendant un verrou deux secondes au plus, et ne valide que si aucune n'a touché plus de lignes que son essai ; sinon, il annule et fait échouer le hook.

- Une fois que le test l'exécute et réussit, `propose_test` garde le nettoyage avec le test, dans `cleanup` de l'état : la source, sa variable, les instructions, ce qu'a dit l'essai et sa date.
- Sans essai gardé, `propose_test` avec `cleanup` est refusé (`PROPOSE-CLEANUP`) ; sans `cleanup`, le test est gardé sans nettoyage.
- Une exécution d'un test qui appelle `cleanDatabase` est refusée avant de démarrer (`TEST-CLEANUP`) quand ses instructions ne sont pas celles d'un essai gardé, laissent l'une toucher plus de lignes que son essai, ou sont écrites autrement que le harnais les donne : un test n'exécute jamais de SQL que le harnais n'a pas essayé.

Seul PostgreSQL est essayé ainsi : un autre moteur n'a pas de post-script en SQL tant que sa source n'a pas de type.

### Ce que le rédacteur regarde au-delà de sa fiche

Le harnais consigne dans le journal ce que la session d'un scénario regarde au-delà de sa fiche : chaque appel d'un outil de navigateur ou d'un outil d'une source est une entrée `[SHEET-BEYOND] Scenario <id>, before any failed run: <tool>.` ou `… after failed run <n>: <tool>.`, et la session se termine par `Scenario <id>: <n> calls beyond its sheet.`, même pour zéro. Refaire une action de la fiche — l'outil renvoie une ligne de code que donne la fiche — n'est pas un tel regard. Un regard avant toute exécution en échec révèle un manque du plan, qui a laissé au rédacteur quelque chose à trouver ; un regard après une exécution en échec est celui dont une réparation a besoin.

### Ce que le plan ne couvre pas

Un plan couvre sa consigne : chaque règle métier, chaque information et chaque comportement dont parle la consigne a un scénario qui le vérifie, et les instructions de l'agent qui planifie le disent. Ce qu'aucun scénario ne couvre est dit, jamais passé sous silence.

Une consigne peut demander ce que l'application ne permet pas à un test de faire, comme une action qu'aucun écran ne propose. L'agent qui planifie le dit dans `uncovered` de `propose_plan`, plutôt que de planifier un test voisin à la place sans un mot. Chaque entrée donne ce que la consigne a demandé (`asked`) et la raison (`reason`) — ce qu'il a vu de l'application ou lu de ses sources, ou que le plan n'a pas la place — en autant de mots qu'il faut. Un `uncovered` écrit dans un scénario est déplacé à côté de `scenarios` plutôt que refusé.

Le harnais le garde avec le plan, l'écrit dans le fichier du plan sous le titre `Not covered`, le consigne dans le journal comme une erreur — `The plan does not cover what the brief asks: …` — et le donne dans le résultat de la conception, pour que la commande l'affiche. Il ne contient aucun secret, comme le reste du plan.

### Le test d'une API

Le test d'un scénario de sorte `api` va dans le dossier `api` des tests de son application, `<appsDir>/<application>/<testsDir>/api/<domain>/<feature>/<id>.spec.ts`. Ce dossier relève du projet Playwright `<application>-api` du dépôt de tests, qui n'ouvre aucun navigateur, et dont la `baseURL` est l'adresse de la première API de l'application terminée par une barre oblique — `OQAS_API_URL_<APPLICATION ID>`, ou sinon celle de `oqas.json`. Le projet de l'application exclut ce dossier. Le chemin de chaque appel est relatif à cette adresse, sans sa barre oblique initiale, pour que le chemin de l'adresse, comme `/api/`, soit conservé.

Un dépôt de tests dont le `playwright.config.ts` n'a pas un tel projet — créé avant les projets des API — exécuterait un test d'API avec l'adresse des écrans :

- Quand le harnais a écrit cette configuration, comme le dit son commentaire d'en-tête, la passe la met à jour sur la branche de la conception, commitée avec ses tests, pour que la personne la voie en relisant la branche ; le journal le signale.
- Une configuration écrite par une équipe lui appartient : la passe n'écrit alors aucun test, et son journal dit quoi y ajouter.

Sa fiche nomme l'opération et la règle métier, et pourquoi le scénario laisse ses données quand c'est le cas. Son squelette prend la fixture `request` seule. Chaque étape fait ses appels tels que l'outil les a donnés, puis vérifie le statut et chaque valeur que nomment ses attendus sur le dernier d'entre eux, avec `toBe`, ou `toEqual` pour une liste vide :

```ts
test("Create a customer", { tag: ["@level-functional", "@kind-api", "@case-nominal", "@data-write"] }, async ({ request }, testInfo) => {
  const { body1 } = await test.step("1. Create the customer", async () => {
    const response1 = await request.post("customers", { data: { name: "Oqas Ada" } });
    const body1 = await response1.json().catch(() => undefined);
    await testInfo.attach("1", { body: JSON.stringify({ method: "POST", url: response1.url(), status: response1.status(), body: body1 }), contentType: "application/json" });
    // Expect 1.1: The customer is created active.
    expect(response1.status()).toBe(201);
    expect(body1.customer.active).toBe(true);
    return { body1 };
  });
  try {
    await test.step("2. Read the customer", async () => { /* … */ });
  } finally {
    await test.step("3. Remove the customer", async () => {
      const response3 = await request.delete(`customers/${body1.id}`);
      await testInfo.attach("3", { body: JSON.stringify({ method: "DELETE", url: response3.url(), status: response3.status() }), contentType: "application/json" });
      // Expect 3.1: It is removed.
      expect(response3.status()).toBe(204);
    });
  }
});
```

- Avant ses assertions, chaque étape joint au rapport, sous son numéro, ce qu'a échangé son dernier appel — la méthode, l'adresse, le statut et le corps répondu —, pour qu'une étape qui échoue dise encore ce qu'a répondu l'API ; la console l'affiche à la place de la page.
- Une étape renvoie les corps qu'une étape suivante lit.
- Les étapes à partir de celle qui supprime ce qu'a créé le scénario s'exécutent dans un `finally` une fois terminée l'étape qui l'a créé, pour qu'un test qui échoue ensuite supprime quand même son enregistrement ; un test qui échoue à l'étape de création peut le laisser.
- Un scénario qui dit dans `leaves` pourquoi il ne peut pas supprimer ce qu'il crée porte l'étiquette `@data-leaves`, à côté de `@data-write` : `npm run test:leaves-data` exécute ces tests, `npm run test:api` tous les tests d'API.

Les barrières de tout test s'appliquent — un seul test, ses étapes dans l'ordre, un appel dans chaque étape, la charte, le compilateur — ; celles qui lisent un écran ne trouvent rien à lire. Deux lui sont propres :

| Barrière | Refusé |
| --- | --- |
| `TEST-BROWSER` | Une fonction du test prend `page`, `context` ou `browser` : un test d'API n'ouvre aucun navigateur. |
| `TEST-ANSWER` | Un statut ou une valeur que nomme un attendu du plan et qu'aucune assertion de son étape ne porte, avec `toBe`, `toEqual` ou `toStrictEqual` — ces deux derniers seuls pour une liste vide. Dans un scénario qui écrit, une valeur inventée peut être attendue par un nom ou un gabarit, puisque le test la rend unique à son exécution. Le refus donne toutes les assertions de l'étape. |

Quand une exécution échoue, l'agent doit lire ce qu'a répondu l'API à l'étape en échec, et corriger la forme d'un appel ou d'une assertion ; un statut ou une valeur attendus ne sont jamais changés.

### Les blocs

Les blocs du dépôt de tests sont lus au début de chaque conception, tels que les donne `GET /api/blocks` (voir le [catalogue des blocs](../api/blocks.md)). La fiche d'un scénario indique, après son fichier, ceux des applications sur lesquelles il agit : pour chacun, comment un test l'appelle, le titre de son étape, le module depuis lequel le test l'importe et sa description ; ni son code ni ce que le catalogue tient à part. Une étape qui fait ce que fait un bloc l'importe et l'appelle, plutôt que de réécrire ses actions :

```text
Blocks of these applications: a step that does what one does imports it and calls it, rather than write its actions again.
- openOrders(page: Page) => Promise<void>, step "Open the orders", from "../../../blocks/orders.ts": Opens the orders.
```

L'état de la conception donne, dans `blocks`, les blocs que réutilise chaque test, sous la forme `<application>/<name>` : ceux des fichiers de blocs qu'il importe, tels que le catalogue les compte. Le journal les nomme une fois les tests écrits : `Blocks the tests reuse: apps/shop/tests/orders/listing/list-orders.spec.ts (shop/openOrders).`

**Créer des blocs.** Un parcours entre applications, un scénario de niveau `cross-application` ou `end-to-end`, apprend d'abord sur sa fiche qu'il s'écrit avec des blocs : chaque étape qui fait une action métier d'une application appelle un bloc de cette application, et une action qu'aucun bloc ne fait est créée. Un test crée des blocs avec `blocks` de `run_test`, redonné à chaque exécution : pour chaque fichier, l'application dans le dossier de blocs de laquelle il va, son nom, son texte entier et pourquoi il est créé, ce qu'aucun bloc de la fiche ne fait. Les fichiers sont écrits à `<appsDir>/<application>/<blocksDir>/<file>` avant l'exécution du test, et contrôlés d'abord :

| Code | Cause |
| --- | --- |
| `BLOCK-PLACE` | Le fichier est destiné à une application sur laquelle le scénario n'agit pas, son nom n'est pas un slug suivi de `.ts`, ou il est donné deux fois. |
| `BLOCK-FILE` | Le fichier est déjà dans le dépôt : une conception ne modifie jamais un fichier de blocs qu'elle n'a pas créé. |
| `BLOCK-CODE` | Son texte contient ce que le texte d'un test ne peut pas contenir : un secret, une adresse de la configuration, une variable qu'aucune exécution ne définit, un fichier écrit, un import hors du dépôt ou d'un autre test. |
| `BLOCK-SYNTAX` | Il ne s'analyse pas. |
| `BLOCK-STEP` | Il n'exporte aucune fonction, ou une fonction dont le corps ne renvoie pas son étape, `test.step`, avec un titre écrit. |
| `BLOCK-IMPORT` | Il importe un fichier de tests. |
| `BLOCK-ID` | L'un de ses blocs porte l'identifiant, l'étiquette `@oqas-id`, d'un autre bloc : un bloc créé reçoit le sien. |
| `BLOCK-NAME` | L'un de ses blocs a le nom d'un autre bloc de son application ; le refus nomme celui-ci, à importer quand il fait la même chose. |
| `BLOCK-TITLE` | L'un de ses blocs a le titre d'un autre bloc du dépôt, que les rapports ne pourraient pas distinguer ; le refus nomme celui-ci. |
| `BLOCK-UNUSED` | Le test ne l'importe pas ; le refus donne le module depuis lequel l'importer. |

Une fois ses blocs passés, un parcours entre applications qui n'importe aucun bloc, du dépôt ou donné avec l'exécution, est refusé avec `JOURNEY-BLOCKS` : l'agent doit faire de chaque action métier d'une application un bloc de cette application.

**Ce que deviennent les fichiers.**

- Chaque bloc d'un fichier donné porte son identifiant avant que le fichier soit écrit : l'étiquette `@oqas-id <uuid>` de son commentaire de documentation, ajoutée au commentaire qu'il a ou écrite pour lui, qui garde son état quand son titre, son nom ou son fichier changent.
- Un fichier refusé est remis tel qu'il était, et le test ne s'exécute pas. Les fichiers qu'a donnés une exécution précédente du scénario et qu'une suivante ne donne plus sont remis en place aussi.
- Une fois le scénario clos, les blocs de l'exécution du texte gardé restent, et sont signalés aux scénarios suivants avec ceux du dépôt. Les fichiers des autres exécutions sont remis en place, comme tous quand le scénario ne garde aucun texte exécuté.
- L'état de la conception donne, dans `createdBlocks` de son test, chaque bloc qu'il a créé, avec son application, son nom, son titre, son fichier et la raison ; le journal les nomme : `Blocks the tests create: <test> (<application>/<name> in <file>: <reason>).` Ils sont commités avec les tests.

Ce que fait un bloc sur les écrans est vérifié par l'exécution du test qui l'appelle, pas par la barrière des locators.

### La revue de cohérence d'un test

Une règle du harnais mesure les étapes d'un test, leurs titres, les textes attendus et les locators. Savoir si le test vérifie ce que veut dire son scénario est une question de sens, posée à un agent à part : le **relecteur de cohérence**, dans une session à lui, avec le scénario, le test et `report_findings` pour seul outil. Il ne voit rien de la session de l'agent qui a écrit le test, ne relit ni les doublons ni la qualité du code, et sait qu'un doute n'est pas une remarque. Son rapport termine sa session : une fois que le harnais l'a enregistré, le modèle n'est pas rappelé pour le dire. Il en va de même pour le relecteur de code et pour les revues d'un plan.

Avec l'option `reviewTests` (la clé `design.reviewTests` de la configuration, `true` par défaut), un test qui a réussi est relu quand son scénario est clos :

| Ce que dit le relecteur | Ce que fait le harnais |
| --- | --- |
| Rien | Le test est gardé, avec sa revue. |
| Des remarques, cinq au plus, chacune un endroit et une phrase | Elles sont signalées une fois à l'agent qui a écrit le test, comme l'avertissement `TEST-COHERENCE`, avec [ce qu'il peut changer pour une remarque](#la-revue-du-code-dun-test). Il répare le test en conséquence et l'exécute de nouveau, ou le propose de nouveau sans changement. |
| De nouveau des remarques, sur un texte réparé ou gardé | Le test est gardé comme réussi, avec les remarques, pour qu'une personne décide : rien n'est signalé deux fois. |
| Aucune réponse : sa session a échoué, atteint une limite ou s'est terminée sans rapport | Le journal le signale, et le test est gardé sans revue. |

Le relecteur ne refuse aucun test à lui seul. Sa dernière revue est gardée avec le test dans l'état de la conception, sous `review` : sa date et ses remarques, aucune quand le test est cohérent avec son scénario. Un texte est relu une fois : proposé de nouveau sans changement, il n'est pas relu.

### La référence de Playwright

L'agent qui écrit un test et l'agent qui relit son code s'en tiennent au Playwright avec lequel les tests s'exécutent, pas à celui dont ils se souviennent. Tous deux reçoivent `playwright_search` et `playwright_read`, les [outils qui lisent la référence](knowledge-tools.md#la-référence-de-playwright) de son API dans les paquets qu'installe le dépôt de tests : ce que fait une méthode, comment elle est déclarée et chacune de ses options, à cette version précise. Un membre que la référence n'a pas n'y existe pas. Le relecteur doit lire une méthode avant de dire qu'elle n'existe pas ou d'en nommer une à écrire à la place. L'agent qui planifie n'écrit pas de code, et n'a aucun des deux outils.

### La revue du code d'un test

Un troisième agent relit la qualité du code, quel que soit le plan : le **relecteur de code**, dans une session à lui, avec le test et `report_quality` pour seul outil. Ses instructions sont son prompt suivi de ce que l'appelant dit de la charte de test, comme celles de l'agent qui écrit — `reviewerCharter` du harnais. La revue a lieu quand l'option `reviewCode` du concepteur la demande : la commande la demande sauf si la clé `design.reviewCode` de la configuration vaut `false`.

Il apprend ce qui est fixé et ne fait pas l'objet d'une remarque — ce que le harnais écrit à partir du plan :

- le titre et les étiquettes ;
- un `test.step` par étape du plan, avec son titre ;
- les commentaires `// Expect <step>.<expect>:` ;
- les locators, les valeurs saisies et l'assertion de chaque texte attendu ;
- dans un test visuel, la comparaison de l'écran entier à la fin de l'étape du plan qui la demande, jamais dans une étape à part, puis `toMatchAriaSnapshot()` sans argument, dont le runner écrit la référence ;
- les pièces jointes nommées par le numéro de leur étape, `testInfo.attach("<step>", …)` ;
- les appels d'une API, lus dans `response<n>` et `body<n>`, avec le contexte de requête avec lequel ils sont envoyés ;
- le `test.step` d'un relais ;
- le `try` et le `finally` autour des étapes qui remettent les données en place.

Ce qu'il relit : une règle de la charte que le test enfreint, qu'il cite, du code qui masque un échec, du code qui ne fait rien ou le fait deux fois, du code qu'une personne lit mal. Chaque remarque dit ce qu'elle concerne :

| Une remarque concerne | Ce qu'en fait le harnais |
| --- | --- |
| `test` | Elle est signalée une fois à l'agent qui a écrit le test, comme l'avertissement `TEST-QUALITY`, avec la règle enfreinte quand elle en nomme une. L'agent répare le test et l'exécute de nouveau, ou le propose de nouveau sans changement. |
| `plan` | Elle n'est pas signalée à cet agent, qui ne peut pas changer ce que son plan a fixé : une valeur vérifiée qui change avec le temps ou avec les données de l'environnement, comme une date ou un nombre de lignes. Elle est gardée pour une personne. |

Les deux revues d'un test s'exécutent l'une après l'autre quand son scénario est clos, la cohérence d'abord, et ce que les deux ont trouvé est signalé en un seul avertissement. L'avertissement, comme le prompt de l'agent qui écrit, dit ce qu'une remarque permet à cet agent de changer, de trois façons seulement :

- ajouter une assertion sur ce que l'application a répondu dans cette exécution ;
- envelopper les étapes qui remettent les données en place dans `try` et `finally` ;
- remplacer un identifiant écrit dans le test par la valeur qu'a renvoyée un appel précédent du même test.

Il ne déplace jamais la comparaison d'un écran, ne renomme ni une étape, ni une pièce jointe, ni une variable, et ne supprime aucune ligne du squelette : une remarque qu'aucune des trois ne répare laisse le test inchangé, proposé de nouveau et gardé avec ses remarques pour qu'une personne décide. La dernière revue du code est gardée avec le test dans l'état de la conception, sous `quality` : sa date et toutes les remarques, celles du plan comprises. Comme la revue de cohérence, elle ne refuse aucun test à elle seule, relit un texte une fois, et est laissée de côté, le journal le signalant, quand sa session échoue.

### Chaque scénario a son compte

L'agent qui écrit un test peut constater qu'aucun test ne peut faire ce que demande son scénario : une étape que l'application n'offre pas une fois essayée, un environnement qui ne le permet pas. Il le dit avec `propose_test` et `unfeasible`, avec sa raison, plutôt que de forcer un test. Le scénario est alors classé `unfeasible`, par l'agent, avec la raison et la date, et son dernier texte est gardé dans l'état ; il n'est pas exécuté.

C'est le harnais, pas un agent, qui fait le compte une fois les sessions terminées. Chaque scénario du plan doit :

- avoir un test qui compte — réussi, ou en échec à cause de l'application ;
- ou être le doublon d'un autre test ;
- ou avoir été abandonné avec sa raison.

Une conception réussit quand le compte est bon, et le journal nomme chaque scénario abandonné avec la raison. Un scénario laissé sans aucun des trois — sa session s'est terminée, ses exécutions n'ont donné aucun verdict, son test échoue par sa propre faute — fait échouer la conception, comme avant.

### La pyramide des tests

Chaque scénario a un niveau (`level`), sa place dans la pyramide des tests. La requête de la session qui planifie nomme les niveaux demandés, ceux de la clé `design.levels` de la configuration :

| Niveau | Ce qu'un test de ce niveau vérifie | Ce que le harnais lui impose |
| --- | --- | --- |
| `smoke` | L'application répond. | Ses actions ne font qu'ouvrir une adresse. |
| `functional` | Un comportement d'un écran, un scénario chacun. | Ses actions restent sur un écran. |
| `business` | Un parcours entier se termine comme il le doit. | Ses actions passent par deux écrans ou plus. |
| `cross-application` | Une action dans une application a son effet dans une autre. | Ses actions ont été faites sur deux applications. |
| `end-to-end` | Un parcours traverse trois applications ou plus. | Ses actions ont été faites sur trois applications ou plus. |

Un écran se reconnaît à sa route, telle que les outils de navigateur disent où se trouve la page après une action : `/customers/:id` pour la page de n'importe quel client. Quand le harnais demande ce dont la consigne a encore besoin, il nomme les niveaux demandés qu'aucun scénario gardé n'a.

**Tests entre applications.** Un test de l'un des deux niveaux supérieurs agit sur plusieurs applications. Son scénario nomme toujours une seule application (`application`), celle de son dossier et de son adresse de base ; le harnais lit les autres dans les actions qu'il cite et les écrit dans le plan sous `applications`.

- Un tel test ouvre un onglet pour chaque autre application, dans le même contexte de navigateur, comme l'exploration a une page pour chacune : ce qui est en cours sur l'une reste en l'état pendant que le test agit sur une autre.
- Le squelette ouvre les onglets (`const deskPage = await context.newPage();`), les lignes de code des actions faites sur une autre application agissent sur son onglet, et une adresse y est ouverte sur l'adresse de base que le runner donne pour l'application, par exemple `await deskPage.goto(new URL("/tickets", process.env.OQAS_BASE_URL_DESK).href);`.
- Un onglet est vide tant qu'aucune adresse n'y est ouverte : la première action citée sur une autre application en ouvre une (`PLAN-START` sinon), et le test revient à un onglet sans le rouvrir.
- Une étape relève de l'application sur laquelle a été faite sa dernière action citée, et ses attendus sont vérifiés sur cet onglet.
- Les écrans de toutes ses applications sont pris comme un seul : un texte attendu peut venir de n'importe lequel, et la session qui écrit son test a les outils de navigateur de chacune.

Un scénario d'un niveau inférieur qui cite une action d'une autre application est refusé comme avant.

### Les passes d'une conception

`DesignPasses` conçoit les tests d'une consigne en passes, l'une après l'autre, comme le dit `design.passes` de la configuration. Une passe est une conception entière : un plan, puis le test de chacun de ses scénarios.

| `design.passes` | Les passes |
| --- | --- |
| `by-level` | Une pour chaque niveau demandé, de la base de la pyramide à son sommet : l'agent qui planifie n'est interrogé que sur ce niveau. |
| `single` | Une pour tous les niveaux demandés. |

**Passes des API.** Avec `design.apiTests`, chaque passe des écrans est suivie d'une passe des API des mêmes niveaux (`api` des options du concepteur), sauf ceux entre applications, `cross-application` et `end-to-end`, dont aucune API ne porte seule les scénarios.

- Son agent reçoit `<application>_call_api` pour chaque application qui a une API dans l'environnement, et aucun outil de navigateur. Il planifie le [plan d'une API](#le-plan-dune-api), dont la [fixture request](#le-test-dune-api) écrit les tests.
- Il lit seulement les tests des API du dépôt, dans les dossiers `tests/api`, et n'est comparé qu'à eux : un test d'API ne remplace jamais un test des écrans de la même règle, ni l'inverse.
- Là où aucune application n'a d'API dans l'environnement, la passe ne fait rien, et le dit ; de même pour une passe des écrans là où aucune n'a d'interface (`apisApart` des options du concepteur), comme un run limité à une application qui n'est qu'une API. Le journal la nomme `Pass api functional: 2 tests.`
- La requête d'une passe du seul niveau `smoke` nomme les applications qu'elle peut tester — celles qui ont une interface, pour une passe des écrans là où les API ont leurs propres passes ; celles qui ont une API, pour une passe des API — et ne demande de scénario pour aucune autre, pour qu'aucun test smoke des écrans ne soit planifié pour une application qui n'est qu'une API.

**La passe visuelle.** Avec `design.visualTests`, une dernière passe ne planifie que des tests visuels : un scénario d'une autre sorte y est refusé avec `PLAN-VISUAL`, et chacun de ses tests est soumis à `TEST-VISUAL`.

**Comment les passes s'enchaînent.** Chaque passe commite ses tests avant que la suivante démarre, sur une branche créée à partir de celle de la passe précédente, pour qu'une passe lise ce qu'ont écrit celles d'avant. Les passes s'arrêtent à la première qu'une limite a interrompue, ou qui n'a pas pu démarrer : elle ne laisse rien sur quoi la suivante pourrait bâtir. Le journal termine chaque passe par une ligne comme `Pass functional: 4 tests.`, et ce qu'ont donné les passes est rapporté ensemble : leurs tests dans l'ordre des passes, la branche de la dernière qui a écrit un test, et ce que chacune a laissé de côté (`uncovered`).

### Les tests que le dépôt a déjà

L'agent qui planifie apprend quels tests le dépôt a déjà, qui que soit leur auteur, par deux outils :

| Outil | Ce qu'il donne |
| --- | --- |
| `tests_list` | Chaque test : son chemin, son titre, ses étiquettes et les titres de ses étapes. Avec `about`, ceux dont le chemin ou les étiquettes contiennent ce mot, comme une application ou un domaine. |
| `tests_read` | Le texte de l'un d'eux, par son chemin, coupé à 6000 caractères et alors marqué `truncated`. |

Un scénario est comparé aux tests qu'ont écrits des conceptions précédentes, comme il l'est aux scénarios de son propre plan : par le code, puis par l'agent qui relit le plan. Un scénario qu'un test couvre déjà — les mêmes étapes avec les mêmes valeurs, et rien d'attendu que le test n'attende pas — est mis de côté avec le contrôle `PLAN-EXISTING`, et `setAside` nomme le fichier de ce test. Seul un test qui a réussi, dont le fichier est toujours là et dont le plan peut être lu, couvre quelque chose.

### Les tours d'une conception

Une conception peut se faire en plusieurs tours, chacun une conception à part qui planifie ce que les tests des tours précédents laissent de côté. `new DesignRounds(options, limits, round, visual).run()` les fait, l'un après l'autre, et donne ce qu'ils ont donné ensemble, avec `batch` : les nouveaux tests de chaque tour, ceux du lot, et pourquoi il n'a pas fait plus de tours.

| `batch.endedBy` | Quand |
| --- | --- |
| `tests` | Le lot a écrit les tests qu'il peut : `limits.maxTests`, ou sans borne quand il vaut `null`. |
| `idle-rounds` | `limits.maxIdleRounds` tours d'affilée n'ont apporté aucun nouveau test. Un nouveau test est un test qui a réussi, ou échoue à cause de l'application, à un chemin qu'aucun tour précédent n'a donné ; un tour qui en apporte un remet le compteur à zéro. |
| `guardrail` | `limits.deadline` est passée une fois un tour terminé : aucun autre n'est lancé, et les tests des tours précédents sont gardés. |
| `stopped` | Un tour a été interrompu par une limite, n'a pas pu démarrer, ou a réparé des tests : le résultat dit lequel, comme celui d'une conception. |

Le premier tour est toujours fait. Les tests visuels, quand la conception en fait, sont une conception à part, dans la limite de ce que le lot peut encore écrire. Elle est faite :

- une fois le premier tour terminé, quand un autre tour suit, pour qu'un lot dont les tours continuent d'apporter des tests donne quand même les visuels ;
- et de nouveau après le dernier tour d'un lot dont les tours sans nouveauté ont pris fin avant l'échéance, quand un tour a écrit un test depuis.

Un lot d'un seul tour l'a là seulement. Une conception visuelle interrompue par une limite arrête le lot, comme le fait un tour. Dans un tour, les passes se partagent les scénarios que le lot peut encore écrire : chacune peut planifier ce que les tests des passes précédentes ont laissé, et aucune passe ne démarre une fois qu'il ne reste rien.

Trois options du concepteur disent où se situe une conception dans son lot, et ce sont les tours et les passes qui les fixent :

| Option | Ce qu'elle fait |
| --- | --- |
| `round` | Le tour qu'est cette conception, `1` par défaut. À partir du deuxième, la requête dit que les tests des tours précédents sont écrits et ne demande que ce qu'aucun d'eux ne vérifie. Un plan sans scénario dit alors que la consigne est couverte : il est clos comme `covered`, sans `uncovered`, sans refus et sans erreur dans le journal, aucun test n'est écrit, et la conception réussit. |
| `maxScenarios` | Les scénarios que le plan peut contenir ; sans borne par défaut. La requête donne ce nombre. Un plan qui l'atteint est clos comme `full` : les scénarios de l'appel pour lesquels il n'a pas de place sont laissés de côté, dans l'ordre de l'appel, et l'agent et le journal apprennent lesquels. |
| `planned` | Les scénarios planifiés par les tours précédents, tels que les donne `planned` de leur résultat. Un scénario qui fait les mêmes étapes avec les mêmes valeurs que l'un d'eux, et n'attend rien de plus, est mis de côté avec le contrôle `PLAN-EARLIER`, quel que soit le sort du test de ce scénario : un test qui échoue, est resté inachevé ou n'a pas pu être écrit n'est pas planifié de nouveau dans la même conception. L'agent qui relit le plan en est informé comme il l'est des tests du dépôt. |

### Ce qu'un test fait aux données

Chaque scénario dit son effet (`effect`) : `read` quand son test ne fait que lire les données de l'environnement, `write` quand il en crée, modifie ou supprime. Tous les tests et tous les utilisateurs partagent ces données : un test qui écrit doit donc réussir de nouveau juste après avoir réussi. Il saisit des données à lui, comme un nom inventé qu'aucune autre exécution n'utilise, ou sa dernière étape remet en place ce qu'il a changé.

- **Dans le plan.** Un scénario dit en lecture seule qui cite un clic qui écrit est refusé avec `PLAN-EFFECT`. Un clic qui connecte n'écrit rien, bien que sa page envoie une requête : celui qui envoie les identifiants saisis juste avant, ou celui sur un élément dont le nom dit qu'il connecte — log in, sign in, se connecter, connexion. Un autre clic écrit quand la page a envoyé, pendant qu'il était fait, une requête de méthode `POST`, `PUT`, `PATCH` ou `DELETE`, telle que les liste l'outil réseau de l'application : un clic qui ne fait qu'ouvrir une boîte de dialogue, comme un clic sur *Respond*, n'écrit rien, et un clic qui envoie un formulaire écrit quel que soit son nom. Pour une application dont les requêtes ne peuvent pas être lues, le harnais se rabat sur la supposition tirée des mots du nom qui garde une exploration.
- **Dans le plan, encore.** Un scénario qui écrit, trouve un texte avant d'écrire quoi que ce soit, l'attend disparu à une étape ultérieure et ne l'attend plus jamais affiché supprime ce dont il part : il est refusé avec `PLAN-EFFECT`, et on lui demande une dernière étape qui remet le texte en place, faite sur les écrans elle aussi, ou des données à lui.
- **Sur les écrans.** Avant de garder un scénario qui écrit, le harnais regarde par lui-même : il rouvre l'adresse sur laquelle démarre le scénario et lit la page, sans que ce regard compte comme un regard de l'agent. Quand la page n'affiche plus un texte que la première étape y trouve, l'exploration a changé l'environnement et ne l'a pas remis en place : le plan est refusé avec `PLAN-EFFECT`, le journal dit ce que le harnais a vu, et l'agent doit le remettre en place sur les écrans, ou démarrer le scénario à partir de ce qu'affiche maintenant la page. Seule une première étape qui ouvre des adresses et rien d'autre est examinée ; une page qui ne peut pas être lue n'impose rien au plan, et une application à laquelle l'agent s'est connecté non plus : le harnais lit la page dans le navigateur de l'agent, connecté, alors qu'un test démarre déconnecté.
- **Dans les étapes.** Un scénario qui fait disparaître un texte puis le ramène dit quelle étape le remet en place, avec `"restores": true` : son test exécute cette étape, et celles qui la suivent, même quand une étape précédente a échoué, pour qu'un test qui échoue laisse les données comme il les a trouvées. Une telle étape commence par ouvrir une adresse, puisque la page peut alors être n'importe où, et attend ce dont le scénario est parti. Un plan qui ne respecte pas cela est refusé avec `PLAN-RESTORE`. Quand cette étape échoue aussi, ce qui est dit du test est l'erreur sur laquelle il a échoué d'abord, que le rapport garde sur son étape, puis celle sur laquelle il s'est terminé.
- **À l'exécution.** Un test qui écrit est exécuté une seconde fois une fois réussi. Quand la seconde exécution échoue ou ne peut pas avoir lieu, le test est tenu pour en échec, et l'agent apprend pourquoi : il dépend de données que sa propre exécution a changées.
- **Dans les étiquettes.** `@data-read` ou `@data-write`, pour qu'exécuter les tests qui ne font que lire soit à une commande près, par exemple `--grep @data-read`.

### Préparer les données par l'API

Une session des écrans a, à côté des outils de navigateur, `<application>_call_api` pour chaque application qui a une API dans l'environnement, sur sa première API seulement : celle dont la configuration Playwright donne l'adresse à un test. Un test des écrans l'appelle pour préparer ses données — l'enregistrement dont il a besoin, créé avant son premier écran avec des valeurs qui commencent par `Oqas` — ou pour les remettre en place une fois terminé ; un appel ne vérifie rien, ce que le test contrôle est sur les écrans. Une étape cite les appels qui l'ont faite dans `actions`, comme elle cite les actions du navigateur, et le harnais garde chacune de leurs lignes dans le plan avec `"api": true` ; le fichier du plan dit d'une telle étape qu'elle appelle l'API.

- **Dans le plan.** Un appel cité qui n'a pas réussi est refusé avec `PLAN-CALL`. Un scénario dit en lecture seule qui cite un appel `POST`, `PUT`, `PATCH` ou `DELETE` est refusé avec `PLAN-EFFECT`. La première action sur un écran ouvre une adresse, quels que soient les appels qui la précèdent (`PLAN-START`) ; une étape qui remet en place par l'API seule n'en ouvre aucune. Une valeur qu'un appel a envoyée avant qu'un écran l'affiche est une valeur inventée par le test, comme l'est une valeur saisie. L'outil ne supprime que ce que la session a créé : une exploration ne détruit rien.
- **Dans le test.** Le squelette prend la fixture `playwright` et ouvre, pour chaque application dont le test appelle l'API, un contexte de requête à elle, nommé d'après l'application, comme `deskApi` : sa `baseURL` est `OQAS_API_URL_<APPLICATION ID>`, et il envoie dans `extraHTTPHeaders` la clé que demande l'API, que le navigateur n'envoie jamais. Chaque appel est envoyé avec ce contexte et suivi de `await expect(response).toBeOK();`, pour qu'un test dont les données n'ont pas pu être préparées échoue là où elles ne l'ont pas été. Le contexte est libéré dans un `finally`. Une étape renvoie les corps qu'une étape suivante lit, comme l'identifiant de l'enregistrement qu'elle a créé ; les étapes jusqu'à la dernière dont une étape qui remet en place lit la réponse s'exécutent avant son `try`, car une préparation qui a échoué n'a rien à remettre en place.
- **Dans la configuration.** La configuration Playwright qu'écrit le harnais définit `OQAS_API_URL_<APPLICATION ID>` pour chaque application qui a une API, à partir de l'environnement ou de `oqas.json`, pour qu'un test des écrans la lise où qu'il s'exécute. Une configuration écrite par une version antérieure du harnais est mise à jour sur la branche de la conception ; une configuration écrite par une équipe est à elle de modifier.

### Les étiquettes d'un test

Le harnais écrit sur chaque test les étiquettes de son scénario, après son titre : `@level-functional`, `@domain-customers`, `@app-policy-management`, `@kind-functional`, `@case-negative`, `@data-read`, avec une étiquette `@app-…` pour chaque application sur laquelle agit un test qui en touche plusieurs. Elles sont dans le squelette, et le harnais les réécrit sur chaque texte que soumet l'agent, à la place de celles qu'il a pu donner : une exécution sélectionne les tests par elles, par exemple `--grep @level-smoke`. Elles ne disent rien de ce que fait un test, et deux tests qui ne diffèrent que par elles sont un même test.

### Les scénarios d'un plan, demandés jusqu'à couvrir la consigne

Un plan n'est pas clos par son premier appel. Une fois que les scénarios d'un appel ont passé les barrières, le harnais les garde et répond par un résultat qui n'est pas un refus : les scénarios gardés, et la question de ce dont la consigne a encore besoin. L'agent rappelle alors `propose_plan` avec seulement les scénarios à ajouter — un scénario qui porte le slug d'un scénario gardé le remplace — ou avec `"scenarios": []` une fois que chaque cas de la consigne a son scénario, ce qui clôt le plan. Ses instructions le lui disent dès le départ.

Chaque scénario soumis passe deux gardes contre les doublons, dans l'ordre :

1. **Par le code.** Le harnais compare ce que ferait le test du scénario à chaque scénario gardé, quels que soient leurs titres et leurs intentions : la même application, les mêmes valeurs saisies, les mêmes étapes — les lignes de code des actions que chacun cite, ou sa phrase quand il n'en cite aucune — et aucun texte attendu que l'autre n'attende pas à la même étape. Un tel scénario est mis de côté avec le contrôle `PLAN-DUPLICATE`.
2. **Par l'agent qui relit le plan**, quand `design.reviewPlan` de la configuration n'est pas `false`. C'est un agent à part, `PlanReviewer` : chaque revue se déroule dans une session à elle, avec ses propres instructions et `report_duplicates` pour seul outil, et reçoit les scénarios tels que le harnais les décrit et rien de la session qui planifie. Il est interrogé sur les scénarios que le code a laissés passer. Le harnais ne garde de son rapport que ce qui nomme un scénario soumis et un scénario antérieur, et continue sans lui quand sa session échoue. Le rapport termine la session. Ses lignes de la trace portent la phase `review`.

Un scénario mis de côté n'est jamais perdu : le plan le garde dans `setAside`, avec le scénario qui le couvre, qui a décidé — `{ "by": "harness", "check": "PLAN-DUPLICATE" }` ou `{ "by": "agent", "role": "plan-reviewer" }` — pourquoi et quand. Le journal le dit, l'agent l'apprend, et le fichier du plan le liste sous `Set aside`.

Le harnais cesse de demander, et le plan enregistre pourquoi dans `ended` :

| `ended` | Quand |
| --- | --- |
| `covered` | L'agent a appelé `propose_plan` sans scénario : il dit que la consigne est couverte. Un plan dont les scénarios fonctionnels de niveau `functional` portent tous sur ce qui marche se voit demander une fois, avant d'être clos, ce que l'application répond à une saisie qui ne correspond à rien, est erronée ou interdite, et ce qu'un utilisateur fait d'autre sur les mêmes écrans ; le même appel renvoyé confirme que la consigne ne demande rien de tel. |
| `exhausted` | Trois scénarios soumis d'affilée étaient des doublons. Le premier est seulement signalé à l'agent ; au deuxième, l'agent se voit rappeler qu'il peut dire que la consigne est couverte ; le troisième clôt le plan. Un scénario gardé entre-temps remet le compteur à zéro. |
| `session-end` | La session de l'agent s'est terminée une fois qu'on lui a demandé davantage : le plan est clos avec les scénarios gardés. |
| `full` | Le plan contient autant de scénarios que le permet `maxScenarios` : voir [les tours d'une conception](#les-tours-dune-conception). |
| `refused` | Six appels d'affilée ont été refusés par les barrières alors que le plan contenait des scénarios : il est clos avec eux, et le journal le dit. Un appel que les barrières laissent passer remet le compteur à zéro. Sans scénario gardé, la conception s'arrête, comme avant. |
| `none` | Les premiers appels n'ont donné aucun scénario, et ont dit dans `uncovered` pourquoi aucun test ne peut faire ce que demande la consigne. Au premier appel de ce genre, on demande une fois de planifier les applications une à une — une consigne qui en concerne plusieurs est souvent trop large pour être planifiée d'un coup —, et le même appel renvoyé le confirme : le plan est clos sans scénario, aucun test n'est écrit, et la conception réussit. Sans `uncovered`, un tel appel est refusé avec `PLAN-COUNT`. |

Le plan clos est alors inscrit et passe à la revue qui l'accepte ou le refuse.

### Tests en double, et ce qui est gardé

Savoir si un test fait ce que dit son plan est une autre affaire, pour un autre agent, qui relit le code. La session qui écrit un test reçoit seulement un rappel : un test qui réussit et exécute ce qu'exécute le test d'un scénario clos auparavant — le même corps une fois retirés ses titres, ses commentaires et sa mise en forme — fait l'objet d'une question, une seule fois, dans un résultat qui commence par `Warning (TEST-DUPLICATE)` ; l'agent le vérifie au regard de sa fiche. Clos de nouveau tel quel, il est gardé, classé `duplicate`, avec le chemin du test dont il est le doublon dans `duplicates` : il reste sur la branche, n'est pas exécuté avec les autres, et son scénario n'est plus un scénario pour lequel la conception doit donner un test.

Aucun test n'est perdu :

- Une session qui se termine alors que son scénario est ouvert — l'agent s'est arrêté, et a reçu trois rappels en vain — amène le harnais à clore le scénario (`SESSION-END`) : son test est gardé comme réussi quand sa dernière exécution a réussi, l'agent l'ayant seulement laissé ouvert, et comme inachevé sinon.
- Un test inachevé est un fichier comme les autres, au chemin de son scénario : le texte de sa dernière exécution, ou le squelette du scénario quand aucune n'a eu lieu.
- Un texte que les barrières ont refusé, comme un texte refusé par le compilateur ou la charte, n'est jamais gardé : chaque fichier du dépôt de tests les passe, pour que sa propre vérification de types passe aussi.
- Un scénario que l'agent abandonne comme irréalisable garde son fichier de la même façon. Il ne compte pas parmi les tests qu'une conception doit donner, un par scénario.

Un test dont la dernière exécution a réussi est gardé comme réussi, quoi que dise le diagnostic. Un test dont la dernière exécution a échoué est gardé tel quel, en échec, avec :

- la cause (`cause`) du diagnostic : `application` quand l'application ne fait pas ce qu'attend le plan, `plan` quand un texte attendu du plan est faux, `test` quand le test n'a pas pu être mis au point ;
- sa preuve (`evidence`) : ce qu'a montré l'exécution et ce que l'agent a vérifié ;
- l'étape et la classe sur lesquelles sa dernière exécution a échoué.

Le verdict appartient toujours au harnais. Un test gardé en échec ne compte parmi les tests qu'une conception doit donner que quand l'application est en faute.

Chaque valeur des variables que nomme la configuration est masquée dans le journal et dans ce que l'agent reçoit.

## Réparer des tests

Une consigne qui demande de corriger des tests du dépôt est une réparation, pas un plan. L'agent qui planifie appelle `repair_tests` avec leurs chemins au lieu de `propose_plan` — et, dans `instruction`, ce que la personne demande de changer, dans ses mots, quand elle le dit —, et sa session est terminée. La session qui répare un test reçoit cette instruction : changer le test comme la personne le demande et s'en tenir à son scénario pour tout ce dont elle ne dit rien.

**Quels tests, et pourquoi ils ont échoué.**

- Un test qui a réussi seul et échoué dans la suite entière est réparé avec la façon dont il y a échoué.
- De même pour un test que le dépôt avait déjà, qui a réussi quand la suite s'est exécutée sans les tests du run et a échoué après eux : les tests du run l'ont cassé, et la consigne demande de réparer celui des tests qui est en faute.
- Un test que le dépôt avait et qui ne réussissait pas avant le run — à l'étape qui exécute les tests existants avant la conception, ou sinon à sa dernière exécution — est laissé tel quel.
- Un test qui réussissait avant et échoue même sans les nouveaux tests a été cassé par les données que la conception a changées, et le run le dit, pour qu'une personne les remette en place. Le run dit les deux.
- Un test qui compare un écran doit masquer seulement les valeurs qui changent, jamais un tableau ou une page entière, et se procurer des données à lui quand d'autres tests ajoutent des lignes à ce qu'il affiche.

La suite s'exécute de nouveau après chaque réparation, et les réparations continuent tant que chacune laisse moins de tests en échec. Une API qui a répondu 429 à la suite, trop de requêtes, les arrête : le run dit que les échecs peuvent venir de la limite de débit plutôt que des données, et n'en répare aucun. La session qui répare un test apprend comment il a échoué, avec l'instruction, s'il y en a une, comme ce que l'agent qui planifie a trouvé de la cause.

**Ce que le harnais refuse.** Seul un test écrit par une conception peut être réparé : le plan de cette conception donne le scénario auquel sa réparation s'en tient. Le harnais refuse :

| Code | Cause |
| --- | --- |
| `REPAIR-UNKNOWN` | Un chemin qui n'est pas un test du dépôt. |
| `REPAIR-UNPLANNED` | Un test qu'aucun plan n'enregistre, comme un test écrit à la main. |
| `REPAIR-SAME-SCENARIO` | Deux tests de scénarios de même nom issus de plans différents. |
| `REPAIR-PLANNED` | Une réparation une fois que des scénarios d'un plan ont été soumis : une conception planifie de nouveaux tests ou répare ceux qui existent, pas les deux. |

**Comment se déroule une réparation.** Chaque test est alors écrit comme l'est le test d'un scénario, dans une session à lui, à une différence près : son fichier est celui qu'il a, et la session reçoit d'abord son texte, à exécuter tel quel avant de changer quoi que ce soit.

- Le harnais y tient : tant que ce texte n'a pas été soumis, `run_test` refuse tout autre texte (`REPAIR-AS-IS`), pour que l'agent voie comment le test échoue plutôt que de laisser de côté ce qui échoue.
- L'exécution remplace le fichier le temps qu'elle dure, puis le remet en place.
- La session ne reçoit pas de squelette : le test du dépôt est son point de départ, et ce que donne le plan de son scénario est indiqué à côté.
- Une réparation qui ne réussit pas — abandonnée comme irréalisable, ou close par le harnais — laisse le fichier tel que le dépôt l'a ; ce qui a été tenté est dans ses exécutions.
- Les barrières, les exécutions, le diagnostic et le verdict sont ceux de tout test ; le test est commité sur la branche dans son propre fichier, et l'état de la conception l'enregistre.

Une réparation est toute la conception : aucune passe ne la suit, visuelle ou d'un autre niveau.

## État de la conception

L'état est écrit dans `<stateDir>/designs/design-<date>.json`, et commité avec les tests sauf si git l'ignore. Il contient :

- la consigne, quand une a été donnée ;
- le chemin du fichier du plan accepté ;
- le test de chaque scénario clos, dans l'ordre du plan, avec le scénario qu'il réalise, le verdict (`verdict`) de l'exécution de son texte — `not_run` pour un test inachevé dont le texte n'a donné aucun verdict — et chacune de ses exécutions, avec son verdict et, pour une exécution en échec, sa classe et son étape.

`closedBy` donne le contrôle sur lequel le harnais a clos son scénario, quand il l'a fait : le code qui l'a refusé cinq fois, `TEST-STOP`, ou `SESSION-END`. L'application, le domaine et la raison d'un test sont ceux de son scénario.

Chaque test est classé, dans `classes`, une liste d'entrées datées dont la dernière dit où en est le test. Une entrée donne quand (`at`), la classe (`class`), qui l'a classé (`origin`) et pourquoi (`reason`) :

| Classe | Quand | Origine |
| --- | --- | --- |
| `passed` | Sa dernière exécution a réussi. | Le harnais, avec le contrôle qui a tranché : `run_test`, le code qui a refusé cinq fois après lui, ou `SESSION-END`. |
| `failing-application`, `failing-plan`, `failing-test` | Sa dernière exécution a échoué, et il est gardé en échec, selon qui est en faute. | L'agent qui l'a écrit (`{ "by": "agent", "role": "writer" }`), la raison étant sa preuve ; ou le harnais, pour `failing-test`, avec le code qui a refusé cinq fois. |
| `duplicate` | Il réussit, et exécute ce qu'exécute le test d'un autre scénario. | Le harnais, avec le contrôle `TEST-DUPLICATE`, une fois que l'agent qui l'a écrit a été averti et l'a gardé tel quel. |
| `unfinished` | Son scénario a été clos avant que son test soit mené à bien. | Le harnais, avec le contrôle : le code qui a refusé cinq fois, `TEST-STOP` ou `SESSION-END`. La raison dit pourquoi, puis ce qui a été tenté : les exécutions, chacune avec sa fin, et les codes qui ont refusé un appel, chacun avec le nombre de fois. |

```json
{
  "formatVersion": 4,
  "producedAt": "2026-11-13T10:00:00.000Z",
  "environment": "local",
  "brief": "Test the search of an order by customer.",
  "plan": ".oqas/designs/design-20261113T100000Z.plan.md",
  "branch": "oqas/design-20261113T100000Z",
  "base": "<commit the branch was created from>",
  "model": { "provider": "openai", "baseUrl": "http://localhost:1234/v1", "model": "<model>" },
  "run": { "iterations": 6, "actions": 3, "durationMs": 81234 },
  "tests": [
    {
      "path": "apps/shop/search-order-by-customer.spec.ts",
      "scenario": "search-order-by-customer",
      "verdict": "passed",
      "runs": [{ "verdict": "failed", "errorClass": "strict", "failedStep": "1. Search the orders of Veldane" }, { "verdict": "passed" }]
    },
    {
      "path": "apps/shop/order-total.spec.ts",
      "scenario": "order-total",
      "verdict": "failed",
      "runs": [{ "verdict": "failed", "errorClass": "assertion", "failedStep": "2. Open the order" }],
      "quarantine": {
        "cause": "application",
        "evidence": "The total stays empty although the order has two lines.",
        "failedStep": "2. Open the order",
        "errorClass": "assertion"
      }
    },
    {
      "path": "apps/shop/orders-look.spec.ts",
      "scenario": "orders-look",
      "verdict": "passed",
      "runs": [{ "verdict": "passed" }],
      "references": ["apps/shop/orders-look.spec.ts-snapshots/orders-look-1-shop.png"]
    }
  ],
  "unwritten": [{ "scenario": "search-nothing", "code": "TEST-VALUE" }]
}
```

## Le fichier du plan

Le plan accepté est écrit avec l'état, dans `<stateDir>/designs/design-<date>.plan.md`, et commité avec lui sauf si git l'ignore. Il a deux parties :

- **Une page Markdown qu'une personne lit.** Elle donne le plan, chaque texte sur une ligne : les scénarios dans leur ordre, chacun avec son intention, ses sources et ses données, puis ses étapes, chacune avec les lignes de code qui la font, les résultats qu'elle attend et les textes que l'écran affiche ou n'affiche plus. Chaque texte dit où un test le trouve : `in` l'élément que donne le plan, `in any of the <n>` éléments qui partagent son locator, `as the value of` un champ, ou `by its text` quand le plan ne donne aucun élément.
- **Sous le titre `Record`, un bloc `json` que le harnais relit** : `formatVersion`, l'identifiant de la conception (`design`), son environnement (`environment`), sa consigne (`brief`) quand une a été donnée, et les scénarios (`scenarios`) tels que le plan les garde, avec le `code` de chaque étape et les `elements` de chaque attendu.

````markdown
# Test plan design-20261113T100000Z

- Environment: local
- Brief: Test the search of an order by customer.

The harness wrote this file from the plan it accepted, and reads its last part again. Edit neither part by hand: a file whose two parts differ is not read.

## 1. search-order-by-customer

Search an order by customer name (functional, nominal). Application shop, domain orders.

- Intent: Verifies that a search by last name finds the orders of the customer.
- Sources: shop-db: public.orders
- Data: "Veldane" (shop-db)

### Step 1. Search the orders of Veldane

```ts
await page.goto("/orders");
await page.getByRole("textbox", { name: "Search orders", exact: true }).fill("Veldane");
await page.getByRole("button", { name: "Search", exact: true }).click();
```

Expect 1.1: The table lists the order of Mira Veldane only.

- shows "Veldane" as the value of `page.getByRole("textbox", { name: "Search orders", exact: true })`
- shows "ORD-1042" in `page.getByRole("cell", { name: "ORD-1042", exact: true })`
- no longer shows "ORD-1057" by its text

## Record

```json
{
  "formatVersion": 2,
  "design": "design-20261113T100000Z",
  "environment": "local",
  "brief": "Test the search of an order by customer.",
  "scenarios": [
    {
      "id": "search-order-by-customer",
      "title": "Search an order by customer name",
      "intent": "Verifies that a search by last name finds the orders of the customer.",
      "kind": "functional",
      "case": "nominal",
      "application": "shop",
      "domain": "orders",
      "sources": [{ "source": "shop-db", "item": "public.orders" }],
      "data": [{ "value": "Veldane", "from": "shop-db" }],
      "steps": [
        {
          "action": "Search the orders of Veldane",
          "code": [
            "await page.goto(\"/orders\");",
            "await page.getByRole(\"textbox\", { name: \"Search orders\", exact: true }).fill(\"Veldane\");",
            "await page.getByRole(\"button\", { name: \"Search\", exact: true }).click();"
          ],
          "expects": [
            {
              "result": "The table lists the order of Mira Veldane only",
              "shows": ["Veldane", "ORD-1042"],
              "absent": ["ORD-1057"],
              "elements": [
                { "text": "Veldane", "locator": "page.getByRole(\"textbox\", { name: \"Search orders\", exact: true })", "field": true },
                { "text": "ORD-1042", "locator": "page.getByRole(\"cell\", { name: \"ORD-1042\", exact: true })", "field": false }
              ]
            }
          ]
        }
      ]
    }
  ]
}
```
````

L'enregistrement est écrit avec deux espaces d'indentation, une valeur par ligne ; il est abrégé ici. `readPlanFile` ne lit un fichier que s'il est, au caractère près, ce qu'écrit `planFileText` pour son enregistrement. Un fichier sans enregistrement, avec un enregistrement qui n'est pas du JSON ou d'une autre version de format, ou dont la page ou l'enregistrement ont été modifiés à la main, n'est pas lu.

## Résultat

### La trace

Les sessions sont tracées dans `<stateDir>/traces/design-<environment>-<date>.jsonl`, au format de la [trace d'une cartographie](cartographer.md), avec une phase par session : `plan`, puis `write` une fois pour chaque scénario écrit ; les sessions de l'agent qui relit le plan écrivent leurs lignes sous `review`. Une phase contient :

- la requête et chaque rappel ;
- chaque raisonnement, texte et appel d'outil de l'agent avec son résultat ;
- chaque entrée du journal écrite entre-temps ;
- ce que la session a demandé au modèle (`usage`) ;
- comment elle s'est terminée : `done` quand la session a donné ce pour quoi elle existait, un plan accepté ou un scénario que l'agent a clos, `truncated` quand une limite l'a coupée, `failed` sinon.

Une ligne `person` est un message de la personne remis à la session de la phase, écrit une seule fois : un message rappelé à une session ultérieure se lit dans sa requête, et n'a pas de ligne à lui. Chaque ligne est passée à `observe` au moment où elle est écrite. Une conception arrêtée avant sa première session n'écrit aucune trace.

### Ce que renvoie `run()`

| Champ | Ce qu'il contient |
| --- | --- |
| `ok` | Vrai quand chaque scénario du plan a un test qui a réussi ou échoue à cause de l'application, ceux dont le test est classé `duplicate` mis à part. |
| La trace | Son chemin, quand une session a démarré. |
| La branche | Quand des tests ont été écrits. |
| L'état et le fichier du plan | Leurs chemins, quand ils ont été écrits. |
| Les tests | Les tests de la conception. |
| `stoppedBy` | La limite qui a interrompu la conception, quand l'une a arrêté la session qui planifie avant son plan, ou la session d'un scénario pendant qu'il était ouvert. |
| Le journal | Sous forme d'entrées `{ level, message }`. |

### Ce qui est écrit, cas par cas

- Avec moins de tels tests que de scénarios, ceux qui sont gardés sont écrits et commités quand même, les inachevés compris, et le journal donne leur nombre.
- Avec aucun, rien n'est écrit et aucune branche n'est créée, sauf si une limite a arrêté la conception après que son plan a été accepté : l'état et le fichier du plan sont alors écrits, et rien n'est commité.
- Quand le plan est refusé, par la revue ou six fois par les barrières, rien n'est écrit et aucune branche n'est créée ; le journal donne le motif.
- Quand une limite de l'autonomie arrête la session d'un scénario pendant qu'il est ouvert, le journal nomme la limite, et la conception s'arrête là : les tests des scénarios clos avant sont écrits, et le scénario en cours ne l'est pas. Une limite qui arrête une session une fois son scénario clos, ou la session qui planifie une fois son plan accepté, n'arrête rien : la conception continue avec la session suivante.
- Quand une session échoue, la conception s'arrête, et ce qui a été gardé est écrit.

Le concepteur exécute chaque test avec `runner`, qui donne le verdict ; la revue de la branche les juge.
