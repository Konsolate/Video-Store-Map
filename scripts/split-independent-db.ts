/**
 * Split "Independent" chain stores into their actual store names.
 *
 * Operates DIRECTLY on the database — does NOT touch stores.json.
 * This preserves any Mapbox-geocoded coordinates you've already set.
 *
 * What it does:
 *   1. Finds all stores with chain="Independent"
 *   2. Reads the store name from the `specialty` field
 *   3. If the name contains " | " (multiple stores on one wiki line),
 *      splits into separate stores — one per name
 *   4. Moves the name to the `chain` field, clears `specialty`
 *   5. Adds tags: ["independent"] to each
 *   6. Also tags existing stores with id starting "ind-" as independent
 *
 * Usage:
 *   bun scripts/split-independent-db.ts
 *   bun scripts/split-independent-db.ts --dry    (preview without changes)
 */
import { config } from "dotenv";
config({ path: ".env" });

import { db } from "../src/lib/db";

const args = process.argv.slice(2);
const dryRun = args.includes("--dry");

function cleanName(name: string): string {
  let n = name.trim();
  // Remove parenthetical aliases like "Bizarro World (Four Star Movies)" → "Bizarro World"
  n = n.replace(/\s*\([^)]*\)\s*/g, "");
  return n.trim();
}

function splitMultiNames(specialty: string): string[] {
  if (!specialty) return [];
  const parts = specialty.split("|").map((p) => cleanName(p));
  return parts.filter((p) => p.length > 0);
}

async function main() {
  console.log(`\n========================================`);
  console.log(`  Split Independent Stores (DB)`);
  console.log(`  Mode: ${dryRun ? "DRY RUN" : "LIVE"}`);
  console.log(`========================================\n`);

  // 1. Find all stores with chain="Independent"
  const independents = await db.store.findMany({
    where: { chain: "Independent" },
  });
  console.log(`Found ${independents.length} stores with chain="Independent"\n`);

  if (dryRun) {
    console.log("Preview (first 20):");
    for (const s of independents.slice(0, 20)) {
      const names = splitMultiNames(s.specialty || "");
      if (names.length === 0) {
        console.log(`  ${s.id}: NO NAME in specialty — would keep as "Independent" + add tag`);
      } else if (names.length === 1) {
        console.log(`  ${s.id}: "${s.specialty}" → chain="${names[0]}"`);
      } else {
        console.log(`  ${s.id}: "${s.specialty}" → SPLIT into ${names.length} stores:`);
        for (const n of names) {
          console.log(`    → chain="${n}"`);
        }
      }
    }
    console.log(`\n... and ${independents.length - 20} more`);
    console.log(`\nDry run complete. Run without --dry to apply.`);
    return;
  }

  let updated = 0;
  let split = 0;
  let created = 0;

  for (const s of independents) {
    const names = splitMultiNames(s.specialty || "");

    if (names.length === 0) {
      // No name — just add the tag
      await db.store.update({
        where: { id: s.id },
        data: {
          tags: JSON.stringify(["independent"]),
          specialty: "",
        },
      });
      updated++;
      continue;
    }

    if (names.length === 1) {
      // Single name — move it to chain
      await db.store.update({
        where: { id: s.id },
        data: {
          chain: names[0],
          specialty: "",
          tags: JSON.stringify(["independent"]),
        },
      });
      updated++;
      continue;
    }

    // Multiple names — split into separate stores
    // First store: update the existing record
    await db.store.update({
      where: { id: s.id },
      data: {
        chain: names[0],
        specialty: "",
        tags: JSON.stringify(["independent"]),
      },
      });

    // Remaining names: create new stores (copies with different id + chain)
    for (let i = 1; i < names.length; i++) {
      const newId = `${s.id}-${i + 1}`;
      await db.store.upsert({
        where: { id: newId },
        create: {
          id: newId,
          chain: names[i],
          city: s.city,
          state: s.state,
          country: s.country,
          countryCode: s.countryCode,
          address: s.address,
          postalCode: s.postalCode,
          phone: s.phone,
          storeNumber: s.storeNumber,
          lat: s.lat,
          lng: s.lng,
          geoSource: s.geoSource,
          active: s.active,
          openedDate: s.openedDate,
          renamedDate: s.renamedDate,
          renamedTo: s.renamedTo,
          closedDate: s.closedDate,
          specialty: "",
          notes: s.notes,
          images: s.images,
          tags: JSON.stringify(["independent"]),
        },
        update: {},
      });
      created++;
    }
    split++;
  }

  // 2. Tag existing stores that were previously split (id starts with "ind-")
  // but don't have the "independent" tag yet
  const indStores = await db.store.findMany({
    where: {
      id: { startsWith: "ind-" },
      NOT: { chain: "Independent" },
    },
    select: { id: true, tags: true },
  });

  let tagged = 0;
  for (const s of indStores) {
    let tags: string[] = [];
    try {
      tags = s.tags ? JSON.parse(s.tags) : [];
    } catch {
      tags = [];
    }
    if (!tags.includes("independent")) {
      tags.push("independent");
      await db.store.update({
        where: { id: s.id },
        data: { tags: JSON.stringify(tags) },
      });
      tagged++;
    }
  }

  console.log(`Results:`);
  console.log(`  Updated (single name): ${updated}`);
  console.log(`  Split (multi-name):    ${split} entries → ${created} new stores created`);
  console.log(`  Tagged as independent: ${tagged} (existing ind-* stores)`);
  console.log(`\nDone! Refresh your browser to see the changes.`);

  // Final count
  const total = await db.store.count();
  const stillIndependent = await db.store.count({ where: { chain: "Independent" } });
  console.log(`\nDatabase now has ${total} stores.`);
  console.log(`Stores still labeled "Independent": ${stillIndependent}`);
  if (stillIndependent > 0) {
    console.log(`(These have no store name in their specialty field.)`);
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
