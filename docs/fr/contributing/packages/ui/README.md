# @open-qa-stack/ui

[English](../../../../en/contributing/packages/ui/README.md) · **Français**

C'est le design system de la console : ses tokens, ses composants et leur catalogue dans [Storybook](https://storybook.js.org). Si vous changez l'apparence de la console, c'est ici que vous commencez, et tous les écrans suivent.

Pour parcourir le catalogue, lancez depuis la racine de l'espace de travail :

```sh
pnpm --filter @open-qa-stack/ui storybook
```

Il est servi sur `http://localhost:6006`.

## Commandes

| Commande                                    | Ce qu'elle fait                                                                                                                  |
| ------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `pnpm --filter @open-qa-stack/ui storybook` | Sert le catalogue sur `http://localhost:6006`.                                                                                   |
| `pnpm --filter @open-qa-stack/ui build`     | Construit le catalogue dans `packages/ui/dist/`.                                                                                 |
| `pnpm exec vitest run --project ui`         | Rend chaque story, vérifie les composants et les niveaux de tokens, et passe axe sur chaque story dans Chromium.                 |

## Les niveaux de tokens

Un token est une propriété CSS personnalisée qui nomme une valeur du design. Les tokens se rangent en trois niveaux, chacun lu seulement par celui du dessus :

| Niveau      | Fichier                                                               | Ce qu'il contient                                                                                                                                                                          | Qui le lit                        |
| ----------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------- |
| Primitives  | `src/foundations/tokens/primitives.css`                               | Les valeurs brutes, nommées d'après ce qu'elles sont : `--stone-50`, `--blue-600`, `--size-4`. Toute couleur du système est écrite ici et nulle part ailleurs.                             | Le niveau sémantique seul.        |
| Sémantique  | `src/foundations/tokens/semantic.css`                                 | Ce que fait une valeur : `--surface`, `--primary`, `--ok`, `--space-4`, `--radius-card`, `--role-planner`, `--category-3`. Un thème, une densité ou une marque est une nouvelle correspondance ici. | Les composants et les écrans.     |
| Composants  | `src/foundations/*.css`, `src/components/*.css`, `src/patterns/*.css` | La feuille de chaque composant, ses classes préfixées `oq-`.                                                                                                                               | —                                 |

Les tests tiennent ces règles :

- aucune couleur hors des primitives ;
- aucune propriété personnalisée déclarée hors des tokens ;
- aucune longueur dans un composant qui ne soit pas un token ;
- aucune primitive lue par un composant ;
- toute classe d'un composant préfixée.

## Les composants

Un composant reçoit ses textes en props, dans la langue de l'écran : le design system ne contient aucun texte à lui.

| Composant                                                                                         | À quoi il sert                                                                                                                                                                                                         |
| ------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Button`, `IconButton`                                                                            | Une action, ou un lien dessiné comme tel ; un seul principal par écran.                                                                                                                                                |
| `Status`, `OutcomeBadge`, `OutcomeIcon`, `Tag`, `CategoryLabel`, `Count`, `Kbd`                   | Un état, le résultat d'un test en badge ou en icône seule, une étiquette qui classe, un nom précédé de la couleur de sa catégorie, un compte qui appelle à agir, une touche.                                            |
| `Card`, `Overline`                                                                                | Une surface blanche sur la feuille ; un intitulé en capitales au-dessus d'un groupe.                                                                                                                                   |
| `PageHeader`, `MetaLine`                                                                          | L'en-tête d'une page : fil d'Ariane, titre, faits, actions.                                                                                                                                                            |
| `Field`, `TextInput`, `TextArea`, `Select`, `Checkbox`, `RadioCard`, `ChoiceCard`, `SearchField` | Les contrôles d'un formulaire, avec libellé et description ; une carte qui est elle-même une case à cocher ; la recherche d'une liste.                                                                                  |
| `Filters`, `FilterSelect`, `Toggles`, `Tabs`, `Segmented`, `Steps`                                | Les vues d'une liste ou d'une page, chacune une adresse ; un filtre parmi plus de valeurs qu'une ligne n'en tient ; des interrupteurs de ce qu'une vue montre ; un choix parmi quelques-uns ; les étapes d'une procédure. |
| `Stat`, `Score`, `OutcomeBar`, `Progress`                                                         | Un chiffre d'un résumé, un chiffre qui résume un ensemble avec ce qu'il compte, les résultats d'un ensemble de tests, l'avancement d'un travail.                                                                        |
| `Mark`, `Monogram`, `Swatch`, `IconTile`                                                          | La marque des agents, avec une carte par tâche en cours ; l'image d'un agent, d'une application ou d'une personne ; un carré à la couleur d'une catégorie ; une icône sur une tuile avant le titre d'un élément.        |
| `EmptyState`, `Notice`                                                                            | Ce qu'une page montre quand elle n'a rien ; une ligne à lire d'abord.                                                                                                                                                  |
| `ListRow`, `Facts`, `Table`                                                                       | Une ligne de liste ; des termes et leurs valeurs ; un tableau sur une carte.                                                                                                                                           |
| `Tree`, `TreeHeading`, `TreeItem`                                                                 | Un arbre de liens sur le côté d'un écran, comme les dossiers des tests.                                                                                                                                                |
| `Disclosure`                                                                                      | Une carte repliée sur son titre, pour ce dont seuls certains lecteurs ont besoin.                                                                                                                                      |
| `SidePanel`, `Dialog`, `SelectionBar`                                                             | Un panneau par-dessus la droite de la page ; une question à laquelle répondre ; la barre d'une sélection.                                                                                                              |
| `EmbeddedView`, `BrowserWindow`                                                                   | La vue d'un autre outil insérée dans la page, ouverte en entier dans un nouvel onglet ; la fenêtre d'un navigateur insérée dans la page, avec ses déplacements et son adresse.                                          |
| `Icon`                                                                                            | Les icônes au trait.                                                                                                                                                                                                   |
