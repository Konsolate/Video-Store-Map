/**
 * Seed the Prisma SQLite DB from download/stores.json.
 * Idempotent: uses upsert so re-running is safe.
 */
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
};

async function main() {
  console.log(`Seeding ${storesJson.length} stores...`);
  let i = 0;
  const batchSize = 200;
  const total = (storesJson as StoreInput[]).length;
  for (const store of storesJson as StoreInput[]) {
    await db.store.upsert({
      where: { id: store.id },
      create: {
        id: store.id,
        chain: store.chain,
        city: store.city,
        state: store.state,
        country: store.country,
        countryCode: store.countryCode,
        address: store.address,
        postalCode: store.postalCode,
        phone: store.phone,
        storeNumber: store.storeNumber,
        lat: store.lat,
        lng: store.lng,
        geoSource: store.geoSource,
      },
      update: {},
    });
    i++;
    if (i % batchSize === 0) {
      console.log(`  ${i}/${total}...`);
    }
  }
  console.log(`Done. Seeded ${i} stores.`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
