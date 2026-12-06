import type { Meta, StoryObj } from "@storybook/react-vite";
import { CategoryLabel, Count, Kbd, OutcomeBadge, OutcomeIcon, Status, Tag } from "../src/index.ts";

const meta = { title: "Components/Status", component: Status, args: { tone: "ok", children: "Réussi" } } satisfies Meta<typeof Status>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The states of a campaign, a defect, a session: a dot of the colour, then the words. */
export const Tones: Story = {
  render: () => (
    <span style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-2)" }}>
      <Status tone="ok">Clôturée</Status>
      <Status tone="ko">À traiter</Status>
      <Status tone="warn">S3 · mineure</Status>
      <Status tone="ai">Écrit par les agents</Status>
      <Status tone="info">En cours</Status>
      <Status tone="neutral">Planifiée</Status>
      <Status tone="outline">Sans suite</Status>
    </span>
  ),
};

/** The outcome of a test, led by an icon, so that the colour is never the only sign. */
export const Outcomes: Story = {
  render: () => (
    <span style={{ display: "flex", gap: "var(--space-2)" }}>
      <OutcomeBadge outcome="passed">Réussi</OutcomeBadge>
      <OutcomeBadge outcome="failed">Échec</OutcomeBadge>
      <OutcomeBadge outcome="not-run">Jamais exécuté</OutcomeBadge>
    </span>
  ),
};

/** The icon of an outcome alone, on a line of a list: a failure filled, so that it stands out. */
export const OutcomeIcons: Story = {
  render: () => (
    <span style={{ display: "flex", gap: "var(--space-2)" }}>
      <OutcomeIcon outcome="passed" label="Réussi" />
      <OutcomeIcon outcome="failed" label="Échec" />
      <OutcomeIcon outcome="not-run" label="Jamais exécuté" />
    </span>
  ),
};

/** A label that classifies, in words or as code. */
export const Tags: Story = {
  render: () => (
    <span style={{ display: "flex", gap: "var(--space-2)" }}>
      <Tag>Parcours métier</Tag>
      <Tag code>insurance-quote-requests</Tag>
    </span>
  ),
};

/** Only a count that asks a person to act is shown in a menu: tests that fail, tests to review. */
export const Counts: Story = {
  render: () => (
    <span style={{ display: "flex", gap: "var(--space-2)" }}>
      <Count value={3} tone="ko" label="3 tests en échec" />
      <Count value={34} tone="primary" label="34 tests à relire" />
      <Count value={42} label="42 tests" />
    </span>
  ),
};

export const Keys: Story = {
  render: () => (
    <span style={{ display: "flex", gap: "var(--space-1)" }}>
      <Kbd>⌘</Kbd>
      <Kbd>K</Kbd>
    </span>
  ),
};

/** The application a line belongs to, led by the colour of its category. */
export const Categories: Story = {
  render: () => (
    <span style={{ display: "flex", flexWrap: "wrap", gap: "var(--space-3)" }}>
      <CategoryLabel category={1}>Customer Core</CategoryLabel>
      <CategoryLabel category={3}>Policy Management</CategoryLabel>
      <CategoryLabel category={5}>Customer Self-Service</CategoryLabel>
    </span>
  ),
};
