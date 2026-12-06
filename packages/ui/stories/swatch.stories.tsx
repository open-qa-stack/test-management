import type { Meta, StoryObj } from "@storybook/react-vite";
import { Swatch } from "../src/index.ts";

const meta = {
  title: "Foundations/Swatch",
  component: Swatch,
  args: { category: 3, children: "Policy Management" },
} satisfies Meta<typeof Swatch>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The name of an application led by the square of its colour, as over the heading of a folder of tests. */
export const Named: Story = {};

/** The square alone, as in a tree where the name stands in its own cell. */
export const Alone: Story = { args: { children: undefined } };

/** Every category, side by side. */
export const Categories: Story = {
  render: () => (
    <span style={{ display: "flex", gap: "var(--space-3)" }}>
      {([1, 2, 3, 4, 5, 6] as const).map((category) => (
        <Swatch key={category} category={category}>{`Catégorie ${category}`}</Swatch>
      ))}
    </span>
  ),
};
