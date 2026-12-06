import type { ReactNode } from "react";
import { Icon, type IconName } from "../foundations/icon.tsx";

/** What a button does on its screen: the one action it leads to, another, a quiet one, or one that destroys. */
export type ButtonVariant = "primary" | "secondary" | "ghost" | "danger";

/** What every button needs, whether it acts or leads somewhere. */
interface ButtonBase {
  /** What it does on its screen; secondary by default. */
  readonly variant?: ButtonVariant;
  /** Its height: the height of a control, or the smaller one of a row. */
  readonly size?: "md" | "sm";
  /** The icon before its label. */
  readonly icon?: IconName;
  /** The icon after its label, such as an arrow for what leads elsewhere. */
  readonly iconEnd?: IconName;
  /** Whether it takes the width of what holds it. */
  readonly block?: boolean;
  /** Its identifier, for the page to give it the focus. */
  readonly id?: string;
  /** Its label. */
  readonly children: ReactNode;
}

/** A button that acts. */
export interface ActionButtonProps extends ButtonBase {
  readonly href?: undefined;
  /** The kind of the button in a form; a plain button by default. */
  readonly type?: "button" | "submit" | "reset";
  /** The identifier of the form it submits, when it stands outside it, as at the foot of a panel. */
  readonly form?: string;
  /** Whether it cannot be pressed now. */
  readonly disabled?: boolean;
  /** What it does when pressed. */
  readonly onClick?: () => void;
}

/** A button that leads somewhere: a link drawn as a button. */
export interface LinkButtonProps extends ButtonBase {
  /** Where it leads. */
  readonly href: string;
  /** Whether it opens in a new tab, as a view opened in full does. */
  readonly newTab?: boolean;
}

/** What a button needs. */
export type ButtonProps = ActionButtonProps | LinkButtonProps;

/** The classes of a button. */
function classOf({ variant = "secondary", size = "md", block = false }: ButtonBase): string {
  return ["oq-button", `oq-button-${variant}`, size === "sm" ? "oq-button-sm" : "", block ? "oq-button-block" : ""].filter((part) => part !== "").join(" ");
}

/** The label of a button, between its icons. */
function Label({ icon, iconEnd, children }: ButtonBase): ReactNode {
  return (
    <>
      {icon !== undefined && <Icon name={icon} />}
      <span className="oq-button-label">{children}</span>
      {iconEnd !== undefined && <Icon name={iconEnd} />}
    </>
  );
}

/**
 * A button: one variant per role on the screen, so that the one primary action stands out and nothing else does.
 * Given an `href`, it is a link, and opens a new tab when asked.
 *
 * @param props - Its variant, its size, its icons, its label, and what it does or where it leads.
 * @returns The button.
 */
export function Button(props: ButtonProps): ReactNode {
  if (props.href !== undefined) {
    const { href, newTab = false } = props;
    return (
      <a
        className={classOf(props)}
        href={href}
        {...(props.id === undefined ? {} : { id: props.id })}
        {...(newTab ? { target: "_blank", rel: "noreferrer" } : {})}
      >
        <Label {...props} />
      </a>
    );
  }
  const { type = "button", form, disabled = false, onClick } = props;
  return (
    <button
      className={classOf(props)}
      type={type}
      {...(form === undefined ? {} : { form })}
      disabled={disabled}
      {...(props.id === undefined ? {} : { id: props.id })}
      {...(onClick === undefined ? {} : { onClick })}
    >
      <Label {...props} />
    </button>
  );
}

/** What a button with an icon alone needs. */
export interface IconButtonProps {
  /** Its icon. */
  readonly icon: IconName;
  /** What it does, which assistive technologies read and a pointer shows. */
  readonly label: string;
  /** What it does when pressed. */
  readonly onClick?: () => void;
  /** Where it leads, when it is a link rather than an action. */
  readonly href?: string;
  /** Whether the place it leads to opens in a new tab. */
  readonly newTab?: boolean;
  /** Whether it stands on its own, with the look of a secondary button, rather than quiet in a bar. */
  readonly framed?: boolean;
  /** Whether it is the one action of what holds it, in the primary colour, as the button that sends a message. */
  readonly primary?: boolean;
  /** The kind of the button in a form; a plain button by default. */
  readonly type?: "button" | "submit";
  /** Whether it cannot be pressed now. */
  readonly disabled?: boolean;
}

/**
 * A square button drawn with its icon alone, named for assistive technologies by its label: quiet in a bar, framed
 * on its own, or in the primary colour as the one action of what holds it. Given an address, it is a link drawn the same.
 *
 * @param props - The icon, the label, its look, and what it does or where it leads.
 * @returns The button.
 */
export function IconButton({
  icon,
  label,
  onClick,
  href,
  newTab = false,
  framed = false,
  primary = false,
  type = "button",
  disabled = false,
}: IconButtonProps): ReactNode {
  const className = `oq-icon-button${primary ? " oq-icon-button-primary" : framed ? " oq-icon-button-framed" : ""}`;
  if (href !== undefined)
    return (
      <a className={className} href={href} aria-label={label} title={label} {...(newTab ? { target: "_blank", rel: "noreferrer" } : {})}>
        <Icon name={icon} />
      </a>
    );
  return (
    <button className={className} type={type} disabled={disabled} aria-label={label} title={label} {...(onClick === undefined ? {} : { onClick })}>
      <Icon name={icon} />
    </button>
  );
}
