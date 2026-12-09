# Runtime des agents

[English](../../en/contributing/agent-runtime.md) · **Français**

Le runtime des agents, c'est la façon dont le harnais parle à un modèle. Le harnais ne connaît que l'interface `AgentRuntime` de `@open-qa-stack/domain` : il ne dépend jamais de la manière dont le modèle est joint. Un serveur local, un fournisseur hébergé ou GitHub Copilot, c'est pareil pour lui.

Un runtime ouvre des sessions ; une session reçoit des messages et produit des événements :

```ts
const runtime: AgentRuntime = new CopilotAgentRuntime({ endpoint: gateway, model: "qwen/qwen3-coder-30b", homeDirectory });
const session = await runtime.openSession({ instructions, tools });
for await (const event of session.send("Map the application.")) {
  // reasoning, text, tool-call, tool-result, tool-error, puis end ou error
}
await session.close();
await runtime.close();
```

## Événements

| Événement | Sens |
|---|---|
| `reasoning` | Ce que le modèle a pensé avant de répondre ou d'appeler un outil, quand le modèle le donne. |
| `text` | Du texte produit par le modèle. |
| `tool-call` | Le modèle a appelé un outil, avec ces arguments. |
| `tool-result` | L'outil a tourné et a renvoyé ce résultat. Un résultat avec une image est rapporté tel que le modèle le lit : l'image par son type et sa taille seulement, ou la raison pour laquelle elle n'a pas été montrée. |
| `tool-error` | L'appel n'a produit aucun résultat. Le modèle en est informé et peut réessayer. Voir [erreurs d'outil](#erreurs-doutil). |
| `end` | L'agent a répondu au message. Une session avec limites donne les compteurs utilisés : voir [compteurs](#compteurs). |
| `stopped` | Le harnais a arrêté la tâche sur une limite. La raison nomme la limite (`iterations`, `duration` ou `actions`) et donne ses compteurs : voir [compteurs](#compteurs). |
| `error` | Le tour ne peut pas continuer. Voir [erreurs](#erreurs). La session peut recevoir un autre message après une erreur du modèle. Une session avec limites donne aussi ses compteurs ici, comme `stopped`. |

### Erreurs d'outil

| Nature | Quand |
|---|---|
| `unknown-tool` | La session n'offre pas cet outil. |
| `invalid-arguments` | Les arguments ne correspondaient pas au schéma de l'outil, qui n'a donc pas tourné. |
| `limit-reached` | Une limite de la tâche a refusé l'appel : `The task reached its <limit> limit; the call did not run.` |
| `failed` | L'outil a levé une exception. |

### Erreurs

| Erreur | Quand |
|---|---|
| `ModelUnreachableError` | Le serveur du modèle n'a pas répondu. L'erreur nomme l'adresse essayée. |
| `ReplayMissError` | Une session rejouée a envoyé une requête absente de son enregistrement. |
| `ModelKeyRefusedError` | Le serveur a refusé la clé, avec le statut `401` ou `403`. |
| `ModelResponseError` | Le serveur a répondu par une erreur, ou par quelque chose qui n'est pas du JSON. |
| `SessionClosedError` | La session a été fermée pendant le tour. |

### Compteurs

`end` donne :

- les itérations, les actions et le temps écoulé ;
- les tokens envoyés et reçus (`inputTokens`, `outputTokens`), une fois que le modèle en a rapporté ;
- parmi les tokens envoyés, ceux que son serveur a lus dans son cache (`cachedTokens`, d'après `usage.prompt_tokens_details.cached_tokens`, ou `cacheReadTokens` du SDK) et ceux qu'il y a écrits (`cacheWriteTokens`, que le SDK rapporte pour un fournisseur appelé dans sa propre API), une fois qu'il en a rapporté ;
- les tokens des images (`imageTokens`), une fois qu'une image a été envoyée.

`stopped` donne les itérations, les actions, le temps écoulé et, une fois que le modèle en a rapporté, `inputTokens` et `outputTokens`, ainsi que `imageTokens` une fois qu'une image a été envoyée.

## Limites

Une session peut porter des limites, `limits` : appels au modèle (itérations), durée et actions dans le navigateur.

- **Appels au modèle** : son canal de la passerelle compte chaque appel au modèle et n'en sert plus aucun une fois la tâche arrêtée.
- **Actions dans le navigateur** : le hook pré-outil de Copilot compte chaque appel d'un outil déclaré avec `browserAction: true`, et refuse les appels une fois la tâche arrêtée.
- **Durée** : vérifiée avant chaque appel au modèle et chaque appel d'outil.

Un appel qui atteint pile une limite s'exécute ; le suivant, non. Un tour arrêté se termine par `stopped`, et son verdict est `indeterminate`, quoi qu'en dise le modèle.

Le canal additionne aussi les tokens :

- les tokens que chaque réponse du modèle rapporte dans son `usage` (`prompt_tokens` et `completion_tokens`) ; un modèle qui n'en rapporte aucun laisse les compteurs sans tokens ;
- les images, qu'il compte lui-même, puisque les modèles les omettent de `usage` : chaque image coûte `imageTokens`, sa largeur fois sa hauteur divisée par 1024, arrondie au-dessus, dans chaque appel qui la porte.

## Outils

Un outil a un nom, `name`, une description pour le modèle, `description`, un JSON Schema de ses paramètres, `parameters`, et une fonction `execute`.

### Arguments

Les arguments sont vérifiés par rapport au schéma avant que `execute` ne tourne ; des arguments non conformes ne l'atteignent jamais. Le modèle apprend ce qui ne va pas dans des phrases sur lesquelles il peut agir, comme `arguments/items holds more than 40 items: give 40 at most` ou `arguments/domains/0 needs the property label` :

- six problèmes au plus ;
- pour un champ qui accepte plusieurs formes, par rapport à la forme dont sa valeur est la plus proche.

### Images

Un outil donne des images au modèle en renvoyant un `ImageToolResult` : ce que le modèle lit, et une image PNG, ou deux (`MAX_RESULT_IMAGES`) pour comparer un écran avant et après une action. Les images d'un même résultat sont montrées ensemble ou pas du tout, et son résultat les signale sous `image`, ou `images` pour deux.

Un runtime créé avec `vision: true` déclare que le modèle lit les images. Il montre alors au modèle les images d'une session, dans ces limites :

| Limite | Constante | Pourquoi |
|---|---|---|
| Trois images par session au plus | `MAX_SESSION_IMAGES` | Une image reste dans la conversation et repart à chaque appel suivant. |
| 2000 pixels de côté au plus | `MAX_IMAGE_SIDE` | Le SDK réduirait une image plus grande avant de l'envoyer. |
| 3 Mio au plus | `MAX_IMAGE_BYTES` | Idem. |

Pour toute autre image, ou sans `vision`, le modèle lit le résultat seul, avec la raison sous `imageNotShown`.

Le SDK Copilot envoie le résultat dans le message de l'outil, puis l'image dans un message utilisateur à part, en data URL. Sans la déclaration, il omettrait l'image.

### Ordre des appels

Les appels d'une session tournent l'un après l'autre, dans l'ordre où le modèle les a écrits, même quand un modèle en écrit plusieurs dans un seul tour. Chacun démarre une fois le précédent réglé, quel qu'en soit le résultat. Un clic ne tombe donc jamais avant le texte tapé pour lui, et chaque appel rapporte l'application telle que le modèle l'a laissée. Deux sessions ne s'attendent jamais l'une l'autre.

### Terminer un tour depuis un outil

Un outil termine le tour en renvoyant un `FinalToolResult` : l'agent a remis ce pour quoi la session existait, et un appel de plus au modèle ne servirait qu'à le lui faire dire.

- Le runtime rapporte la valeur comme résultat de l'appel, puis interrompt le tour dans le SDK avant que le résultat ne reparte au modèle.
- Le tour se termine par `end` et ses compteurs, comme un tour que l'agent aurait terminé lui-même.
- La session reste ouverte. Lors d'un tour suivant, le modèle lit que l'appel a été interrompu, comme pour les autres appels faits à côté.
- Les appels du même tour qui attendent encore derrière lui ne tournent pas.

## L'implémentation Copilot

`CopilotAgentRuntime` pilote le SDK GitHub Copilot, de l'une de deux façons :

| Donné | Comment il joint le modèle |
|---|---|
| Un `endpoint` | Il joint une clé de fournisseur sur un serveur compatible OpenAI (chat completions) à travers la passerelle. Aucun compte GitHub n'est utilisé. |
| Pas d'`endpoint` | Il joint un modèle de GitHub Copilot avec le compte connecté à la GitHub CLI ou à la Copilot CLI sur la machine, et ne lit aucun token. Comme aucune passerelle ne voit ses requêtes, chaque session compte ses appels au modèle et leurs tokens d'après les événements du SDK (`assistant.turn_start`, `assistant.usage`), et s'arrête une fois qu'une limite a arrêté sa tâche. Un échec est rapporté tel que le SDK le formule. |

Dans les deux cas :

- Les sessions n'offrent que leurs propres outils : les outils intégrés du runtime Copilot sont désactivés.
- Le processus du runtime ne reçoit que les variables d'environnement dont il a besoin pour démarrer (`PATH`, `HOME`, la locale et les dossiers temporaires), jamais une clé.
- Les appels d'outils sont rapportés dans l'ordre où le modèle les a listés, et tournent l'un après l'autre, comme le dit [Outils](#outils).
- Le SDK livre le runtime Copilot de chaque plateforme comme dépendance optionnelle de `@github/copilot-sdk` ; installer le paquet l'installe.

## La passerelle du modèle

Le runtime n'appelle jamais directement le serveur du modèle. Il appelle une `ModelGateway`, un serveur HTTP local, qui fonctionne dans l'un de trois modes :

| Mode | Ce qu'elle fait |
|---|---|
| `live` | Transmet chaque requête au serveur du modèle. |
| `record` | Transmet chaque requête et garde chaque échange réussi comme [enregistrement](recording-format.md). |
| `replay` | Répond à partir d'un enregistrement et ne contacte jamais de modèle. |

Ce qu'elle prend en charge pour le runtime :

- **Des erreurs typées.** Comme c'est la passerelle qui fait l'appel, elle sait pourquoi il échoue, et le runtime en fait une erreur typée. Quand le serveur du modèle répond par un statut d'erreur, l'erreur donne la raison qu'énonce sa réponse, sur une ligne et coupée à 300 caractères, comme `The model answered with status 400: Unsupported parameter.`
- **Un échec rapide.** Un échec reçoit le statut 400, que le runtime Copilot rapporte aussitôt ; sinon, il réessaierait un serveur injoignable pendant une vingtaine de secondes.
- **La clé.** Une clé d'API n'est donnée qu'à la passerelle. Elle est envoyée au serveur du modèle comme bearer token et n'atteint jamais le runtime Copilot, un enregistrement, un journal ni une erreur.
- **Un canal par session.** Chaque session parle à son propre canal de la passerelle (`createChannel`), qui garde ses propres limites et son propre dernier échec : les sessions ne voient jamais ceux des autres.
- **L'attente.** La passerelle attend jusqu'à deux minutes que le modèle réponde à un appel, ou le délai que donne son amont (`timeoutMs`). Un appel resté sans réponse est renvoyé une fois, car un modèle hébergé en laisse parfois un en suspens. Quand le second n'en reçoit pas non plus, l'erreur le dit : `The model gave no answer within 120 seconds, 2 times in a row.`

## Vérifier un modèle

`TOOL_CALLING_CHECK` est une session avec deux outils, l'un sans arguments et l'autre avec des arguments structurés, et un message qui demande les deux et leurs résultats dans la réponse. Un modèle gère les appels d'outils pour cette vérification quand il :

- appelle les deux outils, avec des arguments conformes à leurs schémas ;
- n'appelle aucun autre outil ;
- cite les deux résultats.

Pour la lancer contre un serveur de modèle et écrire l'enregistrement :

```sh
pnpm record:tool-calling --model <id> --server "<name and version>" --out <file>
```

## Vérifier une connexion au modèle

`checkGitHubAccount(env)` dit qui est connecté à GitHub sur la machine, et les modèles proposés par Copilot à ce compte, hors ceux qu'il désactive. Le client du SDK démarre dans un dossier à lui, supprimé ensuite.

| Réponse | Quand |
|---|---|
| `connected` | Avec le compte et ses modèles. |
| `no-models` | Copilot ne propose aucun modèle au compte. |
| `signed-out` | Aucun compte n'est connecté. |

`checkProviderModels(baseUrl, apiKey)` liste les modèles d'un serveur compatible OpenAI, `GET <baseUrl>/models`, avec la clé quand il y en a une.

| Réponse | Quand |
|---|---|
| `connected` | Avec les modèles qu'il nomme, triés, ou sans liste quand il n'en donne pas. |
| `key-refused` | Sur `401` ou `403`. |
| `unreachable` | Rien ne répond dans les 10 secondes. |
