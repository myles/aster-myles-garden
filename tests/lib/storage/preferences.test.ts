import { describe, expect, it } from "vitest";

import { AspectSet, OrbSize } from "@/lib/astrology/aspects";
import { Ayanamsa } from "@/lib/astrology/ayanamsa";
import { HouseSystem } from "@/lib/astrology/houses";
import {
  PREFERENCES_KEY,
  readPreferences,
  writePreferences,
} from "@/lib/storage/preferences";

import { FullStorage, MemoryStorage } from "../../fixtures/storage";

const PREFERENCES = {
  houseSystem: HouseSystem.WholeSign,
  aspectSettings: { aspectSet: AspectSet.All, orbSize: OrbSize.Tight },
};

describe("readPreferences", () => {
  it("is undefined when nothing's been saved", () => {
    expect(readPreferences(new MemoryStorage())).toBeUndefined();
  });

  it("reads back what was written", () => {
    const storage = new MemoryStorage();

    writePreferences(storage, PREFERENCES);

    expect(readPreferences(storage)).toEqual(PREFERENCES);
  });

  it("reads back a sidereal zodiac", () => {
    const storage = new MemoryStorage();
    const sidereal = { ...PREFERENCES, ayanamsa: Ayanamsa.Raman };

    writePreferences(storage, sidereal);

    expect(readPreferences(storage)).toEqual(sidereal);
  });

  it("reads back Chiron and high precision", () => {
    const storage = new MemoryStorage();
    const extended = {
      ...PREFERENCES,
      includeChiron: true,
      highPrecision: true,
    };

    writePreferences(storage, extended);

    expect(readPreferences(storage)).toEqual(extended);
  });

  it("reads settings saved before the zodiac could be chosen as tropical", () => {
    const storage = new MemoryStorage();
    storage.setItem(
      PREFERENCES_KEY,
      JSON.stringify({
        version: 1,
        houseSystem: "koch",
        aspectSet: "all",
        orbSize: "tight",
      }),
    );

    expect(readPreferences(storage)?.ayanamsa).toBeUndefined();
  });

  it.each([
    ["isn't JSON", "{"],
    ["is from another version", JSON.stringify({ version: 99 })],
    [
      "names an unknown house system",
      JSON.stringify({
        version: 1,
        houseSystem: "topocentric",
        aspectSet: "all",
        orbSize: "tight",
      }),
    ],
    [
      "names an unknown orb size",
      JSON.stringify({
        version: 1,
        houseSystem: "koch",
        aspectSet: "all",
        orbSize: "huge",
      }),
    ],
    [
      "names an unknown ayanamsa",
      JSON.stringify({
        version: 1,
        houseSystem: "koch",
        aspectSet: "all",
        orbSize: "tight",
        ayanamsa: "moon",
      }),
    ],
    [
      "has a Chiron setting that isn't true or false",
      JSON.stringify({
        version: 1,
        houseSystem: "koch",
        aspectSet: "all",
        orbSize: "tight",
        includeChiron: "yes",
      }),
    ],
  ])("throws when what's stored %s", (_, raw) => {
    const storage = new MemoryStorage();
    storage.setItem(PREFERENCES_KEY, raw);

    expect(() => readPreferences(storage)).toThrow("settings are damaged");
  });
});

describe("writePreferences", () => {
  it("says so when the browser won't save", () => {
    expect(() => writePreferences(new FullStorage(), PREFERENCES)).toThrow(
      "wouldn't save",
    );
  });
});
