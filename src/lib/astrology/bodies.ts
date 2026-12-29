export enum Body {
  Sun = "sun",
  Moon = "moon",
  Mercury = "mercury",
  Venus = "venus",
  Mars = "mars",
  Jupiter = "jupiter",
  Saturn = "saturn",
  Uranus = "uranus",
  Neptune = "neptune",
  Pluto = "pluto",
  NorthNode = "northNode",
  SouthNode = "southNode",
  Lilith = "lilith",
  PartOfFortune = "partOfFortune",
  Vertex = "vertex",
}

export enum BodyKind {
  Planet = "planet",
  Point = "point",
}

type BodyInfo = {
  name: string;
  glyph: string;
  kind: BodyKind;
};

// U+FE0E asks for the text glyph, so platforms don't swap in emoji.
export const BODY_INFO: Record<Body, BodyInfo> = {
  [Body.Sun]: { name: "Sun", glyph: "☉︎", kind: BodyKind.Planet },
  [Body.Moon]: { name: "Moon", glyph: "☽︎", kind: BodyKind.Planet },
  [Body.Mercury]: { name: "Mercury", glyph: "☿︎", kind: BodyKind.Planet },
  [Body.Venus]: { name: "Venus", glyph: "♀︎", kind: BodyKind.Planet },
  [Body.Mars]: { name: "Mars", glyph: "♂︎", kind: BodyKind.Planet },
  [Body.Jupiter]: { name: "Jupiter", glyph: "♃︎", kind: BodyKind.Planet },
  [Body.Saturn]: { name: "Saturn", glyph: "♄︎", kind: BodyKind.Planet },
  [Body.Uranus]: { name: "Uranus", glyph: "♅︎", kind: BodyKind.Planet },
  [Body.Neptune]: { name: "Neptune", glyph: "♆︎", kind: BodyKind.Planet },
  [Body.Pluto]: { name: "Pluto", glyph: "♇︎", kind: BodyKind.Planet },
  [Body.NorthNode]: {
    name: "North Node",
    glyph: "☊︎",
    kind: BodyKind.Point,
  },
  [Body.SouthNode]: {
    name: "South Node",
    glyph: "☋︎",
    kind: BodyKind.Point,
  },
  [Body.Lilith]: { name: "Lilith", glyph: "⚸︎", kind: BodyKind.Point },
  [Body.PartOfFortune]: {
    name: "Part of Fortune",
    glyph: "⊗︎",
    kind: BodyKind.Point,
  },
  [Body.Vertex]: { name: "Vertex", glyph: "Vx", kind: BodyKind.Point },
};

export const BODIES = Object.values(Body);

/**
 * Points found from the houses, so only in a chart with a birth time.
 * The ephemeris doesn't give them; the chart service works them out.
 */
export const HOUSE_POINTS = [Body.PartOfFortune, Body.Vertex] as const;

export type HousePoint = (typeof HOUSE_POINTS)[number];

/** Bodies the ephemeris gives at any moment. */
export type EphemerisBody = Exclude<Body, HousePoint>;

export const EPHEMERIS_BODIES = BODIES.filter(
  (body): body is EphemerisBody =>
    !(HOUSE_POINTS as readonly Body[]).includes(body),
);
