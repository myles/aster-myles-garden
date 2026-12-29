// A Davison chart: one chart for a relationship, cast for a real moment
// and place, the midpoint in time between two births and the midpoint
// between their birthplaces. A composite takes the midpoints of the
// positions instead, so nothing in it moves; a Davison's planets have
// their own speeds, and its houses come from its own sky.

import type { Place } from "@/lib/places";

import { normalizeDegrees } from "@/lib/astrology/zodiac";
import {
  createChartAt,
  type BirthDetails,
  type Chart,
} from "@/lib/charts/chart";
import { findMidpoint } from "@/lib/charts/composite";
import { browserEphemeris, type Ephemeris } from "@/lib/engine/ephemeris";
import { formatCoordinates } from "@/lib/format";
import { fromJulianDay, toLocal } from "@/lib/time";

const HALF_CIRCLE_DEGREES = 180;

/** The midpoint place belongs to no time zone, so its clock is UTC's. */
export const DAVISON_TIME_ZONE = "UTC";

export type Davison = {
  /** "You": whose house system and aspect settings it uses. */
  first: Chart;
  /** "Them". */
  second: Chart;
  /** Cast for the midpoint moment, at the midpoint place. */
  chart: Chart;
};

/**
 * The point halfway between two places: their mean latitude, and the
 * midpoint of their longitudes the shorter way round, so a pair either
 * side of the date line meets over the Pacific, not the Atlantic. It's
 * named by its coordinates, as it's rarely anywhere in particular.
 */
export function findMidpointPlace(a: Place, b: Place): Place {
  const latitude = (a.latitude + b.latitude) / 2;
  const longitude =
    normalizeDegrees(
      findMidpoint(a.longitude, b.longitude) + HALF_CIRCLE_DEGREES,
    ) - HALF_CIRCLE_DEGREES;

  return {
    name: formatCoordinates(latitude, longitude),
    region: "",
    country: "",
    latitude,
    longitude,
    timeZone: DAVISON_TIME_ZONE,
  };
}

/**
 * Casts the Davison chart of two charts, with the first's settings. In
 * the browser, requires loadChartEngine() to have resolved; the server
 * passes its own driver.
 */
export function createDavison(
  first: Chart,
  second: Chart,
  ephemeris: Ephemeris = browserEphemeris,
): Davison {
  const bornAt = fromJulianDay((first.julianDay + second.julianDay) / 2);
  const place = findMidpointPlace(first.details.place, second.details.place);
  const { year, month, day, hour, minute } = toLocal(bornAt, place.timeZone);
  // A noon chart's moment is a guess, so the midpoint's is too: without
  // both times, the Davison has no houses, as a chart without one has.
  const isTimeKnown = Boolean(first.details.time && second.details.time);
  const details: BirthDetails = {
    ...first.details,
    date: { year, month, day },
    time: isTimeKnown ? { hour, minute } : undefined,
    place,
  };
  const chart = createChartAt(details, bornAt, ephemeris);

  return {
    first,
    second,
    chart: {
      ...chart,
      // A chart without a time lists the signs each body passes through
      // on its birth date. The Davison's uncertainty isn't a day in UTC,
      // so those would mislead.
      bodies: chart.bodies.map((placed) => ({
        ...placed,
        possibleSigns: undefined,
      })),
    },
  };
}
