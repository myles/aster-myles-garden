// Essential dignities: whether a planet is strong or weak in the sign it's
// in. The seven classical planets use the traditional rulerships and
// exaltations. Uranus, Neptune and Pluto have only their modern
// rulerships and the detriments opposite them: their exaltations aren't
// agreed on.

import { Body } from "@/lib/astrology/bodies";
import { getSign, SIGNS, type Sign } from "@/lib/astrology/zodiac";

export enum Dignity {
  Rulership = "rulership",
  Exaltation = "exaltation",
  Detriment = "detriment",
  Fall = "fall",
}

export const DIGNITY_NAMES: Record<Dignity, string> = {
  [Dignity.Rulership]: "Rulership",
  [Dignity.Exaltation]: "Exaltation",
  [Dignity.Detriment]: "Detriment",
  [Dignity.Fall]: "Fall",
};

type SignName = Sign["name"];

/** Each sign's ruler in traditional astrology, before the outer planets. */
export const TRADITIONAL_RULERS: Record<SignName, Body> = {
  Aries: Body.Mars,
  Taurus: Body.Venus,
  Gemini: Body.Mercury,
  Cancer: Body.Moon,
  Leo: Body.Sun,
  Virgo: Body.Mercury,
  Libra: Body.Venus,
  Scorpio: Body.Mars,
  Sagittarius: Body.Jupiter,
  Capricorn: Body.Saturn,
  Aquarius: Body.Saturn,
  Pisces: Body.Jupiter,
};

/** Where modern astrology gives a sign to an outer planet instead. */
export const MODERN_RULERS: Record<SignName, Body> = {
  ...TRADITIONAL_RULERS,
  Scorpio: Body.Pluto,
  Aquarius: Body.Uranus,
  Pisces: Body.Neptune,
};

const OUTER_PLANETS: ReadonlySet<Body> = new Set([
  Body.Uranus,
  Body.Neptune,
  Body.Pluto,
]);

/** The sign each classical planet is exalted in. */
const EXALTATIONS: Partial<Record<Body, SignName>> = {
  [Body.Sun]: "Aries",
  [Body.Moon]: "Taurus",
  [Body.Mercury]: "Virgo",
  [Body.Venus]: "Pisces",
  [Body.Mars]: "Capricorn",
  [Body.Jupiter]: "Cancer",
  [Body.Saturn]: "Libra",
};

const HALF_ZODIAC_SIGNS = SIGNS.length / 2;

function oppositeSign(name: SignName): SignName {
  const index = SIGNS.findIndex((sign) => sign.name === name);
  return SIGNS[(index + HALF_ZODIAC_SIGNS) % SIGNS.length].name;
}

/** The signs a planet rules: traditional for most, modern for the outers. */
function findRuledSigns(body: Body): SignName[] {
  const rulers = OUTER_PLANETS.has(body) ? MODERN_RULERS : TRADITIONAL_RULERS;
  return SIGNS.map((sign) => sign.name).filter((name) => rulers[name] === body);
}

/**
 * A planet's dignities in a sign, strongest first. Usually none or one;
 * Mercury in Virgo is in both its rulership and its exaltation. Points,
 * such as the nodes, have none.
 */
export function findDignities(body: Body, longitude: number): Dignity[] {
  const sign = getSign(longitude).name;
  const ruled = findRuledSigns(body);
  const exaltation = EXALTATIONS[body];
  const dignities: Dignity[] = [];

  if (ruled.includes(sign)) {
    dignities.push(Dignity.Rulership);
  }
  if (exaltation === sign) {
    dignities.push(Dignity.Exaltation);
  }
  if (ruled.some((name) => oppositeSign(name) === sign)) {
    dignities.push(Dignity.Detriment);
  }
  if (exaltation && oppositeSign(exaltation) === sign) {
    dignities.push(Dignity.Fall);
  }

  return dignities;
}

/** Example: "Rulership, exaltation"; "" for none. */
export function formatDignities(dignities: Dignity[]): string {
  const text = dignities.map((dignity) => DIGNITY_NAMES[dignity]).join(", ");
  return text.charAt(0) + text.slice(1).toLowerCase();
}

export type ChartRuler = {
  /** The sign on the ascendant. */
  rising: Sign;
  /** Its traditional ruler. */
  ruler: Body;
  /** Its modern ruler, only where that's a different planet. */
  modernRuler?: Body;
};

/** The ruler of the ascendant's sign. */
export function findChartRuler(ascendant: number): ChartRuler {
  const rising = getSign(ascendant);
  const ruler = TRADITIONAL_RULERS[rising.name];
  const modern = MODERN_RULERS[rising.name];

  return {
    rising,
    ruler,
    modernRuler: modern === ruler ? undefined : modern,
  };
}
