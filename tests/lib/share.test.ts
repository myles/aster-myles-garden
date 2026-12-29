import { describe, expect, it } from "vitest";

import {
  AspectSet,
  DEFAULT_ASPECT_SETTINGS,
  OrbSize,
} from "@/lib/astrology/aspects";
import { Ayanamsa } from "@/lib/astrology/ayanamsa";
import { HouseSystem } from "@/lib/astrology/houses";
import { ReturnStyle } from "@/lib/charts/returns";
import { ComparisonStyle } from "@/lib/charts/synastry";
import { buildShareUrl, parseShareHash } from "@/lib/share";

import { CHART, CHART_WITHOUT_TIME } from "../fixtures/chart";

const SITE_URL = "https://aster.myles.garden";

describe("buildShareUrl", () => {
  it("encodes the birth details in the home page's hash", () => {
    expect(buildShareUrl(CHART.details, SITE_URL)).toBe(
      "https://aster.myles.garden/#date=2000-01-01&time=12:00" +
        "&place=2643743&house=equal",
    );
  });

  it("pads dates and times the way form inputs hold them", () => {
    const details = {
      ...CHART.details,
      date: { year: 987, month: 3, day: 4 },
      time: { hour: 5, minute: 6 },
    };

    const { hash } = new URL(buildShareUrl(details, SITE_URL));

    expect(parseShareHash(hash)).toMatchObject({
      date: "0987-03-04",
      time: "05:06",
    });
  });

  it("says when the birth time is unknown", () => {
    const url = buildShareUrl(CHART_WITHOUT_TIME.details, SITE_URL);
    expect(url).toContain("&time=unknown&");
  });

  it("keeps the details out of the query string", () => {
    const url = new URL(buildShareUrl(CHART.details, SITE_URL));
    expect(url.search).toBe("");
  });
});

describe("parseShareHash", () => {
  it("reads back what buildShareUrl writes", () => {
    const { hash } = new URL(buildShareUrl(CHART.details, SITE_URL));

    expect(parseShareHash(hash)).toEqual({
      date: "2000-01-01",
      time: "12:00",
      placeId: 2643743,
      houseSystem: HouseSystem.Equal,
      aspectSettings: DEFAULT_ASPECT_SETTINGS,
    });
  });

  it("reads an unknown birth time", () => {
    const shared = parseShareHash("#date=2000-01-01&time=unknown&place=1");
    expect(shared).toMatchObject({ date: "2000-01-01", time: undefined });
  });

  it("accepts an encoded colon in the time", () => {
    const shared = parseShareHash("#date=2000-01-01&time=12%3A00&place=1");
    expect(shared?.time).toBe("12:00");
  });

  it("ignores pages opened without a share link", () => {
    expect(parseShareHash("")).toBeUndefined();
    expect(parseShareHash("#top")).toBeUndefined();
  });

  it("falls back to the default house system", () => {
    const shared = parseShareHash("#date=2000-01-01&time=12:00&place=1");
    expect(shared?.houseSystem).toBe(HouseSystem.Placidus);
  });

  it.each([
    ["a missing place", "#date=2000-01-01&time=12:00", "missing"],
    ["a bad date", "#date=yesterday&time=12:00&place=1", "Invalid date"],
    ["a bad time", "#date=2000-01-01&time=noon&place=1", "Invalid time"],
    [
      "an impossible date and time",
      "#date=2024-02-31&time=99:99&place=1",
      "Invalid date",
    ],
    [
      "an impossible time",
      "#date=2000-01-01&time=24:00&place=1",
      "Invalid time",
    ],
    [
      "an impossible transit date",
      "#date=2000-01-01&time=12:00&place=1&transits=2024-02-31T12:00Z",
      "transit moment",
    ],
    [
      "an impossible transit time",
      "#date=2000-01-01&time=12:00&place=1&transits=2026-11-13T24:00Z",
      "transit moment",
    ],
    ["a bad place", "#date=2000-01-01&time=12:00&place=-4", "place"],
    [
      "an unknown house system",
      "#date=2000-01-01&time=12:00&place=1&house=tarot",
      "house system",
    ],
    [
      "an unknown aspect set",
      "#date=2000-01-01&time=12:00&place=1&aspects=some",
      "aspects",
    ],
    [
      "an unknown orb size",
      "#date=2000-01-01&time=12:00&place=1&orbs=huge",
      "orbs",
    ],
  ])("rejects %s", (_, search, message) => {
    expect(() => parseShareHash(search)).toThrow(message);
  });
});

describe("share links with aspect settings", () => {
  const SETTINGS = { aspectSet: AspectSet.All, orbSize: OrbSize.Wide };

  it("leaves the default settings out", () => {
    expect(buildShareUrl(CHART.details, SITE_URL)).not.toMatch(/aspects|orbs/);
  });

  it("adds settings other than the default", () => {
    const details = { ...CHART.details, aspectSettings: SETTINGS };

    expect(buildShareUrl(details, SITE_URL)).toBe(
      "https://aster.myles.garden/#date=2000-01-01&time=12:00" +
        "&place=2643743&house=equal&aspects=all&orbs=wide",
    );
  });

  it("reads them back", () => {
    const details = { ...CHART.details, aspectSettings: SETTINGS };
    const { hash } = new URL(buildShareUrl(details, SITE_URL));

    expect(parseShareHash(hash)?.aspectSettings).toEqual(SETTINGS);
  });

  it("falls back to the default for either one left out", () => {
    const shared = parseShareHash(
      "#date=2000-01-01&time=12:00&place=1&orbs=tight",
    );

    expect(shared?.aspectSettings).toEqual({
      aspectSet: AspectSet.Major,
      orbSize: OrbSize.Tight,
    });
  });
});

describe("share links for solar arc directions", () => {
  it("adds the date, and reads it back", () => {
    const url = buildShareUrl(CHART.details, SITE_URL, {
      solarArcForDate: { year: 2026, month: 11, day: 14 },
    });

    expect(url).toContain("&solarArc=2026-11-14");
    expect(parseShareHash(new URL(url).hash)?.solarArcForDate).toEqual({
      year: 2026,
      month: 11,
      day: 14,
    });
  });

  it("rejects a date that isn't one", () => {
    expect(() =>
      parseShareHash("#date=2000-01-01&time=12:00&place=1&solarArc=2026-02-30"),
    ).toThrow("The link's solar arc date isn't valid");
  });

  it("can't be shown with progressions", () => {
    expect(() =>
      parseShareHash(
        "#date=2000-01-01&time=12:00&place=1&solarArc=2026-01-01" +
          "&progressed=2026-01-01",
      ),
    ).toThrow("only one of");
  });
});

describe("share links with Chiron and high precision", () => {
  it("adds both, and reads them back", () => {
    const url = buildShareUrl(
      { ...CHART.details, includeChiron: true, highPrecision: true },
      SITE_URL,
    );

    expect(url).toBe(
      "https://aster.myles.garden/#date=2000-01-01&time=12:00" +
        "&place=2643743&house=equal&chiron=on&precision=high",
    );
    expect(parseShareHash(new URL(url).hash)).toMatchObject({
      includeChiron: true,
      highPrecision: true,
    });
  });

  it("leaves both out when they're off", () => {
    const parsed = parseShareHash(
      new URL(buildShareUrl(CHART.details, SITE_URL)).hash,
    );

    expect(parsed?.includeChiron).toBeUndefined();
    expect(parsed?.highPrecision).toBeUndefined();
  });

  it.each([
    ["chiron=yes", "Chiron"],
    ["precision=low", "precision"],
  ])("rejects %s", (param, label) => {
    expect(() =>
      parseShareHash(`#date=2000-01-01&time=12:00&place=1&${param}`),
    ).toThrow(`The link's ${label} setting isn't known`);
  });
});

describe("share links in the sidereal zodiac", () => {
  it("adds the ayanamsa, and reads it back", () => {
    const url = buildShareUrl(
      { ...CHART.details, ayanamsa: Ayanamsa.FaganBradley },
      SITE_URL,
    );

    expect(url).toBe(
      "https://aster.myles.garden/#date=2000-01-01&time=12:00" +
        "&place=2643743&house=equal&ayanamsa=faganBradley",
    );
    expect(parseShareHash(new URL(url).hash)?.ayanamsa).toBe(
      Ayanamsa.FaganBradley,
    );
  });

  it("leaves it out for the tropical zodiac", () => {
    const url = buildShareUrl(CHART.details, SITE_URL);

    expect(url).not.toContain("ayanamsa");
    expect(parseShareHash(new URL(url).hash)?.ayanamsa).toBeUndefined();
  });

  it("rejects an ayanamsa it doesn't know", () => {
    expect(() =>
      parseShareHash("#date=2000-01-01&time=12:00&place=1&ayanamsa=moon"),
    ).toThrow(`The link's ayanamsa isn't known: "moon".`);
  });
});

describe("share links for a comparison", () => {
  const THEIRS = {
    ...CHART_WITHOUT_TIME.details,
    date: { year: 1990, month: 5, day: 15 },
  };

  it("adds the second chart's date, time and place", () => {
    const url = buildShareUrl(CHART.details, SITE_URL, {
      comparedWith: THEIRS,
    });

    expect(url).toBe(
      "https://aster.myles.garden/#date=2000-01-01&time=12:00" +
        "&place=2643743&house=equal" +
        "&date2=1990-05-15&time2=unknown&place2=2643743",
    );
  });

  it("reads both charts back", () => {
    const { hash } = new URL(
      buildShareUrl(CHART.details, SITE_URL, { comparedWith: THEIRS }),
    );

    expect(parseShareHash(hash)).toEqual({
      date: "2000-01-01",
      time: "12:00",
      placeId: 2643743,
      houseSystem: HouseSystem.Equal,
      aspectSettings: DEFAULT_ASPECT_SETTINGS,
      comparedWith: { date: "1990-05-15", time: undefined, placeId: 2643743 },
    });
  });

  it("has no second chart in a single chart's link", () => {
    const shared = parseShareHash("#date=2000-01-01&time=12:00&place=1");
    expect(shared?.comparedWith).toBeUndefined();
  });

  it.each([
    [
      "a second chart missing its place",
      "#date=2000-01-01&time=12:00&place=1&date2=1990-05-15&time2=12:00",
      "second chart is missing",
    ],
    [
      "a second chart with a bad place",
      "#date=2000-01-01&time=12:00&place=1" +
        "&date2=1990-05-15&time2=12:00&place2=x",
      "second chart's place",
    ],
    [
      "an unknown comparison style",
      "#date=2000-01-01&time=12:00&place=1" +
        "&date2=1990-05-15&time2=12:00&place2=1&comparison=blend",
      "comparison",
    ],
    [
      "a comparison style without a second chart",
      "#date=2000-01-01&time=12:00&place=1&comparison=composite",
      "second chart",
    ],
  ])("rejects %s", (_, hash, message) => {
    expect(() => parseShareHash(hash)).toThrow(message);
  });

  it("asks for the composite when it's shown", () => {
    const url = buildShareUrl(CHART.details, SITE_URL, {
      comparedWith: THEIRS,
      comparisonStyle: ComparisonStyle.Composite,
    });

    expect(url).toMatch(/&place2=2643743&comparison=composite$/);
    expect(parseShareHash(new URL(url).hash)?.comparisonStyle).toBe(
      ComparisonStyle.Composite,
    );
  });

  it("asks for the Davison chart when it's shown", () => {
    const url = buildShareUrl(CHART.details, SITE_URL, {
      comparedWith: THEIRS,
      comparisonStyle: ComparisonStyle.Davison,
    });

    expect(url).toMatch(/&place2=2643743&comparison=davison$/);
    expect(parseShareHash(new URL(url).hash)?.comparisonStyle).toBe(
      ComparisonStyle.Davison,
    );
  });

  it("leaves the bi-wheel, the default, out", () => {
    const url = buildShareUrl(CHART.details, SITE_URL, {
      comparedWith: THEIRS,
      comparisonStyle: ComparisonStyle.BiWheel,
    });

    expect(url).not.toContain("comparison=");
    expect(parseShareHash(new URL(url).hash)?.comparisonStyle).toBeUndefined();
  });
});

describe("share links for transits", () => {
  const AT = new Date("2026-11-13T20:05:00Z");

  it("adds the moment, in UTC to the minute", () => {
    const url = buildShareUrl(CHART.details, SITE_URL, { transitsAt: AT });

    expect(url).toBe(
      "https://aster.myles.garden/#date=2000-01-01&time=12:00" +
        "&place=2643743&house=equal&transits=2026-11-13T20:05Z",
    );
  });

  it("reads the moment back", () => {
    const { hash } = new URL(
      buildShareUrl(CHART.details, SITE_URL, { transitsAt: AT }),
    );

    expect(parseShareHash(hash)?.transitsAt).toEqual(AT);
  });

  it.each([
    ["a malformed moment", "&transits=tomorrow", "transit moment"],
    [
      "both transits and a second chart",
      "&transits=2026-11-13T20:05Z&date2=1990-05-15&time2=12:00&place2=1",
      "only one of",
    ],
  ])("rejects %s", (_, extra, message) => {
    const hash = "#date=2000-01-01&time=12:00&place=1" + extra;
    expect(() => parseShareHash(hash)).toThrow(message);
  });
});

describe("share links for progressions", () => {
  const FOR_DATE = { year: 2026, month: 11, day: 14 };

  it("adds the date progressed to", () => {
    const url = buildShareUrl(CHART.details, SITE_URL, {
      progressionsForDate: FOR_DATE,
    });

    expect(url).toBe(
      "https://aster.myles.garden/#date=2000-01-01&time=12:00" +
        "&place=2643743&house=equal&progressed=2026-11-14",
    );
    expect(parseShareHash(new URL(url).hash)?.progressionsForDate).toEqual(
      FOR_DATE,
    );
  });

  it.each([
    ["a malformed date", "&progressed=soon", "progressed date"],
    ["an impossible date", "&progressed=2026-02-31", "progressed date"],
    [
      "progressions and transits",
      "&progressed=2026-11-14&transits=2026-11-13T20:05Z",
      "only one of",
    ],
  ])("rejects %s", (_, extra, message) => {
    const hash = "#date=2000-01-01&time=12:00&place=1" + extra;
    expect(() => parseShareHash(hash)).toThrow(message);
  });
});

describe("share links for a place entered by coordinates", () => {
  const SMALLVILLE = {
    name: "Smallville",
    region: "",
    country: "",
    latitude: 43.7,
    longitude: -79.4,
    timeZone: "America/Toronto",
  };
  const details = { ...CHART.details, place: SMALLVILLE };

  it("carries the coordinates, time zone and name", () => {
    expect(buildShareUrl(details, SITE_URL)).toBe(
      "https://aster.myles.garden/#date=2000-01-01&time=12:00" +
        "&lat=43.7&lon=-79.4&tz=America/Toronto&name=Smallville&house=equal",
    );
  });

  it("leaves out a name that's only the coordinates", () => {
    const unnamed = {
      ...details,
      place: { ...SMALLVILLE, name: "43.70° N, 79.40° W" },
    };

    expect(buildShareUrl(unnamed, SITE_URL)).not.toContain("name=");
  });

  it("reads the place back", () => {
    const { hash } = new URL(buildShareUrl(details, SITE_URL));

    expect(parseShareHash(hash)).toMatchObject({
      date: "2000-01-01",
      place: SMALLVILLE,
    });
  });

  it("names an unnamed place by its coordinates when read back", () => {
    const shared = parseShareHash(
      "#date=2000-01-01&time=12:00&lat=43.7&lon=-79.4&tz=America/Toronto",
    );

    expect(shared).toMatchObject({ place: { name: "43.70° N, 79.40° W" } });
  });

  it("works for the second person too", () => {
    const { hash } = new URL(
      buildShareUrl(CHART.details, SITE_URL, { comparedWith: details }),
    );

    expect(hash).toContain("&lat2=43.7&lon2=-79.4&tz2=America/Toronto");
    expect(parseShareHash(hash)?.comparedWith).toMatchObject({
      place: SMALLVILLE,
    });
  });

  it.each([
    ["a missing time zone", "&lat=43.7&lon=-79.4", "missing"],
    [
      "an unknown time zone",
      "&lat=43.7&lon=-79.4&tz=Middle/Earth",
      "time zone",
    ],
    ["a latitude out of range", "&lat=95&lon=-79.4&tz=UTC", "Latitude"],
  ])("rejects %s", (_, place, message) => {
    const hash = "#date=2000-01-01&time=12:00" + place;
    expect(() => parseShareHash(hash)).toThrow(message);
  });
});

describe("share links for a solar return", () => {
  const TORONTO = {
    id: 6167865,
    name: "Toronto",
    region: "Ontario",
    country: "Canada",
    latitude: 43.7064,
    longitude: -79.3986,
    timeZone: "America/Toronto",
  };
  const BRAMPTON = {
    name: "Brampton",
    region: "",
    country: "",
    latitude: 43.68,
    longitude: -79.77,
    timeZone: "America/Toronto",
  };

  it("adds just the year when it's cast at the birthplace", () => {
    const url = buildShareUrl(CHART.details, SITE_URL, {
      solarReturn: { year: 2026, place: CHART.details.place },
    });

    expect(url).toBe(
      "https://aster.myles.garden/#date=2000-01-01&time=12:00" +
        "&place=2643743&house=equal&return=2026",
    );
    expect(parseShareHash(new URL(url).hash)?.solarReturn).toEqual({
      year: 2026,
      place: undefined,
    });
  });

  it("adds a listed place by its ID", () => {
    const url = buildShareUrl(CHART.details, SITE_URL, {
      solarReturn: { year: 2026, place: TORONTO },
    });

    expect(url).toMatch(/&return=2026&place_return=6167865$/);
    expect(parseShareHash(new URL(url).hash)?.solarReturn).toEqual({
      year: 2026,
      place: { placeId: 6167865 },
    });
  });

  it("adds a place entered by coordinates whole", () => {
    const url = buildShareUrl(CHART.details, SITE_URL, {
      solarReturn: { year: 2026, place: BRAMPTON },
    });

    expect(url).toContain(
      "&return=2026&lat_return=43.68&lon_return=-79.77" +
        "&tz_return=America/Toronto&name_return=Brampton",
    );
    expect(parseShareHash(new URL(url).hash)?.solarReturn).toEqual({
      year: 2026,
      place: { place: BRAMPTON },
    });
  });

  it.each([
    ["a year that isn't a number", "&return=soon", "solar return's year"],
    ["a year before 1 CE", "&return=0", "solar return's year"],
    [
      "a place without its time zone",
      "&return=2026&lat_return=43.68&lon_return=-79.77",
      "The link's return is missing its place",
    ],
    [
      "a solar return and transits",
      "&return=2026&transits=2026-11-13T20:05Z",
      "only one of",
    ],
  ])("rejects %s", (_, extra, message) => {
    const hash = "#date=2000-01-01&time=12:00&place=1" + extra;
    expect(() => parseShareHash(hash)).toThrow(message);
  });
});

it("round-trips the solar return bi-wheel style", () => {
  const hash =
    "#date=2000-01-01&time=12:00&place=1&return=2026&returnStyle=biWheel";
  expect(parseShareHash(hash)?.solarReturn).toMatchObject({
    year: 2026,
    style: "biWheel",
  });
});

it("rejects an unknown solar return style", () => {
  expect(() =>
    parseShareHash(
      "#date=2000-01-01&time=12:00&place=1&return=2026&returnStyle=other",
    ),
  ).toThrow(`The link's return style isn't known: "other".`);
});

it("builds a link for the solar return comparison", () => {
  const url = new URL(
    buildShareUrl(CHART.details, SITE_URL, {
      solarReturn: {
        year: 2026,
        place: CHART.details.place,
        style: ReturnStyle.BiWheel,
      },
    }),
  );
  expect(parseShareHash(url.hash)?.solarReturn?.style).toBe(
    ReturnStyle.BiWheel,
  );
});

it("rejects a solar return style without a return", () => {
  expect(() =>
    parseShareHash("#date=2000-01-01&time=12:00&place=1&returnStyle=biWheel"),
  ).toThrow("needs a solar or lunar return");
});

describe("share links for a lunar return", () => {
  const TOKYO = {
    id: 1850147,
    name: "Tokyo",
    region: "Tokyo",
    country: "Japan",
    latitude: 35.6895,
    longitude: 139.6917,
    timeZone: "Asia/Tokyo",
  };
  const DATE = { year: 2026, month: 12, day: 3 };

  it("adds just the date when it's cast at the birthplace", () => {
    const url = buildShareUrl(CHART.details, SITE_URL, {
      lunarReturn: { date: DATE, place: CHART.details.place },
    });

    expect(url).toBe(
      "https://aster.myles.garden/#date=2000-01-01&time=12:00" +
        "&place=2643743&house=equal&lunarReturn=2026-12-03",
    );
    expect(parseShareHash(new URL(url).hash)?.lunarReturn).toEqual({
      date: DATE,
      place: undefined,
    });
  });

  it("adds another place and the bi-wheel, as a solar return does", () => {
    const url = buildShareUrl(CHART.details, SITE_URL, {
      lunarReturn: { date: DATE, place: TOKYO, style: ReturnStyle.BiWheel },
    });

    expect(url).toMatch(
      /&lunarReturn=2026-12-03&returnStyle=biWheel&place_return=1850147$/,
    );
    expect(parseShareHash(new URL(url).hash)?.lunarReturn).toEqual({
      date: DATE,
      place: { placeId: 1850147 },
      style: ReturnStyle.BiWheel,
    });
  });

  it.each([
    ["a date that isn't one", "&lunarReturn=soon", "lunar return's date"],
    ["a month that doesn't exist", "&lunarReturn=2026-13-01", "lunar return"],
    [
      "a place without its time zone",
      "&lunarReturn=2026-12-03&lat_return=43.68&lon_return=-79.77",
      "The link's return is missing its place",
    ],
    [
      "an unknown style",
      "&lunarReturn=2026-12-03&returnStyle=other",
      "return style isn't known",
    ],
    [
      "a solar return as well",
      "&lunarReturn=2026-12-03&return=2026",
      "only one of",
    ],
    [
      "progressions as well",
      "&lunarReturn=2026-12-03&progressed=2026-12-03",
      "only one of",
    ],
  ])("rejects %s", (_, extra, message) => {
    const hash = "#date=2000-01-01&time=12:00&place=1" + extra;
    expect(() => parseShareHash(hash)).toThrow(message);
  });
});
