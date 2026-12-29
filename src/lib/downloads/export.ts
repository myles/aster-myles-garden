// Saves the chart wheel as a standalone SVG or PNG file, and the tables as
// CSV. The on-screen wheel takes its colours and fonts from page CSS, so
// those are resolved and written onto each element before it leaves the page.

import type { Chart } from "@/lib/charts/chart";
import type { Composite } from "@/lib/charts/composite";
import type { Davison } from "@/lib/charts/davison";
import type { LunarReturn } from "@/lib/charts/lunar-return";
import type { Progressions } from "@/lib/charts/progressions";
import type { SolarArc } from "@/lib/charts/solar-arc";
import type { SolarReturn } from "@/lib/charts/solar-return";
import type { Synastry } from "@/lib/charts/synastry";
import type { Transits } from "@/lib/charts/transits";

import { AYANAMSA_NAMES } from "@/lib/astrology/ayanamsa";
import { ReturnStyle } from "@/lib/charts/returns";
import {
  buildChartCsv,
  buildComparisonCsv,
  buildCompositeCsv,
  buildDavisonCsv,
  buildProgressionsCsv,
  buildSolarArcCsv,
  buildTransitsCsv,
  buildReturnCsv,
} from "@/lib/downloads/csv";
import { buildCalendar, findCalendarEvents } from "@/lib/downloads/ics";
import { formatCoordinates } from "@/lib/format";
import { formatDateValue } from "@/lib/time";

export enum ExportFormat {
  Svg = "svg",
  Png = "png",
}

/** Which colours a downloaded wheel takes. */
export enum WheelTheme {
  Light = "light",
  Dark = "dark",
}

export const WHEEL_THEME_NAMES: Record<WheelTheme, string> = {
  [WheelTheme.Light]: "Light",
  [WheelTheme.Dark]: "Dark",
};

/** The theme the page is showing, which a download starts from. */
export function findPageTheme(): WheelTheme {
  return globalThis.matchMedia?.("(prefers-color-scheme: dark)").matches
    ? WheelTheme.Dark
    : WheelTheme.Light;
}

export enum SubjectKind {
  Chart = "chart",
  Comparison = "comparison",
  Composite = "composite",
  Davison = "davison",
  Transits = "transits",
  Progressions = "progressions",
  SolarArc = "solarArc",
  SolarReturn = "solarReturn",
  LunarReturn = "lunarReturn",
}

/** What's being exported, which decides the CSV and the file name. */
export type ExportSubject =
  | { kind: SubjectKind.Chart; chart: Chart }
  | { kind: SubjectKind.Comparison; synastry: Synastry }
  | { kind: SubjectKind.Composite; composite: Composite }
  | { kind: SubjectKind.Davison; davison: Davison }
  | { kind: SubjectKind.Transits; transits: Transits }
  | { kind: SubjectKind.Progressions; progressions: Progressions }
  | { kind: SubjectKind.SolarArc; solarArc: SolarArc }
  | {
      kind: SubjectKind.SolarReturn;
      solarReturn: SolarReturn;
      style?: ReturnStyle;
    }
  | {
      kind: SubjectKind.LunarReturn;
      lunarReturn: LunarReturn;
      style?: ReturnStyle;
    };

const SVG_NAMESPACE = "http://www.w3.org/2000/svg";
const SVG_MIME_TYPE = "image/svg+xml";
const PNG_MIME_TYPE = "image/png";
const CSV_MIME_TYPE = "text/csv";
const CSV_EXTENSION = "csv";
const ICS_MIME_TYPE = "text/calendar";
const ICS_EXTENSION = "ics";

/** PNGs are drawn at twice the wheel's size so they stay sharp. */
const PNG_SCALE = 2;

const FILENAME_PREFIX = "aster";

/** Everything the wheel's stylesheet sets. */
const STYLED_PROPERTIES = [
  "fill",
  "fill-opacity",
  "stroke",
  "stroke-width",
  "stroke-opacity",
  "stroke-dasharray",
  "font-family",
  "font-size",
  "font-weight",
] as const;

/**
 * Downloads the wheel drawn in `svg` as a file named after what it shows,
 * in the light or dark theme, whichever the page shows.
 */
export async function exportWheel(
  svg: SVGSVGElement,
  subject: ExportSubject,
  format: ExportFormat,
  theme: WheelTheme = findPageTheme(),
): Promise<void> {
  const { markup, sizePx } = serializeInTheme(svg, theme);
  const blob =
    format === ExportFormat.Svg
      ? new Blob([markup], { type: SVG_MIME_TYPE })
      : await renderPng(markup, sizePx);

  downloadBlob(blob, buildFilename(subject, format));
}

/** Downloads the subject's tables, side by side, as CSV. */
export function exportTables(subject: ExportSubject): void {
  const blob = new Blob([buildCsv(subject)], { type: CSV_MIME_TYPE });

  downloadBlob(blob, buildFilename(subject, CSV_EXTENSION));
}

/**
 * Downloads the moments the transits are exact as a calendar file, each
 * on its day on `timeZone`'s calendar. Its name says when the sky was
 * read, not whose chart it is: "aster-transits-2026-11-13-2000-utc.ics".
 */
export function exportTransitCalendar(
  transits: Transits,
  timeZone: string,
): void {
  const calendar = buildCalendar(findCalendarEvents(transits, timeZone));
  const blob = new Blob([calendar], { type: ICS_MIME_TYPE });

  downloadBlob(
    blob,
    `${FILENAME_PREFIX}-transits-${describeInstant(transits.at)}.${ICS_EXTENSION}`,
  );
}

function buildCsv(subject: ExportSubject): string {
  switch (subject.kind) {
    case SubjectKind.Chart:
      return buildChartCsv(subject.chart);
    case SubjectKind.Comparison:
      return buildComparisonCsv(subject.synastry);
    case SubjectKind.Composite:
      return buildCompositeCsv(subject.composite);
    case SubjectKind.Davison:
      return buildDavisonCsv(subject.davison);
    case SubjectKind.Transits:
      return buildTransitsCsv(subject.transits);
    case SubjectKind.Progressions:
      return buildProgressionsCsv(subject.progressions);
    case SubjectKind.SolarArc:
      return buildSolarArcCsv(subject.solarArc);
    case SubjectKind.SolarReturn:
      return buildReturnCsv(
        subject.solarReturn,
        subject.style ?? ReturnStyle.Standalone,
      );
    case SubjectKind.LunarReturn:
      return buildReturnCsv(
        subject.lunarReturn,
        subject.style ?? ReturnStyle.Standalone,
      );
  }
}

/**
 * Copies the wheel with the theme's colours. Its class sets the theme's
 * colour tokens on the wheel, and is taken off again before this returns,
 * so the page never draws the wheel in the other theme.
 */
function serializeInTheme(
  svg: SVGSVGElement,
  theme: WheelTheme,
): { markup: string; sizePx: number } {
  const themeClass = `wheel-theme-${theme}`;
  const hadClass = svg.classList.contains(themeClass);
  svg.classList.add(themeClass);

  try {
    return serializeWheel(svg);
  } finally {
    if (!hadClass) {
      svg.classList.remove(themeClass);
    }
  }
}

function serializeWheel(svg: SVGSVGElement): {
  markup: string;
  sizePx: number;
} {
  const viewBox = readViewBox(svg);
  const clone = svg.cloneNode(true) as SVGSVGElement;

  inlineStyle(svg, clone);
  const sources = svg.querySelectorAll("*");
  clone.querySelectorAll("*").forEach((element, index) => {
    inlineStyle(sources[index], element);
  });

  // A file has no page behind it, so it needs its own size and backdrop.
  // XMLSerializer adds the xmlns itself; setting it here doubles it.
  clone.setAttribute("width", String(viewBox.sizePx));
  clone.setAttribute("height", String(viewBox.sizePx));
  clone.removeAttribute("class");

  // Cover the whole view box, which starts above and left of the origin
  // on a bi-wheel. It's styled in the wheel itself, so it takes the
  // wheel's theme, then copied with its colour written out.
  const backdrop = document.createElementNS(SVG_NAMESPACE, "rect");
  backdrop.setAttribute("class", "wheel-backdrop");
  svg.append(backdrop);
  const fill = getComputedStyle(backdrop).fill;
  backdrop.remove();

  backdrop.removeAttribute("class");
  backdrop.setAttribute("x", String(viewBox.x));
  backdrop.setAttribute("y", String(viewBox.y));
  backdrop.setAttribute("width", String(viewBox.sizePx));
  backdrop.setAttribute("height", String(viewBox.sizePx));
  backdrop.setAttribute("fill", fill);
  clone.insertBefore(backdrop, clone.querySelector(":scope > g"));

  return {
    markup: new XMLSerializer().serializeToString(clone),
    sizePx: viewBox.sizePx,
  };
}

/** The wheel's square view box. Example: "-90 -90 780 780". */
function readViewBox(svg: SVGSVGElement): {
  x: number;
  y: number;
  sizePx: number;
} {
  const [x, y, sizePx] = (svg.getAttribute("viewBox") ?? "")
    .split(" ")
    .map(Number);

  if ([x, y, sizePx].some((value) => !Number.isFinite(value))) {
    throw new Error("The wheel hasn't been drawn yet.");
  }

  return { x, y, sizePx };
}

function inlineStyle(source: Element, target: Element): void {
  const computed = getComputedStyle(source);
  const declarations = STYLED_PROPERTIES.map((property) => [
    property,
    computed.getPropertyValue(property),
  ]).filter(([, value]) => value.length > 0);

  if (declarations.length === 0) {
    return;
  }

  target.setAttribute(
    "style",
    declarations.map(([property, value]) => `${property}:${value}`).join(";"),
  );
}

async function renderPng(markup: string, sizePx: number): Promise<Blob> {
  const url = URL.createObjectURL(new Blob([markup], { type: SVG_MIME_TYPE }));

  try {
    const image = await loadImage(url);
    const canvas = document.createElement("canvas");
    canvas.width = sizePx * PNG_SCALE;
    canvas.height = sizePx * PNG_SCALE;

    const context = canvas.getContext("2d");
    if (!context) {
      throw new Error("This browser can't draw images.");
    }

    context.drawImage(image, 0, 0, canvas.width, canvas.height);
    return await toBlob(canvas);
  } finally {
    URL.revokeObjectURL(url);
  }
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.addEventListener("load", () => resolve(image), { once: true });
    image.addEventListener(
      "error",
      () => reject(new Error("The wheel couldn't be drawn.")),
      { once: true },
    );
    image.src = url;
  });
}

function toBlob(canvas: HTMLCanvasElement): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        reject(new Error("The image couldn't be encoded."));
        return;
      }
      resolve(blob);
    }, PNG_MIME_TYPE);
  });
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();

  // Some browsers start the download after click() returns, so the URL
  // has to outlive this task.
  setTimeout(() => URL.revokeObjectURL(url));
}

/**
 * Examples, for a chart born in London on 1 Jan 2000 at 12:00, which a
 * sidereal chart follows with its zodiac, as "-sidereal-lahiri":
 * - the chart → "aster-london-2000-01-01-1200"
 * - compared → "aster-london-2000-01-01-1200-and-toronto-1990-05-15"
 * - composite → the comparison's name, then "-composite"
 * - Davison → the comparison's name, then "-davison"
 * - transits → "aster-london-2000-01-01-1200-transits-2026-11-13-2000-utc"
 * - progressions → "aster-london-2000-01-01-1200-progressed-2026-11-14"
 * - solar arc → "aster-london-2000-01-01-1200-solar-arc-2026-11-14"
 * - solar return → "aster-london-2000-01-01-1200-solar-return-2026"
 * - lunar return → "aster-london-2000-01-01-1200-lunar-return-2026-12-03",
 *   dated where it's cast
 * Either return adds "-bi-wheel" when set against the natal chart.
 */
function buildFilename(subject: ExportSubject, extension: string): string {
  return `${FILENAME_PREFIX}-${describeSubject(subject)}.${extension}`;
}

function describeSubject(subject: ExportSubject): string {
  switch (subject.kind) {
    case SubjectKind.Chart:
      return describeChart(subject.chart);
    case SubjectKind.Comparison:
      return describePair(subject.synastry);
    case SubjectKind.Composite:
      return `${describePair(subject.composite)}-composite`;
    case SubjectKind.Davison:
      return `${describePair(subject.davison)}-davison`;
    case SubjectKind.Transits:
      return (
        `${describeChart(subject.transits.natal)}-transits-` +
        describeInstant(subject.transits.at)
      );
    case SubjectKind.Progressions:
      return (
        `${describeChart(subject.progressions.natal)}-progressed-` +
        formatDateValue(subject.progressions.forDate)
      );
    case SubjectKind.SolarArc:
      return (
        `${describeChart(subject.solarArc.natal)}-solar-arc-` +
        formatDateValue(subject.solarArc.forDate)
      );
    case SubjectKind.SolarReturn:
      return (
        `${describeChart(subject.solarReturn.natal)}-solar-return-` +
        subject.solarReturn.year +
        describeReturnStyle(subject.style)
      );
    case SubjectKind.LunarReturn:
      return (
        `${describeChart(subject.lunarReturn.natal)}-lunar-return-` +
        formatDateValue(subject.lunarReturn.chart.details.date) +
        describeReturnStyle(subject.style)
      );
  }
}

function describeReturnStyle(style: ReturnStyle | undefined): string {
  return style === ReturnStyle.BiWheel ? "-bi-wheel" : "";
}

/** In UTC, so the name doesn't depend on where it was saved. */
function describeInstant(at: Date): string {
  const date =
    `${at.getUTCFullYear()}-${pad(at.getUTCMonth() + 1)}-` +
    pad(at.getUTCDate());

  return `${date}-${pad(at.getUTCHours())}${pad(at.getUTCMinutes())}-utc`;
}

/**
 * Example: London on 1 Jan 2000, 12:00 → "london-2000-01-01-1200". A chart
 * without a birth time leaves its time part off.
 */
function describePair(pair: { first: Chart; second: Chart }): string {
  return `${describeChart(pair.first)}-and-${describeChart(pair.second)}`;
}

function describeChart(chart: Chart): string {
  const { date, time, place } = chart.details;

  // A name with no Latin letters, such as "東京", slugifies to nothing.
  const parts = [
    slugify(place.name) ||
      slugify(formatCoordinates(place.latitude, place.longitude)),
    `${date.year}-${pad(date.month)}-${pad(date.day)}`,
  ];

  if (time) {
    parts.push(`${pad(time.hour)}${pad(time.minute)}`);
  }
  // Positions in a sidereal chart's files mean nothing without it.
  if (chart.details.ayanamsa) {
    parts.push("sidereal", slugify(AYANAMSA_NAMES[chart.details.ayanamsa]));
  }

  return parts.join("-");
}

/** Example: "São Paulo" → "sao-paulo". */
function slugify(text: string): string {
  return text
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

const pad = (value: number) => String(value).padStart(2, "0");
