/**
 * Mapbox bulk geocoder — re-geocodes stores that are stuck at country/state
 * centroids using full street addresses via the Mapbox Geocoding API.
 *
 * SAFETY: Only touches stores with geoSource="country" or "state".
 * NEVER overwrites your manually-corrected coordinates or city-geocoded stores.
 *
 * Setup:
 *   1. Add to .env:  MAPBOX_ACCESS_TOKEN=pk.your-token
 *   2. Run:          bun scripts/geocode-mapbox.ts
 *
 * Options:
 *   --limit=N    Process at most N stores (default: 100)
 *   --dry        Dry run — show what would be geocoded without updating
 *   --force      Re-geocode ALL stores (including city/user — DANGEROUS)
 */
import { config } from "dotenv";
config({ path: ".env" });

import { db } from "../src/lib/db";

const args = process.argv.slice(2);
const limitArg = args.find((a) => a.startsWith("--limit="));
const limit = limitArg ? parseInt(limitArg.split("=")[1], 10) : 100;
const dryRun = args.includes("--dry");
const force = args.includes("--force");

async function main() {
  const token = process.env.MAPBOX_ACCESS_TOKEN;
  if (!token) {
    console.error("ERROR: MAPBOX_ACCESS_TOKEN is not set in .env");
    console.error("Add this line to your .env file:");
    console.error("  MAPBOX_ACCESS_TOKEN=pk.your-token-here");
    console.error("Get a free token at https://account.mapbox.com/");
    process.exit(1);
  }

  // Determine which stores to geocode
  const where = force
    ? {}
    : { geoSource: { in: ["country", "state"] } };

  const stores = await db.store.findMany({
    where,
    take: limit,
    select: {
      id: true, chain: true, city: true, state: true, country: true,
      address: true, postalCode: true, countryCode: true,
      lat: true, lng: true, geoSource: true,
    },
  });

  console.log(`\n========================================`);
  console.log(`  Mapbox Bulk Geocoder`);
  console.log(`========================================`);
  console.log(`Stores to process: ${stores.length}`);
  console.log(`Mode: ${dryRun ? "DRY RUN (no updates)" : "LIVE (will update DB)"}`);
  console.log(`Token: ${token.substring(0, 10)}...`);
  console.log(`\n`);

  if (dryRun) {
    console.log("Stores that WOULD be geocoded (first 20):");
    for (const s of stores.slice(0, 20)) {
      const addr = [s.address, s.city, s.state, s.postalCode, s.country]
        .filter(Boolean).join(", ");
      console.log(`  ${s.id}: ${s.chain} — ${s.city}, ${s.state}`);
      console.log(`    Address: ${addr}`);
      console.log(`    Current: (${s.lat}, ${s.lng}) geoSource=${s.geoSource}`);
      console.log(``);
    }
    console.log(`\nDry run complete. ${stores.length} stores would be geocoded.`);
    console.log(`Run without --dry to actually geocode them.`);
    return;
  }

  let updated = 0;
  let failed = 0;
  let skipped = 0;

  for (let i = 0; i < stores.length; i++) {
    const s = stores[i];

    // Build full address query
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
      const mapboxUrl = `https://api.mapbox.com/geocoding/v5/mapbox.places/${encodeURIComponent(query)}.json?access_token=${token}&limit=1${s.countryCode ? `&country=${s.countryCode.toLowerCase()}` : ""}`;

      const res = await fetch(mapboxUrl);

      if (!res.ok) {
        console.error(`  [${i + 1}/${stores.length}] FAILED: ${s.id} — HTTP ${res.status}`);
        failed++;
        continue;
      }

      const data: any = await res.json();

      if (data.features && data.features.length > 0) {
        const [lng, lat] = data.features[0].center;

        if (!isNaN(lat) && !isNaN(lng)) {
          await db.store.update({
            where: { id: s.id },
            data: { lat, lng, geoSource: "mapbox" },
          });
          updated++;
          console.log(
            `  [${i + 1}/${stores.length}] OK: ${s.id} — ${s.chain} — ${s.city}, ${s.state}` +
            ` → (${lat.toFixed(4)}, ${lng.toFixed(4)})`,
          );
        } else {
          failed++;
        }
      } else {
        failed++;
        console.log(
          `  [${i + 1}/${stores.length}] NO MATCH: ${s.id} — ${s.city}, ${s.state} — query: "${query}"`,
        );
      }
    } catch (e: any) {
      console.error(`  [${i + 1}/${stores.length}] ERROR: ${s.id} — ${e.message}`);
      failed++;
    }

    // 100ms between requests (Mapbox allows 600/min, we're being polite)
    if (i < stores.length - 1) {
      await new Promise((r) => setTimeout(r, 100));
    }
  }

  console.log(`\n========================================`);
  console.log(`  Done!`);
  console.log(`  Updated: ${updated}`);
  console.log(`  Failed:  ${failed}`);
  console.log(`  Skipped: ${skipped}`);
  console.log(`========================================`);

  if (updated > 0) {
    console.log(`\nNext steps:`);
    console.log(`  1. Refresh your browser to see the updated map`);
    console.log(`  2. Run 'bun scripts/export-db.ts' to save a backup`);
    console.log(`  3. Run this script again with --limit=200 to process more`);
  }
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
