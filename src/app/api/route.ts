import { NextResponse } from "next/server";
import { promises as fs } from "fs";
import path from "path";
import { db } from "@/lib/db";

// GET /api/stats — chain counts from the live DB + bbox/mapBorders from stats file
export async function GET() {
  // Group by chain via Prisma
  const rows = await db.store.groupBy({
    by: ["chain"],
    _count: { _all: true },
  });
  const countsPerChain: Record<string, number> = {};
  for (const r of rows) countsPerChain[r.chain] = r._count._all;

  const totalStores = Object.values(countsPerChain).reduce((a, b) => a + b, 0);

  // Aggregate min/max lat/lng
  const agg = await db.store.aggregate({
    _min: { lat: true, lng: true },
    _max: { lat: true, lng: true },
  });
  const bbox = {
    minLat: agg._min.lat,
    maxLat: agg._max.lat,
    minLng: agg._min.lng,
    maxLng: agg._max.lng,
  };

  // Read the static map stats file for the user's measured map borders
  let mapBordersPx = { left: 76, top: 69, right: 86, bottom: 89 };
  try {
    const statsPath = path.join(process.cwd(), "download", "map-stats.json");
    const raw = await fs.readFile(statsPath, "utf-8");
    const stats = JSON.parse(raw);
    if (stats?.mapBordersPx) mapBordersPx = stats.mapBordersPx;
  } catch {
    // ignore — fall back to defaults above
  }

  return NextResponse.json({
    totalStores,
    countsPerChain,
    bbox,
    mapBordersPx,
  });
}
