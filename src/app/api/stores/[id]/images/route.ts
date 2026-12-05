import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyToken, COOKIE } from "@/lib/auth";
import { cookies } from "next/headers";
import { saveImage } from "@/lib/storage";
import { randomUUID } from "crypto";
import sharp from "sharp";

export const dynamic = "force-dynamic";

const ACCEPTED = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
const MAX_BYTES = 4 * 1024 * 1024; // 4 MB

// POST /api/stores/[id]/images (multipart/form-data: field "file", optional "caption")
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const isAdmin = await verifyToken((await cookies()).get(COOKIE)?.value);

  const store = await db.store.findUnique({ where: { id } });
  if (!store) {
    return NextResponse.json({ error: "Store not found" }, { status: 404 });
  }

  // Images are always allowed (even on locked stores) per user request —
  // images and notes remain editable even when core fields are locked.

  const form = await req.formData();
  const file = form.get("file");
  const caption = (form.get("caption") as string) || "";

  if (!(file instanceof File)) {
    return NextResponse.json({ error: "Missing 'file' field" }, { status: 400 });
  }
  if (!ACCEPTED.has(file.type)) {
    return NextResponse.json(
      { error: `Unsupported file type: ${file.type}` },
      { status: 415 },
    );
  }
  if (file.size > MAX_BYTES) {
    return NextResponse.json(
      { error: "Image exceeds 4 MB limit" },
      { status: 413 },
    );
  }

  // Resize with sharp: 1200px wide, JPEG quality 82
  const rawBytes = Buffer.from(await file.arrayBuffer());
  const processed = await sharp(rawBytes)
    .resize(1200, null, { withoutEnlargement: true })
    .jpeg({ quality: 82 })
    .toBuffer();

  const ext = "jpg";
  const filename = `${randomUUID()}.${ext}`;

  // Save via storage helper (Vercel Blob in prod, local FS in dev)
  const { url } = await saveImage(id, filename, processed, "image/jpeg");

  // Get next sortOrder
  const imageCount = await db.storeImage.count({ where: { storeId: id } });

  // Create StoreImage record
  const image = await db.storeImage.create({
    data: {
      storeId: id,
      url,
      caption,
      sortOrder: imageCount,
    },
  });

  // Return all images for this store
  const images = await db.storeImage.findMany({
    where: { storeId: id },
    orderBy: { sortOrder: "asc" },
  });

  return NextResponse.json({ image, images }, { status: 201 });
}
