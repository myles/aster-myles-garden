import { describe, expect, it } from "vitest";

import { findBalance } from "@/lib/astrology/balance";
import { Body } from "@/lib/astrology/bodies";

describe("findBalance", () => {
  const balance = findBalance([
    { body: Body.Sun, longitude: 280 }, // Capricorn: earth, cardinal
    { body: Body.Moon, longitude: 125 }, // Leo: fire, fixed
    { body: Body.Mars, longitude: 100 }, // Cancer: water, cardinal
    { body: Body.Venus, longitude: 250 }, // Sagittarius: fire, mutable
    { body: Body.NorthNode, longitude: 10 }, // a point: not counted
  ]);

  it("names the planets in each element, in chart order", () => {
    expect(balance.elements).toEqual([
      { key: "fire", bodies: [Body.Moon, Body.Venus] },
      { key: "earth", bodies: [Body.Sun] },
      { key: "air", bodies: [] },
      { key: "water", bodies: [Body.Mars] },
    ]);
  });

  it("names the planets in each modality", () => {
    expect(balance.modalities).toEqual([
      { key: "cardinal", bodies: [Body.Sun, Body.Mars] },
      { key: "fixed", bodies: [Body.Moon] },
      { key: "mutable", bodies: [Body.Venus] },
    ]);
  });
});
