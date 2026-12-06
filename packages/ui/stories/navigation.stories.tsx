import type { Meta, StoryObj } from "@storybook/react-vite";
import { FilterSelect, Filters, Segmented, Steps, Tabs, Toggles } from "../src/index.ts";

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
      <Toggles
        label="Restreindre"
        items={[
          { label: "Seulement la sélection", on: false, onToggle: () => undefined },
          { label: "Seulement les échecs", on: true, onToggle: () => undefined },
        ]}
      />
    </Filters>
  ),
};

/** What a view shows besides its content, each switch on its own. */
export const Switches: StoryObj<typeof Toggles> = {
  render: () => (
    <Toggles
      label="Afficher aussi"
      items={[
        { label: "Verdicts", href: "#/session?verdicts=off", on: true },
        { label: "Actions", href: "#/session?actions=on", on: false },
      ]}
    />
  ),
};

/** The views of a page. */
/** Filters drawn as segments, as the few ways a tree ranges what it holds. */
export const FilterSegments: Story = {
  args: {
    look: "segmented",
    label: "Ranger les tests par",
    items: [
      { label: "Applications", href: "#/tests", current: true },
      { label: "Niveaux", href: "#/tests?by=level" },
    ],
  },
};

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

/** The steps of a test, ruled off one from another, the one it failed at in the tone of the failure. */
export const StepsRuled: StoryObj<typeof Steps> = {
  render: () => (
    <Steps
      ruled
      label="Ce que vérifie le test"
      steps={[
        {
          title: "Lister toutes les demandes de devis",
          description: [
            <span key="expected">Attendu : la plus récente en premier (n° 5).</span>,
            <span key="ko">Non conforme : la plus récente porte le n° 16.</span>,
          ],
          state: "failed",
          trailing: (
            <a className="btn ghost sm" href="#/tests/view?step=1" aria-label="Modifier l’étape 1">
              ✎
            </a>
          ),
        },
        { title: "Ouvrir la demande n° 1 de la liste", description: "Non jouée, l’étape 1 a échoué", state: "todo" },
      ]}
    />
  ),
};

/** What a screen explains, a card a step, side by side from a tablet. */
export const StepsCards: StoryObj<typeof Steps> = {
  render: () => (
    <Steps
      direction="cards"
      label="Comment fonctionnent les blocs"
      steps={[
        { title: "Une action métier, une fois", description: "Un bloc décrit un geste d’une application.", state: "todo" },
        { title: "Les agents cherchent d’abord ici", description: "Avant d’écrire un pas, un agent cherche un bloc existant.", state: "todo" },
        { title: "Relu comme un test", description: "Un nouveau bloc passe par À relire.", state: "todo" },
      ]}
    />
  ),
};

/** The steps of an assistant, across its head. */
export const StepsAcross: StoryObj<typeof Steps> = { render: () => <Steps label="Étapes de la mise en place" direction="across" steps={STEPS} /> };
