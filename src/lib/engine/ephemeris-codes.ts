// Swiss Ephemeris codes for Aster's bodies and house systems. Shared by
// the browser and server drivers, so both ask the engine the same thing.

import {
  Asteroid,
  CommonCalculationFlags,
  LunarPoint,
  Planet,
  SiderealMode,
  HouseSystem as SweHouseSystem,
} from "@swisseph/core";

import type { BodyPosition } from "@/lib/engine/ephemeris";

import { Ayanamsa } from "@/lib/astrology/ayanamsa";
import {
  ALL_EPHEMERIS_BODIES,
  Body,
  EPHEMERIS_BODIES,
  type EphemerisBody,
} from "@/lib/astrology/bodies";
import { HouseSystem } from "@/lib/astrology/houses";
import { normalizeDegrees } from "@/lib/astrology/zodiac";

/**
 * The Moshier ephemeris, with speeds. It needs no data files, so the
 * browser can run it; the server uses it too, so a chart from the API
 * matches the one its share link draws.
 */
export const SWE_CALCULATION_FLAGS = CommonCalculationFlags.DefaultMoshier;

/**
 * The Swiss Ephemeris's own files, with speeds: for Chiron, which only
 * they cover, and for every body at high precision. Where a file for the
 * date isn't loaded, the engine falls back to Moshier for the planets.
 */
export const SWE_FILE_FLAGS = CommonCalculationFlags.DefaultSwissEphemeris;

/** Which engine files a chart asks for. */
export type EphemerisOptions = {
  /** Adds Chiron, from the asteroid file. */
  includeChiron: boolean;
  /** Reads the planets and the Moon from the engine's files. */
  highPrecision: boolean;
};

export const DEFAULT_EPHEMERIS_OPTIONS: EphemerisOptions = {
  includeChiron: false,
  highPrecision: false,
};

/** The asteroid file, for Chiron: 1800 to 2399 CE. */
export const CHIRON_FILE = "seas_18.se1";
/** The planet and Moon files for high precision: 1800 to 2399 CE. */
export const PRECISION_FILES = ["sepl_18.se1", "semo_18.se1"] as const;

/** The files a chart's options need, so they're loaded only then. */
export function listEphemerisFiles(options: EphemerisOptions): string[] {
  return [
    ...(options.includeChiron ? [CHIRON_FILE] : []),
    ...(options.highPrecision ? PRECISION_FILES : []),
  ];
}

/**
 * The span the files cover, as Julian days (UT): 1 January 1800 to the
 * end of 2399. Chiron can't be placed outside it; the planets fall back
 * to the Moshier ephemeris.
 */
export const SWE_FILE_MIN_JULIAN_DAY = 2_378_496.5;
export const SWE_FILE_MAX_JULIAN_DAY = 2_597_641.5;

export function canPlaceChiron(julianDay: number): boolean {
  return (
    julianDay >= SWE_FILE_MIN_JULIAN_DAY && julianDay < SWE_FILE_MAX_JULIAN_DAY
  );
}

/** The flags to ask the engine for one body with. */
export function selectFlags(body: SweBody, options: EphemerisOptions): number {
  return body === Body.Chiron || options.highPrecision
    ? SWE_FILE_FLAGS
    : SWE_CALCULATION_FLAGS;
}
/**
 * The span the Moshier ephemeris covers, as Julian days (UT): roughly
 * 3000 BCE to 3000 CE. The engine throws outside it.
 */
export const SWE_MIN_JULIAN_DAY = 625_000.5;
export const SWE_MAX_JULIAN_DAY = 2_818_000.5;

/**
 * Systems Swiss Ephemeris can't cast inside the polar circles. There it
 * casts the fallback system instead, and returns an error code.
 */
export const SWE_POLAR_LIMITED_SYSTEMS: ReadonlySet<HouseSystem> = new Set([
  HouseSystem.Placidus,
  HouseSystem.Koch,
]);
export const SWE_POLAR_FALLBACK_SYSTEM = HouseSystem.Porphyry;

/** Bodies the engine is asked for; the rest are derived from them. */
export type SweBody = Exclude<EphemerisBody, Body.SouthNode>;

export const SWE_BODIES: Record<SweBody, Planet | LunarPoint | Asteroid> = {
  [Body.Sun]: Planet.Sun,
  [Body.Moon]: Planet.Moon,
  [Body.Mercury]: Planet.Mercury,
  [Body.Venus]: Planet.Venus,
  [Body.Mars]: Planet.Mars,
  [Body.Jupiter]: Planet.Jupiter,
  [Body.Saturn]: Planet.Saturn,
  [Body.Uranus]: Planet.Uranus,
  [Body.Neptune]: Planet.Neptune,
  [Body.Pluto]: Planet.Pluto,
  [Body.Chiron]: Asteroid.Chiron,
  [Body.NorthNode]: LunarPoint.TrueNode,
  // Black Moon Lilith, as most software draws it: the mean apogee.
  [Body.Lilith]: LunarPoint.MeanApogee,
};

/**
 * One body's position, from a driver's way of asking the engine for one.
 * The South Node is found from the North Node, as calculateEveryBody does.
 */
export function calculateOneBody(
  body: EphemerisBody,
  calculateBody: (body: SweBody) => BodyPosition,
): BodyPosition {
  if (body !== Body.SouthNode) {
    return calculateBody(body);
  }

  return toSouthNode(calculateBody(Body.NorthNode));
}

/**
 * The bodies a chart has at a moment, in Body order: Chiron only when
 * asked for and inside the span its file covers.
 */
export function listBodies(
  julianDay: number,
  options: EphemerisOptions,
): EphemerisBody[] {
  if (!options.includeChiron || !canPlaceChiron(julianDay)) {
    return EPHEMERIS_BODIES;
  }

  return ALL_EPHEMERIS_BODIES;
}

/**
 * Every body's position, in Body order, from a driver's way of asking
 * the engine for one. The South Node isn't asked for: it's always
 * exactly opposite the North Node, moving with it.
 */
export function calculateEveryBody(
  calculateBody: (body: SweBody) => BodyPosition,
  bodies: readonly EphemerisBody[] = EPHEMERIS_BODIES,
): BodyPosition[] {
  const northNode = calculateBody(Body.NorthNode);

  return bodies.map((body) => {
    if (body === Body.NorthNode) {
      return northNode;
    }

    if (body === Body.SouthNode) {
      return toSouthNode(northNode);
    }

    return calculateBody(body);
  });
}

function toSouthNode(northNode: BodyPosition): BodyPosition {
  return {
    body: Body.SouthNode,
    longitude: normalizeDegrees(northNode.longitude + 180),
    latitude: -northNode.latitude,
    speed: northNode.speed,
  };
}

export const SWE_SIDEREAL_MODES: Record<Ayanamsa, SiderealMode> = {
  [Ayanamsa.Lahiri]: SiderealMode.Lahiri,
  [Ayanamsa.FaganBradley]: SiderealMode.FaganBradley,
  [Ayanamsa.Krishnamurti]: SiderealMode.Krishnamurti,
  [Ayanamsa.Raman]: SiderealMode.Raman,
  [Ayanamsa.Yukteshwar]: SiderealMode.Yukteshwar,
  [Ayanamsa.TrueChitra]: SiderealMode.TrueCitra,
};

export const SWE_HOUSE_SYSTEMS: Record<HouseSystem, SweHouseSystem> = {
  [HouseSystem.Placidus]: SweHouseSystem.Placidus,
  [HouseSystem.Koch]: SweHouseSystem.Koch,
  [HouseSystem.WholeSign]: SweHouseSystem.WholeSign,
  [HouseSystem.Equal]: SweHouseSystem.Equal,
  [HouseSystem.Porphyry]: SweHouseSystem.Porphyrius,
  [HouseSystem.Regiomontanus]: SweHouseSystem.Regiomontanus,
  [HouseSystem.Campanus]: SweHouseSystem.Campanus,
};
