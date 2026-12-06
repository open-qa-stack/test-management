import type { Preview } from "@storybook/react-vite";
import "../src/styles.css";
import "./preview.css";

/** Every story is checked for accessibility, a violation failing it; the sheet of the console stands behind each. */
const preview: Preview = {
  parameters: {
    layout: "padded",
    a11y: { test: "error" },
    backgrounds: { options: { sheet: { name: "Sheet", value: "var(--sheet)" }, surface: { name: "Surface", value: "var(--surface)" } } },
    controls: { expanded: true },
    options: { storySort: { order: ["Introduction", "Foundations", "Components", "Patterns"] } },
  },
  initialGlobals: { backgrounds: { value: "sheet" } },
};

export default preview;
