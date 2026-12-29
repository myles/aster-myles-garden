import type { APIRoute } from "astro";

import { handleSolarArcRequest } from "@/lib/api/solar-arc";

export const prerender = false;

export const POST: APIRoute = ({ request }) => handleSolarArcRequest(request);
