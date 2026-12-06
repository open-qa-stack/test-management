import assert from "node:assert/strict";
import { describe, it } from "vitest";
import { calendarText, dateText, dayText, durationText, elapsedText, momentText, sizeText } from "../../src/i18n/formats.ts";
import { speaking } from "./in-language.ts";

/** A text with its spaces folded, the no-break ones a language writes between a number and its unit included. */
const folded = (text: string): string => text.replace(/\s/g, " ");

const inEnglish = speaking("en");

describe("the duration of a session", () => {
  it("is written in seconds under a minute, rounded", () => {
    assert.deepEqual([0, 499, 1500, 59_499].map(durationText).map(folded), ["0 s", "0 s", "2 s", "59 s"]);
  });

  it("is written in minutes and seconds from a minute on, the seconds on two digits", () => {
    assert.deepEqual([59_500, 65_000, 113_600, 3_600_000].map(durationText).map(folded), ["1 min 00 s", "1 min 05 s", "1 min 54 s", "60 min 00 s"]);
  });

  it("is written in the units of English in English", async () => {
    await inEnglish();
    assert.deepEqual([42_000, 65_000].map(durationText).map(folded), ["42 sec", "1 min 05 sec"]);
  });
});

describe("the time an action took", () => {
  it("is written in milliseconds under a second, rounded", () => {
    assert.deepEqual([0, 40.4, 999].map(elapsedText).map(folded), ["0 ms", "40 ms", "999 ms"]);
  });

  it("is written in seconds with a decimal under a minute, and as a duration beyond", () => {
    assert.deepEqual([1000, 1250, 59_940, 60_000, 113_600].map(elapsedText).map(folded), ["1,0 s", "1,3 s", "59,9 s", "1 min 00 s", "1 min 54 s"]);
  });

  it("writes its decimal as English does in English", async () => {
    await inEnglish();
    assert.equal(folded(elapsedText(1250)), "1.3 sec");
  });
});

/**
 * Runs a check in a time zone, as the browser of a person in it would, then gives the tests back their own.
 *
 * @param zone - The time zone, such as `Europe/Paris`.
 * @param check - The check.
 */
async function inZone(zone: string, check: () => void | Promise<void>): Promise<void> {
  const before = process.env["TZ"];
  process.env["TZ"] = zone;
  try {
    await check();
  } finally {
    process.env["TZ"] = before;
  }
}

describe("a moment of a session", () => {
  it("is written as its day and its time, in the time zone of the browser, as each language writes them", async () => {
    assert.equal(momentText("2026-11-15T14:44:06.348Z"), "15 nov. 2026, 14:44:06");
    await inZone("Europe/Paris", () => assert.equal(momentText("2026-11-15T14:44:06.348Z"), "15 nov. 2026, 15:44:06"));
    await inEnglish();
    assert.equal(folded(momentText("2026-11-15T14:44:06.348Z")), "Nov 15, 2026, 2:44:06 PM");
  });
});

describe("the day of a session", () => {
  it("is written short, its month abbreviated, in the time zone of the browser", async () => {
    assert.equal(dayText("2026-11-19T23:30:00.000Z"), "19 nov.");
    await inZone("Europe/Paris", () => assert.equal(dayText("2026-11-19T23:30:00.000Z"), "20 nov."));
    await inEnglish();
    assert.equal(dayText("2026-11-19T23:30:00.000Z"), "Nov 19");
  });
});

describe("a date of the console", () => {
  it("is written to the minute, its month abbreviated, its year only when it is not that of the moment of writing, as each language writes it", async () => {
    const now = new Date("2026-12-06T12:00:00.000Z");
    assert.match(folded(dateText("2026-11-18T09:12:00.000Z", now)), /^18 nov\. à \d\d:\d\d$/);
    assert.match(folded(dateText("2025-11-18T09:12:00.000Z", now)), /^18 nov\. 2025 à \d\d:\d\d$/);
    await inEnglish();
    assert.match(folded(dateText("2026-11-18T09:12:00.000Z", now)), /^Nov 18 at \d{1,2}:\d\d [AP]M$/);
    assert.match(folded(dateText("2025-11-18T09:12:00.000Z", now)), /^Nov 18, 2025 at \d{1,2}:\d\d [AP]M$/);
  });
});

describe("a day of the calendar", () => {
  it("is written with its month abbreviated, its year only when it is not that of the moment of writing", () => {
    const now = new Date("2026-12-06T12:00:00.000Z");
    assert.equal(folded(calendarText("2026-12-01", now)), "1 déc.");
    assert.equal(folded(calendarText("2025-12-01", now)), "1 déc. 2025");
  });
});

describe("a size", () => {
  it("is written in bytes under a thousand, in kilobytes under a million, in megabytes beyond, to a decimal at most", () => {
    assert.deepEqual(
      [0, 999, 1000, 1250, 999_949, 1_000_000, 2_340_000].map((bytes) => folded(sizeText(bytes))),
      ["0 octet", "999 octets", "1 ko", "1,3 ko", "999,9 ko", "1 Mo", "2,3 Mo"],
    );
  });
});
