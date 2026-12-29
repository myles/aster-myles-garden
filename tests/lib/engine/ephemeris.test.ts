import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";

import { Body, EPHEMERIS_BODIES } from "@/lib/astrology/bodies";
import { HouseSystem } from "@/lib/astrology/houses";
import {
  calculateBodies,
  calculateBody,
  calculateHouses,
  loadEphemeris,
  loadEphemerisFiles,
} from "@/lib/engine/ephemeris";
import { listEphemerisFiles } from "@/lib/engine/ephemeris-codes";

const J2000_JULIAN_DAY = 2_451_545;
const LONDON = { latitude: 51.5085, longitude: -0.1257 };

// Node's fetch can't read file: URLs, so hand the module a data URL.
const WASM_PATH = "node_modules/@swisseph/browser/dist/swisseph.wasm";
const WASM_DATA_URL =
  "data:application/wasm;base64," + readFileSync(WASM_PATH).toString("base64");

beforeAll(() => loadEphemeris(WASM_DATA_URL));

describe("calculateBodies", () => {
  it("returns every body", () => {
    const bodies = calculateBodies(J2000_JULIAN_DAY).map((b) => b.body);
    expect(bodies).toEqual(EPHEMERIS_BODIES);
  });

  it("places the Sun at J2000.0", () => {
    const sun = calculateBodies(J2000_JULIAN_DAY).find(
      (position) => position.body === Body.Sun,
    );
    // Apparent geocentric longitude, 2000-01-01 12:00 UT.
    expect(sun?.longitude).toBeCloseTo(280.369, 2);
    expect(sun?.speed).toBeGreaterThan(0);
  });

  it("places the South Node opposite the North Node", () => {
    const positions = calculateBodies(J2000_JULIAN_DAY);
    const north = positions.find((p) => p.body === Body.NorthNode);
    const south = positions.find((p) => p.body === Body.SouthNode);

    expect(north).toBeDefined();
    expect(south?.longitude).toBeCloseTo((north!.longitude + 180) % 360, 6);
    expect(south?.latitude).toBeCloseTo(-north!.latitude, 6);
    expect(south?.speed).toBe(north!.speed);
  });

  it("places Lilith at the mean lunar apogee", () => {
    const lilith = calculateBodies(J2000_JULIAN_DAY).find(
      (position) => position.body === Body.Lilith,
    );
    // The mean lunar perigee at J2000.0 is 83.353° (Meeus); the apogee is
    // opposite. The engine's corrections move it about 0.1°, while the
    // osculating apogee would be off by degrees.
    expect(lilith?.longitude).toBeCloseTo(263.35, 0);
  });
});

describe("calculateBody", () => {
  it.each(EPHEMERIS_BODIES)("matches calculateBodies for %s", (body) => {
    const all = calculateBodies(J2000_JULIAN_DAY);

    expect(calculateBody(J2000_JULIAN_DAY, body)).toEqual(
      all.find((position) => position.body === body),
    );
  });
});

describe("calculateHouses", () => {
  it("returns 12 cusps with the first on the ascendant", () => {
    const houses = calculateHouses(
      J2000_JULIAN_DAY,
      LONDON.latitude,
      LONDON.longitude,
      HouseSystem.Placidus,
    );

    expect(houses.cusps).toHaveLength(12);
    expect(houses.cusps[0]).toBeCloseTo(houses.ascendant, 6);
    expect(houses.cusps[9]).toBeCloseTo(houses.midheaven, 6);
  });

  it("starts whole sign houses on sign boundaries", () => {
    const houses = calculateHouses(
      J2000_JULIAN_DAY,
      LONDON.latitude,
      LONDON.longitude,
      HouseSystem.WholeSign,
    );

    for (const cusp of houses.cusps) {
      expect(cusp % 30).toBeCloseTo(0, 6);
    }
  });
});

// The site serves these; under Node they're read from disk.
const readEphemerisFile = (name: string) => ({
  name,
  data: readFileSync(`public/ephemeris/${name}`),
});

const WITH_CHIRON = { includeChiron: true, highPrecision: false };
const HIGH_PRECISION = { includeChiron: false, highPrecision: true };
// 1 January 1700: before the asteroid file starts.
const BEFORE_FILES_JULIAN_DAY = 2_342_032.5;

describe("listEphemerisFiles", () => {
  it("needs no files by default", () => {
    expect(
      listEphemerisFiles({ includeChiron: false, highPrecision: false }),
    ).toEqual([]);
  });

  it("needs the asteroid file for Chiron, the rest for high precision", () => {
    expect(listEphemerisFiles(WITH_CHIRON)).toEqual(["seas_18.se1"]);
    expect(listEphemerisFiles(HIGH_PRECISION)).toEqual([
      "sepl_18.se1",
      "semo_18.se1",
    ]);
  });
});

describe("Chiron and high precision", () => {
  beforeAll(() =>
    loadEphemerisFiles(
      { includeChiron: true, highPrecision: true },
      readEphemerisFile,
    ),
  );

  it("adds Chiron after Pluto when asked", () => {
    const bodies = calculateBodies(J2000_JULIAN_DAY, WITH_CHIRON);
    const order = bodies.map((position) => position.body);

    expect(order.indexOf(Body.Chiron)).toBe(order.indexOf(Body.Pluto) + 1);
    // Chiron was at about 11° 37′ Sagittarius at J2000.0.
    expect(
      bodies.find((position) => position.body === Body.Chiron)?.longitude,
    ).toBeCloseTo(251.62, 1);
  });

  it("leaves Chiron out unless asked", () => {
    expect(
      calculateBodies(J2000_JULIAN_DAY).map((position) => position.body),
    ).not.toContain(Body.Chiron);
  });

  it("leaves Chiron out before the asteroid file starts", () => {
    expect(
      calculateBodies(BEFORE_FILES_JULIAN_DAY, WITH_CHIRON).map(
        (position) => position.body,
      ),
    ).not.toContain(Body.Chiron);
  });

  it("matches calculateBodies for Chiron alone", () => {
    expect(calculateBody(J2000_JULIAN_DAY, Body.Chiron, WITH_CHIRON)).toEqual(
      calculateBodies(J2000_JULIAN_DAY, WITH_CHIRON).find(
        (position) => position.body === Body.Chiron,
      ),
    );
  });

  it("reads the planets from the files at high precision", () => {
    const standard = calculateBodies(J2000_JULIAN_DAY);
    const precise = calculateBodies(J2000_JULIAN_DAY, HIGH_PRECISION);

    // The two agree to well under a minute of arc, but aren't identical.
    precise.forEach((position, index) => {
      expect(position.longitude).toBeCloseTo(standard[index].longitude, 2);
    });
    expect(precise.some((p, i) => p.longitude !== standard[i].longitude)).toBe(
      true,
    );
  });

  it("falls back to the standard formulas outside the files", () => {
    const standard = calculateBodies(BEFORE_FILES_JULIAN_DAY);
    const fallback = calculateBodies(BEFORE_FILES_JULIAN_DAY, HIGH_PRECISION);

    fallback.forEach((position, index) => {
      expect(position.body).toBe(standard[index].body);
      expect(position.longitude).toBeCloseTo(standard[index].longitude, 4);
    });
  });
});
