import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";

import { Body } from "@/lib/astrology/bodies";
import { HouseSystem } from "@/lib/astrology/houses";
import { normalizeDegrees } from "@/lib/astrology/zodiac";
import { createChart, type Chart } from "@/lib/charts/chart";
import { createProgressions } from "@/lib/charts/progressions";
import {
  createSolarArc,
  SOLAR_ARC_MAX_ORB_DEGREES,
} from "@/lib/charts/solar-arc";
import { loadEphemeris } from "@/lib/engine/ephemeris";

const WASM_PATH = "node_modules/@swisseph/browser/dist/swisseph.wasm";
const WASM_DATA_URL =
  "data:application/wasm;base64," + readFileSync(WASM_PATH).toString("base64");

const TORONTO = {
  id: 6167865,
  name: "Toronto",
  region: "Ontario",
  country: "Canada",
  latitude: 43.7064,
  longitude: -79.3986,
  timeZone: "America/Toronto",
};

const FOR_DATE = { year: 2030, month: 1, day: 1 };

const longitudeOf = (bodies: { body: Body; longitude: number }[], body: Body) =>
  bodies.find((placed) => placed.body === body)!.longitude;

describe("createSolarArc", () => {
  let natal: Chart;

  beforeAll(async () => {
    await loadEphemeris(WASM_DATA_URL);
    natal = createChart({
      date: { year: 2000, month: 1, day: 1 },
      time: { hour: 7, minute: 0 },
      place: TORONTO,
      houseSystem: HouseSystem.Placidus,
    });
  });

  it("takes the arc from the progressed Sun", () => {
    const solarArc = createSolarArc(natal, FOR_DATE);
    const progressions = createProgressions(natal, FOR_DATE);

    expect(solarArc.arcDegrees).toBeCloseTo(
      normalizeDegrees(
        longitudeOf(progressions.bodies, Body.Sun) -
          longitudeOf(natal.bodies, Body.Sun),
      ),
      9,
    );
    // Thirty years on, the Sun has moved about thirty degrees.
    expect(solarArc.arcDegrees).toBeGreaterThan(29);
    expect(solarArc.arcDegrees).toBeLessThan(32);
  });

  it("moves every natal body on by the arc", () => {
    const solarArc = createSolarArc(natal, FOR_DATE);

    expect(solarArc.bodies.map((placed) => placed.body)).toEqual(
      natal.bodies.map((placed) => placed.body),
    );
    solarArc.bodies.forEach((placed, index) => {
      expect(placed.longitude).toBeCloseTo(
        normalizeDegrees(natal.bodies[index].longitude + solarArc.arcDegrees),
        9,
      );
      expect(placed.isRetrograde).toBe(false);
    });
  });

  it("moves the angles on too", () => {
    const solarArc = createSolarArc(natal, FOR_DATE);

    expect(solarArc.angles?.ascendant).toBeCloseTo(
      normalizeDegrees(natal.houses!.ascendant + solarArc.arcDegrees),
      9,
    );
    expect(solarArc.angles?.midheaven).toBeCloseTo(
      normalizeDegrees(natal.houses!.midheaven + solarArc.arcDegrees),
      9,
    );
  });

  it("finds aspects to the natal chart within 1°, in natal houses", () => {
    const solarArc = createSolarArc(natal, FOR_DATE);

    expect(
      solarArc.aspects.every(
        (aspect) => aspect.orbDegrees <= SOLAR_ARC_MAX_ORB_DEGREES,
      ),
    ).toBe(true);
    expect(solarArc.inNatalHouses?.[Body.Sun]).toBeGreaterThanOrEqual(1);
  });

  it("has no angles or houses without a birth time", () => {
    const timeless = createChart({ ...natal.details, time: undefined });
    const solarArc = createSolarArc(timeless, FOR_DATE);

    expect(solarArc.angles).toBeUndefined();
    expect(solarArc.inNatalHouses).toBeUndefined();
  });

  it("throws for a date before the birth", () => {
    expect(() =>
      createSolarArc(natal, { year: 1999, month: 1, day: 1 }),
    ).toThrow("Choose a date from the birth onwards.");
  });
});
