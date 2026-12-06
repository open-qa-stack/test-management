import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, Card, ListRow, OutcomeBadge, Overline } from "../src/index.ts";

const meta = {
  title: "Components/Card",
  component: Card,
  args: { title: "Exécutions", description: "5 exécutions, la plus récente d’abord", children: "Le contenu de la carte." },
} satisfies Meta<typeof Card>;

export default meta;
type Story = StoryObj<typeof meta>;

export const WithHeader: Story = {
  args: {
    actions: (
      <Button size="sm" href="#/executions">
        Tout l’historique
      </Button>
    ),
  },
};
export const TitleOnly: Story = { args: { description: undefined } };
/** A card without a header, roomier: a summary, a form. */
export const Plain: Story = { args: { title: undefined, padding: "lg" } };
/** A card without a header that a region of its own names, such as the summary of a session. */
export const Labelled: Story = { args: { title: undefined, label: "Bilan de la session" } };
/** A list that runs to the edges of its card. */
export const List: Story = {
  args: {
    padding: "none",
    children: (
      <>
        <ListRow leading={<OutcomeBadge outcome="failed">Échec</OutcomeBadge>} title="6 déc. à 00:56" description="Session de l’agent · local" href="#/a" />
        <ListRow leading={<OutcomeBadge outcome="passed">Réussi</OutcomeBadge>} title="6 déc. à 00:53" description="Relance · local" href="#/b" />
      </>
    ),
  },
};
/** A card that asks for attention: a question of the agents, their analysis of a failure. */
/** A card that leads somewhere as a whole, as an application among the others. */
export const Link: Story = { args: { href: "#/applications/policy-management", actions: undefined } };
export const Emphasis: Story = { args: { emphasis: true, title: "L’agent rédacteur a besoin de vous", description: undefined, id: "question" } };

export const Heading: StoryObj<typeof Overline> = { render: () => <Overline>Recette</Overline> };
