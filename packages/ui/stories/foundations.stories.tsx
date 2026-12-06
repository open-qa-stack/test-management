import type { Meta, StoryObj } from "@storybook/react-vite";
import type { ReactNode } from "react";
import semantic from "../src/foundations/tokens/semantic.css?raw";

/** The tokens of the second tier, read from their sheet, so that the catalogue never drifts from it. */
const TOKENS = [...semantic.matchAll(/^\s*(--[\w-]+):/gm)].map((match) => match[1]!).filter((name, rank, all) => all.indexOf(name) === rank);

/** The tokens whose name starts with one of the prefixes. */
const tokensOf = (...prefixes: string[]): string[] => TOKENS.filter((name) => prefixes.some((prefix) => name === prefix || name.startsWith(`${prefix}-`)));

/** A token, named, beside what it draws. */
function Swatch({ name, children }: { readonly name: string; readonly children: ReactNode }): ReactNode {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: "var(--space-3)", minHeight: "var(--space-12)" }}>
      {children}
      <code style={{ fontFamily: "var(--font-mono)", fontSize: "var(--type-small)" }}>{name}</code>
    </div>
  );
}

/** A grid of swatches. */
function Grid({ children }: { readonly children: ReactNode }): ReactNode {
  return <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(260px, 1fr))", gap: "var(--space-2) var(--space-6)" }}>{children}</div>;
}

const meta = { title: "Foundations/Tokens", parameters: { layout: "padded" } } satisfies Meta;

export default meta;
type Story = StoryObj<typeof meta>;

/** The colours a component may use: surfaces, text, the primary action, the states, the roles and categories. */
export const Colours: Story = {
  render: () => (
    <Grid>
      {tokensOf(
        "--frame",
        "--sheet",
        "--surface",
        "--line",
        "--field-line",
        "--text",
        "--primary",
        "--link-hover",
        "--ok",
        "--ko",
        "--warn",
        "--ai",
        "--neutral",
        "--brand",
        "--mark",
        "--role",
        "--category",
      ).map((name) => (
        <Swatch key={name} name={name}>
          <span
            style={{
              width: "var(--space-8)",
              height: "var(--space-8)",
              borderRadius: "var(--radius-control)",
              background: `var(${name})`,
              boxShadow: "inset 0 0 0 var(--hairline) var(--line)",
            }}
          />
        </Swatch>
      ))}
    </Grid>
  ),
};

/** The sizes of the text, each with its height of line. */
export const Typography: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-3)" }}>
      {["caption", "small", "body", "reading", "heading", "title", "display"].map((step) => (
        <Swatch key={step} name={`--type-${step} / --leading-${step}`}>
          <span style={{ width: "60%", fontSize: `var(--type-${step})`, lineHeight: `var(--leading-${step})` }}>
            Les agents conçoivent, écrivent et exécutent les tests.
          </span>
        </Swatch>
      ))}
    </div>
  ),
};

/** The one scale of every margin, padding and gap, on a grid of 4 px. */
export const Spacing: Story = {
  render: () => (
    <div style={{ display: "grid", gap: "var(--space-1)" }}>
      {tokensOf("--space").map((name) => (
        <Swatch key={name} name={name}>
          <span style={{ width: `var(${name})`, height: "var(--space-4)", background: "var(--primary-line)" }} />
        </Swatch>
      ))}
    </div>
  ),
};

/** The corners and the heights a surface stands at. */
export const Surfaces: Story = {
  render: () => (
    <Grid>
      {[...tokensOf("--radius"), ...tokensOf("--elevation")].map((name) => (
        <Swatch key={name} name={name}>
          <span
            style={{
              width: "var(--space-12)",
              height: "var(--space-12)",
              background: "var(--surface)",
              borderRadius: name.startsWith("--radius") ? `var(${name})` : "var(--radius-card)",
              boxShadow: name.startsWith("--elevation") ? `var(${name})` : "inset 0 0 0 var(--hairline) var(--field-line)",
            }}
          />
        </Swatch>
      ))}
    </Grid>
  ),
};
