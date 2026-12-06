import { locale, t } from "./i18n.ts";

/** Writes a count of a unit of time in the language of the console, such as `3 min` or `1,5 s`. */
function unit(unit: "millisecond" | "second" | "minute", value: number, options: Intl.NumberFormatOptions = {}): string {
  return new Intl.NumberFormat(locale(), { style: "unit", unit, unitDisplay: "short", ...options }).format(value);
}

/**
 * Writes a duration as a person reads it.
 *
 * @param milliseconds - The duration.
 * @returns It in seconds under a minute, in minutes and seconds beyond, such as `1 min 05 s`.
 */
export function durationText(milliseconds: number): string {
  const seconds = Math.round(milliseconds / 1000);
  if (seconds < 60) return unit("second", seconds);
  return `${unit("minute", Math.floor(seconds / 60))} ${unit("second", seconds % 60, { minimumIntegerDigits: 2 })}`;
}

/**
 * Writes how long an action took.
 *
 * @param milliseconds - The duration.
 * @returns It in milliseconds under a second, in seconds with a decimal under a minute, as a duration beyond.
 */
export function elapsedText(milliseconds: number): string {
  if (milliseconds < 1000) return unit("millisecond", Math.round(milliseconds));
  return milliseconds < 60_000 ? unit("second", milliseconds / 1000, { minimumFractionDigits: 1, maximumFractionDigits: 1 }) : durationText(milliseconds);
}

/**
 * Writes a moment to the second, in the time zone of the browser, as the thread of a session tells it.
 *
 * @param iso - The moment, in ISO 8601.
 * @returns Its day and its time, such as `15 nov. 2026, 14:44:06`.
 */
export function momentText(iso: string): string {
  return new Intl.DateTimeFormat(locale(), { dateStyle: "medium", timeStyle: "medium" }).format(new Date(iso));
}

/**
 * Writes the time of a moment to the second, in the time zone of the browser, as the thread of a session tells each of its steps.
 *
 * @param iso - The moment, in ISO 8601.
 * @returns Its time, such as `14:44:06`.
 */
export function clockText(iso: string): string {
  return new Intl.DateTimeFormat(locale(), { timeStyle: "medium" }).format(new Date(iso));
}

/**
 * Writes the time of a moment to the minute, in the time zone of the browser, as the phases of a session tell when they ran.
 *
 * @param iso - The moment, in ISO 8601.
 * @returns Its hour and its minute, such as `14:44`.
 */
export function hourText(iso: string): string {
  return new Intl.DateTimeFormat(locale(), { timeStyle: "short" }).format(new Date(iso));
}

/**
 * Writes the day of a moment, short, in the time zone of the browser, as the thread of a session tells its times.
 *
 * @param iso - The moment, in ISO 8601.
 * @returns Its day and its month abbreviated, such as `19 nov.`.
 */
export function dayText(iso: string): string {
  return new Intl.DateTimeFormat(locale(), { day: "numeric", month: "short" }).format(new Date(iso));
}

/**
 * Writes a day of the calendar for the person, the same wherever they are.
 *
 * @param day - The day, in ISO 8601, such as `2026-12-01`.
 * @param now - The moment of writing, whose year goes without saying; the moment of the call by default.
 * @returns It with its month abbreviated, and its year when it is not that of the moment of writing, such as `1 déc.` or `1 déc. 2025`.
 */
export function calendarText(day: string, now: Date = new Date()): string {
  const date = new Date(day);
  const year = date.getUTCFullYear() === now.getFullYear() ? {} : { year: "numeric" as const };
  return new Intl.DateTimeFormat(locale(), { day: "numeric", month: "short", timeZone: "UTC", ...year }).format(date);
}

/**
 * Writes a date for the person, to the minute, in the time zone of the browser: its day and its month abbreviated, the
 * year only when it is not that of the moment of writing, then its time.
 *
 * @param iso - The date, in ISO 8601.
 * @param now - The moment of writing, whose year goes without saying; the moment of the call by default.
 * @returns Such as `19 nov. à 02:16`, or `19 nov. 2025 à 02:16` a year before.
 */
export function dateText(iso: string, now: Date = new Date()): string {
  const date = new Date(iso);
  const day = new Intl.DateTimeFormat(locale(), {
    day: "numeric",
    month: "short",
    ...(date.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  }).format(date);
  return t("dates.at", { day, time: hourText(iso) });
}

/**
 * Writes a count as a person reads it, its thousands apart.
 *
 * @param count - The count.
 * @returns It in the language of the console, such as `1 084`.
 */
export function countText(count: number): string {
  return new Intl.NumberFormat(locale()).format(count);
}

/**
 * Writes a size as a person reads it, in decimal units: a byte, a kilobyte of a thousand bytes, a megabyte of a
 * million.
 *
 * @param bytes - The size, in bytes.
 * @returns It in bytes, the unit written whole, under a thousand, in kilobytes under a million, in megabytes beyond, to a decimal at most.
 */
export function sizeText(bytes: number): string {
  const [value, size] = bytes < 1000 ? [bytes, "byte"] : bytes < 1_000_000 ? [bytes / 1000, "kilobyte"] : [bytes / 1_000_000, "megabyte"];
  // A count of bytes is written whole, the short name of the unit being the same in the singular and the plural.
  return new Intl.NumberFormat(locale(), { style: "unit", unit: size, unitDisplay: size === "byte" ? "long" : "short", maximumFractionDigits: 1 }).format(
    value,
  );
}
