/**
 * One-time migration: move images from the old JSON array (in stores.json)
 * to the new StoreImage table.
 *
 * Run after db:push (which drops the old images column and creates the
 * StoreImage table).
 *
 * Usage: bun scripts/migrate-images.ts
 */
import { config } from "dotenv";
config({ path: ".env" });

import { db } from "../src/lib/db";
import { promises as fs } from "fs";
import path from "path";

async function main() {
  // Read the uploaded stores.json (which has the old images JSON arrays)
  const storesPath = path.join(process.cwd(), "upload", "stores.json");
  const raw = await fs.readFile(storesPath, "utf-8");
  const stores = JSON.parse(raw);

  let migrated = 0;
  let skipped = 0;

  for (const s of stores) {
    if (!s.images || !Array.isArray(s.images) || s.images.length === 0) {
      skipped++;
      continue;
    }

    // Check if the store exists in the DB
    const exists = await db.store.findUnique({ where: { id: s.id } });
    if (!exists) {
      console.log(`  SKIP: store ${s.id} not in DB`);
      continue;
    }

    // Check if images already migrated (idempotent)
    const existing = await db.storeImage.count({ where: { storeId: s.id } });
    if (existing > 0) {
      console.log(`  SKIP: store ${s.id} already has ${existing} images`);
      continue;
    }

    // Create StoreImage records
    for (let i = 0; i < s.images.length; i++) {
      const img = s.images[i];
      await db.storeImage.create({
        data: {
          storeId: s.id,
          url: img.url,
          caption: img.caption || "",
          sortOrder: i,
        },
      });
      migrated++;
    }
    console.log(`  MIGRATED: ${s.id} — ${s.images.length} images`);
  }

  console.log(`\nDone. Migrated ${migrated} images, skipped ${skipped} stores (no images).`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await db.$disconnect();
  });
