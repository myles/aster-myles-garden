// POST /api/v1/solar-arc: a natal chart and a date in, every natal point
// directed to that date by the solar arc, set against the natal chart,
// out.

import { SITE_URL } from "@/consts";
import {
  createSolarArc,
  SOLAR_ARC_MAX_ORB_DEGREES,
  type SolarArc,
} from "@/lib/charts/solar-arc";
import { nodeEphemeris } from "@/lib/server/ephemeris";
import { buildShareUrl } from "@/lib/share";
import { formatDateValue, parseLocalDate } from "@/lib/time";

import {
  createChartForRequest,
  formatAngle,
  formatAspectForApi,
  formatBodiesInHouses,
  formatChartForApi,
} from "./chart";
import { SOLAR_ARC_PATH } from "./paths";
import { handleJsonPost, todayIn } from "./request";
import {
  solarArcRequestSchemaV1,
  solarArcSchemaV1,
  type SolarArcV1,
} from "./schemas";

export function formatSolarArcForApi(solarArc: SolarArc): SolarArcV1 {
  const { natal, forDate, angles } = solarArc;

  return solarArcSchemaV1.parse({
    natal: formatChartForApi(natal),
    date: formatDateValue(forDate),
    arcDegrees: solarArc.arcDegrees,
    maxOrbDegrees: SOLAR_ARC_MAX_ORB_DEGREES,
    bodies: formatBodiesInHouses(solarArc.bodies, solarArc.inNatalHouses),
    ascendant: angles && formatAngle(angles.ascendant),
    midheaven: angles && formatAngle(angles.midheaven),
    aspects: solarArc.aspects.map(formatAspectForApi),
    shareUrl: buildShareUrl(natal.details, SITE_URL, {
      solarArcForDate: forDate,
    }),
  });
}

export function handleSolarArcRequest(request: Request): Promise<Response> {
  return handleJsonPost(
    request,
    solarArcRequestSchemaV1,
    SOLAR_ARC_PATH,
    (input) => {
      const natal = createChartForRequest(input.natal, "natal.date");
      const forDate = input.date ? parseLocalDate(input.date) : todayIn("UTC");

      return formatSolarArcForApi(
        createSolarArc(natal, forDate, nodeEphemeris),
      );
    },
  );
}
