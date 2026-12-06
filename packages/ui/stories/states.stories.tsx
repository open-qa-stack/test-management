import type { Meta, StoryObj } from "@storybook/react-vite";
import { Button, EmptyState, Notice, OutcomeIcon } from "../src/index.ts";

const meta = {
  title: "Patterns/Empty state",
  component: EmptyState,
  args: {
    title: "Aucune campagne pour l’instant",
    children: "Une campagne rassemble les tests que vous choisissez, figés quand elle est prête.",
    actions: <Button variant="primary">Planifier une campagne</Button>,
  },
} satisfies Meta<typeof EmptyState>;

export default meta;
type Story = StoryObj<typeof meta>;

export const Nothing: Story = {};
export const Opening: Story = { args: { state: "busy", title: "Ouverture de la session…", actions: undefined } };
export const Unreachable: Story = {
  args: { state: "failing", title: "L’instance ne répond pas", children: undefined, actions: <Button>Réessayer maintenant</Button> },
};

/** A line across a page that tells what to know first. */
export const Notices: StoryObj<typeof Notice> = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      <Notice
        tone="ko"
        leading={<OutcomeIcon outcome="failed" />}
        action={
          <Button size="sm" href="#/tests?outcome=failed">
            Voir les 3 tests échoués
          </Button>
        }
      >
        3 tests ont échoué, depuis l’exécution du 6 déc. à 00:56.
      </Notice>
      <Notice tone="warn">Sélection modifiée, pas encore enregistrée.</Notice>
      <Notice tone="info">La cartographie est à jour.</Notice>
    </div>
  ),
};

/** A notice that tells a failure in plain words, its title in the tone of the failure over what says more. */
export const TitledNotice: StoryObj<typeof Notice> = {
  render: () => (
    <Notice tone="ko" title="La demande de devis la plus récente porte le n° 16, le test attendait le n° 5.">
      L’agent relecteur avait signalé que ces valeurs dépendent des données de l’environnement.
    </Notice>
  ),
};
