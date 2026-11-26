/**
 * Re-seed the Prisma DB from the merged stores.json.
 * Uses upsert so existing stores get updated with new data (dates, notes,
 * store numbers) and new stores get inserted.
 *
 * Run after `python3 scripts/merge_and_reseed.py`.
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
};

async function main() {
  const stores = storesJson as StoreInput[];
  console.log(`Re-seeding ${stores.length} stores (upsert)...`);
  let i = 0;
  const batchSize = 500;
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
        images: "[]",
      },
      update: {
        // Update existing rows with merged data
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
      },
    });
    i++;
    if (i % batchSize === 0) console.log(`  ${i}/${stores.length}...`);
  }
  console.log(`Done. Re-seeded ${i} stores.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
