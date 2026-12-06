import type { Meta, StoryObj } from "@storybook/react-vite";
import { IconTile, Mark, Monogram } from "../src/index.ts";

const meta = {
  title: "Foundations/Mark",
  component: Mark,
  args: { state: "idle", size: "xl", label: "Agents disponibles" },
  argTypes: {
    state: { control: "select", options: ["idle", "busy", "waiting", "failing", "passing", "empty"] },
    tasks: { control: { type: "range", min: 0, max: 5 } },
  },
} satisfies Meta<typeof Mark>;

export default meta;
type Story = StoryObj<typeof meta>;

/** Available: the logo alone, its light green. */
export const Idle: Story = {};
/** At work: a card behind the face for each task, three at most, the light pulsing blue. */
export const Busy: Story = { args: { state: "busy", tasks: 3, label: "3 sessions des agents en cours" } };
/** A task waits for a person: its card turns amber. */
export const Waiting: Story = { args: { state: "waiting", tasks: 2, label: "Une question attend votre réponse" } };
export const Failing: Story = { args: { state: "failing", label: "Des échecs à analyser" } };
export const Passing: Story = { args: { state: "passing", label: "Tout est vert" } };
/** Nothing here: the mark greyed, with no light. */
export const Empty: Story = { render: () => <Mark state="empty" size="xl" /> };

/** The sizes of the mark: in a row, in the menu, in a card, alone on a page. */
export const Sizes: Story = {
  render: () => (
    <span style={{ display: "flex", alignItems: "flex-end", gap: "var(--space-6)" }}>
      <Mark state="busy" tasks={1} size="sm" />
      <Mark state="busy" tasks={2} />
      <Mark state="busy" tasks={3} size="lg" />
      <Mark state="busy" tasks={9} size="xl" />
    </span>
  ),
};

/** The agents, each in the muted hue of its role; the applications, flat; a person, in ink. */
export const Monograms: StoryObj<typeof Monogram> = {
  render: () => (
    <span style={{ display: "flex", alignItems: "center", gap: "var(--space-4)" }}>
      <Monogram kind="agent" role="intake" name="Agent accueil" initials="A" />
      <Monogram kind="agent" role="planner" name="Agent planificateur" initials="P" light="busy" />
      <Monogram kind="agent" role="writer" name="Agent rédacteur" initials="R" light="waiting" size="lg" />
      <Monogram kind="agent" role="reviewer" name="Agent relecteur" initials="L" size="sm" />
      <Monogram kind="agent" role="harness" name="Harnais" initials="H" />
      <Monogram kind="application" category={1} name="Customer Core" light="ok" />
      <Monogram kind="application" category={2} name="Customer Management" light="ko" />
      <Monogram kind="application" category={3} name="Policy Management" />
      <Monogram kind="application" category={4} name="Billing" />
      <Monogram kind="application" category={5} name="Claims  Desk" />
      <Monogram kind="application" category={6} name="Portal" decorative />
      <Monogram kind="person" name="Quentin" />
    </span>
  ),
};

/** The tiles of the sources of the knowledge: an icon each, on a neutral tile of the size of a monogram. */
export const IconTiles: StoryObj<typeof IconTile> = {
  render: () => (
    <div style={{ display: "flex", gap: "var(--space-3)" }}>
      <IconTile name="document" tone="neutral" />
      <IconTile name="database" tone="neutral" />
      <IconTile name="folder" tone="neutral" />
      <IconTile name="code" tone="neutral" />
    </div>
  ),
};
