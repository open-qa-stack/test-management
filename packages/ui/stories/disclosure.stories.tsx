import type { Meta, StoryObj } from "@storybook/react-vite";
import { Disclosure } from "../src/index.ts";

const meta = {
  title: "Components/Disclosure",
  component: Disclosure,
  args: { title: "Détails techniques", hint: "code, étiquettes, fichier", children: "tests/policy-management/quote-request-history.spec.ts" },
} satisfies Meta<typeof Disclosure>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Folded on its title, as the technical details of a test. */
export const Folded: Story = {};

/** Showing what it holds at first. */
export const Open: Story = { args: { open: true } };
