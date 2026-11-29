import { Box, Text } from "ink";
import { createElement as h, type ReactNode } from "react";
import { Marked } from "../view/marked.ts";
import type { Theme } from "../view/palette.ts";
import type { Block } from "./thread-blocks.ts";
import { t } from "../i18n/i18n.ts";

/** What a question of an agent needs. */
export interface QuestionBlockProps {
  readonly block: Extract<Block, { kind: "question" }>;
  readonly theme: Theme;
}

/**
 * A question an agent asked rather than guess: who asks and what, the answers it proposes, then the answer and who
 * gave it, or that it waits for one, which the person gives as any message.
 *
 * @param props - The block and the theme.
 * @returns The lines.
 */
export function QuestionBlock({ block, theme }: QuestionBlockProps): ReactNode {
  const { step } = block;
  const muted = theme.ink("muted");
  return h(
    Box,
    { flexDirection: "column", marginTop: 1 },
    h(
      Marked,
      null,
      h(Text, { bold: true }, t("question.asks", { role: step.role })),
      h(Text, null, step.question),
      ...(step.choices.length === 0 ? [] : [h(Text, { key: "choices", ...muted }, step.choices.join(" · "))]),
      step.answer === undefined
        ? h(Text, muted, t("question.waiting"))
        : h(Text, null, h(Text, muted, `${t(step.answer.by === "person" ? "question.byPerson" : "question.byArbiter")} `), step.answer.text),
    ),
  );
}
