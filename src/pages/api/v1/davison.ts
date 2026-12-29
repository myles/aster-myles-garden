import type { APIRoute } from "astro";

import { handleDavisonRequest } from "@/lib/api/comparison";

export const prerender = false;

export const POST: APIRoute = ({ request }) => handleDavisonRequest(request);
