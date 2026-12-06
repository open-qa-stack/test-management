import type { Meta, StoryObj } from "@storybook/react-vite";
import { OutcomeBar, Progress, Score, Stat } from "../src/index.ts";

const meta = { title: "Components/Figures", component: Stat, args: { label: "Durée", value: "37 s" } } satisfies Meta<typeof Stat>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Figure: Story = { args: { label: "Réussis", value: "31", note: "91 %", tone: "ok" } };
/** A figure that leads to the list it counts, framed when that list is the one shown. */
export const Linked: Story = { args: { label: "Échoués", value: "3", note: "3 nouveaux", tone: "ko", href: "#/failed", current: true } };
export const LinkedPlain: Story = { args: { label: "Ignorés", value: "0", href: "#/skipped" } };
export const Plain: Story = {};

/** Figures flush in a row on a card, one with its bar beside it and a note in the tone of what it tells. */
export const FlushRow: Story = {
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", maxWidth: "var(--column)" }}>
      <Stat
        flush
        label="Tests clos"
        value="34"
        beside={<OutcomeBar passed={31} failed={3} notRun={0} size="sm" label="31 réussis, 3 échoués" />}
        note="3 échoués"
        noteTone="ko"
      />
      <Stat flush label="Durée" value="64 min" note="23:52 → 00:56" />
      <Stat flush label="Travail des agents" value="1 084" note="actions · 989 requêtes au modèle" />
    </div>
  ),
};

/** The outcomes of a set of tests as one bar, whose words say it for whoever does not see it. */
export const Outcomes: StoryObj<typeof OutcomeBar> = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-3)", maxWidth: "var(--measure)" }}>
      <OutcomeBar passed={31} failed={3} notRun={0} label="31 réussis, 3 en échec" />
      <OutcomeBar passed={16} failed={2} notRun={6} size="sm" label="16 réussis, 2 en échec, 6 non joués" />
    </div>
  ),
};

/** How far a work went, or a bar that runs while it cannot tell. */
export const Progresses: StoryObj<typeof Progress> = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-3)", maxWidth: "var(--measure)" }}>
      <Progress value={0.35} label="12 tests sur 34" />
      <Progress label="Préparation des tests" />
    </div>
  ),
};

/** A figure that sums up a set at a glance, with what it counts after it. */
export const Scores: StoryObj<typeof Score> = {
  render: () => <Score value="31" note="/ 34 réussis" />,
};
