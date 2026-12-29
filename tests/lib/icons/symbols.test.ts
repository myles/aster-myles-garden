import { describe, expect, it } from "vitest";

import { ASPECT_INFO } from "@/lib/astrology/aspects";
import { ELEMENTS } from "@/lib/astrology/balance";
import { BODY_INFO } from "@/lib/astrology/bodies";
import { MoonPhase } from "@/lib/astrology/moon-phase";
import { SIGNS } from "@/lib/astrology/zodiac";
import { ICONS } from "@/lib/icons/icons";
import {
  ELEMENT_ICONS,
  findSymbolIcon,
  MOON_PHASE_ICONS,
} from "@/lib/icons/symbols";

describe("findSymbolIcon", () => {
  it("has an icon for each sign, body and aspect, and for ℞", () => {
    const glyphs = [
      ...SIGNS.map((sign) => sign.glyph),
      ...Object.values(BODY_INFO).map((info) => info.glyph),
      ...Object.values(ASPECT_INFO).map((info) => info.glyph),
      "℞",
    ];

    for (const glyph of glyphs) {
      const icon = findSymbolIcon(glyph);
      expect(icon, glyph).toBeDefined();
      expect(ICONS[icon!.name], glyph).toBeDefined();
    }
  });

  it("ignores the text presentation selector", () => {
    expect(findSymbolIcon("♈\uFE0E")).toEqual(findSymbolIcon("♈"));
  });

  it("leaves numbers and other text alone", () => {
    expect(findSymbolIcon("12°")).toBeUndefined();
    expect(findSymbolIcon("AC")).toBeUndefined();
  });

  it("mirrors only the Moon", () => {
    const flipped = Object.values(BODY_INFO).filter(
      (info) => findSymbolIcon(info.glyph)?.flip,
    );

    expect(flipped.map((info) => info.name)).toEqual(["Moon"]);
  });
});

describe("MOON_PHASE_ICONS", () => {
  it("has an icon for every phase", () => {
    for (const phase of Object.values(MoonPhase)) {
      expect(ICONS[MOON_PHASE_ICONS[phase]], phase).toBeDefined();
    }
  });
});

describe("ELEMENT_ICONS", () => {
  it("has an icon for every element", () => {
    for (const element of ELEMENTS) {
      expect(ICONS[ELEMENT_ICONS[element]], element).toBeDefined();
    }
  });
});
