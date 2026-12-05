/**
 * Clean re-seed: deletes any stores in the DB that are NOT in stores.json,
 * then upserts all stores from stores.json.
 *
 * Use this instead of reseed.ts when you've removed stores from stores.json
 * (e.g., removing phantom entries from the PDF parser bug).
 *
 * Usage:
 *   bun scripts/clean-reseed.ts
 */
import { config } from "dotenv";
config({ path: ".env" });

import { db } from "../src/lib/db";
import storesJson from "../download/stores.json";

type StoreInput = {
  id: string;
  chain: string;
  city: string;
  state: string;
  country: string;
  countryCode: string;
  address: string;
  postalCode: string;
  phone: string;
  storeNumber: string;
  lat: number | null;
  lng: number | null;
  geoSource: string | null;
  active: boolean | null;
  openedDate: string | null;
  renamedDate: string | null;
  renamedTo: string | null;
  closedDate: string | null;
  specialty: string | null;
  notes: string | null;
  tags?: string[];
};

async function main() {
  const stores = storesJson as StoreInput[];
  const jsonIds = new Set(stores.map((s) => s.id));

  console.log(`stores.json has ${stores.length} stores`);

  // 1. Get all store IDs currently in the DB
  const dbRows = await db.store.findMany({ select: { id: true } });
  const dbIds = dbRows.map((r) => r.id);
  console.log(`DB has ${dbIds.length} stores`);

  // 2. Find IDs in DB but NOT in stores.json — these are stale entries to delete
  const toDelete = dbIds.filter((id) => !jsonIds.has(id));
  console.log(`Deleting ${toDelete.length} stale stores from DB...`);

  let deleted = 0;
  for (const id of toDelete) {
    try {
      await db.store.delete({ where: { id } });
      deleted++;
    } catch (e: any) {
      if (e?.code !== "P2025") {
        console.error(`Failed to delete ${id}:`, e.message);
      }
    }
  }
  console.log(`  Deleted: ${deleted}`);

  // 3. Upsert all stores from stores.json
  console.log(`Upserting ${stores.length} stores...`);
  let i = 0;
  for (const s of stores) {
    await db.store.upsert({
      where: { id: s.id },
      create: {
        id: s.id,
        chain: s.chain,
        city: s.city,
        state: s.state,
        country: s.country,
        countryCode: s.countryCode,
        address: s.address,
        postalCode: s.postalCode || "",
        phone: s.phone || "",
        storeNumber: s.storeNumber || "",
        lat: s.lat,
        lng: s.lng,
        geoSource: s.geoSource,
        active: s.active,
        openedDate: s.openedDate ? new Date(s.openedDate) : null,
        renamedDate: s.renamedDate ? new Date(s.renamedDate) : null,
        renamedTo: s.renamedTo || "",
        closedDate: s.closedDate ? new Date(s.closedDate) : null,
        specialty: s.specialty || "",
        notes: s.notes || "",
        tags: JSON.stringify(s.tags ?? []),
      },
      update: {
        chain: s.chain,
        city: s.city,
        state: s.state,
        country: s.country,
        countryCode: s.countryCode,
        address: s.address,
        postalCode: s.postalCode || "",
        phone: s.phone || "",
        storeNumber: s.storeNumber || "",
        lat: s.lat,
        lng: s.lng,
        geoSource: s.geoSource,
        active: s.active,
        openedDate: s.openedDate ? new Date(s.openedDate) : null,
        renamedDate: s.renamedDate ? new Date(s.renamedDate) : null,
        renamedTo: s.renamedTo || "",
        closedDate: s.closedDate ? new Date(s.closedDate) : null,
        specialty: s.specialty || "",
        notes: s.notes || "",
        tags: JSON.stringify(s.tags ?? []),
      },
    });
    i++;
    if (i % 500 === 0) console.log(`  ${i}/${stores.length}...`);
  }

  console.log(`Done. DB now has ${stores.length} stores (${deleted} deleted, ${stores.length} upserted).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
