// Driver for the Swiss Ephemeris WASM module. This is the only file that
// talks to @swisseph/browser; everything else works with the domain types
// exported here.

import { SwissEphemeris, type EphemerisFile } from "@swisseph/browser";
// Resolved by Vite to the hashed asset URL, so dev and build agree.
import DEFAULT_WASM_URL from "@swisseph/browser/dist/swisseph.wasm?url";

import type { Ayanamsa } from "@/lib/astrology/ayanamsa";
import type { Body, EphemerisBody } from "@/lib/astrology/bodies";

import { HOUSE_COUNT, type HouseSystem } from "@/lib/astrology/houses";
import {
  calculateEveryBody,
  calculateOneBody,
  DEFAULT_EPHEMERIS_OPTIONS,
  type EphemerisOptions,
  listBodies,
  listEphemerisFiles,
  selectFlags,
  SWE_BODIES,
  type SweBody,
  SWE_CALCULATION_FLAGS,
  SWE_HOUSE_SYSTEMS,
  SWE_POLAR_FALLBACK_SYSTEM,
  SWE_POLAR_LIMITED_SYSTEMS,
  SWE_SIDEREAL_MODES,
} from "@/lib/engine/ephemeris-codes";

export type BodyPosition = {
  body: Body;
  /** Ecliptic longitude, in degrees. */
  longitude: number;
  /** Ecliptic latitude, in degrees. */
  latitude: number;
  /** Change in longitude, in degrees per day. Negative when retrograde. */
  speed: number;
};

export type HousePositions = {
  /** The 12 house cusps in order, starting with the first house. */
  cusps: number[];
  ascendant: number;
  midheaven: number;
  /**
   * Where the prime vertical meets the ecliptic in the west, which the
   * engine casts with the houses.
   */
  vertex: number;
  /**
   * The system the cusps were cast with: Porphyry, inside the polar
   * circles, when the one asked for can't be cast there.
   */
  houseSystem: HouseSystem;
};

/**
 * What the chart service needs from an ephemeris. The browser and server
 * each have a driver; both use the Moshier ephemeris, so they agree.
 */
export type Ephemeris = {
  calculateBodies(julianDay: number): BodyPosition[];
  /** One body's position: the same as its entry in calculateBodies. */
  calculateBody(julianDay: number, body: EphemerisBody): BodyPosition;
  /**
   * How far the sidereal zodiac lags the tropical at a Julian day (UT),
   * in degrees, by an ayanamsa's reckoning.
   */
  calculateAyanamsa(julianDay: number, ayanamsa: Ayanamsa): number;
  calculateHouses(
    julianDay: number,
    latitude: number,
    longitude: number,
    houseSystem: HouseSystem,
  ): HousePositions;
  /**
   * The same driver asking the engine for Chiron, or reading its files
   * for high precision. A driver without it, such as a test's, ignores
   * the options.
   */
  configure?(options: EphemerisOptions): Ephemeris;
};

/** Where the site serves the engine's data files from. */
export const EPHEMERIS_FILES_PATH = "/ephemeris/";

const _swe = new SwissEphemeris();
let _loading: Promise<void> | undefined;
let _isLoaded = false;

/**
 * Loads and initialises the WASM module. Safe to call repeatedly; the
 * module is fetched once. Pass `wasmUrl` where the bundled asset URL
 * can't be fetched (e.g. tests under Node).
 */
export function loadEphemeris(wasmUrl = DEFAULT_WASM_URL): Promise<void> {
  _loading ??= _swe.init(wasmUrl).then(
    () => {
      _isLoaded = true;
      return undefined;
    },
    (error: unknown) => {
      // Allow a retry after a failed fetch instead of caching the failure.
      _loading = undefined;
      throw error;
    },
  );

  return _loading;
}

const _loadedFiles = new Map<string, Promise<void>>();

/**
 * Loads the data files a chart's options need, each once: the asteroid
 * file for Chiron, the planet and Moon files for high precision. Left
 * alone, the site never fetches them. Pass `resolve` where they can't be
 * fetched from the site (e.g. tests under Node). Requires loadEphemeris()
 * to have resolved.
 */
export function loadEphemerisFiles(
  options: EphemerisOptions,
  resolve: (name: string) => EphemerisFile = (name) => ({
    name,
    url: EPHEMERIS_FILES_PATH + name,
  }),
): Promise<void> {
  _assertLoaded();

  const loads = listEphemerisFiles(options).map((name) => {
    const existing = _loadedFiles.get(name);
    if (existing) {
      return existing;
    }

    const loading = _swe
      .loadEphemerisFiles([resolve(name)])
      .catch((error: unknown) => {
        // Allow a retry after a failed fetch instead of caching it.
        _loadedFiles.delete(name);
        throw error;
      });
    _loadedFiles.set(name, loading);
    return loading;
  });

  return Promise.all(loads).then(() => undefined);
}

function _assertLoaded(): void {
  if (!_isLoaded) {
    throw new Error("Ephemeris not loaded; await loadEphemeris() first");
  }
}

/**
 * Geocentric tropical positions for every body, at a Julian day (UT).
 * Options other than the default need loadEphemerisFiles() first.
 */
export function calculateBodies(
  julianDay: number,
  options = DEFAULT_EPHEMERIS_OPTIONS,
): BodyPosition[] {
  _assertLoaded();

  return calculateEveryBody(
    (body) => calculateSweBody(julianDay, body, options),
    listBodies(julianDay, options),
  );
}

/**
 * One body's position, for searches that follow a single body through
 * many moments and would waste the rest of calculateBodies' work.
 */
export function calculateBody(
  julianDay: number,
  body: EphemerisBody,
  options = DEFAULT_EPHEMERIS_OPTIONS,
): BodyPosition {
  _assertLoaded();

  return calculateOneBody(body, (sweBody) =>
    calculateSweBody(julianDay, sweBody, options),
  );
}

/** The ayanamsa at a Julian day (UT), in degrees. */
export function calculateAyanamsa(
  julianDay: number,
  ayanamsa: Ayanamsa,
): number {
  _assertLoaded();

  // The engine keeps one sidereal mode at a time, so set it each call.
  _swe.setSiderealMode(SWE_SIDEREAL_MODES[ayanamsa]);
  return _swe.getAyanamsaExUt(julianDay, SWE_CALCULATION_FLAGS);
}

function calculateSweBody(
  julianDay: number,
  body: SweBody,
  options: EphemerisOptions,
): BodyPosition {
  const position = _swe.calculatePosition(
    julianDay,
    SWE_BODIES[body],
    selectFlags(body, options),
  );

  return {
    body,
    longitude: position.longitude,
    latitude: position.latitude,
    speed: position.longitudeSpeed,
  };
}

/**
 * House cusps and angles for a Julian day (UT) and place. Longitude is
 * east-positive. Above the polar circles, Swiss Ephemeris falls back to
 * Porphyry for systems that can't be computed there (e.g. Placidus), and
 * `houseSystem` in the result says so.
 */
export function calculateHouses(
  julianDay: number,
  latitude: number,
  longitude: number,
  houseSystem: HouseSystem,
): HousePositions {
  _assertLoaded();

  const houses = _castHouses(julianDay, latitude, longitude, houseSystem);
  if (!SWE_POLAR_LIMITED_SYSTEMS.has(houseSystem)) {
    return houses;
  }

  // The WASM binding drops the engine's error code, so a fallback shows
  // only as cusps identical to the fallback system's.
  const fallback = _castHouses(
    julianDay,
    latitude,
    longitude,
    SWE_POLAR_FALLBACK_SYSTEM,
  );
  const isFallback = houses.cusps.every(
    (cusp, index) => cusp === fallback.cusps[index],
  );

  return isFallback ? fallback : houses;
}

function _castHouses(
  julianDay: number,
  latitude: number,
  longitude: number,
  houseSystem: HouseSystem,
): HousePositions {
  const houses = _swe.calculateHouses(
    julianDay,
    latitude,
    longitude,
    SWE_HOUSE_SYSTEMS[houseSystem],
  );

  return {
    // Swiss Ephemeris returns cusps 1-indexed; index 0 is unused.
    cusps: houses.cusps.slice(1, HOUSE_COUNT + 1),
    ascendant: houses.ascendant,
    midheaven: houses.mc,
    vertex: houses.vertex,
    houseSystem,
  };
}

/** The WASM driver for a set of options. */
function createBrowserEphemeris(options: EphemerisOptions): Ephemeris {
  return {
    calculateBodies: (julianDay) => calculateBodies(julianDay, options),
    calculateBody: (julianDay, body) => calculateBody(julianDay, body, options),
    calculateAyanamsa,
    calculateHouses,
    configure: createBrowserEphemeris,
  };
}

/** The WASM driver. Requires loadEphemeris() to have resolved. */
export const browserEphemeris: Ephemeris = createBrowserEphemeris(
  DEFAULT_EPHEMERIS_OPTIONS,
);
