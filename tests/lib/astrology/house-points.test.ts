import { describe, expect, it } from "vitest";

import { Body } from "@/lib/astrology/bodies";
import {
  findHousePoints,
  findPartOfFortune,
  isDayChart,
} from "@/lib/astrology/house-points";
import { HouseSystem } from "@/lib/astrology/houses";

describe("isDayChart", () => {
  it("is a day chart with the Sun above the horizon", () => {
    // Ascendant 0°: houses 7 to 12 run from 180° round to 360°.
    expect(isDayChart(270, 0)).toBe(true);
    expect(isDayChart(90, 0)).toBe(false);
  });

  it("measures from the ascendant across 0° Aries", () => {
    expect(isDayChart(30, 200)).toBe(true);
    expect(isDayChart(300, 200)).toBe(false);
  });
});

describe("findPartOfFortune", () => {
  it("adds the Moon less the Sun to the ascendant by day", () => {
    expect(findPartOfFortune(270, 300, 0)).toBe(30);
  });

  it("adds the Sun less the Moon by night", () => {
    expect(findPartOfFortune(90, 120, 0)).toBe(330);
  });
});

describe("findHousePoints", () => {
  const houses = {
    cusps: Array.from({ length: 12 }, (_, i) => i * 30),
    ascendant: 0,
    midheaven: 270,
    vertex: 185,
    houseSystem: HouseSystem.Equal,
  };

  it("gives the Part of Fortune and the Vertex", () => {
    const points = findHousePoints(
      [
        { body: Body.Sun, longitude: 270, latitude: 0, speed: 1 },
        { body: Body.Moon, longitude: 300, latitude: 5, speed: 13 },
      ],
      houses,
    );

    expect(points).toEqual([
      { body: Body.PartOfFortune, longitude: 30, latitude: 0, speed: 0 },
      { body: Body.Vertex, longitude: 185, latitude: 0, speed: 0 },
    ]);
  });

  it("leaves out the Part of Fortune without the Sun and Moon", () => {
    expect(findHousePoints([], houses).map((point) => point.body)).toEqual([
      Body.Vertex,
    ]);
  });
});
