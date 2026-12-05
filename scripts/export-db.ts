/**
 * Export all stores from the database to download/stores.json.
 *
 * Use this after making edits in the app (via the Add/Edit forms) to
 * save your current DB state to the JSON file. The exported file can
 * then be shared or re-imported.
 *
 * Usage:
 *   bun scripts/export-db.ts
 */
import { config } from "dotenv";
config({ path: ".env" });

import { db } from "../src/lib/db";
import { promises as fs } from "fs";
import path from "path";

async function main() {
  console.log("Exporting stores from DB...");

  const rows = await db.store.findMany({
    orderBy: { id: "asc" },
    include: { images: { orderBy: { sortOrder: "asc" } } },
  });

  console.log(`Found ${rows.length} stores in DB`);

  const stores = rows.map((r: any) => {
    // Images are now a relation (StoreImage table), not a JSON string
    const images = (r.images ?? []).map((img: any) => ({
      id: img.id,
      url: img.url,
      caption: img.caption,
      sortOrder: img.sortOrder,
    }));
    let tags: string[] = [];
    try {
      tags = r.tags ? JSON.parse(r.tags) : [];
    } catch {
      tags = [];
    }
    return {
      id: r.id,
      chain: r.chain,
      city: r.city ?? "",
      state: r.state ?? "",
      country: r.country ?? "",
      countryCode: r.countryCode ?? "",
      address: r.address ?? "",
      postalCode: r.postalCode ?? "",
      phone: r.phone ?? "",
      storeNumber: r.storeNumber ?? "",
      lat: r.lat,
      lng: r.lng,
      geoSource: r.geoSource,
      active: r.active,
      openedDate: r.openedDate ? r.openedDate.toISOString() : null,
      renamedDate: r.renamedDate ? r.renamedDate.toISOString() : null,
      renamedTo: r.renamedTo ?? "",
      closedDate: r.closedDate ? r.closedDate.toISOString() : null,
      specialty: r.specialty ?? "",
      notes: r.notes ?? "",
      images,
      tags,
    };
  });

  const outPath = path.join(process.cwd(), "download", "stores.json");
  await fs.writeFile(outPath, JSON.stringify(stores, null, 2), "utf-8");
  console.log(`Wrote ${stores.length} stores to ${outPath}`);

  // Also export GeoJSON
  const features = stores
    .filter((s: any) => s.lat != null && s.lng != null)
    .map((s: any) => ({
      type: "Feature",
      geometry: { type: "Point", coordinates: [s.lng, s.lat] },
      properties: {
        id: s.id,
        chain: s.chain,
        storeName: `${s.chain} - ${s.city}`,
        city: s.city,
        state: s.state,
        country: s.country,
        countryCode: s.countryCode,
        address: s.address,
        postalCode: s.postalCode,
        phone: s.phone,
        storeNumber: s.storeNumber,
        active: s.active,
        openedDate: s.openedDate,
        renamedDate: s.renamedDate,
        renamedTo: s.renamedTo,
        closedDate: s.closedDate,
        specialty: s.specialty,
        notes: s.notes,
        images: s.images,
        geoSource: s.geoSource,
      },
    }));

  const lats = stores.filter((s: any) => s.lat != null).map((s: any) => s.lat);
  const lngs = stores.filter((s: any) => s.lng != null).map((s: any) => s.lng);
  const bbox = lats.length
    ? [Math.min(...lngs), Math.min(...lats), Math.max(...lngs), Math.max(...lats)]
    : null;

  const geojson = {
    type: "FeatureCollection",
    features,
    bbox,
  };

  const geoPath = path.join(process.cwd(), "download", "stores.geojson");
  await fs.writeFile(geoPath, JSON.stringify(geojson, null, 2), "utf-8");
  console.log(`Wrote ${features.length} features to ${geoPath}`);

  // Summary
  const chains: Record<string, number> = {};
  for (const s of stores) {
    chains[s.chain] = (chains[s.chain] || 0) + 1;
  }
  console.log(`\nSummary: ${stores.length} stores, ${Object.keys(chains).length} chains`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
