# @open-qa-stack/check

[English](../../../../en/contributing/packages/check/README.md) · **Français**

Les commandes qui disent si un commit peut être livré et publié. Vous les lancez à la racine de l'espace de travail, avant de pousser.

```sh
pnpm check   # ce commit peut-il être livré ?
pnpm scan    # contient-il quelque chose qui ne doit pas être publié ?
```

| Commande | Ce qu'elle fait | Détails |
|---|---|---|
| `pnpm check` | Vérifie les types, le lint et le format, construit, contrôle les directives de couverture et les secrets, puis lance les tests et leur couverture. | [Vérifier un changement](../../README.md#vérifier-un-changement) |
| `pnpm scan` | Cherche des secrets dans les fichiers de l'index, et dans des commits quand vous les nommez. | [Analyser avant de publier](../../README.md#analyser-avant-de-publier) |
