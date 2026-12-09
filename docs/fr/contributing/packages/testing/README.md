# @open-qa-stack/testing

[English](../../../../en/contributing/packages/testing/README.md) · **Français**

Les utilitaires que partagent les tests des autres paquets. Un paquet privé : il n'est jamais publié, et seuls des tests l'importent. Il tient chaque test à l'écart du réseau, et donne à un test ce qu'il devrait sinon reconstruire : un modèle à qui parler, un site à visiter, un dépôt sur lequel tourner.

```ts
import { closedPort, scriptedServer, testSite } from "@open-qa-stack/testing";
```

## Ce qu'il propose

| Point d'entrée | Ce qu'il donne à un test |
|---|---|
| `@open-qa-stack/testing` | Un serveur de modèle scripté, un site de test local, un port fermé, les lignes qu'une exécution écrit dans son journal et ses traces, et les mémoires des agents gardées en mémoire (`KeptMemories`). |
| `@open-qa-stack/testing/loopback-only` | Un garde-fou qui maintient chaque test sur l'interface de boucle locale (loopback). |
| `@open-qa-stack/testing/test-repository` | Ce que partagent les tests d'une exécution, quel que soit l'hôte du moteur : un dépôt de test, les réponses d'un modèle scripté pour toute la chaîne, et les doublures de npm et de Playwright. |
| `@open-qa-stack/testing/fixture-repository` | Le même dépôt, les mêmes réponses et doublures, pour les tests que lance un autre lanceur de tests. Ces tests disent où le dépôt est créé et ce qu'il cible. |

Un test n'importe rien du dossier de test d'un autre paquet : ce que les tests partagent vit ici. Voir [les frontières entre paquets](../../README.md#les-frontières-entre-paquets).
