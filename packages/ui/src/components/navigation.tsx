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
}

/**
 * Filters of a list, side by side: the one in force is filled with ink. Each is a link, so that every view of a list
 * has its address.
 *
 * @param props - The filters and what they choose.
 * @returns The filters.
 */
export function Filters({ items, label, children }: FiltersProps): ReactNode {
  return (
    <nav className="oq-filters" aria-label={label}>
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

/** What a filter that is on or off needs. */
export interface FilterToggleProps {
  readonly label: ReactNode;
  /** Whether it narrows the list now. */
  readonly pressed: boolean;
  /** What pressing does, given whether it is to be on. */
  readonly onChange: (pressed: boolean) => void;
}

/**
 * A filter that is on or off, such as keeping only what is chosen: a button pressed or not, filled with ink while on.
 *
 * @param props - What it keeps, whether it is on, and what pressing does.
 * @returns The filter.
 */
export function FilterToggle({ label, pressed, onChange }: FilterToggleProps): ReactNode {
  return (
    <button type="button" className="oq-filter" aria-pressed={pressed} onClick={() => onChange(!pressed)}>
      {label}
    </button>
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
  /** Where it stands: done, the one being taken, or to come. */
  readonly state: "done" | "current" | "todo";
}

/** What a procedure needs. */
export interface StepsProps {
  readonly steps: readonly Step[];
  readonly label: string;
  /** Whether the steps run across, as the head of an assistant, down, as a note, or side by side as tiles, as the empty page of what they make. */
  readonly direction?: "across" | "down" | "tiles";
}

/**
 * The steps of a procedure, numbered, the current one in the primary colour.
 *
 * @param props - The steps, what they are, and which way they run.
 * @returns The steps.
 */
export function Steps({ steps, label, direction = "down" }: StepsProps): ReactNode {
  return (
    <ol className={`oq-steps oq-steps-${direction}`} aria-label={label}>
      {steps.map(({ title, description, state }, rank) => (
        <li key={rank} className={`oq-step oq-step-${state}`} {...(state === "current" ? { "aria-current": "step" } : {})}>
          <span className="oq-step-number">{rank + 1}</span>
          <span className="oq-step-text">
            <span className="oq-step-title">{title}</span>
            {description !== undefined && <span className="oq-step-description">{description}</span>}
          </span>
        </li>
      ))}
    </ol>
  );
}
