import { useId, type ReactNode } from "react";

/** What a field needs: its label, what helps to fill it, and its control, given its identifier. */
export interface FieldProps {
  /** Its label. */
  readonly label: ReactNode;
  /** What helps to fill it, under the control. */
  readonly hint?: ReactNode;
  /** What is wrong with its value, which takes the place of the hint. */
  readonly error?: ReactNode;
  /** Its control, drawn with the identifier the label points to and the one of what describes it. */
  readonly children: (ids: { readonly id: string; readonly describedBy?: string }) => ReactNode;
}

/**
 * A labelled control: the label points to the control, and the hint or the error describes it.
 *
 * @param props - The label, the hint or the error, and the control.
 * @returns The field.
 */
export function Field({ label, hint, error, children }: FieldProps): ReactNode {
  const id = useId();
  const note = error ?? hint;
  const describedBy = note === undefined ? undefined : `${id}-note`;
  return (
    <div className={error === undefined ? "oq-field" : "oq-field oq-field-invalid"}>
      <label className="oq-field-label" htmlFor={id}>
        {label}
      </label>
      {children(describedBy === undefined ? { id } : { id, describedBy })}
      {note !== undefined && (
        <span className="oq-field-note" id={describedBy}>
          {note}
        </span>
      )}
    </div>
  );
}

/** What every control of a field takes. */
interface ControlProps {
  /** Its identifier, which the label points to. */
  readonly id?: string;
  /** The identifier of what describes it. */
  readonly describedBy?: string;
  /** Its name, in the form. */
  readonly name?: string;
  /** Whether it cannot be changed now. */
  readonly disabled?: boolean;
  /** What it is, for a control that stands without a field, such as the search of a list. */
  readonly label?: string;
}

/** What a text input needs. */
export interface TextInputProps extends ControlProps {
  /** Its value, when the form is drawn. */
  readonly defaultValue?: string;
  /** What it shows while empty. */
  readonly placeholder?: string;
  /** Whether its value is code, an address or a name, set in the monospaced face. */
  readonly code?: boolean;
  /** The kind of text it takes. */
  readonly type?: "text" | "search" | "url" | "email" | "time" | "date";
  /** Whether the form cannot be sent while it is empty. */
  readonly required?: boolean;
  /** The most characters it takes. */
  readonly maxLength?: number;
}

/** The attributes every control shares. */
function controlAttributes({ id, describedBy, name, disabled = false }: ControlProps): Record<string, unknown> {
  return {
    ...(id === undefined ? {} : { id }),
    ...(describedBy === undefined ? {} : { "aria-describedby": describedBy }),
    ...(name === undefined ? {} : { name }),
    disabled,
  };
}

/**
 * A line of text.
 *
 * @param props - Its value, its placeholder, its kind and what it takes.
 * @returns The input.
 */
export function TextInput({ defaultValue, placeholder, code = false, type = "text", required = false, maxLength, ...control }: TextInputProps): ReactNode {
  return (
    <input
      className={code ? "oq-input oq-input-code" : "oq-input"}
      type={type}
      required={required}
      {...(maxLength === undefined ? {} : { maxLength })}
      {...(defaultValue === undefined ? {} : { defaultValue })}
      {...(placeholder === undefined ? {} : { placeholder })}
      {...controlAttributes(control)}
    />
  );
}

/** What a text area needs. */
export interface TextAreaProps extends ControlProps {
  readonly defaultValue?: string;
  readonly placeholder?: string;
  /** How many lines it shows. */
  readonly rows?: number;
  /** The most characters it takes. */
  readonly maxLength?: number;
}

/**
 * Lines of text, such as a request to the agents or a description.
 *
 * @param props - Its value, its placeholder, its height and how much it takes.
 * @returns The text area.
 */
export function TextArea({ defaultValue, placeholder, rows = 4, maxLength, ...control }: TextAreaProps): ReactNode {
  return (
    <textarea
      className="oq-input oq-textarea"
      rows={rows}
      {...(maxLength === undefined ? {} : { maxLength })}
      {...(defaultValue === undefined ? {} : { defaultValue })}
      {...(placeholder === undefined ? {} : { placeholder })}
      {...controlAttributes(control)}
    />
  );
}

/** A choice of a select. */
export interface Choice {
  readonly value: string;
  readonly label: string;
}

/** What a select needs. */
export interface SelectProps extends ControlProps {
  /** Its choices. */
  readonly choices: readonly Choice[];
  /** The choice made when the form is drawn. */
  readonly defaultValue?: string;
}

/**
 * A choice among a few, in the native list of the browser.
 *
 * @param props - The choices and the one made.
 * @returns The select.
 */
export function Select({ choices, defaultValue, ...control }: SelectProps): ReactNode {
  return (
    <span className="oq-select">
      <select className="oq-input" {...(defaultValue === undefined ? {} : { defaultValue })} {...controlAttributes(control)}>
        {choices.map(({ value, label }) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </span>
  );
}

/** What a box to tick needs. */
export interface CheckboxProps {
  /** Its label. */
  readonly label: ReactNode;
  /** What says more under the label. */
  readonly description?: ReactNode;
  /** Whether it is ticked when the form is drawn. */
  readonly defaultChecked?: boolean;
  readonly name?: string;
  readonly value?: string;
  readonly disabled?: boolean;
}

/**
 * A box to tick, with its label beside it, the whole of which is pressed.
 *
 * @param props - The label, the description and the state.
 * @returns The box.
 */
export function Checkbox({ label, description, defaultChecked = false, name, value, disabled = false }: CheckboxProps): ReactNode {
  return (
    <label className="oq-check">
      <input
        type="checkbox"
        defaultChecked={defaultChecked}
        disabled={disabled}
        {...(name === undefined ? {} : { name })}
        {...(value === undefined ? {} : { value })}
      />
      <span className="oq-check-text">
        <span className="oq-check-label">{label}</span>
        {description !== undefined && <span className="oq-check-description">{description}</span>}
      </span>
    </label>
  );
}

/** What a card to choose needs. */
export interface RadioCardProps {
  /** The group it belongs to, one choice of which is made. */
  readonly name: string;
  readonly value: string;
  readonly label: ReactNode;
  readonly description?: ReactNode;
  readonly defaultChecked?: boolean;
  /** Whether it is a short choice among a row of them, such as a severity: its words centred, without the round it is pressed by. */
  readonly compact?: boolean;
}

/**
 * One choice of a group, drawn as a card: the choice made is framed in the primary colour. A compact one centres its
 * words and hides its round, which still takes the focus and is framed then.
 *
 * @param props - The group, the value, the label, the description and whether it is compact.
 * @returns The card.
 */
export function RadioCard({ name, value, label, description, defaultChecked = false, compact = false }: RadioCardProps): ReactNode {
  return (
    <label className={compact ? "oq-radio-card oq-radio-card-compact" : "oq-radio-card"}>
      <input type="radio" name={name} value={value} defaultChecked={defaultChecked} />
      <span className="oq-check-text">
        <span className="oq-check-label">{label}</span>
        {description !== undefined && <span className="oq-check-description">{description}</span>}
      </span>
    </label>
  );
}
