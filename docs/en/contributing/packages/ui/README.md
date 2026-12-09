# @open-qa-stack/ui

**English** · [Français](../../../../fr/contributing/packages/ui/README.md)

This is the design system of the console: its tokens, its components, and their catalogue in [Storybook](https://storybook.js.org). If you change how the console looks, you change it here first, and every screen follows.

To browse the catalogue, run from the root of the workspace:

```sh
pnpm --filter @open-qa-stack/ui storybook
```

It serves on `http://localhost:6006`.

## Commands

| Command                                     | What it does                                                                                                     |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| `pnpm --filter @open-qa-stack/ui storybook` | Serves the catalogue on `http://localhost:6006`.                                                                 |
| `pnpm --filter @open-qa-stack/ui build`     | Builds the catalogue into `packages/ui/dist/`.                                                                   |
| `pnpm exec vitest run --project ui`         | Renders every story, checks the components and the tiers of the tokens, and runs axe on every story in Chromium. |

## The tiers of the tokens

A token is a CSS custom property that names a value of the design. Tokens come in three tiers, each read only by the one above it:

| Tier       | File                                                                  | What it holds                                                                                                                                                                         | Who reads it                    |
| ---------- | --------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------- |
| Primitives | `src/foundations/tokens/primitives.css`                               | The raw values, named after what they are: `--stone-50`, `--blue-600`, `--size-4`. Every colour of the system is written here and nowhere else.                                       | The semantic tier alone.        |
| Semantic   | `src/foundations/tokens/semantic.css`                                 | What a value does: `--surface`, `--primary`, `--ok`, `--space-4`, `--radius-card`, `--role-planner`, `--category-3`. A theme, a density or a brand is a new mapping here.             | The components and the screens. |
| Components | `src/foundations/*.css`, `src/components/*.css`, `src/patterns/*.css` | The sheet of each component, its classes prefixed `oq-`.                                                                                                                              | —                               |

The tests hold these rules:

- no colour outside the primitives;
- no custom property declared outside the tokens;
- no length in a component that is not a token;
- no primitive read by a component;
- every class of a component prefixed.

## The components

A component takes its words as props, in the language of the screen: the design system holds no text of its own.

| Component                                                                                         | What it is for                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `Button`, `IconButton`                                                                            | An action, or a link drawn as one; one primary per screen.                                                                                                                                                           |
| `Status`, `OutcomeBadge`, `OutcomeIcon`, `Tag`, `CategoryLabel`, `Count`, `Kbd`                   | A state, the outcome of a test as a badge or as an icon alone, a label that classifies, a name led by the colour of its category, a count that asks to act, a key.                                                   |
| `Card`, `Overline`                                                                                | A white surface on the sheet; a heading in capitals over a group.                                                                                                                                                    |
| `PageHeader`, `MetaLine`                                                                          | The head of a page: breadcrumb, title, facts, actions.                                                                                                                                                               |
| `Field`, `TextInput`, `TextArea`, `Select`, `Checkbox`, `RadioCard`, `ChoiceCard`, `SearchField` | The controls of a form, labelled and described; a card that is itself a box to tick; the search of a list.                                                                                                           |
| `Filters`, `FilterSelect`, `Toggles`, `Tabs`, `Segmented`, `Steps`                                | The views of a list or a page, each an address; a filter among more values than a row holds; switches of what a view shows; a choice among a few; the steps of a procedure.                                         |
| `Stat`, `Score`, `OutcomeBar`, `Progress`                                                         | A figure of a summary, a figure that sums up a set with what it counts, the outcomes of a set of tests, how far a work went.                                                                                         |
| `Mark`, `Monogram`, `Swatch`, `IconTile`                                                          | The mark of the agents, with a card per task at work; the picture of an agent, an application or a person; a square in the colour of a category; an icon on a tile before the title of an item.                      |
| `EmptyState`, `Notice`                                                                            | What a page shows when it has nothing; a line to read first.                                                                                                                                                         |
| `ListRow`, `Facts`, `Table`                                                                       | A row of a list; terms and their values; a table on a card.                                                                                                                                                          |
| `Tree`, `TreeHeading`, `TreeItem`                                                                 | A tree of links down the side of a screen, such as the folders of the tests.                                                                                                                                        |
| `Disclosure`                                                                                      | A card folded on its title, for what only some readers need.                                                                                                                                                         |
| `SidePanel`, `Dialog`, `SelectionBar`                                                             | A panel over the right of the page; a question to answer; the bar of a selection.                                                                                                                                    |
| `EmbeddedView`, `BrowserWindow`                                                                   | A view of another tool set in the page, opened in full in a new tab; the window of a browser set in the page, with its moves and its address.                                                                        |
| `Icon`                                                                                            | The outline icons.                                                                                                                                                                                                   |
