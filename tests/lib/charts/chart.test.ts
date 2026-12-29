import { readFileSync } from "node:fs";
import { beforeAll, describe, expect, it } from "vitest";

import {
  ASPECT_INFO,
  AspectRank,
  AspectSet,
  DEFAULT_ASPECT_SETTINGS,
} from "@/lib/astrology/aspects";
import { Ayanamsa } from "@/lib/astrology/ayanamsa";
import { Body } from "@/lib/astrology/bodies";
import { HOUSE_COUNT, HouseSystem } from "@/lib/astrology/houses";
import { getSign, normalizeDegrees } from "@/lib/astrology/zodiac";
import {
  canCalculateDate,
  canCalculateMoment,
  createChart,
  createChartAt,
  isChironMissing,
  usesFallbackHouses,
  type Chart,
} from "@/lib/charts/chart";
import { loadEphemeris, loadEphemerisFiles } from "@/lib/engine/ephemeris";

import { CHART, CHART_WITHOUT_TIME, POLAR_CHART } from "../../fixtures/chart";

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

function sunAt(chart: Chart): number {
  return chart.bodies.find((body) => body.body === Body.Sun)!.longitude;
}

describe("createChart", () => {
  let chart: Chart;

  beforeAll(async () => {
    await loadEphemeris(WASM_DATA_URL);
    chart = createChart({
      date: { year: 2000, month: 1, day: 1 },
      time: { hour: 7, minute: 0 },
      place: TORONTO,
      houseSystem: HouseSystem.Placidus,
    });
  });

  it("adds the Part of Fortune and the Vertex", () => {
    const find = (body: Body) =>
      chart.bodies.find((placed) => placed.body === body)!;
    const sun = find(Body.Sun);
    const moon = find(Body.Moon);
    const houses = chart.houses!;

    // 07:00 in Toronto on 1 January: before sunrise, so a night chart.
    expect(find(Body.PartOfFortune).longitude).toBeCloseTo(
      normalizeDegrees(houses.ascendant + sun.longitude - moon.longitude),
      9,
    );
    expect(find(Body.Vertex).longitude).toBe(houses.vertex);
    expect(find(Body.Vertex).house).toBeGreaterThanOrEqual(1);
  });

  it("finds only major aspects by default", () => {
    const ranks = chart.aspects.map((aspect) => ASPECT_INFO[aspect.type].rank);
    expect(new Set(ranks)).toEqual(new Set([AspectRank.Major]));
  });

  it("adds minor aspects when the settings ask", () => {
    const withMinor = createChart({
      ...chart.details,
      aspectSettings: { ...DEFAULT_ASPECT_SETTINGS, aspectSet: AspectSet.All },
    });
    const minor = withMinor.aspects.filter(
      (aspect) => ASPECT_INFO[aspect.type].rank === AspectRank.Minor,
    );

    expect(minor.length).toBeGreaterThan(0);
    expect(withMinor.aspects).toEqual(expect.arrayContaining(chart.aspects));
  });

  it("can be cast for an exact moment, to the second", () => {
    const at = new Date("2000-01-01T12:00:30Z");
    const exact = createChartAt(chart.details, at);

    expect(exact.bornAt).toBe(at);
    expect(exact.julianDay).toBeCloseTo(chart.julianDay + 30 / 86_400, 9);
    // The Sun moves about 1° a day, so 30 seconds is about 0.0004°.
    expect(sunAt(exact) - sunAt(chart)).toBeCloseTo(0.0004, 4);
    expect(exact.houses?.ascendant).not.toBe(chart.houses?.ascendant);
  });

  it("converts local birth time to UT", () => {
    expect(chart.bornAt.toISOString()).toBe("2000-01-01T12:00:00.000Z");
    expect(chart.julianDay).toBe(2_451_545);
  });

  it("places every body in a house", () => {
    for (const body of chart.bodies) {
      expect(body.house).toBeGreaterThanOrEqual(1);
      expect(body.house).toBeLessThanOrEqual(HOUSE_COUNT);
    }
  });

  it("puts the Sun just below the horizon before sunrise", () => {
    // Sunrise in Toronto on 1 January is about 07:51, so at 07:00 the Sun
    // is just below the eastern horizon — the end of the 1st house.
    const sun = chart.bodies.find((body) => body.body === Body.Sun);
    expect(sun?.house).toBe(1);
  });

  it("flags retrograde bodies from their speed", () => {
    for (const body of chart.bodies) {
      expect(body.isRetrograde).toBe(body.speed < 0);
    }
  });
});

describe("createChart in the sidereal zodiac", () => {
  const DETAILS = {
    date: { year: 2000, month: 1, day: 1 },
    time: { hour: 7, minute: 0 },
    place: TORONTO,
    houseSystem: HouseSystem.Placidus,
  };

  beforeAll(() => loadEphemeris(WASM_DATA_URL));

  it("moves every body back by the ayanamsa", () => {
    const tropical = createChart(DETAILS);
    const sidereal = createChart({ ...DETAILS, ayanamsa: Ayanamsa.Lahiri });

    expect(sidereal.ayanamsaDegrees).toBeCloseTo(23.86, 1);
    // The Sun at 10° Capricorn tropical is in Sagittarius sidereally.
    expect(sunAt(tropical) - sunAt(sidereal)).toBeCloseTo(
      sidereal.ayanamsaDegrees!,
      6,
    );
    expect(getSign(sunAt(sidereal)).name).toBe("Sagittarius");
  });

  it("has no ayanamsa in the tropical zodiac", () => {
    expect(createChart(DETAILS).ayanamsaDegrees).toBeUndefined();
  });

  it("places bodies in the sidereal houses", () => {
    const sidereal = createChart({ ...DETAILS, ayanamsa: Ayanamsa.Lahiri });
    const tropical = createChart(DETAILS);

    // Houses and bodies move together, so each stays in its house.
    expect(sidereal.bodies.map((b) => b.house)).toEqual(
      tropical.bodies.map((b) => b.house),
    );
  });

  it("names the signs a body may be in without a birth time", () => {
    const sidereal = createChart({
      ...DETAILS,
      time: undefined,
      ayanamsa: Ayanamsa.Lahiri,
    });
    const sun = sidereal.bodies.find((b) => b.body === Body.Sun)!;

    expect(sun.possibleSigns?.map((sign) => sign.name)).toEqual([
      "Sagittarius",
    ]);
  });
});

describe("createChart without a birth time", () => {
  let quiet: Chart;
  let cusp: Chart;

  beforeAll(async () => {
    await loadEphemeris(WASM_DATA_URL);
    quiet = createChart({
      date: { year: 2000, month: 1, day: 1 },
      place: TORONTO,
      houseSystem: HouseSystem.Placidus,
    });
    // The Sun enters Aquarius and the Moon enters Leo during this day.
    cusp = createChart({
      date: { year: 2000, month: 1, day: 20 },
      place: TORONTO,
      houseSystem: HouseSystem.Placidus,
    });
  });

  it("calculates for local noon", () => {
    expect(quiet.bornAt.toISOString()).toBe("2000-01-01T17:00:00.000Z");
  });

  it("leaves out the points found from the houses", () => {
    const bodies = quiet.bodies.map((placed) => placed.body);

    expect(bodies).not.toContain(Body.PartOfFortune);
    expect(bodies).not.toContain(Body.Vertex);
  });

  it("leaves out houses, which need a birth time", () => {
    expect(quiet.houses).toBeUndefined();
    for (const body of quiet.bodies) {
      expect(body.house).toBeUndefined();
    }
  });

  it("keeps the aspects", () => {
    expect(quiet.aspects.length).toBeGreaterThan(0);
  });

  it("gives one possible sign when a body stays put all day", () => {
    expect(signNames(quiet, Body.Moon)).toEqual(["Scorpio"]);
  });

  it("gives both signs when a body changes sign that day", () => {
    expect(signNames(cusp, Body.Sun)).toEqual(["Capricorn", "Aquarius"]);
    expect(signNames(cusp, Body.Moon)).toEqual(["Cancer", "Leo"]);
    expect(signNames(cusp, Body.Mars)).toEqual(["Pisces"]);
  });

  it("leaves possible signs out when the time is known", () => {
    const known = createChart({
      date: { year: 2000, month: 1, day: 20 },
      time: { hour: 12, minute: 0 },
      place: TORONTO,
      houseSystem: HouseSystem.Placidus,
    });

    for (const body of known.bodies) {
      expect(body.possibleSigns).toBeUndefined();
    }
  });
});

describe("usesFallbackHouses", () => {
  it("is true when the houses were cast with another system", () => {
    expect(usesFallbackHouses(POLAR_CHART)).toBe(true);
  });

  it("is false when the houses use the system asked for", () => {
    expect(usesFallbackHouses(CHART)).toBe(false);
  });

  it("is false without houses", () => {
    expect(usesFallbackHouses(CHART_WITHOUT_TIME)).toBe(false);
  });
});

describe("canCalculateMoment", () => {
  it("accepts moments the engine covers", () => {
    expect(canCalculateMoment(new Date("2000-01-01T12:00:00Z"))).toBe(true);
    expect(canCalculateMoment(new Date("3003-04-28T23:59:00Z"))).toBe(true);
  });

  it("rejects moments past its end", () => {
    expect(canCalculateMoment(new Date("3003-04-29T00:01:00Z"))).toBe(false);
    expect(canCalculateMoment(new Date("9999-01-01T00:00:00Z"))).toBe(false);
  });
});

describe("canCalculateDate", () => {
  it("accepts dates the engine covers", () => {
    const date = { year: 1, month: 1, day: 1 };

    expect(canCalculateDate(date, "UTC")).toBe(true);
  });

  it("checks the whole local day", () => {
    // 28 April 3003 ends after the engine does, west of UTC.
    const date = { year: 3003, month: 4, day: 28 };

    expect(canCalculateDate(date, "UTC")).toBe(true);
    expect(canCalculateDate(date, "America/Toronto")).toBe(false);
  });

  it("rejects dates past its end", () => {
    expect(canCalculateDate({ year: 9999, month: 1, day: 1 }, "UTC")).toBe(
      false,
    );
  });
});

const signNames = (chart: Chart, body: Body) =>
  chart.bodies
    .find((placed) => placed.body === body)
    ?.possibleSigns?.map((sign) => sign.name);

describe("createChart with Chiron", () => {
  const details = {
    date: { year: 2000, month: 1, day: 1 },
    time: { hour: 7, minute: 0 },
    place: TORONTO,
    houseSystem: HouseSystem.Placidus,
    includeChiron: true,
  };

  beforeAll(async () => {
    await loadEphemeris(WASM_DATA_URL);
    await loadEphemerisFiles(
      { includeChiron: true, highPrecision: false },
      (name) => ({ name, data: readFileSync(`public/ephemeris/${name}`) }),
    );
  });

  it("places Chiron in a house and aspects it", () => {
    const chart = createChart(details);
    const chiron = chart.bodies.find((placed) => placed.body === Body.Chiron);

    expect(chiron?.house).toBeGreaterThanOrEqual(1);
    expect(isChironMissing(chart)).toBe(false);
    expect(
      createChart({ ...details, includeChiron: false }).bodies.map(
        (placed) => placed.body,
      ),
    ).not.toContain(Body.Chiron);
    expect(
      chart.aspects.some(
        (aspect) =>
          aspect.first === Body.Chiron || aspect.second === Body.Chiron,
      ),
    ).toBe(true);
  });

  it("says when Chiron couldn't be placed", () => {
    const chart = createChart({
      ...details,
      date: { year: 1750, month: 6, day: 1 },
    });

    expect(isChironMissing(chart)).toBe(true);
  });
});
