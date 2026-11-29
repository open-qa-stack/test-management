import type { ListedDefect } from "@open-qa-stack/domain";

/** How each stage of a defect is told. */
const STAGES = { open: "open", to_replay: "fixed, to run again", replayed: "fixed, passed since", closed: "closed" } as const;

/**
 * @returns The line of a defect: its reference, its severity, where it stands, its title, the test it comes from, and the
 * campaigns it keeps from passing.
 */
export function defectLine(defect: ListedDefect): string {
  const blocks = defect.blocks === undefined ? "" : `; keeps ${defect.blocks.map(({ name }) => name).join(", ")} from passing`;
  return `${defect.id}  ${defect.severity}  ${STAGES[defect.stage]}  ${defect.title}  (${defect.test.title}, ${defect.test.path}; reported ${defect.openedAt}${blocks})`;
}
