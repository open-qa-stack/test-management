import type { Meta, StoryObj } from "@storybook/react-vite";
import { Icon, type IconName } from "../src/index.ts";
import source from "../src/foundations/icon.tsx?raw";

/** The names of the icons, read from their source, so that the gallery never drifts from it. */
const NAMES = [...source.slice(source.indexOf("const DRAWINGS"), source.indexOf("} as const")).matchAll(/^\s+"?([\w-]+)"?:/gm)].map(
  (match) => match[1] as IconName,
);

const meta = { title: "Foundations/Icons", component: Icon, args: { name: "play", size: 16 } } satisfies Meta<typeof Icon>;

export default meta;
type Story = StoryObj<typeof meta>;

export const One: Story = {};

/** Every icon, at the size of the text: an outline that keeps the thickness of its line at every size. */
export const Gallery: Story = {
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))", gap: "var(--space-3)" }}>
      {NAMES.map((name) => (
        <span key={name} style={{ display: "flex", alignItems: "center", gap: "var(--space-2)", color: "var(--text-2)" }}>
          <Icon name={name} />
          <code style={{ fontSize: "var(--type-small)" }}>{name}</code>
        </span>
      ))}
    </div>
  ),
};

/** The sizes of an icon, on the grid. */
export const Sizes: Story = {
  render: () => (
    <span style={{ display: "flex", alignItems: "center", gap: "var(--space-4)" }}>
      <Icon name="agent" size={12} />
      <Icon name="agent" />
      <Icon name="agent" size={20} />
      <Icon name="agent" size={24} />
    </span>
  ),
};
