import type { Meta, StoryObj } from "@storybook/react-vite";
import { Card, Count, Facts, ListRow, Monogram, OutcomeBadge, OutcomeIcon, Tag } from "../src/index.ts";

const meta = {
  title: "Components/List row",
  component: ListRow,
  decorators: [(Story) => <Card padding="none">{Story()}</Card>],
  args: { title: "Customer Management", description: "8 tests" },
} satisfies Meta<typeof ListRow>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Leading: Story = {
  args: {
    leading: <Monogram kind="application" category={2} name="Customer Management" decorative />,
    trailing: <Count value={1} tone="ko" label="1 échec" />,
    href: "#/tests?app=cm",
  },
};
export const Static: Story = { args: { trailing: <Tag>lecture seule</Tag> } };
export const TitleOnly: Story = { args: { description: undefined } };

/** A row of a list of its own, as the sessions of the entry are listed: no inset, no chevron, its state at the end. */
export const Flush: Story = {
  decorators: [(Story) => <div style={{ padding: "var(--space-4)" }}>{Story()}</div>],
  args: {
    leading: <Monogram kind="agent" role="writer" name="Rédacteur" initials="R" decorative />,
    title: "Tous les niveaux, de smoke à end-to-end, avec les passes d’API et visuelle",
    description: "5 déc. 2026, 23:52 · 64 min · 34 tests conçus",
    trailing: <OutcomeBadge outcome="failed">3 échoués</OutcomeBadge>,
    href: "#/agent/sessions/1",
    chevron: false,
    flush: true,
  },
};

/** Rows of a list on a sheet, as the tests of a folder: set in, rounded, the one shown beside the list tinted. */
export const Inset: Story = {
  decorators: [(Story) => <div style={{ padding: "var(--space-4) 0", background: "var(--surface)" }}>{Story()}</div>],
  render: () => (
    <>
      <ListRow
        inset
        current
        chevron={false}
        leading={<OutcomeIcon outcome="failed" label="Échoué" />}
        title="Policy Management shows a quote request with its status history"
        description="La demande de devis la plus récente porte le n° 16 · Parcours métier · API"
        href="#/tests?test=1"
      />
      <ListRow
        inset
        chevron={false}
        leading={<OutcomeIcon outcome="passed" label="Réussi" />}
        title="Policy Management answers 404 for a quote request it does not hold"
        description="Réussi le 6 déc. à 00:56 · Parcours métier · API"
        href="#/tests?test=2"
      />
    </>
  ),
};

/** Facts, a term and its value each. */
export const FactList: StoryObj<typeof Facts> = {
  render: () => (
    <div style={{ padding: "var(--space-4)" }}>
      <Facts
        items={[
          { term: "Application", value: "Policy Management" },
          { term: "Niveau", value: "Parcours métier" },
          { term: "Exigence", value: "UC-09" },
        ]}
      />
    </div>
  ),
};

/** Facts across, each value under its term, as what was said of a campaign. */
export const FactsAcross: StoryObj<typeof Facts> = {
  render: () => (
    <div style={{ padding: "var(--space-4)" }}>
      <Facts
        direction="across"
        items={[
          { term: "Environnement", value: "local" },
          { term: "Version visée", value: "4.3.0" },
          { term: "Fenêtre", value: "du 15 au 19 déc." },
        ]}
      />
    </div>
  ),
};

/** A row of a queue set in, whose title runs on several lines, the number of remarks at its end. */
export const Wrapped: Story = {
  args: {
    inset: true,
    wrap: true,
    title: "A customer is searched by name in Customer Management and their profile opens with contact details",
    description: "Parcours métier · Web",
    trailing: <Count value={1} tone="primary" label="1 remarque" />,
    chevron: false,
    href: "#/review?id=t1",
  },
};
