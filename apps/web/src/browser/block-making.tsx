import type { FormEvent, ReactNode } from "react";
import { MAX_BLOCK_TITLE, type Block } from "@open-qa-stack/domain/sessions";
import { t } from "../i18n/i18n.ts";
import { Card } from "../ui/card.tsx";

/** How a person makes a block of a recording, which a static rendering of the screen has none of. */
export interface BlockControls {
  /** Makes the block under the title the person wrote. */
  readonly make: (title: string) => void;
  /** Whether a block is being made. */
  readonly pending?: boolean;
  /** Why the instance refused the last block, when it did. */
  readonly refusal?: string;
  /** The last block made, as the catalogue gives it. */
  readonly made?: Block;
}

/**
 * The form that makes a block of a recording, under a title the person writes: the instance names its function and its
 * file from it, writes it to the blocks folder of the application, and commits it.
 *
 * @param props - What makes the block; none on a static rendering, where the form does nothing.
 * @returns The card of the form.
 */
export function BlockMaking({ controls }: { readonly controls: BlockControls | undefined }): ReactNode {
  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    controls?.make((event.currentTarget.elements.namedItem("title") as HTMLInputElement).value.trim());
  };
  return (
    <Card title={t("browser.recording.block.title")} hint={t("browser.recording.block.hint")}>
      <form className="recording-ask" onSubmit={submit}>
        <label>
          <span className="small muted">{t("browser.recording.block.name")}</span>
          <input name="title" required maxLength={MAX_BLOCK_TITLE} placeholder={t("browser.recording.block.placeholder")} />
        </label>
        <button type="submit" className="btn" disabled={controls === undefined || controls.pending === true}>
          {controls?.pending === true ? t("browser.recording.block.making") : t("browser.recording.block.submit")}
        </button>
      </form>
      {controls?.made !== undefined && (
        <p className="small" role="status">
          {t("browser.recording.block.made", { title: controls.made.title, path: controls.made.path })}
        </p>
      )}
      {controls?.refusal !== undefined && (
        <p className="browser-refusal small" role="alert">
          {controls.refusal}
        </p>
      )}
    </Card>
  );
}
