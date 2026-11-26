import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import type { StoreImage } from "@/lib/types/store";
import { saveImage } from "@/lib/storage";
import { randomUUID } from "crypto";

const ACCEPTED = new Set([
  "image/jpeg",
  "image/png",
  "image/webp",
  "image/gif",
]);
// 4 MB — keeps us under Vercel's 4.5 MB serverless function body limit.
const MAX_BYTES = 4 * 1024 * 1024;

// POST /api/stores/[id]/images  (multipart/form-data: field "file", optional "caption")
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const store = await db.store.findUnique({ where: { id } });
  if (!store) {
    return NextResponse.json({ error: "Store not found" }, { status: 404 });
  }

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

  const ext = file.name.split(".").pop() || "jpg";
  const filename = `${randomUUID()}.${ext}`;
  const bytes = Buffer.from(await file.arrayBuffer());

  const { url } = await saveImage(id, filename, bytes, file.type);

  // Append to store.images JSON
  let images: StoreImage[] = [];
  try {
    images = store.images ? JSON.parse(store.images) : [];
  } catch {
    images = [];
  }
  images.push({ url, caption });
  await db.store.update({
    where: { id },
    data: { images: JSON.stringify(images) },
  });

  return NextResponse.json({ image: { url, caption }, images }, { status: 201 });
}
