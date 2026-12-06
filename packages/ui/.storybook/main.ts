import type { StorybookConfig } from "@storybook/react-vite";

/** The catalogue of the design system: every component, in each of its states, with the checks of accessibility. */
const config: StorybookConfig = {
  framework: "@storybook/react-vite",
  stories: ["../stories/**/*.mdx", "../stories/**/*.stories.tsx"],
  addons: ["@storybook/addon-docs", "@storybook/addon-a11y"],
  core: { disableTelemetry: true, disableWhatsNewNotifications: true },
  // react-docgen reads the props without the compiler API of TypeScript, which its native compiler does not offer.
  typescript: { reactDocgen: "react-docgen" },
};

export default config;
