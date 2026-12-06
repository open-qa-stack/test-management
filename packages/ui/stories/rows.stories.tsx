import type { Meta, StoryObj } from "@storybook/react-vite";
import { Card, Count, Facts, ListRow, Monogram, Tag } from "../src/index.ts";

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
