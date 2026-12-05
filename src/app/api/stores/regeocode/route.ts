import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";

/**
 * POST /api/stores/geocode
 *
 * Re-geocodes stores using the Mapbox Geocoding API (more accurate than
 * Nominatim for street-level addresses).
 *
 * SAFETY: Only touches stores with geoSource="country" or geoSource="state"
 * (i.e., stores that were placed at a centroid fallback, NOT stores you
 * manually corrected or that were city-geocoded). Your manual corrections
 * (geoSource="city", "user", or stores with user-edited lat/lng) are
 * NEVER overwritten.
 *
 * Requires: MAPBOX_ACCESS_TOKEN in .env
 * Free tier: 50,000 requests/month (more than enough for ~934 stores)
 *
 * Query params:
 *   ?limit=N   — max stores to process (default 100)
 *   ?dry=1     — dry run: returns what WOULD be geocoded without updating
 */
export async function POST(req: NextRequest) {
  const url = req.nextUrl;
  const limit = parseInt(url.searchParams.get("limit") || "100", 10);
  const dryRun = url.searchParams.get("dry") === "1";

  const token = process.env.MAPBOX_ACCESS_TOKEN;
  if (!token) {
    return NextResponse.json(
      {
        error:
          "MAPBOX_ACCESS_TOKEN is not set. Add it to .env: MAPBOX_ACCESS_TOKEN=pk.your-token",
      },
      { status: 500 },
    );
  }

  // ONLY geocode stores at country/state centroid — never touch city-geocoded
  // or user-corrected stores
  const stores = await db.store.findMany({
    where: {
      geoSource: { in: ["country", "state"] },
    },
    take: limit,
    select: {
      id: true,
      chain: true,
      city: true,
      state: true,
      country: true,
      address: true,
      postalCode: true,
      countryCode: true,
      lat: true,
      lng: true,
      geoSource: true,
    },
  });

  if (dryRun) {
    return NextResponse.json({
      dryRun: true,
      wouldGeocode: stores.length,
      sample: stores.slice(0, 10).map((s) => ({
        id: s.id,
        chain: s.chain,
        city: s.city,
        state: s.state,
        address: s.address,
        currentLat: s.lat,
        currentLng: s.lng,
        geoSource: s.geoSource,
      })),
    });
  }

  const results: any[] = [];
  let updated = 0;
  let failed = 0;
  let skipped = 0;

  for (let i = 0; i < stores.length; i++) {
    const s = stores[i];

    // Build the search query from full address
    const parts: string[] = [];
    if (s.address) parts.push(s.address);
    if (s.city) parts.push(s.city);
    if (s.state) parts.push(s.state);
    if (s.postalCode) parts.push(s.postalCode);
    if (s.country) parts.push(s.country);

    if (parts.length < 2) {
      skipped++;
      continue;
    }

    const query = parts.join(", ");

    try {
      // Mapbox Geocoding API
      // https://docs.mapbox.com/api/search/geocoding/
      const mapboxUrl = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json?access_token=${token}&limit=1${s.countryCode ? `&country=${s.countryCode.toLowerCase()}` : ""}`;

      const res = await fetch(mapboxUrl);

      if (!res.ok) {
        failed++;
        continue;
      }

      const data = await res.json();

      if (data.features && data.features.length > 0) {
        const [lng, lat] = data.features[0].center;

        if (!isNaN(lat) && !isNaN(lng)) {
          await db.store.update({
            where: { id: s.id },
            data: { lat, lng, geoSource: "mapbox" },
          });
          updated++;
          results.push({
            id: s.id,
            chain: s.chain,
            city: s.city,
            oldLat: s.lat,
            oldLng: s.lng,
            newLat: lat,
            newLng: lng,
            query,
          });
        } else {
          failed++;
        }
      } else {
        failed++;
      }
    } catch (e) {
      failed++;
    }

    // Mapbox rate limit: 600 req/min = 10 req/sec
    // We can go fast but let's be polite: 100ms between requests
    if (i < stores.length - 1) {
      await new Promise((r) => setTimeout(r, 100));
    }
  }

  return NextResponse.json({
    processed: stores.length,
    updated,
    failed,
    skipped,
    results,
  });
}

// GET: check how many stores need geocoding
export async function GET() {
  const needsGeocode = await db.store.count({
    where: { geoSource: { in: ["country", "state"] } },
  });
  const total = await db.store.count();
  const mapboxGeocoded = await db.store.count({ where: { geoSource: "mapbox" } });
  const cityGeocoded = await db.store.count({ where: { geoSource: "city" } });
  const userCorrected = await db.store.count({ where: { geoSource: "user" } });

  const tokenSet = !!process.env.MAPBOX_ACCESS_TOKEN;

  return NextResponse.json({
    total,
    needsGeocode,
    mapboxGeocoded,
    cityGeocoded,
    userCorrected,
    tokenConfigured: tokenSet,
  });
}
