// Aspect patterns: shapes several planets make together, found in the
// aspects a chart already has. Only planets are aspected, so only planets
// make patterns.

import type { Aspect } from "@/lib/astrology/aspects";

import { AspectType } from "@/lib/astrology/aspects";
import { BODY_INFO, BodyKind, type Body } from "@/lib/astrology/bodies";
import { getSign } from "@/lib/astrology/zodiac";

export enum PatternType {
  GrandTrine = "grandTrine",
  TSquare = "tSquare",
  GrandCross = "grandCross",
  Yod = "yod",
  Kite = "kite",
  Stellium = "stellium",
}

export const PATTERN_NAMES: Record<PatternType, string> = {
  [PatternType.GrandTrine]: "Grand trine",
  [PatternType.TSquare]: "T-square",
  [PatternType.GrandCross]: "Grand cross",
  [PatternType.Yod]: "Yod",
  [PatternType.Kite]: "Kite",
  [PatternType.Stellium]: "Stellium",
};

/** Each name mid-sentence: "a grand trine", "a T-square". */
export const PATTERN_NOUNS: Record<PatternType, string> = {
  [PatternType.GrandTrine]: "grand trine",
  [PatternType.TSquare]: "T-square",
  [PatternType.GrandCross]: "grand cross",
  [PatternType.Yod]: "yod",
  [PatternType.Kite]: "kite",
  [PatternType.Stellium]: "stellium",
};

/** The fewest planets in one sign that make a stellium. */
export const STELLIUM_MIN_PLANETS = 3;

export type AspectPattern = {
  type: PatternType;
  /**
   * The planets in it, in chart order. A T-square's or yod's apex, the
   * planet the others point at, comes last; a kite's tail, too.
   */
  bodies: Body[];
  /** The aspects that make it, to draw. A stellium has none. */
  aspects: Aspect[];
  /** A stellium's sign. */
  signName?: string;
};

type AspectLookup = (a: Body, b: Body, type: AspectType) => Aspect | undefined;

function createLookup(aspects: Aspect[]): AspectLookup {
  const byPair = new Map<string, Aspect>();
  for (const aspect of aspects) {
    byPair.set(`${aspect.first}|${aspect.second}`, aspect);
    byPair.set(`${aspect.second}|${aspect.first}`, aspect);
  }

  return (a, b, type) => {
    const aspect = byPair.get(`${a}|${b}`);
    return aspect?.type === type ? aspect : undefined;
  };
}

/** Every pair, triple and so on, as `size` items in input order. */
function* combine<Item>(items: Item[], size: number): Generator<Item[]> {
  if (size === 0) {
    yield [];
    return;
  }
  for (let i = 0; i <= items.length - size; i++) {
    for (const rest of combine(items.slice(i + 1), size - 1)) {
      yield [items[i], ...rest];
    }
  }
}

/** Every listed aspect between the bodies, or undefined if one is missing. */
function collect(
  lookup: AspectLookup,
  pairs: [Body, Body, AspectType][],
): Aspect[] | undefined {
  const found: Aspect[] = [];
  for (const [a, b, type] of pairs) {
    const aspect = lookup(a, b, type);
    if (!aspect) {
      return undefined;
    }
    found.push(aspect);
  }
  return found;
}

function findGrandTrines(planets: Body[], lookup: AspectLookup) {
  const patterns: AspectPattern[] = [];
  for (const [a, b, c] of combine(planets, 3)) {
    const aspects = collect(lookup, [
      [a, b, AspectType.Trine],
      [b, c, AspectType.Trine],
      [a, c, AspectType.Trine],
    ]);
    if (aspects) {
      patterns.push({
        type: PatternType.GrandTrine,
        bodies: [a, b, c],
        aspects,
      });
    }
  }
  return patterns;
}

/** Two planets in `base`, both making `arm` to an apex. */
function findApexPatterns(
  type: PatternType,
  base: AspectType,
  arm: AspectType,
  planets: Body[],
  lookup: AspectLookup,
): AspectPattern[] {
  const patterns: AspectPattern[] = [];
  for (const [a, b] of combine(planets, 2)) {
    const baseAspect = lookup(a, b, base);
    if (!baseAspect) {
      continue;
    }
    for (const apex of planets) {
      const arms = collect(lookup, [
        [a, apex, arm],
        [b, apex, arm],
      ]);
      if (arms) {
        patterns.push({
          type,
          bodies: [a, b, apex],
          aspects: [baseAspect, ...arms],
        });
      }
    }
  }
  return patterns;
}

function findGrandCrosses(planets: Body[], lookup: AspectLookup) {
  const patterns: AspectPattern[] = [];
  for (const four of combine(planets, 4)) {
    const [a, b, c, d] = four;
    // The four can pair into oppositions three ways; try each.
    for (const [[p, q], [r, s]] of [
      [
        [a, b],
        [c, d],
      ],
      [
        [a, c],
        [b, d],
      ],
      [
        [a, d],
        [b, c],
      ],
    ] as const) {
      const aspects = collect(lookup, [
        [p, q, AspectType.Opposition],
        [r, s, AspectType.Opposition],
        [p, r, AspectType.Square],
        [p, s, AspectType.Square],
        [q, r, AspectType.Square],
        [q, s, AspectType.Square],
      ]);
      if (aspects) {
        patterns.push({ type: PatternType.GrandCross, bodies: four, aspects });
        break;
      }
    }
  }
  return patterns;
}

/** A grand trine with a fourth planet opposite one corner, sextile the rest. */
function findKites(
  grandTrines: AspectPattern[],
  planets: Body[],
  lookup: AspectLookup,
): AspectPattern[] {
  const patterns: AspectPattern[] = [];
  for (const trine of grandTrines) {
    for (const tail of planets) {
      if (trine.bodies.includes(tail)) {
        continue;
      }
      for (const head of trine.bodies) {
        const [x, y] = trine.bodies.filter((body) => body !== head);
        const aspects = collect(lookup, [
          [tail, head, AspectType.Opposition],
          [tail, x, AspectType.Sextile],
          [tail, y, AspectType.Sextile],
        ]);
        if (aspects) {
          patterns.push({
            type: PatternType.Kite,
            bodies: [...trine.bodies, tail],
            aspects: [...trine.aspects, ...aspects],
          });
        }
      }
    }
  }
  return patterns;
}

function findStelliums(
  planets: { body: Body; longitude: number }[],
): AspectPattern[] {
  const bySign = new Map<string, Body[]>();
  for (const placed of planets) {
    const sign = getSign(placed.longitude).name;
    bySign.set(sign, [...(bySign.get(sign) ?? []), placed.body]);
  }

  return [...bySign.entries()]
    .filter(([, inSign]) => inSign.length >= STELLIUM_MIN_PLANETS)
    .map(([signName, inSign]) => ({
      type: PatternType.Stellium,
      bodies: inSign,
      aspects: [],
      signName,
    }));
}

const isWithin = (inner: AspectPattern, outer: AspectPattern) =>
  inner.bodies.every((body) => outer.bodies.includes(body));

/**
 * Finds the aspect patterns among a chart's planets, from its aspects.
 * A T-square inside a grand cross, or a grand trine inside a kite, is
 * left out, since the larger pattern names it. Yods need the minor
 * aspects, since the quincunx is one.
 */
export function findAspectPatterns(
  bodies: { body: Body; longitude: number }[],
  aspects: Aspect[],
): AspectPattern[] {
  const placedPlanets = bodies.filter(
    (placed) => BODY_INFO[placed.body].kind === BodyKind.Planet,
  );
  const planets = placedPlanets.map((placed) => placed.body);
  const lookup = createLookup(aspects);

  const grandTrines = findGrandTrines(planets, lookup);
  const kites = findKites(grandTrines, planets, lookup);
  const grandCrosses = findGrandCrosses(planets, lookup);
  const tSquares = findApexPatterns(
    PatternType.TSquare,
    AspectType.Opposition,
    AspectType.Square,
    planets,
    lookup,
  );
  const yods = findApexPatterns(
    PatternType.Yod,
    AspectType.Sextile,
    AspectType.Quincunx,
    planets,
    lookup,
  );

  return [
    ...grandCrosses,
    ...tSquares.filter(
      (t) => !grandCrosses.some((cross) => isWithin(t, cross)),
    ),
    ...kites,
    ...grandTrines.filter(
      (trine) => !kites.some((kite) => isWithin(trine, kite)),
    ),
    ...yods,
    ...findStelliums(placedPlanets),
  ];
}

const name = (body: Body) => BODY_INFO[body].name;

const listNames = (bodies: Body[]) => {
  const names = bodies.map((body) => BODY_INFO[body].name);
  return names.length > 1
    ? `${names.slice(0, -1).join(", ")} and ${names.at(-1)}`
    : names.join("");
};

/**
 * The pattern in words, naming its planets and their roles.
 * Example: "Sun opposite Saturn, both square Mars".
 */
export function describePattern(pattern: AspectPattern): string {
  const [a, b, c, d] = pattern.bodies;

  switch (pattern.type) {
    case PatternType.TSquare:
      return `${name(a)} opposite ${name(b)}, both square ${name(c)}`;
    case PatternType.Yod:
      return `${name(a)} sextile ${name(b)}, both quincunx ${name(c)}`;
    case PatternType.Kite:
      return (
        `${listNames([a, b, c])} in a grand trine, with ${name(d)} ` +
        "opposite one corner"
      );
    case PatternType.Stellium:
      return `${listNames(pattern.bodies)} in ${pattern.signName}`;
    default:
      return listNames(pattern.bodies);
  }
}

/** A stable key, for lists and the selected pattern. */
export function toPatternKey(pattern: AspectPattern): string {
  return `${pattern.type}:${pattern.bodies.join("-")}`;
}
