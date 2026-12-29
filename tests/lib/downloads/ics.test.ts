import { describe, expect, it } from "vitest";

import { AspectType } from "@/lib/astrology/aspects";
import { Body } from "@/lib/astrology/bodies";
import {
  buildCalendar,
  describeTransit,
  findCalendarEvents,
} from "@/lib/downloads/ics";

import { TRANSITS } from "../../fixtures/chart";

const TIME_ZONE = "America/Toronto";
const NOW = new Date("2026-11-13T20:10:00Z");

const [SQUARE] = TRANSITS.aspects;

/** A transit that turns retrograde, exact three times in one pass. */
const RETURNING = {
  ...SQUARE,
  first: Body.Sun,
  second: Body.Saturn,
  type: AspectType.Opposition,
  timing: {
    entersOrb: new Date("2026-01-10T00:00:00Z"),
    exact: [
      new Date("2026-03-01T12:00:00Z"),
      new Date("2026-07-20T12:00:00Z"),
      new Date("2026-10-02T03:30:00Z"),
    ],
    leavesOrb: new Date("2026-12-01T00:00:00Z"),
  },
};

/** One that turns back before it's exact. */
const TURNING = {
  ...SQUARE,
  first: Body.Moon,
  second: Body.Jupiter,
  timing: { ...SQUARE.timing, exact: [] },
};

/** Unfolds and splits a file into its lines. */
function parseLines(calendar: string): string[] {
  return calendar.replaceAll("\r\n ", "").split("\r\n");
}

describe("describeTransit", () => {
  it("names the transiting planet first, then the natal one", () => {
    expect(describeTransit(SQUARE)).toBe("Sun square natal Mars");
  });

  it("counts the passes of a transit that's exact more than once", () => {
    expect(describeTransit(RETURNING, 1, 3)).toBe(
      "Saturn opposition natal Sun (2 of 3)",
    );
  });
});

describe("findCalendarEvents", () => {
  it("puts each exact transit on its day, on the visitor's calendar", () => {
    const [event] = findCalendarEvents(TRANSITS, TIME_ZONE);

    expect(event).toMatchObject({
      summary: "Sun square natal Mars",
      date: { year: 2026, month: 11, day: 15 },
    });
    // Intl may space the range with thin spaces.
    expect(event.description).toMatch(
      /^Exact 15 November 2026 at 04:30 EST\.\nIn orb: 11\s*–\s*16 Nov 2026\.$/,
    );
  });

  it("follows the visitor's time zone across midnight", () => {
    const [event] = findCalendarEvents(
      { ...TRANSITS, aspects: [RETURNING] },
      "Asia/Tokyo",
    ).slice(2);

    // 03:30 UTC on 2 October is 12:30 in Tokyo, the same day; in Los
    // Angeles it's still the 1st.
    expect(event.date).toEqual({ year: 2026, month: 10, day: 2 });
    expect(
      findCalendarEvents(
        { ...TRANSITS, aspects: [RETURNING] },
        "America/Los_Angeles",
      )[2].date,
    ).toEqual({ year: 2026, month: 10, day: 1 });
  });

  it("gives every exact moment its own event, soonest first", () => {
    const events = findCalendarEvents(
      { ...TRANSITS, aspects: [SQUARE, RETURNING, TURNING] },
      TIME_ZONE,
    );

    expect(events.map((event) => event.summary)).toEqual([
      "Saturn opposition natal Sun (1 of 3)",
      "Saturn opposition natal Sun (2 of 3)",
      "Saturn opposition natal Sun (3 of 3)",
      "Sun square natal Mars",
    ]);
    expect(new Set(events.map((event) => event.uid)).size).toBe(4);
  });

  it("has none for a transit that turns before it's exact", () => {
    expect(
      findCalendarEvents({ ...TRANSITS, aspects: [TURNING] }, TIME_ZONE),
    ).toEqual([]);
  });
});

describe("buildCalendar", () => {
  const calendar = buildCalendar(findCalendarEvents(TRANSITS, TIME_ZONE), NOW);
  const lines = parseLines(calendar);

  it("writes an iCalendar file with CRLF line breaks", () => {
    expect(calendar.startsWith("BEGIN:VCALENDAR\r\nVERSION:2.0\r\n")).toBe(
      true,
    );
    expect(calendar.endsWith("END:VCALENDAR\r\n")).toBe(true);
    expect(calendar.replaceAll("\r\n", "")).not.toMatch(/[\r\n]/);
  });

  it("writes a day-long event for the exact transit", () => {
    expect(lines).toEqual(
      expect.arrayContaining([
        "BEGIN:VEVENT",
        "DTSTAMP:20261113T201000Z",
        "DTSTART;VALUE=DATE:20261115",
        "DTEND;VALUE=DATE:20261116",
        "SUMMARY:Sun square natal Mars",
        "END:VEVENT",
      ]),
    );
    expect(lines.find((line) => line.startsWith("DESCRIPTION:"))).toMatch(
      /^DESCRIPTION:Exact 15 November 2026 at 04:30 EST\.\\nIn orb: 11\s*–\s*16 Nov 2026\.$/,
    );
  });

  it("leaves the birth details out", () => {
    const { place } = TRANSITS.natal.details;

    expect(calendar).not.toContain(place.name);
    expect(calendar).not.toContain("2000");
    expect(calendar).not.toContain(String(place.latitude));
  });

  it("escapes text and folds long lines", () => {
    const folded = buildCalendar(
      [
        {
          uid: "a@aster.myles.garden",
          date: { year: 2026, month: 12, day: 31 },
          summary: "Commas, semicolons; and \\ backslashes",
          description: "☉︎ ".repeat(40),
        },
      ],
      NOW,
    );

    expect(parseLines(folded)).toEqual(
      expect.arrayContaining([
        "SUMMARY:Commas\\, semicolons\\; and \\\\ backslashes",
        // The last day of the year ends on the first of the next.
        "DTEND;VALUE=DATE:20270101",
      ]),
    );
    for (const line of folded.split("\r\n")) {
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    }
  });
});
