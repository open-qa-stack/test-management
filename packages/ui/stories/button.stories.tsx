import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, IconButton } from "../src/index.ts";

const meta = {
  title: "Components/Button",
  component: Button,
  args: { children: "Relancer ce test" },
  argTypes: {
    variant: { control: "inline-radio", options: ["primary", "secondary", "ghost", "danger"] },
    size: { control: "inline-radio", options: ["md", "sm"] },
  },
} satisfies Meta<typeof Button>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The one action a screen leads to: one per screen, at the right end of its header. */
export const Primary: Story = { args: { variant: "primary", icon: "play" } };
/** Every other action. */
export const Secondary: Story = {};
/** An action that stays quiet, in a bar or beside a primary one. */
export const Ghost: Story = { args: { variant: "ghost", children: "Annuler" } };
/** An action that destroys, kept for the confirmation that asks for it. */
export const Danger: Story = { args: { variant: "danger", children: "Arrêter la session", onClick: () => undefined } };
export const Small: Story = { args: { size: "sm", children: "Marquer corrigée" } };
export const Disabled: Story = { args: { variant: "primary", disabled: true, children: "Générer les tests" } };
export const Block: Story = { args: { variant: "primary", block: true, children: "Planifier, puis choisir les tests" } };
/** A link drawn as a button, which leads elsewhere. */
export const Link: Story = { args: { href: "#/executions", iconEnd: "arrow-right", children: "Voir l’exécution" } };
/** A view opened in full, in a new tab. */
export const NewTab: Story = { args: { href: "#/executions/trace", newTab: true, icon: "external", children: "Ouvrir en grand" } };
export const Submit: Story = { args: { variant: "primary", type: "submit", children: "Créer l’anomalie" } };
/** A button at the foot of a panel, which submits the form of the panel from outside it. */
export const SubmitFromOutside: Story = {
  args: { variant: "primary", type: "submit", form: "defect-report", id: "defect-send", children: "Créer l’anomalie" },
};

/** A button drawn with its icon alone, quiet in a bar, or framed when it stands on its own. */
export const IconOnly: StoryObj<typeof IconButton> = {
  render: () => (
    <span style={{ display: "flex", gap: "var(--space-2)" }}>
      <IconButton icon="close" label="Fermer" />
      <IconButton icon="fullscreen" label="Plein écran" framed onClick={() => undefined} />
      <IconButton icon="external" label="Ouvrir dans un onglet" framed href="#trace" newTab />
      <IconButton icon="chevron-left" label="Revenir" href="#/tests" />
      <IconButton icon="arrow-up" label="Envoyer" primary type="submit" />
    </span>
  ),
};
