import { addons } from "storybook/manager-api";
import { create } from "storybook/theming";

/** The catalogue wears the name of the product, on the warm sheet of the console. */
addons.setConfig({
  theme: create({ base: "light", brandTitle: "Open QA Stack · Design system", brandUrl: "https://github.com/open-qa-stack/test-management" }),
});
