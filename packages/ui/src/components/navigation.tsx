import type { ReactNode } from "react";
import { Icon } from "../foundations/icon.tsx";

/** A filter of a list, which is an address: choosing it leads there. */
export interface FilterItem {
  readonly label: ReactNode;
  /** How many the filter keeps, shown after its label. */
  readonly count?: number;
  readonly href: string;
  /** Whether it is the filter in force. */
  readonly current?: boolean;
}

/** What a row of filters needs. */
export interface FiltersProps {
  readonly items: readonly FilterItem[];
  /** What the filters choose, for assistive technologies. */
  readonly label: string;
  /** What narrows the list further, after a rule: lists of choices drawn as filters. */
  readonly children?: ReactNode;
  /** How they are drawn: chips side by side, or segments of one control, as the views of a tree. */
  readonly look?: "chips" | "segmented";
}

/**
 * Filters of a list, side by side: the one in force is filled with ink. Each is a link, so that every view of a list
 * has its address. Drawn as segments, they are the few views of a pane, the one in force raised on the others.
 *
 * @param props - The filters, what they choose, and how they are drawn.
 * @returns The filters.
 */
export function Filters({ items, label, look = "chips", children }: FiltersProps): ReactNode {
  return (
    <nav className={look === "segmented" ? "oq-filters oq-filters-segmented" : "oq-filters"} aria-label={label}>
      {items.map(({ label: name, count, href, current = false }, rank) => (
        <a key={rank} className="oq-filter" href={href} {...(current ? { "aria-current": "true" } : {})}>
          {name}
          {count !== undefined && <span className="oq-filter-count">{count}</span>}
        </a>
      ))}
      {children !== undefined && (
        <>
          <span className="oq-filters-rule" aria-hidden="true" />
          {children}
        </>
      )}
    </nav>
  );
}

/** What a filter that chooses among many needs. */
export interface FilterSelectProps {
  /** What it chooses, for assistive technologies, as its first choice already says it to the eye. */
  readonly label: string;
  /** Its choices, the first one keeping every item. */
  readonly choices: readonly { readonly value: string; readonly label: string }[];
  /** The choice in force. */
  readonly value: string;
  /** What choosing does. */
  readonly onChange: (value: string) => void;
}

/**
 * A filter that chooses among more values than a row holds, such as an origin or a period: the native list of the
 * browser, drawn as a filter that names its choice and ends on a chevron. Once it narrows the list, its first choice
 * left, it is filled with ink as a filter in force.
 *
 * @param props - What it chooses, its choices, the one in force and what choosing does.
 * @returns The filter.
 */
export function FilterSelect({ label, choices, value, onChange }: FilterSelectProps): ReactNode {
  return (
    <span className={value === choices[0]?.value ? "oq-filter oq-filter-select" : "oq-filter oq-filter-select oq-filter-on"}>
      <select aria-label={label} value={value} onChange={(event) => onChange(event.currentTarget.value)}>
        {choices.map((choice) => (
          <option key={choice.value} value={choice.value}>
            {choice.label}
          </option>
        ))}
      </select>
      <Icon name="chevron" size={12} />
    </span>
  );
}

/** A switch of what a view shows, or of what narrows a list: an address to follow, or a change to make where it stands. */
export type ToggleItem = {
  readonly label: ReactNode;
  /** Whether what it shows, or narrows to, is in force. */
  readonly on: boolean;
} & ({ readonly href: string; readonly onToggle?: undefined } | { readonly href?: undefined; readonly onToggle: (on: boolean) => void });

/** What a row of switches needs. */
export interface TogglesProps {
  readonly items: readonly ToggleItem[];
  /** What the switches show, for assistive technologies. */
  readonly label: string;
}

/**
 * Switches of what a view shows besides its content, or of what narrows a list, side by side and each on its own,
 * drawn as filters: the one on is filled with ink. One that is an address is a link, so that the view has its address;
 * one that changes a choice where it stands, such as keeping only what is chosen, is a button.
 *
 * @param props - The switches and what they show.
 * @returns The switches.
 */
export function Toggles({ items, label }: TogglesProps): ReactNode {
  return (
    <span className="oq-filters" role="group" aria-label={label}>
      {items.map((item, rank) =>
        item.href === undefined ? (
          <button key={rank} type="button" className="oq-filter oq-filter-sm" role="switch" aria-checked={item.on} onClick={() => item.onToggle(!item.on)}>
            {item.label}
          </button>
        ) : (
          <a key={rank} className="oq-filter oq-filter-sm" href={item.href} role="switch" aria-checked={item.on}>
            {item.label}
          </a>
        ),
      )}
    </span>
  );
}

/** What a row of tabs needs. */
export interface TabsProps {
  readonly items: readonly FilterItem[];
  readonly label: string;
}

/**
 * The views of a page, as tabs underlined when current. Each is a link: a view is an address.
 *
 * @param props - The views and what they are.
 * @returns The tabs.
 */
export function Tabs({ items, label }: TabsProps): ReactNode {
  return (
    <nav className="oq-tabs" aria-label={label}>
      {items.map(({ label: name, count, href, current = false }, rank) => (
        <a key={rank} className="oq-tab" href={href} {...(current ? { "aria-current": "page" } : {})}>
          {name}
          {count !== undefined && <span className="oq-tab-count">{count}</span>}
        </a>
      ))}
    </nav>
  );
}

/** What a choice among a few, drawn as segments, needs. */
export interface SegmentedProps {
  /** The group of the choices. */
  readonly name: string;
  readonly label: string;
  readonly choices: readonly { readonly value: string; readonly label: ReactNode }[];
  readonly defaultValue?: string;
}

/**
 * A choice among two to four, side by side in one control, such as how a list is grouped.
 *
 * @param props - The choices and the one made.
 * @returns The control.
 */
export function Segmented({ name, label, choices, defaultValue }: SegmentedProps): ReactNode {
  return (
    <fieldset className="oq-segmented">
      <legend className="oq-visually-hidden">{label}</legend>
      {choices.map(({ value, label: words }) => (
        <label key={value} className="oq-segment">
          <input type="radio" name={name} value={value} defaultChecked={value === defaultValue} />
          <span>{words}</span>
        </label>
      ))}
    </fieldset>
  );
}

/** A step of a procedure. */
export interface Step {
  readonly title: ReactNode;
  readonly description?: ReactNode;
  /** What stands at its right end, such as the button that changes its text. */
  readonly trailing?: ReactNode;
  /** Where it stands: done, the one being taken, or to come; or, as the step of a test, the one it failed at. */
  readonly state: "done" | "current" | "todo" | "failed";
}

/** What a procedure needs. */
export interface StepsProps {
  readonly steps: readonly Step[];
  readonly label: string;
  /** Whether the steps run across, as the head of an assistant, down, as a note, or side by side on cards, as what a screen explains. */
  readonly direction?: "across" | "down" | "cards";
  /** Whether a line parts each step from the one above, as the steps of a test, each told on several lines. */
  readonly ruled?: boolean;
}

/**
 * The steps of a procedure, numbered, the current one in the primary colour.
 *
 * @param props - The steps, what they are, and which way they run.
 * @returns The steps.
 */
export function Steps({ steps, label, direction = "down", ruled = false }: StepsProps): ReactNode {
  return (
    <ol className={ruled ? `oq-steps oq-steps-${direction} oq-steps-ruled` : `oq-steps oq-steps-${direction}`} aria-label={label}>
      {steps.map(({ title, description, trailing, state }, rank) => (
        <li key={rank} className={`oq-step oq-step-${state}`} {...(state === "current" ? { "aria-current": "step" } : {})}>
          <span className="oq-step-number">{rank + 1}</span>
          <span className="oq-step-text">
            <span className="oq-step-title">{title}</span>
            {description !== undefined && <span className="oq-step-description">{description}</span>}
          </span>
          {trailing !== undefined && <span className="oq-step-trailing">{trailing}</span>}
        </li>
      ))}
    </ol>
  );
}
