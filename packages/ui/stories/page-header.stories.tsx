import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, MetaLine, OutcomeBadge, PageHeader, Tag } from "../src/index.ts";

const meta = {
  title: "Components/Page header",
  component: PageHeader,
  parameters: { layout: "fullscreen" },
  args: { title: "Exécutions", meta: "Les exécutions des tests, la plus récente d’abord." },
} satisfies Meta<typeof PageHeader>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A screen of the menu: no breadcrumb, a sentence, one primary action. */
export const Screen: Story = {
  args: {
    actions: (
      <Button variant="primary" icon="play">
        Lancer une exécution
      </Button>
    ),
  },
};

/** A page under another: its breadcrumb, its facts, its actions, the primary one last. */
export const Detail: Story = {
  args: {
    title: "Policy Management shows a quote request with its status history",
    crumbs: [{ label: "Tests", href: "#/tests" }, { label: "Policy Management", href: "#/tests?app=pm" }, { label: "insurance-quote-requests" }],
    crumbsLabel: "Fil d’Ariane",
    meta: (
      <MetaLine
        items={[
          <OutcomeBadge key="o" outcome="failed">
            Échec
          </OutcomeBadge>,
          "T-023",
          <Tag key="t">Parcours métier</Tag>,
        ]}
      />
    ),
    actions: (
      <>
        <Button>Signaler l’anomalie</Button>
        <Button variant="primary" icon="play">
          Relancer ce test
        </Button>
      </>
    ),
  },
};

export const TitleAlone: Story = { args: { meta: undefined } };
