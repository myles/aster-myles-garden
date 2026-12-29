// The Moon's phase, from how far it has moved ahead of the Sun along the
// ecliptic. Aster already has both longitudes, so no extra calculation is
// asked of the engine.

import { Body } from "@/lib/astrology/bodies";
import { DEGREES_PER_CIRCLE, normalizeDegrees } from "@/lib/astrology/zodiac";

export enum MoonPhase {
  New = "new",
  WaxingCrescent = "waxingCrescent",
  FirstQuarter = "firstQuarter",
  WaxingGibbous = "waxingGibbous",
  Full = "full",
  WaningGibbous = "waningGibbous",
  LastQuarter = "lastQuarter",
  WaningCrescent = "waningCrescent",
}

export const MOON_PHASE_NAMES: Record<MoonPhase, string> = {
  [MoonPhase.New]: "New Moon",
  [MoonPhase.WaxingCrescent]: "Waxing crescent",
  [MoonPhase.FirstQuarter]: "First quarter",
  [MoonPhase.WaxingGibbous]: "Waxing gibbous",
  [MoonPhase.Full]: "Full Moon",
  [MoonPhase.WaningGibbous]: "Waning gibbous",
  [MoonPhase.LastQuarter]: "Last quarter",
  [MoonPhase.WaningCrescent]: "Waning crescent",
};

/**
 * How close to new, quarter or full the Moon must be to be named for it.
 * The Moon gains about 12° a day on the Sun, so this is about half a day
 * either side, as an almanac names the day of the new or full Moon.
 */
const EXACT_PHASE_WINDOW_DEGREES = 6;

/** The four exact phases, by elongation, in order round the month. */
const EXACT_PHASES: { elongation: number; phase: MoonPhase }[] = [
  { elongation: 0, phase: MoonPhase.New },
  { elongation: 90, phase: MoonPhase.FirstQuarter },
  { elongation: 180, phase: MoonPhase.Full },
  { elongation: 270, phase: MoonPhase.LastQuarter },
];

/** The phases between the exact ones, for each quarter of the month. */
const BETWEEN_PHASES = [
  MoonPhase.WaxingCrescent,
  MoonPhase.WaxingGibbous,
  MoonPhase.WaningGibbous,
  MoonPhase.WaningCrescent,
];

const QUARTER_DEGREES = DEGREES_PER_CIRCLE / 4;

export type MoonPhaseReading = {
  phase: MoonPhase;
  /** How far the Moon is ahead of the Sun, in degrees, 0 to 360. */
  elongation: number;
  /** The share of the Moon's disc that's lit, 0 to 1. */
  illumination: number;
};

/**
 * The Moon's phase from the Sun's and Moon's longitudes. The lit share
 * is worked out from the angle along the ecliptic alone, which is within
 * a percent or so of an almanac's figure.
 */
export function findMoonPhase(
  sunLongitude: number,
  moonLongitude: number,
): MoonPhaseReading {
  const elongation = normalizeDegrees(moonLongitude - sunLongitude);
  const illumination = (1 - Math.cos((elongation * Math.PI) / 180)) / 2;

  return { phase: namePhase(elongation), elongation, illumination };
}

function namePhase(elongation: number): MoonPhase {
  for (const exact of EXACT_PHASES) {
    const distance = Math.abs(
      normalizeDegrees(elongation - exact.elongation + 180) - 180,
    );
    if (distance <= EXACT_PHASE_WINDOW_DEGREES) {
      return exact.phase;
    }
  }

  return BETWEEN_PHASES[Math.floor(elongation / QUARTER_DEGREES)];
}

/**
 * The phase of a chart's Moon, or undefined when the chart lacks the Sun
 * or the Moon.
 */
export function findChartMoonPhase(
  bodies: { body: Body; longitude: number }[],
): MoonPhaseReading | undefined {
  const sun = bodies.find((placed) => placed.body === Body.Sun);
  const moon = bodies.find((placed) => placed.body === Body.Moon);

  return sun && moon ? findMoonPhase(sun.longitude, moon.longitude) : undefined;
}

/**
 * Example: "Waxing gibbous, 78% lit". Without a birth time the Moon may
 * be several degrees from where it's drawn, so the share is approximate.
 */
export function formatMoonPhase(
  reading: MoonPhaseReading,
  isTimeKnown = true,
): string {
  const percent = Math.round(reading.illumination * 100);
  const lit = isTimeKnown ? `${percent}% lit` : `about ${percent}% lit`;

  return `${MOON_PHASE_NAMES[reading.phase]}, ${lit}`;
}
