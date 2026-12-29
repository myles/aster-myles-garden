import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";

import { HouseSystem } from "@/lib/astrology/houses";
import {
  createChart,
  createChartAt,
  type BirthDetails,
  type Chart,
} from "@/lib/charts/chart";
import {
  createDavison,
  DAVISON_TIME_ZONE,
  findMidpointPlace,
} from "@/lib/charts/davison";
import { loadEphemeris } from "@/lib/engine/ephemeris";
import { fromJulianDay } from "@/lib/time";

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

const LONDON = {
  id: 2643743,
  name: "London",
  region: "England",
  country: "United Kingdom",
  latitude: 51.5085,
  longitude: -0.1257,
  timeZone: "Europe/London",
};

const TOKYO = {
  ...LONDON,
  id: 1850147,
  latitude: 35.6895,
  longitude: 139.6917,
  timeZone: "Asia/Tokyo",
};
const LOS_ANGELES = {
  ...LONDON,
  id: 5368361,
  latitude: 34.0522,
  longitude: -118.2437,
  timeZone: "America/Los_Angeles",
};

const YOURS: BirthDetails = {
  date: { year: 2000, month: 1, day: 1 },
  time: { hour: 7, minute: 0 },
  place: TORONTO,
  houseSystem: HouseSystem.Placidus,
};

const THEIRS: BirthDetails = {
  date: { year: 1990, month: 5, day: 15 },
  time: { hour: 14, minute: 30 },
  place: LONDON,
  houseSystem: HouseSystem.WholeSign,
};

describe("findMidpointPlace", () => {
  it("takes the mean latitude and the midpoint longitude", () => {
    const place = findMidpointPlace(TORONTO, LONDON);

    expect(place.latitude).toBeCloseTo(47.60745, 9);
    expect(place.longitude).toBeCloseTo(-39.76215, 9);
  });

  it("goes the shorter way round, across the date line", () => {
    const place = findMidpointPlace(TOKYO, LOS_ANGELES);

    // Over the Pacific, not 180° away over Europe.
    expect(place.longitude).toBeCloseTo(-169.276, 3);
  });

  it("names the place by its coordinates, on UTC's clock", () => {
    const place = findMidpointPlace(TORONTO, LONDON);

    expect(place).toMatchObject({
      name: "47.61° N, 39.76° W",
      region: "",
      country: "",
      timeZone: DAVISON_TIME_ZONE,
    });
    expect(place.id).toBeUndefined();
  });
});

describe("createDavison", () => {
  let yours: Chart;
  let theirs: Chart;

  beforeAll(async () => {
    await loadEphemeris(WASM_DATA_URL);
    yours = createChart(YOURS);
    theirs = createChart(THEIRS);
  });

  it("keeps both charts, yours first", () => {
    const davison = createDavison(yours, theirs);

    expect(davison.first).toBe(yours);
    expect(davison.second).toBe(theirs);
  });

  it("is cast for the moment halfway between the births", () => {
    const { chart } = createDavison(yours, theirs);
    const midpoint = (yours.julianDay + theirs.julianDay) / 2;

    expect(chart.julianDay).toBeCloseTo(midpoint, 6);
    expect(chart.bornAt).toEqual(fromJulianDay(midpoint));
    // 15 May 1990 and 1 Jan 2000 meet in the middle of March 1995.
    expect(chart.details.date).toEqual({ year: 1995, month: 3, day: 9 });
  });

  it("is cast at the midpoint place, with your settings", () => {
    const { chart } = createDavison(yours, theirs);

    expect(chart.details.place).toEqual(findMidpointPlace(TORONTO, LONDON));
    expect(chart.details.houseSystem).toBe(HouseSystem.Placidus);
  });

  it("is a real sky: the same as a chart cast for that moment", () => {
    const { chart } = createDavison(yours, theirs);
    const direct = createChartAt(chart.details, chart.bornAt);

    expect(chart.bodies).toEqual(direct.bodies);
    expect(chart.houses).toEqual(direct.houses);
    expect(chart.aspects).toEqual(direct.aspects);
    // Unlike a composite's, its planets move.
    expect(chart.bodies.some((placed) => placed.speed !== 0)).toBe(true);
  });

  it("has houses when both birth times are known", () => {
    const { chart } = createDavison(yours, theirs);

    expect(chart.details.time).toBeDefined();
    expect(chart.houses?.cusps).toHaveLength(12);
  });

  it("has no houses when either birth time is unknown", () => {
    const timeless = createChart({ ...THEIRS, time: undefined });
    const { chart } = createDavison(yours, timeless);

    expect(chart.details.time).toBeUndefined();
    expect(chart.houses).toBeUndefined();
    expect(chart.bodies.every((placed) => !placed.house)).toBe(true);
    // The signs a body passes through on a UTC day aren't its range.
    expect(chart.bodies.every((placed) => !placed.possibleSigns)).toBe(true);
  });
});
