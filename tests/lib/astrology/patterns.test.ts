import { describe, expect, it } from "vitest";

import {
  AspectSet,
  findAspects,
  OrbSize,
  type AspectSettings,
} from "@/lib/astrology/aspects";
import { Body } from "@/lib/astrology/bodies";
import {
  describePattern,
  findAspectPatterns,
  PatternType,
} from "@/lib/astrology/patterns";

const ALL_ASPECTS: AspectSettings = {
  aspectSet: AspectSet.All,
  orbSize: OrbSize.Standard,
};

/** Bodies at the given longitudes, with the aspects the chart would find. */
function patternsAt(
  longitudes: Partial<Record<Body, number>>,
  settings?: AspectSettings,
) {
  const positions = Object.entries(longitudes).map(([body, longitude]) => ({
    body: body as Body,
    longitude: longitude!,
    latitude: 0,
    speed: 1,
  }));
  return findAspectPatterns(positions, findAspects(positions, settings));
}

describe("findAspectPatterns", () => {
  it("finds a grand trine", () => {
    const patterns = patternsAt({
      [Body.Sun]: 10,
      [Body.Moon]: 130,
      [Body.Jupiter]: 250,
    });

    expect(patterns).toEqual([
      expect.objectContaining({
        type: PatternType.GrandTrine,
        bodies: [Body.Sun, Body.Moon, Body.Jupiter],
      }),
    ]);
    expect(patterns[0].aspects).toHaveLength(3);
  });

  it("finds a T-square, with its apex last", () => {
    const patterns = patternsAt({
      [Body.Sun]: 10,
      [Body.Mars]: 100,
      [Body.Saturn]: 190,
    });

    expect(patterns).toEqual([
      expect.objectContaining({
        type: PatternType.TSquare,
        bodies: [Body.Sun, Body.Saturn, Body.Mars],
      }),
    ]);
    expect(describePattern(patterns[0])).toBe(
      "Sun opposite Saturn, both square Mars",
    );
  });

  it("names a grand cross instead of its four T-squares", () => {
    const patterns = patternsAt({
      [Body.Sun]: 10,
      [Body.Mars]: 100,
      [Body.Saturn]: 190,
      [Body.Pluto]: 280,
    });

    expect(patterns.map((pattern) => pattern.type)).toEqual([
      PatternType.GrandCross,
    ]);
    expect(patterns[0].aspects).toHaveLength(6);
  });

  it("finds a yod only when minor aspects are found", () => {
    const longitudes = {
      [Body.Venus]: 0,
      [Body.Mars]: 60,
      [Body.Saturn]: 210,
    };

    expect(patternsAt(longitudes)).toEqual([]);
    expect(patternsAt(longitudes, ALL_ASPECTS)).toEqual([
      expect.objectContaining({
        type: PatternType.Yod,
        bodies: [Body.Venus, Body.Mars, Body.Saturn],
      }),
    ]);
  });

  it("names a kite instead of the grand trine inside it", () => {
    const patterns = patternsAt({
      [Body.Sun]: 10,
      [Body.Moon]: 130,
      [Body.Jupiter]: 250,
      [Body.Saturn]: 190,
    });

    expect(patterns).toEqual([
      expect.objectContaining({
        type: PatternType.Kite,
        bodies: [Body.Sun, Body.Moon, Body.Jupiter, Body.Saturn],
      }),
    ]);
    expect(describePattern(patterns[0])).toBe(
      "Sun, Moon and Jupiter in a grand trine, with Saturn opposite one corner",
    );
  });

  it("finds a stellium of three planets in one sign", () => {
    const patterns = patternsAt({
      [Body.Sun]: 271,
      [Body.Mercury]: 285,
      [Body.Venus]: 298,
    });

    const stellium = patterns.find(
      (pattern) => pattern.type === PatternType.Stellium,
    );
    expect(stellium?.bodies).toEqual([Body.Sun, Body.Mercury, Body.Venus]);
    expect(describePattern(stellium!)).toBe(
      "Sun, Mercury and Venus in Capricorn",
    );
  });

  it("leaves points out of stelliums", () => {
    const patterns = patternsAt({
      [Body.Sun]: 271,
      [Body.Mercury]: 285,
      [Body.NorthNode]: 298,
    });

    expect(patterns).toEqual([]);
  });
});
