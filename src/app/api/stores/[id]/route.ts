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

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const row = await db.store.findUnique({ where: { id } });
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ store: toDTO(row) });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await req.json();

  // Allowed fields to update
  const data: any = {};
  const allowed = [
    "chain", "city", "state", "country", "countryCode", "address",
    "postalCode", "phone", "storeNumber", "lat", "lng", "geoSource",
    "active", "renamedTo", "specialty", "notes",
  ];
  for (const k of allowed) {
    if (k in body) data[k] = body[k];
  }
  if ("openedDate" in body) data.openedDate = body.openedDate ? new Date(body.openedDate) : null;
  if ("renamedDate" in body) data.renamedDate = body.renamedDate ? new Date(body.renamedDate) : null;
  if ("closedDate" in body) data.closedDate = body.closedDate ? new Date(body.closedDate) : null;
  if ("images" in body) data.images = JSON.stringify(body.images ?? []);

  try {
    const updated = await db.store.update({ where: { id }, data });
    return NextResponse.json({ store: toDTO(updated) });
  } catch (e: any) {
    if (e?.code === "P2025") {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    throw e;
  }
}

export async function DELETE(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  try {
    await db.store.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    if (e?.code === "P2025") {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    throw e;
  }
}
