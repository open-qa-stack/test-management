import type { Meta, StoryObj } from "@storybook/react-vite";
import { IconTile, OutcomeBadge, Swatch, Table } from "../src/index.ts";

const meta = {
  title: "Components/Table",
  component: Table,
  args: {
    label: "Blocs",
    columns: [{ label: "Bloc" }, { label: "Application", fit: true }, { label: "Utilisé par", fit: true }, { label: "État", fit: true }],
    lines: [
      {
        key: "open",
        href: "#/blocks?block=open",
        cells: [
          <span key="block" style={{ display: "inline-flex", alignItems: "center", gap: "var(--space-3)" }}>
            <IconTile name="collections" />
            <b>Open the insurance quote requests</b>
          </span>,
          <Swatch key="app" category={3}>
            Policy Management
          </Swatch>,
          "1 usage",
          <OutcomeBadge key="state" outcome="passed">
            Réussi
          </OutcomeBadge>,
        ],
      },
      { key: "sign-in", cells: ["Sign in", <Swatch key="app" category={1} />, "4 usages", "Pas encore exécuté"] },
    ],
  },
} satisfies Meta<typeof Table>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The blocks of a catalogue: the first leads to its panel, as a whole; the second leads nowhere. */
export const Lines: Story = {};

/** The line opened beside the table, tinted. */
export const Current: Story = {
  args: {
    lines: [
      { key: "open", href: "#/blocks?block=open", current: true, cells: ["Open the insurance quote requests", "Policy Management", "1 usage", "Réussi"] },
    ],
  },
};
