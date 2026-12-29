import { describe, expect, it } from "vitest";

import { Body } from "@/lib/astrology/bodies";
import {
  Dignity,
  findChartRuler,
  findDignities,
  formatDignities,
} from "@/lib/astrology/dignities";
import { SIGNS } from "@/lib/astrology/zodiac";

/** The middle of a sign, by name. */
function inSign(name: string): number {
  return SIGNS.findIndex((sign) => sign.name === name) * 30 + 15;
}

describe("findDignities", () => {
  it.each([
    [Body.Sun, "Leo", [Dignity.Rulership]],
    [Body.Sun, "Aquarius", [Dignity.Detriment]],
    [Body.Sun, "Aries", [Dignity.Exaltation]],
    [Body.Sun, "Libra", [Dignity.Fall]],
    [Body.Mars, "Scorpio", [Dignity.Rulership]],
    [Body.Venus, "Virgo", [Dignity.Fall]],
    [Body.Saturn, "Cancer", [Dignity.Detriment]],
    [Body.Mercury, "Virgo", [Dignity.Rulership, Dignity.Exaltation]],
    [Body.Mercury, "Pisces", [Dignity.Detriment, Dignity.Fall]],
    [Body.Jupiter, "Gemini", [Dignity.Detriment]],
    [Body.Moon, "Gemini", []],
  ])("finds %s in %s", (body, sign, dignities) => {
    expect(findDignities(body, inSign(sign))).toEqual(dignities);
  });

  it("gives the outer planets their modern rulerships alone", () => {
    expect(findDignities(Body.Pluto, inSign("Scorpio"))).toEqual([
      Dignity.Rulership,
    ]);
    expect(findDignities(Body.Uranus, inSign("Leo"))).toEqual([
      Dignity.Detriment,
    ]);
    expect(findDignities(Body.Neptune, inSign("Cancer"))).toEqual([]);
  });

  it("gives points no dignities", () => {
    expect(findDignities(Body.NorthNode, inSign("Leo"))).toEqual([]);
  });
});

describe("formatDignities", () => {
  it("lists dignities in a sentence", () => {
    expect(formatDignities([Dignity.Rulership, Dignity.Exaltation])).toBe(
      "Rulership, exaltation",
    );
    expect(formatDignities([])).toBe("");
  });
});

describe("findChartRuler", () => {
  it("names the traditional ruler of the rising sign", () => {
    expect(findChartRuler(inSign("Leo"))).toEqual({
      rising: SIGNS[4],
      ruler: Body.Sun,
      modernRuler: undefined,
    });
  });

  it("names the modern ruler where it differs", () => {
    expect(findChartRuler(inSign("Aquarius"))).toMatchObject({
      ruler: Body.Saturn,
      modernRuler: Body.Uranus,
    });
  });
});
