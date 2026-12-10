import type { FormEvent, ReactNode } from "react";
import type { DesignatedElement, Designation, ForbiddenArea } from "@open-qa-stack/domain/sessions";
import { t } from "../i18n/i18n.ts";
import { SidePanel } from "../ui/side-panel.tsx";

/** What an area covers: the element on the pages of a path, the element on every page, or the pages of a path whole. */
type Reach = "element-page" | "element" | "page";

/** What the person does in the panel of what the agents are forbidden. */
export interface ForbiddenControls {
  /** Adds an area to those of the application. */
  readonly add: (area: ForbiddenArea) => void;
  /** Takes away the area of a rank among those of the application. */
  readonly remove: (index: number) => void;
}

/** What the panel of what the agents are forbidden is drawn from. */
export interface ForbiddenPanelProps {
  /** The link that closes it. */
  readonly close: string;
  /** The environment of the browser, to which an area may be kept. */
  readonly environment: string;
  /** The path of the page the browser shows. */
  readonly path: string;
  /** The areas the configuration in force gives the application; none while they are read. */
  readonly areas?: readonly ForbiddenArea[] | undefined;
  /** The element the person designated last, when they did. */
  readonly designation?: Designation | undefined;
  /** Whether a change is under way. */
  readonly pending?: boolean;
  /** Why the instance refused the last change, when it did. */
  readonly refusal?: string | undefined;
  readonly controls?: ForbiddenControls;
}

/** What a person reads of an element designated: its name, its label, its placeholder, its text, else its test id or its role. */
function elementName(element: DesignatedElement): string {
  if ("role" in element) return element.name ?? element.role;
  if ("label" in element) return element.label;
  if ("placeholder" in element) return element.placeholder;
  return "text" in element ? element.text : element.testId;
}

/** Where an area holds, as the list says it: its pages, and its environment when it is kept to one. */
function areaReach(area: ForbiddenArea): string {
  const pages = area.page === undefined ? t("browser.forbidden.everyPage") : area.page;
  return area.environment === undefined ? pages : `${pages} · ${area.environment}`;
}

/** The form that forbids the agents the element designated, or the page shown. */
function AreaForm({ environment, path, designation, pending, controls }: Omit<ForbiddenPanelProps, "close" | "areas" | "refusal">): ReactNode {
  const element = designation?.element;
  const submit = (event: FormEvent<HTMLFormElement>): void => {
    event.preventDefault();
    const field = (name: string) => event.currentTarget.elements.namedItem(name) as HTMLInputElement;
    const reach = (element === undefined ? "page" : field("reach").value) as Reach;
    controls?.add({
      name: field("name").value.trim(),
      ...(reach === "element" ? {} : { page: field("page").value.trim() }),
      ...(reach === "page" || element === undefined ? {} : { element }),
      ...(field("environment").checked ? { environment } : {}),
    });
  };
  return (
    <form id="forbid" className="forbidden-form" onSubmit={submit}>
      {element === undefined ? (
        <p className="small muted">{designation === undefined ? t("browser.forbidden.designate") : t("browser.forbidden.unlocated")}</p>
      ) : (
        <>
          <p className="small">
            {t("browser.forbidden.designated")} <code className="mono">{designation!.code}</code>
          </p>
          <label>
            {t("browser.forbidden.reach")}
            <select name="reach" defaultValue="element-page">
              <option value="element-page">{t("browser.forbidden.reaches.elementPage")}</option>
              <option value="element">{t("browser.forbidden.reaches.element")}</option>
              <option value="page">{t("browser.forbidden.reaches.page")}</option>
            </select>
          </label>
        </>
      )}
      <label>
        {t("browser.forbidden.name")}
        <input name="name" required defaultValue={element === undefined ? path : elementName(element)} />
      </label>
      <label>
        {t("browser.forbidden.page")}
        <input name="page" className="mono" required pattern="/.*" defaultValue={path} />
        <small className="muted">{t("browser.forbidden.pageHint")}</small>
      </label>
      <label className="check">
        <input type="checkbox" name="environment" />
        {t("browser.forbidden.only", { environment })}
      </label>
      <button type="submit" className="btn primary" disabled={controls === undefined || pending === true}>
        {t("browser.forbidden.add")}
      </button>
    </form>
  );
}

/**
 * The panel of what the people of the project forbid the agents in the application of a browser: the element the person
 * designated, or the page shown, to forbid, and the areas forbidden, each to take away.
 *
 * @param props - The areas, the element designated, and what the person does.
 * @returns The panel.
 */
export function ForbiddenPanel({ close, environment, path, areas, designation, pending, refusal, controls }: ForbiddenPanelProps): ReactNode {
  return (
    <SidePanel id="forbidden-title" title={t("browser.forbidden.title")} close={close}>
      <p className="small muted">{t("browser.forbidden.lead")}</p>
      <AreaForm environment={environment} path={path} designation={designation} pending={pending === true} {...(controls === undefined ? {} : { controls })} />
      {refusal !== undefined && (
        <p className="browser-refusal small" role="alert">
          {refusal}
        </p>
      )}
      <h3>{t("browser.forbidden.listed")}</h3>
      {areas === undefined ? (
        <p className="small muted" role="status">
          {t("browser.forbidden.reading")}
        </p>
      ) : areas.length === 0 ? (
        <p className="small muted">{t("browser.forbidden.none")}</p>
      ) : (
        <ul className="forbidden-list">
          {areas.map((area, index) => (
            <li key={`${index}-${area.name}`}>
              <div>
                <strong>{area.name}</strong>
                <span className="small muted">{areaReach(area)}</span>
                {area.element !== undefined && <code className="mono small">{elementName(area.element)}</code>}
              </div>
              <button type="button" className="btn sm" disabled={controls === undefined || pending === true} onClick={() => controls?.remove(index)}>
                {t("browser.forbidden.remove")}
              </button>
            </li>
          ))}
        </ul>
      )}
    </SidePanel>
  );
}
