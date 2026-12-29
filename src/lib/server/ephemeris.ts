// Server driver for the Swiss Ephemeris, through the native @swisseph/node
// binding. The API's counterpart to src/lib/engine/ephemeris.ts: same
// domain types, same engine codes and flags, so both draw the same chart.

import {
  calculateHouses as calculateSweHouses,
  calculatePosition,
  getAyanamsaExUt,
  setSiderealMode,
} from "@swisseph/node";

import type {
  BodyPosition,
  Ephemeris,
  HousePositions,
} from "@/lib/engine/ephemeris";

import { HOUSE_COUNT, type HouseSystem } from "@/lib/astrology/houses";
import {
  calculateEveryBody,
  calculateOneBody,
  DEFAULT_EPHEMERIS_OPTIONS,
  type EphemerisOptions,
  listBodies,
  selectFlags,
  SWE_BODIES,
  type SweBody,
  SWE_CALCULATION_FLAGS,
  SWE_HOUSE_SYSTEMS,
  SWE_POLAR_FALLBACK_SYSTEM,
  SWE_POLAR_LIMITED_SYSTEMS,
  SWE_SIDEREAL_MODES,
} from "@/lib/engine/ephemeris-codes";

function castHouses(
  julianDay: number,
  latitude: number,
  longitude: number,
  houseSystem: HouseSystem,
): HousePositions {
  const houses = calculateSweHouses(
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

function calculateSweBody(
  julianDay: number,
  body: SweBody,
  options: EphemerisOptions,
): BodyPosition {
  // Without the Moshier flag, the binding reads the data files it ships.
  const position = calculatePosition(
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

/** The native driver for a set of options. */
function createNodeEphemeris(options: EphemerisOptions): Ephemeris {
  return {
    calculateBodies(julianDay) {
      return calculateEveryBody(
        (body) => calculateSweBody(julianDay, body, options),
        listBodies(julianDay, options),
      );
    },

    calculateBody(julianDay, body) {
      return calculateOneBody(body, (sweBody) =>
        calculateSweBody(julianDay, sweBody, options),
      );
    },

    calculateAyanamsa(julianDay, ayanamsa) {
      // The engine keeps one sidereal mode at a time, so set it each call.
      setSiderealMode(SWE_SIDEREAL_MODES[ayanamsa]);
      return getAyanamsaExUt(julianDay, SWE_CALCULATION_FLAGS);
    },

    calculateHouses(julianDay, latitude, longitude, houseSystem) {
      try {
        return castHouses(julianDay, latitude, longitude, houseSystem);
      } catch (error) {
        // The native binding throws where the engine falls back, which only
        // these systems do. Casting the fallback ourselves matches the WASM
        // driver; any other failure is rethrown.
        if (!SWE_POLAR_LIMITED_SYSTEMS.has(houseSystem)) {
          throw error;
        }

        return castHouses(
          julianDay,
          latitude,
          longitude,
          SWE_POLAR_FALLBACK_SYSTEM,
        );
      }
    },

    configure: createNodeEphemeris,
  };
}

export const nodeEphemeris: Ephemeris = createNodeEphemeris(
  DEFAULT_EPHEMERIS_OPTIONS,
);
