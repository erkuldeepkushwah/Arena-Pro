const ALLOWED_ORIGINS = new Set([
  "https://arena-pro.pages.dev",
  "http://localhost:3000",
]);

const CACHE_SECONDS = 900;

function corsHeaders(origin) {
  return {
    "Access-Control-Allow-Origin": origin,
    "Access-Control-Allow-Methods": "GET, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
    "Access-Control-Max-Age": "86400",
    "Vary": "Origin",
  };
}

function json(body, status, origin, extraHeaders = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      "Content-Type": "application/json; charset=utf-8",
      "Cache-Control": "no-store",
      ...corsHeaders(origin),
      ...extraHeaders,
    },
  });
}

export default {
  async fetch(request, env, ctx) {
    const origin = request.headers.get("Origin") || "";
    if (!ALLOWED_ORIGINS.has(origin)) {
      return new Response("Origin not allowed", { status: 403 });
    }

    if (request.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: corsHeaders(origin) });
    }

    const url = new URL(request.url);
    if (request.method !== "GET" || url.pathname !== "/api/cricket") {
      return json({ error: "Not found" }, 404, origin);
    }

    const cache = caches.default;
    const cacheKey = new Request(new URL("/api/cricket", url.origin).toString(), { method: "GET" });
    const cached = await cache.match(cacheKey);
    if (cached) {
      const body = await cached.text();
      return json(JSON.parse(body), cached.status, origin, {
        "Cache-Control": `public, max-age=60, s-maxage=${CACHE_SECONDS}`,
      });
    }

    if (!env.CRICKETDATA_API_KEY) {
      return json({ error: "CricketData API key is not configured yet." }, 503, origin);
    }

    try {
      const upstreamUrl = new URL("https://api.cricapi.com/v1/cricScore");
      upstreamUrl.searchParams.set("apikey", env.CRICKETDATA_API_KEY);
      const upstream = await fetch(upstreamUrl.toString(), {
        headers: { "Accept": "application/json" },
        signal: AbortSignal.timeout(12000),
      });
      const payload = await upstream.json();
      if (!upstream.ok || payload?.status === "failure") {
        return json({ error: "Cricket provider could not return match data." }, 502, origin);
      }

      const responseBody = JSON.stringify({
        data: Array.isArray(payload?.data) ? payload.data : [],
        asOf: new Date().toISOString(),
        provider: "CricketData",
        notice: "This feed includes live matches, fixtures for approximately the next 7 days, and results from approximately the last 7 days.",
      });
      const cacheResponse = new Response(responseBody, {
        status: 200,
        headers: { "Content-Type": "application/json; charset=utf-8" },
      });
      ctx.waitUntil(cache.put(cacheKey, cacheResponse));
      return json(JSON.parse(responseBody), 200, origin, {
        "Cache-Control": `public, max-age=60, s-maxage=${CACHE_SECONDS}`,
      });
    } catch {
      return json({ error: "Could not reach the cricket score provider." }, 502, origin);
    }
  },
};
