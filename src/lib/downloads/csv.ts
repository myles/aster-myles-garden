// Lays out a chart's tables side by side as CSV, with a blank column
// between each. Cells match the on-screen tables.

import type { HouseOverlay } from "@/lib/astrology/houses";
import type { Chart } from "@/lib/charts/chart";
import type { Composite } from "@/lib/charts/composite";
import type { Davison } from "@/lib/charts/davison";
import type { Progressions } from "@/lib/charts/progressions";
import type { SolarArc } from "@/lib/charts/solar-arc";
import type { TimedAspect, Transits } from "@/lib/charts/transits";

import {
  ASPECT_INFO,
  type Aspect,
  type AspectSettings,
} from "@/lib/astrology/aspects";
import { BODY_INFO, type Body } from "@/lib/astrology/bodies";
import { formatLongitude } from "@/lib/astrology/zodiac";
import { ReturnStyle } from "@/lib/charts/returns";
import { compareCharts, type Synastry } from "@/lib/charts/synastry";
import { TRANSIT_SEARCH_YEARS } from "@/lib/charts/transit-timing";
import { formatDegrees, formatNoAspects, formatPlacement } from "@/lib/format";

type Row = string[];

type Table = { title: string; headings: Row; rows: Row[] };

/** Whose each body in a pair is, e.g. "Natal" → "☉ Natal Sun". */
type PairLabels = { first: string; second: string };

/** RFC 4180 separates records with CRLF. */
const CSV_LINE_BREAK = "\r\n";

/** Without a byte-order mark, Excel reads UTF-8 glyphs as Latin-1. */
const UTF8_BOM = "\uFEFF";

const POSITION_HEADINGS: Row = ["Body", "Position"];
/** Only charts with a birth time have houses. */
const HOUSE_HEADING = "House";
const ASPECT_HEADINGS: Row = ["Pair", "Aspect", "Orb"];
const CROSS_ASPECT_HEADINGS: Row = ["Yours", "Aspect", "Theirs", "Orb"];
const TRANSIT_ASPECT_HEADINGS: Row = ["Transiting", "Aspect", "Natal", "Orb"];
/** In UTC, so a file reads the same wherever it's opened. */
const TRANSIT_TIMING_HEADINGS: Row = [
  "Exact (UTC)",
  "Enters orb (UTC)",
  "Leaves orb (UTC)",
];
const BEYOND_SEARCH_TEXT = `More than ${TRANSIT_SEARCH_YEARS} years away`;
const NOT_THIS_PASS_TEXT = "Not this pass";
/** "2026-11-13T20:05" of an ISO string. */
const ISO_MINUTE_LENGTH = 16;
const PROGRESSED_ASPECT_HEADINGS: Row = [
  "Progressed",
  "Aspect",
  "Natal",
  "Orb",
];

const NO_TRANSITS_TEXT = "No transits within orb.";
const NO_PROGRESSIONS_TEXT = "No progressions within orb.";
const NO_DIRECTIONS_TEXT = "No directions within orb.";

const DIRECTED_ASPECT_HEADINGS: Row = ["Directed", "Aspect", "Natal", "Orb"];

/** Fields holding a comma, quote or line break must be quoted. */
const NEEDS_QUOTES_PATTERN = /[",\r\n]/;

/** One chart: its Positions and Aspects tables. */
export function buildChartCsv(chart: Chart): string {
  return layOutSideBySide([
    buildPositionsTable("Positions", chart),
    {
      title: "Aspects",
      headings: ASPECT_HEADINGS,
      rows: buildAspectRows(chart.aspects, chart.details.aspectSettings),
    },
  ]);
}

/** A composite: its Positions and Aspects tables, as for one chart. */
export function buildCompositeCsv(composite: Composite): string {
  return layOutSideBySide([
    buildPositionsTable("Composite positions", composite),
    {
      title: "Aspects",
      headings: ASPECT_HEADINGS,
      rows: buildAspectRows(
        composite.aspects,
        composite.first.details.aspectSettings,
      ),
    },
  ]);
}

/** A Davison chart: its Positions and Aspects tables, as for one chart. */
export function buildDavisonCsv(davison: Davison): string {
  return layOutSideBySide([
    buildPositionsTable("Davison positions", davison.chart),
    {
      title: "Aspects",
      headings: ASPECT_HEADINGS,
      rows: buildAspectRows(
        davison.chart.aspects,
        davison.chart.details.aspectSettings,
      ),
    },
  ]);
}

/**
 * A comparison: each person's positions, with where their planets fall
 * in the other's houses, then the aspects between the two charts.
 */
export function buildComparisonCsv(synastry: Synastry): string {
  return layOutSideBySide([
    buildPositionsTable("Your positions", synastry.first, {
      heading: "Their house",
      houses: synastry.firstInSecondHouses,
    }),
    buildPositionsTable("Their positions", synastry.second, {
      heading: "Your house",
      houses: synastry.secondInFirstHouses,
    }),
    {
      title: "Aspects between you",
      headings: CROSS_ASPECT_HEADINGS,
      rows: buildCrossAspectRows(synastry),
    },
  ]);
}

/**
 * Transits: where the planets are at the chosen moment, with the natal
 * house each falls in, and the aspects they make to the natal planets.
 */
export function buildTransitsCsv(transits: Transits): string {
  return layOutSideBySide([
    buildPositionsTable(
      "Transiting positions",
      { bodies: transits.bodies, houses: undefined },
      { heading: "Your house", houses: transits.inNatalHouses },
    ),
    {
      title: "Transits to your chart",
      headings: [...TRANSIT_ASPECT_HEADINGS, ...TRANSIT_TIMING_HEADINGS],
      rows: buildTimedTransitRows(transits.aspects),
    },
  ]);
}

/** Progressions: laid out as transits are, for the progressed planets. */
export function buildProgressionsCsv(progressions: Progressions): string {
  return layOutSideBySide([
    buildPositionsTable(
      "Progressed positions",
      { bodies: progressions.bodies, houses: undefined },
      { heading: "Your house", houses: progressions.inNatalHouses },
    ),
    {
      title: "Progressions to your chart",
      headings: PROGRESSED_ASPECT_HEADINGS,
      rows: buildTransitRows(progressions.aspects, NO_PROGRESSIONS_TEXT),
    },
  ]);
}

/** Solar arc directions: laid out as progressions are. */
export function buildSolarArcCsv(solarArc: SolarArc): string {
  return layOutSideBySide([
    buildPositionsTable(
      "Directed positions",
      { bodies: solarArc.bodies, houses: undefined },
      { heading: "Your house", houses: solarArc.inNatalHouses },
    ),
    {
      title: "Directions to your chart",
      headings: DIRECTED_ASPECT_HEADINGS,
      rows: buildTransitRows(solarArc.aspects, NO_DIRECTIONS_TEXT),
    },
  ]);
}

/**
 * A solar or lunar return alone, or its positions and aspects against the
 * natal chart.
 */
export function buildReturnCsv(
  { natal, chart }: { natal: Chart; chart: Chart },
  style: ReturnStyle,
): string {
  if (style === ReturnStyle.Standalone) {
    return buildChartCsv(chart);
  }

  const comparison = compareCharts(natal, chart);

  return layOutSideBySide([
    buildPositionsTable("Positions", chart, {
      heading: "Natal house",
      houses: comparison.secondInFirstHouses,
    }),
    {
      title: "Aspects to natal chart",
      headings: ASPECT_HEADINGS,
      rows: buildAspectRows(comparison.aspects, natal.details.aspectSettings, {
        first: "Natal",
        second: "Return",
      }),
    },
  ]);
}

function layOutSideBySide(tables: Table[]): string {
  const blank = (table: Table) => table.headings.map(() => "");
  const rowCount = Math.max(...tables.map((table) => table.rows.length));

  const rows: Row[] = [
    joinTables(tables.map((table) => [table.title, ...blank(table).slice(1)])),
    joinTables(tables.map((table) => table.headings)),
  ];

  for (let index = 0; index < rowCount; index++) {
    rows.push(
      joinTables(tables.map((table) => table.rows[index] ?? blank(table))),
    );
  }

  return UTF8_BOM + rows.map(formatRow).join(CSV_LINE_BREAK) + CSV_LINE_BREAK;
}

/** Example: [["a", "b"], ["c"]] → ["a", "b", "", "c"]. */
function joinTables(parts: Row[]): Row {
  return parts.flatMap((part, index) => (index === 0 ? part : ["", ...part]));
}

/**
 * Each body's position and house, plus the angles. A house overlay adds
 * a column for the house each body falls in on the other person's chart.
 */
function buildPositionsTable(
  title: string,
  chart: Pick<Chart, "bodies" | "houses">,
  overlay?: { heading: string; houses: HouseOverlay | undefined },
): Table {
  const { houses } = chart;
  const overlayHouses = overlay?.houses;
  const headings = [...POSITION_HEADINGS];

  if (houses) {
    headings.push(HOUSE_HEADING);
  }
  if (overlay?.houses) {
    headings.push(overlay.heading);
  }

  const rows = chart.bodies.map((placed) => {
    const info = BODY_INFO[placed.body];
    const row = [`${info.glyph} ${info.name}`, formatPlacement(placed)];

    if (houses) {
      row.push(String(placed.house));
    }
    if (overlayHouses) {
      row.push(String(overlayHouses[placed.body]));
    }

    return row;
  });

  if (houses) {
    const padding = headings.slice(POSITION_HEADINGS.length).map(() => "");
    rows.push(
      ["Ascendant", formatLongitude(houses.ascendant), ...padding],
      ["Midheaven", formatLongitude(houses.midheaven), ...padding],
    );
  }

  return { title, headings, rows };
}

function buildAspectRows(
  aspects: Aspect[],
  settings: AspectSettings | undefined,
  labels: PairLabels = { first: "", second: "" },
): Row[] {
  if (aspects.length === 0) {
    return [[`${formatNoAspects(settings)} within orb.`, "", ""]];
  }

  return aspects.map((aspect) => {
    const info = ASPECT_INFO[aspect.type];

    return [
      `${nameBody(aspect.first, labels.first)} – ` +
        nameBody(aspect.second, labels.second),
      `${info.glyph} ${info.name}`,
      formatDegrees(aspect.orbDegrees),
    ];
  });
}

/** Example: (Sun, "Natal") → "☉ Natal Sun"; (Sun, "") → "☉ Sun". */
function nameBody(body: Body, label: string): string {
  const { glyph, name } = BODY_INFO[body];
  return [glyph, label, name].filter(Boolean).join(" ");
}

function buildCrossAspectRows({ aspects, first }: Synastry): Row[] {
  if (aspects.length === 0) {
    const settings = first.details.aspectSettings;
    return [[`${formatNoAspects(settings)} between you.`, "", "", ""]];
  }

  return aspects.map((aspect) => {
    const yours = BODY_INFO[aspect.first];
    const theirs = BODY_INFO[aspect.second];
    const info = ASPECT_INFO[aspect.type];

    return [
      `${yours.glyph} ${yours.name}`,
      `${info.glyph} ${info.name}`,
      `${theirs.glyph} ${theirs.name}`,
      formatDegrees(aspect.orbDegrees),
    ];
  });
}

/**
 * Read transit first: "Transiting Saturn squares natal Sun". Progressions
 * read the same way, with their own text for an empty table.
 */
function buildTransitRows(
  aspects: Aspect[],
  noneText = NO_TRANSITS_TEXT,
): Row[] {
  if (aspects.length === 0) {
    return [[noneText, "", "", ""]];
  }

  return aspects.map((aspect) => {
    const natal = BODY_INFO[aspect.first];
    const transiting = BODY_INFO[aspect.second];
    const info = ASPECT_INFO[aspect.type];

    return [
      `${transiting.glyph} ${transiting.name}`,
      `${info.glyph} ${info.name}`,
      `${natal.glyph} ${natal.name}`,
      formatDegrees(aspect.orbDegrees),
    ];
  });
}

/** Transit rows, each followed by when it's exact and in orb. */
function buildTimedTransitRows(aspects: TimedAspect[]): Row[] {
  const rows = buildTransitRows(aspects);
  if (aspects.length === 0) {
    return rows.map((row) => row.concat(["", "", ""]));
  }

  return rows.map((row, i) => {
    const { entersOrb, exact, leavesOrb } = aspects[i].timing;
    return row.concat([
      exact.length > 0
        ? exact.map(formatUtcMinute).join("; ")
        : NOT_THIS_PASS_TEXT,
      entersOrb ? formatUtcMinute(entersOrb) : BEYOND_SEARCH_TEXT,
      leavesOrb ? formatUtcMinute(leavesOrb) : BEYOND_SEARCH_TEXT,
    ]);
  });
}

/** Example: "2026-11-13 20:05". */
function formatUtcMinute(at: Date): string {
  return at.toISOString().slice(0, ISO_MINUTE_LENGTH).replace("T", " ");
}

function formatRow(row: Row): string {
  return row.map(escapeField).join(",");
}

/** Example: 'Say "hi"' → '"Say ""hi"""'. */
function escapeField(field: string): string {
  if (!NEEDS_QUOTES_PATTERN.test(field)) {
    return field;
  }

  return `"${field.replaceAll('"', '""')}"`;
}
