import { NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyToken, COOKIE } from "@/lib/auth";
import { cookies } from "next/headers";

export const dynamic = "force-dynamic";

export async function GET() {
  const isAdmin = await verifyToken((await cookies()).get(COOKIE)?.value);
  if (!isAdmin) return NextResponse.json({ error: "Admin only" }, { status: 403 });

  const rows = await db.store.findMany({
    where: {
      OR: [
        { lat: null }, { lng: null },
        { address: "" }, { city: "" },
      ],
    },
    select: {
      id: true, chain: true, city: true, state: true, country: true,
      address: true, lat: true, lng: true, notes: true,
    },
    take: 2000,
  });

  const annotated = rows.map((s) => ({
    ...s,
    issues: [
      s.lat == null ? "missing_lat" : null,
      s.lng == null ? "missing_lng" : null,
      !s.address ? "missing_address" : null,
      !s.city ? "missing_city" : null,
    ].filter(Boolean) as string[],
  }));

  return NextResponse.json({ count: annotated.length, entries: annotated });
}
