# @open-qa-stack/cli

[English](../../../../en/contributing/packages/cli/README.md) · **Français**

La commande `oqas` : Open QA Stack dans un terminal. Elle ouvre et fait tourner des sessions, les suit, et sert la console, le tout sur la base de données de l'instance. Son usage est décrit dans [la commande `oqas`](../../../use/command.md) ; cette page dit comment elle est construite.

```sh
oqas        # une conversation qui fait tout sur un seul écran
oqas --ui   # la console, dans un navigateur
```

## Ce qu'elle est

La commande ne contient aucune règle d'une session. C'est une présentation des [opérations sur les sessions](../../engine.md#les-opérations-sur-les-sessions) de `@open-qa-stack/engine`, sur la base de données de l'instance, que [`@open-qa-stack/store`](../../database.md) assemble pour elle comme pour l'API.

| Comment vous la lancez | Ce qu'elle fait |
|---|---|
| Avec une commande | Ouvre une session et la fait tourner dans son propre processus, ou lit, suit, parle aux sessions qu'un autre processus fait tourner et les interrompt. |
| Sans commande, dans un terminal | Ouvre une conversation qui fait tout cela sur un seul écran, dessinée avec [Ink](https://github.com/vadimdemedes/ink). |
| Avec `--ui` | Sert la console dans un navigateur, en démarrant dans son propre processus l'application d'[`@open-qa-stack/api`](../../../api/running.md#démarrer-lapi-depuis-un-programme) sur la même base. |
