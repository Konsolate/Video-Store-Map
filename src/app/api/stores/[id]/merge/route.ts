import { NextRequest, NextResponse } from "next/server";
import { db } from "@/lib/db";
import { verifyToken, COOKIE } from "@/lib/auth";
import { cookies } from "next/headers";

export const dynamic = "force-dynamic";

// Body: { targetId: string, carryImages: boolean, carryNotes: boolean }
// Merges the store at [id] (the "loser") INTO the targetId store (the "winner").
// The loser is deleted.
export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params; // the loser
  const isAdmin = await verifyToken((await cookies()).get(COOKIE)?.value);
  if (!isAdmin) return NextResponse.json({ error: "Admin only" }, { status: 403 });

  const body = await req.json().catch(() => ({}));
  const targetId = String(body?.targetId ?? "");
  if (!targetId || targetId === id) {
    return NextResponse.json({ error: "Invalid targetId" }, { status: 400 });
  }

  const loser = await db.store.findUnique({
    where: { id },
    include: { images: true },
  });
  const winner = await db.store.findUnique({ where: { id: targetId } });
  if (!loser || !winner) {
    return NextResponse.json({ error: "Source or target not found" }, { status: 404 });
  }

  // Carry notes by appending
  if (body?.carryNotes && loser.notes) {
    const mergedNotes = winner.notes
      ? `${winner.notes}\n\n— merged from ${loser.id} (${loser.chain}, ${loser.city}): ${loser.notes}`
      : `— merged from ${loser.id} (${loser.chain}, ${loser.city}): ${loser.notes}`;
    await db.store.update({
      where: { id: targetId },
      data: { notes: mergedNotes.slice(0, 5000) },
    });
  }

  // Carry images by reassigning to winner with bumped sortOrder
  if (body?.carryImages && loser.images.length > 0) {
    const base = await db.storeImage.count({ where: { storeId: targetId } });
    for (let i = 0; i < loser.images.length; i++) {
      await db.storeImage.update({
        where: { id: loser.images[i].id },
        data: { storeId: targetId, sortOrder: base + i },
      });
    }
  } else {
    await db.storeImage.deleteMany({ where: { storeId: id } });
  }

  await db.store.delete({ where: { id } });
  return NextResponse.json({ ok: true, deleted: id, kept: targetId });
}
