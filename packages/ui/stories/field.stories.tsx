import type { Meta, StoryObj } from "@storybook/react-vite";
import { Checkbox, ChoiceCard, Field, RadioCard, SearchField, Select, Tag, TextArea, TextInput } from "../src/index.ts";

const meta = {
  title: "Components/Field",
  component: Field,
  args: { label: "Nom", children: (ids) => <TextInput id={ids.id} placeholder="Recette 4.2" /> },
} satisfies Meta<typeof Field>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Text: Story = {};
export const WithHint: Story = {
  args: {
    label: "Connexion",
    hint: "Un compte en lecture seule. Le mot de passe vient d’une variable.",
    children: (ids) => (
      <TextInput
        id={ids.id}
        {...(ids.describedBy === undefined ? {} : { describedBy: ids.describedBy })}
        code
        type="url"
        name="url"
        defaultValue="postgresql://readonly@localhost:5432/customers"
      />
    ),
  },
};
export const Invalid: Story = {
  args: {
    error: "Donnez un titre à l’anomalie.",
    children: (ids) => <TextInput id={ids.id} {...(ids.describedBy === undefined ? {} : { describedBy: ids.describedBy })} />,
  },
};
/** A text the form cannot be sent without, and lines bounded in length. */
export const Required: Story = {
  render: () => (
    <>
      <Field label="Nom">{(ids) => <TextInput id={ids.id} name="name" required maxLength={200} />}</Field>
      <Field label="Objectif">{(ids) => <TextArea id={ids.id} name="objective" rows={3} maxLength={500} />}</Field>
    </>
  ),
};
export const Disabled: Story = { args: { children: (ids) => <TextInput id={ids.id} disabled defaultValue="local" /> } };
export const Area: Story = {
  args: {
    label: "Objectif",
    children: (ids) => <TextArea id={ids.id} name="objective" rows={3} placeholder="Valider les parcours de devis" defaultValue="Valider la 4.3." />,
  },
};
export const AreaEmpty: Story = { args: { label: "Description", children: (ids) => <TextArea id={ids.id} /> } };
export const Choice: Story = {
  args: {
    label: "Environnement",
    children: (ids) => (
      <Select
        id={ids.id}
        name="environment"
        defaultValue="local"
        choices={[
          { value: "local", label: "local" },
          { value: "staging", label: "staging" },
        ]}
      />
    ),
  },
};
export const ChoiceFirst: Story = { args: { label: "Jour", children: (ids) => <Select id={ids.id} choices={[{ value: "all", label: "Tous les jours" }]} /> } };

/** A box to tick, with what it means under its label. */
export const Boxes: StoryObj<typeof Checkbox> = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      <Checkbox label="Vérification rapide" description="L’application répond" defaultChecked name="levels" value="smoke" />
      <Checkbox label="De bout en bout" />
      <Checkbox label="Entre applications" disabled />
    </div>
  ),
};

/** A choice among a few, each a card. */
export const Cards: StoryObj<typeof RadioCard> = {
  render: () => (
    <fieldset style={{ display: "grid", gap: "var(--space-2)", border: 0, padding: 0, margin: 0 }}>
      <legend>Autonomie</legend>
      <RadioCard name="autonomy" value="guided" label="Encadré (recommandé)" description="Dix minutes par tâche" defaultChecked />
      <RadioCard name="autonomy" value="free" label="Autonome" />
    </fieldset>
  ),
};

/** A short choice among a row of compact cards, such as a severity. */
export const CompactCards: StoryObj<typeof RadioCard> = {
  render: () => (
    <fieldset style={{ display: "grid", gridTemplateColumns: "repeat(4, 1fr)", gap: "var(--space-2)", border: 0, padding: 0, margin: 0 }}>
      <legend>Sévérité proposée</legend>
      <RadioCard compact name="severity" value="S1" label="S1" description="bloquante" />
      <RadioCard compact name="severity" value="S2" label="S2" description="majeure" defaultChecked />
      <RadioCard compact name="severity" value="S3" label="S3" description="mineure" />
      <RadioCard compact name="severity" value="S4" label="S4" description="cosmétique" />
    </fieldset>
  ),
};

/** Cards that are themselves boxes to tick, the first ticked, each with facts at its foot. */
export const ChoiceCards: StoryObj<typeof ChoiceCard> = {
  render: () => (
    <div style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: "var(--space-3)" }}>
      <ChoiceCard
        title="Polices"
        description="Consulter et gérer les polices d’assurance et leurs couvertures."
        checked
        onChange={() => {}}
        name="domain"
        value="policies"
        footer={
          <>
            <Tag>2 applications</Tag>
            <Tag>7 sources</Tag>
          </>
        }
      />
      <ChoiceCard title="Clients" description="Rechercher et mettre à jour les profils clients." checked={false} onChange={() => {}} />
    </div>
  ),
};

/** A control that stands without a field, named by its label: the search of a list. */
export const Search: StoryObj<typeof TextInput> = { render: () => <TextInput type="search" label="Chercher un test" placeholder="Chercher un test" /> };

/** The search of a list, a magnifier before its words. */
export const SearchList: StoryObj<typeof SearchField> = { render: () => <SearchField label="Chercher" defaultValue="quote" onChange={() => {}} /> };

/** The search of a list a page draws before anything follows its words, which holds none yet. */
export const SearchAtRest: StoryObj<typeof SearchField> = { render: () => <SearchField label="Chercher" /> };
