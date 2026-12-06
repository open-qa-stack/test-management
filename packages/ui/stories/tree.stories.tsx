import type { Meta, StoryObj } from "@storybook/react-vite";
import { Count, Swatch, Tree, TreeHeading, TreeItem } from "../src/index.ts";

const meta = {
  title: "Components/Tree",
  component: Tree,
  args: { label: "Applications et domaines", children: undefined },
} satisfies Meta<typeof Tree>;

export default meta;
type Story = StoryObj<typeof meta>;

/** The folders of the tests: every test, the applications, the one chosen unfolded on its domains, then the views. */
export const Folders: Story = {
  render: (args) => (
    <div style={{ width: "var(--sidebar)" }}>
      <Tree label={args.label}>
        <TreeItem label="Tous les tests" href="#/tests" trailing={<Count value={3} tone="ko" label="3 échoués" />} />
        <TreeItem label="Customer Core" href="#/tests?app=cc" folder="closed" leading={<Swatch category={1} />} />
        <TreeItem
          label="Policy Management"
          href="#/tests?app=pm"
          folder="open"
          leading={<Swatch category={3} />}
          trailing={<Count value={1} tone="ko" label="1 échoué" />}
        />
        <TreeItem
          label="insurance-quote-requests"
          href="#/tests?app=pm&domain=iqr"
          depth={1}
          folder="closed"
          current
          trailing={<Count value={1} tone="ko" label="1 échoué" />}
        />
        <TreeItem label="policies" href="#/tests?app=pm&domain=policies" depth={1} folder="closed" />
        <TreeHeading>Vues</TreeHeading>
        <TreeItem label="Échoués" href="#/tests?outcome=failed" trailing={<Count value={3} tone="ko" label="3 échoués" />} />
        <TreeItem label="Jamais exécutés" href="#/tests?outcome=never" />
      </Tree>
    </div>
  ),
};
