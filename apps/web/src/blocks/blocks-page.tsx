import type { ReactNode } from "react";
import { blocksInReview } from "@open-qa-stack/domain/sessions";
import { api } from "../api/instance-api.ts";
import { usePolled } from "../api/use-polled.ts";
import { parseRoute, type Route } from "../routing/route.ts";
import { blocksFilterOf, blocksHref } from "./blocks-paths.ts";
import { BlocksScreen } from "./blocks-screen.tsx";

/**
 * The screen of the blocks in a browser: it keeps the catalogue in step with the instance, and narrows the blocks to
 * the words the person searched, reads the tests that name those that use a block and the queue of the review that
 * tells the blocks to review, which it writes in the address, keeping the application they are narrowed to.
 *
 * @param props - The name of the project, and where the console is.
 * @returns The screen.
 */
export function BlocksPage({ project, route }: { readonly project: string; readonly route: Route }): ReactNode {
  const catalog = usePolled(() => api.blocks(), "blocks");
  const tests = usePolled(() => api.tests(), "tests");
  const queue = usePolled(() => api.reviews(), "reviews");
  return (
    <BlocksScreen
      project={project}
      filter={blocksFilterOf(route)}
      catalog={catalog}
      tests={tests.value ?? []}
      review={blocksInReview(queue.value?.tests ?? [])}
      controls={{
        search: (event) => {
          event.preventDefault();
          const words = (event.currentTarget.elements.namedItem("q") as HTMLInputElement).value.trim();
          window.location.hash = blocksHref({ application: blocksFilterOf(parseRoute(window.location.hash)).application, search: words });
        },
      }}
    />
  );
}
