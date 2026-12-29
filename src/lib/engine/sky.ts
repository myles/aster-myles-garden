// The ephemeris as a chart's settings ask for it: with Chiron or at high
// precision when they say, and in the chart's zodiac. Every chart service
// reads the sky through here, so transits, progressions and returns all
// follow the natal chart's settings without knowing about them.

import type { Ayanamsa } from "@/lib/astrology/ayanamsa";
import type { Ephemeris } from "@/lib/engine/ephemeris";

import {
  DEFAULT_EPHEMERIS_OPTIONS,
  type EphemerisOptions,
} from "@/lib/engine/ephemeris-codes";
import { inZodiac } from "@/lib/engine/sidereal";

/** The settings of a chart that change how the sky is read. */
export type SkySettings = {
  ayanamsa?: Ayanamsa;
  includeChiron?: boolean;
  highPrecision?: boolean;
};

/** The engine options a chart's settings ask for. */
export function toEphemerisOptions(settings: SkySettings): EphemerisOptions {
  return {
    includeChiron:
      settings.includeChiron ?? DEFAULT_EPHEMERIS_OPTIONS.includeChiron,
    highPrecision:
      settings.highPrecision ?? DEFAULT_EPHEMERIS_OPTIONS.highPrecision,
  };
}

export function readSky(
  ephemeris: Ephemeris,
  settings: SkySettings,
): Ephemeris {
  const configured =
    ephemeris.configure?.(toEphemerisOptions(settings)) ?? ephemeris;

  return inZodiac(configured, settings.ayanamsa);
}
