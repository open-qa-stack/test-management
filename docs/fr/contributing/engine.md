# Le moteur

[English](../../en/contributing/engine.md) · **Français**

Le moteur, `@open-qa-stack/engine`, est le cœur applicatif d'Open QA Stack : toutes les règles du produit vivent ici, et nulle part ailleurs. Si vous changez le comportement d'un run, d'une session, de la configuration ou d'une campagne, c'est ce paquet que vous modifiez. [La commande `oqas`](../use/command.md) expose les opérations dans un terminal et [l'API](../api/sessions.md) les expose en HTTP, toutes deux sur la base de données de l'instance ; aucune n'ajoute de règle.

Le moteur réunit quelques classes :

- **`Run`** est un run sur un dépôt de tests : toutes les étapes, au même endroit, quel que soit ce qui le lance.
- **`Sessions`** porte [les opérations sur les sessions d'une instance](#les-opérations-sur-les-sessions) : en ouvrir une, lui parler, la reprendre une fois terminée, l'interrompre, les lire, en suivre une. Elle exécute chaque session avec un `Run`, dans le processus qui les héberge.
- **`Configuration`** porte [les opérations sur la configuration d'une instance](#les-opérations-sur-la-configuration) : la lire, vérifier une modification, en enregistrer une, prendre ou écrire `oqas.json`. Elle garde les révisions dans la base de données.
- **Les autres opérations** portent sur les documents des sources de connaissances, les tests du dépôt, les exécutions, les navigateurs de l'instance et les campagnes. Elles suivent plus bas.

Voici un run lancé depuis le code :

```ts
import { liveRuntime, Run } from "@open-qa-stack/engine";

const code = await new Run({
  repositoryRoot: "/work/tests",
  configuration, // a ConfigurationSource, such as a Configuration
  environment: "local",
  brief: "Test the search of a customer and their profile.",
  env: process.env,
  journal, // a JournalOutput
  openInbox: (run) => inboxOf(run), // an Inbox
  store, // a RunStore
  openRuntime: (config) => liveRuntime(config, process.env),
}).run();
```

## Ce que fait un run

Un run passe par huit étapes. Chaque étape ne démarre que si la précédente a réussi. Une fois les prérequis passés, le bilan s'exécute quoi qu'il arrive aux autres.

1. **Configuration.** Le run lit la révision en vigueur de la configuration par le port `configuration`. Une instance qui n'en garde encore aucune prend `oqas.json`, à la racine du dépôt de tests, comme première révision. Le run valide ensuite la configuration au regard de l'environnement, choisit l'environnement visé et résout la charte de test.
2. **Prérequis.** Le run vérifie que :
   - le dossier est la racine d'un dépôt git qui a un commit ;
   - le serveur du modèle répond à sa liste de modèles avec la clé. Un serveur qui ne répond pas, ou refuse la clé, est signalé avec la variable de la clé, jamais sa valeur. Un modèle de GitHub Copilot n'a pas de serveur propre à interroger : c'est sa session qui dit s'il répond ;
   - `npm` peut être lancé ;
   - le dépôt est un projet Playwright.

   Il lit aussi, une fois, le rôle avec lequel chaque base de données de l'environnement est connectée. Une base dont le rôle peut atteindre son serveur n'arrête rien. Le journal dit en revanche que les agents n'ont aucune requête libre sur cette base, en nommant la base, ses applications et le rôle à déclarer, et aucune session du run ne reçoit l'outil qui exécute une telle requête.
3. **Accueil.** Cette étape demande une `reception` (là où se lisent les tests que l'instance garde) et un brief. L'agent d'accueil de `@open-qa-stack/agents` lit d'abord le brief.
   - Quand le brief est une question, l'agent d'accueil y répond lui-même, à partir des tests qu'il trouve et lit. Le run passe alors à son bilan sans rien cartographier ni concevoir : son état indique `answered`, et il se termine en `passed`.
   - Quand le brief demande des tests, l'agent d'accueil choisit les niveaux de la pyramide auxquels ils appartiennent, parmi ceux de la configuration. Le run continue avec la conception de ces seuls niveaux.
   - Un agent d'accueil qui échoue ou atteint une limite arrête le run en `interrupted`.

   Le run d'une session reçoit le catalogue de son hôte. Un run sans catalogue, ou sans brief, saute cette étape.
4. **Cartographie.** Les documents des sources que l'instance garde sont écrits dans le dossier d'état, où les agents les lisent. Puis le cartographe de `@open-qa-stack/agents` cartographie les sources sans fiche à jour et les consolide dans la base de connaissances.
5. **Référence.** Avec `design.reference`, les tests que le dépôt a déjà s'exécutent avant la conception : ceux qui passent doivent encore passer après. Une personne peut sauter cette étape, avant son début ou pendant qu'elle s'exécute. Le dernier verdict que l'instance garde de chaque test dit alors s'il passait avant.
6. **Conception.** Les dépendances du dépôt de tests sont installées. Puis le concepteur de `@open-qa-stack/agents` conçoit les tests par passes, sur une nouvelle branche locale. Chaque test est vérifié au regard de la charte et exécuté contre l'application avant d'être gardé. Un run qui reçoit la `branch` d'un run précédent poursuit plutôt sur cette branche : la conception la récupère, lit les tests qu'elle contient comme ceux du dépôt, et y commite ses propres tests.
7. **Exécution.** Les tests conçus s'exécutent avec ceux que le dépôt avait déjà, et le harnais rend un verdict par test. Le concepteur répare deux sortes d'échecs : un test conçu qui passait seul et échoue dans la suite, et un test que le dépôt avait, qui passait avant le run et échoue après ses tests. La suite s'exécute alors de nouveau, tant que chaque réparation laisse moins de tests en échec.
8. **Bilan.** Le run signale les messages qu'aucun agent n'a reçus, ferme le runtime des agents et écrit l'état du run.

[La page de la commande](../use/command.md#étapes) dit ce que fait chaque étape pour la personne qui demande les tests.

### Comment un run se termine

`run()` se résout avec le code de fin du run, l'un des `ExitCode` de `@open-qa-stack/domain` :

| Code | Nom |
| --- | --- |
| 0 | `passed` |
| 1 | `failed` |
| 2 | `unsettled` |
| 3 | `configuration` |
| 4 | `prerequisite` |
| 5 | `interrupted` |

Une étape qui s'arrête sur une erreur inattendue est signalée dans le journal et termine le run en `interrupted`. `run()` ne rejette que si un port rejette : le journal refuse une entrée hors d'une étape, ou l'état ne peut pas être écrit.

## Ce qui reste dans le dépôt de tests

Le dépôt de tests est un dossier dans lequel le moteur travaille, quel que soit l'hôte. Il contient :

- la branche de la conception et ses commits ;
- les fichiers de tests ;
- les fiches et la base de connaissances ;
- l'état de la conception et les traces des agents, sous le dossier d'état ;
- le résultat de l'exécution des tests.

Un hôte donne au moteur un dossier qui est la racine d'un dépôt git ; le moteur n'abstrait pas le système de fichiers. Rien n'est poussé, et la configuration git du dépôt est laissée telle quelle.

## Les ports

Un port est ce qui change d'un hôte à l'autre. Le moteur déclare le port ; l'hôte donne son adaptateur dans les options du run.

| Option | Port | Ce que le moteur en fait |
| --- | --- | --- |
| `configuration` | `ConfigurationSource` | Donne la révision en vigueur de la configuration, `current()`. Un premier fichier invalide, ou l'absence de toute configuration, arrête le run avec `configuration` (3), ses erreurs dans le journal. Une variable que nomme la configuration et qui n'est pas définie là où l'instance tourne est signalée en `[CONFIG-VARIABLE]` : quelle variable, ce que la configuration y lit (la clé d'une API, l'identifiant d'un compte, la chaîne de connexion d'une source, la clé du modèle) et que faire. |
| `journal` | `JournalOutput` | Dit ce que fait le run, une entrée à la fois, et fait garder le journal une fois les prérequis passés. |
| `follow` | `(line: TraceLine) => void`, facultatif | Montre chaque ligne de la trace des agents à mesure qu'elle s'écrit. |
| `watch` | `PageWatcher` de `@open-qa-stack/tools`, facultatif | Enregistre les pages que pilotent les agents, telles que les voit une personne qui suit le run. |
| `openInbox` | `(run: RunReference) => Inbox` | Donne aux agents ce qu'une personne dit pendant le run. |
| `questionWaitMs` | `number` | Combien de temps les agents attendent la réponse de la personne à une question avant que l'arbitre réponde à sa place. Sans cette option, l'arbitre répond aussitôt. Une session dont la personne a demandé à être questionnée s'exécute avec dix minutes. |
| `documents` | `DocumentStorePort` de `@open-qa-stack/domain` | Donne les documents des sources de connaissances que l'instance garde, que la cartographie écrit d'abord dans le dossier d'état. |
| `memory` | `MemoryStorePort` de `@open-qa-stack/domain` | Garde les [mémoires des agents](../agents/cartographer.md#mémoire), qu'ils rappellent et complètent. |
| `lessons` | `readonly Lesson[]` de `@open-qa-stack/domain`, facultatif | Les leçons que les personnes du projet ont données aux agents, chacune remise à l'agent qu'elle concerne. |
| `dataRecords` | `DataRecordStorePort` de `@open-qa-stack/domain`, facultatif | Garde, d'un run au suivant, les enregistrements sur lesquels les agents ont appelé une API, avec les tests qui en dépendent : le [registre des données](../agents/designer.md#le-grand-livre-des-enregistrements). |
| `domainSettings` | `readonly DomainSetting[]` de `@open-qa-stack/domain`, facultatif | Ce qu'une personne a réglé pour les domaines de la connaissance, que la conception suit. |
| `sharedBrowser` | `SharedBrowserReader` de `@open-qa-stack/domain`, facultatif | Relit, tel qu'il est maintenant, le navigateur de l'instance depuis lequel la session a été demandée. |
| `store` | `RunStore` | Écrit l'état du run à sa fin. |
| `lastVerdicts` | `() => Promise<readonly LastVerdict[]>`, facultatif | Ce qu'a donné chaque test la dernière fois que l'instance l'a exécuté. Sans l'étape de référence, il dit si un test que le dépôt avait passait avant le run. |
| `openRuntime` | `(config: ResolvedConfig) => Promise<OpenRuntime>` | Ouvre le runtime des agents quand démarre la première étape qui appelle le modèle, et le ferme au bilan. |
| `runner` | `CommandRunner` de `@open-qa-stack/domain`, facultatif | Lance `npm` et les tests. |
| `sqlClient` | `(connectionString: string) => SqlClient` de `@open-qa-stack/tools`, facultatif | Lit le rôle avec lequel chaque base est connectée, dans les prérequis ; PostgreSQL par défaut. |
| `now` | `() => Date`, facultatif | Date le run, ses entrées et ses étapes, et compte le garde-fou de l'autonomie. |
| `stop` | `AbortSignal`, facultatif | Demande au run de s'arrêter, quand son hôte l'interrompt : voir [arrêter un run](#arrêter-un-run). |
| `skips` | `StepSkips`, facultatif | Les étapes qu'une personne saute pendant le run : l'étape de référence. |

Un seul hôte branche un run sur ces ports pour toutes les présentations, un terminal comme un serveur : [les opérations sur les sessions](#les-opérations-sur-les-sessions). Voici ce qu'il donne :

| Option | L'adaptateur que donnent les opérations |
| --- | --- |
| `configuration` | La `Configuration` de l'hôte : une session qui démarre lit la révision en vigueur. |
| `journal` | `SessionJournal` : chaque entrée devient des événements de la session, une fois le journal gardé. |
| `follow` | Chaque ligne devient des événements de la session. |
| `openInbox` | `SessionInbox` : les messages que la personne a dits à la session, déposés en mémoire une fois que le store les a pris. |
| `store` | `SessionRunStore` : l'état donne le résultat avec lequel la session se termine. |
| `openRuntime` | `liveRuntime`, avec l'environnement du processus, sauf si l'hôte des opérations en donne un autre. |
| `runner` | Un `LocalRunner` dans le dépôt de tests, qui est la valeur par défaut, sauf si l'hôte des opérations en donne un autre. |
| `now` | L'horloge du système, qui est la valeur par défaut, sauf si l'hôte des opérations en donne une autre. |
| `stop` | Le signal de l'exécution, déclenché quand la session est interrompue ou que son hôte s'arrête. |

Ce que dit un run est le même dans tous les hôtes. C'est déclaré dans `@open-qa-stack/domain`, sous `src/run/`, pour que quiconque lit un run le trouve sans dépendre du moteur :

- `RunEntry` et ses étapes ;
- `TraceLine`, avec ses phases et ses événements ;
- `RunState` et `ExitCode` ;
- `PersonMessage` ;
- les dossiers du dossier d'état où écrivent les agents et les tests : `RUNS_FOLDER`, `TRACES_FOLDER`.

Le moteur déclare ses ports, et aucun de ces éléments.

Une `RunReference` nomme un run pour un port : son identifiant (`oqas-` suivi de la date de son démarrage), et le dossier d'état du dépôt de tests tel que le nomme la configuration, pour un hôte qui garde un run à côté des tests.

### `JournalOutput`

```ts
interface JournalOutput {
  location(run: RunReference): string;
  keep(run: RunReference, earlier: readonly RunEntry[]): void;
  entry(entry: RunEntry): void;
}
```

`entry` reçoit chaque entrée à mesure qu'elle s'écrit. Une entrée contient :

- quand elle a été écrite, et son étape ;
- si elle ouvre ou clôt l'étape, informe, ou signale une erreur ;
- le message ;
- pour la fin d'une étape, sa durée et le nombre de requêtes envoyées au modèle ;
- pour la fin de la configuration, le `scope` du run : l'environnement visé, les identifiants des applications que déclare la configuration, et les niveaux de la pyramide des tests demandés à sa conception.

`entryLine` écrit une entrée sous la forme de la ligne que lit une personne, la même dans tous les hôtes. Le moteur masque toute valeur que la configuration déclare secrète avant qu'une entrée ne sorte.

`keep` est appelé une fois, quand les prérequis sont passés : un run qu'arrêtent la configuration ou les prérequis ne garde aucun journal. Il reçoit les entrées écrites jusque-là, à garder avant celles à venir. Les entrées de la configuration ont été écrites avant que les secrets soient connus ; `keep` les donne masquées, pour que le journal gardé ne contienne aucun secret. `location` nomme le journal gardé, et l'état du run garde ce nom sous `journal`.

Une sortie qui lève une erreur arrête l'étape en cours, ce que le journal signale ensuite s'il le peut encore.

### `Inbox`

```ts
interface Inbox {
  pending(): readonly PersonMessage[];
  heard(): readonly PersonMessage[];
  delivered(through: number): void;
}
```

La boîte de réception d'un run est l'`Inbox` de `@open-qa-stack/agents`. Les sessions qui mènent une étape la lisent :

- `pending` donne les messages qu'aucune session n'a encore reçus, numérotés à partir de 1 dans l'ordre d'envoi ;
- `delivered` les marque comme reçus ;
- `heard` donne ceux reçus depuis le début du run, que l'on rappelle aux sessions suivantes.

La lecture n'attend rien : une boîte lit ce qu'elle contient et rend la main. C'est pourquoi un hôte qui prend les messages ailleurs, par exemple dans une base de données, va les chercher lui-même et les y dépose. Le bilan signale chaque message encore en attente, qu'aucun agent n'a reçu.

`openInbox` est appelé une fois par run, après la configuration.

### `RunStore`

```ts
interface RunStore {
  write(run: RunReference, state: RunState): Promise<void>;
}
```

`write` est appelé une fois, au bilan, avec le `RunState` du run : ce qu'il visait, chaque étape avec sa durée et ses requêtes au modèle, ce qu'ont produit la cartographie et la conception, le verdict de chaque test, et l'étape qu'une limite a arrêtée, le cas échéant. Un store qui ne peut pas écrire rejette, et `run()` rejette avec lui.

Un run arrêté par une limite n'est pas repris. Ce qu'il a produit reste dans le dépôt de tests, et le run suivant ne cartographie que les sources sans fiche à jour. Un run suivant sur la même branche, comme le tour suivant de sa session, poursuit la conception que la limite a arrêtée : les scénarios que son plan accepté a laissés sans test sont écrits sans replanifier. Un run sur sa propre branche conçoit à neuf.

## La langue de la personne

Le runtime des agents est enveloppé dans un `SpokenRuntime`. Chaque session d'un run (cartographie, conception et relectures) termine alors ses instructions par la `languageRule` de `@open-qa-stack/agents` pour la `language` de la configuration, l'anglais par défaut. Ce qu'un agent dit à la personne, les raisons qu'il donne et les constats qu'il rapporte sont écrits dans cette langue. Les instructions elles-mêmes, et les messages du harnais aux agents, restent en anglais.

## Le périmètre d'un run

Un run peut recevoir un périmètre, tel qu'une session le garde : certaines applications, certains domaines de la connaissance, certains niveaux.

- **Applications et niveaux.** `scopedConfig` du domaine restreint d'abord la configuration au périmètre. Le run ne travaille que sur les applications et les niveaux que nomme le périmètre, comme si la configuration n'en déclarait pas d'autres. Un périmètre qui nomme une application ou un niveau que la configuration ne déclare pas arrête le run à sa configuration.
- **Domaines.** Ils vont à la conception. L'agent qui planifie apprend que la base de connaissances ne contient que ces domaines, et le plan ne peut citer qu'eux. Un domaine que la connaissance n'a pas ne donne lieu à aucune conception, et le run dit lequel.

Le journal indique le périmètre à la fin de la configuration.

## Arrêter un run

Un hôte arrête un run en déclenchant l'`AbortSignal` qu'il a donné en `stop`. Rien n'est tué : le run s'arrête de lui-même, là où il a déjà ses gardes.

- Le runtime des agents est enveloppé dans un `StoppableRuntime`, à côté du garde-fou de l'autonomie et du compte des requêtes. Une fois l'arrêt demandé, il n'ouvre plus de session, et le tour en cours de chaque session s'achève aussitôt sur une `RunStoppedError`, au milieu d'un appel au modèle que personne n'attend.
- L'étape qui menait la session s'arrête sur ce refus, et le journal le dit : `The cartography stopped: the run was asked to stop.`
- Aucune autre étape de la chaîne ne démarre (cartographie, conception, exécution), et celle qui aurait démarré le dit. Ce qui tourne hors des agents et qui est en cours, une installation ou les tests, va d'abord à son terme.
- Le bilan clôt le run comme n'importe quel autre : le runtime est fermé, l'état est écrit, et `run()` se résout avec `interrupted` (5).

## Ce que fournit l'hôte d'un run

Pour faire tourner le moteur, un hôte :

1. Lui donne un dépôt de tests sous forme de dossier, racine d'un dépôt git qui a un commit, et les variables d'environnement que nomme la configuration : un environnement, ou ce qui le lit au début de chaque run, comme `Secrets`.
2. Implémente `JournalOutput`, pour montrer les entrées à qui suit le run et les garder ; `RunStore`, pour garder l'état de chaque run ; et `Inbox`, pour transmettre aux agents ce qu'une personne dit pendant le run.
3. Prend les lignes de la trace des agents avec `follow`, pour les montrer au travail.
4. Ouvre le runtime des agents. `liveRuntime` l'ouvre sur le modèle de la configuration : par une passerelle qui lui est propre pour une clé de fournisseur, avec le compte GitHub de la machine pour un modèle de GitHub Copilot. Tout hôte l'utilise, sauf s'il apporte un autre `AgentRuntime`.
5. Traduit la fin de `run()` en ce qu'il rapporte. Les opérations sur les sessions terminent une session avec le résultat lu dans l'état écrit par le run, et interrompent une session dont le run n'en a écrit aucun, ou à qui l'on a demandé de s'arrêter.

Un hôte doit aussi s'attendre à ce que `keep` ne soit jamais appelé pour un run qu'arrêtent la configuration ou les prérequis. Un hôte qui attend `keep` pour signaler les entrées signale celles qu'il détient au retour de `run()`.

Un hôte ne porte aucune étape d'un run. Il importe `@open-qa-stack/engine` ; le moteur n'importe aucun hôte.

## Les opérations et leurs clients

Les opérations du moteur sont listées dans `OPERATIONS` de `@open-qa-stack/domain`, regroupées par la classe qui les porte. Cette liste est le contrat que remplit chaque client. Une personne atteint chaque opération dans trois clients : la console (par l'API), la commande et la conversation. Chaque client dit, dans un test de parité typé sur cette liste, comment il offre chaque opération, ou pourquoi il ne l'offre pas encore :

| Client | Son test de parité | Ce que vérifie le test |
|---|---|---|
| L'API, et la console à travers elle | `apps/api/test/operation-parity.test.ts`, `apps/web/test/operation-parity.test.ts` | La route répond, et pas comme une route que le framework ne connaît pas ; le client de la console a la méthode, et un écran l'appelle. |
| La commande | `apps/cli/test/operation-parity.test.ts` | Les arguments sont ceux que prend la commande. |
| La conversation | le même fichier | La commande après une barre oblique est l'une de celles de la conversation. |

Les règles qui en découlent :

- Une opération ajoutée à la liste ne compile pas dans ces tests tant que chaque client n'a pas dit comment il l'offre, ou ne l'a pas déclarée manquante avec une raison. Le nombre d'opérations manquantes dans un client ne fait que baisser.
- Les opérations qui montrent une page en direct et agissent dessus, `SCREEN_OPERATIONS`, demandent un écran. La commande et la conversation disent pourquoi elles ne les offrent pas, ce qui n'est pas un manque.
- Le moteur vérifie dans l'autre sens. `packages/engine/test/operations.test.ts` refuse une classe exportée par le moteur que la liste ne nomme pas, et une méthode publique de ses classes qui n'est ni dans la liste ni dans `HOST_METHODS`, les méthodes qu'un hôte appelle en démarrant ou en s'arrêtant, chacune avec la raison qui en fait une.

## Les opérations sur les sessions

`Sessions` est ce qu'une instance fait de ses sessions, sans HTTP, sans terminal et sans SQL. Une présentation appelle ces opérations et n'y ajoute rien : [l'API](../api/sessions.md) en HTTP, [la commande `oqas`](../use/command.md) dans un terminal.

```ts
import { Sessions } from "@open-qa-stack/engine";

const sessions = new Sessions({ store, repository: "/srv/tests", takesOver: true, env: process.env, logger });
await sessions.start();
const session = await sessions.open({ request: "Test the search of a customer.", environment: "local" });
const events = await sessions.events(session.id, 0);
const leave = events.subscribe({ event: (event) => show(event), ended: () => done(), failed: (error) => report(error) });
```

| Opération | Ce qu'elle fait |
| --- | --- |
| `start()` | Commence l'hébergement. Lit la révision en vigueur, en prenant `oqas.json` comme première sur une instance qui n'en garde aucune ; enregistre dans le store le projet qu'elle nomme ; interrompt les sessions qu'un processus mort a laissées `running` ; reprend celles qu'il a laissées en attente quand l'hôte reste ; démarre la première ; puis bat à partir de là. Fait une seule fois ; un démarrage qui a échoué est refait à la prochaine ouverture d'une session. |
| `stop(withinMs)` | Arrête l'hébergement : aucune autre session ne démarre, celle qui tourne est priée de s'arrêter, et sa fin est attendue pendant le temps donné. Se résout avec `false` si elle ne s'est pas terminée à temps : l'exécution est alors laissée finir d'elle-même, et abandonne ce que le store, que son hôte ferme, ne prend plus. Les battements cessent, et ceux qu'a donnés le processus sont retirés : ce qu'il héberge encore apparaît aussitôt comme abandonné. Aucun minuteur ne lui survit. |
| `open(opening)` | Demande la session au store, puis la démarre aussitôt si aucune ne tourne : elle est rendue `running`, ou `queued` quand elle attend son tour. Voir [ce qu'une ouverture peut nommer](#ce-quune-ouverture-peut-nommer) plus bas. Lève `NoRepositoryError` sur un hôte sans dépôt de tests. |
| `say(id, message)` | Fait prendre le message par le store, qui le numérote et l'inscrit dans le fil, puis le dépose dans la boîte de l'exécution de la session quand elle tourne ici. |
| `resume(id, message)` | Fait reprendre par le store une session terminée, pour un nouveau tour sur ce que dit la personne, puis la démarre aussitôt si aucune ne tourne, comme `open` : elle est rendue `running`, ou `queued`. Lève `SessionStateError` pour une session en cours, qui prend plutôt un message, et `NoRepositoryError` sur un hôte sans dépôt de tests. |
| `interrupt(id)` | Demande à une session qui tourne ici de s'arrêter ; interrompt aussitôt une session en attente ; laisse dans le store l'interruption d'une session qu'un autre processus exécute. |
| `pause(id, paused)` | Fait garder par le store qu'une personne retient les agents d'une session en cours, ou ne les retient plus, et les retient ou les libère aussitôt quand elle tourne ici : ils finissent l'action en cours et attendent avant la suivante. |
| `skip(id, step)` | Fait garder par le store qu'une personne saute une étape d'une session en cours (l'étape de référence), et la saute aussitôt quand elle tourne ici : le run arrête l'étape si elle s'exécute, ou l'omet quand elle arrive. |
| `remap(source?)` | Cartographie de nouveau la connaissance. Supprime la fiche de la source nommée, ou de chaque source du premier environnement, avec les domaines qu'elle avait trouvés, puis ouvre une session d'objet `map`. Quand une telle session attend ou tourne déjà, elle le dit et ne supprime rien. Une source que la configuration ne déclare pas est signalée. Lève `NoRepositoryError` sur un hôte sans dépôt de tests. |
| `project()` | Le projet : nommé d'après le dépôt de tests, avec les applications de la révision en vigueur de la configuration, pour qu'une modification enregistrée les nomme aussitôt. Pour un hôte sans dépôt de tests, tel que le store le garde. |
| `sessions()`, `session(id)` | Lisent ce que garde le store. |
| `thread(id)` | Lit les événements d'une session jusqu'ici. |
| `events(id, after)` | Donne les événements d'une session à suivre, à partir d'un rang, jusqu'à sa fin. |

Une session qui n'existe pas lève `UnknownSessionError`. Une session terminée refuse un message ou une interruption avec `SessionEndedError`. Ce sont des erreurs de `@open-qa-stack/domain`, qu'une présentation formule pour son client.

### Ce qu'une ouverture peut nommer

- **Un navigateur de l'instance (`browser`).** L'ouverture demande sa requête suivie de la page, de l'élément désigné et de ce que montre la page, tels que `browserBrief` du domaine les écrit à partir de `SharedBrowsers.context` de l'hôte. Elle travaille dans l'environnement du navigateur, sauf si elle en nomme un autre. La session garde l'identifiant du navigateur, que ses agents relisent en travaillant, avec `context` de l'hôte. `UnknownBrowserError` quand l'hôte n'a pas ce navigateur ouvert.
- **Un enregistrement (`recording`).** L'ouverture demande sa requête suivie de la navigation, telle que `navigationBrief` du domaine l'écrit, à partir du store des enregistrements de l'hôte. `UnknownRecordingError` quand ce store n'en garde aucun sous cet identifiant.

### Les tours d'une session

Une session avance par tours : le premier sur ce qui l'a ouverte, puis un de plus chaque fois qu'une personne la reprend après sa fin.

On demande au run d'un tour qui reprend une session ce que la personne dit maintenant. Avant cela, il reçoit ce dont ses agents ont besoin des tours précédents : ce qui a été demandé au début et depuis, les messages qui ont atteint un agent, ce qu'a répondu l'agent d'accueil, et les verdicts du dernier tour terminé. Il reçoit aussi la branche où se trouvent les tests de ces tours, et la poursuit : sa conception les lit comme les tests du dépôt, écarte ce qu'ils couvrent déjà, et commite ses propres tests à côté.

Un message qu'aucun agent n'a reçu lors d'un tour précédent est transmis aux agents de celui-ci, comme tout message que garde la session. Le résultat de la session est celui de son dernier tour, que la fin du tour inscrit dans le fil.

### Dans le processus hôte

Qui héberge les opérations appelle le moteur directement, comme une fonction asynchrone, dans son propre processus. Il n'y a ni processus d'exécution séparé, ni file d'attente entre processus. Le store garde la vérité (les sessions, leurs événements, les messages), et trois petites choses vivent dans la mémoire du processus.

**Le registre des exécutions en cours.** `RunningExecutions` contient une entrée par session qui tourne dans le processus ; c'est ainsi qu'une opération qui nomme une session retrouve son exécution. Une entrée contient trois choses :

- `inbox`, l'`Inbox` du run, que les agents lisent à chacune de leurs étapes ;
- `stop`, un `AbortController` dont le run a reçu le signal ;
- `ended`, la promesse de l'exécution, qui se règle une fois la fin de la session écrite, et ne rejette jamais.

Le registre ne décide rien et ne garde aucun état de session : une exécution y est ajoutée avant sa première étape et retirée après sa dernière.

**La file des sessions en attente.** Une seule session tourne à la fois dans un processus : deux runs dans le même dépôt de tests écriraient sur la branche l'un de l'autre. `WaitingSessions` est l'ordre dans lequel elles démarrent, qui est l'ordre dans lequel elles ont été demandées. Quand une exécution se termine, la session suivante démarre.

**Les notifications des événements.** `EventNotifications` réveille qui suit une session hébergée par ce processus, une fois que le store a pris ce que la session a gagné. Rien n'écoute la base de données.

### Plusieurs processus sur un même store

Plusieurs processus peuvent atteindre le même store : un serveur, et des commandes dans des terminaux. Le registre de l'un est hors de portée des autres, donc **le store est leur point de rencontre**. Trois règles les empêchent de se gêner.

**1. Un processus héberge les sessions qu'il a ouvertes, et aucune autre.** `Sessions` se nomme à sa création, `host-` suivi d'un identifiant aléatoire, et le store garde ce nom sur chaque session qu'il demande et démarre. Seuls `start()` et `open()` font d'un processus un hôte. Un processus qui n'appelle ni l'un ni l'autre (il lit, parle, interrompt, suit) n'héberge rien, ne bat pour rien, et ne touche jamais une autre session que celle sur laquelle on l'interroge.

**2. Un hôte bat.** Toutes les `beatMs`, une seconde par défaut, un hôte :

1. dit au store qu'il est vivant : chaque session en cours qu'il héberge porte la date du battement ;
2. s'occupe de ce qu'a laissé un hôte mort. Les sessions dont l'hôte n'a pas battu depuis `silentAfterMs`, 15 secondes par défaut, sont interrompues si elles tournaient. Si elles attendaient, elles sont reprises (mises en file ici, puis exécutées) quand cet hôte est un hôte qui reste (`takesOver`). Un hôte qui exécute la session qu'il ouvre puis s'en va, comme `oqas --brief`, n'en reprend aucune : elles attendent un hôte qui reste ;
3. lit les messages envoyés à chaque session qu'il exécute, et les dépose dans la boîte de son exécution, qui ne prend un message qu'une fois ;
4. lit les interruptions demandées pour ses sessions, et déclenche le `stop` de chacune.

Un battement, c'est une poignée de requêtes courtes. Un battement auquel le store ne répond pas est signalé une fois, et refait au suivant.

**3. Ce qui passe d'un processus à l'autre passe par le store, et se lit au battement suivant.**

| Depuis un autre processus | Ce que garde le store | Quand l'hôte agit |
| --- | --- | --- |
| `say(id, message)` | Le message, numéroté et inscrit dans le fil, en attente. | À son battement suivant : dans les `beatMs`, le message est dans la boîte, et l'agent au travail le trouve à sa prochaine étape. |
| `interrupt(id)` d'une session qui tourne | La date de la demande d'interruption, sur la session. | À son battement suivant : dans les `beatMs`, le run est prié de s'arrêter, et la session est dite interrompue une fois qu'il l'a fait. |
| `pause(id, paused)` | La date de la demande de pause, sur la session, ou aucune. | À son battement suivant : dans les `beatMs`, les agents se retiennent avant leur prochaine action, ou agissent de nouveau ; une session en attente démarre retenue. Une question posée à une personne les libère le temps d'attendre sa réponse. |
| `interrupt(id)` d'une session en attente, ou dont l'hôte est silencieux | La session, interrompue aussitôt. | Son hôte la trouve terminée quand vient son tour, et passe. |
| `events(id, after)` | Rien. | Le suiveur relit le store toutes les `followMs`, une demi-seconde par défaut, jusqu'à la fin de la session. |

Les cadences forment un `SessionsPace`, qu'un hôte donne en `pace` ; `DEFAULT_PACE` est celle décrite ci-dessus. Le silence qui signale une mort est long par rapport au battement, exprès : un hôte seulement lent (une machine chargée, une écriture qui attend un autre processus) n'est jamais pris pour mort.

Ce que ces règles ne font pas : elles n'empêchent pas deux hôtes d'exécuter chacun une session dans le même dépôt de tests en même temps. Une personne qui démarre un second hôte sur un dépôt en prend la responsabilité.

### Le trajet d'un message

1. `say` fait prendre le message par le store : le store le numérote, le garde en attente, et ajoute l'événement `user_message` qui l'annonce.
2. On demande au registre l'exécution de la session. S'il y en a une, le message est déposé dans sa boîte, où l'agent au travail le trouve à sa prochaine étape, et qui suit la session est réveillé.
3. S'il n'y en a pas, la session attend, ou un autre processus l'exécute : le message reste en attente dans le store. Une exécution lit les messages en attente de sa session à son démarrage, et son hôte les relit à chaque battement.
4. Le run transmet le message à un agent. La ligne de trace qui le dit devient la commande du store qui le marque remis, laquelle ajoute `message_delivered`.

Un message peut atteindre la boîte plus d'une fois : déposé par `say`, il fait aussi partie de ceux que le store garde jusqu'à ce qu'un agent l'ait reçu. Il n'y entre qu'une fois, par son numéro.

### Le trajet d'un événement

1. Le run écrit une entrée de son journal, ou une ligne de la trace de ses agents.
2. `RunThread` de `@open-qa-stack/domain` la transforme en événements de la session, comme pour tout hôte.
3. `SessionWriter` les écrit dans le store, dans l'ordre où ils ont été dits, une écriture à la fois ; ce qui est dit entre-temps part ensemble à l'écriture suivante. Une écriture qui échoue est refaite, après un délai qui double jusqu'à une borne, jusqu'à ce que le store la prenne.
4. Une fois l'écriture prise par le store, la session est notifiée en mémoire, et chaque `SessionEventStream` abonné dans ce processus relit le store depuis le dernier événement qu'il a transmis. Un flux sur une session qu'héberge un autre processus n'est notifié par personne, et relit le store à la cadence de son processus.

`events(id, after)` donne un `SessionEventStream`. Son `subscribe` transmet à l'écouteur les événements que le store contient après le rang, puis chaque nouveau à mesure que la session est notifiée. Il se termine après l'événement qui dit la fin de la session, aussitôt quand cet événement est au rang ou avant. La fonction que rend `subscribe` arrête le suivi ; un flux terminé ou en échec se libère de lui-même.

### L'écran des agents

`screen(id, listener)` montre à la personne qui suit une session ce que voient ses agents. Les outils de navigateur de chaque application enregistrent sa page avec rrweb à mesure qu'ils l'ouvrent, et `AgentScreens` transmet chaque événement aux écouteurs de la session, dans la mémoire du processus, à mesure qu'il arrive. Rien n'est écrit dans le store.

- Un écouteur qui arrive pendant qu'une page est ouverte reçoit d'abord la page enregistrée de nouveau en entier.
- Une session qui attend son tour ne transmet rien avant de tourner.
- Une session terminée transmet `{ kind: "ended" }` aussitôt.
- Une session qu'héberge un autre processus ne transmet rien, puisque ses pages sont dans ce processus.
- La fin du run est transmise à chaque écouteur, qui n'entend plus rien ensuite.

La fonction que rend `screen` arrête le suivi.

`designate(id, application, generation, node)` dit comment un test trouve un élément de la page d'une application que pilotent les agents, par le nœud que rrweb lui a donné dans une génération de cette page, sans agir dessus, pour qu'une personne puisse le commenter. Elle est refusée quand les agents n'ont aucune page de cette application ouverte dans ce processus, quand la page a changé depuis cette génération, et quand l'élément n'y est plus.

### La fin d'une session

| Ce qui s'est passé | Comment la session se termine |
| --- | --- |
| Le run est allé jusqu'à son bilan. | `completed`, avec le résultat lu dans l'état écrit par le run : `answered` quand l'agent d'accueil a répondu seul, `passed`, `failed`, `inconclusive`, ou `stopped` quand une étape n'est pas allée à son terme. |
| Le run est allé jusqu'à son bilan, et a exécuté ses tests. | Comme ci-dessus, une fois l'exécution de ses tests gardée dans le store des exécutions, à partir du rapport du runner. Un store qui la refuse est journalisé et signalé par un événement `refusal` ; la session garde son résultat. |
| La configuration ou un prérequis a arrêté le run. | `interrupted` : les entrées écrites par le run sont transmises comme événements, puisque ce sont elles seules qui disent pourquoi. |
| La session a été interrompue, ou son hôte s'est arrêté. | `interrupted`, une fois que le run s'est terminé de lui-même, quoi qu'il ait écrit. |
| Le run, ou une lecture du store autour de lui, a échoué. | `interrupted`, après un événement `refusal` qui dit pourquoi. L'échec est journalisé, et la session suivante tourne. |
| Le store a refusé de démarrer la session. | C'est journalisé et la session est passée : elle reste telle que le store la garde. |
| Un autre processus a demandé son interruption. | `interrupted`, comme si la demande venait d'ici : l'hôte lit la demande à son battement suivant. |
| Le store a terminé la session sous son exécution : son hôte est resté silencieux plus longtemps que la cadence ne le permet, et un autre l'a pris pour mort. | L'exécution est priée de s'arrêter, et n'écrit plus rien. |

Un processus tué laisse sa session `running` dans le store, et ne bat plus. Une fois son silence prolongé, le prochain hôte qui bat interrompt la session ; une interruption demandée entre-temps le fait aussitôt.

### La connaissance cartographiée dès son ajout

Un hôte qui cartographie la connaissance ouvre une session d'objet `map` à deux moments : une fois démarré, et une fois une révision de la configuration enregistrée. Il le fait quand une source que lit la cartographie (une source de connaissances autre que des logs, ou l'interface d'une application) n'a pas encore de fiche dans le dépôt de tests, ou quand aucune base de connaissances ne réunit les fiches. Il ne le fait pas quand une telle session attend ou tourne déjà.

- La session cartographie le premier environnement que déclare la configuration. Son run est celui d'une session qui teste, terminé une fois la base de connaissances écrite, sans brief ni conception. Son résultat est `passed`, sans test.
- Une fiche ou une base de connaissances présente est gardée : dire si elle est à jour revient à la cartographie, à la session suivante.
- Ce qui empêche l'hôte de demander, comme un store qui ne répond pas, est journalisé, et la révision ou le démarrage suivant réessaie.
- Une révision enregistrée par un autre processus est vue au démarrage suivant.

### Héberger les opérations

Un hôte donne à `Sessions` un `SessionsHost` :

| Champ | Ce que fournit l'hôte |
| --- | --- |
| `store` | Le `SessionStorePort` de `@open-qa-stack/domain` : là où les sessions sont gardées. `@open-qa-stack/store` l'implémente sur la base de données de l'instance, un fichier SQLite ou un serveur PostgreSQL. |
| `configuration` | La [`Configuration`](#les-opérations-sur-la-configuration) de l'instance, sur le même dépôt de tests : les runs et l'hôte lisent par elle la révision en vigueur. |
| `documents` | Le `DocumentStorePort` de `@open-qa-stack/domain` : là où sont les documents des sources de connaissances que l'instance garde, que les runs écrivent dans le dossier d'état. |
| `memory` | Le `MemoryStorePort` de `@open-qa-stack/domain` : là où sont gardées les [mémoires des agents](../agents/cartographer.md#mémoire), que les agents de chaque run rappellent et complètent. |
| `domainSettings` | Le `DomainSettingStorePort` de `@open-qa-stack/domain` : ce qu'une personne a réglé pour les domaines de la connaissance, que les sessions suivent. |
| `lessons` | Le `LessonStorePort` de `@open-qa-stack/domain`, pour `list` les leçons que les personnes du projet ont données aux agents, que chaque run lit à son démarrage. |
| `dataRecords`, facultatif | Le `DataRecordStorePort` de `@open-qa-stack/domain` : les enregistrements sur lesquels les agents appellent une API, que chaque run lit en concevant, et garde. |
| `executions` | L'`ExecutionStorePort` de `@open-qa-stack/domain` : là où est gardée l'exécution des tests qu'a lancés chaque session ou lancement. |
| `blockCatalog`, facultatif | Le store du catalogue des blocs, relu chaque fois qu'une exécution est gardée. |
| `testCatalog`, facultatif | Le store du catalogue des tests, et ce qui garde les tests sous leurs identifiants : les tests sont relus une fois une session terminée. |
| `reviewCatalog`, facultatif | Le store des tests écrits par les conceptions, relu une fois une session terminée. |
| `recordings`, facultatif | Le store des navigations enregistrées, d'où une session peut partir. |
| `browsers`, facultatif | Les navigateurs de l'instance depuis lesquels une session peut être demandée : `context` et `capture` de `SharedBrowsers`. |
| `repository` | Le chemin absolu du dépôt de tests où tournent les sessions, un dossier qui contient `oqas.json` ; `undefined` pour un hôte qui ne sert que ce que garde le store. |
| `takesOver` | Si l'hôte reste pour exécuter tout ce qui attend, comme le fait un serveur, et reprend donc les sessions qui attendent un hôte mort ; `false` pour un hôte qui exécute la session qu'il ouvre puis s'en va. |
| `mapsKnowledge`, facultatif | Si l'hôte [cartographie la connaissance en attente](#la-connaissance-cartographiée-dès-son-ajout), comme le font un serveur et la conversation ; `false` par défaut, pour une commande qui exécute la session qu'elle ouvre puis s'en va. |
| `env` | L'environnement des runs : les variables que nomme la configuration du dépôt (la clé du modèle, les comptes de test), ou un `EnvironmentSource` relu au début de chaque run. |
| `logger` | Un `SessionsLogger` : là où sont signalés une session qui démarre, une session terminée, et ce qui se passe mal autour. |
| `openRuntime`, facultatif | Ouvre le runtime des agents d'un run ; `liveRuntime` sur le modèle de la configuration par défaut. |
| `runner`, facultatif | Le `CommandRunner` qui lance npm et les tests ; la machine, dans le dépôt de tests, par défaut. |
| `now`, facultatif | L'horloge des runs ; celle de la machine par défaut. |
| `writerPace`, facultatif | Comment une écriture que le store n'a pas prise est refaite : 250 millisecondes au début, 10 secondes au plus, par défaut. |
| `pace`, facultatif | Les cadences du processus parmi les autres qui atteignent le store : `DEFAULT_PACE` par défaut. |

Un hôte appelle `start()` à son démarrage, ou laisse `open()` le faire. La révision en vigueur est lue (un premier fichier invalide est laissé aux runs, qui le signalent), et le projet que garde le store est nommé d'après le dépôt de tests, avec les applications de la révision en vigueur. L'hôte appelle `stop(withinMs)` avant de fermer son store.

Les deux présentations :

- [l'API](../api/sessions.md) démarre avec son serveur, et reste ;
- [`oqas --brief`](../use/command.md) héberge la session qu'il ouvre.

Toutes deux reçoivent les stores des sessions, de la configuration, des documents, des mémoires des agents et des exécutions de `InstanceDatabase` de [`@open-qa-stack/store`](database.md#la-base-dune-instance-assemblée), qui assemble la base de données d'une instance une fois pour tous les processus.

## Les opérations sur la configuration

La configuration d'une instance vit dans sa base de données, sous forme de révisions. Chaque révision contient le document entier, tel que le contient `oqas.json`, avec sa date, son origine et l'empreinte du fichier qui le contient. La révision en vigueur est la dernière.

La base de données est la seule source. `oqas.json` en est une copie, gardée avec les tests dans git ou donnée à l'intégration continue. Il est lu pour donner à une instance sa première révision, ou quand une personne le demande, et écrit quand une personne le demande.

`Configuration` porte ces opérations, sur le `ConfigurationStorePort` de `@open-qa-stack/domain`, qu'implémente `@open-qa-stack/store` :

```ts
import { Configuration } from "@open-qa-stack/engine";

const configuration = new Configuration(instance.configuration, "/srv/tests");
const { revision, file } = await configuration.view();
```

| Opération | Ce qu'elle fait |
| --- | --- |
| `view()` | La révision en vigueur, et où en est `oqas.json` par rapport à elle : `in_step` quand il la contient, `changed` quand il diffère, `missing`. Rien n'est écrit. |
| `revisions()` | Toutes les révisions, sans leur document, la plus récente d'abord. |
| `check(document)` | Toutes les erreurs que le schéma d'`oqas.json` et ses règles trouvent dans une configuration, chacune à sa place, sans rien enregistrer. |
| `current()` | La révision en vigueur ; une instance qui n'en garde aucune prend `oqas.json` comme première, d'origine `file`. `inForce()` la donne de la même façon, et `undefined` quand il n'y en a aucune à prendre. |
| `synchronise()` | Prend `oqas.json` comme révision en vigueur quand il en diffère : une révision d'origine `file`. Un fichier illisible laisse la révision en vigueur telle quelle. |
| `save(document, basedOn, origin)` | Une modification faite dans la console, ou par une commande comme `oqas model set` : une révision d'origine `console`, ou `command` quand la commande le dit. Aucun fichier n'est écrit. |
| `restore()` | Écrit la révision en vigueur dans `oqas.json`, par-dessus son contenu. La révision en vigueur ne change pas. |

Leurs règles :

- **Quand le fichier est lu.** Quand l'instance ne garde encore aucune révision, comme au premier lancement ou en intégration continue ; et quand une personne le demande, avec `synchronise()`. Jamais sinon : un fichier modifié dans un éditeur se prend avec `oqas config import`, ou depuis la console.
- **Un fichier invalide** est refusé avec `InvalidConfigurationError`, qui contient toutes les erreurs trouvées. La révision en vigueur reste telle quelle, et un run qui n'en a aucune s'arrête sur les erreurs.
- **Une modification enregistrée** est d'abord validée, et refusée avec `InvalidConfigurationError` si elle est invalide. Elle part de la révision en vigueur, dont elle nomme le numéro : une modification faite à partir d'une révision remplacée depuis par une autre est refusée avec `StaleRevisionError`.
- **Le fichier écrit** est le document dans l'ordre où le schéma déclare ses clés, indenté de deux espaces. Le même document donne toujours le même texte, et le diff du fichier montre ce qui a changé. Un fichier qui contient la révision en vigueur est `in_step`, quelle que soit la mise en forme du fichier dont elle a été prise.
- **La validation est celle du fichier** : le schéma d'`oqas.json` et les règles qui portent sur tout le document, sans l'environnement. C'est le run qui dit, sur la machine qui l'exécute, si une variable que nomme la configuration est définie. Une révision ne contient aucun secret, pas plus que le fichier : seulement les noms des variables.
- **Un hôte sans dépôt de tests** garde quand même sa configuration, et n'a pas de fichier : `restore` lève `NoRepositoryError`. Sans révision ni fichier, `current`, `synchronise` et `restore` lèvent `NoConfigurationError`.

`CharterRules.list()` donne les règles de la charte de test par défaut, chacune avec son identifiant, son énoncé, sa justification et sa source. Une équipe les lit avant d'en écarter une, ou d'en ajouter une à elle, sous `charter` dans la configuration.

`AgentPrompts.list()` donne le prompt de chaque agent tel que l'écrit le code, avec ses variables et le SHA-256 de son texte. Une équipe le lit avant d'écrire son propre prompt à sa place, sous `agents` dans la configuration ; l'empreinte lui dit quand le prompt qu'elle a remplacé a changé depuis. Les runs suivent ce que l'équipe demande à un agent par `TeamRuntime` : un prompt de l'équipe est écrit avec les valeurs des variables que donne la session, à la place du prompt de l'agent par lequel commencent ses instructions, et les instructions de l'équipe les terminent.

### Tester la connexion au modèle

`ModelConnection` teste une connexion au modèle avant tout enregistrement, pour qu'une personne voie si elle répond et choisisse le modèle parmi ceux qu'elle propose. `check(model, key)` prend la section `model` telle qu'elle est rédigée, avec la clé que la personne a saisie sans l'enregistrer encore, et répond un `ModelConnectionCheck` :

- pour un modèle de GitHub Copilot, ce que répond le compte GitHub de la machine (`checkGitHubAccount` du harnais) ;
- pour une clé de fournisseur, `key-missing` sans interroger le serveur quand aucune clé n'a été saisie et que la variable qui la contient n'a pas de valeur dans l'environnement reçu ; sinon, ce que répond le serveur (`checkProviderModels`).

### Les valeurs des variables

`Secrets` porte les opérations sur les valeurs des variables que nomme la configuration : la clé du modèle, les chaînes de connexion, les comptes des tests. Tout ce qui les demande (la console, une commande, la conversation) appelle ces opérations, sans règle propre.

- `list()` donne chaque variable que nomme la configuration en vigueur, une fois, avec ce qu'elle contient et d'où vient sa valeur : l'environnement du processus, une valeur enregistrée, ou aucune.
- `save(name, value)` enregistre la valeur de l'une d'elles à la place de celle enregistrée. Elle lève `UnknownSecretError` pour une variable que la configuration ne nomme pas ; `SecretRefusedError` pour une valeur vide, ou pour une variable que définit l'environnement du processus, qui l'emporte ; et `NoRepositoryError` sur un hôte sans dépôt de tests.
- `current()` donne l'environnement que lisent les runs : celui du processus, complété des valeurs enregistrées. `Secrets` est un `EnvironmentSource` : un hôte le donne aux opérations sur les sessions et à `ModelConnection` à la place d'un environnement. Elles le lisent au début de chaque run, de chaque test, si bien qu'une valeur enregistrée par un autre processus est lue au suivant.

Un `SecretStore` garde les valeurs. `FileSecretStore` les garde dans `secrets/values.json` du dossier d'état du dépôt de tests : un fichier que seul son propriétaire lit, dans un dossier dont le propre `.gitignore` le tient hors de git, quoi que dise le `.gitignore` du dépôt. Aucune opération ne rend une valeur. La [route de l'API](../api/configuration.md#tester-la-connexion-au-modèle) liste les états.

## Tester une source de connaissances

`KnowledgeSources` teste qu'une source de connaissances répond avant tout enregistrement ou indexation, pour qu'une personne corrige un chemin, une adresse ou une chaîne de connexion au moment où elle la déclare.

`check(source, typed)` prend la source telle qu'elle est rédigée, avec la chaîne de connexion que la personne a saisie pour une base de données sans l'enregistrer encore. Elle lit la source comme la cartographie la lit d'abord (`knowledgeInventory` des outils) et répond :

- `ok`, avec le nombre d'éléments que contient la source ;
- `failed`, avec la raison ;
- `unchecked`, pour des logs, qui se lisent pendant qu'une session tourne.

Les documents que garde l'instance sont comptés dans son store. Rien n'appelle le modèle, rien n'est écrit, et un hôte sans dépôt de tests ne teste aucune source qui s'y lit. La [route de l'API](../api/knowledge.md#tester-une-source) et `oqas knowledge check` l'appellent.

## Où en est la cartographie

`KnowledgeMapping.state()` dit où en est la cartographie de la connaissance, selon la configuration en vigueur :

- chaque source que lit la cartographie dans le premier environnement : `mapped` ou `truncated` selon sa fiche, `mapping` pendant qu'une session d'objet `map` tourne, `waiting` sinon ;
- la base de connaissances, quand il y en a une d'écrite.

Une fiche ou une base de connaissances illisible compte comme absente. La [route de l'API](../api/knowledge.md#où-en-est-la-cartographie), l'écran de la connaissance de la console et `oqas knowledge mapping` l'appellent.

## Les opérations sur les documents

Une source de connaissances de `type` `document` déclarée `"stored": true` contient des documents téléversés dans l'instance, plutôt que des fichiers du dépôt de tests : la base de données de l'instance les garde, et elle seule. `KnowledgeDocuments` porte les opérations sur ces documents, sur le `DocumentStorePort` de `@open-qa-stack/domain`, qu'implémente `@open-qa-stack/store`, et sur les révisions de la configuration, qui déclarent les sources :

```ts
import { KnowledgeDocuments } from "@open-qa-stack/engine";

const documents = new KnowledgeDocuments(instance.documents, instance.configuration);
await documents.upload("specs", [{ name: "quotes.md", bytes: content.length, content }]);
```

| Opération | Ce qu'elle fait |
| --- | --- |
| `list(source)` | Les documents d'une source, sans leur texte, dans l'ordre de leur nom. |
| `read(source, name)` | Un document, avec son texte. |
| `upload(source, files)` | Garde les fichiers d'un téléversement comme documents de la source, tous ou aucun : un document dont la source a déjà le nom le remplace. |
| `remove(source, name)` | Retire un document de la source. |

Leurs règles :

- **Une source prend des documents une fois que la révision en vigueur la déclare `stored`.** Tout autre identifiant (aucune source, une source d'un autre type, ou des documents du dépôt) est refusé avec `UnknownDocumentSourceError` : une révision déclare une source, puis on y téléverse des documents. Un document que la source ne contient pas est refusé avec `UnknownDocumentError`.
- **Un téléversement est vérifié en entier avant que rien ne soit gardé**, par `readUpload` de `@open-qa-stack/domain` :
  - un document au moins, et 20 au plus ;
  - chacun un fichier Markdown de 1 000 000 octets au plus (le plus gros fichier que lisent les outils des agents), en texte UTF-8 ;
  - chaque nom donné une seule fois, sans barre oblique, caractère de contrôle ni point initial.

  Un téléversement qui enfreint une règle est refusé avec `InvalidDocumentsError`, qui contient toutes les erreurs, chacune à son document.
- **Un run les lit depuis le dossier d'état.** Au démarrage de sa cartographie, il écrit les documents de chaque source de ce genre dans `<stateDir>/documents/<id>/`, qu'il vide d'abord, et les agents lisent ce dossier comme une source de documents du dépôt. Le dossier est une copie pour le run : rien ne le relit, et le run suivant le remplace.

## Préparer le dépôt de tests

`RepositorySetup` fait du dépôt de tests un projet Playwright à partir de la révision en vigueur de la configuration, comme le font `oqas --init` et le « Get started » de la console. Il prend la racine du dépôt, ou aucune, et ce qui donne la révision en vigueur.

| Opération | Ce qu'elle fait |
| --- | --- |
| `state()` | Si le dossier est un dépôt git (`none`, `empty` sans commit, `ready` avec un commit) et s'il contient un `playwright.config.ts`. |
| `prepare()` | Écrit les fichiers du projet qui manquent et garde les autres, et crée le dossier de chaque application. Dans un dossier qui n'était pas un dépôt git, lance `git init` et commite `oqas.json` avec ce qu'il a créé (`SETUP_COMMIT`), signé `Open QA Stack <oqas@localhost>` quand la machine n'a pas d'identité git. Lève `NoRepositoryError` sans racine. |

`START_ADVICE` est la phrase que dit chaque présentation quand il n'y a pas de configuration : commencer par `oqas --ui`, ou écrire un `oqas.json`.

## Les opérations sur les tests du dépôt

`RepositoryTests` liste les tests Playwright du dépôt de tests, quel qu'en soit l'auteur, tels que les garde la base de données de l'instance.

Ils sont lus une fois depuis leurs fichiers, sous le dossier des applications que nomme la révision en vigueur (`repository.appsDir`, `apps` par défaut), puis gardés avec le texte de chaque fichier (`TestCatalogStorePort`). Ils sont relus :

- au démarrage de l'hôte ;
- à la fin d'une session, qui a pu écrire des tests, ou laisser sa branche récupérée ;
- quand `TestSources` modifie un test ;
- quand `TestReviews` en valide un ;
- par `RepositorySync`.

Chaque lecture garde chaque test qui porte un identifiant sous cet identifiant.

```ts
import { RepositoryTests } from "@open-qa-stack/engine";

const tests = new RepositoryTests({ repository: repositoryRoot, configuration, identities: instance.tests, catalogs: instance.testCatalog });
const listed = await tests.list();
```

| Opération | Ce qu'elle fait |
| --- | --- |
| `list()` | Les tests du dépôt, dans l'ordre de leur chemin, chacun avec son titre, ses étapes, ses étiquettes et ce qu'elles disent de lui : ses applications, niveau, domaine, fonctionnalité, genre, cas et données, par `testFacets` de `@open-qa-stack/domain`. Aucun pour un hôte sans dépôt, ou avant qu'une révision soit en vigueur. |
| `listed()` | La même chose, avec ce qui empêche certains fichiers d'être listés tels quels. |
| `source(path)` | Le texte d'un fichier de tests, tel qu'il était à la dernière lecture des tests. |
| `refresh()` | Relit les tests depuis leurs fichiers, et les garde à la place des précédents. |

[L'API](../api/tests.md) l'expose en HTTP.

### Les blocs

`RepositoryBlocks` donne le catalogue des blocs du dépôt de tests, tel que le garde la base de données de l'instance. Un bloc est une fonction exportée du dossier des blocs d'une application, qui rend son étape. Chaque bloc est accompagné de la façon dont il s'est terminé la dernière fois.

Le catalogue est lu une fois depuis les fichiers, puis gardé. Il est relu au démarrage de l'hôte, quand `ExecutionRecorder` garde une exécution (le run a pu écrire des blocs), et par `RepositorySync`. Le compilateur TypeScript lit les blocs, pour leurs entrées, ce qu'ils rendent et leur commentaire de documentation ; les fichiers de tests et de parcours sont lus pour ce qu'ils importent. Les règles du catalogue sont `blockCatalog` de `@open-qa-stack/domain`.

```ts
import { RepositoryBlocks } from "@open-qa-stack/engine";

const blocks = new RepositoryBlocks({ repository: repositoryRoot, configuration: instance.configuration, executions: instance.executions, catalogs: instance.blockCatalog });
const { items, anomalies } = await blocks.catalog();
```

| Opération | Ce qu'elle fait |
| --- | --- |
| `catalog()` | Les blocs gardés, dans l'ordre de leurs fichiers, chacun avec son application, son nom, le titre de son étape, ses entrées, sa sortie, sa description, les tests et parcours qui l'importent, et son état ; puis ce qui en tient certains à l'écart. Lu depuis les fichiers quand aucun n'est encore gardé. Aucun pour un hôte sans dépôt, ou avant qu'une révision soit en vigueur. |
| `refresh()` | Relit les blocs depuis les fichiers tels qu'ils sont, et les garde à la place du catalogue précédent. C'est un hôte qui l'appelle, pas une personne. |

`RecordingBlocks` fait un bloc à partir d'un enregistrement. `make(id, title)` l'écrit dans le dossier des blocs de l'application de l'enregistrement, commite ce seul fichier sur la branche où se trouve le dépôt de tests, relit le catalogue et en rend le bloc. Le texte du bloc est `recordingBlock` de `@open-qa-stack/domain`, et les règles qui le refusent sont décrites dans [les navigateurs](../api/browsers.md#blocs).

### Remettre la base en phase

`RepositorySync` remet la base de données en phase avec le dépôt de tests, quand ils se sont écartés. `sync()` :

- relit les tests, ceux qu'ont écrits les conceptions, et le catalogue des blocs ;
- garde les runs que trouve `PastRuns` ;
- donne aux exécutions gardées sans leurs tests pas à pas ce que dit leur rapport ;
- dit combien de chaque.

C'est une personne qui le demande : `POST /api/repository/sync`, `oqas repository sync`, et la carte du dépôt de tests dans la console.

### Les tests à relire

`DesignedTests` donne les tests qu'ont écrits les conceptions, pour qu'une personne les relise, tels que les garde la base de données de l'instance (`ReviewCatalogStorePort`). Chacun vient avec son scénario, ses exécutions, les remarques des agents qui l'ont relu, et les fichiers que sa conception a écrits pour lui.

Ils sont lus une fois depuis l'état des conceptions, leurs plans et leurs branches, puis gardés. Ils sont relus au démarrage de l'hôte, à la fin d'une session, et par `RepositorySync`. `TestReviews` les liste avec ce qu'une personne a décidé de chacun, et fait entrer un test validé dans la branche de travail : aucune requête ne lit le dépôt de tests, et seule une décision y écrit.

[L'API](../api/blocks.md) l'expose en HTTP.

## Les opérations sur les exécutions de tests

`Executions` lit les exécutions de tests que garde l'instance, depuis le store que lui donne l'hôte. Les opérations sur les sessions gardent l'exécution des tests qu'a lancés chaque session (voir [la fin d'une session](#la-fin-dune-session)).

Chaque test est nommé par le chemin de son fichier et ses titres, avec la version à laquelle il a tourné :

- le commit du dépôt de tests ;
- le SHA-256 de son fichier ;
- le SHA-256 du test lui-même, sans ses commentaires ni sa mise en forme, avec le fait que le test était ou non le même dans le commit.

Le store numérote les versions de chaque test d'après cette dernière empreinte, que `versions` lit pour les tests d'un fichier.

```ts
import { Executions } from "@open-qa-stack/engine";

const page = await new Executions(instance.executions).page({ limit: 25 });
```

| Opération | Ce qu'elle fait |
| --- | --- |
| `page(query)` | Une page des exécutions, la plus récente d'abord, chacune avec ce qu'a donné chacun de ses tests : au plus `limit`, après l'exécution que nomme `before`, et, selon `outcome`, seulement celles où un test a échoué, ou celles où aucun n'a échoué. `next` nomme la dernière quand une page suit. |
| `get(id)` | Une exécution, avec ce qu'a donné chacun de ses tests ; `UnknownExecutionError` quand le store n'en garde aucune sous cet identifiant. |
| `ofFile(path)` | Ce qu'ont donné les tests d'un fichier dans les 100 dernières exécutions qui les ont lancés, la plus récente d'abord, chacun avec son exécution. |

### Lire un test pas à pas

`TestReadings` lit un test pas à pas, depuis la dernière exécution qui l'a lancé ou depuis l'exécution nommée, tel que le store l'a gardé :

- `read(path, execution?)` ;
- `capture(path, step, execution?)` ;
- `trace(path, execution?)` : l'archive qu'a écrite dans le dépôt de tests la dernière tentative du test qui a gardé une trace. La lecture indique qu'elle en a une avec `traced`.

Aucun rapport n'est lu ici. `ExecutionRecorder`, `PastRuns` et `RepositorySync` lisent le rapport d'une exécution une fois, quand ils la gardent, avec `readReport` : comment s'est terminée chaque étape, et chaque test pas à pas, les captures que contient le rapport étant écrites dans des fichiers à côté.

Parmi les étapes de la lecture, l'étape d'un bloc du catalogue, tel qu'il était alors, est indiquée par son titre sous la forme `{ kind: "block", application, name }`, et l'étape qui vérifie un relais sous la forme `{ kind: "relay", from, to }`.

### Lancer des tests

`Sessions` lance aussi les tests du dépôt tels qu'ils sont, sans agent pour les concevoir.

- `launch(request)` lance les fichiers qu'il nomme, ou tous les tests, contre un environnement que déclare la configuration, et garde leur exécution avec l'origine `manual`.
- `launches()` dit le lancement en cours et le dernier terminé.

Un lancement prend le tour des sessions. Il est refusé avec `LaunchRefusedError` pendant qu'une session ou un autre lancement tourne, ou pendant que l'hôte s'arrête (lequel l'attend comme une exécution). Une session ouverte entre-temps attend la fin du lancement.

Le lancement est préparé avant de tourner : une configuration absente ou invalide, ou un environnement qu'elle ne déclare pas, le refuse aussitôt. Une fois prêt, `LaunchRun` n'échoue jamais : ce que le runner n'a pas pu faire, et un store qui refuse l'exécution, le terminent sans exécution, en disant pourquoi. Le lancement en cours et le dernier sont gardés dans la mémoire du processus.

### L'analyste des échecs

Une fois l'exécution d'un lancement gardée, l'analyste des échecs de `@open-qa-stack/agents` (`analyseFailures`) lit les tests qui y ont échoué, dans une seule session, sous les limites d'une tâche. Chaque test en échec lui est donné avec :

- où et pourquoi il a échoué ;
- ce qu'il a donné dans les 10 exécutions précédentes (`HISTORY_LENGTH`) ;
- le texte de son fichier ;
- la capture d'écran de son échec, pour un modèle qui lit les images.

Pour chaque test, l'analyste donne une qualification (`probable_regression`, `flaky_test`, `missing_data`, `external_dependency` ou `intended_change`), une confiance de 0 à 1 et ses sources, gardées avec l'exécution. Un test laissé sans lecture est gardé avec la raison.

Les lectures ne changent aucun verdict, et une analyse qui échoue laisse le lancement tel qu'il s'est terminé. Les tests lus comme `intended_change`, qu'aucune personne n'a qualifiés autrement depuis, sont ensuite mis à jour par une session qui leur est propre, ouverte derrière le lancement.

### Les runs d'avant l'instance

`PastRuns` fait entrer dans le store les runs que le dépôt de tests a exécutés avant que l'instance ne garde ses exécutions. `take()` garde chaque dossier `<stateDir>/runs/run-<date>/` dont le store n'a pas le rapport, le plus ancien d'abord, daté du début de son run, sans session ni version, et dit combien. L'API l'appelle à son démarrage.

[L'API](../api/executions.md) l'expose en HTTP.

## Les navigateurs de l'instance

`SharedBrowsers` porte les navigateurs qu'une personne pilote depuis la console. Il travaille sur la configuration en vigueur, qui déclare l'interface utilisateur de chaque application ; sur le store des enregistrements ; et sur l'environnement qui contient les identifiants des comptes de test. Un seul Chromium du processus contient toutes les pages, chacune dans son propre contexte ; il démarre avec la première page.

| Opération | Ce qu'elle fait |
| --- | --- |
| `open(application, environment)` | Ouvre un navigateur sur l'interface utilisateur de l'application dans l'environnement. |
| `list()` | Les navigateurs ouverts, le premier ouvert d'abord. |
| `follow(id, listener)` | Transmet au suiveur chaque événement du navigateur (ce que rrweb enregistre de sa page, où il est allé, les étapes de son enregistrement, sa fermeture), en partant de sa page de nouveau en entier. |
| `act(id, gesture)` | Fait un geste sur la page avec Playwright, et ajoute son étape à l'enregistrement en cours. |
| `designate(id, generation, node)` | Dit comment un test trouve l'élément d'un nœud, comme la console désigne ce qui est interdit aux agents, sans agir dessus. |
| `context(id, element?)` | Dit ce qu'on montre aux agents d'un navigateur depuis lequel une session est demandée : son application et son environnement, où en est sa page, l'élément désigné s'il y en a un (tel qu'un test le trouve), et ce que montre la page, sous la forme de l'arbre d'accessibilité que lisent les agents. |
| `capture(id)` | Une capture d'écran de ce que montre la page d'un navigateur, une image PNG, avec les champs de mot de passe masqués : les agents d'une session demandée depuis ce navigateur la voient quand ils le relisent. |
| `startRecording(id)`, `stopRecording(id)` | Démarre un enregistrement, dont la première étape ouvre la page là où elle est ; l'arrête et le garde, avec la trace Playwright de la page pendant qu'il tournait. |
| `close(id)`, `closeAll()` | Ferme un navigateur, ou tous à l'arrêt du processus, en gardant l'enregistrement en cours. |
| `recordings()`, `recording(id)`, `trace(id)` | Les enregistrements gardés, un avec ses étapes, et sa trace. |
| `markStep(id, number, mark?)` | Marque la valeur d'une étape d'un enregistrement gardé (un secret que donne une variable, ou une donnée que les tests font varier), ou retire sa marque. |
| `replay(id, recording)` | Rejoue un enregistrement sur un navigateur de son application, étape par étape, par les localisateurs des éléments, un secret étant lu dans sa variable. Dit les étapes faites, jusqu'à la première qui ne peut pas l'être, avec la raison. |
| `cutStep(id, number)` | Retire une étape d'un enregistrement gardé : celles qui suivent remontent d'un numéro. Son unique étape est refusée. |

Les règles (ce qu'est un geste, le code d'une étape, les étapes fusionnées, les marques de leurs valeurs) sont des fonctions du domaine : `gestureOf`, `stepOf`, `withStep` et `markedSteps`. Un refus est une `BrowsingRefusedError`, un navigateur non ouvert une `UnknownBrowserError`, un enregistrement non gardé une `UnknownRecordingError`. La page elle-même, enregistrée par rrweb et pilotée par Playwright, est `SharedPage` de `@open-qa-stack/tools`.

[L'API](../api/browsers.md) l'expose en HTTP.

## Les opérations sur les campagnes

`Campaigns` planifie les campagnes de l'instance et les suit. Il travaille sur le store des campagnes, celui des exécutions, les tests du dépôt, et ce qui lance les tests : les opérations sur les sessions, dont un lancement prend le tour.

| Opération | Ce qu'elle fait |
| --- | --- |
| `plan(plan)` | Garde une campagne `planned`, sous un nouvel identifiant, sans test. |
| `choose(id, tests)` | Choisit les tests d'une campagne planifiée, à la place des précédents, chacun un test que liste le dépôt ; refusé dès qu'elle n'est plus planifiée. |
| `list()` | Toutes les campagnes, la plus récemment planifiée d'abord. |
| `progress(id)` | La campagne, avec ce qu'a donné chacun de ses tests. Pour une campagne planifiée, les tests choisis, aucun lancé. Pour les autres, le verdict de chaque test figé dans la dernière exécution de la campagne qui a lancé son fichier, ou `not_run`. |
| `ready(id)` | Fige les tests choisis et la rend `ready` ; refusé quand elle n'est pas planifiée, ou qu'aucun test n'est choisi. |
| `launch(id)` | Lance les fichiers de ses tests contre son environnement, pour la campagne ; son premier lancement la rend `in_progress`. Refusé quand elle est planifiée ou close. |
| `close(id)` | Rend une campagne en cours `closed`, définitivement. |

Les règles (les changements qu'autorise un état, l'ordre des tests choisis, ce qu'a donné chaque test) sont des fonctions du domaine : `campaignTransition`, `chosenTests` et `campaignResults`. Un refus est une `CampaignRefusedError`, une campagne que le store ne garde pas une `UnknownCampaignError`.

[L'API](../api/campaigns.md) l'expose en HTTP.

## Tests

Les tests des opérations font tourner le moteur dans un dépôt de tests créé pour chacun, avec :

- un store gardé en mémoire ;
- un serveur de modèle qui répond selon un script, si bien qu'aucun test n'appelle un modèle ;
- des doublures de npm et de Playwright.

Les tests à plusieurs processus placent deux hôtes sur un même store, dont le test tient l'horloge, pour qu'un silence dure exactement le temps que dit le test. Le `SessionWriter` d'une session reçoit l'attente qui précède une écriture refaite (`RetryWait`), les minuteurs du processus par défaut : son test tient aussi cette attente, et vérifie les délais demandés, quelle que soit la charge de la machine.

`pnpm exec vitest run --project engine` les lance seuls.
