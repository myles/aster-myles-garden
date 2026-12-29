// Exact transits as an iCalendar (RFC 5545) file, built in the browser so
// nothing leaves the page. Each event names the transit and falls on the
// day it's exact; its notes give the moment and the span in orb. Birth
// details stay out: the file says what's transiting what, never whose.

import type { TimedAspect, Transits } from "@/lib/charts/transits";

import { ASPECT_INFO } from "@/lib/astrology/aspects";
import { BODY_INFO } from "@/lib/astrology/bodies";
import { formatInstant, formatOrbSpan } from "@/lib/format";
import { toLocal } from "@/lib/time";

/** RFC 5545 separates lines with CRLF. */
const ICS_LINE_BREAK = "\r\n";
/** Lines longer than 75 octets are folded onto the next. */
const MAX_LINE_OCTETS = 75;
const PRODUCT_ID = "-//Aster//Exact transits//EN";
const UID_DOMAIN = "aster.myles.garden";

const encoder = new TextEncoder();

export type CalendarEvent = {
  uid: string;
  /** A whole day, on the visitor's calendar. */
  date: { year: number; month: number; day: number };
  summary: string;
  description: string;
};

/**
 * Example: "Saturn square natal Sun". A transit that's exact more than
 * once on this pass, as a planet turns, adds "(2 of 3)".
 */
export function describeTransit(
  aspect: TimedAspect,
  index = 0,
  count = 1,
): string {
  const transiting = BODY_INFO[aspect.second].name;
  const natal = BODY_INFO[aspect.first].name;
  const type = ASPECT_INFO[aspect.type].name.toLowerCase();
  const pass = count > 1 ? ` (${index + 1} of ${count})` : "";

  return `${transiting} ${type} natal ${natal}${pass}`;
}

/**
 * One event for each moment a transit is exact, soonest first. A transit
 * that turns before it's exact has none.
 */
export function findCalendarEvents(
  transits: Transits,
  timeZone: string,
): CalendarEvent[] {
  return transits.aspects
    .flatMap((aspect) =>
      aspect.timing.exact.map((at, index, all) => ({
        at,
        event: {
          uid: `${toStamp(at)}-${aspect.second}-${aspect.type}-${aspect.first}@${UID_DOMAIN}`,
          date: toLocalDate(at, timeZone),
          summary: describeTransit(aspect, index, all.length),
          description:
            `Exact ${formatInstant(at, timeZone)}.\n` +
            `In orb: ${formatOrbSpan(aspect.timing, timeZone)}.`,
        },
      })),
    )
    .toSorted((a, b) => a.at.getTime() - b.at.getTime())
    .map(({ event }) => event);
}

/** The file for `events`, stamped as made at `now`. */
export function buildCalendar(
  events: CalendarEvent[],
  now: Date = new Date(),
): string {
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:${PRODUCT_ID}`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    ...events.flatMap((event) => [
      "BEGIN:VEVENT",
      `UID:${event.uid}`,
      `DTSTAMP:${toStamp(now)}`,
      `DTSTART;VALUE=DATE:${toDateValue(event.date)}`,
      `DTEND;VALUE=DATE:${toDateValue(nextDay(event.date))}`,
      `SUMMARY:${escapeText(event.summary)}`,
      `DESCRIPTION:${escapeText(event.description)}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ];

  return lines.map(foldLine).join(ICS_LINE_BREAK) + ICS_LINE_BREAK;
}

function toLocalDate(at: Date, timeZone: string): CalendarEvent["date"] {
  const { year, month, day } = toLocal(at, timeZone);
  return { year, month, day };
}

/** Example: 2026-11-13T20:05:00Z → "20261113T200500Z". */
function toStamp(at: Date): string {
  return at.toISOString().replaceAll(/[-:]/g, "").replace(/\.\d+/, "");
}

function toDateValue({ year, month, day }: CalendarEvent["date"]): string {
  return (
    String(year).padStart(4, "0") +
    String(month).padStart(2, "0") +
    String(day).padStart(2, "0")
  );
}

function nextDay({ year, month, day }: CalendarEvent["date"]) {
  // setUTCFullYear, unlike Date.UTC, doesn't read years 0–99 as 1900s.
  const next = new Date(0);
  next.setUTCFullYear(year, month - 1, day + 1);

  return {
    year: next.getUTCFullYear(),
    month: next.getUTCMonth() + 1,
    day: next.getUTCDate(),
  };
}

/** RFC 5545 §3.3.11: backslashes, commas, semicolons and line breaks. */
function escapeText(text: string): string {
  return text
    .replaceAll("\\", "\\\\")
    .replaceAll(";", "\\;")
    .replaceAll(",", "\\,")
    .replaceAll("\n", "\\n");
}

/**
 * RFC 5545 §3.1: a line over 75 octets continues on the next, after a
 * space. It never splits a character, since a glyph can take 4 octets.
 */
function foldLine(line: string): string {
  const parts: string[] = [];
  let part = "";
  let octets = 0;

  for (const character of line) {
    const size = encoder.encode(character).length;
    // Continuation lines start with a space, which counts.
    const limit = parts.length === 0 ? MAX_LINE_OCTETS : MAX_LINE_OCTETS - 1;
    if (octets + size > limit) {
      parts.push(part);
      part = "";
      octets = 0;
    }
    part += character;
    octets += size;
  }
  parts.push(part);

  return parts.join(`${ICS_LINE_BREAK} `);
}
