// Which icon draws each astrological symbol. The symbols stay text in
// the data (bodies, signs and aspects), in CSV downloads and for screen
// readers; the icons are how the page and the wheel draw them, the same
// on every device whatever fonts it has.

import type { Element } from "@/lib/astrology/balance";
import type { IconName } from "@/lib/icons/icons";

import { MoonPhase } from "@/lib/astrology/moon-phase";

export type SymbolIcon = {
  name: IconName;
  /** Mirrored left to right, as Font Awesome's moon faces the other way. */
  flip?: boolean;
};

/** U+FE0E, which asks for a symbol's text form rather than an emoji. */
const TEXT_PRESENTATION = "\uFE0E";

const SYMBOL_ICONS: Readonly<Record<string, SymbolIcon>> = {
  // Bodies and points.
  "☉": { name: "circle-dot" },
  "☽": { name: "moon", flip: true },
  "☿": { name: "mercury" },
  "♀": { name: "venus" },
  "♂": { name: "mars" },
  "♃": { name: "jupiter" },
  "♄": { name: "saturn" },
  "♅": { name: "uranus" },
  "♆": { name: "neptune" },
  "♇": { name: "pluto" },
  "⚷": { name: "chiron" },
  "☊": { name: "north-node" },
  "☋": { name: "south-node" },
  "⚸": { name: "lilith" },
  "⊗": { name: "circle-xmark" },
  Vx: { name: "vertex" },
  "℞": { name: "retrograde" },
  // Signs.
  "♈": { name: "aries" },
  "♉": { name: "taurus" },
  "♊": { name: "gemini" },
  "♋": { name: "cancer" },
  "♌": { name: "leo" },
  "♍": { name: "virgo" },
  "♎": { name: "libra" },
  "♏": { name: "scorpio" },
  "♐": { name: "sagittarius" },
  "♑": { name: "capricorn" },
  "♒": { name: "aquarius" },
  "♓": { name: "pisces" },
  // Aspects.
  "☌": { name: "conjunction" },
  "⚹": { name: "asterisk" },
  "□": { name: "square" },
  "△": { name: "trine" },
  "☍": { name: "opposition" },
  "⚺": { name: "semi-sextile" },
  "∠": { name: "semi-square" },
  "⚼": { name: "sesquiquadrate" },
  "⚻": { name: "quincunx" },
};

/**
 * The icon for a body's, sign's or aspect's symbol, or undefined for
 * text that isn't one, such as degrees. The text presentation selector,
 * U+FE0E, makes no difference.
 */
export function findSymbolIcon(text: string): SymbolIcon | undefined {
  return SYMBOL_ICONS[text.replace(TEXT_PRESENTATION, "")];
}

/** Each phase as seen from the northern hemisphere; filled is lit. */
export const MOON_PHASE_ICONS: Readonly<Record<MoonPhase, IconName>> = {
  [MoonPhase.New]: "moon-new",
  [MoonPhase.WaxingCrescent]: "moon-waxing-crescent",
  [MoonPhase.FirstQuarter]: "moon-first-quarter",
  [MoonPhase.WaxingGibbous]: "moon-waxing-gibbous",
  [MoonPhase.Full]: "moon-full",
  [MoonPhase.WaningGibbous]: "moon-waning-gibbous",
  [MoonPhase.LastQuarter]: "moon-last-quarter",
  [MoonPhase.WaningCrescent]: "moon-waning-crescent",
};

export const ELEMENT_ICONS: Readonly<Record<Element, IconName>> = {
  fire: "fire",
  earth: "mountain",
  air: "wind",
  water: "droplet",
};
