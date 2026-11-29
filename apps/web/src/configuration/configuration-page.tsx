import { useEffect, useState, type ReactNode } from "react";
import { api } from "../api/instance-api.ts";
import { locale } from "../i18n/i18n.ts";
import type { ReadRules } from "./charter-card.tsx";
import type { ReadPrompts } from "./agent-prompt-fields.tsx";
import { ConfigurationScreen } from "./configuration-screen.tsx";
import { FIRST_DRAFT, FIRST_USE_STEPS, FirstUse } from "./first-use.tsx";
import type { Route } from "../routing/route.ts";
import { usePanelControls } from "./use-panel-controls.ts";
import { useConfigurationEditor } from "./use-configuration-editor.ts";

/**
 * The screen of the configuration in a browser: it keeps the configuration in step with the instance, applies
 * what the person changes, has each draft checked as it changes, and saves it, or takes the file, when asked, then
 * says so. An instance that has no configuration yet is set up step by step, from a first draft.
 *
 * @param props - The name of the project, where the console is, and what is told once a change, or the file, became the revision in force.
 * @returns The screen.
 */
export function ConfigurationPage({ project, route, onSaved }: { readonly project: string; readonly route: Route; readonly onSaved?: () => void }): ReactNode {
  const { state, dispatch, sync, controls } = useConfigurationEditor();
  const [step, setStep] = useState(0);
  const { draft, saved } = state;
  const edit = usePanelControls(controls, route, saved, true);
  const [prompts, setPrompts] = useState<ReadPrompts>();
  const [rules, setRules] = useState<ReadRules>();
  useEffect(() => {
    // The prompts the code writes, and the rules of its charter, do not change while the instance runs: they are read once.
    api.agentPrompts().then(setPrompts, () => setPrompts("failed"));
    api.charterRules().then(setRules, () => setRules("failed"));
  }, []);
  useEffect(() => {
    if (saved !== undefined) onSaved?.();
  }, [saved, onSaved]);
  // A part the head of the screen leads to comes into sight once the screen shows it.
  const part = route.query["part"];
  const shown = draft !== undefined;
  useEffect(() => {
    if (shown && part !== undefined) document.getElementById(`config-${part}`)?.scrollIntoView({ block: "start" });
  }, [shown, part]);
  // An instance with neither a revision nor a file starts from a first draft, which the setting up shows.
  const unset = state.view !== undefined && state.view.revision === undefined && state.view.file === "missing";
  useEffect(() => {
    // The configuration speaks the language the person sets it up in, which the console keeps speaking afterwards.
    if (unset) dispatch({ type: "begin", document: { ...FIRST_DRAFT, language: locale() } });
  }, [dispatch, unset]);
  useEffect(() => {
    if (unset) sync.readRepository();
  }, [sync, unset]);
  if (state.view?.revision === undefined && draft !== undefined)
    return (
      <FirstUse
        project={project}
        state={state}
        controls={controls}
        step={FIRST_USE_STEPS[step]!}
        onBack={() => setStep(step - 1)}
        onNext={() => setStep(step + 1)}
      />
    );
  return <ConfigurationScreen project={project} route={route} state={state} controls={edit} prompts={prompts} rules={rules} />;
}
