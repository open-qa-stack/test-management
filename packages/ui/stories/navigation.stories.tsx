import type { Meta, StoryObj } from "@storybook/react-vite";
import { FilterSelect, Filters, FilterToggle, Segmented, Steps, Tabs } from "../src/index.ts";

const meta = {
  title: "Components/Navigation",
  component: Filters,
  args: {
    label: "Vues de l’exécution",
    items: [
      { label: "À regarder", count: 3, href: "#/watch", current: true },
      { label: "Tous", count: 34, href: "#/all" },
      { label: "Instables", href: "#/flaky" },
    ],
  },
} satisfies Meta<typeof Filters>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The filters of a list: each an address, the one in force filled with ink. */
export const FilterRow: Story = {};

/** Filters, then lists that narrow further, after a rule, each drawn as a filter that names its choice. */
export const FilterRowWithLists: Story = {
  render: (args) => (
    <Filters {...args}>
      <FilterSelect
        label="Origine"
        value=""
        onChange={() => undefined}
        choices={[
          { value: "", label: "Toutes les origines" },
          { value: "design", label: "Session de l’agent" },
        ]}
      />
    </Filters>
  ),
};

/** Lists that narrow, the one that narrows now filled with ink, and a filter on or off that keeps only what is chosen. */
export const FilterRowNarrowed: Story = {
  render: (args) => (
    <Filters {...args}>
      <FilterSelect
        label="Domaine"
        value="quotes"
        onChange={() => undefined}
        choices={[
          { value: "", label: "Domaine : tous" },
          { value: "quotes", label: "Domaine : insurance-quote-requests" },
        ]}
      />
      <FilterToggle label="Seulement la sélection" pressed={false} onChange={() => undefined} />
      <FilterToggle label="Seulement les échecs" pressed onChange={() => undefined} />
    </Filters>
  ),
};

/** The views of a page. */
export const TabRow: StoryObj<typeof Tabs> = {
  parameters: { layout: "fullscreen" },
  render: () => (
    <Tabs
      label="Vues de la relecture"
      items={[
        { label: "À relire", count: 34, href: "#/review", current: true },
        { label: "Mises à jour", count: 2, href: "#/updates" },
        { label: "Écartés", href: "#/set-aside" },
      ]}
    />
  ),
};

/** A choice among a few, in one control. */
export const Segments: StoryObj<typeof Segmented> = {
  render: () => (
    <Segmented
      name="group"
      label="Grouper par"
      defaultValue="apps"
      choices={[
        { value: "apps", label: "Applications" },
        { value: "levels", label: "Niveaux" },
        { value: "requirements", label: "Exigences" },
      ]}
    />
  ),
};

const STEPS = [
  { title: "Un nom et un environnement", description: "C’est ce formulaire.", state: "done" },
  { title: "Vous choisissez ses tests", description: "Parmi les 42 du dépôt.", state: "current" },
  { title: "Elle est figée, puis lancée", state: "todo" },
] as const;

/** The steps of a procedure, down a note. */
export const StepsDown: StoryObj<typeof Steps> = { render: () => <Steps label="Comment se fait une campagne" steps={STEPS} /> };

/** The steps of an assistant, across its head. */
export const StepsAcross: StoryObj<typeof Steps> = { render: () => <Steps label="Étapes de la mise en place" direction="across" steps={STEPS} /> };

/** The steps of what an empty page makes, side by side as tiles. */
export const StepsTiles: StoryObj<typeof Steps> = { render: () => <Steps label="Comment se fait une campagne" direction="tiles" steps={STEPS} /> };
