import { useState } from "react";
import type { ModelFold } from "./model-card.tsx";

/**
 * The fold of the card of the model the person opened with its button, or else the one an error is under, so that no
 * error stays hidden; and what opens a fold, or closes it when it is the one open.
 *
 * @param first - The fold open as the card is drawn; none by default.
 * @param wrong - The fold an error of the draft is under; none when there is no such error.
 * @returns The fold open, and what toggles each fold.
 */
export function useModelFold(first: ModelFold | undefined, wrong: ModelFold | undefined): readonly [ModelFold | undefined, (which: ModelFold) => () => void] {
  const [shown, show] = useState<ModelFold | undefined>(first);
  const open = shown ?? wrong;
  return [open, (which) => () => show(open === which ? undefined : which)];
}
