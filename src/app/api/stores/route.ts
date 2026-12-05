import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { normalizeStoreInput } from "@/lib/normalize";
import { verifyToken, COOKIE } from "@/lib/auth";
import { cookies } from "next/headers";
import { randomUUID } from "crypto";

export const dynamic = "force-dynamic";

function toPin(row: any) {
  let tags: string[] = [];
  try {
    tags = row.tags ? JSON.parse(row.tags) : [];
  } catch {
    tags = [];
  }
  const thumb = row.images?.[0]?.url || null;
  return {
    id: row.id,
    chain: row.chain,
    storeName: row.storeName || `${row.chain} - ${row.city}`,
    city: row.city ?? "",
    state: row.state ?? "",
    country: row.country ?? "",
    countryCode: row.countryCode ?? "",
    address: row.address ?? "",
    postalCode: row.postalCode ?? "",
    phone: row.phone ?? "",
    storeNumber: row.storeNumber ?? "",
    lat: row.lat,
    lng: row.lng,
    geoSource: row.geoSource,
    active: row.active,
    openedDate: row.openedDate ? row.openedDate.toISOString() : null,
    renamedDate: row.renamedDate ? row.renamedDate.toISOString() : null,
    renamedTo: row.renamedTo,
    closedDate: row.closedDate ? row.closedDate.toISOString() : null,
    specialty: row.specialty,
    notes: row.notes,
    tags,
    images: [],  // empty array for pin list (use thumb for tooltip image)
    locked: row.locked,
    pending: row.pending,
    source: row.source,
    thumb,
  };
}

// GET /api/stores?chain=&active=&q=&limit=&pending=&bbox=
export async function GET(req: NextRequest) {
  const sp = req.nextUrl.searchParams;
  const chain = sp.get("chain");
  const active = sp.get("active");
  const q = sp.get("q")?.trim();
  const limitParam = sp.get("limit");
  const limit = limitParam ? parseInt(limitParam, 10) : undefined;
  const showPending = sp.get("pending") === "true";

  // Check if admin — admins see pending stores, public doesn't
  const isAdmin = await verifyToken((await cookies()).get(COOKIE)?.value);

  const where: any = {};
  if (chain && chain !== "all") where.chain = chain;
  if (active === "true") where.active = true;
  if (active === "false") where.active = false;

  if (q) {
    where.OR = [
      { chain: { contains: q } },
      { storeName: { contains: q } },
      { city: { contains: q } },
      { country: { contains: q } },
      { state: { contains: q } },
      { address: { contains: q } },
      { storeNumber: { contains: q } },
      { specialty: { contains: q } },
      { notes: { contains: q } },
      { renamedTo: { contains: q } },
    ];
  }

  // Public users don't see pending stores; admins can optionally filter for them
  if (!isAdmin) {
    where.pending = false;
  } else if (showPending) {
    where.pending = true;
  }

  const rows = await db.store.findMany({
    where,
    orderBy: { id: "asc" },
    take: limit,
    include: {
      images: { orderBy: { sortOrder: "asc" }, take: 1 },
    },
  });
  const pins = rows.map(toPin);
  return NextResponse.json({ stores: pins, count: pins.length });
}

// POST /api/stores — create a new store
export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body) return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });

  const isAdmin = await verifyToken((await cookies()).get(COOKIE)?.value);
  const cleaned = normalizeStoreInput(body as Record<string, unknown>);

  const {
    chain, city, state, country, countryCode, address,
    postalCode, phone, storeNumber, lat, lng,
    active, openedDate, renamedDate, renamedTo, closedDate,
    specialty, notes, tags,
  } = cleaned as any;

  if (!chain || !city) {
    return NextResponse.json({ error: "chain and city are required" }, { status: 400 });
  }

  const id = body.id || `custom-${Date.now().toString(36)}-${randomUUID().slice(0, 6)}`;
  const storeName = body.storeName || `${chain} - ${city}`;

  const created = await db.store.upsert({
    where: { id },
    create: {
      id,
      chain,
      storeName,
      city,
      state: state ?? "",
      country: country ?? "",
      countryCode: countryCode ?? "",
      address: address ?? "",
      postalCode: postalCode ?? "",
      phone: phone ?? "",
      storeNumber: storeNumber ?? "",
      lat: typeof lat === "number" ? lat : null,
      lng: typeof lng === "number" ? lng : null,
      geoSource: body.geoSource ?? "user",
      active: active === true || active === false ? active : null,
      openedDate: openedDate ? new Date(openedDate) : null,
      renamedDate: renamedDate ? new Date(renamedDate) : null,
      renamedTo: renamedTo ?? "",
      closedDate: closedDate ? new Date(closedDate) : null,
      specialty: specialty ?? "",
      notes: notes ?? "",
      tags: JSON.stringify(tags ?? []),
      pending: isAdmin ? false : true,
      source: isAdmin ? "admin" : "public",
      createdBy: isAdmin ? "admin" : "public",
    },
    update: {},
  });

  return NextResponse.json({ store: created }, { status: 201 });
}
