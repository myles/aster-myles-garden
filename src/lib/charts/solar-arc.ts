// Solar arc directions: every natal point moved forward by the same arc,
// how far the progressed Sun has travelled since birth. The arc grows
// about a degree a year, so the directed chart turns slowly round the
// natal one and is set against it, as progressions are.

import type { Chart, PlacedBody } from "@/lib/charts/chart";
import type { LocalDate } from "@/lib/time";

import { findAspectsBetween, type Aspect } from "@/lib/astrology/aspects";
import { Body } from "@/lib/astrology/bodies";
import { placeInHouses, type HouseOverlay } from "@/lib/astrology/houses";
import { normalizeDegrees } from "@/lib/astrology/zodiac";
import {
  findProgressedJulianDay,
  PROGRESSION_MAX_ORB_DEGREES,
} from "@/lib/charts/progressions";
import { browserEphemeris, type Ephemeris } from "@/lib/engine/ephemeris";
import { readSky } from "@/lib/engine/sky";

/** Directions count within as many degrees as progressions: 1°, a year. */
export const SOLAR_ARC_MAX_ORB_DEGREES = PROGRESSION_MAX_ORB_DEGREES;

export type SolarArc = {
  natal: Chart;
  /** The date directed to. */
  forDate: LocalDate;
  /** How far every point has moved: the progressed Sun's travel. */
  arcDegrees: number;
  /** The natal bodies moved on by the arc, with no houses of their own. */
  bodies: PlacedBody[];
  /** Only when the natal chart has a birth time. */
  angles?: { ascendant: number; midheaven: number };
  /** Each aspect's first body is natal, its second is directed. */
  aspects: Aspect[];
  /** Undefined when the natal chart has no birth time, so no houses. */
  inNatalHouses?: HouseOverlay;
};

/**
 * Throws for a date before the birth. Requires loadChartEngine() to have
 * resolved, in the browser.
 */
export function createSolarArc(
  natal: Chart,
  forDate: LocalDate,
  ephemeris: Ephemeris = browserEphemeris,
): SolarArc {
  const skyJulianDay = findProgressedJulianDay(natal, forDate);
  const sky = readSky(ephemeris, natal.details);
  const natalSun = natal.bodies.find((placed) => placed.body === Body.Sun);
  if (!natalSun) {
    throw new Error("The natal chart has no Sun to measure the arc from.");
  }

  const progressedSun = sky.calculateBody(skyJulianDay, Body.Sun);
  const arcDegrees = normalizeDegrees(
    progressedSun.longitude - natalSun.longitude,
  );
  const direct = (longitude: number) =>
    normalizeDegrees(longitude + arcDegrees);

  // Every point moves the same way at the same rate, so none is
  // retrograde and none has a speed of its own.
  const bodies: PlacedBody[] = natal.bodies.map((placed) => ({
    body: placed.body,
    longitude: direct(placed.longitude),
    latitude: placed.latitude,
    speed: 0,
    isRetrograde: false,
  }));

  return {
    natal,
    forDate,
    arcDegrees,
    bodies,
    angles: natal.houses && {
      ascendant: direct(natal.houses.ascendant),
      midheaven: direct(natal.houses.midheaven),
    },
    aspects: findAspectsBetween(
      natal.bodies,
      bodies,
      natal.details.aspectSettings,
      SOLAR_ARC_MAX_ORB_DEGREES,
    ),
    inNatalHouses: placeInHouses(bodies, natal.houses),
  };
}
