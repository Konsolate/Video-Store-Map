import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { normalizeStoreInput } from "@/lib/normalize";
import { verifyToken, COOKIE } from "@/lib/auth";
import { cookies } from "next/headers";

export const dynamic = "force-dynamic";

function toDTO(row: any) {
  let tags: string[] = [];
  try {
    tags = row.tags ? JSON.parse(row.tags) : [];
  } catch {
    tags = [];
  }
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
    images: (row.images ?? []).map((img: any) => ({
      id: img.id,
      url: img.url,
      caption: img.caption,
      sortOrder: img.sortOrder,
    })),
    locked: row.locked,
    pending: row.pending,
    source: row.source,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  };
}

export async function GET(
  _req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const row = await db.store.findUnique({
    where: { id },
    include: { images: { orderBy: { sortOrder: "asc" } } },
  });
  if (!row) return NextResponse.json({ error: "Not found" }, { status: 404 });
  return NextResponse.json({ store: toDTO(row) });
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const body = await req.json();
  const cleaned = normalizeStoreInput(body);

  const isAdmin = await verifyToken((await cookies()).get(COOKIE)?.value);

  // Check if store exists
  const existing = await db.store.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });

  // If locked and non-admin: only allow notes, specialty, and tags
  // (images are handled by the separate image upload route, which also
  // checks locked status but allows it for non-locked fields)
  const LOCKED_ALLOWED = ["notes", "specialty", "tags"];

  if (existing.locked && !isAdmin) {
    // Check if the request only touches allowed fields
    const requestedFields = Object.keys(body).filter((k) => !["openedDate", "renamedDate", "closedDate", "images"].includes(k));
    const hasLockedField = requestedFields.some((k) => !LOCKED_ALLOWED.includes(k));

    if (hasLockedField) {
      return NextResponse.json(
        {
          error: "This entry is locked. Only notes, specialty, tags, and images can be edited. An admin can unlock it for full edits.",
          locked: true,
        },
        { status: 423 },
      );
    }
    // If only allowed fields, proceed (but mark as pending for admin review)
  }

  const data: any = {};
  const allowed = isAdmin
    ? [
        "chain", "storeName", "city", "state", "country", "countryCode", "address",
        "postalCode", "phone", "storeNumber", "lat", "lng", "geoSource",
        "active", "renamedTo", "specialty", "notes",
      ]
    : existing.locked
      ? LOCKED_ALLOWED // non-admin + locked = only notes/specialty/tags
      : [
          "chain", "storeName", "city", "state", "country", "countryCode", "address",
          "postalCode", "phone", "storeNumber", "lat", "lng", "geoSource",
          "active", "renamedTo", "specialty", "notes",
        ];
  for (const k of allowed) {
    if (k in cleaned) data[k] = cleaned[k];
  }
  if ("openedDate" in body) data.openedDate = body.openedDate ? new Date(body.openedDate) : null;
  if ("renamedDate" in body) data.renamedDate = body.renamedDate ? new Date(body.renamedDate) : null;
  if ("closedDate" in body) data.closedDate = body.closedDate ? new Date(body.closedDate) : null;
  if ("tags" in body) data.tags = JSON.stringify(body.tags ?? []);

  // Non-admin edits set pending=true again
  if (!isAdmin) {
    data.pending = true;
    data.source = "public";
  }

  try {
    const updated = await db.store.update({
      where: { id },
      data,
      include: { images: { orderBy: { sortOrder: "asc" } } },
    });
    return NextResponse.json({ store: toDTO(updated) });
  } catch (e: any) {
    if (e?.code === "P2025") {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    throw e;
  }
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const isAdmin = await verifyToken((await cookies()).get(COOKIE)?.value);
  if (!isAdmin) return NextResponse.json({ error: "Admin only" }, { status: 403 });

  const force = req.nextUrl.searchParams.get("force") === "true";

  // Check if locked
  const existing = await db.store.findUnique({ where: { id } });
  if (!existing) return NextResponse.json({ error: "Not found" }, { status: 404 });
  if (existing.locked && !force) {
    return NextResponse.json(
      { error: "Entry is locked. Use ?force=true to delete." },
      { status: 423 },
    );
  }

  try {
    // StoreImage has onDelete: Cascade, so images are auto-deleted
    await db.store.delete({ where: { id } });
    return NextResponse.json({ ok: true });
  } catch (e: any) {
    if (e?.code === "P2025") {
      return NextResponse.json({ error: "Not found" }, { status: 404 });
    }
    throw e;
  }
}
