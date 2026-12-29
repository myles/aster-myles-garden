// Points worked out from the houses rather than asked of the ephemeris:
// the Part of Fortune and the Vertex. Both need the birth time.

import type { BodyPosition, HousePositions } from "@/lib/engine/ephemeris";

import { Body } from "@/lib/astrology/bodies";
import { normalizeDegrees } from "@/lib/astrology/zodiac";

const HALF_CIRCLE_DEGREES = 180;

/**
 * Whether the Sun is above the horizon: in the half of the zodiac that
 * runs from the descendant round to the ascendant, houses 7 to 12.
 */
export function isDayChart(sunLongitude: number, ascendant: number): boolean {
  return normalizeDegrees(sunLongitude - ascendant) >= HALF_CIRCLE_DEGREES;
}

/**
 * The Part of Fortune: the ascendant plus the Moon less the Sun by day,
 * and the ascendant plus the Sun less the Moon by night.
 */
export function findPartOfFortune(
  sunLongitude: number,
  moonLongitude: number,
  ascendant: number,
): number {
  const arc = isDayChart(sunLongitude, ascendant)
    ? moonLongitude - sunLongitude
    : sunLongitude - moonLongitude;

  return normalizeDegrees(ascendant + arc);
}

/**
 * The house points for a chart, from its bodies and houses. They're
 * points on the ecliptic, so they have no latitude, and they move with
 * the clock rather than as a planet does, so they're given no speed.
 */
export function findHousePoints(
  positions: BodyPosition[],
  houses: HousePositions,
): BodyPosition[] {
  const longitudeOf = (body: Body) =>
    positions.find((position) => position.body === body)?.longitude;
  const sun = longitudeOf(Body.Sun);
  const moon = longitudeOf(Body.Moon);
  const points: BodyPosition[] = [];

  if (sun !== undefined && moon !== undefined) {
    points.push({
      body: Body.PartOfFortune,
      longitude: findPartOfFortune(sun, moon, houses.ascendant),
      latitude: 0,
      speed: 0,
    });
  }

  points.push({
    body: Body.Vertex,
    longitude: houses.vertex,
    latitude: 0,
    speed: 0,
  });

  return points;
}
