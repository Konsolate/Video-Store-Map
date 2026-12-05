import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyToken, COOKIE } from "@/lib/auth";
import { cookies } from "next/headers";
import { deleteImage } from "@/lib/storage";

export const dynamic = "force-dynamic";

// DELETE /api/stores/[id]/images/[imageId]
// (changed from index-based to imageId-based now that we use StoreImage table)
export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string; idx: string }> },
) {
  const { id, idx } = await params;
  const imageId = idx; // now it's an image ID, not an index

  const isAdmin = await verifyToken((await cookies()).get(COOKIE)?.value);

  const store = await db.store.findUnique({ where: { id } });
  if (!store) {
    return NextResponse.json({ error: "Store not found" }, { status: 404 });
  }
  if (store.locked && !isAdmin) {
    return NextResponse.json(
      { error: "This entry is locked. Only an admin can delete images." },
      { status: 423 },
    );
  }

  // Find the image by ID
  const image = await db.storeImage.findFirst({
    where: { id: imageId, storeId: id },
  });
  if (!image) {
    return NextResponse.json({ error: "Image not found" }, { status: 404 });
  }

  // Delete from storage (Vercel Blob or local FS)
  await deleteImage(image.url);

  // Delete from DB
  await db.storeImage.delete({ where: { id: imageId } });

  // Return remaining images
  const images = await db.storeImage.findMany({
    where: { storeId: id },
    orderBy: { sortOrder: "asc" },
  });

  return NextResponse.json({ ok: true, images });
}
