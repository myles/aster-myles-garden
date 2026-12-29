// How a chart's planets fall across the four elements and the three
// modalities. Only the ten planets count: the points, such as the nodes,
// and the angles are left out, as most astrologers count the balance.

import { BODY_INFO, BodyKind, type Body } from "@/lib/astrology/bodies";
import { getSign } from "@/lib/astrology/zodiac";

export const ELEMENTS = ["fire", "earth", "air", "water"] as const;
export const MODALITIES = ["cardinal", "fixed", "mutable"] as const;

export type Element = (typeof ELEMENTS)[number];
export type Modality = (typeof MODALITIES)[number];

export const ELEMENT_NAMES: Record<Element, string> = {
  fire: "Fire",
  earth: "Earth",
  air: "Air",
  water: "Water",
};

export const MODALITY_NAMES: Record<Modality, string> = {
  cardinal: "Cardinal",
  fixed: "Fixed",
  mutable: "Mutable",
};

/** One element's or modality's share of the planets, in chart order. */
export type BalanceGroup<Key extends string> = { key: Key; bodies: Body[] };

export type Balance = {
  elements: BalanceGroup<Element>[];
  modalities: BalanceGroup<Modality>[];
};

/**
 * Counts the planets by the element and modality of the sign each is in.
 * Every element and modality is listed, even with no planets in it.
 */
export function findBalance(
  bodies: { body: Body; longitude: number }[],
): Balance {
  const planets = bodies.filter(
    (placed) => BODY_INFO[placed.body].kind === BodyKind.Planet,
  );
  const signs = planets.map((placed) => ({
    body: placed.body,
    sign: getSign(placed.longitude),
  }));

  return {
    elements: ELEMENTS.map((key) => ({
      key,
      bodies: signs
        .filter(({ sign }) => sign.element === key)
        .map(({ body }) => body),
    })),
    modalities: MODALITIES.map((key) => ({
      key,
      bodies: signs
        .filter(({ sign }) => sign.modality === key)
        .map(({ body }) => body),
    })),
  };
}
