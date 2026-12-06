import type { Meta, StoryObj } from "@storybook/react-vite";
import { OutcomeIcon } from "../src/index.ts";

const meta = {
  title: "Components/Outcome icon",
  component: OutcomeIcon,
  args: { outcome: "failed", label: "Échoué" },
} satisfies Meta<typeof OutcomeIcon>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A failure, filled, as it stands out of a list where the other tests passed. */
export const Failed: Story = {};

/** Every outcome, side by side. */
export const Outcomes: Story = {
  render: () => (
    <span style={{ display: "flex", gap: "var(--space-3)" }}>
      <OutcomeIcon outcome="failed" label="Échoué" />
      <OutcomeIcon outcome="passed" label="Réussi" />
      <OutcomeIcon outcome="flaky" label="Instable" />
      <OutcomeIcon outcome="not-run" label="Pas encore exécuté" />
    </span>
  ),
};
