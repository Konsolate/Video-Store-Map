import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyToken, COOKIE } from "@/lib/auth";
import { cookies } from "next/headers";

export const dynamic = "force-dynamic";

export async function GET() {
  const isAdmin = await verifyToken((await cookies()).get(COOKIE)?.value);
  if (!isAdmin) return NextResponse.json({ error: "Admin only" }, { status: 403 });

  const all = await db.store.findMany({
    where: { lat: { not: null }, lng: { not: null } },
    select: {
      id: true, chain: true, city: true, state: true, country: true,
      address: true, lat: true, lng: true, active: true, storeNumber: true, notes: true,
      openedDate: true, closedDate: true,
    },
    take: 20000,
  });

  // address groups (true duplicates)
  const addrMap = new Map<string, typeof all>();
  for (const s of all) {
    if (!s.address) continue;
    const key = `${s.chain}||${s.address.trim().toLowerCase()}||${s.city.trim().toLowerCase()}`;
    const arr = addrMap.get(key) ?? [];
    arr.push(s);
    addrMap.set(key, arr);
  }
  const addressGroups = Array.from(addrMap.entries())
    .filter(([, arr]) => arr.length > 1)
    .map(([key, arr]) => ({ key, stores: arr }));

  // coord groups (likely stacking — only return top 50 by size)
  const coordMap = new Map<string, typeof all>();
  for (const s of all) {
    if (s.lat == null || s.lng == null) continue;
    const key = `${s.chain}||${s.lat.toFixed(5)}||${s.lng.toFixed(5)}`;
    const arr = coordMap.get(key) ?? [];
    arr.push(s);
    coordMap.set(key, arr);
  }
  const coordGroups = Array.from(coordMap.entries())
    .filter(([, arr]) => arr.length > 1)
    .sort((a, b) => b[1].length - a[1].length)
    .slice(0, 50)
    .map(([key, arr]) => ({ key, stores: arr }));

  return NextResponse.json({
    addressGroups,
    coordGroups,
    totals: {
      addressGroupCount: addressGroups.length,
      coordGroupCount: coordMap.size,
    },
  });
}
