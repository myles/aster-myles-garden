import { afterEach, describe, expect, it, vi } from "vitest";

import { SOLAR_ARC_PATH } from "@/lib/api/paths";
import { type SolarArcV1 } from "@/lib/api/schemas";
import { handleSolarArcRequest } from "@/lib/api/solar-arc";
import { parseShareHash } from "@/lib/share";

import { NATAL, postJson } from "./post";

const postSolarArc = (body: unknown) =>
  postJson<SolarArcV1>(handleSolarArcRequest, SOLAR_ARC_PATH, body);

afterEach(() => {
  vi.useRealTimers();
});

describe("handleSolarArcRequest", () => {
  it("directs every natal point by the solar arc", async () => {
    const { status, data } = await postSolarArc({
      natal: NATAL,
      date: "2020-05-15",
    });

    expect(status).toBe(200);
    expect(data.date).toBe("2020-05-15");
    // Thirty years lived: about thirty degrees of arc.
    expect(data.arcDegrees).toBeGreaterThan(28);
    expect(data.arcDegrees).toBeLessThan(31);
    expect(data.maxOrbDegrees).toBe(1);
    expect(data.bodies).toHaveLength(data.natal.bodies.length);
    expect(data.ascendant?.label).toBeTruthy();
    expect(data.aspects.every((a) => a.orbDegrees <= 1)).toBe(true);
  });

  it("links to the directions", async () => {
    const { data } = await postSolarArc({ natal: NATAL, date: "2020-05-15" });

    expect(
      parseShareHash(new URL(data.shareUrl).hash)?.solarArcForDate,
    ).toEqual({ year: 2020, month: 5, day: 15 });
  });

  it("defaults to today in UTC", async () => {
    vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-11-18T23:30Z") });

    expect((await postSolarArc({ natal: NATAL })).data.date).toBe("2026-11-18");
  });

  it("answers a date before the birth with a 400", async () => {
    const { status, data } = await postSolarArc({
      natal: NATAL,
      date: "1980-01-01",
    });

    expect(status).toBe(400);
    expect(data).toEqual({ error: "Choose a date from the birth onwards." });
  });
});
