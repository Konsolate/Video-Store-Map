import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { StoreDTO, StoreImage } from "@/lib/types/store";

function toDTO(row: any): StoreDTO {
  let images: StoreImage[] = [];
  try {
    images = row.images ? JSON.parse(row.images) : [];
  } catch {
    images = [];
  }
  return {
    id: row.id,
    chain: row.chain,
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
    images,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

// GET /api/stores?chain=&active=&q=&limit=
export async function GET(req: NextRequest) {
  const url = req.nextUrl;
  const chain = url.searchParams.get("chain");
  const active = url.searchParams.get("active"); // "true" | "false" | null
  const q = url.searchParams.get("q")?.trim();
  const limitParam = url.searchParams.get("limit");
  const limit = limitParam ? parseInt(limitParam, 10) : undefined;

  const where: any = {};
  if (chain && chain !== "all") where.chain = chain;
  if (active === "true") where.active = true;
  if (active === "false") where.active = false;

  // Light text search on city + country + chain + storeNumber
  if (q) {
    where.OR = [
      { city: { contains: q } },
      { country: { contains: q } },
      { state: { contains: q } },
      { address: { contains: q } },
      { storeNumber: { contains: q } },
      { chain: { contains: q } },
    ];
  }

  const rows = await db.store.findMany({
    where,
    orderBy: { id: "asc" },
    take: limit,
  });
  const dtos = rows.map(toDTO);
  return NextResponse.json({ stores: dtos, count: dtos.length });
}

// POST /api/stores  -- create a new store (used by the add form)
export async function POST(req: NextRequest) {
  let body: any;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const {
    chain,
    city,
    state,
    country,
    countryCode,
    address,
    postalCode,
    phone,
    storeNumber,
    lat,
    lng,
    active,
    openedDate,
    renamedDate,
    renamedTo,
    closedDate,
    specialty,
    notes,
  } = body;

  if (!chain || !city) {
    return NextResponse.json(
      { error: "chain and city are required" },
      { status: 400 },
    );
  }

  // Generate a stable id like "custom-<cuid>"
  const id = body.id || `custom-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;

  const created = await db.store.upsert({
    where: { id },
    create: {
      id,
      chain,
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
      images: "[]",
    },
    update: {},
  });

  return NextResponse.json({ store: toDTO(created) }, { status: 201 });
}
