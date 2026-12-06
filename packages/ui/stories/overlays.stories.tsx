import type { Meta, StoryObj } from "@storybook/react-vite";
import { BrowserWindow, Button, IconButton, Dialog, EmbeddedView, Field, Mark, SelectionBar, SidePanel, TextInput } from "../src/index.ts";

const meta = {
  title: "Components/Overlays",
  component: SidePanel,
  parameters: { layout: "fullscreen" },
  args: {
    title: "Planifier une campagne",
    description: "Elle reste modifiable jusqu’à ce que ses tests soient figés.",
    closeLabel: "Fermer",
    open: true,
    children: <Field label="Nom">{(ids) => <TextInput id={ids.id} defaultValue="Recette 4.3" />}</Field>,
    footer: (
      <>
        <Button variant="ghost">Annuler</Button>
        <Button variant="primary">Planifier, puis choisir les tests</Button>
      </>
    ),
  },
} satisfies Meta<typeof SidePanel>;

export default meta;
type Story = StoryObj<typeof meta>;

/** A panel over the right of the page. */
export const Panel: Story = { decorators: [(Story) => <div style={{ minHeight: "var(--column)" }}>{Story()}</div>] };
export const PanelBare: Story = { args: { description: undefined, footer: undefined, onClose: () => undefined, dialogRef: { current: null } } };

/** A question to answer before going on. */
export const Confirmation: StoryObj<typeof Dialog> = {
  render: () => (
    <div style={{ minHeight: "var(--column-narrow)" }}>
      <Dialog
        open
        title="Arrêter cette session ?"
        closeLabel="Fermer"
        footer={
          <>
            <Button variant="ghost">Annuler</Button>
            <Button variant="danger">Arrêter la session</Button>
          </>
        }
      >
        Ses agents s’arrêtent dès qu’ils rendent la main, et la session ne reprend pas.
      </Dialog>
    </div>
  ),
};

/** A short question its own buttons answer: led by the mark, without hairlines nor a button that closes it. */
export const Question: StoryObj<typeof Dialog> = {
  render: () => (
    <div style={{ minHeight: "var(--column-narrow)" }}>
      <Dialog
        open
        ruled={false}
        leading={<Mark state="busy" tasks={1} />}
        title="Arrêter cette session ?"
        titleId="stop-title"
        footer={
          <>
            <Button id="stop-cancel" href="#/agent/sessions/s">
              Annuler
            </Button>
            <Button variant="danger">Arrêter la session</Button>
          </>
        }
      >
        Ses agents s’arrêtent dès qu’ils rendent la main, et la session ne reprend pas.
      </Dialog>
    </div>
  ),
};

/** The bar of a selection, at the bottom of the page. */
export const Selection: StoryObj<typeof SelectionBar> = {
  render: () => (
    <div style={{ padding: "var(--space-4)" }}>
      <SelectionBar actions={<Button variant="primary">Figer les tests</Button>} note="pas encore enregistrée">
        Sélection modifiée
      </SelectionBar>
    </div>
  ),
};

/** The trace viewer of Playwright set in the page, with the way to open it in full. */
export const Embedded: StoryObj<typeof EmbeddedView> = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-4)", padding: "var(--space-4)" }}>
      <EmbeddedView
        title="Trace Playwright"
        src="about:blank"
        openLabel="Ouvrir en grand"
        fullScreenLabel="Plein écran"
        onFullScreen={() => undefined}
        caption="Actions, captures, réseau et console"
      />
      <EmbeddedView
        title="Navigateur de l’instance"
        src="about:blank"
        fullHref="#/browser/live"
        openLabel="Ouvrir dans un nouvel onglet"
        fullScreenLabel="Plein écran"
        height="lg"
      />
      <div style={{ height: "var(--column-narrow)" }}>
        <EmbeddedView title="Trace en grand" src="about:blank" openLabel="Ouvrir" height="fill" />
      </div>
    </div>
  ),
};

/** The page shown live in a browser of the instance: its moves and its address, which the person uses, or reads only. */
export const Browser: StoryObj<typeof BrowserWindow> = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-4)", padding: "var(--space-4)" }}>
      <BrowserWindow
        address="http://localhost:3000/quotes"
        addressLabel="Adresse"
        onAddress={(event) => event.preventDefault()}
        moves={{ back: "Précédente", forward: "Suivante", reload: "Recharger" }}
        onBack={() => undefined}
        onForward={() => undefined}
        onReload={() => undefined}
        actions={<IconButton icon="fullscreen" label="Plein écran" />}
      >
        <div style={{ height: "var(--size-12)" }} />
      </BrowserWindow>
      <BrowserWindow
        address="http://localhost:3000/quotes"
        addressLabel="Adresse"
        moves={{ back: "Précédente", forward: "Suivante", reload: "Recharger" }}
        disabled
      >
        <div style={{ height: "var(--size-12)" }} />
      </BrowserWindow>
    </div>
  ),
};
