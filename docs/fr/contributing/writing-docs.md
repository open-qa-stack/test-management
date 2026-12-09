# Écrire la documentation

[English](../../en/contributing/writing-docs.md) · **Français**

Une bonne doc, c'est un collègue qui vous explique quelque chose autour d'un café : clair, détendu, et exact. Cette page dit comment on l'écrit.

## Où va une page

Chaque page existe deux fois, au même chemin, dans `docs/en/` et `docs/fr/`. Un test échoue quand une langue n'a pas une page.

| Dossier | Ce qu'on y met |
|---|---|
| `docs/<langue>/` | Découvrir le produit : pourquoi, comment ça marche, démarrer. |
| `use/` | L'utiliser : la commande, la configuration, la charte de test. |
| `agents/` | Ce que font les agents, ce qu'ils lisent, les outils qu'ils appellent. |
| `api/` | L'API d'une instance, une page par domaine. |
| `contributing/` | Travailler sur le code : conventions, moteur, base de données, console, chaque paquet. |
| `docs/assets/` | Schémas et captures ; `docs/assets/fr/` contient la version française d'un schéma qui porte du texte. |

Un paquet garde un `README.md` de trois lignes qui dit ce qu'il est et renvoie à sa page dans les deux langues.

## Comment se lit une page

- **Commencer par l'essentiel.** Les premières lignes disent ce qu'est la chose et pourquoi elle vous intéresse, en deux ou trois phrases.
- **Montrer, puis expliquer.** Un exemple, une commande ou un schéma vient avant le détail.
- **Phrases courtes, mots simples.** Dire « vous ». Préférer la voix active. Expliquer un terme la première fois qu'il apparaît.
- **Une idée par paragraphe.** Des titres qu'on peut survoler, des listes pour les étapes ou les options, des tableaux pour tout ce qui a des colonnes.
- **Exact, toujours.** Chaque nom, valeur par défaut, limite et code est celui du code. Détendu ne veut pas dire vague.
- **Pas de remplissage.** Ni promesse, ni emoji, ni « simplement » ou « il suffit de », ni résumé qui répète la page.

## Les deux langues

- Les deux versions disent la même chose, avec les mêmes sections dans le même ordre. Écrivez le changement dans les deux, dans la même pull request.
- Ce que le code nomme reste tel quel dans les deux : commandes, clés, codes, routes, identifiants.
- Le français vouvoie, et garde les termes anglais du métier quand un mot français troublerait : *page object*, *fixture*, *endpoint*, *pull request*.
- Chaque page commence par une ligne qui renvoie à l'autre langue.
- Un lien mène à la page de la même langue ; un schéma qui porte du texte prend la version de cette langue.

## Ce que lisent certains tests

Quelques pages contiennent des parties que des tests vérifient. Gardez-en la forme :

- `use/configuration.md` : les exemples JSON sont validés.
- `use/test-charter.md` : les parties entre les marqueurs `rules` et `controls` (`<!-- rules:start -->`…) sont générées par `pnpm --filter @open-qa-stack/harness charter:doc`, identiques dans les deux langues, et l'exemple JSON est validé.
- `api/running.md` : le tableau qui commence par `| Variable |` est comparé aux variables que lit l'API.
