import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { StoreImage } from "@/lib/types/store";
import { deleteImage } from "@/lib/storage";

// DELETE /api/stores/[id]/images/[idx]
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; idx: string }> },
) {
  const { id, idx } = await params;
  const index = parseInt(idx, 10);
  if (Number.isNaN(index)) {
    return NextResponse.json({ error: "Bad index" }, { status: 400 });
  }

  const store = await db.store.findUnique({ where: { id } });
  if (!store) {
    return NextResponse.json({ error: "Store not found" }, { status: 404 });
  }

  let images: StoreImage[] = [];
  try {
    images = store.images ? JSON.parse(store.images) : [];
  } catch {
    images = [];
  }

  if (index < 0 || index >= images.length) {
    return NextResponse.json({ error: "Index out of range" }, { status: 400 });
  }

  const [removed] = images.splice(index, 1);

  // Delete the actual file from Vercel Blob or local FS
  if (removed?.url) {
    await deleteImage(removed.url);
  }

  await db.store.update({
    where: { id },
    data: { images: JSON.stringify(images) },
  });

  return NextResponse.json({ ok: true, images });
}
