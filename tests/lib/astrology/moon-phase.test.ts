import { describe, expect, it } from "vitest";

import { Body } from "@/lib/astrology/bodies";
import {
  findChartMoonPhase,
  findMoonPhase,
  formatMoonPhase,
  MoonPhase,
} from "@/lib/astrology/moon-phase";

describe("findMoonPhase", () => {
  it.each([
    [0, MoonPhase.New],
    [355, MoonPhase.New],
    [5, MoonPhase.New],
    [45, MoonPhase.WaxingCrescent],
    [92, MoonPhase.FirstQuarter],
    [124, MoonPhase.WaxingGibbous],
    [180, MoonPhase.Full],
    [200, MoonPhase.WaningGibbous],
    [270, MoonPhase.LastQuarter],
    [300, MoonPhase.WaningCrescent],
  ])("names an elongation of %i° as %s", (elongation, phase) => {
    expect(findMoonPhase(100, 100 + elongation).phase).toBe(phase);
  });

  it("measures the Moon ahead of the Sun round the zodiac", () => {
    const reading = findMoonPhase(350, 20);

    expect(reading.elongation).toBeCloseTo(30);
  });

  it("works out the lit share from the elongation", () => {
    expect(findMoonPhase(0, 0).illumination).toBeCloseTo(0);
    expect(findMoonPhase(0, 90).illumination).toBeCloseTo(0.5);
    expect(findMoonPhase(0, 180).illumination).toBeCloseTo(1);
    expect(findMoonPhase(0, 124).illumination).toBeCloseTo(0.78, 2);
  });
});

describe("findChartMoonPhase", () => {
  it("reads the Sun and Moon from a chart's bodies", () => {
    const reading = findChartMoonPhase([
      { body: Body.Sun, longitude: 10 },
      { body: Body.Moon, longitude: 190 },
    ]);

    expect(reading?.phase).toBe(MoonPhase.Full);
  });

  it("is undefined without the Moon", () => {
    expect(findChartMoonPhase([{ body: Body.Sun, longitude: 10 }])).toBe(
      undefined,
    );
  });
});

describe("formatMoonPhase", () => {
  it("names the phase and the lit share", () => {
    expect(formatMoonPhase(findMoonPhase(0, 124))).toBe(
      "Waxing gibbous, 78% lit",
    );
  });

  it("calls the share approximate without a birth time", () => {
    expect(formatMoonPhase(findMoonPhase(0, 180), false)).toBe(
      "Full Moon, about 100% lit",
    );
  });
});
